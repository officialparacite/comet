// Comet's monitor checks: the mod (mod/mods/comet) over a strict stub of
// Herdr (stub.mjs) and a fake comet-core (fakecore.mjs), fed with saved
// pictures (pictures/: the mockup's scene replayed by comet-core at the
// story's moments, and small hand-made ones) and made ones (pictures.mjs).
// It starts no Herdr, engine or watcher, reads nothing of yours and writes
// only in its own folder in $TMPDIR (removed at the end).
//   TZ=UTC node tests/mod/verify.mjs
//   COMET_MOD=<a mod folder> ...      another copy of the mod (tests/mod/mutate.py)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, mkdtempSync, mkdirSync, realpathSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { world, picture, text, op, opv, has, paintOf, S, MOD, REPO, RIFT, riftSpace } from "./harness.mjs";
import { big, deep } from "./pictures.mjs";
import { ENGINE_WORDS } from "./fakecore.mjs";

let passed = 0;
// ((OP1) A PASS line first fails on any path the mod gave an opacity of its own (Herdr never paints one: stub.mjs refused()).)
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const near = (a, b, d = 0.6) => Math.abs(a - b) <= d;
// (H1) A box's ticks left worked out by hand from its picture alone (a space's first picture): its touches (each
// process's in `who`) as at its last touch, 60 for the first and 20 more each, 180 at most, then one taken every TICK s
// (null: stopped).
const healthOf = (e, now, tick = 1) => {
  const n = Math.max(1, (e.who ?? []).reduce((a, x) => a + (x[2] ?? 0), 0)), h = Math.min(180, 60 + 20 * (n - 1));
  return tick === null ? h : Math.max(0, h - Math.floor(Math.max(0, now - (e.last ?? 0)) / (tick * 1000)));
};
// A next call as the monitor makes it: --after when it has a picture, its wait (20 s), each folder to unfold.
const nx = (space, after, ...unfold) => ["next", "--space", space, ...(after == null ? [] : ["--after", String(after)]), "--wait", "20", ...unfold.flatMap(p => ["--unfold", p])];
// ... and one made just after a change of what to ask for (a folder entered, the nesting): its wait is 2 s.
const nq = (space, after, ...unfold) => ["next", "--space", space, ...(after == null ? [] : ["--after", String(after)]), "--wait", "2", ...unfold.flatMap(p => ["--unfold", p])];
// 2,341: digits in threes (the stub, as Herdr's QuickJS, has no Intl).
const commas = n => { const s = String(n); let out = ""; for (let i = 0; i < s.length; i++) out += (i && (s.length - i) % 3 === 0 ? "," : "") + s[i]; return out; };
const U = 1.25;
const at = n => ({ x: opv(n, "left"), y: opv(n, "top"), w: opv(n, "w") ?? opv(n, "size"), h: opv(n, "h") ?? opv(n, "size") });
// The box names among NODES at zoom Z (a name: text at 13 px times Z, 12 px at the least since the map zooms like a
// map, where layout L puts a box's name; no name has a text background since the lines went over them, Dec 10 2026).
const textOf12 = t => [...t].length * 12 * 0.6;
const samePts = (a, b) => Boolean(a && b) && a.length === b.length && a.every((v, i) => v === b[i]);
// (T1) A tail's drawn path: a band's fill (Thin trails off) or a thin trail's stroke (2 px: comets.js THIN_W; a launch
// arc is 1 px).
const tailPath = n => n.kind === "path" && (opv(n, "path").kind === "fill" || opv(n, "path").kind === "stroke" && opv(n, "path").w === 2);
const key3 = (x, y) => `${Number(x).toFixed(3)},${Number(y).toFixed(3)}`;
const nameNodes = (nodes, L, z) => { const spots = new Set([...L.boxes, ...L.oboxes].map(b => key3((b.x + 14 * U) * z, (b.y + 14 * U) * z)));
  return nodes.filter(n => n && typeof n !== "string" && has(n, "text_size") && Math.abs(opv(n, "text_size") - Math.max(13 * U * z, 12)) < 1e-9 && spots.has(key3(opv(n, "left"), opv(n, "top")))); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element");
  assert.deepEqual((w.h.foreign ?? []).map(r => r.command), [], "comet runs no program but comet-core");
  assert.deepEqual(w.h.tooltips ?? [], [], "no tooltips anywhere: the hint line says it"); };
// Every part with a hover light or a hover handler has an id (Herdr redraws a hover at once only there).
function plainHovers(t) {
  return t.all.filter(n => (n.ops.some(o => o[0] === "hover") || n.handlers.on_hover) && !S.idOf(n)).map(n => n.kind);
}

// ---- files: the layout, mod.json, the icons ---------------------------------
{
  const L = JSON.parse(readFileSync(join(REPO, "mod/layouts/comet.json"), "utf8"));
  assert.deepEqual([L.type, L.titlebar, L.traffic_lights, L.theme, L.font, L.ui_font], ["column", "none", [18, 18], "ram", "JetBrains Mono", "JetBrains Mono"]);
  assert.equal(L.children.length, 1, "one block for the whole window");
  const b = L.children[0];
  assert.deepEqual([b.type, b.content, b.size, b.window_drag], ["block", { mod: "comet" }, { weight: 1 }, true]);
  assert(existsSync(join(REPO, "mod", L.preview)), "its preview picture is there");
  const M = JSON.parse(readFileSync(join(MOD, "mod.json"), "utf8"));
  assert.equal(M.place, "none", "never docked by itself: only where the layout puts it");
  assert(!("palette" in M), "comet's own mod.json has no palette entry (Herdr drops one that duplicates \"Layout: Comet\")");
  pass("files: layouts/comet.json is one window_drag block running comet (room for the window buttons, RAM's theme and font); comet's mod.json carries no palette entry");
}

// ---- the palette entry (contract.md Dec 10 ~01:45): the one-shot opener comet-open, and Herdr's palette rule ----
{
  const OPEN = process.env.COMET_OPEN ?? join(REPO, "mod", "mods", "comet-open");
  const O = JSON.parse(readFileSync(join(OPEN, "mod.json"), "utf8"));
  assert.deepEqual([O.place, O.overlay], ["none", { kind: "window", frame: "none" }], "comet-open: never docked, an empty frameless window (no width or height: it doesn't take the keyboard)");
  assert.deepEqual(O.palette, [{ title: "Space monitor", command: "mod.open", args: { name: "comet-open" }, words: "monitor files processes comet" }], "it carries the palette's \"Space monitor\"");
  assert(existsSync(join(OPEN, "main.js")), "with a main.js (Herdr lists a mod.open entry only when its mod has one)");
  // Herdr's palette rule (v0.1.21 defaults/frame/palette/main.js entries(), modelled in herdr-palette.json): a mod's
  // entry is dropped when its command and arguments (keys sorted) match a built-in entry's, or an earlier mod's.
  const HP = JSON.parse(readFileSync(join(REPO, "tests", "mod", "herdr-palette.json"), "utf8"));
  const { COMMANDS } = await import("./harness.mjs");
  const sorted = v => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
  const idOf = (name, args) => `${name}:${JSON.stringify(sorted(args ?? {}))}`;
  const named = new Set(HP.named.map(([n]) => n)), hidden = new Set(HP.hidden);
  const layoutFiles = [...HP.layouts, ...readdirSync(join(REPO, "mod", "layouts")).filter(f => f.endsWith(".json")).map(f => f.slice(0, -5))];
  const have = new Set([...HP.named.map(([n, a]) => idOf(n, a)), ...layoutFiles.map(l => idOf("layout.switch", { name: l })),
    ...COMMANDS.filter(c => !named.has(c.name) && !hidden.has(c.name) && !c.args.some(a => a.required && a.name !== "name")).map(c => idOf(c.name, {}))]);
  assert(have.has(idOf("layout.switch", { name: "comet" })) && have.has(idOf("app.quit", {})) && have.has(idOf("mod.open", { name: "picker" })) && !have.has(idOf("mod.open", { name: "comet-open" })),
    "(the model: \"Layout: Comet\" is Herdr's own, so comet's old entry would be dropped; mod.open comet-open isn't)");
  const dirs = { comet: MOD, "comet-open": OPEN };
  let entries = 0;
  for (const d of readdirSync(join(REPO, "mod", "mods"))) {
    const at = dirs[d] ?? join(REPO, "mod", "mods", d), f = join(at, "mod.json");
    if (!existsSync(f)) continue;
    for (const e of JSON.parse(readFileSync(f, "utf8")).palette ?? []) {
      const id = idOf(e.command, e.args);
      assert(!have.has(id), `${d}'s palette entry "${e.title}" (${id}) duplicates one of Herdr's own or an earlier one: Herdr would drop it`);
      have.add(id); entries++;
    }
  }
  assert(entries >= 1, "the package's palette entries checked");
  // What it does: only as an overlay (under herdr-app check props() has none: nothing happens).
  const stubUrl = pathToFileURL(join(REPO, "tests", "mod", "stub.mjs")).href;
  const src = readFileSync(join(OPEN, "main.js"), "utf8").replaceAll('"gpui-kit"', JSON.stringify(stubUrl)).replaceAll('"herdr"', JSON.stringify(stubUrl));
  assert(!/from "(gpui-kit|gpui-base|herdr)"/.test(src), "(its imports pointed at the stub)");
  const tmp = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-open."));
  writeFileSync(join(tmp, "main.mjs"), src);
  const opener = await import(pathToFileURL(join(tmp, "main.mjs")).href);
  rmSync(tmp, { recursive: true, force: true });
  const go = (layout, overlay) => {
    const h = S.newHost({ commands: COMMANDS });
    h.copy = { props: overlay ? { overlay } : {} };
    if (layout !== undefined) h.shared.set("layout", layout);
    h.shared.set("comet.back", "main");
    h.phase = "init";
    new opener.default().init(undefined, null);
    h.phase = null;
    return h;
  };
  let h = go("ram", "ov7");
  assert.equal(h.shared.get("comet.back"), "ram", "it notes the layout it was opened from in comet.back");
  assert.deepEqual(h.ran, [{ name: "layout.switch", args: { name: "comet" } }], "it switches to comet's layout");
  assert.deepEqual([h.closedOverlays, h.events.at(-1)], [["ov7"], "close ov7"], "then closes its own window, last");
  h = go("comet", "ov8");
  assert.equal(h.shared.get("comet.back"), "main", "opened from comet's own layout: comet.back left as it was");
  assert.deepEqual([h.ran.map(r => r.name), h.closedOverlays], [["layout.switch"], ["ov8"]], "(and still shows the monitor, then closes)");
  h = go("ram", undefined);
  assert.deepEqual([h.ran, h.closedOverlays, h.shared.get("comet.back")], [[], [], "main"], "without an overlay (herdr-app check): nothing at all");
  h = go("traveler", "ov9");
  h.refuseRun = { "layout.switch": "no layout comet" };
  assert.throws(() => { h.phase = "init"; try { new opener.default().init(undefined, null); } finally { h.phase = null; } });
  assert.deepEqual(h.closedOverlays, ["ov9", "ov9"], "a switch Herdr refuses still closes its window");
  pass("the palette entry: the one-shot opener comet-open (an empty frameless window): from an overlay it notes the layout it came from in comet.back (not comet's own), switches to comet's layout and closes itself, even when the switch fails; under check it does nothing; every palette entry of the package differs from Herdr's own (layout.switch for every layout file included) and from each other, by command and sorted arguments");
}

// ---- the scene, 80 ms after cat read the fake key ---------------------------
const CAT = picture("scene-cat-read");
{
  const w = await world({ pics: [CAT] });
  const t = await w.frame();
  noErrors(w);
  assert.deepEqual(plainHovers(t), [], "every hovered part has an id");
  const m = w.monitor(), L = m.L;
  assert(m.state === "ok" && L, "the monitor asked comet-core (by its full path) and drew its picture");
  assert.deepEqual(w.core.calls.filter(c => c[0] === "next").slice(0, 2), [nx(RIFT), nx(RIFT, CAT.seq)],
    "it asked for the current picture, then for one newer than it");
  // Boxes in name order inside each folder, and all of one size.
  const files = L.boxes;
  assert(files.length >= 20);
  for (const b of files) assert.deepEqual([b.w, b.h], [138 * U, 76 * U], `${b.path}: every file box has one size`);
  const byDir = new Map();
  for (const b of files) { const d = b.path.includes("/") ? b.path.slice(0, b.path.lastIndexOf("/")) : ""; (byDir.get(d) ?? byDir.set(d, []).get(d)).push(b); }
  for (const [d, list] of byDir) {
    const read = [...list].sort((a, b) => a.y - b.y || a.x - b.x).map(b => b.path);
    const named = [...list].map(b => b.path).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()) || (a < b ? -1 : 1));
    assert.deepEqual(read, named, `the boxes in ${d || "the project's own folder"} read in name order`);
  }
  // The project's own files sit in a row at the frame's bottom, below every folder's box.
  const own = byDir.get(""), lowestCard = Math.max(...L.cards.map(c => c.y + c.h));
  assert(own.every(b => b.y > lowestCard), "the project's own files are below its folders");
  assert(own.every(b => b.y + b.h <= L.frame.y + L.frame.h), "inside the frame");
  // Each file box drawn where the layout put it.
  for (const b of files) { const n = w.byId(b.id, t); assert(n, `${b.id} drawn`); assert.deepEqual([opv(n, "left"), opv(n, "top"), opv(n, "w"), opv(n, "h")], [b.x, b.y, b.w, b.h]); }
  pass("the scene: file boxes of one size, in name order inside their folder's box; the project's own files in a row at the frame's bottom");

  // Colors (the owner's choice, Dec 10 2026: color always means which process): a box takes the color of the
  // process that touched it last; a small icon says what was done (an eye read, a pencil written, a plus new);
  // untouched dark; brighter when recent.
  const { mix } = w.mod.look;
  const body = b => w.byId(b.id, t);
  const shade = (b, c) => [mix("#16241c", c, 0.05 + 0.17 * b.s), mix("#16241c", c, 0.22 + 0.78 * b.s)];
  const lastOf = e => [...(e.who ?? [])].sort((x, y) => y[3] - x[3])[0]?.[0];
  const colorOf = id => L.circles.find(c => c.id === id)?.color ?? CAT.procs.find(p => p.id === id)?.hue;
  const err = L.boxes.find(b => b.path === "src/err.rs"), diff = L.boxes.find(b => b.path === "src/diff.rs");
  assert.equal(err.did, "write");
  // (A process gone before this monitor saw it on the map never had a hue: its boxes neutral, DIM.)
  for (const b of L.boxes.filter(x => x.did && !x.sensitive)) {
    const c = colorOf(lastOf(b.entry)) ?? "#6f9a7e";
    assert.deepEqual([opv(body(b), "bg"), opv(body(b), "border_color")], shade(b, c), `${b.path}: the color of the process that touched it last`);
  }
  assert(L.boxes.filter(x => x.did && w.mod.look.PALETTE.includes(x.by)).length >= 3, "boxes in their processes' hues");
  assert(new Set(L.boxes.filter(x => x.did).map(x => x.by)).size >= 3, "in several processes' colors");
  const iconOf = b => t.all.find(n => n.kind === "svg" && near(opv(n, "left"), b.x + b.w - 14 * U - 12 * U, 1e-6) && near(opv(n, "top"), b.y + 14 * U + (13 * U * 1.25 - 12 * U) / 2, 1e-6));
  assert.equal(opv(iconOf(err), "src"), "mods/comet/icons/pencil.svg", "written: a pencil");
  assert.equal(opv(iconOf(diff), "src"), "mods/comet/icons/eye.svg", "read: an eye");
  assert.equal(opv(iconOf(err), "text_color"), err.by, "the icon in the box's color");
  const made = CAT.files.find(f => f.did === "new" && !f.folder), madeBox = L.boxes.find(b => b.path === made.path);
  assert.equal(opv(iconOf(madeBox), "src"), "mods/comet/icons/plus.svg", "new: a plus");
  assert.deepEqual([opv(body(madeBox), "bg"), opv(body(madeBox), "border_color")], shade(madeBox, madeBox.by), "new: its toucher's color too");
  // Two processes on one file: the box takes the later one's color.
  const two = L.boxes.find(b => (b.entry.who ?? []).length >= 2 && new Set(b.entry.who.map(x => colorOf(x[0]))).size >= 2);
  if (two) assert.equal(two.by, colorOf(lastOf(two.entry)), `${two.path}: the later toucher's color`);
  // A deleted file's box stays a while, its name crossed out (DESIGN.md §13.3).
  const goneName = t.all.find(n => text(n) === made.path.split("/").pop() && has(n, "line_through"));
  assert(made.gone && goneName, "a deleted file's name is crossed out");
  await w.hover(madeBox.id);
  assert(text(w.byId("hint-text")).includes("deleted") && !text(w.byId("comet-hint")).includes("double-click"), "and no double-click opens it");
  await w.hover(madeBox.id, false);
  const untouched = CAT.files.find(f => !f.folder && !f.did);
  if (untouched) { const n = w.byId(`file:${untouched.path}`, t); assert.deepEqual([opv(n, "bg"), opv(n, "border_color")], ["#16241c", "#22352a"], "untouched: dark"); }
  // Brightness (H1: its ticks left, as it was its age): 0.15 + 0.85 x ticks left / 180, the space's first picture
  // counting each box's touches as at its last touch.
  const touched = L.boxes.filter(b => b.did).sort((a, b) => healthOf(b.entry, CAT.at) - healthOf(a.entry, CAT.at));
  for (const b of touched) assert(near(b.s, 0.15 + 0.85 * healthOf(b.entry, CAT.at, w.mod.view.unseenAlerts(CAT).some(a => a.path === b.path) ? null : 1) / 180, 1e-9), `${b.path}: its brightness from its ticks left (${b.s})`);
  assert(touched[0].s > touched.at(-1).s, "the healthiest is the brightest");
  const hot = L.boxes.find(b => b.hot);
  if (hot) assert(t.all.some(n => near(opv(n, "left"), hot.x - 2 * U) && near(opv(n, "top"), hot.y - 2 * U)), "a box touched in the last second glows");
  pass("the scene: a box in the color of the process that touched it last, an icon for what was done (eye read, pencil written, plus new), dark untouched, brightness how recently");

  // The meter (H1): the box's ticks left, full at 180 (3 x 60), files and outside boxes alike; a folder's its healthiest
  // file's.
  // (An unseen alert's box keeps its ticks: none is taken.)
  const heldP = new Set(w.mod.view.unseenAlerts(CAT).map(a => a.path));
  assert(heldP.size >= 1, "the scene has an unseen alert");
  for (const b of [...L.boxes, ...L.oboxes].filter(x => x.did)) assert(near(b.bar, healthOf(b.entry, CAT.at, heldP.has(b.path) ? null : 1) / 180, 1e-9), `${b.path}'s bar is its ticks left (${b.bar})`);
  assert(L.boxes.some(b => b.did && b.bar > 0) && L.oboxes.some(b => b.bar > 0), "some bars drawn");
  for (const c of L.cards.filter(x => x.kind === "card")) {
    const best = Math.max(0, ...[...L.boxes, ...L.cards.filter(x => x.kind === "folded")].filter(b => b.did && b.path.startsWith(c.path + "/")).map(b => b.ticks ?? 0));
    assert(near(c.bar, best / 180, 1e-9), `${c.path}: its healthiest box's bar (${c.bar}, ${best})`);
  }
  pass("the scene: (H1) meters are ticks left, full at 180 (a new box 60, each touch 20 more), files and outside boxes alike; a folder's its healthiest file's");

  // Folded folders: a field of dots like the grid's (the owner, Dec 10 ~05:00: "instead we can have dots in there like
  // how grid looks"): the resting ones its 2.2 px dots in a faint tint of its color (dashed rows in one path), lit cells
  // round in the color of who touched them, a count badge, a chevron.
  const target = L.cards.find(c => c.path === "target");
  assert.equal(target.kind, "folded");
  const field = L.fields.find(f => f.path === "target");
  assert.equal(field.dots, target.entry.cells.length > 0 ? Math.min(target.entry.cells.length, Math.floor(field.w / (12 * U)) * Math.floor(field.h / (12 * U))) : 0);
  const dashed = t.all.filter(n => n.kind === "path" && opv(n, "path").dash && opv(n, "path").w === 2.2 && !w.ancestors(n, t).every(a => S.idOf(a) !== "map-world"));
  assert(dashed.length >= 2, "a dashed path for each folded field");
  assert(dashed.every(n => n.ops.find(o => o[0] === "path")[2] === w.mod.draw.FIELD_REST && near(opv(n, "path").dash[0], 2.2, 1e-9)), "the grid's dots, in a faint tint of its color");
  const tp = dashed.map(n => opv(n, "path")).find(p => p.calls.length === 2 * field.runs.length);
  assert(tp, "the field's rows are one path: a move and a line a row");
  assert.equal(field.lit.length, target.entry.cells.filter(v => v > 0).length, "every lit cell a dot");
  const litDots = t.all.filter(n => field.lit.some(c => near(opv(n, "left"), c.x - opv(n, "size") / 2, 1e-6) && near(opv(n, "top"), c.y - opv(n, "size") / 2, 1e-6)) && opv(n, "bg") === field.color);
  assert(litDots.length === field.lit.length && litDots.every(n => near(opv(n, "rounded"), opv(n, "size") / 2, 1e-9) && opv(n, "size") >= 2.2), `lit cells round, never squares (${litDots.length} of ${field.lit.length})`);
  const badge = t.all.find(n => text(n) === commas(target.count));
  assert(badge, "a badge with the count");
  assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/chevron.svg" && near(opv(n, "left"), target.x + 14 * U)), "a › before the name");
  pass("the scene: folded folders (target, .git) as a dot field like the grid's: its 2.2 px dots in a faint tint (dashed rows in one paint_path), lit cells round in their process's color, never squares, a count badge, a › before the name");

  // Outside: a dashed band under the frame, its title, the crossed-out eye with the hidden reads, the sensitive file red with a glow.
  const band = w.byId("band", t);
  assert(has(band, "border_dashed"), "the outside band is dashed");
  assert(opv(band, "top") > L.frame.y + L.frame.h, "under the frame");
  assert(text(band).startsWith("outside") && text(band).includes(commas(CAT.hidden_reads)), "outside, and how many library reads aren't drawn");
  assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/eye-off.svg" && w.ancestors(n, t).includes(band)), "the crossed-out eye, in the band");
  assert(!t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/eye-off.svg" && !w.ancestors(n, t).includes(band)), "and only there: it means the reads it doesn't draw");
  const key = L.oboxes.find(b => b.sensitive);
  assert.equal(L.oboxes[0], key, "a sensitive file comes first");
  const keyEl = w.byId(key.id, t);
  assert.deepEqual([opv(keyEl, "bg"), opv(keyEl, "border_color")], ["#1a0e0e", "#ff6b6b"], "a sensitive file is red");
  assert(t.all.some(n => near(opv(n, "left"), key.x - 5 * U) && near(opv(n, "top"), key.y - 5 * U) && String(opv(n, "bg")).startsWith("#ff6b6b")), "with a glow");
  // (The comets pass: the scene's big group, ~/.cargo/registry, is cargo's own now: in cargo's count, not a box. The
  // group badge is checked on the scene's other group, in a taller window, after this block.)
  const cargoOwn = L.circles.find(c => c.own?.paths.includes("~/.cargo/registry"));
  assert(cargoOwn && cargoOwn.pr.name === "cargo" && !L.oboxes.some(b => b.path.startsWith("~/.cargo/")), "~/.cargo's places are cargo's own: folded into its count");
  pass("the scene: the dashed outside band under the frame (its eye counts hidden reads), sensitive files first, red, glowing");

  // Circles: at the bottom right of their last file; glowing while running, dim after; count bubbles; families' colors.
  const anchor = b => b.kind === "folded" ? null : { x: b.x + b.w - 28 * U, y: b.y + b.h - 26 * U };
  const kiro = L.circles.find(c => c.pr.name === "kiro");
  // (The comets' look: an agent that has touched nothing for 3 s rests in the strip left of the frame, level with
  // its last file; kiro here last touched err.rs 3 s or more before the picture.)
  const kiroIdle = CAT.at - Math.max(...kiro.pr.trail.map(x => x[1])) >= 3000;
  assert(kiroIdle && kiro.rest, "(kiro idle: resting)");
  assert.deepEqual([kiro.x, kiro.y], [w.mod.comets.GUT / 2, anchor(err).y], "kiro rests in the strip, level with err.rs, the file it touched last");
  assert(L.frame.x === w.mod.comets.GUT && L.band.x === w.mod.comets.GUT, "the frame and the band moved right by the strip's 96 px");
  // A color per process (the owner, Dec 10: "each process should be it's own color"): every circle its own hue.
  const inside = L.circles.filter(c => !c.pr.outside), PAL = w.mod.look.PALETTE;
  assert(inside.length >= 3 && new Set(inside.map(c => c.color)).size === inside.length, `each circle its own hue: ${inside.map(c => c.pr.name + " " + c.color)}`);
  assert(inside.every(c => PAL.includes(c.color)) && !PAL.includes("#ff6b6b") && !PAL.includes("#7d8a83"), "hues from the palette, which has no red or gray");
  for (const c of inside) {
    const tag = w.byId(`tag:${c.id}`, t);
    // (The comets' look: the name in a pill beside the head, its text the pill's first part.)
    if (tag) assert.equal(opv(tag.kidsResolved.find(k => typeof k !== "string"), "text_color"), c.color, `${c.pr.name}: its name in its hue`);
    assert.equal(opv(w.byId(`core:${c.id}`, t), "bg"), c.color, `${c.pr.name}: its fill in its hue`);
  }
  const CM = w.mod.comets, under = n => { const out = []; const go = x => { if (!x || typeof x === "string") return; out.push(x); for (const k of x.kidsResolved ?? []) go(k); }; go(n); return out; };
  for (const c of L.circles) {
    const el = w.byId(c.id, t);
    assert(el, `${c.pr.name}: a circle element keyed by its process's id`);
    assert.deepEqual([opv(el, "left"), opv(el, "top")], [c.x - 40 * U, c.y - 40 * U]);
    const springs = el.ops.filter(o => o[0] === "spring").map(o => o[1]).sort();
    assert.deepEqual(springs, ["left", "top"], "it moves by springs on left and top");
    assert(el.ops.find(o => o[0] === "spring")[2].damping === 1, "no overshoot");
    const core = w.byId(`core:${c.id}`, t);
    assert.equal(opv(core, "opacity"), c.running ? 1 : 0.4, `${c.pr.name}: ${c.running ? "bright while it runs" : "dim once it has ended"}`);
    // (The comets' look: a round head its generation's size, a light spot on it, its name in a pill beside it.)
    assert(has(core, "rounded_full") && near(opv(core, "size"), 2 * CM.headR(c.gen), 1e-9), `${c.pr.name}: a round head of its generation's size (${opv(core, "size")})`);
    if (!c.pr.outside) assert(under(el).some(n => opv(n, "bg") === w.mod.look.mix(c.color, w.mod.look.WHITE, 0.7) && near(opv(n, "size"), CM.headR(c.gen) * 0.84, 1e-9)), `${c.pr.name}: a light spot on its head`);
    const glows = under(el).filter(n => has(n, "rounded_full") && String(opv(n, "bg") ?? "").startsWith(c.color) && opv(n, "bg") !== c.color);
    assert.equal(glows.length, c.running && !c.pr.outside ? 3 : 0, `${c.pr.name}: ${c.running ? "three glows while it runs" : "no glow once it has ended"}`);
    const tag = w.byId(`tag:${c.id}`, t);
    assert.equal(Boolean(tag), c.tag !== false, `${c.pr.name}: a name pill unless it ended among three or more on one file`);
    if (tag) assert(near(opv(tag, "left"), 40 * U + c.name.x - c.x, 1e-9) && near(opv(tag, "top"), 40 * U + c.name.y - c.y, 1e-9) && near(opv(tag, "w"), c.name.w, 1e-9), `${c.pr.name}: its name in a pill where the placer put it`);
    const head = { x: c.x - c.r, y: c.y - c.r, w: 2 * c.r, h: 2 * c.r }, pill = c.name;
    assert(pill.x >= head.x + head.w || pill.x + pill.w <= head.x || pill.y >= head.y + head.h || pill.y + pill.h <= head.y, `${c.pr.name}: the pill beside the head, not on it`);
  }
  const kiroC = L.circles.find(c => c.pr.name === "kiro"), kids0 = L.circles.filter(c => c.up === kiroC.id);
  assert(kiroC.gen === 0 && kids0.length && kids0.every(c => c.gen === 1 && c.r < kiroC.r), "the agent's head big, the commands it ran smaller");
  const counted = L.circles.find(c => c.count > 1);
  assert(counted, "the scene has a circle that stands for several processes");
  assert.equal(text(w.byId(`count:${counted.id}`, t)), String(counted.count), "with its count in its name pill");
  assert(w.ancestors(w.byId(`count:${counted.id}`, t), t).includes(w.byId(`tag:${counted.id}`, t)), "(in the pill)");
  const cat = L.circles.find(c => c.pr.name === "cat");
  assert(cat.alert && !cat.running, "cat read the key: an alert, and it has ended");
  pass("the scene: circles at the bottom right of their last file, keyed by their ids with springs, bright while running and dim after (0.4), each its own hue (its fill and its name); round heads by generation with a light spot, glowing while they run; names in pills beside the heads, the count in the pill");

  // (Programs' own files folded, the default (Try own on): cargo's and rustc's trails ran only between target and
  // ~/.cargo, cargo's own places now, folded into its count with no box: no tail of theirs is left to draw; nvim's
  // still reaches its head. The tails' look is checked with own off below, where the scene keeps every tail.)
  assert(L.circles.some(c => c.tail) && L.circles.filter(c => c.tail).every(c => !["cargo", "rustc"].includes(c.pr.name)), "no tail through cargo's own places");
  {
    // ((T1) Today's bands: Thin trails off. The thin line's look: section (T1) thin trails.)
    const w = await world({ pics: [CAT], shared: { "comet.try": { own: false, thin: false } } });
    const t = await w.frame(), L = w.monitor().L;
    noErrors(w);
    // (A new picture is laid out with the switches too, not only a relayout: take() hands them to the visible set.)
    w.core.push({ ...CAT, seq: CAT.seq + 1 });
    await w.frame();
    assert(w.monitor().pic.seq === CAT.seq + 1 && !w.monitor().L.circles.some(c => c.own), "own off: a new picture folds nothing either");
    // Tails (the owner's pick, mockup-comets.png): solid, tapered bands along the trail's files to the head, in the
    // comet's hue, brightest at the head and fading with distance from it; a launch arc from the parent's head.
    const tailsEl = w.byId("map-tails", t), inTails = under(tailsEl);
    assert(tailsEl, "the tails' own layer");
    // ((U1) A tail's glow under its bands apart: glow:<id>.)
    const glowOf = n => String(S.idOf(n) ?? opv(n, "id") ?? "").startsWith("glow:");
    const bands = inTails.filter(n => n.kind === "path" && opv(n, "path").kind === "fill" && opv(n, "path").calls.some(k => k[0] === "add_polygon") && !glowOf(n));
    const tailed = L.circles.filter(c => c.tail);
    assert(tailed.length >= 3, `comets with tails: ${tailed.length}`);
    assert.equal(bands.length, tailed.reduce((a, c) => a + c.tail.bands.length, 0), "a filled band for each part of each tail");
    assert.equal(inTails.filter(glowOf).length, 0, "(U1) no glow at first (the Try switch Glow is off at first)");
    for (const c of tailed) {
      const mine = bands.filter(n => n.ops.find(o => o[0] === "path")[2] === c.color);
      assert(mine.length >= c.tail.bands.length, `${c.pr.name}: its tail in its hue`);
      const d = c.tail.dense.at(-1);
      assert(near(d.x, c.x, 1e-6) && near(d.y, c.y, 1e-6), `${c.pr.name}: its tail runs to its head`);
      const p0 = c.pts[0], d0 = c.tail.dense[0];
      assert(near(d0.x, p0.x, 1e-6) && near(d0.y, p0.y, 1e-6), `${c.pr.name}: from its first file`);
      const os = c.tail.bands.map(b => b.o);
      for (let i = 1; i < os.length; i++) assert(os[i] < os[i - 1], `${c.pr.name}: fading away from the head`);
      assert(c.tail.bands[0].s0 === 0 && os[0] > 0.8, "brightest at the head");
      const f = c.running ? 1 : 0.5;
      for (const b of c.tail.bands) assert(mine.some(n => near(opv(n, "opacity"), Math.min(1, b.o * f), 1e-9)), `${c.pr.name}: a band at its brightness`);
      assert(near(CM.widthAt(0, c.tw), c.tw, 1e-9) && CM.widthAt(300, c.tw) < c.tw / 2, "widest at the head, thinning with distance");
    }
    assert(!t.all.some(n => n.kind === "path" && opv(n, "path").dash && opv(n, "path").calls.some(k => k[0] === "curve_to")), "no dashed lines");
    const arcs = inTails.filter(n => n.kind === "path" && opv(n, "path").kind === "stroke");
    const arced = L.circles.filter(c => c.arc);
    assert(arced.length >= 2 && arcs.length === arced.length, `a launch arc a child (${arcs.length} of ${arced.length})`);
    for (const c of arced) {
      const a = arcs.find(n => { const k = opv(n, "path").calls; return n.ops.find(o => o[0] === "path")[2] === c.color && near(k[0][1], c.arc.p.x, 1e-6) && near(k[0][2], c.arc.p.y, 1e-6); });
      assert(a, `${c.pr.name}: an arc in its hue from its parent's head`);
      const k = opv(a, "path").calls;
      assert(near(k[1][1], c.arc.q.x, 1e-6) && near(k[1][2], c.arc.q.y, 1e-6) && near(k[1][1], c.pts[0].x, 1e-6), "to where its tail starts");
      assert(near(opv(a, "path").w, Math.max(1, CM.ARC_W), 1e-9) && opv(a, "opacity") === CM.ARC_LIT, "thin and faint");
      const up = L.circles.find(x => x.id === c.up);
      assert(near(c.arc.p.x, up.x, 1e-9) && near(c.arc.p.y, up.y, 1e-9), "(its parent's head)");
    }
    assert(L.trails.every(x => !("crumbs" in x) && !("scrumbs" in x)) && L.circles.every(c => !("head" in c)), "no dots: on the files passed, on the strip, beside the circle");
    const mapEl = w.byId("map-content", t), inMap = under(mapEl);
    assert(mapEl && !inMap.some(n => has(n, "rounded_full")), "no round element in the map's layer (the circles are drawn above it)");
    assert(!inMap.some(n => n.kind === "path" && opv(n, "path").kind === "stroke" && opv(n, "path").calls.some(k => k[0] === "curve_to")), "no lines in the map's own layer: the tails are their own");
    const layerKids = w.byId("map-world", t).kidsResolved.map(k => S.idOf(k) ?? k.kind);
    assert(layerKids.indexOf("map-tails") > layerKids.indexOf("map-content") && layerKids.indexOf("map-tails") < layerKids.indexOf("map-circles"), `the tails over the map's parts, under the heads (${layerKids})`);
    pass("the scene: tails as solid tapered bands (filled polygons) along the trail's files to the head, in the comet's hue, brightest and widest at the head and fading with distance; launch arcs, thin and faint, from the parent's head to the tail's start; no dashes, no dots; over the map's parts, under the heads");
  }
}
// An outside group's count badge (the scene's ~/.local/state, 2 places; its band row is below the 1100 px window).
{
  const w = await world({ pics: [CAT], size: [1800, 1800] });
  const t = await w.frame(), L = w.monitor().L;
  const group = L.oboxes.find(b => b.count > 1);
  assert(group && w.byId(group.id, t), "an outside group, drawn");
  assert(t.all.some(n => text(n) === commas(group.count) && near(opv(n, "left"), group.x + 14 * U)), "a group's count badge");
  pass("the scene: an outside group's count badge");
}

// ---- the hint line: what the pointer is on, in words, and what a click does --
const FAM = picture("families");
const famSpace = riftSpace();
{
  const w = await world({ pics: [FAM], claim: false });
  let t = await w.frame();
  noErrors(w);
  const hintText = () => text(w.byId("comet-hint"));
  // Nothing under the pointer: the keys.
  for (const k of ["j k", "[ ]", "l h", "w", "o", "esc"]) assert(hintText().includes(k), `the hint line lists ${k}`);
  // The mockup's own example.
  const key4 = w.monitor().L.oboxes.find(b => b.sensitive);
  assert(!key4.hot && t.all.some(n => near(opv(n, "left"), key4.x - 5 * U) && String(opv(n, "bg")).startsWith("#ff6b6b")), "a sensitive file glows red even seconds later");
  await w.hover("out:~/.ssh/id_ed25519");
  // ((H1) its ticks left too: an unseen alert's box keeps its 60.)
  assert.equal(text(w.byId("hint-text")), "~/.ssh/id_ed25519 · read 4 s ago by cat (pid 5120), which kiro ran · 60 ticks left · sensitive: reading or writing it is an alert · outside rift");
  assert(hintText().endsWith("click  show in Inspector"), "and on the right what a click does");
  await w.hover("out:~/.ssh/id_ed25519", false);
  assert(hintText().includes("j k"), "the pointer gone: the keys again");
  // A file inside a folder: the pointer off the file onto the folder's own room (its title strip), the folder's words.
  await w.hover("dir:src");
  assert(text(w.byId("hint-text")).startsWith("src/ · 4 files"), text(w.byId("hint-text")));
  await w.hover("file:src/a.rs");
  assert.equal(text(w.byId("hint-text")), "src/a.rs · read just now by claude (pid 6001), in claude's terminal · 14 touches · 180 ticks left");
  assert(hintText().includes("double-click  open in $EDITOR"), "a file's double-click opens it");
  await w.hover("dir:src");
  assert(text(w.byId("hint-text")).startsWith("src/ · 4 files"), "back to the folder it's in");
  await w.hover("dir:src", false);
  // A circle, a folded folder, an outside group, an untouched file.
  const cargo = FAM.procs.find(p => p.name === "cargo");
  await w.hover(`core:${cargo.id}`);
  assert.equal(text(w.byId("hint-text")), "cargo (pid 4710), which kiro ran · running 0:12 · on target");
  await w.hover(`core:${cargo.id}`, false);
  await w.hover("dir:target");
  assert.equal(text(w.byId("hint-text")), "target/ · 2,341 files, folded · written just now by cargo (pid 4710), which kiro ran · 2,341 touches · 180 ticks left");
  await w.hover("dir:target", false);
  await w.hover("out:$TMPDIR/rustdoctest");
  assert(text(w.byId("hint-text")).startsWith("$TMPDIR/rustdoctest · 86 files in it · written 12 s ago by cargo"), text(w.byId("hint-text")));
  await w.hover("out:$TMPDIR/rustdoctest", false);
  await w.hover("file:src/d.rs");
  assert.equal(text(w.byId("hint-text")), "src/d.rs · not touched while watched");
  await w.hover("file:src/d.rs", false);
  const spot = FAM.procs.find(p => p.name === "mdworker");
  await w.hover(`core:${spot.id}`);
  assert(text(w.byId("hint-text")).startsWith("mdworker (pid 7000), from outside rift"), "a process from outside the space says so");
  await w.hover(`core:${spot.id}`, false);
  // The top bar's parts.
  const top = async (id, want, right) => { await w.hover(id); const s = text(w.byId("hint-text")); assert(want.test(s), `${id}: ${s}`); if (right) assert(hintText().endsWith(right), `${id}: ${hintText()}`); await w.hover(id, false); };
  await top("top-alerts", /^1 alert since you last looked: cat \(pid 5120\), which kiro ran touched ~\/\.ssh\/id_ed25519$/, "show the newest  !");
  await top("top-missed", /^missed 120: the watcher dropped that many events because comet-core fell behind/);
  await top("top-mark", /^Watched all the time: off · rift is watched only while this monitor is open$/, "turn it on  W");
  await top("top-gear", /^comet's settings/, "open  ,");
  await top("top-back", /^Back to CATALYST$/, "go back  q");
  await top("band", /^Outside rift: files outside the project · 14,920 reads of the system's own files aren't drawn$/);
  // Hues, not families (the owner, Dec 10): another agent's process a hue of its own; a process from outside the space gray, without a trail.
  const L2 = w.monitor().L, col = name => L2.circles.find(c => c.pr.name === name);
  assert(w.mod.look.PALETTE.includes(col("claude").color) && L2.circles.filter(c => c.color === col("claude").color).length === 1, "another agent's process: a hue of its own too");
  assert.equal(col("mdworker").color, "#7d8a83", "from outside the space: gray");
  assert(!L2.trails.some(x => x.id === col("mdworker").id), "and without a trail");
  const ring = w.byId(`core:${col("mdworker").id}`);
  assert.deepEqual([opv(ring, "bg"), opv(ring, "border_color")], ["#0a100d", "#7d8a83"], "marked as outside: a hollow ring");
  // A circle's tag over a box: the tag is drawn on top, so the pointer there gets the circle's words; off the
  // tag, on the box, the box's.
  // (The comets' look: names in pills beside the heads; the first one whose pill lies over a file box.)
  const kiro = FAM.procs.find(p => p.name === "kiro");
  const spotOr = id => { try { return w.byId(id) ? w.spot(id) : null; } catch { return null; } };
  const overBox = L2.circles.map(c => ({ c, at: spotOr(`tag:${c.id}`) })).filter(x => x.at).map(({ c, at }) => ({ c, at, b: w.parts().find(q => q.id.startsWith("file:") && at.x >= q.x && at.x <= q.x + q.w && at.y >= q.y && at.y <= q.y + q.h) })).find(x => x.b);
  assert(overBox, "(a name pill lies over a box)");
  await w.hover(`tag:${overBox.c.id}`);
  assert(text(w.byId("hint-text")).startsWith(`${overBox.c.pr.name} (pid`), `the tag over the box: the circle's words (${text(w.byId("hint-text"))})`);
  await w.hover(overBox.b.id);
  assert(text(w.byId("hint-text")).startsWith(overBox.b.id.slice(5)), "off the tag: the box's");
  await w.hover(overBox.b.id, false);
  // A double-click said only where it does something: a file opens; a click on a folder goes into it (l).
  for (const [id, dbl] of [["file:src/a.rs", "open in $EDITOR"], ["out:~/.gitconfig", "open in $EDITOR"], ["out:~/.ssh/id_ed25519", null],
    ["out:$TMPDIR/rustdoctest", null], ["dir:src", null], ["dir:target", null], [`core:${kiro.id}`, null]]) {
    await w.hover(id);
    assert(dbl ? hintText().includes(`double-click  ${dbl}`) : !hintText().includes("double-click"), `${id}: ${hintText()}`);
    if (id.startsWith("dir:")) assert(hintText().endsWith("click  go into it  l"), `${id}: a click goes into it: ${hintText()}`);
    await w.hover(id, false);
  }
  // A message (what a key or a click just did) shows over the words of the part under the pointer;
  // it stays when the pointer leaves for nothing, until it moves onto another part, or 6 s pass.
  const fold = "rift is the space's folder: nothing above it here";
  await w.hover("out:~/.gitconfig");
  await w.click("out:~/.gitconfig");
  await w.key("h");
  assert.equal(text(w.byId("hint-text")), fold, "h at the space's folder says there's nothing above it, over the file's own words");
  await w.hover("out:~/.gitconfig", false);
  assert.equal(text(w.byId("hint-text")), fold, "the pointer gone to nothing: the message stays");
  await w.hover("file:src/a.rs");
  assert(text(w.byId("hint-text")).startsWith("src/a.rs"), "the pointer on another part: its words");
  await w.hover("file:src/a.rs", false);
  await w.key("h");
  assert.equal(text(w.byId("hint-text")), fold);
  await w.frame(6100);
  assert(hintText().includes("j k"), "6 s on: the keys again");
  // A picture without the picked part, the pointer on it: the pick goes, and its words.
  const m = w.monitor();
  await w.click("file:src/d.rs");
  await w.hover("file:src/d.rs");
  assert(text(w.byId("comet-inspector")).startsWith("d.rs"));
  const less = JSON.parse(JSON.stringify(FAM));
  less.seq = m.seq + 1;
  less.files = less.files.filter(f => f.path !== "src/d.rs");
  w.core.push(less);
  await w.frame();
  assert.equal(m.sel, null, "the pick gone with its box");
  assert(text(w.byId("comet-inspector")).startsWith("rift") && hintText().includes("j k"), "the Inspector shows the space, the hint line the keys");
  noErrors(w);
  pass("the hint line: what's under the pointer in words (the mockup's \"~/.ssh/id_ed25519 · read 4 s ago by cat (pid 5120), which kiro ran · outside rift\"), what a click does on the right; the keys when it's on nothing; a part's hint under a deeper one comes back");
}

// ---- what's under the pointer, in GPUI's order (the PC's S3: the alert count not found by the pointer) ----
// GPUI (Herdr v0.1.21's vendored div.rs 3257-3300) tells an element with an on_hover that the pointer left it
// when the pointer moves, or at a paint where it's still drawn; an element that isn't drawn any more tells
// nothing, ever. So the monitor's list of parts under the pointer must drop a part that isn't drawn any more
// itself: a box or circle gone, a circle's name tag no longer drawn (a crowded box draws tags only for the
// running ones, and for the picked one), the alert count gone. Left there, a tag (the deepest part) speaks
// over everything after it: the alert count can't be found by the pointer (w.moveTo: GPUI's rules).
{
  const GIT = FAM.procs.find(p => p.name === "git").id, NVIM = FAM.procs.find(p => p.name === "nvim").id;
  const pic = (seq, nvimAt) => { const P = JSON.parse(JSON.stringify(FAM)); P.seq = seq;
    for (const pr of P.procs) { if (pr.id === GIT) pr.at = "src/b.rs"; if (pr.id === NVIM) pr.at = nvimAt; } return P; };
  // src/b.rs holds kiro and git (ended 1.9 s ago): both carry their name tags. Then nvim comes to it: three
  // circles, and git (ended) loses its tag.
  const P1 = pic(FAM.seq, "src/c.rs"), P2 = pic(FAM.seq + 1, "src/b.rs");
  const hintText = w => text(w.byId("hint-text"));
  {
    // The PC's reading as written (a box still in the layout, the picture changed under the pointer): GPUI
    // tells that box it was left at the next paint, since it's still drawn. Not stuck.
    const w = await world({ pics: [P1], claim: false });
    await w.moveTo(["file:src/b.rs", "dir:src"]);
    assert(hintText(w).startsWith("src/b.rs"), hintText(w));
    const P3 = JSON.parse(JSON.stringify(P1));
    P3.seq += 2;
    P3.files.splice(P3.files.findIndex(f => f.path === "src/b.rs"), 0, { path: "src/aa.rs" });
    w.core.push(P3);
    await w.frame();
    assert(w.byId("file:src/b.rs"), "(b.rs still drawn, a place on: aa.rs is under the pointer now)");
    await w.moveTo(["file:src/aa.rs", "dir:src"]);
    assert(hintText(w).startsWith("src/aa.rs"), hintText(w));
    await w.moveTo(["top-alerts"]);
    assert.equal(w.monitor().topHover()?.el, "top-alerts");
    assert(hintText(w).startsWith("1 alert since you last looked"), hintText(w));
    noErrors(w);
  }
  {
    // A tag the next picture doesn't draw, under the pointer: no exit from GPUI; the pointer then on the
    // alert count finds it.
    const w = await world({ pics: [P1], claim: false });
    assert(w.byId(`tag:${GIT}`), "(git's tag drawn)");
    await w.moveTo([`tag:${GIT}`, "file:src/b.rs", "dir:src"]);
    assert(hintText(w).startsWith("git (pid"), hintText(w));
    w.core.push(P2);
    await w.frame();
    assert(!w.byId(`tag:${GIT}`) && w.byId(`core:${GIT}`), "(three circles on b.rs: git, ended, has no tag)");
    await w.moveTo(["file:src/b.rs", "dir:src"]);
    assert(hintText(w).startsWith("src/b.rs"), `the tag gone from under the pointer: the box's words (${hintText(w)})`);
    await w.moveTo(["top-alerts"]);
    assert.equal(w.monitor().topHover()?.el, "top-alerts", `the alert count found by the pointer (${w.monitor().hovers.map(h => h.el)})`);
    assert(hintText(w).startsWith("1 alert since you last looked"), hintText(w));
    noErrors(w);
  }
  {
    // The picked circle's tag (drawn for a tagless circle while it's picked), gone on a key under the pointer.
    const w = await world({ pics: [P2], claim: true });
    await w.moveTo([`core:${GIT}`, "file:src/b.rs", "dir:src"]);
    await w.click(`core:${GIT}`);
    assert(w.byId(`tag:${GIT}`), "(picked: its tag drawn)");
    await w.moveTo([`tag:${GIT}`, "file:src/b.rs", "dir:src"]);
    assert(hintText(w).startsWith("git (pid"), hintText(w));
    // (A picture meanwhile: still picked, its tag still drawn and under the pointer: its words stay.)
    w.core.push({ ...JSON.parse(JSON.stringify(P2)), seq: P2.seq + 1 });
    await w.frame();
    assert(w.byId(`tag:${GIT}`) && hintText(w).startsWith("git (pid"), `the picked circle's tag still speaks: ${hintText(w)}`);
    await w.key("escape");
    assert(!w.byId(`tag:${GIT}`), "(Esc: not picked, no tag)");
    // (After a key GPUI reads nothing as hovered at the next paint: the parts still drawn are told; the tag isn't.)
    await w.moveTo([]);
    await w.moveTo(["top-alerts"]);
    assert.equal(w.monitor().topHover()?.el, "top-alerts", `the alert count found by the pointer (${w.monitor().hovers.map(h => h.el)})`);
    assert(hintText(w).startsWith("1 alert since you last looked"), hintText(w));
    noErrors(w);
  }
  {
    // The alert count gone under the pointer (a picture with nothing unseen): the keys, not "0 alerts".
    const w = await world({ pics: [P1], claim: false });
    await w.moveTo(["top-alerts"]);
    assert(hintText(w).startsWith("1 alert since you last looked"));
    // (A picture still with an alert: the count still drawn under the pointer, its words stay.)
    w.core.push({ ...JSON.parse(JSON.stringify(P1)), seq: P1.seq + 4 });
    await w.frame();
    assert(hintText(w).startsWith("1 alert since you last looked"), `the alert count still under the pointer speaks: ${text(w.byId("comet-hint"))}`);
    w.core.push({ ...JSON.parse(JSON.stringify(P1)), seq: P1.seq + 5, unseen: 0 });
    await w.frame();
    assert(!w.byId("top-alerts"), "(no alert count)");
    await w.moveTo([]);
    assert(text(w.byId("comet-hint")).includes("j k"), `the keys again: ${text(w.byId("comet-hint"))}`);
    noErrors(w);
  }
  pass("what's under the pointer, in GPUI's order: a part still drawn is told it was left (a box moved under a still pointer); one no longer drawn never is, so the monitor drops it itself (a crowded box's tag the next picture doesn't draw, the picked circle's tag gone on Esc, the alert count gone): the pointer then finds the alert count, or the keys show");
}

{
  // A sensitive file in the project (a .env, touched: an alert) is red and glows, as one outside does.
  const cat = FAM.procs.find(p => p.name === "cat");
  const ENV = JSON.parse(JSON.stringify(FAM));
  ENV.files.splice(ENV.files.findIndex(f => f.path === "src/a.rs"), 0, { path: "src/.env", did: "read", last: FAM.at - 5000, score: 1, who: [[cat.id, "read", 1, FAM.at - 5000]] });
  ENV.alerts.push({ path: "src/.env", proc: cat.id, at: FAM.at - 5000 });
  const w = await world({ pics: [ENV], claim: false });
  const t = await w.frame(), b = w.monitor().L.boxes.find(x => x.path === "src/.env"), el = w.byId("file:src/.env", t);
  assert(b.sensitive && !b.hot, "the engine marks only outside files: an alert marks it");
  assert.deepEqual([opv(el, "bg"), opv(el, "border_color")], ["#1a0e0e", "#ff6b6b"], "red");
  assert(t.all.some(n => near(opv(n, "left"), b.x - 5 * U) && near(opv(n, "top"), b.y - 5 * U) && String(opv(n, "bg")).startsWith("#ff6b6b")), "glowing seconds after the touch");
  await w.hover("file:src/.env");
  assert(text(w.byId("hint-text")).includes("sensitive: reading or writing it is an alert"), text(w.byId("hint-text")));
  assert(!text(w.byId("comet-hint")).includes("double-click"), "no double-click opens it");
  noErrors(w);
}
{
  // Project files can be sensitive in a picture too (contract.md: a .env in the project, marked by the engine):
  // red and glowing like outside ones, untouched and with no alert; said so; Enter doesn't open it.
  const P = JSON.parse(JSON.stringify(FAM));
  P.files.splice(P.files.findIndex(f => f.path === "src/a.rs"), 0, { path: "src/.env", sensitive: true });
  assert(!P.alerts.some(a => a.path === "src/.env"));
  const w = await world({ pics: [P], claim: false });
  const t = await w.frame(), b = w.monitor().L.boxes.find(x => x.path === "src/.env"), el = w.byId("file:src/.env", t);
  assert(b.sensitive && !b.did && !b.hot, "sensitive as the engine marks it");
  assert.deepEqual([opv(el, "bg"), opv(el, "border_color")], ["#1a0e0e", "#ff6b6b"], "red");
  assert(t.all.some(n => near(opv(n, "left"), b.x - 5 * U) && near(opv(n, "top"), b.y - 5 * U) && String(opv(n, "bg")).startsWith("#ff6b6b")), "with a glow");
  assert(t.all.some(n => text(n) === ".env" && opv(n, "text_color") === "#ffd6d6"), "its name in the sensitive color");
  await w.hover("file:src/.env");
  assert.equal(text(w.byId("hint-text")), "src/.env · not touched while watched · sensitive: reading or writing it is an alert");
  assert(!text(w.byId("comet-hint")).includes("double-click"), "no double-click opens it");
  await w.click("file:src/.env");
  w.h.ran.length = 0;
  await w.key("enter");
  assert(!w.h.ran.some(x => x.name === "tab.new") && text(w.byId("hint-text")).includes("sensitive file: comet doesn't open it"), "Enter refuses it");
  await w.click("file:src/.env", 2);
  assert(!w.h.ran.some(x => x.name === "tab.new"), "and so does a double-click");
  noErrors(w);
}
{
  // Families (the comets' look): pointing at a comet, or picking it, lights it, the comets it came from and the ones
  // it started; the rest dims (tails, heads, names, launch arcs). The pointer in GPUI's order: the canvas entered,
  // then the moves over the head and on to the box under it. The tails are drawn again only when the lit family
  // changes.
  const w = await world({ pics: [FAM], claim: false });
  const m = w.monitor(), L = m.L, CM = w.mod.comets, name = v => v.constructor.name;
  const cargo = L.circles.find(c => c.pr.name === "cargo"), kiro = L.circles.find(c => c.pr.name === "kiro"), claude = L.circles.find(c => c.pr.name === "claude");
  const lit = (c, fam) => !fam || fam.has(c.id);
  const look = (fam, what) => {
    const t = w.tree(), tl = w.byId("map-tails", t), paths = t.all.filter(n => n.kind === "path" && w.ancestors(n, t).includes(tl));
    for (const c of L.circles) {
      const f = c.running ? 1 : 0.5, on = lit(c, fam);
      // ((T1) A thin tail's pieces as its bands: strokes.)
      if (c.tail) for (const b of c.tail.line ?? c.tail.bands) assert(paths.some(n => opv(n, "path").kind === (c.tail.line ? "stroke" : "fill") && n.ops.find(o => o[0] === "path")[2] === c.color && near(opv(n, "opacity"), Math.min(1, b.o * (on ? 1 : CM.DIM_TAIL) * f), 1e-9)),
        `${what}: ${c.pr.name}'s tail ${on ? "at its own brightness" : "dimmed"}`);
      if (c.arc) assert(paths.some(n => opv(n, "path").kind === "stroke" && n.ops.find(o => o[0] === "path")[2] === c.color && opv(n, "opacity") === (on ? CM.ARC_LIT : CM.ARC_DIM)), `${what}: ${c.pr.name}'s launch arc ${on ? "lit" : "dim"}`);
      const core = w.byId(`core:${c.id}`, t);
      assert(near(opv(core, "opacity"), (on ? 1 : CM.DIM_HEAD) * (c.running ? 1 : 0.4), 1e-9), `${what}: ${c.pr.name}'s head ${on ? "lit" : "dim"} (${opv(core, "opacity")})`);
      const tag = w.byId(`tag:${c.id}`, t);
      if (tag) assert(near(opv(tag, "opacity"), on ? (c.running ? 1 : 0.55) : CM.DIM_NAME, 1e-9), `${what}: ${c.pr.name}'s name ${on ? "lit" : "dim"}`);
    }
  };
  look(null, "nothing pointed at");
  // The pointer onto cargo's head: GPUI tells the canvas it's entered, then the move.
  await w.moveTo([`core:${cargo.id}`, `file:${cargo.on.path ?? ""}`].filter(id => w.byId(id)));
  assert.equal(m.canvas.hot?.el, `core:${cargo.id}`, "(the pointer on cargo's head)");
  const fam = CM.familyOf(L.circles, cargo.id);
  assert(fam.has(cargo.id) && fam.has(kiro.id) && !fam.has(claude.id) && L.circles.some(c => c.up === cargo.id && fam.has(c.id)), `cargo's family: kiro that ran it, what it started; not claude (${[...fam]})`);
  assert(["TailsPart", "CirclesPart"].every(n => w.rendered.map(name).includes(n)), `the tails and heads drawn again (${w.rendered.map(name)})`);
  look(fam, "pointing at cargo");
  // A move within the head: the same family, the tails not drawn again.
  w.fire(w.canvasNode(), "on_mouse_move", w.canvasEvent({ x: w.spot(`core:${cargo.id}`).x + 1, y: w.spot(`core:${cargo.id}`).y }));
  await w.frame();
  assert(!w.rendered.map(name).includes("TailsPart"), `a move within the head: the tails not drawn again (${w.rendered.map(name)})`);
  // Off the head, onto the box under it: everything lit again.
  const box = L.boxes.find(b => w.byId(b.id) && w.topAt(w.spot(b.id)) === b.id);
  await w.moveTo([box.id]);
  assert(m.canvas.hot?.el !== `core:${cargo.id}` && w.rendered.map(name).includes("TailsPart"), "off the head: drawn again");
  look(null, "pointing at a box");
  // Picked: its family lit while the pointer is on no comet; Esc clears it.
  await w.click(`core:${claude.id}`);
  await w.moveTo([box.id]);
  look(CM.familyOf(L.circles, claude.id), "claude picked");
  await w.key("escape");
  look(null, "the pick cleared");
  noErrors(w);
  pass("families: pointing at a comet (the canvas entered, then the move over its head) lights it, the comets it came from and the ones it started, the rest dims (tails to 0.28, heads 0.3, names 0.35, launch arcs 0.13); a move within the head draws nothing again, off it onto the box everything is lit again; a picked comet's family lit while the pointer is on no comet");
}
{
  // The dots option (settings' trail_style): read from comet-core settings as the copy starts and again when shared
  // comet.settings.at changes; "lines" while the engine has no such key. Dots every 10 px of arc length, growing
  // toward the head, along the same path; the bands gone.
  const w = await world({ pics: [FAM], claim: false });
  const m = w.monitor(), L = m.L, CM = w.mod.comets;
  const tails = () => { const t = w.tree(), tl = w.byId("map-tails", t), kids = t.all.filter(n => n !== tl && w.ancestors(n, t).includes(tl));
    return { bands: kids.filter(tailPath), dots: kids.filter(n => has(n, "rounded_full")) }; };
  assert(w.core.calls.some(c => c[0] === "settings" && c.length === 1), "comet-core settings read as the copy starts");
  assert.equal(m.trailStyle, "lines", "an engine without trail_style: lines");
  assert(tails().bands.length > 0 && tails().dots.length === 0, "(bands, no dots)");
  // The engine says dots, but nothing changed comet.settings.at: still lines.
  w.core.settings.trail_style = "dots";
  await w.frame(100);
  assert.equal(m.trailStyle, "lines", "not read again until comet.settings.at changes");
  const n0 = w.core.calls.filter(c => c[0] === "settings").length;
  S.setShared("comet.settings.at", Date.now());
  await w.frame(50);
  await w.frame(50);
  assert.equal(w.core.calls.filter(c => c[0] === "settings").length, n0 + 1, "read again once comet.settings.at changed");
  assert.equal(m.trailStyle, "dots");
  const { bands, dots } = tails();
  assert.equal(bands.length, 0, "no bands with dots");
  const want = L.circles.filter(c => c.tail).reduce((a, c) => a + CM.dotsOf(c.tail.dense, c.tw).length, 0);
  assert(want > 0 && dots.length === want, `a dot every 10 px of each tail (${dots.length} of ${want})`);
  for (const c of L.circles.filter(c => c.tail)) {
    const ds = CM.dotsOf(c.tail.dense, c.tw);
    for (let i = 1; i < ds.length; i++) {
      assert(ds[i].r <= ds[i - 1].r + 1e-9, `${c.pr.name}: growing toward the head`);
      const d = c.tail.dense, back = ds.length;
      assert(back > 0);
    }
    if (ds.length > 3) assert(ds[0].r > ds.at(-1).r, `${c.pr.name}: the dots by the head bigger than its oldest`);
    const mine = dots.filter(n => opv(n, "bg") === c.color);
    assert(mine.length >= ds.length, `${c.pr.name}: its dots in its hue`);
    // (10 px of arc length apart: the mockup's; straight across, a little less where the path bends.)
    assert(near(Math.hypot(ds[0].x - c.x, ds[0].y - c.y), 10 * U, 1.5), `${c.pr.name}: the first dot 10 px back from the head`);
    for (let i = 1; i < ds.length; i++) assert(Math.hypot(ds[i].x - ds[i - 1].x, ds[i].y - ds[i - 1].y) <= 10 * U + 1e-6, `${c.pr.name}: a dot every 10 px`);
  }
  // Back to lines.
  w.core.settings.trail_style = "lines";
  S.setShared("comet.settings.at", Date.now() + 1);
  await w.frame(50);
  await w.frame(50);
  assert(m.trailStyle === "lines" && tails().dots.length === 0 && tails().bands.length > 0, "lines again on the next change");
  noErrors(w);
  pass("the dots option: comet-core settings read as the copy starts and again when comet.settings.at changes (lines while the engine has no trail_style); dots every 10 px along the same path, growing toward the head, in the comet's hue; lines again on the next change");
}
{
  // Where agents rest (the comets' look; the owner's answers taken as suggested, Dec 10): left of the frame and the
  // band, which moved right by its 96 px, an agent or a terminal's shell that has touched nothing itself for 3 s
  // rests level with its last file (a shell that touched nothing itself: its processes' newest file), without a
  // tail, its name to its right; an agent's own terminal shell gets no comet (the agent stands for it); a shell
  // whose processes touched nothing in the space gets none.
  const at = FAM.at, P = JSON.parse(JSON.stringify(FAM));
  // (kiro read a.rs before b.rs: a tail of two files, gone once it rests.)
  P.procs.find(p => p.name === "kiro").trail = [["src/a.rs", at - 1500], ["src/b.rs", at - 500]];
  // (kiro's terminal shell touched a file of its own: still no comet.)
  Object.assign(P.procs.find(p => p.name === "bash" && p.parent == null && p.agent === "kiro"), { at: "src/c.rs", trail: [["src/c.rs", at - 200]] });
  P.procs.push({ ...P.procs.find(p => p.name === "zsh"), id: "9000@1796731729000", pid: 9000, terminal: "t4" },
    { ...P.procs.find(p => p.name === "nvim"), id: "9000@1796731729000/ls", pid: 9001, name: "ls", parent: "9000@1796731729000", terminal: "t4", at: "~/.gitconfig", trail: [["~/.gitconfig", at - 5000]] });
  const w = await world({ pics: [P], claim: false });
  const m = w.monitor(), CM = w.mod.comets, GUT = CM.GUT, byName = (L, n) => L.circles.filter(c => c.pr.name === n);
  let L = m.L;
  const anchorY = path => { const b = L.where(path); return b.y + b.h - 26 * U; };
  assert(L.frame.x === GUT && L.band.x === GUT && L.boxes.every(b => b.x >= GUT) && L.oboxes.every(b => b.x >= GUT), "the frame, the band and every box right of the strip");
  const kiro = byName(L, "kiro")[0], zsh = byName(L, "zsh"), nvim = byName(L, "nvim")[0];
  assert(!kiro.rest && kiro.x > GUT && kiro.tail, "kiro touched b.rs half a second ago: on its file with its tail, not resting");
  assert.equal(zsh.length, 1, `one zsh comet: the one whose nvim touched the space, not t4's whose ls touched only ~/.gitconfig (${zsh.map(c => c.id)})`);
  assert(zsh[0].pr.terminal === "t2" && zsh[0].rest && zsh[0].x === GUT / 2 && near(zsh[0].y, anchorY("src/b.rs"), 1e-9), "t2's shell rests in the strip, level with b.rs (nvim's file: it touched none itself)");
  assert(!zsh[0].tail && !L.trails.some(x => x.id === zsh[0].id), "resting: no tail");
  assert(zsh[0].name.side === "r" || zsh[0].name.x > zsh[0].x, "its name to its right");
  assert(nvim.up === zsh[0].id && nvim.arc && near(nvim.arc.p.x, GUT / 2, 1e-9), "nvim's launch arc from its shell's head in the strip");
  assert(!L.circles.some(c => c.pr.name === "bash" && c.pr.parent == null), "the agents' own terminal shells (kiro's, claude's) get no comet");
  assert(w.mod.look.PALETTE.includes(zsh[0].color) && L.circles.filter(c => c.color === zsh[0].color).length === 1, "the resting shell in a hue of its own");
  assert(w.byId(zsh[0].id) && w.byId(`core:${zsh[0].id}`), "(drawn)");
  // 3 s on with no new picture: kiro and claude have touched nothing for 3 s: they rest too, level with their files.
  await w.frame(3000);
  L = m.L;
  const k2 = byName(L, "kiro")[0], c2 = byName(L, "claude")[0];
  assert(k2.rest && k2.x === GUT / 2 && near(k2.y, anchorY("src/b.rs"), 1e-9) && !k2.tail, `3 s later kiro rests, level with b.rs (${k2.x}, ${k2.y})`);
  // (Level with its file, or pushed down just enough to clear a head resting above it.)
  assert(c2.rest && c2.x === GUT / 2 && c2.y >= anchorY("src/a.rs") - 1e-9 && c2.y <= anchorY("src/a.rs") + 2 * 40 * U, `and claude, level with a.rs (${c2.y} for ${anchorY("src/a.rs")})`);
  const ys = L.circles.filter(c => c.rest).map(c => c.y).sort((a, b) => a - b);
  for (let i = 1; i < ys.length; i++) assert(ys[i] - ys[i - 1] >= 40 * U - 1e-9, `resting heads apart (${ys})`);
  assert(byName(L, "cargo")[0] && !byName(L, "cargo")[0].rest, "cargo, not an agent or a shell, never rests");
  noErrors(w);
  pass("where agents rest: the frame and the band 96 px right; an agent or a terminal's shell idle 3 s rests in the strip at its middle, level with its last file (a shell: its processes' newest), without a tail, its name to its right, its children's launch arcs from there; kiro and claude rest 3 s after their last touch with no new picture; an agent's own terminal shell gets no comet, nor a shell whose processes touched nothing in the space");
}
{
  // The Try switches (the owner, Dec 10 ~04:40: shared comet.try, each a boolean, a missing key on): arcs, wrappers,
  // family, rest and sizes (own is the visible set's).
  const under = n => { const out = []; const go = x => { if (!x || typeof x === "string") return; out.push(x); for (const k of x.kidsResolved ?? []) go(k); }; go(n); return out; };
  const by = (L, n) => L.circles.filter(c => c.pr.name === n), arcsIn = w => under(w.byId("map-tails")).filter(n => n.kind === "path" && opv(n, "path").kind === "stroke" && opv(n, "path").calls.some(k => k[0] === "curve_to"));
  const on = await world({ pics: [FAM], claim: false });
  const L0 = on.monitor().L, CM = on.mod.comets, PAL = on.mod.look.PALETTE;
  assert(L0.circles.some(c => c.arc) && arcsIn(on).length > 0, "(all on: launch arcs)");
  assert(!L0.circles.some(c => c.pr.name === "bash"), "(all on: the wrapper bash folded into the chain)");
  assert(new Set(L0.circles.map(c => c.r)).size > 1, "(all on: sizes by generation)");
  const a = await world({ pics: [FAM], claim: false, shared: { "comet.try": { arcs: false } } });
  assert(a.monitor().L.circles.every(c => !c.arc) && arcsIn(a).length === 0, "arcs off: no launch arcs");
  const wr = await world({ pics: [FAM], claim: false, shared: { "comet.try": { wrappers: false } } });
  const Lw = wr.monitor().L, bash = Lw.circles.find(c => c.pr.name === "bash" && c.pr.parent != null);
  assert(bash, "wrappers off: kiro's bash (it touched no file) gets a comet");
  const cargoW = by(Lw, "cargo")[0];
  assert(cargoW.up === bash.id && bash.up === by(Lw, "kiro")[0].id && bash.gen === 1 && cargoW.gen === 2, `in the chain: kiro › bash › cargo (${bash.gen}, ${cargoW.gen})`);
  assert(!bash.tail && PAL.includes(bash.color) && Lw.circles.filter(c => c.color === bash.color).length === 1, "without a tail, in a hue of its own");
  assert(!Lw.circles.some(c => c.pr.parent == null && c.pr.name === "bash"), "an agent's own shell still gets none");
  const f = await world({ pics: [FAM], claim: false, shared: { "comet.try": { family: false } } });
  const cargoF = by(f.monitor().L, "cargo")[0];
  await f.moveTo([`core:${cargoF.id}`]);
  assert.equal(f.monitor().canvas.hot?.el, `core:${cargoF.id}`, "(the pointer on cargo's head)");
  for (const c of f.monitor().L.circles) assert(near(opv(f.byId(`core:${c.id}`), "opacity"), c.running ? 1 : 0.4, 1e-9), `family off: ${c.pr.name} not dimmed`);
  const r = await world({ pics: [FAM], claim: false, shared: { "comet.try": { rest: false } } });
  assert(!r.monitor().L.circles.some(c => c.rest) && by(r.monitor().L, "zsh").length === 0, "rest off: no resting comets (t2's shell, which touched nothing itself, none)");
  await r.frame(3000);
  const kR = by(r.monitor().L, "kiro")[0];
  assert(!kR.rest && kR.x > CM.GUT, "rest off: kiro stays on its last file 3 s on");
  const z = await world({ pics: [FAM], claim: false, shared: { "comet.try": { sizes: false } } });
  assert(z.monitor().L.circles.every(c => c.r === CM.headR(1) && c.tw === CM.tailW(1)), "sizes off: every comet one size");
  // Switched while it shows: laid out again.
  S.setShared("comet.try", { sizes: false, arcs: false });
  await z.frame(50);
  await z.frame(50);
  assert(z.monitor().L.circles.every(c => !c.arc) && arcsIn(z).length === 0, "a switch changed while it shows: the map laid out again");
  for (const x of [on, a, wr, f, r, z]) noErrors(x);
  pass("the Try switches (shared comet.try, a missing key on): arcs off, no launch arcs; wrappers off, node, bun and sh get comets in the chain (no tail, a hue of their own); family off, pointing dims nothing; rest off, idle agents stay on their last file; sizes off, every comet one size; a change while it shows lays the map out again");
}
{
  // An ended process stays on the map 5 s, dim, then leaves with its trail; the Inspector's list keeps it.
  const w = await world({ pics: [FAM], claim: false });
  const m = w.monitor(), cat = FAM.procs.find(p => p.name === "cat"), git = FAM.procs.find(p => p.name === "git");
  assert(m.L.circles.some(c => c.id === cat.id) && w.byId(cat.id), "cat ended 3.9 s ago: on the map");
  assert.equal(opv(w.byId(`core:${cat.id}`), "opacity"), 0.4, "dim");
  assert(m.L.trails.some(x => x.id === cat.id), "with its trail");
  await w.hover(`core:${cat.id}`);
  assert(text(w.byId("hint-text")).startsWith("cat (pid 5120)"));
  const onBox = m.L.circles.find(c => c.id === cat.id).on.id;
  await w.frame(2100);
  assert(!text(w.byId("hint-text")).startsWith("cat (pid") && m.canvas.hot?.el === onBox && w.topAt(m.canvas.ptr) === onBox,
    `its words go with it (the pointer was on it): the box it sat on speaks now (${text(w.byId("comet-hint"))})`);
  assert(!m.L.circles.some(c => c.id === cat.id) && !w.byId(cat.id), "5 s after it ended it's gone from the map");
  assert(!m.L.trails.some(x => x.id === cat.id), "and its trail");
  assert(!m.hues.of.has(cat.id) && m.hues.of.has(git.id), "its hue freed as it goes, with no new picture (git's kept)");
  assert(m.L.circles.some(c => c.id === git.id), "git, which ended 2 s after it, not yet");
  await w.frame(2100);
  assert(!m.L.circles.some(c => c.id === git.id), "then git");
  // (A2b, contract.md Dec 10 ~05:10: the Inspector lists the comets on screen.)
  assert(!w.byId(`insp-proc:${cat.id}`) && !w.byId(`insp-proc:${git.id}`), "gone from the map, gone from the Inspector's comet list");
  noErrors(w);
  pass("the review's map fixes: a sensitive file in the project (by an alert, or as the engine marks it) red and glowing, never opened; an ended process leaves the map 5 s after it ended (and the Inspector's comet list, A2b); the deeper of two parts under the pointer speaks; a double-click said only where it does something; a message stays over the hint until the pointer moves onto another part");
}

// ---- the Inspector -----------------------------------------------------------
{
  const w = await world({ pics: [FAM], claim: false });
  let t = await w.frame();
  const insp = () => w.byId("comet-inspector");
  // Nothing picked: the space's processes, running first, each a click away.
  assert(text(insp()).startsWith("rift"), "nothing picked: the space");
  const listed = w.ids(x => x.startsWith("insp-proc:"));
  assert(listed.length >= 6, "its processes listed");
  const cargo = FAM.procs.find(p => p.name === "cargo");
  t = await w.click(`core:${cargo.id}`);
  const s = text(insp());
  assert(s.startsWith("cargo0:12"), `the name and how long it has run: ${s.slice(0, 30)}`);
  assert(text(w.byId("insp-command")).startsWith("$ cargo test"), "the command");
  for (const [k, v] of [["pid", "4710"], ["parent", "kirobash"], ["tab", "rifttab 1"], ["started", new Date(cargo.started).toISOString().slice(11, 19)]])
    assert(s.includes(k + v), `${k}: ${v}`);
  assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/chevron.svg" && w.ancestors(n, t).includes(insp())), "the parent chain drawn with a › between");
  assert(s.includes("1,530read") && s.includes("1,204") && s.includes("2,427written") && s.includes("86"), "files read and written, with how many outside (↗)");
  assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/out.svg"), "the ↗ drawn");
  const bars = w.byId("insp-bars", t);
  const cargoColor = w.monitor().L.circles.find(c => c.id === cargo.id)?.color;
  const up = bars.kidsResolved.filter(k => opv(k, "bg") === cargoColor && opv(k, "opacity") === 0.7), down = bars.kidsResolved.filter(k => opv(k, "bg") === cargoColor && opv(k, "opacity") === 0.45);
  assert(up.length === cargo.last30.read.filter(v => v > 0).length && down.length === cargo.last30.written.filter(v => v > 0).length, "the last 30 s: reads up, writes down, in its own color");
  assert(s.includes("children") && s.includes("rustc ×12") && s.includes("running"), "its children, with the count");
  assert(s.includes("files") && s.includes("target/2,341") && s.includes("~/.cargo/registry1,204") && s.includes("$TMPDIR/rustdoctest86"), "its files with counts");
  assert(s.includes("now") && s.includes("1 s") && s.includes("12 s"), "and how long ago");
  assert(w.byId(`insp-file:~/.cargo/registry`, t), "each file a row with an id");
  // A click on a child row shows that child.
  const rustc = FAM.procs.find(p => p.name === "rustc");
  await w.hover(`insp-child:${rustc.id}`);
  assert(text(w.byId("hint-text")).startsWith("rustc (pid"), "a child row's words");
  await w.click(`insp-child:${rustc.id}`);
  assert(text(insp()).startsWith("rustc ×12"), "a child row shows the child");
  assert(!w.byId(`insp-child:${rustc.id}`) && text(w.byId("comet-hint")).includes("j k"), "the row went away under the pointer: its words too");
  // A file: who read or wrote it, how often, when.
  await w.click("out:~/.ssh/id_ed25519");
  const f = text(insp());
  assert(f.startsWith("~/.ssh/id_ed25519"), f.slice(0, 40));
  assert(f.includes("lastread 4 s ago") && f.includes("touched1 time") && f.includes("alerta sensitive file") && f.includes("whereoutside rift"), f);
  assert(f.includes("whocat (pid 5120)read4 s"), "who touched it, how often, when");
  await w.click("file:src/a.rs");
  assert(text(insp()).includes("claude (pid 6001)read ×2") && text(insp()).includes("rustc (pid 4720)read ×12"), "each toucher with how often");
  S.call(w.root, "event", cx => w.monitor().select("dir:target", cx));
  await w.frame();
  assert(text(insp()).startsWith("target/") && text(insp()).includes("files2,341"), "a folded folder (picked with j k): its files' count");
  noErrors(w);
  pass("the Inspector: for a process its name and running time, command, pid, parent chain (kiro › bash), tab (rift › tab 1), start, files read and written with how many outside, the last 30 s as bars, its children and its files with counts and how long ago; for a file who read or wrote it, how often, when");
}

// ---- every key, and its mouse way --------------------------------------------
{
  const w = await world({ pics: [FAM], claim: false });
  let t = await w.frame();
  const m = w.monitor();
  assert(!m.kb.is_focused(), "(Herdr gives a new layout's keyboard to the window first)");
  await S.advance(200);
  assert(m.kb.is_focused(), "the monitor takes the keyboard once it's shown");
  // Something else took it (a popup over the monitor closed): a pointer move over the monitor takes it back.
  w.h.keyboard = null;
  w.fire(w.tree().root, "on_mouse_move", { position: { x: 1, y: 1 }, modifiers: {} });
  assert(m.kb.is_focused(), "a pointer move takes the keyboard back");
  w.h.keyboard = null;
  await w.command("focus");
  assert(m.kb.is_focused(), "and so does Herdr's focus command");
  // ctrl-b is Herdr's (bound globally): even if one came, the monitor wouldn't take it.
  for (const [k, mods] of [["ctrl-b", { control: true }], ["cmd-k", { platform: true }], ["alt-j", { alt: true }]]) {
    const r = await w.key(k, { modifiers: mods });
    assert(!r.stopped, `${k} goes on to Herdr`);
  }
  // j k: the next or previous box (and back round); each brought into view (the view follows it when it would leave it).
  const order = m.L.order.map(x => x.id);
  let r = await w.key("j");
  assert(r.handled && r.stopped && m.sel === order[0], "j: the first box");
  await w.key("j");
  assert.equal(m.sel, order[1]);
  await w.key("k"); await w.key("k");
  assert.equal(m.sel, order.at(-1), "k goes round to the last");
  const last = m.L.order.at(-1), cv = m.canvas, onScreen = b => (b.x - cv.v.x) * cv.v.z >= 0 && (b.y - cv.v.y) * cv.v.z >= 0
    && (b.x + b.w - cv.v.x) * cv.v.z <= cv.w && (b.y + b.h - cv.v.y) * cv.v.z <= cv.h;
  assert(onScreen(last), `the last box brought into view: ${JSON.stringify(cv.v)} for ${JSON.stringify([last.x, last.y, last.w, last.h])}`);
  // A press on the monitor's parts stops before the block (window_drag would move the window); the top bar's empty part drags it.
  for (const id of ["file:src/b.rs", "dir:src", "map-scroll", "comet-inspector", "comet-hint", "top-gear", "top-back", "top-mark", "top-dock", "top-close", "comet-body", "comet-nest", "nest-more"]) {
    const hit = w.bubble(w.byId(id), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    assert(!hit.includes(w.tree().root), `a press on ${id} doesn't reach the window's drag`);
  }
  for (const id of ["top-path:", "top-drag"]) assert(w.bubble(w.byId(id), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} }).includes(w.tree().root), `a press on the top bar's empty part (${id}) does`);
  // Mouse: a click on a box picks it; on the map's empty space clears.
  await w.click("file:src/b.rs");
  assert.equal(m.sel, "file:src/b.rs");
  assert.equal(opv(w.byId("file:src/b.rs"), "border_color"), "#e8efe9", "the picked box is outlined");
  await w.click("map-scroll");
  assert.equal(m.sel, null, "a click on the map's empty space clears it");
  await w.click("file:src/b.rs");
  await w.key("escape");
  assert.equal(m.sel, null, "Esc clears it");
  // [ ]: running circles only, in the order they started.
  const running = m.L.circles.filter(c => c.running).sort((a, b) => a.pr.started - b.pr.started || (a.id < b.id ? -1 : 1));
  await w.key("]");
  assert.equal(m.sel, `circle:${running[0].id}`, "] the first running circle");
  await w.key("]");
  assert.equal(m.sel, `circle:${running[1].id}`);
  await w.key("[");
  assert.equal(m.sel, `circle:${running[0].id}`);
  await w.key("[");
  assert.equal(m.sel, `circle:${running.at(-1).id}`, "[ goes round");
  assert(!m.L.circles.filter(c => !c.running).some(c => `circle:${c.id}` === m.sel));
  const cat = FAM.procs.find(p => p.name === "cat");
  await w.click(`core:${cat.id}`);
  assert.equal(m.sel, `circle:${cat.id}`, "a click on a circle picks it, ended or not");
  assert(w.byId(cat.id).kidsResolved.some(k => opv(k, "border_color") === "#e8efe9"), "a white ring round the picked circle");
  await w.click(`tag:${cat.id}`).catch(() => null);
  // l on a picked folder goes into it, h back up (picking the folder it came out of); the rest in "folders and life".
  S.call(w.root, "event", cx => m.select("dir:src", cx));
  await w.key("l");
  assert(m.nav.folder === "src" && m.L.root === "src" && !m.L.cards.some(c => c.path === "src"), "l goes into src: the map shows it alone");
  await w.key("h");
  assert(m.nav.folder === "" && m.sel === "dir:src", "h back up, src picked");
  // (A double-click just after the folder changed does nothing: its second click would land on the new map.)
  await S.advance(900);
  // Enter: the file in $EDITOR, in a new tab of the space; a double-click does the same.
  w.h.ran.length = 0;
  await w.click("file:src/b.rs");
  await w.key("enter");
  const tab = w.h.ran.find(x => x.name === "tab.new");
  assert(tab, "Enter opens a tab");
  assert.deepEqual([tab.args.space, tab.args.name, tab.args.folder], [RIFT, "b.rs", `${famSpace.folder}/src`]);
  assert.deepEqual(tab.args.argv.slice(0, 3), ["exec", "sh", "-c"], "exec'd by the tab's shell, so quitting the editor ends the tab");
  assert.equal(tab.args.argv.at(-1), `${famSpace.folder}/src/b.rs`);
  assert(text(w.byId("hint-text")).startsWith("Opened src/b.rs in your editor"), "and says where it went");
  w.h.ran.length = 0;
  await w.click("file:src/c.rs", 2);
  assert(w.h.ran.find(x => x.name === "tab.new")?.args.argv.at(-1).endsWith("/src/c.rs"), "a double-click on a file opens it too");
  for (const [id, why] of [["out:~/.ssh/id_ed25519", "sensitive"], ["out:$TMPDIR/rustdoctest", "files: Enter opens one file"]]) {
    w.h.ran.length = 0;
    await w.click(id);
    await w.key("enter");
    assert(!w.h.ran.some(x => x.name === "tab.new"), `${id}: no tab`);
    assert(text(w.byId("hint-text")).includes(why), `${id}: ${text(w.byId("hint-text"))}`);
  }
  await w.click("out:~/.gitconfig");
  w.h.ran.length = 0;
  await w.key("enter");
  assert.equal(w.h.ran.find(x => x.name === "tab.new")?.args.argv.at(-1), "~/.gitconfig", "an outside file as comet writes it (the shell expands ~)");
  await w.advance?.(0);
  // The editor runs as git runs $EDITOR: its words, then the file as one argument; ~ and $TMPDIR expanded.
  const EDIT = tab.args.argv[3];
  const sh = (ed, file, env = {}) => spawnSync("sh", ["-c", EDIT, "sh", file], { env: { PATH: process.env.PATH, HOME: "/home/x", TMPDIR: "/tmp/t/", EDITOR: ed, ...env }, encoding: "utf8" });
  assert.equal(sh("echo", "/a dir/two  spaces.rs").stdout, "/a dir/two  spaces.rs\n", "the file stays one argument");
  assert.equal(sh("printf '<%s>' --wait", "/f").stdout, "<--wait></f>", "an editor with its own words (code --wait)");
  assert.equal(sh("echo", "~/.gitconfig").stdout, "/home/x/.gitconfig\n", "~ is the home");
  assert.equal(sh("echo", "$TMPDIR/x/y").stdout, "/tmp/t/x/y\n", "$TMPDIR is the temp folder");
  assert.equal(sh("echo", "/f", { VISUAL: "printf '[%s]'" }).stdout, "[/f]", "$VISUAL first, as RAM's Files");
  const bare = spawnSync("sh", ["-c", EDIT, "sh", "$TMPDIR/x/y"], { env: { PATH: process.env.PATH, HOME: "/home/x", EDITOR: "echo" }, encoding: "utf8" });
  assert.equal(bare.stdout, "/tmp/x/y\n", "no $TMPDIR set: /tmp");
  const own = spawnSync("sh", ["-c", EDIT, "sh", "/f"], { env: { PATH: process.env.PATH, EDITOR: "sh -c 'echo $$' x" }, encoding: "utf8" });
  assert.equal(own.stdout.trim(), String(own.pid), "the editor takes sh's place (exec), so quitting it ends the tab");
  // a and the alert count: the newest alert's file.
  await w.key("escape");
  await w.key("!", { key_char: "!" });
  assert.equal(m.sel, "out:~/.ssh/id_ed25519", "a: the newest alert's file");
  const two = JSON.parse(JSON.stringify(FAM));
  two.seq += 1;
  two.alerts.unshift({ path: "~/.gitconfig", proc: FAM.procs.find(p => p.name === "git").id, at: FAM.at - 2000 });
  two.alerts.push({ path: "$TMPDIR/rustdoctest", proc: FAM.procs.find(p => p.name === "cargo").id, at: FAM.at - 12000 });
  w.core.push(two);
  await w.frame();
  await w.key("escape");
  await w.key("!", { key_char: "!" });
  assert.equal(m.sel, "out:~/.gitconfig", "of several alerts, the newest");
  await w.key("escape");
  await w.click("top-alerts");
  assert.equal(m.sel, "out:~/.gitconfig", "a click on the alert count does the same");
  // , and the gear: comet's settings.
  w.h.overlays.length = 0;
  await w.key(",", { key_char: "," });
  await w.click("top-gear");
  assert.equal(w.h.overlays.length, 2);
  for (const o of w.h.overlays) assert.deepEqual([o.mod, o.kind, o.props.role], ["comet", "dialog", "settings"]);
  // W and the mark: watched all the time, on and off (comet-core always ID on|off). The mark changes at once,
  // before comet-core answers, and a picture made before the engine read the change doesn't turn it back.
  // The mark is a pin (the crossed-out eye is the outside band's), lit (cyan) while watched all the time.
  const mark = () => { const icon = w.byId("top-mark").kidsResolved[0]; assert.equal(opv(icon, "src"), "mods/comet/icons/pin.svg");
    return opv(icon, "text_color") === "#6fe3d3" && opv(w.byId("top-mark"), "bg") !== "#00000000" ? "on" : opv(icon, "text_color") === "#6f9a7e" ? "off" : "?"; };
  w.fire(w.tree().root, "on_key_down", { key: "w", keystroke: "shift-w", key_char: "W", modifiers: { shift: true, control: false, alt: false, platform: false, function: false } });
  w.draw();
  assert.equal(mark(), "on", "the mark lit at once: watched all the time");
  await w.frame();
  assert.deepEqual(w.core.calls.filter(c => c[0] === "always").at(-1), ["always", RIFT, "on"]);
  // (comet.always.at: the change's time, written once comet-core took it, so RAM asks `always` again.)
  const at1 = w.h.shared.get("comet.always.at");
  assert(Number.isFinite(at1) && Math.abs(at1 - Date.now()) < 5000, `W wrote comet.always.at (${at1})`);
  const stale = { ...JSON.parse(JSON.stringify(FAM)), seq: m.seq + 1 };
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
  assert.equal(text(w.byId("hint-text")), "rift is watched only while this monitor is open", "and says so, over the mark's own words");
  await w.hover("top-mark", false);
  await S.advance(2100);
  w.core.push({ ...stale, seq: stale.seq + 1, space: { ...stale.space, always: true } });
  await w.frame();
  assert.equal(mark(), "on", "2 s on, the pictures say again");
  // A change comet-core refuses writes nothing.
  w.core.mode = "no_engine";
  await w.key("W", { key: "w", key_char: "W", modifiers: { shift: true } });
  await w.frame();
  assert(w.core.calls.filter(c => c[0] === "always").length === 3 && writes() === 2, "a refused change writes no comet.always.at");
  w.core.mode = "ok";
  noErrors(w);
  pass("keys and their mouse ways: j k next/previous box (brought into view) and a click on a box; [ ] the running circles and a click on a circle; l into a folder and h back up; Enter and a double-click open the file in $EDITOR in a tab of its own (refused for sensitive files and groups); a and the alert count; o and the gear; w and the mark; Esc and a click on empty map; ctrl-b and other chords left to Herdr");
}

// ---- the top bar: room for the window buttons, the name, the counts, the buttons ----
{
  for (const z of [1, 0.7]) {
    const w = await world({ pics: [FAM], zoom: z });
    const top = w.byId("comet-top"), first = top.kidsResolved[0];
    assert.equal(opv(first, "w"), Math.ceil(100 / z), `zoom ${z}: ${Math.ceil(100 / z)} px for the window buttons (100 points)`);
    assert.equal(S.idOf(top.kidsResolved[1]), "top-chip");
    assert.equal(S.idOf(top.kidsResolved[2]), "top-path");
    assert.deepEqual(w.ids(x => x.startsWith("top-")), ["top-chip", "top-path", "top-path:", "top-drag", "top-find", "top-find-text", "top-kind:read", "top-kind:write", "top-kind:new", "top-kind:gone", "top-whole", "top-missed", "top-alerts", "top-mark", "top-look", "top-gear", "top-follow", "top-insp", "top-dock", "top-back", "top-close"],
      "the mark chip, the path (the space's folder), the search bar, the kind chips, the whole-space button, missed N, the alerts, the mark, (LM1) the Look button, the gear, follow's crosshair, the Inspector's button, the dock button, ← RAM, the ✕");
    assert.equal(text(w.byId("top-alerts")), "1");
    assert.equal(text(w.byId("top-missed")), "missed 120");
    assert.equal(text(w.byId("top-back")), "CATALYST");
    noErrors(w);
  }
  const w = await world({ pics: [CAT] });
  assert.deepEqual(w.ids(x => x.startsWith("top-")), ["top-chip", "top-path", "top-path:", "top-drag", "top-find", "top-find-text", "top-kind:read", "top-kind:write", "top-kind:new", "top-kind:gone", "top-whole", "top-alerts", "top-mark", "top-look", "top-gear", "top-follow", "top-insp", "top-dock", "top-back", "top-close"], "no missed events: no missed N");
  {
    // Linux: a margin where macOS has its window buttons, and the window's own buttons where the system draws none.
    const w = await world({ pics: [FAM], win: { platform: "linux", buttons: true } });
    const top = w.byId("comet-top");
    assert.equal(opv(top.kidsResolved[0], "w"), 16 * U, "a 16 px margin");
    assert.deepEqual(w.ids(x => x.startsWith("top-win-")), ["top-win-min", "top-win-max", "top-win-close"], "minimize, maximize and close");
    assert.equal(S.idOf(top.kidsResolved.at(-1)), "top-win-close", "at the right end");
    for (const [id, command, words] of [["top-win-min", "window.minimize", "Minimize the window"], ["top-win-max", "window.maximize", "Maximize the window, or back"],
      ["top-win-close", "window.close", "Close the window"]]) {
      await w.hover(id);
      assert.equal(text(w.byId("hint-text")), words);
      await w.hover(id, false);
      assert(!w.bubble(w.byId(id), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} }).includes(w.tree().root), `a press on ${id} doesn't drag the window`);
      w.h.ran.length = 0;
      await w.click(id);
      assert.deepEqual(w.h.ran.map(x => x.name), [command], `${id} runs ${command}`);
    }
    noErrors(w);
    const w2 = await world({ pics: [FAM], win: { platform: "linux", buttons: false } });
    assert.deepEqual(w2.ids(x => x.startsWith("top-win-")), [], "where the system draws them: none of its own");
    assert.equal(opv(w2.byId("comet-top").kidsResolved[0], "w"), 16 * U);
    noErrors(w2);
  }
  pass("the top bar: room for macOS's window buttons (100 points at any zoom), the path (the space's name first), missed N when the watcher dropped events, the red alert count, the always-watched mark, the gear, the dock button, ← RAM and the ✕; on Linux a margin, and the window's own buttons where the system draws none");
}

// ---- ← RAM --------------------------------------------------------------------
{
  for (const [back, names, want] of [[null, undefined, "ram"], ["traveler", ["main", "ram", "comet", "traveler"], "traveler"], ["gone", undefined, "ram"],
    ["comet", undefined, "ram"], [null, ["main", "comet"], "main"], ["gone", ["main", "comet", "traveler"], "main"], ["comet", ["comet", "traveler"], "main"]]) {
    const w = await world({ pics: [FAM], layouts: names, shared: back ? { "comet.back": back } : {} });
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
  pass("← CATALYST: layout.switch to shared comet.back, or, when it's unset, gone or comet itself, to ram when there's a ram layout, else to main (the button and the hint line name it, the ram layout as CATALYST)");
}

// ---- folders: a click, l or Enter goes into one, h back up, g s to the space's folder, the path (part M2) ----
// The map lays out the folder entered alone (layout.js root), nested from there; every call names the folders on
// the way to it (`next --unfold`: comet-core ignores one it doesn't fold) and those it folds that the nesting
// shows as boxes (deep and small enough), a level at a time.
{
  const D = deep(), SP = D.space.id, DEEPER = "app/ui/forms/deeper";
  const w = await world({ spaces: [riftSpace({ id: SP, name: "web", folder: "/Users/owner/web" })], pics: [D] });
  const m = w.monitor(), card = p => m.L.cards.find(c => c.path === p), nexts = () => nextsOf(w);
  w.core.inside[DEEPER] = ["a.ts", "b.ts", "c.ts", "d.ts", "e.ts", "f.ts", "g.ts"].map((n, i) => ({ path: `${DEEPER}/${n}`,
    ...(i === 2 ? { did: "read", last: D.at - 200, score: 1 } : i === 6 ? { did: "write", last: D.at - 100, score: 2 } : {}) }));
  assert.equal(m.pic.space.depth, 4, "(comet-core says the deepest file is 4 folders down)");
  assert.equal(m.nav.nestNow(), 3, "three levels of boxes by default");
  assert(card(DEEPER).kind === "folded" && !nexts().some(c => c.includes("--unfold")), "the fourth level a field of dots, nothing asked");
  // A click on app: the map shows app alone, its path in the frame's title and the top bar, asked for at once
  // (no --after) with the folders on the way (app) and the one the nesting now shows as a box (deeper: 3 levels below app).
  const n0 = nexts().length;
  await w.hover("dir:app");
  assert(text(w.byId("comet-hint")).endsWith("click  go into it  l"), text(w.byId("comet-hint")));
  await w.hover("dir:app", false);
  await w.click("dir:app");
  assert(m.nav.folder === "app" && m.L.root === "app" && !card("app") && card("app/ui") && card("app/ui/forms"), "app alone, nested from there");
  assert(m.L.frame.title === "/Users/owner/web/app", m.L.frame.title);
  assert.deepEqual(nexts()[n0], nq(SP, null, "app", DEEPER), "asked at once with --unfold app and the folder the nesting opens (a short wait for a while)");
  assert(card(DEEPER).kind === "card" && m.L.boxes.filter(b => b.path.startsWith(DEEPER + "/")).length === 7, "deeper drawn as a box, its 7 files in it");
  assert(!m.L.boxes.some(b => b.path === "package.json") && !card("assets"), "nothing outside app on the map");
  assert.deepEqual(w.ids(x => x.startsWith("top-path:")), ["top-path:", "top-path:app"], "the path: the space's name, then app");
  assert(text(w.byId("top-path")).startsWith("web") && text(w.byId("top-path")).endsWith("app"), text(w.byId("top-path")));
  await w.hover("top-path:");
  assert.equal(text(w.byId("hint-text")), "web · ~/web · the space's folder");
  assert(text(w.byId("comet-hint")).endsWith("click  go there  g s"), text(w.byId("comet-hint")));
  await w.hover("top-path:", false);
  await w.hover("top-path:app");
  assert(text(w.byId("hint-text")).startsWith("app/ · the folder shown") && !text(w.byId("comet-hint")).includes("click"), "the last part: the folder shown, no click");
  await w.hover("top-path:app", false);
  assert(w.bubble(w.byId("top-path:app"), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} }).includes(w.tree().root), "(a press on it drags the window, as the name did)");
  assert.deepEqual(w.core.unfolds.at(-1), ["app", DEEPER], "every call names them (comet-core keeps nothing between calls)");
  // < : one level fewer: deeper is a field again, asked for no more.
  const n1 = nexts().length;
  await w.key("<", { key_char: "<" });
  assert(m.nav.nestNow() === 2 && card(DEEPER).kind === "folded" && !m.nav.deep.size, "2 levels: deeper folded again");
  assert.deepEqual(nexts()[n1], nq(SP, null, "app"), "asked at once without it");
  assert.equal(text(w.byId("hint-text")), "2 levels of boxes");
  // l on a picked folder goes into it; Enter on a folder too; l on a file opens it, as Enter does (Files' l).
  S.call(w.root, "event", cx => m.select("dir:app/ui", cx));
  await w.key("l");
  assert.equal(m.nav.folder, "app/ui");
  S.call(w.root, "event", cx => m.select("dir:app/ui/forms", cx));
  await w.key("enter");
  assert.equal(m.nav.folder, "app/ui/forms", "Enter on a folder goes into it");
  w.h.ran.length = 0;
  S.call(w.root, "event", cx => m.select("file:app/ui/forms/field.ts", cx));
  await w.key("l");
  assert.equal(w.h.ran.find(x => x.name === "tab.new")?.args.argv.at(-1), "/Users/owner/web/app/ui/forms/field.ts", "l on a file opens it in $EDITOR");
  assert.deepEqual(w.ids(x => x.startsWith("top-path:")), ["top-path:", "top-path:app", "top-path:app/ui", "top-path:app/ui/forms"]);
  // A part of the path goes there, the folder on the way back down picked; h up one; g s the space's folder.
  await w.hover("top-path:app");
  assert.equal(text(w.byId("hint-text")), "app/ · a folder above the one shown", "a part above: go there");
  await w.hover("top-path:app", false);
  await w.click("top-path:app");
  assert(m.nav.folder === "app" && m.sel === "dir:app/ui", `the path's app: there, app/ui picked (${m.nav.folder}, ${m.sel})`);
  await w.key("h");
  assert(m.nav.folder === "" && m.sel === "dir:app", "h: up one, app picked");
  await w.key("h");
  assert(m.nav.folder === "" && text(w.byId("hint-text")) === "web is the space's folder: nothing above it here", "h at the top says so");
  await w.click("dir:app");
  await w.click("dir:app/ui");
  const r1 = await w.key("g", { key_char: "g" });
  assert(r1.stopped && m.nav.chord === "g" && text(w.byId("hint-text")).startsWith("g, then s: back to web's folder"), "g waits for its second key, the hint line says which");
  await w.key("s", { key_char: "s" });
  assert(m.nav.folder === "" && m.sel === "dir:app" && !m.nav.chord, "g s: the space's folder, the folder on the way picked");
  await w.key("g", { key_char: "g" });
  await w.key("x", { key_char: "x" });
  assert(!m.nav.chord && m.nav.folder === "" && text(w.byId("hint-text")).startsWith("g x isn't a key here: g s goes back"), "g, then another key: nothing (said)");
  await w.key("g", { key_char: "g" });
  await w.key("escape");
  assert(!m.nav.chord && m.sel === "dir:app", "g, then Esc: cancelled, the pick kept");
  await w.key("g", { key_char: "g" });
  await w.key("s", { key_char: "s" });
  assert.equal(text(w.byId("hint-text")), "Already at web's folder");
  // The root part's click: the space's folder (as g s).
  await w.click("dir:app");
  await w.click("top-path:");
  assert(m.nav.folder === "" && m.sel === "dir:app", "the space's name in the path: back at its folder");
  noErrors(w);
}
{
  // A folder comet-core folds, entered (assets: 2,412 files, more than the nesting opens by itself and more than the
  // 2,000 file boxes a layout holds): asked for with --unfold assets at once, said so, its first files drawn and
  // "+N more"; g s back, assets picked. > past the deepest file says so; < at 1 too; the control's ‹ › do the same,
  // with their words. (The merge: M2 wrote it for 300 file boxes, 412 files; the budget is 2,000 now, RD-19, RD-36.)
  const D = deep(), SP = D.space.id;
  D.files.find(f => f.path === "assets").count = 2412;
  const w = await world({ spaces: [riftSpace({ id: SP, name: "web", folder: "/Users/owner/web" })], pics: [D] });
  const m = w.monitor(), card = p => m.L.cards.find(c => c.path === p), nexts = () => nextsOf(w);
  assert(card("assets").kind === "folded" && !m.nav.deep.has("assets"), "2,412 files: a field of dots, not opened by the nesting");
  const n0 = nexts().length;
  await w.click("dir:assets");
  assert.deepEqual(nexts()[n0], nq(SP, null, "assets"), "asked for at once with --unfold assets");
  assert(text(w.byId("hint-text")).startsWith("Opening assets/: asking comet-core for its files"), text(w.byId("hint-text")));
  assert.equal(m.L.boxes.length, 1999, "its first 1,999 files");
  // (The view fitted to them as they came, far out, where the box's words are too small to draw; at 100% they are.)
  const mb = m.L.more.find(x => x.id === "more:files");
  assert(m.canvas.v.z < 0.3 && text(w.byId("more:files")) === "", `fitted far out as the files came (${m.canvas.v.z})`);
  S.call(w.root, "event", cx => m.canvas.set({ x: mb.x - 40, y: mb.y - 40, z: 1 }, cx, true));
  await w.frame();
  assert.equal(text(w.byId("more:files")), "+413 more");
  await w.hover("more:files");
  assert.equal(text(w.byId("hint-text")), "413 more files in assets/ itself aren't drawn, to keep the map quick");
  await w.hover("more:files", false);
  await w.key("g", { key_char: "g" });
  await w.key("s", { key_char: "s" });
  assert(m.nav.folder === "" && m.sel === "dir:assets" && !nexts().at(-1).includes("--unfold"), "back at the top, assets picked, asked without it");
  // The nesting's limits: > up to the deepest file (4 here), < down to 1; the control's parts say the same.
  for (const k of [">", ">"]) await w.key(k, { key_char: k });
  assert.equal(m.nav.nestNow(), 4);
  assert.equal(text(w.byId("hint-text")), "4 levels of boxes: as deep as the folders in web go", "> at the deepest file says so");
  assert(m.nav.deep.has("app/ui/forms/deeper"), "4 levels: deeper asked for with its files (it's 4 folders down)");
  await w.hover("nest-more");
  assert.equal(text(w.byId("hint-text")), "Nesting: 4 levels of boxes, as deep as the folders in web go");
  await w.hover("nest-more", false);
  await w.hover("nest-fewer");
  assert.equal(text(w.byId("hint-text")), "Nesting: 4 levels of boxes · one fewer: 3 levels");
  assert(text(w.byId("comet-hint")).endsWith("click  one fewer  <"), text(w.byId("comet-hint")));
  await w.hover("nest-fewer", false);
  for (let i = 0; i < 3; i++) await w.click("nest-fewer");
  assert(m.nav.nestNow() === 1 && text(w.byId("nest-value")) === "1", "the control's ‹ three times: 1 level");
  await w.key("<", { key_char: "<" });
  assert.equal(text(w.byId("hint-text")), "1 level of boxes: the fewest");
  assert(card("app").kind === "card" && card("app/ui").kind === "folded" && card("app/ui").nested, "1 level: app a box, app/ui a field of dots (folded by the nesting)");
  await w.hover("dir:app/ui");
  assert(text(w.byId("hint-text")).startsWith("app/ui/ · 9 files, folded: deeper than 1 level (> shows more)"), text(w.byId("hint-text")));
  assert(text(w.byId("comet-hint")).endsWith("click  go into it  l"), "and a click goes into it");
  await w.hover("dir:app/ui", false);
  await w.click("nest-more");
  assert.equal(m.nav.nestNow(), 2, "the control's › one more");
  // A double-click on a folder: its first click goes in; its second lands on the new map and does nothing.
  w.h.ran.length = 0;
  await w.click("dir:app");
  await w.click("file:app/main.ts", 2);
  assert(m.nav.folder === "app" && !w.h.ran.some(x => x.name === "tab.new"), "no editor opened by a double-click's second click");
  await S.advance(900);
  await w.click("file:app/main.ts", 2);
  assert(w.h.ran.some(x => x.name === "tab.new"), "a double-click later opens the file");
  // The folder shown gone from the project: back at the space's folder, said so.
  const G = JSON.parse(JSON.stringify(D));
  G.seq = D.seq + 5;
  G.files = G.files.filter(f => !f.path.startsWith("app"));
  w.core.push(G);
  await w.frame();
  await w.frame();
  assert(m.nav.folder === "" && m.L.root === "", "back at the space's folder");
  assert.equal(text(w.byId("hint-text")), "app/ isn't there any more: back at web's folder");
  // The place: written as it changes (the folder, the pick, the nesting), per space.
  assert.deepEqual(w.h.shared.get(`comet.place.${SP}`), { folder: "", sel: null, nest: 2, whole: true }, "(whole: the whole space, as the harness keeps it for the older checks)");
  noErrors(w);
}
{
  // The folder entered holds 500 folders (node_modules): the first 199 drawn (200 folder boxes a layout holds), one
  // box saying how many more. (The merge: M2 wrote it for 60 folder boxes; the budget is 200 now, RD-19, RD-36. The
  // whole map in view first: the canvas builds what's in view, and node_modules is far down.)
  const B = big(), NM = "node_modules";
  B.files.splice(B.files.findIndex(f => f.path === "target"), 0, { path: NM, folder: true, folded: true, count: 27500, more: true,
    cells: Array.from({ length: 300 }, (_, i) => i % 9 ? 0 : 0.5), did: "read", last: B.at - 5000, score: 40 });
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [2200, 1300], view: "fit" });
  w.core.inside[NM] = Array.from({ length: 500 }, (_, i) => ({ path: `${NM}/pkg${String(i).padStart(3, "0")}`, folder: true, folded: true, count: 55,
    cells: [0, 0.5, 0], did: "read", last: B.at - 6000, score: 1 }));
  const m = w.monitor();
  await w.click(`dir:${NM}`);
  await w.frame();
  assert(m.nav.folder === NM && m.L.cards.length === 199, `199 folder boxes (${m.L.cards.length})`);
  const md = m.L.more.find(x => x.id === "more:dirs");
  S.call(w.root, "event", cx => m.canvas.set({ x: md.x - 40, y: md.y - 40, z: 1 }, cx, true));
  await w.frame();
  assert.equal(text(w.byId("more:dirs")), "+301 more");
  await w.hover("more:dirs");
  assert.equal(text(w.byId("hint-text")), "301 more folders in node_modules/ itself aren't drawn, to keep the map quick");
  noErrors(w);
}
{
  // A comet-core built before --unfold refuses it: a folder it lists opens all the same (the picture has its
  // files), one it folds can't (said so, picked); the map keeps its picture meanwhile.
  const D = deep(), DEEPER = "app/ui/forms/deeper";
  const w = await world({ spaces: [riftSpace({ id: D.space.id })], pics: [D] });
  w.core.old = true;
  const m = w.monitor();
  await w.click("dir:app");
  await w.frame();
  assert(w.core.refused.some(c => c.includes("--unfold")), "(it refused --unfold)");
  assert(m.state === "ok" && m.L.root === "app" && card0(m, "app/ui")?.kind === "card", "app shown all the same");
  assert(!w.core.calls.at(-1).includes("--unfold"), "asked again without it");
  await w.click("dir:app/ui");
  await w.click("dir:app/ui/forms");
  await w.click(`dir:${DEEPER}`);
  assert(m.nav.folder === "app/ui/forms" && m.sel === `dir:${DEEPER}` && text(w.byId("hint-text")).includes("can't list its files"), "one it folds: picked, said why");
  await w.hover(`dir:${DEEPER}`);
  assert(!text(w.byId("comet-hint")).includes("go into it"), "and not offered");
  await w.hover(`dir:${DEEPER}`, false);
  // A folder the nesting folds (not comet-core: its files are in the picture) opens all the same.
  S.call(w.root, "event", cx => m.nav.go("app", null, cx));
  await w.frame();
  for (let i = 0; i < 2; i++) await w.key("<", { key_char: "<" });
  assert(card0(m, "app/ui/forms")?.kind === "folded" && card0(m, "app/ui/forms").nested, "(1 level: app/ui/forms folded by the nesting)");
  await w.click("dir:app/ui/forms");
  assert(m.nav.folder === "app/ui/forms" && m.L.root === "app/ui/forms", `a folder the nesting folds: entered (${m.nav.folder})`);
  noErrors(w);
}
function card0(m, p) { return m.L.cards.find(c => c.path === p); }
pass("folders: a click, l or Enter goes into one (the map shows it alone, nested from there; its path in the frame and the top bar), h up one and g s to the space's folder (each picking the folder it came out of), a part of the path goes there; asked for at once with --unfold for every folder on the way and those the nesting opens (a level at a time; not one with more files than the map draws); < > from 1 to the deepest file (the control's ‹ › too), deeper folders fields of dots; l on a file opens it; a double-click's second click lands on nothing; the folder gone: back at the top; 500 folders: +N more; an older comet-core: the folders it lists open");

// ---- folded boxes as comet-core sends them (contract.md, Dec 9 ~15:15) ---------------------------------
// A folder deleted while watched (gone: a time, or true) crossed out while the picture has it (comet-core keeps
// it 10 s), nothing to open; a count comet-core stopped making ("more": at least that many) written 100,000+; a
// folder it didn't count (count null) drawn with no number, its hint saying so.
{
  const FB = JSON.parse(JSON.stringify(FAM));
  FB.files.splice(FB.files.findIndex(f => f.path === "Cargo.toml"), 0,
    { path: "Library", folder: true, folded: true, count: null, cells: [] },
    { path: "node_modules", folder: true, folded: true, count: 100000, more: true, cells: Array.from({ length: 300 }, (_, i) => i % 7 ? 0 : 0.4) },
    { path: "old", folder: true, folded: true, count: 12, cells: new Array(12).fill(0), gone: FAM.at - 3000 },
    { path: "older", folder: true, folded: true, count: 3, cells: [0, 0, 0], gone: true },
    { path: "vendor", folder: true },
    { path: "vendor/big", folder: true, folded: true, count: 100000, more: true, cells: [] },
    { path: "vendor/x", folder: true, folded: true, count: null, cells: [] },
    { path: "vendor/v.rs" },
    { path: "lib", folder: true },
    { path: "lib/inner", folder: true },
    { path: "lib/inner/deep", folder: true, folded: true, count: null, cells: [] },
    { path: "lib/inner/i.rs" },
    { path: "lib/gone2", folder: true, gone: FAM.at - 1000 },
    { path: "lib/gone2/x.rs", gone: FAM.at - 1000 },
    { path: "lib/l.rs" },
    { path: "gonedir", folder: true, gone: FAM.at - 2000 },
    { path: "gonedir/g.rs", gone: FAM.at - 2000 });
  // (A window the whole map fits in at 100%: the checks find its parts where it draws them.)
  const w = await world({ pics: [FB], size: [3200, 1500], claim: true });
  await w.frame();
  const m = w.monitor(), card = p => m.L.cards.find(c => c.path === p);
  assert(m.L.w <= m.canvas.w && m.L.h <= m.canvas.h, `(the map ${m.L.w} x ${m.L.h} fits the canvas ${m.canvas.w} x ${m.canvas.h})`);
  // A folder's badge (its count) and its name, drawn at its box's top (in what's drawn now).
  const badge = c => w.tree().all.find(n => near(opv(n, "top"), c.y + 12 * U) && opv(n, "h") === 20 * U && opv(n, "left") > c.x && opv(n, "left") < c.x + c.w);
  const name = c => w.tree().all.find(n => near(opv(n, "top"), c.y + 12 * U) && has(n, "whitespace_nowrap") && opv(n, "left") > c.x && opv(n, "left") < c.x + c.w);
  assert.equal(text(badge(card("node_modules"))), "100,000+", "at least 100,000: 100,000+");
  assert.equal(text(badge(card("vendor/big"))), "100,000+");
  assert(!badge(card("Library")) && !badge(card("vendor/x")), "not counted: no number");
  assert.equal(text(badge(card("old"))), "12");
  for (const p of ["old", "older", "gonedir"]) assert(has(name(card(p)), "line_through") && opv(name(card(p)), "opacity") === 0.6, `${p} (deleted) crossed out`);
  for (const p of ["node_modules", "Library", "target", "vendor"]) assert(!has(name(card(p)), "line_through"), `${p} not crossed out`);
  const hint = async id => { await w.hover(id); const s = [text(w.byId("hint-text")), text(w.byId("comet-hint"))]; await w.hover(id, false); return s; };
  assert.deepEqual((await hint("dir:node_modules"))[0], "node_modules/ · 100,000+ files, folded");
  assert.deepEqual((await hint("dir:Library"))[0], "Library/ · folded · comet-core didn't count its files");
  assert.deepEqual((await hint("dir:vendor"))[0], "vendor/ · 100,001+ files", "a folder holding such folders: at least that many");
  assert.deepEqual((await hint("dir:lib"))[0], "lib/ · 2+ files", "one holding a folder that holds one not counted: at least what was counted");
  assert.deepEqual((await hint("dir:lib/inner"))[0], "lib/inner/ · 1+ files");
  const [old, oldLine] = await hint("dir:old"), [older, olderLine] = await hint("dir:older");
  assert.equal(old, "old/ · 12 files, folded · deleted 3 s ago");
  assert.equal(older, "older/ · 3 files, folded · deleted");
  assert(!oldLine.includes("go into it") && !olderLine.includes("go into it"), "a deleted folder isn't offered to go into");
  // The Inspector says the same.
  const inspect = async id => { S.call(w.root, "event", cx => m.select(id, cx)); await w.frame(); return text(w.byId("comet-inspector")); };
  assert((await inspect("dir:node_modules")).includes("files100,000+"));
  assert((await inspect("dir:Library")).includes("filesnot counted"));
  assert((await inspect("dir:old")).includes("deleted3 s ago"));
  assert((await inspect("dir:older")).includes("deletedwhile watched"));
  // A click (or l) on a deleted folder picks it and says so: nothing asked of comet-core.
  const n = w.core.calls.length;
  await w.key("escape");
  await w.click("dir:old");
  assert(m.sel === "dir:old" && text(w.byId("hint-text")) === "old/ was deleted" && m.nav.folder === "" && !m.nav.unfolds().includes("old"), text(w.byId("hint-text")));
  S.call(w.root, "event", cx => m.select("dir:older", cx));
  await w.key("l");
  assert(text(w.byId("hint-text")) === "older/ was deleted" && m.nav.folder === "" && !m.nav.unfolds().includes("older"));
  await w.frame();
  assert(!w.core.calls.slice(n).some(c => c.includes("--unfold")), "no --unfold for a deleted folder");
  // A folder the nesting folds (1 level: lib/inner) holding a folder comet-core didn't count: at least what it counted.
  for (let i = 0; i < 3; i++) await w.key("<", { key_char: "<" });
  assert.equal(m.nav.nestNow(), 1);
  assert(card("lib/inner").kind === "folded" && card("lib/inner").nested, "lib/inner folded by the nesting");
  assert.equal(text(badge(card("lib/inner"))), "1+", "its badge: 1+");
  // A deleted folder the nesting folds stays crossed out.
  assert(card("lib/gone2").kind === "folded" && has(name(card("lib/gone2")), "line_through"), "a deleted folder the nesting folds: crossed out");
  noErrors(w);
  pass("folded boxes as comet-core sends them: a deleted folder (gone, a time or true) crossed out, said deleted, nothing to open; a count comet-core stopped making written 100,000+ (and a folder holding one: 100,001+); a folder it didn't count with no number, its hint and the Inspector saying so");
}

// ---- the loop: asking comet-core, and stopping --------------------------------
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  const nexts = () => w.core.calls.filter(c => c[0] === "next");
  assert.deepEqual(nexts()[0], nx(RIFT), "the first ask: the current picture");
  assert.deepEqual(nexts()[1], nx(RIFT, CAT.seq), "then: one newer than the one it has");
  assert.equal(w.h.execs[0].command, "/Users/owner/.local/bin/comet-core", "comet-core by its full path");
  assert.equal(w.core.refused.length, 0, "nothing comet-core would refuse");
  // A newer picture comes: it's drawn, and the next ask is after it.
  const newer = picture("scene-rustc-scan");
  w.core.push(newer);
  await w.frame();
  assert.equal(w.monitor().seq, newer.seq);
  assert.deepEqual(nexts().at(-1), nx(RIFT, newer.seq));
  // The 20 s wait runs out: the same picture again, still fine.
  w.core.timeout();
  await w.frame();
  assert.equal(w.monitor().seq, newer.seq);
  // Again 8 s later (the picture keeps its old `at`): the clock goes on, never back.
  await S.advance(8000);
  const mon = w.monitor(), t1 = mon.now(), s1 = mon.L.boxes.find(b => b.did).s;
  w.core.timeout();
  await w.frame();
  assert(mon.now() >= t1, `a picture sent again doesn't turn the clock back (${mon.now() - t1} ms)`);
  assert(mon.L.boxes.find(b => b.did).s <= s1, "nor brighten what had faded");
  // The engine started again: its pictures count from 1, and they're taken all the same.
  w.core.pictures.length = 0;
  const restarted = { ...picture("scene-busiest"), seq: 3 };
  w.core.push(restarted);
  w.core.timeout();
  await w.frame();
  assert.equal(w.monitor().seq, 3, "a picture from an engine that started again is drawn");
  // (Less the places that are programs' own, folded into their comets' counts: the visible set's boxes, view.js.)
  const V3 = w.monitor().filters.last;
  assert(V3?.own.size > 0, "the scene has programs' own places");
  assert.equal(w.monitor().L.oboxes.length, restarted.outside.filter(e => !V3.boxes || V3.boxes.has(e.path)).length);
  assert.deepEqual(nexts().at(-1), nx(RIFT, 3), "and asked after");
  // Closing (a layout switch ends the copy): seen, then nothing more.
  const before = w.core.calls.length;
  await S.closeCopy(w.root);
  assert.deepEqual(w.core.seen, [RIFT], "seen --space ID on close");
  await S.advance(60000);
  assert.deepEqual(w.core.calls.slice(before).map(c => c[0]), ["seen"], "nothing asked after it closed");
  noErrors(w);
}
{
  // The engine isn't running: one line on the map, how to start it on the hint line, asked again every 3 s.
  // (The map fitted once it's there: the outside band in view.)
  const w = await world({ pics: [CAT], mode: "no_engine", view: "fit" });
  await w.frame();
  assert.equal(text(w.byId("map-notice")), "comet's engine isn't runningStart it with: comet-core serve");
  assert(text(w.byId("comet-hint")).includes("start it with comet-core serve"), "the hint line says how to start it");
  const n = w.core.calls.length;
  await S.advance(3000);
  assert.equal(w.core.calls.length, n + 1, "asked again 3 s later");
  w.core.mode = "ok";
  await S.advance(3000);
  await w.frame();
  assert(w.monitor().L && !w.byId("map-notice"), "and it draws once the engine answers");
  // It stops (the pointer on the outside band): the map says so again, and the hint line how to start it.
  await w.hover("band");
  assert(text(w.byId("hint-text")).startsWith("Outside rift"));
  w.core.mode = "no_engine";
  w.core.push(newerOf(CAT));
  await w.frame();
  assert(w.byId("map-notice") && !w.byId("band"), "the map's notice again");
  assert(text(w.byId("comet-hint")).includes("start it with comet-core serve"), "the band went away under the pointer: its words too");
  // And the alert count under the pointer, gone with the picture: its words too.
  w.core.mode = "ok";
  w.core.push(newerOf(newerOf(CAT)));
  await S.advance(3000);
  await w.frame();
  assert(w.byId("top-alerts"), "(the picture back, with its alert count)");
  await w.hover("top-alerts");
  w.core.mode = "no_engine";
  w.core.push(newerOf(newerOf(newerOf(CAT))));
  await w.frame();
  assert(!w.byId("top-alerts") && !text(w.byId("comet-hint")).includes("alert"), `the alert count gone under the pointer: its words too (${text(w.byId("comet-hint"))})`);
  noErrors(w);
}
function newerOf(p) { return { ...p, seq: p.seq + 1000 }; }
// Every picture monitor M takes from now on, as it laid it out (an answer may be followed at once by another).
function takes(m) { const seen = [], take = m.take.bind(m); m.take = (pic, cx) => { take(pic, cx); seen.push(m.L); }; return seen; }
function nextsOf(w) { return w.core.calls.filter(c => c[0] === "next"); }
{
  // A picture comet can't draw: the one it has stays (and says so), the loop asks after the bad one 3 s later,
  // and draws the next good one.
  const w = await world({ pics: [CAT] });
  const m = w.monitor(), nexts = () => w.core.calls.filter(c => c[0] === "next");
  const bad = { ...CAT, seq: CAT.seq + 1, files: [null] };
  const n = nexts().length;
  w.core.push(bad);
  await w.frame();
  assert(m.pic.seq === CAT.seq && m.state === "ok" && m.L && w.byId("frame"), "the picture it had stays");
  assert(text(w.byId("hint-text")).startsWith("comet couldn't draw comet-core's newest picture"), text(w.byId("hint-text")));
  assert.equal(nexts().length, n, "not asked again at once");
  await S.advance(2900);
  assert.equal(nexts().length, n, "3 s before asking again");
  await S.advance(200);
  assert.equal(nexts().length, n + 1);
  assert.deepEqual(nexts().at(-1), nx(RIFT, bad.seq), "after the bad one");
  w.core.push({ ...picture("scene-rustc-scan"), seq: bad.seq + 1 });
  await w.frame();
  assert.equal(m.pic.seq, bad.seq + 1, "the next good one drawn");
  noErrors(w);
  // With no picture before it: the map says what went wrong.
  const w2 = await world({ pics: [bad] });
  await w2.frame();
  assert(text(w2.byId("map-notice")).startsWith("comet couldn't draw comet-core's picture"), text(w2.byId("map-notice")));
  noErrors(w2);
}
{
  // On Linux the engine is a systemd user service.
  const w = await world({ pics: [CAT], mode: "no_engine", win: { platform: "linux" } });
  await w.frame();
  assert(text(w.byId("comet-hint")).includes("systemctl --user start comet"), text(w.byId("comet-hint")));
  noErrors(w);
}
{
  // comet-core isn't there: Herdr can't start it, and says so in its words (prefix included: the stub's exec
  // as Herdr's). One line on the map, how to install it on the hint line (the release build copied out of
  // macOS's protected folders, contract.md), asked again every 10 s; Herdr's prefix never shown.
  const w = await world({ pics: [CAT], mode: "missing" });
  await w.frame();
  const why = await S.exec("/Users/owner/.local/bin/comet-core", ["version"], {}).then(() => "answered", e => e.message);
  assert.equal(why, "`herdr.exec`: cannot run /Users/owner/.local/bin/comet-core: No such file or directory (os error 2)", "(Herdr's words for a program that isn't there)");
  assert.equal(text(w.byId("map-notice")), "comet-core isn't installedIt should be at ~/.local/bin/comet-core.");
  assert(text(w.byId("comet-hint")).includes("in comet's folder: (cd core && cargo build --release), then watch/mac/install-engine.sh"),
    `the hint line says how to install it: ${text(w.byId("comet-hint"))}`);
  assert(!text(w.byId("comet-hint")).includes("herdr."), "Herdr's prefix isn't shown");
  const n = w.core.calls.length;
  await S.advance(9000);
  assert.equal(w.core.calls.length, n, "not asked again before 10 s");
  await S.advance(1000);
  assert.equal(w.core.calls.length, n + 1);
  await w.click("top-mark");
  await w.frame();
  assert(text(w.byId("comet-hint")).includes("isn't installed"), "the mark says comet-core isn't there");
  noErrors(w);
}
{
  // A space on another machine: nothing asked, one line saying this machine only.
  const w = await world({ spaces: [riftSpace({ machine: "pc" })], pics: [CAT] });
  await w.frame();
  assert.equal(w.core.calls.length, 0, "nothing asked for another machine's space");
  assert.equal(text(w.byId("map-notice")), "comet watches this machine onlyrift is on pc: its files aren't seen from here.");
  assert(text(w.byId("comet-top")).includes("rift @pc"));
  await w.hover("top-mark");
  assert.equal(text(w.byId("hint-text")), "rift is on pc: comet watches this machine's spaces only", "its mark says so");
  await w.hover("top-mark", false);
  await S.closeCopy(w.root);
  assert.deepEqual(w.core.seen, [], "and no seen for it");
  noErrors(w);
}
{
  // (B1) No mark: only the dot grid, nothing asked; the chip empty; the hint line says how to mark a space.
  const w = await world({ spaces: [{ ...riftSpace(), active: false }], pics: [CAT] });
  await w.frame();
  assert.equal(w.core.calls.length, 0);
  assert.equal(w.byId("map-notice"), null, "no words on the map: only the dot grid");
  assert.equal(text(w.byId("top-chip")), "", "the chip empty");
  assert.equal(text(w.byId("hint-text")), "No space is marked: press @ or click the chip at the top left to pick the space comet shows");
  noErrors(w);
}
{
  // The window off screen: the space stays open (asked within 25 s), slowly; back on screen, drawn as it is now.
  const w = await world({ pics: [CAT], win: { visible: false } });
  await w.frame();
  const n = w.core.calls.length;
  w.core.push(newerOf(CAT));
  await S.settle();
  assert.equal(w.core.calls.length, n, "a hidden window's monitor waits before asking again");
  await S.advance(2000);
  assert.equal(w.core.calls.length, n + 1, "then asks (2 s later)");
  noErrors(w);
}
{
  // A picture's `at` is when next answered (contract.md), also when the wait ran out: the clock follows it.
  const w = await world({ pics: [FAM], claim: false });
  const m = w.monitor(), a = () => m.L.boxes.find(x => x.path === "src/a.rs"), last = a().entry.last;
  w.core.timeout(FAM.at + 25000);
  await w.frame();
  assert.equal(m.pic.seq, FAM.seq, "the same picture, sent again when the wait ran out");
  assert(near(m.now(), FAM.at + 25000, 5), `the clock at its at (${m.now() - FAM.at} ms on)`);
  // ((H1) by its ticks left as of then: the same picture again feeds nothing.)
  assert(near(a().s, 0.15 + 0.85 * healthOf(a().entry, FAM.at + 25000) / 180, 1e-6) && last === a().entry.last, `the boxes faded as of then (${a().s})`);
  noErrors(w);
}
pass("the loop: comet-core by its full path, next --space ID then --after SEQ, the newest picture kept, its clock never going back and following a picture's at; a picture comet can't draw skipped; no_engine and a missing comet-core each a line on the map and how to fix it on the hint line, asked again (3 s, 10 s); another machine's space and no space: nothing asked; closing sends seen and stops; a hidden window asks slowly");

// ---- comet-core slow, not ready, or elsewhere: Herdr's words and the engine's ----------
// Herdr's exec fails in its own words, prefixed with the call ("`herdr.exec`: ", v0.1.21 host_modules.rs
// 148/157/358): past its timeout "<program> took longer than N s and was stopped", a program it can't start
// "cannot run <program>: <the system's reason>" (src/mods.rs run_blocking 1100-1150). The stub's exec says
// what Herdr says, at its timeout on the fake clock; the fake comet-core answers next's errors in the
// engine's words (fakecore.mjs ENGINE_WORDS).
const plainHint = w => { const s = text(w.byId("comet-hint")) + text(w.byId("map-notice")); assert(!/herdr\.[a-z]/i.test(s), `Herdr's prefix shown: ${s}`); return s; };
{
  // next: its wait said on every call (20 s), Herdr's timeout for it at least the wait + 10 s (contract.md: it
  // answers within the wait + 5 s).
  const w = await world({ pics: [CAT] });
  const m = w.monitor();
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
  assert.equal(w.core.refused.length, 0);
  // S1: a slow comet-core (its next 60 s, past the 35 s Herdr gives it): Herdr stops it in its words, and
  // that's a slow comet-core, not a missing one. The picture stays, the hint line says so calmly where the
  // keys go, and it's asked again 3 s on; the next picture clears it.
  w.core.sleep.next = 60000;
  w.core.push(newerOf(newerOf(CAT)));
  await w.frame();
  const seq = m.seq, n = nextsOf(w).length;
  await S.advance(34900);
  await w.frame();
  assert(m.state === "ok" && text(w.byId("comet-hint")).includes("j k"), "under its 35 s: nothing said");
  await S.advance(200);
  await w.frame();
  const late = w.h.execs.filter(e => e.args[0] === "next").at(-1);
  assert(late.timedOut, "(Herdr stopped it)");
  assert(m.state === "ok" && m.seq === seq && m.L && w.byId("frame") && !w.byId("map-notice"), "the picture it has stays");
  const said = plainHint(w);
  assert(said.startsWith("comet-core took longer than 35 s to answer and was stopped · asked again in a moment"), said);
  assert(!said.includes("isn't installed"), "a slow comet-core isn't a missing one");
  await w.hover("file:src/err.rs");
  assert(text(w.byId("hint-text")).startsWith("src/err.rs"), "a part under the pointer says its own words meanwhile");
  await w.hover("file:src/err.rs", false);
  assert.equal(nextsOf(w).length, n, "not asked again at once");
  await S.advance(3000);
  assert.equal(nextsOf(w).length, n + 1, "asked again 3 s on");
  w.core.sleep.next = 0;
  await S.advance(35000 + 3100);
  w.core.push(newerOf(newerOf(newerOf(CAT))));
  await w.frame();
  assert(m.seq > seq && text(w.byId("comet-hint")).includes("j k"), "the next picture: the keys again");
  noErrors(w);
}
{
  // Slow from the start (no picture yet): the map says comet-core is slow, not that it isn't installed.
  const w = await world({ pics: [CAT], start: false });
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
  // The mark's always slow (34 s, past Herdr's 30 s for it: the PC's scen-r18-c3 F): the mark goes back as it
  // was, and says comet-core was slow; comet-core, stopped, changed nothing. (The pictures meanwhile, the 20 s
  // wait's among them, say what the engine has: off.)
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor();
  w.core.sleep.always = 34000;
  await w.key("shift-w", { key: "w", key_char: "W", modifiers: { shift: true } });
  assert.equal(m.always, true, "lit at once");
  await S.advance(1000);
  assert.equal(m.always, true, "and while comet-core is asked");
  await S.advance(29100);
  await w.frame();
  assert.equal(m.always, false, "Herdr stopped it: back off");
  const said = plainHint(w);
  assert.equal(text(w.byId("hint-text")), "Watched all the time stays off: comet-core took longer than 30 s to answer and was stopped");
  assert(!said.includes("isn't installed"));
  await S.advance(5000);
  await w.frame();
  assert(!w.core.always.has(RIFT) && m.always === false, "stopped, comet-core changed nothing");
  noErrors(w);
}
{
  // comet-core there but not runnable (Permission denied): said so, not "isn't installed".
  const w = await world({ pics: [CAT], mode: "unrunnable" });
  await w.frame();
  assert.equal(text(w.byId("map-notice")), "comet-core can't be runPermission denied (os error 13)");
  const said = plainHint(w);
  assert(said.startsWith("~/.local/bin/comet-core is there but can't be run (Permission denied (os error 13)) · install it again: watch/mac/install-engine.sh"), said);
  noErrors(w);
}
{
  // Herdr's refusals of a command (run()'s words carry its prefix too): said without it.
  const w = await world({ pics: [FAM] });
  w.h.refuseRun = { "layout.switch": "layout.switch needs name" };
  await w.click("top-back");
  assert.equal(text(w.byId("hint-text")), "Couldn't go back: layout.switch needs name");
  noErrors(w);
}
{
  // io: comet-core still listing the space's folder, answered after its wait (+ 5 s): said calmly (the map,
  // with no picture yet, and the hint line), asked again a moment later (1 s); the picture once it's there.
  const w = await world({ pics: [CAT], start: false });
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
  // Herdr's spaces not read yet: the engine's help said too.
  w.core.errors.next = { ...ENGINE_WORDS.herdr, delay: 25000 };
  await S.advance(25000);
  await S.advance(1000);
  await S.advance(25000);
  await w.frame();
  assert(text(w.byId("comet-hint")).startsWith("comet-core hasn't read Herdr's spaces yet · the map shows as soon as it's done · asked again in a moment · is Herdr running?"), text(w.byId("comet-hint")));
  // Ready: the picture.
  delete w.core.errors.next;
  await S.advance(1000);
  await w.frame();
  assert(w.monitor().state === "ok" && w.monitor().L && !w.byId("map-notice"), "the picture once comet-core has it");
  // With a picture: io leaves it, and says so where the keys go; the next picture clears it.
  w.core.errors.next = { ...ENGINE_WORDS.listing, delay: 25000 };
  w.core.push(newerOf(CAT));
  await w.frame();
  await S.advance(25000);
  await w.frame();
  assert(w.monitor().L && w.byId("frame") && !w.byId("map-notice"), "the picture stays");
  assert(plainHint(w).startsWith("comet is still listing the space's folder · the map shows as soon as it's done"), text(w.byId("comet-hint")));
  delete w.core.errors.next;
  await S.advance(1000);
  w.core.push(newerOf(newerOf(CAT)));
  await w.frame();
  assert(text(w.byId("comet-hint")).includes("j k"), "the next picture: the keys again");
  noErrors(w);
}
{
  // other_machine: the engine says the space is on another machine (Herdr's spaces here didn't): comet watches
  // this machine only, says so (the map, the mark), asks no more, and sends no seen.
  const w = await world({ pics: [CAT], start: false });
  w.core.errors.next = ENGINE_WORDS.other_machine;
  w.open();
  await w.frame();
  await w.resize(1800, 1100);
  await S.advance(200);
  await w.frame();
  const m = w.monitor();
  assert.equal(m.state, "remote");
  assert.equal(text(w.byId("map-notice")), "comet watches this machine onlyrift is on another machine: its files aren't seen from here.");
  assert(plainHint(w).startsWith("rift is on another machine · comet's watcher sees this machine's files only"), text(w.byId("comet-hint")));
  const n = w.core.calls.length;
  await S.advance(60000);
  assert.equal(w.core.calls.length, n, "asked no more");
  await w.hover("top-mark");
  assert.equal(text(w.byId("hint-text")), "rift is on another machine: comet watches this machine's spaces only", "its mark says so");
  await w.hover("top-mark", false);
  await w.key("shift-w", { key: "w", key_char: "W", modifiers: { shift: true } });
  assert(!w.core.calls.some(c => c[0] === "always") && text(w.byId("hint-text")) === "comet watches this machine's spaces only", "W asks nothing");
  await S.closeCopy(w.root);
  assert.deepEqual(w.core.seen, [], "no seen for it");
  noErrors(w);
}
{
  // running and no_space: what's wrong, plainly; asked again (3 s).
  for (const [setup, notice, hint] of [
    [core => { core.errors.next = ENGINE_WORDS.running; }, "Another comet-core serve is runninganother comet-core serve reads the watcher's pipes.",
      "Two comet-core serves: another comet-core serve reads the watcher's pipes · one serve at a time: stop the other one"],
    [core => { core.spaces.clear(); }, "comet-core doesn't know this spaceIt reads Herdr's spaces itself: a space made just now shows up in a moment.",
      "comet-core doesn't find this space among Herdr's spaces (a space made just now shows up in a moment) · asked again in 3 s"]]) {
    const w = await world({ pics: [CAT], start: false });
    setup(w.core);
    w.open();
    await w.frame();
    await w.resize(1800, 1100);
    await w.frame();
    assert.equal(text(w.byId("map-notice")), notice);
    assert(plainHint(w).startsWith(hint), text(w.byId("comet-hint")));
    const n = nextsOf(w).length;
    await S.advance(3000);
    assert.equal(nextsOf(w).length, n + 1, "asked again 3 s on");
    noErrors(w);
  }
}
pass("comet-core slow, not ready or elsewhere: next says its 20 s wait and Herdr gives it 35 s; Herdr's own words read (\"took longer than N s and was stopped\": slow, the picture kept and said calmly, asked again; \"cannot run ...: No such file or directory\": not installed; another reason: can't be run), its prefix never shown; the mark's slow always goes back and says why; io said calmly and asked again in 1 s; other_machine: this machine only, asked no more; running and no_space said plainly");

// ---- nested views: a change redraws only its part ------------------------------
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  const m = w.monitor(), name = v => v.constructor.name;
  await w.hover("file:src/diff.rs");
  assert.deepEqual(w.rendered.map(name).sort(), ["HintPart", "LightPart"], "a hover on the map redraws the hint line and the canvas's hover light only");
  await w.hover("file:src/diff.rs", false);
  await w.hover("top-gear");
  assert.deepEqual(w.rendered.map(name), ["HintPart"], "a hover elsewhere, the hint line only");
  await w.hover("top-gear", false);
  // (A2b: the lines from the Inspector's comet list go with the map.)
  // ((N1) The boxes' meters a view of their own, drawn with the world.)
  const MAP = ["CirclesPart", "LightPart", "LinesPart", "MapPart", "MetersPart", "TailsPart", "WorldPart"];
  await w.key("j");
  assert.deepEqual(w.rendered.map(name).sort(), [...MAP, "InspPart"].sort(), "a step redraws the map (its canvas, parts, light and circles) and the Inspector");
  w.core.push({ ...picture("scene-rustc-scan") });
  await w.frame();
  assert.deepEqual(w.rendered.map(name).sort(), [...MAP, "HintPart", "InspPart"].sort(), "a picture redraws the map, the Inspector and the hint line, not the top bar when it didn't change");
  w.core.push({ ...picture("scene-busiest"), unseen: 3 });
  await w.frame();
  assert(w.rendered.map(name).includes("TopPart"), "the top bar when its counts change");
  assert(!w.rendered.map(name).includes("Comet"), "never the whole monitor");
  // The map's render asks Herdr nothing (a copy redraws when what it read changes).
  w.h.reads.length = 0;
  m.relayout(); m.refresh({ map: true }, null);
  await w.frame();
  assert.deepEqual(w.h.reads.filter(r => r.phase === "render").map(r => r.name), [], "no Herdr reads in the map's render");
  noErrors(w);
  pass("nested views: a hover redraws the hint line alone (on the map, the canvas's light too), a key the map and the Inspector, a picture those (the top bar only when its counts change); the map's render reads nothing of Herdr's");
}

// ---- the canvas: the map zooms and moves on Matrix's dot grid (canvas.js) ---------------------------------
// The view {x, y, z}: the layout point at the canvas's top left, and Herdr's px a layout px. The checks send the
// canvas its own events (w.canvasEvent: screen points, Herdr's px times its zoom), in GPUI's order where it matters:
// a press, then the window's observers (drawn after the press), the release's observer before the click.
const cvAt = (cv, p) => ({ x: cv.v.x + p.x / cv.v.z, y: cv.v.y + p.y / cv.v.z });
const onCanvas = (w, name, p, more) => { w.fire(w.canvasNode(), name, w.canvasEvent(p, more)); return w.frame(); };
const wheelAt = (w, p, delta, modifiers = {}) => onCanvas(w, "on_scroll_wheel", p, { delta, touch_phase: "moved", modifiers });
// ((W1) At once, as the owner's own step puts it: a move while following would glide.)
const setView = async (w, v) => { S.call(w.root, "event", cx => w.monitor().canvas.set(v, cx, true)); return w.frame(); };
const sub = n => { const out = []; const go = x => { if (!x || typeof x === "string") return; out.push(x); for (const k of x.kidsResolved ?? []) go(k); }; go(n); return out; };
const nearP = (a, b, d = 1e-6) => near(a.x, b.x, d) && near(a.y, b.y, d);
{
  // Fit (no view kept): the whole map in view, at most 100%, in the middle across, as big as the view allows.
  const w = await world({ pics: [FAM], view: "fit" });
  await w.frame(600);
  const m = w.monitor(), cv = m.canvas, L = m.L, C = w.mod.canvas;
  const onScreen = () => ({ x0: -cv.v.x * cv.v.z, y0: -cv.v.y * cv.v.z, x1: (L.w - cv.v.x) * cv.v.z, y1: (L.h - cv.v.y) * cv.v.z });
  // ((FP1) In the free part beside the floating Inspector.)
  const fitted = () => { const s = onScreen(), F = cv.free(); return cv.v.z <= 1 && s.x0 >= F.x - 1e-6 && s.y0 >= F.y - 1e-6 && s.x1 <= F.x + F.w + 1e-6 && s.y1 <= F.y + F.h + 1e-6
    && near(s.x0 - F.x, F.x + F.w - s.x1, 0.5) && (cv.v.z === 1 || s.x1 - s.x0 >= F.w - 51 || s.y1 - s.y0 >= F.h - 94); };
  assert(fitted(), `fitted: ${JSON.stringify(onScreen())} in ${cv.w} x ${cv.h} at ${cv.v.z}`);
  const zFit = cv.v.z;
  // ⌘ (or ⌥: the owner's Mac sends ⌥ for the key labeled Command) with the wheel zooms, the point under the pointer kept still.
  const P = { x: 300, y: 200 }, p0 = cvAt(cv, P);
  await wheelAt(w, P, { x: 0, y: 100 }, { platform: true });
  assert(near(cv.v.z, zFit * Math.exp(0.3), 1e-9) && nearP(cvAt(cv, P), p0), `⌘ and the wheel up: in, around the pointer (${cv.v.z})`);
  const z1 = cv.v.z;
  await wheelAt(w, P, { x: 0, y: -100 }, { alt: true });
  assert(near(cv.v.z, z1 * Math.exp(-0.3), 1e-9) && nearP(cvAt(cv, P), p0), "⌥ and the wheel down: out, around the pointer");
  await setView(w, { x: 0, y: 0, z: 0.5 });
  await wheelAt(w, P, { x: 0, y: 3000 }, { platform: true });
  assert(near(cv.v.z, 1, 1e-9), "one wheel step zooms twice at the most");
  await wheelAt(w, P, { x: 0, y: -3000 }, { platform: true });
  assert(near(cv.v.z, 0.5, 1e-9), "and out by half at the most");
  await w.key("0");
  const v0 = { ...cv.v };
  await wheelAt(w, P, { x: 0, y: -50 }, { control: true });
  assert(cv.v.z === v0.z && near(cv.v.y, v0.y + 50 / v0.z, 1e-9), "Ctrl and the wheel on the Mac: a move, not a zoom");
  // A pinch: its delta is that step's change (0.1: 10% larger), around the pointer.
  const Q = { x: 520, y: 380 }, q0 = cvAt(cv, Q), z2 = cv.v.z;
  await onCanvas(w, "on_pinch", Q, { delta: 0.1, touch_phase: "moved" });
  assert(near(cv.v.z, z2 * 1.1, 1e-9) && nearP(cvAt(cv, Q), q0), "a pinch zooms around the pointer");
  // From 10% (or what Fit needs, when that's less) to 400%.
  for (let i = 0; i < 20; i++) await onCanvas(w, "on_pinch", Q, { delta: 0.5, touch_phase: "moved" });
  assert.equal(cv.v.z, 4, "400% at the most");
  for (let i = 0; i < 30; i++) await onCanvas(w, "on_pinch", Q, { delta: -0.5, touch_phase: "moved" });
  assert.equal(cv.v.z, 0.1, "10% at the least");
  // 0 fits; = and + (⇧= or a key of its own) zoom in by a quarter, - out, around the middle when nothing picked is in view.
  await w.key("0");
  assert(fitted() && cv.v.z === zFit, "0: the whole map again");
  const mid = cv.mid(), c0 = cvAt(cv, mid);
  await w.key("=");
  assert(near(cv.v.z, zFit * 1.25, 1e-9) && nearP(cvAt(cv, mid), c0), "= a quarter in, around the middle");
  await w.key("shift-=", { key: "=", key_char: "+", modifiers: { shift: true } });
  assert(near(cv.v.z, zFit * 1.25 * 1.25, 1e-9) && nearP(cvAt(cv, mid), c0), "+ (⇧=) another");
  await w.key("+", { key: "+", key_char: "+" });
  await w.key("-", { key: "-", key_char: "-" });
  assert(near(cv.v.z, zFit * 1.25 * 1.25, 1e-9), "+ (its own key) and - a quarter out");
  for (const [k, o] of [["shift--", { key: "-", key_char: "_", modifiers: { shift: true } }],
    ["cmd-=", { key: "=", modifiers: { platform: true } }], ["cmd--", { key: "-", modifiers: { platform: true } }], ["ctrl-0", { key: "0", modifiers: { control: true } }]]) {
    const z = cv.v.z, r = await w.key(k, o);
    assert(cv.v.z === z && !r.stopped, `${k}: not the monitor's (⇧- is _; ⌘= ⌘- are Herdr's text size)`);
  }
  // ((H1) ⇧0 types ), the tick slider's faster: no zoom.)
  { const z = cv.v.z, r = await w.key("shift-0", { key: "0", key_char: ")", modifiers: { shift: true } }); assert(cv.v.z === z && r.stopped, "⇧0 is ): the ticks faster, not a zoom"); }
  // The picked part in view: the zoom keeps it where it is.
  await w.key("0");
  await w.click("file:src/c.rs");
  const cb = L.boxes.find(b => b.path === "src/c.rs"), cc = { x: (cb.x + cb.w / 2 - cv.v.x) * cv.v.z, y: (cb.y + cb.h / 2 - cv.v.y) * cv.v.z };
  await w.key("=");
  assert(nearP(cvAt(cv, cc), { x: cb.x + cb.w / 2, y: cb.y + cb.h / 2 }), "around the picked box when it's in view");
  // Out of view (the view moved away): around the middle again.
  await setView(w, { x: L.w - 100, y: 0, z: 2 });
  const m0 = cvAt(cv, mid);
  await w.key("-", { key: "-", key_char: "-" });
  assert(near(cv.v.z, 1.6, 1e-9) && nearP(cvAt(cv, mid), m0), "the picked box out of view: around the middle");
  // At the ends, said on the hint line.
  await setView(w, { x: 0, y: 0, z: 4 });
  await w.key("=");
  assert(cv.v.z === 4 && text(w.byId("hint-text")) === "The map is at 400%: it zooms in no further", text(w.byId("hint-text")));
  await setView(w, { x: 0, y: 0, z: 0.1 });
  await w.key("-", { key: "-", key_char: "-" });
  assert(cv.v.z === 0.1 && text(w.byId("hint-text")) === "The map is at 10%: it zooms out no further", text(w.byId("hint-text")));
  // The control (the map's bottom right corner): − 100% + Fit, each the keys' mouse way, its words on the hint line.
  await w.key("0");
  assert.deepEqual(w.byId("map-zoom").kidsResolved.map(k => S.idOf(k)), ["zoom-out", "zoom-level", "zoom-in", null, "zoom-fit"], "−, the zoom, +, a line, Fit");
  assert(opv(w.byId("map-zoom"), "right") > 0 && opv(w.byId("map-zoom"), "bottom") > 0 && w.ancestors(w.byId("map-zoom")).includes(w.canvasNode()), "in the canvas's bottom right corner");
  assert.equal(text(w.byId("zoom-level")), `${Math.round(zFit * 100)}%`, "the zoom in percent");
  await w.click("zoom-in");
  assert(near(cv.v.z, zFit * 1.25, 1e-9), "its + zooms in");
  assert.equal(text(w.byId("zoom-level")), `${Math.round(zFit * 125)}%`);
  await w.click("zoom-out");
  assert(near(cv.v.z, zFit, 1e-9), "its − out");
  await w.click("zoom-in");
  await w.click("zoom-fit");
  assert(fitted() && cv.v.z === zFit, "its Fit fits");
  const pct = `${Math.round(zFit * 100)}%`;
  for (const [id, words, right] of [["zoom-in", `Zoom in · the map is at ${pct}`, "click  zoom in  +"], ["zoom-out", `Zoom out · the map is at ${pct}`, "click  zoom out  -"],
    ["zoom-fit", "Fit: the whole map in view", "click  fit  0"],
    ["zoom-level", `The map is at ${pct} · scrolling moves it (\u21e7 sideways), and so does dragging it · a pinch, or \u2318 and scrolling, zooms it`, null]]) {
    await w.hover(id);
    assert.equal(text(w.byId("hint-text")), words);
    if (right) assert(text(w.byId("comet-hint")).endsWith(right), text(w.byId("comet-hint")));
    await w.hover(id, false);
  }
  // From a box onto the control, in GPUI's order (the control's hover listener, a child's, runs before the canvas's
  // own move, which then finds nothing under the control): the control's words.
  await w.hover("file:src/a.rs");
  assert(text(w.byId("hint-text")).startsWith("src/a.rs"));
  const zi = w.byId("zoom-in"), zc = w.byId("map-zoom");
  w.fire(zi, "on_hover", true);
  w.fire(w.canvasNode(), "on_mouse_move", w.canvasEvent({ x: cv.w - opv(zc, "right") - 60, y: cv.h - opv(zc, "bottom") - 15 }));
  await w.frame();
  assert(text(w.byId("hint-text")).startsWith("Zoom in"), `the control's words (${text(w.byId("hint-text"))})`);
  w.fire(w.byId("zoom-in"), "on_hover", false);
  await w.leaveCanvas();
  // A press or a click in the control is the control's: no drag starts, no pick goes.
  await w.click("file:src/c.rs");
  for (const id of ["map-zoom", "zoom-in", "zoom-level"]) {
    const hit = w.bubble(w.byId(id), "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} });
    w.bubble(w.byId(id), "on_click", { click_count: 1, modifiers: {} });
    assert(!hit.includes(w.canvasNode()) && !cv.drag && m.sel === "file:src/c.rs", `a press on ${id} stays in the control`);
  }
  // And the canvas's pointer finds nothing under the control's corner.
  const ctl = w.byId("map-zoom"), cor = { x: cv.w - opv(ctl, "right") - 5, y: cv.h - opv(ctl, "bottom") - 5 };
  assert.equal(cv.hit(cor), null, "the control's corner is the control's");
  noErrors(w);
  // Linux: Ctrl with the wheel zooms, the Super key doesn't; the words say Ctrl.
  const wl = await world({ pics: [FAM], win: { platform: "linux" } });
  const cl = wl.monitor().canvas, zl = cl.v.z;
  await wheelAt(wl, P, { x: 0, y: 100 }, { platform: true });
  assert(cl.v.z === zl, "Linux: the Super key with the wheel: no zoom");
  await wheelAt(wl, P, { x: 0, y: 100 }, { control: true });
  assert(near(cl.v.z, zl * Math.exp(0.3), 1e-9), "Linux: Ctrl and the wheel zoom");
  await wl.hover("zoom-level");
  assert(text(wl.byId("hint-text")).endsWith("a pinch, or Ctrl and scrolling, zooms it"), text(wl.byId("hint-text")));
  noErrors(wl);
  assert.equal(C.ZMAX, 4);
  // Fit on maps of other shapes: a small one at 100% (never past it), a tall one in the middle across and above the
  // control's room, one too big for 10%: Fit's zoom is the least then.
  const small = C.fitView({ w: 300, h: 200 }, 1000, 800), tall = C.fitView({ w: 500, h: 2000 }, 1000, 800);
  assert.equal(small.z, 1, "a small map fitted at 100%");
  assert(near((500 / 2 - tall.x) * tall.z, 500, 1e-9) && near(tall.z, (800 - 2 * 25 - 42.5) / 2000, 1e-9), `a tall map: in the middle across, above the control (${JSON.stringify(tall)})`);
  assert(near((0 - tall.y) * tall.z, 25, 1e-9), "with Fit's margin at the top");
  const huge = { w: 40000, h: 30000 };
  assert(near(C.zMin(huge, 1000, 800), C.fitZ(huge, 1000, 800), 1e-12) && C.fitZ(huge, 1000, 800) < 0.1 && C.zMin(L, cv.w, cv.h) === 0.1, "the least zoom: 10%, or Fit's when that's less");
  {
    const wb = await world({ spaces: [riftSpace({ id: big().space.id })], pics: [big({ folders: 80, per: 25 })], size: [900, 700], view: "fit" });
    // ((FP1) Fit in the free part beside the floating Inspector.)
    const cb = wb.monitor().canvas, fz = C.fitZ(wb.monitor().L, cb.free().w, cb.free().h);
    for (let i = 0; i < 12; i++) await onCanvas(wb, "on_pinch", { x: 100, y: 100 }, { delta: -0.5, touch_phase: "moved" });
    assert(fz < 0.1 && near(cb.v.z, fz, 1e-9), `2,012 files in a small window: out to Fit's ${fz}, past 10%`);
    noErrors(wb);
  }
  pass("the canvas's zoom: Fit when no view was kept (the whole map, at most 100%, in the middle); ⌘ or ⌥ with the wheel (Ctrl on Linux) and a pinch zoom around the pointer, from 10% to 400% (said at the ends); 0 fits, = + and - zoom by a quarter around the picked box in view or the middle; ⇧- ⇧0 and ⌘ chords aren't the monitor's; the control's − % + Fit do the same, each with its words and key on the hint line, and keep their presses");
}
{
  // Moving the view: the wheel (down moves the view down; ⇧ sideways; a trackpad both ways), divided by Herdr's
  // zoom (its events are screen points) and the map's.
  const w = await world({ pics: [CAT], zoom: 0.8, claim: true });
  const m = w.monitor(), cv = m.canvas, L = m.L, P = { x: 200, y: 150 }, key = `comet.view.${m.space.id}.layout`;
  // (Laid out about the view's shape, so Fit fills it: the scene is wider than the room it'd take at the view's width.)
  const shape = (A, c) => Math.max((A.w / A.h) / (c.w / c.h), (c.w / c.h) / (A.w / A.h));
  assert(shape(L, cv) <= 1.6 && L.w > cv.w + 1, `the map ${L.w} x ${L.h} about the view's shape (${cv.w} x ${cv.h})`);
  let v0 = { ...cv.v };
  await wheelAt(w, P, { x: 0, y: -80 });
  assert(near(cv.v.y, v0.y + 80 / 0.8 / v0.z, 1e-9) && cv.v.x === v0.x && cv.v.z === v0.z, `the wheel down: the view down (${JSON.stringify(cv.v)})`);
  v0 = { ...cv.v };
  await wheelAt(w, P, { x: 0, y: -40 }, { shift: true });
  assert(near(cv.v.x, v0.x + 40 / 0.8, 1e-9) && cv.v.y === v0.y, "⇧ and the wheel: sideways");
  v0 = { ...cv.v };
  await wheelAt(w, P, { x: 24, y: 16 });
  assert(near(cv.v.x, v0.x - 24 / 0.8, 1e-9) && near(cv.v.y, v0.y - 16 / 0.8, 1e-9), "a trackpad's two fingers: both ways");
  // Kept on the map: however far it's moved, some of the map stays in view.
  await setView(w, { x: 1e6, y: -1e6, z: 1 });
  assert((L.w - cv.v.x) * cv.v.z >= 59 && (0 - cv.v.y) * cv.v.z <= cv.h - 59, `pushed far off, the map's edge stays in view (${JSON.stringify(cv.v)})`);
  await setView(w, { x: 0, y: 0, z: 1 });
  // A drag, in GPUI's order: the press (on a box: most of the map is boxes), the canvas drawn again with its window
  // observers, the window's moves (3 px: still a click; past 4 px the view follows the pointer, a closed hand), the
  // release's observer, then the click GPUI makes of a release over the canvas: no pick.
  const B = w.spot("file:src/diff.rs"), press = p => w.bubble(w.byId("file:src/diff.rs"), "on_mouse_down:left", { button: "left", click_count: 1, ...w.canvasEvent(p) });
  // (GPUI: the window's observers first, then the canvas's own move, the pointer being over it.)
  const moveTo = (p, held = true) => { const ev = { ...w.canvasEvent(p), ...(held ? { pressed_button: "left" } : {}) };
    w.fire(w.canvasNode(), "on_window_mouse_move", ev); w.fire(w.canvasNode(), "on_mouse_move", ev); };
  const release = p => { w.fire(w.canvasNode(), "on_window_mouse_up:left", { button: "left", click_count: 1, ...w.canvasEvent(p) }); w.fire(w.canvasNode(), "on_click", { click_count: 1, modifiers: {} }); };
  assert(!w.canvasNode().handlers.on_window_mouse_move, "(no window observers before a press: every move in the window would call the canvas)");
  await w.pointAt(B);
  assert(w.byId("map-light"), "(the pointer on the box: lit)");
  press(B);
  await w.frame();
  assert(w.canvasNode().handlers.on_window_mouse_move && w.canvasNode().handlers["on_window_mouse_up:left"], "a press: the canvas follows the window's moves");
  assert(!has(w.canvasNode(), "cursor_grabbing"), "no closed hand before it moves");
  const v1 = { ...cv.v };
  moveTo({ x: B.x + 3, y: B.y + 2 });
  assert.deepEqual(cv.v, v1, "3 px: not a drag yet");
  moveTo({ x: B.x - 60, y: B.y - 30 });
  assert(near(cv.v.x, v1.x + 60, 1e-9) && near(cv.v.y, v1.y + 30, 1e-9), `past 4 px the view moves with the pointer (${JSON.stringify(cv.v)})`);
  await w.frame();
  assert(has(w.canvasNode(), "cursor_grabbing"), "a closed hand while it drags");
  assert(!w.byId("map-light") && !text(w.byId("comet-hint")).startsWith("src/diff.rs"), "while it drags: no part lit, no part's words");
  release({ x: B.x - 60, y: B.y - 30 });
  await w.frame();
  assert(m.sel === null && !has(w.canvasNode(), "cursor_grabbing") && !w.canvasNode().handlers.on_window_mouse_move, "the release: no pick, and the window's moves are left alone again");
  const dragged = { ...cv.v };
  assert(cv.hot && cv.hot.el === w.topAt(cv.ptr) && w.byId("map-light"), `let go: the part under the pointer found again (${cv.hot?.el})`);
  await w.frame(600);
  assert.deepEqual(w.h.shared.get(key), { x: Math.round(dragged.x * 100) / 100, y: Math.round(dragged.y * 100) / 100, z: dragged.z }, "the view kept half a second after the drag");
  // Held still past half a second: not kept while held; let go, half a second later.
  const H = w.spot("file:src/diff.rs");
  press(H);
  await w.frame();
  moveTo({ x: H.x + 6, y: H.y });
  assert(near(cv.v.x, dragged.x - 6, 1e-9), "6 px: a drag");
  const keptBefore = JSON.stringify(w.h.shared.get(key));
  await w.frame(900);
  assert.equal(JSON.stringify(w.h.shared.get(key)), keptBefore, "held still past half a second: not kept while held");
  release({ x: H.x + 6, y: H.y });
  await w.frame(600);
  assert.equal(w.h.shared.get(key).x, Math.round(cv.v.x * 100) / 100, "let go: kept half a second later");
  // A press that moves 4 px or less is a click: it picks what was pressed.
  await setView(w, { x: 0, y: 0, z: 1 });
  const B2 = w.spot("file:src/diff.rs");
  press(B2);
  await w.frame();
  moveTo({ x: B2.x + 2, y: B2.y + 2 });
  release({ x: B2.x + 2, y: B2.y + 2 });
  await w.frame();
  assert(m.sel === "file:src/diff.rs" && cv.v.x === 0 && cv.v.y === 0, "a press that hardly moved: a click, the box picked, the view where it was");
  await w.click("file:src/err.rs");
  assert(m.sel === "file:src/err.rs" && !cv.drag && !w.canvasNode().handlers.on_window_mouse_move, "a fast click (its release before the window's observers) ends the press too");
  // A release Herdr never tells (a move with no button held): the drag ends there, and later moves move nothing.
  press(B2);
  await w.frame();
  moveTo({ x: B2.x - 40, y: B2.y });
  const v2 = { ...cv.v };
  moveTo({ x: B2.x - 90, y: B2.y }, false);
  moveTo({ x: B2.x - 140, y: B2.y });
  await w.frame();
  assert(cv.v.x === v2.x && !cv.drag && !w.canvasNode().handlers.on_window_mouse_move, "a move with no button held ends the drag");
  // A click on the empty canvas (nothing under the pointer) clears the pick.
  await setView(w, { x: 0, y: 0, z: 1 });
  let empty = null;
  for (let y = 4; !empty && y < cv.h; y += 9) for (let x = 4; !empty && x < cv.w - 300; x += 9) if (!w.topAt({ x, y })) empty = { x, y };
  assert(empty && m.sel, "(an empty spot, and a pick)");
  w.fire(w.canvasNode(), "on_mouse_down:left", { button: "left", click_count: 1, ...w.canvasEvent(empty) });
  w.fire(w.canvasNode(), "on_click", { click_count: 1, modifiers: {} });
  await w.frame();
  assert.equal(m.sel, null, "a click on the empty canvas clears it");
  // The view follows a pick (j k [ ] a) only when it would leave the view: in view, it stays.
  await setView(w, { x: 0, y: 0, z: 1 });
  const order = L.order, inView = it => { const r = it.kind === "circle" ? { x: it.x - 40 * U, y: it.y - 46 * U, w: 80 * U, h: 86 * U } : it; return (r.x - cv.v.x) * cv.v.z >= 0 && (r.y - cv.v.y) * cv.v.z >= 0
    && (r.x + r.w - cv.v.x) * cv.v.z <= cv.w && (r.y + r.h - cv.v.y) * cv.v.z <= cv.h; };
  await w.key("j");
  assert(inView(order[0]) && cv.v.x === 0 && cv.v.y === 0, "j to a box in view: the view stays");
  await w.key("k");
  const lastBox = m.find(m.sel);
  assert(m.sel === order.at(-1).id && inView(lastBox) && (cv.v.x !== 0 || cv.v.y !== 0), `k round to the last (out of view before): the view follows it (${JSON.stringify(cv.v)})`);
  await setView(w, { x: L.w, y: L.h, z: 2 });
  await w.key("]");
  assert(m.sel?.startsWith("circle:") && inView(m.find(m.sel)), `] to a circle out of view: the view follows it (${JSON.stringify(cv.v)})`);
  // A canvas of another shape (taller): the map laid out again for it.
  const before = m.L;
  w.fire(w.canvasNode(), "on_size_change", { width: cv.w * 0.8, height: cv.h * 3 * 0.8 });
  await w.frame();
  assert(m.L !== before && (shape(m.L, cv) <= 1.6 || cv.quarters === 4), `a taller canvas: laid out again (${m.L.w} x ${m.L.h} for ${cv.w} x ${cv.h})`);
  noErrors(w);
  pass("moving the canvas: the wheel moves it (⇧ sideways, a trackpad both ways, in Herdr's zoom), kept on the map; a drag (a press anywhere on the map, past 4 px) moves it with the pointer in GPUI's order (window observers only while pressed, a closed hand, the release's click picking nothing) and ends on a move with no button held; a press that hardly moves is a click; the empty canvas clears; the view follows a pick only when it would leave the view");
}
{
  // What each zoom draws (DESIGN.md §3, and since the comets pass the map's zoom, contract.md Dec 10 ~02:25): text
  // from 9 px only, and every name (a comet's pill, a folder's title, a file's) at 12 px at the least (READ), each
  // only where it fits and covers no other: comets' names at every zoom, folders' titles where their strip holds
  // the name, files' names where their box does; counts and badges from about 65%; meters once they're a pixel
  // tall; glows from 40%; a folded field's dots once they're 2 px (else a tinted box); far out the boxes plain tiles
  // (no outline but the pick's); a circle's core 8 px at the least, bigger by generation far out too. ((T1) The tails'
  // bands at each zoom with Thin trails off; the thin line at each zoom: section (T1) thin trails.)
  const w = await world({ pics: [FAM], claim: true, shared: { "comet.try": { thin: false } } });
  const m = w.monitor(), cv = m.canvas, L = m.L, NAME = 13 * U;
  for (const z of [0.12, 0.2, 0.25, 0.3, 0.45, 0.56, 0.62, 0.7, 1, 2.5]) {
    // (Closer in, the view at the frame's left: the rest strip is left of it.)
    await setView(w, { x: z > 1 ? L.frame.x : 0, y: 0, z });
    const t = w.tree(), world_ = sub(w.byId("map-content", t)), circles = sub(w.byId("map-circles", t)), all = [...world_, ...circles];
    const sizes = all.filter(n => has(n, "text_size")).map(n => opv(n, "text_size"));
    assert(sizes.every(s => s >= 9 - 1e-9), `${z}: no text under 9 px (${Math.min(...sizes)})`);
    // (Up to 100% the whole map is in view: each detail is either drawn or not; closer in, only what's in view.)
    const whole = z <= 1, is = (what, drawn, cond) => { if (whole || drawn) assert.equal(drawn, cond, `${z}: ${what}`); };
    const READ = w.mod.look.READ, rs = Math.max(NAME * z, READ), lab = w.mod.draw.labelsOf(L, cv.view());
    const spots = new Set([...L.boxes, ...L.oboxes].map(b => key3((b.x + 14 * U) * z, (b.y + 14 * U) * z)));
    const names = world_.filter(n => has(n, "text_size") && near(opv(n, "text_size"), rs, 1e-9) && spots.has(key3(opv(n, "left"), opv(n, "top"))));
    // (A file's name whole or 8 letters of it, at READ px at the least; (U1) at every zoom: where its box doesn't hold
    // it, it runs on past the box.)
    assert(names.length > 0, `${z}: file names`);
    assert(names.length === lab.names.size && names.every(n => near(opv(n, "text_size"), rs, 1e-9)), `${z}: files' names at ${rs} px, as placed`);
    // (A name drawn whole, or 8 letters of it at the least with its …: never cut to a stub.)
    const whole8 = (n, full) => [...text(n)].length >= Math.min([...full].length, 8);
    for (const n of names) { const b = [...L.boxes, ...L.oboxes].find(b => near(opv(n, "left"), (b.x + 14 * U) * z, 1e-9) && near(opv(n, "top"), (b.y + 14 * U) * z, 1e-9));
      assert(b && whole8(n, w.mod.words.shown(b.name)), `${z}: ${b?.path}'s name whole or 8 letters of it (${text(n)})`); }
    for (const c of L.cards) { const tn = lab.titles.get(c.id) ? world_.find(n => has(n, "font_weight") && opv(n, "font_weight") === 700 && near(opv(n, "left"), lab.titles.get(c.id).x, 1e-9) && near(opv(n, "top"), lab.titles.get(c.id).y, 1e-9)) : null;
      if (tn) assert(whole8(tn, w.mod.words.shown(c.name)), `${z}: ${c.path}'s title whole or 8 letters of it (${text(tn)})`); }
    // (What was done, the icons, come back with the counts and badges, after the names.)
    const ICONS = Object.values(w.mod.look.DID_ICON), icons = world_.filter(n => n.kind === "svg" && ICONS.includes(opv(n, "src")));
    is("what was done, its icons", icons.length > 0, 11 * U * z >= 9);
    const tags = circles.filter(n => String(S.idOf(n) ?? "").startsWith("tag:"));
    assert(tags.length > 0 && tags.length === lab.pills.size, `${z}: comets' names at every zoom (${tags.length} of ${L.circles.length})`);
    const pillText = tags.flatMap(n => sub(n)).filter(n => has(n, "text_size") && !String(S.idOf(n) ?? "").includes(":"));
    assert(pillText.length && pillText.every(n => opv(n, "text_size") >= READ - 1e-9), `${z}: comets' names never under ${READ} px`);
    // (No name covers another: the pills, the titles and the files' names as placed, (U1) as wide as drawn.)
    const rects = [...lab.pills.values(), ...[...lab.titles.values()].map(t => ({ x: t.x, y: t.y, w: t.room, h: t.s * 1.25 })),
      ...[...lab.names].map(([id, n]) => { const b = L.boxes.find(x => x.id === id) ?? L.oboxes.find(x => x.id === id); return { x: (b.x + 14 * U) * z, y: (b.y + 14 * U) * z, w: n.room, h: n.s * 1.25 }; })];
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      assert(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), `${z}: two names overlap (${JSON.stringify([a, b])})`);
    }
    const counts = all.filter(n => opv(n, "text_size") === 11 * U * z);
    is("counts and badges", counts.length > 0, 11 * U * z >= 9);
    // ((N1) The meters a layer of their own over the map's parts, 6 px tall at 100% (3 at the least), round, each
    // where the 3 px one's middle was.)
    const D = w.mod.draw, mh = Math.max(D.METER_LEAST, D.METER_H * z), meters_ = sub(w.byId("map-meters", t));
    const meterAt = (x, mid) => meters_.some(n => opv(n, "opacity") === 0.85 && near(opv(n, "h"), mh, 1e-9) && near(opv(n, "rounded"), mh / 2, 1e-9) && near(opv(n, "left"), x * z, 1e-9) && near(opv(n, "top"), mid * z - mh / 2, 1e-9));
    const srcCard = L.cards.find(c => c.path === "src"), aBox = L.boxes.find(b => b.path === "src/a.rs");
    is("a folder's meter", meterAt(srcCard.x + 16 * U, srcCard.y + D.CARD_METER), 3 * U * z >= 1);
    is("a box's meter", meterAt(aBox.x + 12 * U, aBox.y + aBox.h - D.BOX_METER), 3 * U * z >= 1);
    const hot = L.boxes.find(b => b.hot), glows = world_.filter(n => String(opv(n, "bg")).endsWith("14") && near(opv(n, "left"), (hot.x - 5 * U) * z, 1e-9));
    is("glows", glows.length > 0, z >= 0.4);
    const dots = world_.filter(n => n.kind === "path" && opv(n, "path").dash && near(opv(n, "path").w, 2.2, 1e-9));
    is("a folded field's dots", dots.length > 0, 7 * z >= 2);
    const boxes = L.boxes.map(b => w.byId(b.id, t)).filter(Boolean);
    assert.equal(boxes.length, L.boxes.length, `${z}: every box in view drawn`);
    if (NAME * z < 9) {
      assert(boxes.every(n => !has(n, "border")), `${z}: plain tiles`);
      const { mix } = w.mod.look, tileOf = b => b.sensitive ? mix("#1a0e0e", "#ff6b6b", 0.45) : b.did ? mix("#16241c", b.by ?? "#6f9a7e", 0.22 + 0.6 * b.s) : "#22352a";
      for (const b of [...L.boxes, ...L.oboxes]) assert.equal(opv(w.byId(b.id, t), "bg"), tileOf(b), `${z}: ${b.path}'s tile as bright as its touch`);
    }
    const chevrons = world_.filter(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/chevron.svg");
    is("chevrons", chevrons.length > 0, NAME * z >= 9);
    const field = L.fields[0], fbox = world_.find(n => near(opv(n, "left"), field.x * z, 1e-9) && near(opv(n, "top"), field.y * z, 1e-9) && near(opv(n, "w"), field.w * z, 1e-9));
    if (whole || fbox) assert.equal(opv(fbox, "bg"), 7 * z >= 2 ? "#16241c" : w.mod.look.mix("#16241c", field.color, 0.06 + 0.24 * field.s), `${z}: the folded field ${7 * z >= 2 ? "with dots" : "tinted"}`);
    assert(!world_.some(n => has(n, "rounded_full")), `${z}: no trail dots (solid lines)`);
    for (const c of L.circles.filter(c => c.running && !c.pr.outside)) {
      const el = w.byId(c.id, t);
      if (el) assert.equal(el.kidsResolved.some(k => String(opv(k, "bg")) === w.mod.look.alpha(c.color, 0.06)), z >= 0.4, `${z}: ${c.pr.name}'s glow`);
    }
    const dir = w.byId("dir:src", t), title = world_.find(n => text(n) === "src" && has(n, "font_weight"));
    const src = L.cards.find(c => c.path === "src");
    is("the folder's name", Boolean(title), lab.titles.has(src.id));
    if (whole) assert(lab.titles.has(src.id) || lab.pills.size > 0, `${z}: src's title where it fits`);
    if (title) assert(near(opv(title, "text_size"), rs, 1e-9)
      && near(opv(title, "top"), NAME * z >= READ ? (src.y + 12 * U) * z : src.y * z + Math.max(0, (42 * U * z - rs * 1.25) / 2), 1e-9), `${z}: at ${NAME * z >= READ ? "the map's size" : `${READ} px, in its title strip's middle`}`);
    const cores = L.circles.map(c => w.byId(`core:${c.id}`, t)).filter(Boolean);
    assert(cores.length && cores.every(n => opv(n, "size") >= 8 - 1e-9), `${z}: the circles' cores 8 px at the least`);
    // (Far out a generation's size still shows: an agent's head bigger than what it ran.)
    const g0 = L.circles.find(c => c.gen === 0 && w.byId(`core:${c.id}`, t)), g1 = L.circles.find(c => c.gen >= 1 && w.byId(`core:${c.id}`, t));
    if (g0 && g1 && L.tries?.sizes !== false) assert(opv(w.byId(`core:${g0.id}`, t), "size") > opv(w.byId(`core:${g1.id}`, t), "size") + 1, `${z}: ${g0.pr.name}'s head bigger than ${g1.pr.name}'s`);
    // (The comets' tails: their bands follow the zoom; a launch arc 1 px wide at the least.)
    const tl = sub(w.byId("map-tails", t)), bands = tl.filter(n => n.kind === "path" && opv(n, "path").kind === "fill"), arcs = tl.filter(n => n.kind === "path" && opv(n, "path").kind === "stroke");
    assert(bands.length && !world_.some(n => n.kind === "path" && opv(n, "path").calls.some(k => k[0] === "curve_to")), `${z}: the tails drawn, in their own layer`);
    for (const c of L.circles.filter(c => c.tail)) for (const b of c.tail.bands) {
      // ((U1) Thick tails 3 px wide at the least on screen: a pair of the ring's points, 1 and N-2, facing each other
      // across the tail, may move apart about their middle, which stays where the layout put it.)
      const k = (b.poly.length >> 1) - 2, mid = q => [(q[1][0] + q[q.length - 2][0]) / 2, (q[1][1] + q[q.length - 2][1]) / 2];
      const n = bands.find(n => { const q = opv(n, "path").calls[0][1], m = mid(q); return n.ops.find(o => o[0] === "path")[2] === c.color && q.length === k + 2
        && near(m[0], (b.poly[2] + b.poly[2 * k]) / 2 * z, 1e-6) && near(m[1], (b.poly[3] + b.poly[2 * k + 1]) / 2 * z, 1e-6); });
      if (whole) assert(n, `${z}: ${c.pr.name}'s tail at the zoom`);
    }
    assert(arcs.length && arcs.every(n => opv(n, "path").dash === null && near(opv(n, "path").w, 1, 1e-9)), `${z}: launch arcs solid, (U1) 1 px wide on screen at any zoom`);
    noErrors(w);
  }
  // A circle's tag: above it (below for every other circle on one box), the picked one's a little further off;
  // the circles drawn once, in their own layer.
  await setView(w, { x: 0, y: 0, z: 1 });
  for (const c of L.circles) {
    const el = w.byId(c.id), tag = w.byId(`tag:${c.id}`);
    assert.equal(w.ids(x => x === c.id).length, 1, `${c.pr.name}: drawn once`);
    assert(w.ancestors(el).includes(w.byId("map-circles")), `${c.pr.name}: in the circles' layer`);
    if (tag) assert(near(opv(el, "top") + opv(tag, "top"), c.name.y, 1e-9) && near(opv(el, "left") + opv(tag, "left"), c.name.x, 1e-9), `${c.pr.name}'s name pill where the placer put it`);
  }
  // Far out the picked box keeps its outline.
  await w.click("file:src/a.rs");
  await setView(w, { x: 0, y: 0, z: 0.2 });
  assert.equal(opv(w.byId("file:src/a.rs"), "border_color"), "#e8efe9", "far out, the picked tile outlined");
  // Only the map zooms: the top bar, the Inspector and the hint line keep their sizes.
  const sizes = () => ["comet-top", "comet-inspector", "comet-hint"].map(id => sub(w.byId(id)).map(n => [opv(n, "text_size"), opv(n, "h"), opv(n, "w")]));
  const at1 = (await setView(w, { x: 0, y: 0, z: 1 }), JSON.stringify(sizes()));
  await setView(w, { x: 0, y: 0, z: 3 });
  assert.equal(JSON.stringify(sizes()), at1, "the top bar, the Inspector and the hint line don't zoom");
  {
    const wc = await world({ pics: [CAT], claim: true }), mc = wc.monitor(), made = mc.L.boxes.find(b => b.gone);
    await setView(wc, { x: 0, y: 0, z: 0.2 });
    assert(made && opv(wc.byId(made.id), "opacity") === 0.45, "far out, a deleted file's tile dimmed");
    noErrors(wc);
  }
  // What a part drawn at its own size uses (no view): everything at 100%, with its own handlers, the circles too.
  const at100 = w.mod.draw.mapContent(L, { act: m.act, sel: null, home: x => x }).node, nodes = [];
  const walk = n => { if (!n || typeof n === "string") return; nodes.push(n); for (const k of n.kids) walk(k); };
  walk(at100);
  const byId = id => nodes.find(n => S.idOf(n) === id);
  assert(L.boxes.every(b => byId(b.id)?.handlers.on_hover && byId(b.id).handlers.on_click && opv(byId(b.id), "left") === b.x), "at its own size: every box, with its handlers");
  // (Every file's name, but where a comet's name pill covers it: the pill is placed first.)
  const lab100 = w.mod.draw.labelsOf(L, w.mod.draw.AT_100), pills = [...lab100.pills.values()];
  const under = b => { const nx = b.x + 14 * U, ny = b.y + 14 * U, nw = textOf12(w.mod.words.shown(b.name)) / 12 * 13 * U, nh = 13 * U * 1.25;
    return pills.some(p => p.x - 6 < nx + nw && nx < p.x + p.w + 6 && p.y - 6 < ny + nh && ny < p.y + p.h + 6); };
  assert(L.circles.every(c => byId(c.id)?.ops.some(o => o[0] === "spring")) && nameNodes(nodes, L, 1).length === lab100.names.size
    && [...L.boxes, ...L.oboxes].every(b => lab100.names.has(b.id) || under(b)), `its circles (with springs) and every name a comet's pill doesn't cover (${nameNodes(nodes, L, 1).length} drawn, ${lab100.names.size} placed, ${[...L.boxes, ...L.oboxes].filter(b => !lab100.names.has(b.id) && !under(b)).map(b => b.path)} left out)`);
  pass("what each zoom draws: no text under 9 px, and every name at 12 px at the least, only where it fits and covers no other (comets' names at every zoom, then folders' titles, then files' names); counts and badges from about 65%; meters once a pixel tall; glows from 40%; field dots once 2 px; far out plain tiles (the pick outlined); circles' cores 8 px at the least and bigger by generation far out; no trail dots; the top bar, Inspector and hint line never zoom");
}
{
  // The dot grid (Matrix's: 26 px at 100%, #1d3026, 2.2 px dots): one path of dashed rows over the canvas, the
  // dots on the canvas's own spots (thinned or filled in by twos, 18 to 36 px apart on screen), so they move and
  // scale with the map; and the darker edges, four straight gradients.
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor(), cv = m.canvas;
  const gridOf = () => { const c = w.canvasNode(); return c.kidsResolved.find(k => k.kind === "path" && opv(k, "path").dash); };
  for (const [z, p] of [[1, 26], [0.5, 26], [0.6, 31.2], [0.65, 33.8], [0.3, 31.2], [1.5, 19.5], [1.38, 35.88], [3, 19.5], [0.1, 20.8], [4, 26]]) {
    await setView(w, { x: 37, y: 11, z });
    const g = gridOf(), path = opv(g, "path"), s = p / cv.v.z;
    assert(g && opv(g, "path").kind === "stroke" && near(path.w, 2.2, 1e-9) && opv(g, "path").dash.length === 2, `${z}: one dashed path`);
    assert(near(path.dash[0], 2.2, 1e-9) && near(path.dash[0] + path.dash[1], p, 1e-6), `${z}: dots ${p} px apart (${path.dash[0] + path.dash[1]})`);
    assert.equal(g.ops.find(o => o[0] === "path")[2], "#1d3026");
    // ((LAG) The path is built for its first dot at the element's top left, and the element placed at that dot's spot:
    // its rows and dots in the canvas's px are the path's plus the element's place.)
    const gx = opv(g, "left") ?? 0, gy = opv(g, "top") ?? 0;
    const moves = path.calls.filter(k => k[0] === "move_to").map(k => [k[0], k[1] + gx, k[2] + gy]), ys = moves.map(k => k[2]);
    assert(ys.every((y, i) => !i || near(y - ys[i - 1], p, 1e-6)) && ys[0] >= -1e-9 && ys[0] < p && ys.at(-1) >= cv.h - p, `${z}: rows ${p} px apart over the canvas`);
    // On the canvas's spots: a dot at layout point k s, for whole k.
    const lx = cv.v.x + (moves[0][1] + 1.1) / cv.v.z, ly = cv.v.y + ys[0] / cv.v.z;
    assert(near(lx / s, Math.round(lx / s), 1e-6) && near(ly / s, Math.round(ly / s), 1e-6), `${z}: the dots on the canvas's spots (${lx}, ${ly} for ${s})`);
    assert(near(opv(g, "w"), cv.w, 1e-9) && near(opv(g, "h"), cv.h, 1e-9), "over the whole canvas");
  }
  // The darker edges: four strips at the canvas's edges, each a gradient from dark to clear.
  const strips = w.canvasNode().kidsResolved.filter(k => k.kind === "path" && opv(k, "path").kind === "fill");
  assert.equal(strips.length, 4, "four strips");
  for (const s of strips) { const bg = s.ops.find(o => o[0] === "path")[2]; assert(bg.__bg && bg.kind === "linear" && bg.from.color === "#00000038" && bg.to.color === "#00000000", "dark to clear"); }
  assert.deepEqual(strips.map(s => s.ops.find(o => o[0] === "path")[2].angle).sort((a, b) => a - b), [0, 90, 180, 270], "one for each edge");
  const e = Math.round(Math.min(cv.w, cv.h) * 0.18), boxOf = s => [opv(s, "left"), opv(s, "top"), opv(s, "w"), opv(s, "h")];
  assert.deepEqual(strips.map(boxOf), [[0, 0, cv.w, e], [0, cv.h - e, cv.w, e], [0, 0, e, cv.h], [cv.w - e, 0, e, cv.h]], "each 18% of the shorter side in, dark at its edge");
  assert.deepEqual(strips.map(s => s.ops.find(o => o[0] === "path")[2].angle), [180, 0, 90, 270], "the top dark at the top, the bottom at the bottom, the left at the left, the right at the right");
  // Below the map: the edges first, the grid over them (its dots show to every edge: the owner's "I want the entire
  // screen in comet look like grid. But instead the dots are present only in a square"), then the map's layer, then the
  // control.
  const kids = w.canvasNode().kidsResolved.map(k => S.idOf(k) ?? k.kind);
  assert.deepEqual(kids, ["path", "path", "path", "path", "path", "map-world", "map-zoom"], kids.join());
  const order = w.canvasNode().kidsResolved.filter(k => k.kind === "path").map(k => opv(k, "path").dash ? "grid" : "edge");
  assert.deepEqual(order, ["edge", "edge", "edge", "edge", "grid"], `the dots over the darker edges (${order})`);
  // At every pan and zoom, off the map too, the dots reach every edge of the canvas: rows from the top to the bottom,
  // each from the left edge to past the right one.
  for (const v of [{ x: -5000, y: -3000, z: 0.1 }, { x: 37, y: 11, z: 4 }, { x: 20000, y: 9000, z: 0.5 }, { x: -200, y: 400, z: 1.7 }]) {
    await setView(w, v);
    const g = gridOf(), path = opv(g, "path"), p = path.dash[0] + path.dash[1], gx = opv(g, "left") ?? 0, gy = opv(g, "top") ?? 0, at = k => [k[0], k[1] + gx, k[2] + gy];
    const moves = path.calls.filter(k => k[0] === "move_to").map(at), lines = path.calls.filter(k => k[0] === "line_to").map(at);
    assert(moves.length && moves[0][2] < p && moves.at(-1)[2] >= cv.h - p && moves.every(k => k[1] <= p) && lines.every(k => k[1] >= cv.w), `${JSON.stringify(cv.v)}: the dots over the whole canvas`);
    // (Each row a whole number of dots: its dashes start at its first dot.)
    assert(lines.every((k, i) => near(((k[1] - moves[i][1]) / p) % 1, 0, 1e-6) || near(((k[1] - moves[i][1]) / p) % 1, 1, 1e-6)), "rows of whole dots");
  }
  noErrors(w);
  pass("the dot grid: one path of dashed 2.2 px dots in #1d3026 over the canvas, 26 px apart at 100%, thinned or filled in by twos (18 to 36 px apart), on the canvas's own spots so it moves and zooms with the map, reaching every edge at every pan and zoom (rows of whole dots); the darker edges four straight gradients under the dots; the map's layer above them, the control on top");
}
{
  // Moving dots (settings' grid_motion, off by default; the owner: "Option to animate the dots in setting like it's in
  // space"): the still grid as it is, and over it four layers of stars, each an id'd div (Herdr paints a path's level
  // only from a div around it: fix6) whose opacity Herdr swings natively with a loop ((S1): no timer, no step, the
  // map not drawn again for it); off again, the one still path.
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor(), cv = m.canvas, C = w.mod.canvas;
  const quarters = () => w.canvasNode().kidsResolved.filter(k => String(S.idOf(k) ?? "").startsWith("map-star-"));
  const stills = () => w.canvasNode().kidsResolved.filter(k => k.kind === "path" && opv(k, "path").dash);
  const mp = () => [...w.h.renders].filter(([v]) => v.constructor.name === "MapPart").reduce((a, [, n]) => a + n, 0);
  const drawsOver = async ms => { const b = mp(); for (let t = 0; t < ms; t += 250) await w.frame(250); return mp() - b; };
  assert(!quarters().length && stills().length === 1, "off by default: one still path");
  const idleOff = await drawsOver(4000);
  w.core.settings.grid_motion = true;
  S.setShared("comet.settings.at", Date.now());
  await w.frame(50);
  await w.frame(50);
  let q = quarters();
  assert.equal(q.length, 4, "on: four layers of stars");
  assert(stills().length === 1 && opv(stills()[0], "path").dash[0] + opv(stills()[0], "path").dash[1] === C.gridOf(cv.v).p, "on: the still grid as it is, under them");
  const p = C.gridOf(cv.v).p;
  for (const [g, n] of q.entries()) {
    assert(n.kind === "div" && S.idOf(n) === `map-star-${g}`, `layer ${g}: an id'd div`);
    const star = n.kidsResolved.find(k => k.kind === "path"), path = opv(star, "path");
    assert(star && near(path.dash[0], 2.2, 1e-9) && near(path.dash[0] + path.dash[1], C.STAR_TILE * p, 1e-6), `layer ${g}: a star a tile apart in its rows`);
    const lp = n.ops.find(o => o[0] === "loop");
    assert(lp && lp[1] === "opacity" && lp[2].period >= 2000 && lp[2].easing === "ease-in-out", `layer ${g}: its opacity swung natively by a loop (${JSON.stringify(lp)})`);
    assert(!n.ops.some(o => o[0] === "transition" || o[0] === "spring"), `layer ${g}: no transition or spring (S1: they never ran)`);
  }
  // (No timer and no draw for the stars: idle, the map is drawn as often with them as without.)
  const idleOn = await drawsOver(4000);
  assert(idleOn === idleOff && !w.h.timers?.some?.(t => /twinkl/.test(String(t.fn ?? ""))), `on: nothing drawn for the stars while idle (${idleOn} map draws in 4 s, ${idleOff} with still dots)`);
  // Off screen (the window hidden) and back: the same layers (Herdr runs a loop only while it's drawn).
  w.h.win = { ...(w.h.win ?? {}), visible: false };
  S.call(w.root, "event", cx => cv.redraw({ canvas: true }, cx));
  await w.frame(10);
  w.h.win = { ...(w.h.win ?? {}), visible: true };
  S.call(w.root, "event", cx => cv.redraw({ canvas: true }, cx));
  await w.frame(10);
  assert.equal(quarters().length, 4, "back on screen: the four layers");
  // Off again: one still path.
  w.core.settings.grid_motion = false;
  S.setShared("comet.settings.at", Date.now() + 1);
  await w.frame(50);
  await w.frame(50);
  assert(!quarters().length && w.canvasNode().kidsResolved.filter(k => k.kind === "path" && opv(k, "path").dash).length === 1, "off again: one still path");
  noErrors(w);
  pass("moving dots (grid_motion): off by default (one still path); on, the still grid as it is under four layers of stars, each an id'd div whose opacity Herdr swings natively with a loop (ease-in-out, no transition or spring), nothing drawn for them while idle; off again, the one still path");
}
{
  // Built for the view and half a view around it: parts past that aren't drawn at all; a move within it draws the
  // canvas alone (its layer moves); past it the map's parts are built again for the new place.
  const B = big();
  // (A2a) A comet far from the rest: its whole trail among the last folder's last files, so a tail outside the region is
  // there to be culled (every other tail of this picture crosses the whole map).
  const lastFiles = B.files.filter(f => f.path.startsWith("dir11/") && f.did).map(f => f.path).slice(-4);
  B.procs.push({ ...B.procs[2], id: `4799@${B.at - 9000}`, pid: 4799, name: "zig", agent: null, at: lastFiles.at(-1),
    trail: lastFiles.map((p, j) => [p, B.at - (lastFiles.length - j) * 900]), files: lastFiles.map((p, j) => [p, 1, B.at - j * 1000]) });
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [1800, 1100] });
  const m = w.monitor(), cv = m.canvas, L = m.L, name = v => v.constructor.name;
  const vw = cv.w / cv.v.z, vh = cv.h / cv.v.z, want = { x0: cv.v.x - vw / 2, y0: cv.v.y - vh / 2, x1: cv.v.x + 1.5 * vw, y1: cv.v.y + 1.5 * vh };
  assert(nearP({ x: cv.region.x0, y: cv.region.y0 }, { x: want.x0, y: want.y0 }) && nearP({ x: cv.region.x1, y: cv.region.y1 }, { x: want.x1, y: want.y1 }), JSON.stringify(cv.region));
  const meets = (b, r) => b.x + b.w >= r.x0 && b.x <= r.x1 && b.y + b.h >= r.y0 && b.y <= r.y1;
  let tailsOut = 0;
  const check = what => {
    const t = w.tree(), r = cv.region;
    for (const b of [...L.boxes, ...L.oboxes, ...L.cards, { ...L.band, id: "band" }]) assert.equal(Boolean(w.byId(b.id, t)), meets(b, r), `${what}: ${b.id} drawn only in the region`);
    for (const c of L.circles) assert.equal(Boolean(w.byId(c.id, t)), meets({ x: c.x - 100 * U, y: c.y - 100 * U, w: 200 * U, h: 200 * U }, r), `${what}: ${c.pr.name} drawn only in the region`);
    // (A comet's tail is built when its head or a point of its curve is in the region.)
    const tailIn = c => c.tail && !c.dim && (meets({ x: c.x - 80 * U, y: c.y - 80 * U, w: 160 * U, h: 160 * U }, r) || c.tail.dense.some(p => meets({ x: p.x - 20, y: p.y - 20, w: 40, h: 40 }, r)));
    // ((T1) A thin tail's pieces as its bands, (FD) and their round joins.)
    const want = L.circles.filter(tailIn).reduce((a, c) => a + (c.tail.line ? c.tail.line.length + c.tail.line.filter(b => b.join).length : c.tail.bands.length), 0);
    const paths = t.all.filter(n => tailPath(n) && w.ancestors(n, t).includes(w.byId("map-tails", t))).length;
    if (L.circles.some(c => c.tail && !tailIn(c))) tailsOut++;
    assert(want > 0 && paths === want, `${what}: the tails in the region only (${paths} of ${want}; ${L.circles.filter(c => c.tail && !tailIn(c)).length} out)`);
    assert(L.boxes.some(b => !meets(b, r)) && L.boxes.some(b => meets(b, r)), "(some in, some out)");
  };
  check("at the top left");
  await wheelAt(w, { x: 100, y: 100 }, { x: 0, y: -0.3 * cv.h });
  // (A2b: and the lines from the Inspector's comet list, which follow the view, while they're drawn.)
  assert.deepEqual(w.rendered.map(name), w.monitor().linesDrawn ? ["MapPart", "LinesPart"] : ["MapPart"], "a move within it: the canvas alone (and the Inspector's lines)");
  const layer = w.byId("map-world");
  assert(near(opv(layer, "top"), -cv.v.y * cv.v.z, 1e-9) && near(opv(layer, "left"), -cv.v.x * cv.v.z, 1e-9), "its layer at the view");
  await wheelAt(w, { x: 100, y: 100 }, { x: 0, y: -0.4 * cv.h });
  assert(["CirclesPart", "MapPart", "WorldPart"].every(n => w.rendered.map(name).includes(n)), `past it: the map's parts again (${w.rendered.map(name)})`);
  check("moved down");
  // (The far comet's tail outside the region at the top left: culled, the count above being the culling's check.)
  const far = L.circles.find(c => c.pr.name === "zig");
  assert(far?.tail && tailsOut >= 1, `a comet far from the rest: its tail outside the region culled (${tailsOut} of 2 checks had one out)`);
  noErrors(w);
  pass("the canvas builds the view and half a view around it (nothing past it); a move within that draws the canvas alone, past it the map's parts are built again");
}

// ---- (R15b) the comets' tails keep each band's built path for the zoom it was drawn at (draw.js tailsContent): a
// ---- draw again at that zoom builds no path (Herdr's add_polygon and build are most of a tail's draw), a new zoom
// ---- builds them all again; only the opacity is set per draw (the lit family) ----
{
  const B = big();
  // ((T1) The bands: Thin trails off. The thin line's pieces kept alike: section (T1) thin trails.)
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [1800, 1100], shared: { "comet.try": { thin: false } } });
  const m = w.monitor(), L = m.L, D = w.mod.draw, PB = S.PathBuilder, fill0 = PB.fill;
  const tailed = L.circles.filter(c => c.tail && !c.dim), want = tailed.reduce((a, c) => a + c.tail.bands.length, 0);
  assert(tailed.length >= 3 && want >= 10, `(comets with tails: ${tailed.length}, bands ${want})`);
  // (A band's points kept flat in the layout, x and y in turn (comets.js tailOf): one object a band for a garbage
  // collection to walk, not one a point.)
  assert(tailed.every(c => c.tail.bands.every(b => b.poly instanceof Float64Array && b.poly.length >= 8 && b.poly.length % 4 === 0)), "a band's points kept flat");
  let fills = 0;
  PB.fill = () => { fills++; return fill0(); };
  try {
    // The bands drawn (filled paths) at zoom Z, the whole map (no region), FOCUS the comet under the pointer.
    const draw = (z, focus = null) => {
      fills = 0;
      const kids = D.tailsContent(L, { view: w.mod.canvas.detail(z), focus, dots: false }).node.kids.filter(n => n.kind === "path" && opv(n, "path").kind === "fill");
      return { fills, paths: kids.map(n => opv(n, "path")), o: kids.map(n => opv(n, "opacity")) };
    };
    const z1 = 0.37, z2 = 0.52;
    assert(![z1, z2].includes(m.canvas.v.z), "(zooms the monitor hasn't drawn at)");
    const first = draw(z1);
    assert.equal(first.fills, want, `a zoom's first draw builds every band's path (${first.fills} of ${want})`);
    const b0 = tailed[0].tail.bands[0], p0 = first.paths[0].calls.find(k => k[0] === "add_polygon")[1][0];
    assert(near(p0[0], b0.poly[0] * z1, 1e-9) && near(p0[1], b0.poly[1] * z1, 1e-9), `its points at the zoom (${p0})`);
    const again = draw(z1);
    assert.equal(again.fills, 0, `a draw again at the same zoom builds no path (${again.fills})`);
    assert(again.paths.length === want && again.paths.every((p, i) => p === first.paths[i]), "the same built paths, kept");
    assert.deepEqual(again.o, first.o, "the same opacities");
    // The lit family (the pointer on a comet): no path built, only the opacities change.
    const lit = draw(z1, tailed[0].id);
    assert(lit.fills === 0 && lit.paths.every((p, i) => p === first.paths[i]), `the lit family: no path built (${lit.fills})`);
    assert(lit.o.some((o, i) => o < first.o[i] - 1e-9) && lit.o.some((o, i) => near(o, first.o[i], 1e-9)), "the lit family: the rest dimmed by the opacity alone");
    const next = draw(z2);
    assert.equal(next.fills, want, `a new zoom builds them all again (${next.fills} of ${want})`);
    const p1 = next.paths[0].calls.find(k => k[0] === "add_polygon")[1][0];
    assert(near(p1[0], b0.poly[0] * z2, 1e-9) && near(p1[1], b0.poly[1] * z2, 1e-9), `at the new zoom (${p1})`);
    assert.equal(draw(z2).fills, 0, "and none the next time");
    // One zoom kept a band (the last drawn): back at the first zoom they're built again.
    assert.equal(draw(z1).fills, want, "back at the zoom before: built again (one zoom kept)");
  } finally {
    PB.fill = fill0;
  }
  noErrors(w);
  pass(`the comets' tails keep each band's points flat and its built path for its zoom: a zoom's first draw builds every band's path (${want}), a draw again at it none (the same paths, the opacities set per draw: the lit family dims the rest by opacity alone), a new zoom builds them all again`);
}

// ---- (R15c) a new picture is a new layout with new bands: a comet whose band has the same points as the one drawn for
// ---- it before, at the same zoom, takes its built path (draw.js tailsContent, TAILS), so a picture with one comet
// ---- moved builds that comet's bands only; a comet that's gone is dropped (built again when it comes back) ----
{
  const B = big();
  // ((T1) The bands: Thin trails off. The thin line's pieces taken over alike: section (T1) thin trails.)
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [1800, 1100], shared: { "comet.try": { thin: false } } });
  const m = w.monitor(), D = w.mod.draw, PB = S.PathBuilder, fill0 = PB.fill, at = B.at + 1000;
  const lay = pic => m.canvas.lay(pic, { width: m.mapW, now: pic.at, ...m.nav.opts(), tries: w.mod.comets.tries({ thin: false }), visible: m.filters.visible(pic, pic.at) });
  const tailed = L => L.circles.filter(c => c.tail && !c.dim), bandsOf = L => tailed(L).reduce((a, c) => a + c.tail.bands.length, 0);
  const L0 = m.L, X = tailed(L0).find(c => c.running), Y = tailed(L0).find(c => c.running && c.id !== X.id);
  // The picture a second later with X on a file 5 along from its own (its trail gains it, its oldest step dropped).
  const plainFiles = B.files.filter(f => !f.folder).map(f => f.path), moved = pic => {
    const P = structuredClone(pic), p = P.procs.find(q => q.id === X.id), f = plainFiles[(plainFiles.indexOf(p.at) + 5) % plainFiles.length];
    p.trail = [...p.trail.slice(1), [f, at]];
    p.at = f;
    P.at = at;
    P.seq++;
    return P;
  };
  const B1 = moved(B), B2 = structuredClone(B1);
  B2.procs = B2.procs.filter(q => q.id !== Y.id);
  const L1 = lay(B1), x1 = L1.circles.find(c => c.id === X.id), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  // (Every other comet's tail the same points as before: only X moved.)
  assert(x1?.tail && !same(x1.tail.bands[0].poly, X.tail.bands[0].poly), "(X's tail moved)");
  assert(tailed(L1).filter(c => c.id !== X.id).every(c => { const o = L0.circles.find(q => q.id === c.id); return o.tail.bands.length === c.tail.bands.length && c.tail.bands.every((b, i) => same(b.poly, o.tail.bands[i].poly)); }), "(the rest as before)");
  let fills = 0;
  PB.fill = () => { fills++; return fill0(); };
  try {
    const draw = (L, z) => {
      fills = 0;
      const kids = D.tailsContent(L, { view: w.mod.canvas.detail(z), focus: null, dots: false }).node.kids.filter(n => n.kind === "path" && opv(n, "path").kind === "fill");
      return { fills, paths: kids.map(n => opv(n, "path")) };
    };
    const z1 = 0.37, z2 = 0.52;
    assert(![z1, z2].includes(m.canvas.v.z), "(zooms the monitor hasn't drawn at)");
    const d0 = draw(L0, z1);
    assert.equal(d0.fills, bandsOf(L0), `the picture at a new zoom: every band built (${d0.fills})`);
    const d1 = draw(L1, z1), nx = x1.tail.bands.length;
    assert.equal(d1.fills, nx, `the next picture, one comet moved: only its ${nx} bands built (${d1.fills} of ${bandsOf(L1)})`);
    // (The others' built paths are the ones drawn before; X's are new.)
    const pathsOf = (L, d, id) => { let k = 0; const out = []; for (const c of tailed(L)) for (const _ of c.tail.bands) { if (c.id === id) out.push(d.paths[k]); k++; } return out; };
    assert(tailed(L1).filter(c => c.id !== X.id).every(c => pathsOf(L1, d1, c.id).every((p, i) => p === pathsOf(L0, d0, c.id)[i])), "the comets that didn't move keep their built paths");
    assert(pathsOf(L1, d1, X.id).every(p => !d0.paths.includes(p)), "the moved comet's are built again");
    const p1 = pathsOf(L1, d1, X.id)[0].calls.find(k => k[0] === "add_polygon")[1][0];
    assert(near(p1[0], x1.tail.bands[0].poly[0] * z1, 1e-9) && near(p1[1], x1.tail.bands[0].poly[1] * z1, 1e-9), `at its new points (${p1})`);
    assert.equal(draw(L1, z1).fills, 0, "drawn again: none");
    // A layout of the same picture again (a fold, a fade) at a new zoom: one zoom a band, so every band built.
    const L1b = lay(B1);
    assert.equal(draw(L1b, z2).fills, bandsOf(L1b), "the same picture laid out again at a new zoom: every band built");
    // A comet gone (Y), then back with the same points: dropped meanwhile, so its bands are built again.
    const L2 = lay(B2);
    assert(!L2.circles.some(c => c.id === Y.id), "(Y gone)");
    assert.equal(draw(L2, z2).fills, 0, "Y gone: the rest keep theirs");
    const L3 = lay(B1), ny = L3.circles.find(c => c.id === Y.id).tail.bands.length;
    assert.equal(draw(L3, z2).fills, ny, `Y back: only its ${ny} bands built again (dropped while it was gone)`);
  } finally {
    PB.fill = fill0;
  }
  noErrors(w);
  pass("a new picture keeps the built paths of the comets that didn't move (their bands the same points at the same zoom): one comet moved builds its bands only, the rest take the paths drawn before; the same picture laid out again at a new zoom builds them all (one zoom a band); a comet gone is dropped, and built again when it comes back");
}

// ---- (R15c) the names' places as before R15c: draw.js labelsOf keeps each name's letters (as drawn, shown()) across
// ---- pictures and zooms instead of measuring them with textW every time; every name's place on five pictures (big()
// ---- with names of letters past U+FFFF and a control letter, about 1,000 files, long names, families, the scene's
// ---- busiest) at 24 zooms is the one 7a4d529 placed (tests/mod/labels-r15c.json: a hash a picture and zoom, made
// ---- with 7a4d529's draw.js; after a change meant to move names, COMET_LABELS_WRITE=1 writes it again) ----
{
  const { createHash } = await import("node:crypto");
  const B = big(), A = big({ folders: 40, per: 24 }), plain = B.files.filter(f => !f.folder);
  plain[3].path = plain[3].path.replace(/[^/]+$/, "\u{1F980}\u{1F980}\u{1F980}.rs");
  plain[7].path = plain[7].path.replace(/[^/]+$/, "a\u0007b\u{1F980}.rs");
  plain[11].path = plain[11].path.replace(/[^/]+$/, "\u{1D523}\u{1D526}\u{1D529}\u{1D522}_\u{1D52B}\u{1D51E}\u{1D52A}\u{1D522}.rs");
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [1800, 1100] });
  const { layout } = w.mod.layout, D = w.mod.draw, pics = { big: B, f1000: A, long: picture("long-names"), fam: picture("families"), busiest: picture("scene-busiest") };
  const zooms = [0.1, 0.12, 0.16, 0.2, 0.25, 0.3, 0.37, 0.45, 0.52, 0.6, 0.66, 0.7, 0.75, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5, 3, 4];
  const placesOf = (L, z) => { const V = w.mod.canvas.detail(z), lab = D.labelsOf(L, V); return JSON.stringify({ small: V.small, names: V.names, pills: [...lab.pills], frame: lab.frame, band: lab.band, titles: [...lab.titles], files: [...lab.names] }); };
  const got = {}, file = join(REPO, "tests", "mod", "labels-r15c.json");
  let placed = 0;
  for (const [k, pic] of Object.entries(pics)) {
    const L = layout(pic, { width: 1400, now: pic.at, nest: 3, strip: true, stripW: 1400 });
    for (const z of zooms) { const t = placesOf(L, z), o = JSON.parse(t); placed += o.pills.length + o.titles.length + o.files.length; got[`${k}@${z}`] = createHash("sha256").update(t).digest("hex").slice(0, 16); }
  }
  // (Again in the other order, each picture laid out anew: the letters kept from the draws before give the same.)
  for (const [k, pic] of Object.entries(pics).reverse()) {
    const L = layout(pic, { width: 1400, now: pic.at, nest: 3, strip: true, stripW: 1400 });
    for (const z of [...zooms].reverse()) assert.equal(createHash("sha256").update(placesOf(L, z)).digest("hex").slice(0, 16), got[`${k}@${z}`], `${k} at ${z}: the same places drawn again`);
  }
  if (process.env.COMET_LABELS_WRITE) writeFileSync(file, JSON.stringify(got, null, 1) + "\n");
  const want = JSON.parse(readFileSync(file, "utf8")), off = Object.keys(want).filter(k => want[k] !== got[k]);
  assert(Object.keys(want).length === zooms.length * 5 && off.length === 0, `the names' places as 7a4d529 placed them (${off.length} of ${Object.keys(want).length} pictures and zooms differ: ${off.slice(0, 6).join(", ")})`);
  noErrors(w);
  pass(`the names' places as before R15c (each name's letters kept across pictures and zooms): ${placed} names, titles and pills on five pictures at 24 zooms each, in the same places as 7a4d529 put them, and the same again in the other order`);
}
{
  // Circles glide between pictures (springs keyed by their ids), not while the view zooms: a zoom draws them without
  // springs (and only what's in view); half a second after the view settles the springs come back, the half view
  // around is built, and the view is kept in shared comet.view.<space id>.layout (not on each step, and as the
  // copy ends). A move doesn't touch the circles' own places (their layer moves).
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor(), cv = m.canvas, key = `comet.view.${m.space.id}.layout`, P = { x: 400, y: 300 };
  const springs = () => m.L.circles.map(c => w.byId(c.id)).filter(Boolean).map(n => n.ops.filter(o => o[0] === "spring").map(o => o[1]).sort().join());
  const places = () => m.L.circles.map(c => w.byId(c.id)).map(n => [opv(n, "left"), opv(n, "top")]);
  assert(springs().length === m.L.circles.length && springs().every(s => s === "left,top"), "springs on left and top");
  const kept0 = JSON.stringify(w.h.shared.get(key));
  await wheelAt(w, P, { x: 0, y: 60 }, { platform: true });
  assert(springs().every(s => s === ""), "a zoom: the circles without springs (no glide after their boxes)");
  assert(nearP({ x: cv.region.x1 - cv.region.x0, y: cv.region.y1 - cv.region.y0 }, { x: cv.w / cv.v.z, y: cv.h / cv.v.z }), "while it zooms, only what's in view is built");
  for (let i = 0; i < 6; i++) { await S.advance(100); await wheelAt(w, P, { x: 0, y: 8 }, { platform: true }); }
  await w.frame(450);
  assert(springs().every(s => s === "") && JSON.stringify(w.h.shared.get(key)) === kept0, "still zooming (450 ms since the last step): no springs, nothing kept yet");
  await w.frame(100);
  assert(springs().every(s => s === "left,top"), "settled: the springs back");
  assert(near(cv.region.x1 - cv.region.x0, 2 * cv.w / cv.v.z, 1e-6), "and half a view around built");
  assert.deepEqual(w.h.shared.get(key), { x: Math.round(cv.v.x * 100) / 100, y: Math.round(cv.v.y * 100) / 100, z: Math.round(cv.v.z * 10000) / 10000 }, "the view kept");
  const before = places();
  await wheelAt(w, P, { x: 0, y: -30 });
  assert.deepEqual(places(), before, "a move: the circles' own places stay (their layer moves)");
  // A picture at this zoom: a process on another file glides there (springs on).
  const kiro = FAM.procs.find(p => p.name === "kiro"), P2 = JSON.parse(JSON.stringify(FAM)), oldTop = opv(w.byId(kiro.id), "top");
  P2.seq += 1;
  P2.procs.find(p => p.id === kiro.id).at = "src/d.rs";
  w.core.push(P2);
  // ((LAG) A wheel step just came: the picture waits until HOLD_MS after it, as the wheel may go on.)
  await w.frame(w.mod.canvas.HOLD_MS);
  const el = w.byId(kiro.id);
  assert(el.ops.filter(o => o[0] === "spring").length === 2 && !near(opv(el, "top"), oldTop), "a new picture: it glides to its new file");
  // Kept as the copy ends; a copy that starts for the space draws it as it was left.
  await wheelAt(w, P, { x: -17, y: -23 });
  const left = { ...cv.v };
  await S.closeCopy(w.root);
  assert.deepEqual(w.h.shared.get(key), { x: Math.round(left.x * 100) / 100, y: Math.round(left.y * 100) / 100, z: Math.round(left.z * 10000) / 10000 }, "kept as the copy ends");
  const w2 = await world({ pics: [FAM], shared: { [key]: w.h.shared.get(key) } });
  assert.deepEqual(w2.monitor().canvas.v, w.h.shared.get(key), "a new copy: the view as it was left");
  // A monitor in a pane keeps its own (props().space: contract.md).
  const pane = S.open(w2.mod.main.default, { space: RIFT });
  await w2.frame();
  assert.equal(pane.monitor.canvas.storeNow(), `comet.view.${RIFT}.pane`, "a pane's view under .pane");
  await S.closeCopy(pane);
  noErrors(w2);
  {
    // The copy's first map, its canvas sized first (as in Herdr): fitted, springs at once (nothing drawn to glide from).
    const w3 = await world({ pics: [], view: "fit", start: false });
    w3.open();
    await w3.frame();
    await w3.resize(1800, 1100);
    w3.core.push(FAM);
    await w3.frame();
    const m3 = w3.monitor();
    assert(m3.L && m3.canvas.v.z < 1 && m3.L.circles.every(c => w3.byId(c.id)?.ops.filter(o => o[0] === "spring").length === 2), "the first map: fitted, its circles with springs");
    // One timer for the view's settling, however many steps a gesture has.
    for (let i = 0; i < 5; i++) await wheelAt(w3, P, { x: 0, y: 10 }, { platform: true });
    assert.equal(w3.h.timers.filter(x => !x.cancelled && /settled/.test(String(x.fn))).length, 1, "one timer for the view's settling");
    // Another folder at the map's top (a folder entered: part M2's), or refit(): fitted, without a glide.
    await w3.frame(600);
    await setView(w3, { x: 100, y: 100, z: 2 });
    await w3.frame(600);
    S.call(w3.root, "event", cx => { m3.relayout(); m3.L.root = "src"; m3.refresh({ map: true }, cx); });
    await w3.frame();
    assert(m3.canvas.v.z < 1 && m3.L.circles.every(c => !w3.byId(c.id) || !w3.byId(c.id).ops.some(o => o[0] === "spring")), "another top folder: fitted, no glide");
    await w3.frame(600);
    S.call(w3.root, "event", cx => { m3.relayout(); m3.refresh({ map: true }, cx); m3.canvas.set({ x: 0, y: 0, z: 3 }, cx, true); });
    await w3.frame(600);
    S.call(w3.root, "event", cx => { m3.canvas.refit(); m3.relayout(); m3.refresh({ map: true }, cx); });
    await w3.frame();
    assert(m3.canvas.v.z < 1, `refit(): fitted at the next layout (${m3.canvas.v.z})`);
    // Closing the monitor (part M2's ✕ and q) forgets the view kept.
    S.call(w3.root, "event", () => m3.canvas.forget());
    assert.equal(w3.h.shared.get(`comet.view.${m3.space.id}.layout`), null, "forget(): the kept view gone");
    noErrors(w3);
  }
  {
    // A map drawn before the canvas had its size (the harness's order): fitted by the resize, without a glide.
    const w4 = await world({ pics: [FAM], view: "fit" });
    const m4 = w4.monitor();
    assert(m4.canvas.v.z < 1 && m4.L.circles.every(c => !w4.byId(c.id).ops.some(o => o[0] === "spring")), "fitted on its resize: no glide");
    await w4.frame(600);
    assert(m4.L.circles.every(c => w4.byId(c.id).ops.filter(o => o[0] === "spring").length === 2), "then the springs back");
    noErrors(w4);
  }
  pass("no glide while zooming: a zoom draws the circles without springs and only what's in view; half a second after the view settles the springs and the half view around come back and the view is kept in comet.view.<space id>.layout (never on each step), as the copy ends too, and a new copy starts from it (a pane's under .pane); a move leaves the circles' own places alone; a new picture glides them");
}
{
  // What's under the pointer: the canvas finds the part GPUI would (the topmost drawn: circles' tags and cores over
  // boxes, boxes over folders, folders over the band) at every spot, at 100% and fitted, moved and zoomed; the map's
  // parts carry no handlers or hover styles of their own; the canvas draws the hover light itself (a box's or
  // folder's outline, under the circles), and a part moved from under a still pointer stops speaking.
  for (const view of [undefined, "fit"]) {
    const w = await world({ pics: [FAM], claim: false, view });
    await w.frame(600);
    const m = w.monitor(), cv = m.canvas;
    const sweep = what => {
      const parts = w.parts(), seen = new Set();
      for (let y = 3; y < cv.h; y += 13) for (let x = 3; x < cv.w; x += 17) {
        if (x > cv.w - 260 && y > cv.h - 75) continue;
        // ((FP1) Under the floating Inspector the canvas finds nothing: Herdr hands the pointer to it.)
        if (cv.inInsp({ x, y })) { assert.equal(cv.hit({ x, y }), null, `${what}: under the Inspector at ${x},${y}`); continue; }
        const want = w.topAt({ x, y }, parts), got = cv.hit({ x, y })?.el ?? null;
        assert.equal(got, want, `${what}: at ${x},${y}`);
        seen.add(String(want).split(":")[0]);
      }
      return seen;
    };
    const kinds = sweep(`${view ?? "100%"}`);
    for (const k of ["file", "out", "dir", "core", "tag", "band", "null"]) assert(kinds.has(k), `(${k} met)`);
    await wheelAt(w, { x: 300, y: 300 }, { x: 0, y: 70 }, { platform: true });
    await wheelAt(w, { x: 300, y: 300 }, { x: -45, y: -110 });
    sweep("zoomed and moved");
    for (const id of ["map-content", "map-circles"]) for (const n of sub(w.byId(id)))
      assert(!Object.keys(n.handlers).length && !n.ops.some(o => o[0] === "hover"), `${S.idOf(n) ?? n.kind}: no handlers or hover style of its own`);
    noErrors(w);
  }
  {
    // Far out (cores overlapping) with a pick: the picked circle on top; a crowded box (a circle without a tag); and
    // with no pick far out, where heads overlap, the one drawn last found first (the muts-canvas survivor "circles found
    // in draw order").
    const P2 = JSON.parse(JSON.stringify(FAM));
    for (const pr of P2.procs) if (pr.name === "git" || pr.name === "nvim") pr.at = "src/b.rs";
    for (const [pic, z, pick] of [[FAM, 0.15, "kiro"], [FAM, 0.15, "nvim"], [P2, 1, null], [P2, 0.7, "git"], [P2, 0.12, null], [FAM, 0.1, null]]) {
      const w = await world({ pics: [pic], claim: false });
      const m = w.monitor(), cv = m.canvas;
      if (pick) S.call(w.root, "event", cx => m.select(`circle:${pic.procs.find(p => p.name === pick).id}`, cx));
      await setView(w, { x: 0, y: 0, z });
      const parts = w.parts();
      for (let y = 3; y < cv.h; y += 7) for (let x = 3; x < cv.w; x += 7) {
        if (x > cv.w - 260 && y > cv.h - 75) continue;
        assert.equal(cv.hit({ x, y })?.el ?? null, w.topAt({ x, y }, parts), `${z}${pick ? ` ${pick} picked` : ""}: at ${x},${y}`);
      }
      if (pic === P2 && !pick && z === 1) assert(!w.byId(`tag:${pic.procs.find(p => p.name === "git").id}`), "(git on a crowded box: no tag)");
      // (Heads overlapping with no pick: the sweep met a spot where two cores cover each other.)
      if (!pick && z < 0.2) { const cs = m.L.circles.filter(c => w.byId(`core:${c.id}`)), q = c => c.r * w.mod.draw.headQ(c.r, cv.view().k);
        assert(cs.some((a, i) => cs.some((b, j) => j > i && Math.abs(a.x - b.x) * z < q(a) + q(b) && Math.abs(a.y - b.y) * z < q(a) + q(b))), `${z}: (two heads overlap)`); }
      noErrors(w);
    }
  }
  const w = await world({ pics: [FAM], claim: false });
  const m = w.monitor(), cv = m.canvas, layer = () => w.byId("map-world").kidsResolved.map(k => S.idOf(k));
  // ((N1) The boxes' meters over the parts, under the tails.)
  assert.deepEqual(layer(), ["map-content", "map-meters", "map-tails", null, "map-circles"], "the layer: the parts, their meters, the tails, the light, the circles on top");
  const a = m.L.boxes.find(b => b.path === "src/a.rs");
  await w.hover(a.id);
  const light = w.byId("map-light");
  assert(light && [opv(light, "left"), opv(light, "top"), opv(light, "w"), opv(light, "h")].every((v, i) => near(v, [a.x, a.y, a.w, a.h][i] * cv.v.z, 1e-9))
    && opv(light, "border_color") === "#9fc7aa", "the box under the pointer outlined (as its own hover was)");
  assert.deepEqual(layer(), ["map-content", "map-meters", "map-tails", "map-lit", "map-circles"], "the light (the outline and the name's pill) between the parts and the circles");
  await w.hover("out:~/.ssh/id_ed25519");
  assert.equal(opv(w.byId("map-light"), "border_color"), "#ffd6d6", "a sensitive one in its light red");
  await setView(w, { x: 0, y: 0, z: 0.7 });
  await w.hover(a.id);
  assert([opv(w.byId("map-light"), "left"), opv(w.byId("map-light"), "top"), opv(w.byId("map-light"), "w")].every((v, i) => near(v, [a.x, a.y, a.w][i] * 0.7, 1e-9)), "at 70%: on the box where it's drawn");
  await setView(w, { x: 0, y: 0, z: 1 });
  await w.hover("dir:src");
  assert(w.byId("map-light") && near(opv(w.byId("map-light"), "w"), m.L.cards[0].w * cv.v.z, 1e-9), "a folder outlined");
  await w.hover("dir:target");
  assert(w.byId("map-light") && near(opv(w.byId("map-light"), "left"), m.L.cards[1].x * cv.v.z, 1e-9), "a folded one too");
  // A click on the band (or a "+N more" box) clears the pick, as the empty canvas does: they're not picked.
  await w.click("file:src/a.rs");
  await w.click("band");
  assert.equal(m.sel, null, "a click on the outside band clears the pick");
  const kiro = m.L.circles.find(c => c.pr.name === "kiro");
  await w.hover(`core:${kiro.id}`);
  assert(!w.byId("map-light") && text(w.byId("hint-text")).startsWith("kiro (pid"), "a circle: no outline, its words");
  await w.hover("band");
  assert(!w.byId("map-light") && text(w.byId("hint-text")).startsWith("Outside rift"), "the band: no outline, its words");
  await w.hover("band", false);
  assert(!w.byId("map-light") && text(w.byId("comet-hint")).includes("j k"), "off the canvas: no light, the keys");
  // A part moved from under a still pointer (the wheel moved the view): what's under the pointer now speaks.
  await w.hover("file:src/a.rs");
  const p = { ...cv.ptr };
  await wheelAt(w, p, { x: 0, y: -400 });
  assert(cv.hot?.el !== "file:src/a.rs" && (cv.hot?.el ?? null) === w.topAt(p) && !text(w.byId("comet-hint")).startsWith("src/a.rs"), `moved away under the pointer: ${cv.hot?.el}`);
  noErrors(w);
  pass("what's under the pointer: the canvas finds the part GPUI would (the topmost drawn) at every spot, at 100% and fitted, zoomed and moved; the map's parts have no handlers or hover styles; the canvas outlines the box or folder under the pointer (under the circles; sensitive ones in their light red; none for circles or the band); a part moved from under a still pointer stops speaking");
}
{
  // Every key in one table (keys.js, KEYS and ALSO: part M2's, with part M1's zoom and fit): each action the
  // monitor's, each with its mouse way, no key with two meanings in one form; the hint line lists them; the typed
  // + = - 0, never their shifted neighbours or chords.
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor(), { KEYS, ALSO, actionOf, barKeys } = w.mod.keys;
  for (const x of KEYS) assert.equal(typeof m.does[x.does], "function", `${x.does}: the monitor does it`);
  for (const x of [...KEYS, ...ALSO]) assert(typeof x.mouse === "string" && x.mouse.length > 3, `${x.does} (${x.keys}): a mouse way`);
  for (const form of ["layout", "pane"]) {
    const seen = new Map();
    for (const x of [...KEYS, ...ALSO].filter(e => e.form === "both" || e.form === form)) for (const k of x.keys) {
      assert(!seen.has(k) || seen.get(k) === x.does, `${form}: ${k} means ${seen.get(k)} and ${x.does}`);
      seen.set(k, x.does);
    }
  }
  for (const k of ["j k", "[ ]", "l h", "\u23ce", "+ -", "0", "esc"]) assert(barKeys("layout").some(x => x[0] === k) && text(w.byId("comet-hint")).includes(k), `the hint line lists ${k}`);
  const ev = (keystroke, o = {}) => ({ keystroke, key: o.key ?? keystroke, key_char: o.key_char, modifiers: { shift: false, control: false, alt: false, platform: false, function: false, ...(o.modifiers ?? {}) } });
  for (const [e, want] of [[ev("j", { key_char: "j" }), "next"], [ev("down"), "next"], [ev("escape"), "escape"], [ev("enter", { key_char: "\n" }), "open"],
    [ev("=", { key_char: "=" }), "zoomIn"], [ev("shift-=", { key: "=", key_char: "+", modifiers: { shift: true } }), "zoomIn"], [ev("+", { key_char: "+" }), "zoomIn"],
    [ev("=", {}), "zoomIn"], [ev("-", { key_char: "-" }), "zoomOut"], [ev("0", { key_char: "0" }), "fit"],
    [ev("shift--", { key: "-", key_char: "_", modifiers: { shift: true } }), null], [ev("shift-0", { key: "0", key_char: ")", modifiers: { shift: true } }), "faster"],
    [ev("shift-9", { key: "9", key_char: "(", modifiers: { shift: true } }), "slower"], [ev("shift-=", { key: "=", modifiers: { shift: true } }), null], [ev("shift-j", { key: "j", key_char: "J", modifiers: { shift: true } }), null],
    [ev("cmd-=", { key: "=", modifiers: { platform: true } }), null], [ev("alt-0", { key: "0", modifiers: { alt: true } }), null], [ev("ctrl-b", { key: "b", modifiers: { control: true } }), null],
    [ev("cmd-j", { key: "j", key_char: "j", modifiers: { platform: true } }), null], [ev("alt-o", { key: "o", key_char: "o", modifiers: { alt: true } }), null]])
    assert.equal(actionOf(e, "layout"), want, `${e.keystroke} (${e.key_char ?? "no character"})`);
  // The keys do it: + and - a quarter in and out, 0 fits.
  const z0 = m.canvas.v.z;
  await w.key("=", { key_char: "=" });
  assert(near(m.canvas.v.z, Math.min(4, z0 * 1.25), 1e-9), `= zooms in a quarter (${z0} to ${m.canvas.v.z})`);
  await w.key("-", { key_char: "-" });
  assert(near(m.canvas.v.z, z0, 1e-9), "- zooms out a quarter");
  await w.key("0", { key_char: "0" });
  assert(m.canvas.v.z <= 1 && m.L.w * m.canvas.v.z <= m.canvas.w + 0.5, "0 fits");
  noErrors(w);
  pass("every key in one table (keys.js): each action the monitor's, each with a mouse way, no key with two meanings in one form, the hint line's list from it; + = - 0 by the character typed (⇧= is +), never _ ) or chords, and they zoom and fit");
}

// ---- comet's settings window -----------------------------------------------------
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  await w.key(",", { key_char: "," });
  const spec = w.h.overlays.at(-1);
  // The window is another copy of the mod, with the props openOverlay gave it.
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
  // Map: the trail's length.
  await click("settings-section-map");
  assert.equal(text(sid("settings-trail-value")), "8");
  await click("settings-trail-more");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "trail", "9"]);
  assert.equal(text(sid("settings-trail-value")), "9");
  await click("settings-trail-less");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "trail", "8"]);
  // Keys: - and + change it, h l the section, j k and Enter a kind.
  const key = async (k, key_char) => { const r = t.root; w.fire(r, "on_key_down", { key: k, keystroke: k, key_char, modifiers: {} }); t = await sdraw(); };
  await key("=", "+");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "trail", "9"], "+ (or =) one more");
  await key("-", "-");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "trail", "8"], "- one less");
  // At its ends (a window opened while comet-core says 2, then 50): never under 2 or over 50.
  for (const [end, id, k, ch] of [[2, "settings-trail-less", "-", "-"], [50, "settings-trail-more", "=", "+"]]) {
    w.core.settings.trail = end;
    const other = S.open(w.mod.main.default, { role: "settings", at: 1 });
    w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { role: "settings", at: 1, overlay: "ov9" };
    await S.settle(); S.draw(other);
    let ot = S.tree(other);
    const oid = x => ot.all.find(n => S.idOf(n) === x);
    w.bubble(oid("settings-section-map"), "on_click", { click_count: 1, modifiers: {} }, ot);
    await S.settle(); S.draw(other); ot = S.tree(other);
    assert.equal(text(oid("settings-trail-value")), String(end));
    const n2 = w.core.calls.length;
    w.bubble(oid(id), "on_click", { click_count: 1, modifiers: {} }, ot);
    w.fire(ot.root, "on_key_down", { key: k, keystroke: k, key_char: ch, modifiers: {} });
    await S.settle();
    assert.equal(w.core.calls.length, n2, end === 2 ? "never under 2" : "never over 50");
    await S.closeCopy(other);
  }
  S.setShared("comet.settings.top", spec.props.at);
  t = await sdraw();
  await key("h");
  await key("j");
  await key("enter");
  assert(!w.core.calls.some(c => c[0] === "settings" && c[1] === "kind" && c[2] === "write"), "Enter on a kind that isn't installed does nothing");
  await key("k");
  await key("enter");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "kind", "close", "off"], "Enter switches the row the keys are on");
  // A newer settings window closes this one.
  S.setShared("comet.settings.top", Date.now() + 5);
  t = await sdraw();
  assert(w.h.closedOverlays.includes("ov1"), "an older window closes itself");
  // Closed, Herdr gives the keyboard to the window: the monitor takes it back (shared comet.kb).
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
  // The prefix mod sets it too, when its ^b bar closes over the monitor: a newer `at` takes the keyboard back,
  // one not newer than the last seen doesn't.
  w.h.keyboard = null;
  await S.advance(5);
  S.setShared("comet.kb", { at: Date.now() });
  await w.frame(); await S.advance(1);
  assert(m.kb.is_focused(), "the ^b bar closed over the monitor: the keyboard back");
  w.h.keyboard = null;
  S.setShared("comet.kb", { at: Date.now() - 60000 });
  await w.frame(); await S.advance(1);
  assert(!m.kb.is_focused(), "an older at: left as it is");
  // A kind that's on: its rate, digits in threes (Herdr's QuickJS has no Intl).
  Object.assign(w.core.settings.kinds[0], { on: true, rate: 12345.6 });
  const third = S.open(w.mod.main.default, { role: "settings", at: 3 });
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { role: "settings", at: 3, overlay: "ov12" };
  S.setShared("comet.settings.top", 3);
  await S.settle(); S.draw(third);
  let tt = S.tree(third);
  const tid = x => tt.all.find(n => S.idOf(n) === x);
  assert(text(tid("settings-row-kind-close")).includes("about 14% of one core · 12,346 events a second"), text(tid("settings-row-kind-close")));
  // A change that fails: what went wrong, above the settings as comet-core last gave them.
  w.core.mode = "missing";
  w.bubble(tid("settings-row-kind-close"), "on_click", { click_count: 1, modifiers: {} }, tt);
  await S.settle(); S.draw(third); tt = S.tree(third);
  assert(text(tid("settings-problem")).startsWith("comet-core isn't installed"), "the problem");
  assert(text(tid("settings-row-kind-close")).includes("12,346 events a second"), "and under it the rows, as they were");
  // A slow comet-core (31 s, past Herdr's 30 s): slow, not missing; nothing asked again.
  w.core.mode = "ok";
  w.core.sleep.settings = 31000;
  w.bubble(tid("settings-row-kind-close"), "on_click", { click_count: 1, modifiers: {} }, tt);
  await S.settle(); await S.advance(30100); await S.settle(); S.draw(third); tt = S.tree(third);
  assert.equal(text(tid("settings-problem")), "comet-core is slow to answerIt took longer than 30 s and was stopped: the settings below are as it last gave them");
  assert(text(tid("settings-row-kind-close")).includes("12,346 events a second"), "the rows as they were");
  w.core.sleep.settings = 0;
  w.bubble(tid("settings-row-kind-close"), "on_click", { click_count: 1, modifiers: {} }, tt);
  await S.settle(); S.draw(third); tt = S.tree(third);
  assert(!tid("settings-problem") && tid("settings-kind-close").kidsResolved.length === 0, "the next change that works clears it");
  await S.closeCopy(third);
  noErrors(w);
  pass("comet's settings window: opened from the gear or o, laid out like RAM's (sections Watch and Map); each kind with its name and cost, on or off by a click or Enter (settings kind KIND on|off), one whose watcher isn't installed says so and can't be switched on; the trail's length by - and + (settings trail N, 2 to 50); a kind's rate; a change that fails says why above the rows; closed, it sets shared comet.kb {at} and the monitor takes the keyboard back (as when the prefix mod's bar closes over it with a newer at)");
}

// ---- edges: an empty project, a big one, deep folders, long names, small windows ------
{
  const w = await world({ pics: [picture("empty")] });
  await w.frame();
  assert.equal(w.monitor().L.boxes.length, 0);
  assert(w.byId("frame") && w.byId("band"), "an empty project: its frame and the outside band");
  noErrors(w);
}
{
  const B = big();
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [2200, 1300] });
  const t = await w.frame();
  const L = w.monitor().L;
  assert.equal(L.boxes.length, 300, "300 file boxes");
  assert(L.boxes.every(b => b.w === 138 * U && b.h === 76 * U));
  assert.equal(L.circles.length, 15, "15 circles");
  for (const c of L.circles) {
    const box = L.where(c.pr.at);
    assert(c.x <= box.x + box.w && c.x >= box.x && c.y <= box.y + box.h && c.y >= box.y, `${c.pr.name}: on its last file`);
  }
  assert(L.trails.reduce((a, x) => a + x.steps.length, 0) >= 15 * 5, "their trails");
  noErrors(w);
}
{
  const D = deep();
  const w = await world({ spaces: [riftSpace({ id: D.space.id })], pics: [D] });
  await w.frame();
  const L = w.monitor().L, card = p => L.cards.find(c => c.path === p);
  assert.deepEqual(["app", "app/ui", "app/ui/forms"].map(p => card(p).kind), ["card", "card", "card"], "three levels of boxes");
  assert.equal(card("app/ui/forms/deeper").kind, "folded", "deeper: folded");
  const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  assert(inside(card("app/ui"), card("app")) && inside(card("app/ui/forms"), card("app/ui")) && inside(card("app/ui/forms/deeper"), card("app/ui/forms")), "boxes inside boxes");
  assert.equal(card("assets").kind, "folded", "a folder of 412 files: folded");
  assert(w.tree().all.some(n => text(n) === "412"), "its count on a badge");
  assert.deepEqual(["app", "app/ui", "app/ui/forms"].map(p => card(p).count), [10, 9, 8], "a folder counts every file under it, those in its folded folders too");
  await w.hover("dir:app");
  assert(text(w.byId("hint-text")).startsWith("app/ · 10 files"), text(w.byId("hint-text")));
  noErrors(w);
}
{
  // The box budget: past 2,000 file boxes the biggest folders fold, saying why; a click or l goes into one (its
  // files are in the picture: drawn at once, the folder alone).
  const B = big({ folders: 90, per: 24 });
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [2200, 1300] });
  const m = w.monitor(), card = p => m.L.cards.find(c => c.path === p);
  assert.equal(B.files.filter(f => !f.folder).length, 2172);
  assert(m.L.boxes.length <= 2000 && m.L.boxes.length > 1970, `${m.L.boxes.length} file boxes`);
  assert.equal(m.L.auto.size, 8, "8 folders folded");
  assert(card("dir00").kind === "folded" && card("dir00").count === 24 && card("dir89").kind === "card", "the first in name order of the biggest");
  // (The view brought to it: folded, it's in the column at the frame's right.)
  S.call(w.root, "event", cx => m.canvas.follow(card("dir00"), cx));
  await w.frame();
  await w.hover("dir:dir00");
  assert(text(w.byId("hint-text")).startsWith("dir00/ · 24 files, folded to keep the map quick"), text(w.byId("hint-text")));
  assert(text(w.byId("comet-hint")).includes("go into it"), "a click goes into it");
  await w.hover("dir:dir00", false);
  await w.click("dir:dir00");
  assert(m.L.root === "dir00" && m.L.boxes.length === 24 && m.L.boxes.every(b => b.path.startsWith("dir00/")), "a click: its 24 files, the folder alone");
  await w.key("h");
  m.sel = "dir:dir05";
  await w.key("l");
  assert.equal(m.L.root, "dir05", "l goes into one too");
  await S.advance(2500);
  assert(m.L.boxes.length === 24 && w.core.unfolds.at(-1).join() === "dir05", "(asked with --unfold dir05, which comet-core ignores: it lists dir05)");
  noErrors(w);
}
{
  // Past 60 places outside, and past 2,000 files in the project's own folder: a box saying how many more.
  // (The view brought to each "+N more" box: the canvas builds what's in view.)
  const B = big({ folders: 0, top: 2150 });
  B.outside = Array.from({ length: 100 }, (_, i) => ({ path: `~/.out/place_${String(i).padStart(3, "0")}`, did: "read", last: B.at - i * 100, score: 1 }));
  B.alerts = [];
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [2200, 1300] });
  const m = w.monitor(), L = m.L, show = async id => { S.call(w.root, "event", cx => m.canvas.follow(L.more.find(x => x.id === id), cx)); await w.frame(); };
  assert.equal(L.oboxes.length, 59);
  await show("more:outside");
  assert.equal(text(w.byId("more:outside")), "+41 more");
  assert.equal(L.boxes.length, 1999);
  await show("more:files");
  assert.equal(text(w.byId("more:files")), "+151 more");
  await show("more:outside");
  await w.hover("more:outside");
  assert.equal(text(w.byId("hint-text")), "41 more places outside aren't drawn, to keep the map quick");
  await w.hover("more:outside", false);
  await show("more:files");
  S.call(w.root, "event", cx => m.select(L.boxes[0].id, cx));
  await w.click("more:files");
  assert.equal(m.sel, null, "a click on a \"+N more\" box clears the pick");
  await w.hover("more:files");
  assert.equal(text(w.byId("hint-text")), "151 more files in the project's own folder aren't drawn, to keep the map quick");
  noErrors(w);
}
{
  // Trails of 50 (the comets' look): each comet's tail a few filled bands, smoothed only near its head (its oldest
  // files joined by straight lines, thin and faint there). (The whole map in view.)
  const B = big({ trail: 50 });
  // ((T1) The bands: Thin trails off.)
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [2200, 1300], view: "fit", shared: { "comet.try": { thin: false } } });
  const t = await w.frame(), L = w.monitor().L, CM = w.mod.comets;
  const long = L.circles.filter(c => c.tail && c.pts.length >= 30);
  assert(long.length >= 10, `${long.length} long tails`);
  const tailsEl = w.byId("map-tails", t), bands = t.all.filter(n => n.kind === "path" && opv(n, "path").kind === "fill" && w.ancestors(n, t).includes(tailsEl));
  assert.equal(bands.length, L.circles.filter(c => c.tail).reduce((a, c) => a + c.tail.bands.length, 0), "a filled polygon a band");
  assert(bands.every(n => opv(n, "path").calls.length === 1 && opv(n, "path").calls[0][0] === "add_polygon"), "each band one native call");
  for (const c of long) {
    assert(c.tail.bands.length <= CM.BANDS.length, `${c.pr.name}: ${c.tail.bands.length} bands`);
    if (c.tail.len > 2 * CM.SMOOTH) for (const k of [0, 1, 2]) assert(near(c.tail.dense[k].x, c.pts[k].x, 1e-9) && near(c.tail.dense[k].y, c.pts[k].y, 1e-9), `${c.pr.name}: far from its head, straight from file to file`);
  }
  noErrors(w);
}
{
  const LN = picture("long-names");
  const w = await world({ pics: [LN] });
  await w.frame();
  const L = w.monitor().L, f = L.boxes.find(b => b.path.startsWith("src/xxx"));
  const name = nameNodes(sub(w.byId("map-content")), L, w.monitor().canvas.v.z).find(n => text(n).startsWith("xxxx"));
  assert(text(name).endsWith("…") && text(name).length * 13 * U * 0.6 <= f.w - 28 * U + 0.01, "a long name is cut to fit its box, with …");
  await w.hover(f.id);
  assert(text(w.byId("hint-text")).startsWith(f.path) || text(w.byId("hint-text")).includes("…"), "the hint line has it");
  const tag = w.byId(`tag:${LN.procs[1].id}`);
  assert(text(tag).endsWith("…") && opv(tag, "w") <= 160 * U, "a long process name is cut on its tag");
  noErrors(w);
}
{
  // Lines on top (the owner, Dec 10 2026: "The lines are being cut off when the line comes in contact with the text in
  // the file and directory names. I think lines should be on top. may be on hover I can see the folder name"): the
  // trails come after every name, meter, count and icon of the map's parts, and before the circles; no name has a text
  // background, anywhere.
  const BUSY = picture("scene-busiest"), LN = picture("long-names");
  const isLine = n => n.kind === "path" && opv(n, "path").calls.some(c => c[0] === "curve_to");
  for (const [pic, z, label] of [[BUSY, 1, "busiest"], [BUSY, 0.7, "busiest"], [FAM, 1, "families"], [FAM, 2.5, "families"], [LN, 1, "long names"]]) {
    const w = await world({ pics: [pic], claim: true });
    await setView(w, { x: 0, y: 0, z });
    const t = w.tree(), L = w.monitor().L, kids = w.byId("map-content", t).kidsResolved, at = `${label} at ${z}`;
    // (The comets' look: the tails a layer of their own, over all of the map's parts and under the heads.)
    const layer = w.byId("map-world", t).kidsResolved.map(k => S.idOf(k)), tl = sub(w.byId("map-tails", t));
    // ((N1) The meters a layer of their own between: over the map's parts, under the tails.)
    assert(!kids.some(isLine) && layer.indexOf("map-meters") === layer.indexOf("map-content") + 1 && layer.indexOf("map-tails") === layer.indexOf("map-meters") + 1, `${at}: the tails over the map's parts and their meters, nothing of them over the tails (${layer})`);
    if (label !== "long names") assert(tl.some(tailPath), `${at}: (tails drawn)`);
    const before = kids, all = n => sub(n);
    const names = nameNodes(before, L, z), folders = before.filter(n => has(n, "font_weight") && opv(n, "font_weight") === 700 && L.cards.some(c => text(n) && near(opv(n, "left"), (c.x + 16 * U + (c.kind === "folded" ? 16 * U : 0)) * z, 1e-6)));
    const icons = before.filter(n => n.kind === "svg"), meters = sub(w.byId("map-meters", t)).filter(n => opv(n, "opacity") === 0.85), counts = before.flatMap(all).filter(n => near(opv(n, "text_size") ?? 0, 11 * U * z, 1e-9));
    if (label !== "long names" && z <= 1) assert(names.length && folders.length && icons.length && meters.length && counts.length,
      `${at}: names (${names.length}), folders' names (${folders.length}), icons (${icons.length}), meters (${meters.length}) and counts (${counts.length}) all under the tails`);
    assert(!t.all.some(n => has(n, "text_bg")), `${at}: no name with a text background`);
    assert.equal(layer.at(-1), "map-circles", `${at}: the heads over the tails`);
    // Drawn at its own size (no view): the tails, then the heads last.
    const own = w.mod.draw.mapContent(L, { act: null, sel: null, home: x => x }).node.kids;
    assert(S.idOf(own.at(-2)) === "map-tails" && S.idOf(own.at(-1)) === "map-circles" && !own.slice(0, -2).some(isLine), `${at}: at its own size too, the tails over the names and under the heads`);
    noErrors(w);
  }
  // The name under the pointer: the hovered box's or folder's full name above the lines, in a pill in its box's own
  // background, its text where the name is, not cut to the box; gone when the pointer leaves.
  const w = await world({ pics: [LN], claim: true, size: [1800, 1000] });
  await setView(w, { x: 0, y: 0, z: 1 });
  const m = w.monitor(), cv = m.canvas, L = m.L, f = L.boxes.find(b => b.path.startsWith("src/xxx")), g = L.boxes.find(b => b.path === "src/b.rs");
  const pill = () => w.byId("map-name"), layer = () => w.byId("map-world").kidsResolved.map(k => S.idOf(k));
  assert(!pill(), "no name's pill before the pointer comes");
  await w.hover(f.id);
  let p = pill(), z = cv.v.z;
  assert(p && text(p) === f.name && !text(p).includes("\u2026"), `the hovered box's full name (${text(p)})`);
  assert(opv(p, "w") > (f.w - 28 * U) * z && near(opv(p, "w"), [...f.name].length * 13 * U * z * 0.6 + 2 * 6 * U, 1e-6), "wider than its box: not cut to the box's width");
  assert(opv(p, "bg") === f.fill && opv(p, "border_color") === "#9fc7aa" && near(opv(p, "rounded"), opv(p, "h") / 2, 1e-9), "a pill in the box's own background, ringed as its light");
  const nameKid = p.kidsResolved[0];
  assert(near(opv(p, "left") + 6 * U, (f.x + 14 * U) * z, 1e-6) && near(opv(nameKid, "text_size"), 13 * U * z, 1e-9) && near(opv(p, "top") + opv(p, "h") / 2, (f.y + 14 * U) * z + 13 * U * z * 1.25 / 2, 1e-6),
    "its text where the box's name is, at its size");
  assert(layer().indexOf("map-lit") > layer().indexOf("map-content") && layer().indexOf("map-lit") < layer().indexOf("map-circles"), `above the lines, under the circles: ${layer()}`);
  assert(opv(p, "left") >= cv.v.x * z && opv(p, "left") + opv(p, "w") <= cv.v.x * z + cv.w + 1e-6, "inside the canvas");
  await w.leaveCanvas();
  assert(!pill() && !w.byId("map-light"), "gone when the pointer leaves");
  // A folder's too (its name's place in its title strip, the folder's own background).
  await w.hover("dir:a-folder-whose-name-is-much-longer-than-any-box-could-ever-show");
  p = pill();
  assert(p && text(p) === "a-folder-whose-name-is-much-longer-than-any-box-could-ever-show" && opv(p, "bg") === "#111c16", `a folder's full name in its own background (${text(p)})`);
  // At the least zoom with names the pill's text is still readable (12 px at the least); far out too (the map zooms like
  // a map: the mockup's far pane names the hovered box in its pill), and the hint line names the part.
  const zNames = 9 / (13 * U) + 0.001;
  await setView(w, { x: 0, y: 0, z: zNames });
  await w.hover(g.id);
  assert(pill() && opv(pill().kidsResolved[0], "text_size") >= 12 - 1e-9 && opv(pill(), "w") >= textOf12("b.rs"), "at the least zoom with names: a pill readable (12 px)");
  await setView(w, { x: 0, y: 0, z: 0.3 });
  await w.hover(g.id);
  assert(pill() && opv(pill().kidsResolved[0], "text_size") >= 12 - 1e-9 && text(pill()) === "b.rs" && w.byId("map-light") && text(w.byId("hint-text")).startsWith("src/b.rs"),
    "far out: the pill names the part at 12 px, and so does the hint line");
  await w.leaveCanvas();
  noErrors(w);
  // A canvas narrower than the name: the pill kept inside it (moved in, cut only there); a move of the view draws it
  // again (the pick's, with the pointer away).
  {
    const wn = await world({ pics: [LN], claim: true, size: [900, 900] });
    await setView(wn, { x: 0, y: 0, z: 1 });
    const mn = wn.monitor(), cn = mn.canvas, fn = mn.L.boxes.find(b => b.path.startsWith("src/xxx"));
    const inside = () => { const q = wn.byId("map-name"), zz = cn.v.z; return !q || (opv(q, "left") >= cn.v.x * zz - 1e-6 && opv(q, "left") + opv(q, "w") <= cn.v.x * zz + cn.w + 1e-6); };
    await wn.hover(fn.id);
    const q = wn.byId("map-name");
    assert(q && inside() && text(q).endsWith("\u2026") && [...fn.name].length * 13 * U * 0.6 > cn.w, `narrower than the name: the pill inside the canvas, cut there (${opv(q, "left")}+${opv(q, "w")} in ${cn.w})`);
    await wn.click(fn.id);
    await wn.leaveCanvas();
    assert(wn.byId("map-name") && inside(), "the pick's, inside too");
    const x0 = cn.v.x;
    await setView(wn, { x: cn.v.x + 60, y: cn.v.y, z: 1 });
    assert(cn.v.x > x0 && inside(), `a move of the view: drawn again inside the canvas (${x0} -> ${cn.v.x})`);
    noErrors(wn);
  }
  pass("lines on top: the trails after every name, meter, count and icon of the map's parts (folders, file boxes, outside boxes) and before the circles; no name with a text background; the hovered box's or folder's full name above the lines in a pill in its box's own background (not cut to the box, kept inside the canvas, readable at the least zoom with names), gone when the pointer leaves; far out no pill, the hint line names the part");
}
{
  // The picked part's name, the same way: its full name in a pill (ringed white, as the pick) until the pick moves;
  // the hovered part's wins while the pointer is on another box or folder; none for a picked circle, or once cleared.
  const LN = picture("long-names");
  const w = await world({ pics: [LN], claim: true, size: [1800, 1000] });
  await setView(w, { x: 0, y: 0, z: 1 });
  const m = w.monitor(), L = m.L, f = L.boxes.find(b => b.path.startsWith("src/xxx")), g = L.boxes.find(b => b.path === "src/b.rs");
  const pill = () => w.byId("map-name");
  await w.click(f.id);
  await w.leaveCanvas();
  assert(m.sel === f.id && pill() && text(pill()) === f.name && opv(pill(), "border_color") === "#e8efe9", "the picked box's full name, ringed as the pick, with the pointer away");
  await w.hover(g.id);
  assert(text(pill()) === "b.rs" && w.ids(x => x === "map-name").length === 1, "the pointer on another box: its name wins (one pill)");
  await w.hover(`core:${L.circles[0].id}`);
  assert(text(pill()) === f.name, "on a circle (no name's pill): the pick's again");
  await w.leaveCanvas();
  const at = m.L.order.findIndex(x => x.id === f.id), next = m.L.order[at + 1];
  await w.key("j");
  assert(m.sel === next.id && pill() && text(pill()) === next.name, `j: the pill moves with the pick (${m.sel}: ${text(pill())})`);
  // (Only while some of it is in view: never drawn at the canvas's edge for a box out of sight.)
  const cv = m.canvas, nb = m.L.order.find(x => x.id === m.sel), v0 = { ...cv.v };
  await setView(w, { x: nb.x + nb.w + 40, y: nb.y + nb.h + 40, z: 1 });
  assert((cv.v.x > nb.x + nb.w || cv.v.y > nb.y + nb.h) ? !pill() : true, `the pick out of view: no pill (${JSON.stringify(cv.v)})`);
  assert(cv.v.x > nb.x + nb.w || cv.v.y > nb.y + nb.h, "(the view moved past the pick)");
  await setView(w, v0);
  await w.key("escape");
  assert(!m.sel && !pill(), "Esc clears the pick and its pill");
  S.call(w.root, "event", cx => m.select(`circle:${L.circles[0].id}`, cx));
  await w.frame();
  assert(!pill(), "a picked circle: no pill (its tag is its name)");
  noErrors(w);
  pass("the picked part's name the same way: its full name in a pill ringed as the pick until the pick moves (a click, j k), the hovered box's or folder's winning while the pointer is on it; none once cleared or for a circle");
}
{
  // Nothing past an edge: at every size and view (100% at the map's top left, and fitted), the canvas clips the
  // map (it zooms and moves instead of scrolling), every part drawn sits inside the map at its zoom (a circle's
  // glow and dots may spill a little past a box; its name tag stays inside), every name drawn fits its box at that
  // zoom, the zoom control stays inside the canvas, and the Inspector and the map share the window.
  for (const pic of [CAT, picture("scene-busiest"), FAM, picture("long-names"), big()]) for (const [W, z] of [[700, 0.7], [900, 1], [1300, 1], [1800, 0.7], [2600, 1]])
    for (const view of [undefined, "fit"]) {
      const w = await world({ spaces: [riftSpace({ id: pic.space.id })], pics: [pic], zoom: z, size: [W, 900], ...(view ? { view } : {}) });
      const t = await w.frame(), m = w.monitor(), L = m.L, cv = m.canvas, Z = cv.v.z, content = w.byId("map-content", t), at = `${W}px at zoom ${z}, the map at ${Z}`;
      assert(near(opv(content, "w"), L.w * Z) && near(opv(content, "h"), L.h * Z), at);
      assert(has(w.byId("map-scroll", t), "overflow_hidden"), "the canvas clips the map (it moves and zooms instead of scrolling)");
      const walk = (n, ox, oy) => {
        if (!n || typeof n === "string") return;
        const abs = has(n, "absolute"), x = ox + (abs ? opv(n, "left") ?? 0 : 0), y = oy + (abs ? opv(n, "top") ?? 0 : 0);
        const wd = opv(n, "w") ?? opv(n, "size"), ht = opv(n, "h") ?? opv(n, "size") ?? (opv(n, "text_size") ?? 0) * 1.3;
        if (abs && typeof wd === "number" && n.kind !== "path") {
          const id = S.idOf(n) ?? "", m12 = 12 * U * Z;
          if (!(id.startsWith("core:") || n.ops.some(o => o[0] === "rounded_full"))) assert(x >= -m12 && y >= -m12 && x + wd <= L.w * Z + m12 && y + ht <= L.h * Z + m12,
            `${at}: ${id || n.kind} at ${x},${y} ${wd}x${ht} is past the map's ${L.w * Z}x${L.h * Z}`);
        }
        for (const k of n.kidsResolved ?? n.kids) walk(k, abs ? x : ox, abs ? y : oy);
      };
      walk(content, 0, 0);
      walk(w.byId("map-circles", t), 0, 0);
      for (const c of L.circles) assert(c.x >= 0 && c.y >= 0 && c.x <= L.w && c.y <= L.h, `${c.pr.name} inside`);
      // (Merge 2) A comet's name pill is placed inside the map (comets.js placeName's bounds), so it isn't pushed back
      // over its own head when drawn (draw.js pillAt keeps a pill inside the map whatever side it was given).
      for (const c of L.circles) if (c.name) assert(c.name.x >= -1e-6 && c.name.y >= -1e-6 && c.name.x + c.name.w <= L.w + 1e-6 && c.name.y + c.name.h <= L.h + 1e-6,
        `${at}: ${c.pr.name}'s pill placed inside the map (${c.name.side} at ${c.name.x.toFixed(1)},${c.name.y.toFixed(1)}, ${c.name.w.toFixed(0)}x${c.name.h.toFixed(0)} in ${L.w}x${L.h})`);
      const drawn = new Set(w.ids(x => x.startsWith("file:") || x.startsWith("out:"), t));
      // (Every name drawn, where the map's names placed one: draw.js labelsOf, at 12 px at the least.)
      const placed = w.mod.draw.labelsOf(L, cv.view()).names;
      for (const b of [...L.boxes, ...L.oboxes].filter(b => drawn.has(b.id) && placed.has(b.id))) {
        const n = t.all.find(x => has(x, "text_size") && near(opv(x, "text_size"), Math.max(13 * U * Z, 12), 1e-9) && near(opv(x, "left"), (b.x + 14 * U) * Z) && near(opv(x, "top"), (b.y + 14 * U) * Z));
        // ((U1) A box that doesn't hold FIT_CHARS letters of its name or its line: the name runs on past it.)
        const ts = opv(n ?? {}, "text_size") ?? 0, room = (b.w - 28 * U - (w.mod.look.DID_ICON[b.did] && cv.view().small ? 12 * U + 6 * U : 0)) * Z;
        const holds = room >= Math.min([...w.mod.words.shown(b.name)].length, 8) * ts * 0.6 - 1e-9 && (b.h - 14 * U) * Z >= ts * 1.25;
        assert(n && (!holds || [...text(n)].length * ts * 0.6 <= (b.w - 28 * U) * Z + 0.01), `${at}: ${b.path}'s name fits its box`);
      }
      // The control: its parts' widths, its gaps and its padding, inside the canvas with its margin.
      const ctl = w.byId("map-zoom", t);
      if (ctl) {
        const kids = ctl.kidsResolved, cw = kids.reduce((a, k) => a + (opv(k, "w") ?? 0), 0) + opv(ctl, "gap") * (kids.length - 1) + 2 * opv(ctl, "px");
        assert(cw + 2 * opv(ctl, "right") <= cv.w + 0.01 && opv(ctl, "h") + 2 * opv(ctl, "bottom") <= cv.h + 0.01, `${at}: the zoom control (${cw} wide) inside the canvas (${cv.w})`);
      }
      const insp = m.inspW(), mapW = W / z - insp - 2 * 20 * U - 16 * U;
      assert(mapW > 0 && insp >= 180 * U, `${W}px: the Inspector and the map share the window`);
      noErrors(w);
    }
  {
    // The two corner controls (the merge, contract ~20:00): the nesting's at the bottom left, the zoom's at the bottom
    // right, never over each other, inside the canvas. A narrower canvas drops their parts in one order (the zoom's
    // figure, the nesting's figure, the nesting control, − and +, then Fit); a short one drops a control under 2.5
    // of it tall. Their keys stay. ((FP1) The Inspector folded: the canvas's own corners.)
    const w = await world({ pics: [FAM], shared: { "comet.insp.layout": { shown: false } } });
    const m = w.monitor(), { CORNERS, corners } = w.mod.canvas, look = w.mod.look;
    const kinds = (t, id) => { const c = w.byId(id, t); return c ? c.kidsResolved.map(k => S.idOf(k)) : null; };
    const ZOOM = { wide: ["zoom-out", "zoom-level", "zoom-in", null, "zoom-fit"], small: ["zoom-out", "zoom-in", "zoom-fit"], fit: ["zoom-fit"] };
    const NEST = { full: ["nest-fewer", "nest-value", "nest-more"], arrows: ["nest-fewer", "nest-more"] };
    const size = async (width, height) => {
      w.fire(w.canvasNode(), "on_size_change", { width, height });
      w.fire(w.byId("comet-map"), "on_size_change", { width, height });
      return w.frame();
    };
    let was = -1;
    for (let width = 440; width >= 60; width -= 1) {
      const t = await size(width, 500), plan = m.canvas.corners(), at = CORNERS.findIndex(([z, n]) => z === plan.zoom && n === plan.nest);
      assert(at >= was, `${width} px: the parts go in one order (${JSON.stringify(plan)} after ${JSON.stringify(CORNERS[was])})`);
      was = at;
      assert.deepEqual(kinds(t, "map-zoom"), plan.zoom ? ZOOM[plan.zoom] : null, `${width} px: the zoom control ${plan.zoom}`);
      assert.deepEqual(kinds(t, "comet-nest"), plan.nest ? NEST[plan.nest] : null, `${width} px: the nesting control ${plan.nest}`);
      const z = w.byId("map-zoom", t), n = w.byId("comet-nest", t), box = w.byId("comet-nest-box", t), eye = w.byId("nest-eye", t);
      // (The control and the eye beside it in one row, placed as one: the eye drawn with the control, in its room.)
      assert.equal(Boolean(eye), Boolean(n), `${width} px: the eye with the nesting control`);
      // (The comets pass: the comet count after the eye, in the room kept for it, COUNT_ROOM.)
      // (The comets pass: the comet count after the eye while the room left holds it, COUNT_ROOM; else only { }.)
      const cnt = w.byId("comet-count", t), cr = cnt ? look.COUNT_ROOM : 0;
      if (n) assert.deepEqual(box.kidsResolved.map(k => S.idOf(k)), ["comet-nest", "nest-eye", ...(cnt ? ["comet-count"] : [])]);
      assert(!cnt || n, "the comet count only with the nesting control");
      if (eye) assert(near(opv(box, "gap") + opv(eye, "w"), look.NEST_EYE, 1e-6), `${width} px: the eye fills the room kept for it`);
      if (cnt) assert(near(opv(box, "gap") + opv(cnt, "w"), look.COUNT_ROOM, 1e-6), `${width} px: the comet count fills the room kept for it`);
      const zw = z ? z.kidsResolved.reduce((a, k) => a + opv(k, "w"), 0) + opv(z, "gap") * (z.kidsResolved.length - 1) + 2 * opv(z, "px") + 2 : 0;
      const nw = n ? n.kidsResolved.reduce((a, k) => a + opv(k, "w"), 0) + opv(n, "gap") * (n.kidsResolved.length - 1) + 2 * opv(n, "px") + 2 : 0;
      if (z) assert(zw + opv(z, "right") <= width - opv(z, "right") + 0.01, `${width} px: the zoom control (${zw}) inside the canvas`);
      if (n) assert(opv(box, "left") + nw + look.NEST_EYE + cr + (z ? 0 : opv(box, "left")) <= width + 0.01, `${width} px: the nesting control (${nw}), its eye and the comet count inside the canvas`);
      if (z && n) assert(opv(box, "left") + nw + look.NEST_EYE + cr + 8 * U <= width - opv(z, "right") - zw + 0.01, `${width} px: the nesting control (${nw}), the eye and the comet count clear of the zoom's (${zw})`);
    }
    assert.equal(was, CORNERS.length - 1, "60 px: neither control");
    // (The comets pass) The comet count beside the eye where the room left holds it (600 px), not at 440 px (its keys stay).
    let t6 = await size(600, 500);
    assert(w.byId("comet-count", t6) && text(w.byId("count-value", t6)) === "all", "600 px: the comet count, all");
    t6 = await size(440, 500);
    assert(!w.byId("comet-count", t6), "440 px: no room for it");
    // Some widths, as the owner would see them (a pane beside a terminal: 260 px wide is its map's 240).
    for (const [width, zoom, nest] of [[420, "wide", "full"], [330, "small", "full"], [290, "small", "arrows"], [240, "small", null], [120, "fit", null], [80, null, null]]) {
      await size(width, 500);
      assert.deepEqual(m.canvas.corners(), { zoom, nest }, `${width} px: ${zoom} and ${nest}`);
    }
    // Short: the zoom control (34 px tall) goes under 2.5 of it; the nesting control (26 px) stays down to 2.5 of it.
    await size(420, 100);
    assert.deepEqual(m.canvas.corners(), { zoom: null, nest: "full" }, "100 px tall: the nesting control only");
    await size(420, 70);
    assert.deepEqual(m.canvas.corners(), { zoom: null, nest: null }, "70 px tall: neither");
    // Their keys stay: + zooms and < changes the nesting with neither drawn.
    const z0 = m.canvas.v.z;
    await w.key("+", { key_char: "+" });
    assert(m.canvas.v.z > z0, "+ zooms with no control drawn");
    assert.deepEqual(corners(0, 0, null), { zoom: null, nest: null }, "no size yet: neither");
    noErrors(w);
  }
  pass("edges: an empty project; 300 boxes and 15 circles at their files; the box budget (2,000 file boxes, 60 outside, 8 paths a trail) and opening a folder it folded; three levels of boxes inside boxes, deeper folded; a folder of 412 files folded with its count; long names cut with … (the hint line has them); at 700 to 2600 px, zoom 0.7 and 1, at 100% and fitted, nothing is past the map's edge (the canvas clips it), every name fits its box and the zoom control stays inside the canvas");
}

{
  // Name tags stay inside the map at its right edge: 40 files in the project's own folder, a long-named
  // process on each, at map widths where the last box of a row is close to the edge. (A canvas as tall as the
  // map, at 100%: every tag in view; laid out to the room's width, as a tall canvas wants.)
  const TAGS = big({ folders: 0, top: 40 }), like = TAGS.procs[0];
  TAGS.procs = TAGS.files.filter(f => !f.folder).map((f, i) => ({ ...like, id: `${9100 + i}@${TAGS.at - 9000}`, pid: 9100 + i, name: `a-long-process-name-${i}`,
    at: f.path, trail: [[f.path, TAGS.at - 900]], running: true, ended: null, count: 1 }));
  TAGS.alerts = [];
  // ((FP1) The Inspector folded: the map's room is the whole canvas.)
  const w = await world({ spaces: [riftSpace({ id: TAGS.space.id })], pics: [TAGS], size: [2600, 900], shared: { "comet.insp.layout": { shown: false } } });
  for (const width of [600, 790, 980, 1160, 1350, 1540]) {
    w.fire(w.byId("map-scroll"), "on_size_change", { width, height: 3000 });
    w.fire(w.byId("comet-map"), "on_size_change", { width, height: 3000 });
    const t = await w.frame(), L = w.monitor().L;
    assert(near(L.w, width), `the map ${width} wide (${L.w})`);
    const tags = t.all.filter(n => String(S.idOf(n) ?? "").startsWith("tag:"));
    assert.equal(tags.length, 40);
    for (const n of tags) {
      const x = opv(t.parent.get(n), "left") + opv(n, "left");
      assert(x >= 0 && x + opv(n, "w") <= L.w, `${width}: ${S.idOf(n)} at ${x.toFixed(1)} to ${(x + opv(n, "w")).toFixed(1)}, past the map's ${L.w}`);
    }
  }
  noErrors(w);
  pass("name tags stay inside the map, at its right edge too");
}

// ---- the strip "elsewhere in <space>" (part M2): fixed along the bottom of the map's area while a folder is shown ----
{
  // FAM with more folders: inside src/net, what's touched elsewhere is grouped as outside places are (DESIGN.md
  // RD-14's rule): a file alone (src/main.rs), several in one folder as that folder's box with how many
  // (src/fs/a.rs and b.rs under src/fs), a folded folder alone (target); the sensitive one first, then the newest.
  const P = JSON.parse(JSON.stringify(FAM)), at = FAM.at;
  const kiro = FAM.procs.find(p => p.name === "kiro"), cargo = FAM.procs.find(p => p.name === "cargo");
  const add = (before, ...list) => P.files.splice(P.files.findIndex(f => f.path === before), 0, ...list);
  add("src/a.rs", { path: "src/fs", folder: true }, { path: "src/fs/a.rs", did: "write", last: at - 500, score: 3, who: [[kiro.id, "write", 1, at - 500]] },
    { path: "src/fs/b.rs", did: "read", last: at - 800, score: 1, who: [[kiro.id, "read", 2, at - 800]] },
    { path: "src/net", folder: true }, { path: "src/net/tcp.rs", did: "read", last: at - 100, score: 2 }, { path: "src/net/udp.rs" });
  add("src/d.rs", { path: "src/main.rs", did: "read", last: at - 300, score: 1 });
  add("target", { path: "tests", folder: true }, { path: "tests/e2e.py", did: "read", last: at - 2000, score: 1 });
  P.files.push({ path: ".env", sensitive: true, did: "read", last: at - 4000, score: 1 });
  P.procs.push({ ...kiro, id: "9100@1796731729000", pid: 9100, name: "rg", at: "src/net/tcp.rs", trail: [["src/fs/a.rs", at - 600], ["src/net/tcp.rs", at - 100]], parent: null, count: 1 });
  const w = await world({ pics: [P], claim: true, size: [2600, 1100] });
  const m = w.monitor();
  assert(!m.L.strip && !text(w.byId("strip") ?? "") && w.byId("comet-strip-none"), "at the space's folder: no strip");
  S.call(w.root, "event", cx => m.nav.go("src/net", null, cx));
  await w.frame();
  const S0 = m.L.strip;
  assert(S0 && w.byId("strip"), "inside src/net: the strip");
  assert(text(w.byId("strip")).startsWith("elsewhere inrift"), text(w.byId("strip")));
  assert.deepEqual(S0.items.map(x => x.path).slice(0, 4), [".env", "target", "src/a.rs", "src/main.rs"], `sensitive first, then the newest: ${S0.items.map(x => x.path)}`);
  const fs = S0.items.find(x => x.path === "src/fs");
  assert(fs && fs.group && fs.touched === 2 && fs.did === "write", "src/fs/a.rs and b.rs: src/fs's box, 2 in it, written (the most done)");
  assert(text(w.byId("else:src/fs")).startsWith("src/fs/") && text(w.byId("else:src/fs")).endsWith("2"), text(w.byId("else:src/fs")));
  assert(S0.items.some(x => x.path === "src/main.rs" && !x.group) && S0.items.some(x => x.path === "target" && x.folder && !x.group), "a file alone, a folded folder alone");
  // (Merge 2) The strip's boxes drawn as the map's are at 100% (draw.js AT_100, names and all), never as far out's
  // plain tiles: a touched one ringed in its color.
  assert(opv(w.byId("else:src/fs"), "border") != null && opv(w.byId("else:src/fs"), "border_color") != null, "the strip's src/fs drawn as a box (ringed), not a tile");
  assert(!S0.items.some(x => x.path.startsWith("src/net")) && !S0.items.some(x => x.path === "src/d.rs"), "nothing inside src/net, nothing untouched");
  // Its boxes stay inside it (one row; what doesn't fit is "+N more").
  for (const x of S0.items) assert(x.x >= 0 && x.y >= 0 && x.x + x.w <= S0.w && x.y + x.h <= S0.h, `${x.path} inside the strip`);
  // Circles whose last file is elsewhere sit on its boxes: cargo on target.
  const onT = S0.circles.find(c => c.id === cargo.id);
  assert(onT && onT.on.path === "target" && w.byId(`score:${cargo.id}`), "cargo's circle on the strip's target");
  assert(m.L.circles.some(c => c.pr.name === "rg") && !m.L.circles.some(c => c.id === cargo.id), "rg (tcp.rs) on the map, cargo not");
  // (The merge: M2 left the trails across out, for the canvas; they're drawn now, as ties: the section after this.)
  const ct = m.L.trails.find(t => t.id === cargo.id);
  assert(ct && !ct.steps.length && ct.ties.length && ct.ties.at(-1).q.strip && ct.ties.at(-1).last, "cargo's trail: ties on the strip, to its circle there");
  // Hover, click: a folder on the strip goes into it, a file is picked (the Inspector), a circle picked.
  assert(!w.byId("strip-name"), "(no name pill on the strip with nothing under the pointer or picked there)");
  await w.hover("else:src/fs");
  assert(text(w.byId("hint-text")).startsWith("src/fs/ · 2 touched files in it · written"), text(w.byId("hint-text")));
  // (A2a) The strip's boxes get the name pill too, as the canvas's: the full name in its box's background, ringed, inside the strip.
  const sp = w.byId("strip-name"), sb = S0.items.find(x => x.path === "src/fs");
  assert(sp && text(sp) === "src/fs/" && opv(sp, "border_color") === "#9fc7aa" && opv(sp, "left") >= 0 && opv(sp, "left") + opv(sp, "w") <= S0.w
    && near(opv(sp, "top") + opv(sp, "h") / 2, sb.y + sb.h / 2, 1e-6), `the strip's box under the pointer: its name pill (${sp && [text(sp), opv(sp, "border_color")]})`);
  assert(text(w.byId("hint-text")).endsWith("elsewhere in rift") && text(w.byId("comet-hint")).endsWith("click  go into it  l"), text(w.byId("comet-hint")));
  await w.hover("else:src/fs", false);
  assert(!w.byId("strip-name"), "gone when the pointer leaves");
  await w.hover("else:src/main.rs");
  assert(text(w.byId("hint-text")).startsWith("src/main.rs · read") && text(w.byId("comet-hint")).includes("double-click  open in $EDITOR"), text(w.byId("comet-hint")));
  await w.hover("else:src/main.rs", false);
  await w.click("else:src/main.rs");
  assert(m.sel === "else:src/main.rs" && text(w.byId("comet-inspector")).startsWith("main.rs") && text(w.byId("comet-inspector")).includes("whereelsewhere in rift"),
    "a click on a file of the strip picks it: the Inspector");
  assert.equal(opv(w.byId("else:src/main.rs"), "border_color"), "#e8efe9", "outlined");
  // (A2a) The picked box's name pill, ringed white, while the pointer is on no other box of the strip.
  await w.hover("else:src/main.rs", false);
  assert(text(w.byId("strip-name")) === "src/main.rs" && opv(w.byId("strip-name"), "border_color") === "#e8efe9", "the picked box of the strip: its name pill, ringed white");
  await w.hover(`score:${cargo.id}`);
  assert(text(w.byId("hint-text")).startsWith("cargo (pid 4710)"), text(w.byId("hint-text")));
  await w.hover(`score:${cargo.id}`, false);
  await w.click(`score:${cargo.id}`);
  assert.equal(m.sel, `circle:${cargo.id}`, "a click on its circle picks it");
  // j and k walk the map's boxes, then the strip's; ] reaches the strip's running circles too.
  const order = m.walk().map(x => x.id);
  assert(order.indexOf("else:src/main.rs") > order.indexOf("file:src/net/tcp.rs"), "the strip's boxes after the map's");
  S.call(w.root, "event", cx => m.select(m.L.order.at(-1).id, cx));
  await w.key("j");
  assert.equal(m.sel, S0.items[0].id, "j from the map's last box: the strip's first");
  w.h.ran.length = 0;
  S.call(w.root, "event", cx => m.select("else:src/main.rs", cx));
  await w.key("enter");
  assert.equal(w.h.ran.find(x => x.name === "tab.new")?.args.argv.at(-1), `${famSpace.folder}/src/main.rs`, "Enter opens a file of the strip");
  const running = [...m.L.circles, ...S0.circles].filter(c => c.running).length;
  const seen = new Set();
  for (let i = 0; i < running; i++) { await w.key("]"); seen.add(m.sel); }
  assert(seen.has(`circle:${cargo.id}`), "] reaches the strip's circles");
  await w.click("else:src/fs");
  assert(m.nav.folder === "src/fs" && m.L.root === "src/fs", "a click on a folder of the strip goes into it");
  assert(m.L.strip.items.some(x => x.path === "src/net/tcp.rs"), "and src/net's touched file is elsewhere now");
  // A narrow window: the strip's row ends in "+N more", its boxes inside it.
  await w.resize(900, 900);
  const S1 = m.L.strip;
  assert(S1.more && w.byId("smore") && text(w.byId("smore")) === `+${S1.more.count} more`, "too many for the row: +N more");
  for (const x of [...S1.items, S1.more]) assert(x.x + x.w <= S1.w, `${x.id} inside the strip at 900 px`);
  await w.hover("smore");
  assert(text(w.byId("hint-text")).startsWith(`${S1.more.count} more touched elsewhere in rift aren't drawn here`), text(w.byId("hint-text")));
  await w.hover("smore", false);
  await w.key("g", { key_char: "g" });
  await w.key("s", { key_char: "s" });
  assert(!m.L.strip && w.byId("comet-strip-none"), "back at the top: no strip");
  noErrors(w);
  pass("the strip \"elsewhere in rift\": while a folder is shown, along the bottom of the map's area, what's touched in the rest of the project (a file alone, several in one folder as its box with how many, a folded folder alone; sensitive first, then the newest; one row, then +N more), circles on its boxes for processes whose last file is there; a click on its folder goes in, on a file picks it (Enter, a double-click open it), on a circle picks it; j k and [ ] walk into it");
}

// ---- the monitor's life (part M2, contract.md ~17:05 and ~17:20): open, close, comet.open, comet.show, the place ----
{
  // Starting: comet-core open --space ID first, then the pictures; shared comet.open from the answer.
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor();
  assert.deepEqual(w.core.calls[0], ["open", "--space", RIFT], "open --space ID first");
  assert.equal(w.core.calls[1][0], "next", "then next");
  const open = w.h.shared.get("comet.open");
  assert.deepEqual(open, { at: open.at, spaces: [{ id: RIFT, name: "rift", unseen: 0 }] }, `comet.open from the answer: ${JSON.stringify(open)}`);
  assert(m.pic.space.open === true && m.nav.opened, "(the picture says it's open)");
  // ← RAM and ^b M (the mod's back command) leave it open: no close.
  await w.click("top-back");
  await w.command("back");
  assert(!w.core.calls.some(c => c[0] === "close") && w.core.open.has(RIFT), "leaving closes nothing");
  // The ✕'s words; q closes: close --space ID, comet.open from its answer, the place forgotten but the
  // nesting, the view's keys removed, then back as ← RAM goes.
  S.call(w.root, "event", cx => m.nav.go("src", "file:src/a.rs", cx));
  await w.key(">", { key_char: ">" });
  w.h.shared.set(`comet.view.${RIFT}.layout`, { zoom: 0.5, x: 1, y: 2 });
  w.h.shared.set(`comet.view.${RIFT}.pane`, { zoom: 1, x: 0, y: 0 });
  await w.hover("top-close");
  assert(text(w.byId("hint-text")).startsWith("Close the monitor for rift and clear the mark: comet stops watching it (unless it's watched all the time)"), text(w.byId("hint-text")));
  assert(text(w.byId("comet-hint")).endsWith("click  close it  Q"));
  await w.hover("top-close", false);
  assert.deepEqual(w.h.shared.get(`comet.place.${RIFT}`), { folder: "src", sel: "file:src/a.rs", nest: m.nav.nest, whole: true }, "the place, as it changed");
  w.h.ran.length = 0;
  await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  assert.deepEqual(w.core.calls.filter(c => c[0] === "close"), [["close", "--space", RIFT]], "Q: close --space ID");
  assert.deepEqual(w.h.shared.get("comet.open").spaces, [], "comet.open from close's answer: no space open");
  assert.deepEqual(w.h.shared.get(`comet.place.${RIFT}`), { folder: "", sel: null, nest: m.nav.nest, whole: true }, "the place forgotten but the nesting (and the view)");
  assert(w.h.shared.get(`comet.view.${RIFT}.layout`) === null && w.h.shared.get(`comet.view.${RIFT}.pane`) === null, "the view's keys removed");
  // (B1) The mark cleared; the layout stays, showing the plain grid (q goes back and keeps the mark).
  assert.deepEqual(w.h.ran.map(x => x.name), [], "the layout stays (no pane to close)");
  assert.equal(w.h.shared.get("comet.mark"), null, "Q clears the mark");
  await w.frame(10);
  assert(m.state === "none" && !m.L && w.byId("map-notice") === null, "the plain grid");
  assert.equal(text(w.byId("hint-text")), "No space is marked: press @ or click the chip at the top left to pick the space comet shows");
  // Closed here, it isn't opened again by this copy, which asks nothing more.
  const n = w.core.calls.length;
  await S.advance(30000);
  assert(!w.core.calls.slice(n).some(c => c[0] === "open" || c[0] === "next"), "nothing asked after it closed");
  noErrors(w);
}
{
  // The ✕ does what q does; a slow close leaves the monitor open and says why; no engine: back all the same.
  const w = await world({ pics: [FAM], claim: true });
  w.core.sleep.close = 11000;
  await w.click("top-close");
  await S.advance(11000);
  await w.frame();
  assert(w.monitor().nav.done === false && text(w.byId("hint-text")).startsWith("The monitor stays open: comet-core took longer than 10 s"), text(w.byId("hint-text")));
  w.core.sleep.close = 0;
  w.core.mode = "no_engine";
  w.h.ran.length = 0;
  await w.click("top-close");
  await w.frame();
  assert.deepEqual(w.h.ran.map(x => x.name), [], "no engine: nothing watched, the layout stays");
  assert.equal(w.h.shared.get("comet.mark"), null, "and the mark cleared");
  noErrors(w);
}
{
  // A comet-core from before open and close (it refuses them): the monitor works as before (open while next is
  // asked), and q goes back without asking it to close.
  const w = await world({ pics: [FAM], start: false });
  w.core.noOpen = true;
  w.open();
  await w.frame();
  await w.resize(1800, 1100);
  await S.advance(200);
  await w.frame();
  const m = w.monitor();
  assert(m.state === "ok" && m.L && m.nav.noOpen, "drawn all the same");
  assert(w.core.refused.some(c => c[0] === "open") && !w.core.calls.slice(1).some(c => c[0] === "open"), "open asked once");
  w.h.ran.length = 0;
  await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  await w.frame();
  assert(!w.core.calls.some(c => c[0] === "close") && w.h.shared.get("comet.mark") === null, "Q: the mark cleared, no close asked");
  noErrors(w);
}
{
  // The engine isn't running: open fails, the map says so, asked again 3 s on; once it runs, open, then next.
  const w = await world({ pics: [CAT], mode: "no_engine" });
  assert.equal(text(w.byId("map-notice")), "comet's engine isn't runningStart it with: comet-core serve");
  assert(!w.core.calls.some(c => c[0] === "next"), "no next while open can't");
  w.core.mode = "ok";
  await S.advance(3000);
  await w.frame();
  const k = w.core.calls.findIndex(c => c[0] === "next");
  assert(k > 0 && w.core.calls[k - 1][0] === "open" && w.monitor().L, "open, then next, then the picture");
  noErrors(w);
}
{
  // (B1) comet.mark: the monitor shows the marked space, not the space on screen; a mark naming a space Herdr doesn't
  // have says the space is gone; comet.show is gone (it decides nothing).
  const other = { ...riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api" }) };
  const w = await world({ spaces: [riftSpace(), other], pics: [FAM], shared: { "comet.mark": { at: 1, space: "sp2" } } });
  assert.equal(w.monitor().space.id, "sp2", "the mark's space");
  assert.deepEqual(w.core.calls[0], ["open", "--space", "sp2"]);
  const w3 = await world({ spaces: [riftSpace(), other], pics: [FAM], shared: { "comet.mark": { at: 1, space: "gone" } } });
  assert(w3.monitor().space.id === "gone" && w3.monitor().state === "gone" && w3.core.calls.length === 0, "a space Herdr doesn't have: gone, nothing asked");
  const w4 = await world({ spaces: [riftSpace(), other], pics: [FAM], shared: { "comet.mark": null, "comet.show": { at: 1, space: RIFT } } });
  assert(w4.monitor().space === null && w4.core.calls.length === 0, "comet.show decides nothing");
  noErrors(w4);
}
{
  // The place restored as the copy starts: the folder, the pick, the nesting (comet.place.<id>); the folder
  // entered asked for at once (--unfold on the first call). A folder gone: the space's folder, said so.
  const w = await world({ pics: [FAM], shared: { [`comet.place.${RIFT}`]: { folder: "src", sel: "file:src/b.rs", nest: 2 } } });
  const m = w.monitor();
  assert(m.nav.folder === "src" && m.L.root === "src" && m.sel === "file:src/b.rs" && m.nav.nest === 2, "as it was left");
  assert.deepEqual(w.core.calls.find(c => c[0] === "next"), nx(RIFT, null, "src"), "the first ask names the folder");
  assert(text(w.byId("comet-inspector")).startsWith("b.rs"), "the pick in the Inspector");
  await S.closeCopy(w.root);
  const w2 = await world({ pics: [FAM], shared: { [`comet.place.${RIFT}`]: { folder: "nope/deeper", sel: "file:nope/x", nest: 5 } } });
  const m2 = w2.monitor();
  assert(m2.nav.folder === "" && m2.L.root === "" && m2.sel === null, "a folder gone: the space's folder");
  assert.equal(text(w2.byId("hint-text")), "nope/deeper/ isn't there any more: back at rift's folder");
  assert.deepEqual(w2.h.shared.get(`comet.place.${RIFT}`), { folder: "", sel: null, nest: 5 }, "written back so (the nesting kept)");
  // The copy ends (a layout switch): its place written once more, with the pick.
  S.call(w2.root, "event", cx => m2.select("file:src/c.rs", cx));
  assert.equal(w2.h.shared.get(`comet.place.${RIFT}`).sel, null, "(a pick alone isn't written at once: each write redraws every mod)");
  await S.closeCopy(w2.root);
  assert.deepEqual(w2.h.shared.get(`comet.place.${RIFT}`), { folder: "", sel: "file:src/c.rs", nest: 5 }, "written as the copy ends");
  assert(!w2.core.calls.some(c => c[0] === "close"), "and nothing closed");
  noErrors(w2);
  pass("the monitor's life: comet-core open --space ID before its pictures (comet.open from the answer); ← RAM and ^b M close nothing; q and the ✕ close it (close --space ID, comet.open from the answer, its place forgotten but the nesting, the view's keys removed), then back; a slow close leaves it open and says why; no engine or an older comet-core: back all the same; comet.show taken once and set back to null; the place (folder, pick, nesting) restored as a copy starts, a folder gone: the space's folder");
}

// ---- the pane form and docking (part M2, contract.md ~17:05 and ~17:20) ----------------------------------
// Herdr's panes() as the stub has them: the owner's tab tb1 (pane p1, a terminal) and another tab tb2 (p9);
// pane.split puts a mod pane after the one split and focuses it, pane.close without a pane closes the focused one.
const PANES = () => [
  { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false },
  { pane: "p9", terminal: "t9", tab: "tb2", title: "zsh", name: null, focused: true, zoomed: false },
];
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "p1t", shown: null, agent: null, cwd: "/" };
{
  // | in the layout: the monitor as a pane beside the pane the owner was in (pane.split right, mod comet, props
  // {space, dock: a new token}), the keyboard back to that pane (pane.focus); Herdr's run() only queues them, so
  // the new pane is looked for as Herdr makes it (the stub's run() queues too), recorded in comet.panes {token:
  // {pane, space, beside}}, and only then the layout switch (it ends the copy).
  const w = await world({ pics: [FAM], panes: PANES(), focused: FOCUS, shared: { "comet.back": "ram" } });
  await w.hover("top-dock");
  assert(text(w.byId("hint-text")).startsWith("Dock where? Beside the terminal you came from, or in another tab or space") && text(w.byId("comet-hint")).endsWith("click  choose  |"));
  await w.hover("top-dock", false);
  w.h.ran.length = 0;
  // (B1) | opens "Dock where?"; its first item, beside the terminal you came from, is picked: Enter docks as before.
  await w.key("|", { key_char: "|" });
  assert(w.monitor().menu?.kind === "dock" && w.monitor().menu.i === 0 && w.byId("comet-menu-dock"), "| opens Dock where?, its first item picked");
  await w.key("enter");
  assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus"], "split, the keyboard back (queued)");
  assert(!w.h.shared.get("comet.panes")?.[w.h.ran[0].args.props.dock], "(Herdr hasn't made the pane yet: nothing recorded)");
  await S.advance(60);
  assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus", "layout.switch"], "then, the pane made and recorded, the switch");
  const split = w.h.ran[0].args, token = split.props.dock;
  assert.deepEqual({ ...split, props: { ...split.props, dock: "T" } }, { direction: "right", pane: "p1", mod: "comet", props: { dock: "T", space: RIFT } }, "(B1, PS) its props: the dock token and the space it sits in");
  assert(typeof token === "string" && token.length > 4, "a token of its own making");
  const made = w.h.splits.at(-1);
  assert.deepEqual(w.h.shared.get("comet.panes"), { [token]: { pane: made.pane, space: RIFT, beside: "p1" } }, "recorded in comet.panes");
  assert.deepEqual(w.h.ran[1].args, { pane: "p1" }, "the keyboard back to the pane it's beside");
  assert.deepEqual(w.h.ran[2].args, { name: "ram" }, "back to comet.back's layout");
  // Again in that tab: one pane per space a tab, so that pane gets the keyboard instead (its copy takes it as it
  // becomes Herdr's focused pane). (The new pane's copy: a pane form, props {space, dock}.)
  const pane = S.open(w.mod.main.default, { dock: token });
  await w.frame();
  w.h.ran.length = 0;
  w.h.focused = { ...FOCUS };
  await w.key("|", { key_char: "|" });
  await w.key("enter");
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.focus", made.pane], ["layout.switch", "ram"]], "already there: its pane gets the keyboard");
  await S.settle();
  S.draw(pane);
  await S.advance(1);
  assert(pane.monitor.kb.is_focused(), "the pane's copy took the keyboard as it became the focused pane");
  // The click way: the dock button does the same; no pane to put it beside: says so, runs nothing.
  w.h.focused = { ...FOCUS, pane: null, terminal: null };
  w.h.ran.length = 0;
  await w.click("top-dock");
  await w.key("enter");
  assert(!w.h.ran.length && text(w.byId("hint-text")) === "No pane to put it beside: open a terminal tab first");
  await S.closeCopy(pane);
  noErrors(w);
}
{
  // Herdr doesn't make the pane (a split it refuses: it says why in a toast): nothing recorded, no switch, said so.
  const w = await world({ pics: [FAM], panes: PANES(), focused: FOCUS });
  w.h.refuseSplit = true;
  w.h.ran.length = 0;
  await w.click("top-dock");
  await w.key("enter");
  await w.frame(2100);
  assert(!w.h.ran.some(x => x.name === "layout.switch") && !w.h.shared.get("comet.panes"), "no switch, nothing recorded");
  assert(text(w.byId("hint-text")).startsWith("The monitor's pane didn't come"), text(w.byId("hint-text")));
  noErrors(w);
}
{
  // A pane copy: its own space (props), wherever the pane is; a smaller top bar (no room for the window's
  // buttons, no ← RAM, no dock button: ⤢ instead); the keyboard only when clicked; the Inspector over the map.
  const other = riftSpace({ id: "sp2", name: "api", active: true, folder: "/Users/owner/api" });
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ spaces: [{ ...riftSpace(), active: false }, other], pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, size: [700, 900], claim: false,
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  const m = w.monitor();
  assert(m.form === "pane" && m.space.id === RIFT && m.nav.myPane() === "p50" && m.nav.beside() === "p1", "its space the mark's; its pane from comet.panes");
  assert.deepEqual(w.core.calls[0], ["open", "--space", RIFT], "(B1) a pane opens the marked space as the layout does");
  const top = w.byId("comet-top");
  assert(near(opv(top, "h"), 27.2 * U) && opv(top.kidsResolved[0], "w") === 8 * U, "a smaller top bar, no room for the window's buttons");
  // (The merge's one order for a narrow bar: the filters give way first, here to the mark chip and the path.)
  assert.deepEqual(w.ids(x => x.startsWith("top-")), ["top-chip", "top-path", "top-path:", "top-drag", "top-find", "top-missed", "top-alerts", "top-mark", "top-look", "top-gear", "top-follow", "top-insp", "top-dock", "top-expand", "top-close"], "the chip, the path, the search bar's magnifier alone (a narrow pane: the kind chips and the whole-space button go, e, A and the keys stay), the counts, the mark, (LM1) the Look button, the gear, follow's crosshair, the Inspector's button, the dock button, ⤢, ✕");
  assert(!m.kb.is_focused(), "it doesn't take the keyboard as it starts");
  w.fire(w.tree().root, "on_mouse_move", { position: { x: 1, y: 1 }, modifiers: {} });
  assert(!w.tree().root.handlers.on_mouse_move && !m.kb.is_focused(), "nor when the pointer passes over it");
  await w.press("file:src/b.rs");
  assert(m.kb.is_focused(), "a press takes it");
  assert(!w.byId("comet-insp"), "no Inspector until something's picked");
  await w.click("file:src/b.rs");
  const insp = w.byId("comet-insp");
  assert(insp && has(insp, "absolute") && opv(insp, "w") <= m.mapW, "a click: the Inspector over the map, no wider than it");
  assert(text(w.byId("comet-inspector")).startsWith("b.rs") && w.byId("insp-close"), "the pick in it, with a ✕");
  await w.key("i", { key_char: "i" });
  assert(!w.byId("comet-insp") && m.sel === "file:src/b.rs", "i hides it, the pick stays");
  await w.key("i", { key_char: "i" });
  assert(w.byId("comet-insp"), "i again shows it");
  await w.click("insp-close");
  assert(!w.byId("comet-insp") && m.sel, "its ✕ hides it");
  await w.key("i", { key_char: "i" });
  await w.key("escape");
  assert(!w.byId("comet-insp") && m.sel === "file:src/b.rs", "Esc hides it first");
  await w.key("escape");
  assert(m.sel === null, "then clears the pick");
  w.h.ran.length = 0;
  await w.key("escape");
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane]), [["pane.focus", "p1"]], "then gives the keyboard back to the pane it's beside");
  await w.key("j");
  assert(m.sel && !w.byId("comet-insp"), "j picks without the Inspector");
  await w.key("|", { key_char: "|" });
  await w.key("enter");
  assert(text(w.byId("hint-text")).startsWith("This monitor is already beside your terminal"), "| then ⏎ in a pane: it's docked already");
  // ⤢: this monitor in its own layout (it shows the mark: comet.back the layout shown, then the switch).
  w.h.shared.set("layout", "ram");
  w.h.ran.length = 0;
  await w.click("top-expand");
  assert.equal(w.h.shared.get("comet.show"), undefined, "comet.show is gone");
  assert.equal(w.h.shared.get("comet.back"), "ram");
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args.name]), [["layout.switch", "comet"]]);
  await w.hover("top-expand");
  assert(text(w.byId("comet-hint")).endsWith("click  open it  ^b M"), text(w.byId("comet-hint")));
  await w.hover("top-expand", false);
  noErrors(w);
}
{
  // A pane off screen (another tab shown, the monitor's own layout shown) asks nothing; back on screen, the
  // current picture at once.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false,
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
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
  assert.deepEqual(nextsOf(w)[n], nx(RIFT, null), "back on screen: the current picture at once (no --after)");
  noErrors(w);
}
{
  // (B1) Its space's monitor closed elsewhere while the mark still names it (a picture saying space.open false): the
  // pane opens it again a moment later (the mark says what's watched), closing nothing; comet.open without its space
  // closes nothing either. A move of the mark closes the old space first: the copy follows the mark, and doesn't open
  // the old one again.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const other = riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api" });
  const w = await world({ spaces: [riftSpace(), other], pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false,
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, "comet.mark": { space: RIFT, at: 1 } } });
  S.setShared("comet.open", { at: Date.now() + 5, spaces: [] });
  await w.frame(1);
  w.core.open.delete(RIFT);
  const n0 = w.core.calls.length;
  w.core.push({ ...FAM, seq: FAM.seq + 1 });
  await w.frame();
  assert(!w.h.paneClosed, "nothing closed");
  assert(!w.core.calls.slice(n0).some(c => c[0] === "open"), "not opened again at once");
  await w.frame(1600);
  assert(w.core.calls.slice(n0).some(c => c.join(" ") === `open --space ${RIFT}`) && w.core.open.has(RIFT), "the mark still names it: opened again");
  // The mark moved by another copy (close the old, open the new, then the mark): (PS) a pane keeps the space it sits
  // in, and opens it again a moment later, as it still shows it. (Past the 10 s in which a copy opens a space again once.)
  await w.frame(10000);
  const n1 = w.core.calls.length;
  w.core.open.delete(RIFT);
  w.core.open.set("sp2", w.h.clock);
  w.core.push({ ...FAM, seq: FAM.seq + 2 });
  await w.frame();
  // (The new space's open takes a moment before the mark is written.)
  await w.frame(5);
  S.setShared("comet.mark", { space: "sp2", at: Date.now() });
  await w.frame();
  await w.frame(10);
  assert.equal(w.monitor().space.id, RIFT, "(PS) the pane keeps the space it sits in");
  await w.frame(2000);
  assert(w.core.calls.slice(n1).some(c => c.join(" ") === `open --space ${RIFT}`) && w.core.open.has(RIFT), "(PS) closed by the mark's move: opened again, as the pane still shows it");
  assert(!w.core.calls.slice(n1).some(c => c[0] === "next" && c[2] === "sp2"), "(PS) the new mark's space isn't asked for here");
  assert(!w.h.paneClosed, "and the pane stays");
  noErrors(w);
}
{
  // (PS) Q (or the ✕) in a pane closes that pane alone, by its id; its space stays open while the mark shows it, and the
  // mark and the other panes' records stay.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false },
    { pane: "p51", terminal: null, mod: "comet", tab: "tb2", title: "comet", name: null, focused: false, zoomed: false },
    { pane: "p52", terminal: null, mod: "comet", tab: "tb2", title: "comet", name: null, focused: false, zoomed: false }];
  const rec = { tok1: { pane: "p50", space: RIFT, beside: "p1" }, tok2: { pane: "p51", space: RIFT, beside: "p9" }, tok3: { pane: "p52", space: "sp2", beside: "p9" },
    tok4: { pane: "p77", space: RIFT, beside: "p1" } };
  const w = await world({ spaces: [riftSpace(), riftSpace({ id: "sp2", name: "api", active: false })], pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS,
    claim: false, shared: { "comet.panes": rec } });
  await w.hover("top-close");
  assert(text(w.byId("hint-text")).startsWith("Close this pane: comet stops watching rift unless the mark or another pane shows it"), text(w.byId("hint-text")));
  await w.hover("top-close", false);
  await w.click("top-close");
  await w.frame();
  assert.deepEqual(w.core.calls.filter(c => c[0] === "close"), [], "(PS) the mark shows rift: not closed in the engine");
  assert.deepEqual(w.h.paneClosed, [{ pane: "p50", bare: false }], "(PS) this pane alone, by its id");
  assert.deepEqual(w.h.shared.get("comet.mark"), { space: RIFT, at: 1 }, "(PS) the mark stays");
  assert.deepEqual(Object.keys(w.h.shared.get("comet.panes")).sort(), ["tok2", "tok3", "tok4"], "(PS) the others' records stay, its own goes");
  noErrors(w);
}
{
  // A pane with no record of its own (no dock token: put there some other way) can't close itself: Q closes its
  // monitor, and it says so and closes nothing.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false }];
  const w = await world({ pics: [FAM], props: { space: RIFT }, panes, focused: { ...FOCUS, pane: "p50", terminal: null }, claim: false });
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  await w.frame(10);
  await w.frame();
  assert(!w.h.paneClosed && w.monitor().state === "closed", "nothing closed (the focused pane is this one, but no bare pane.close)");
  assert.equal(text(w.byId("map-notice")), "This monitor is closedClose this pane with Herdr's own pane close.");
  assert(text(w.byId("comet-hint")).includes("wasn't put here by comet, so it can't close itself"), `no record: ${text(w.byId("comet-hint"))}`);
  // Esc with no pane it's beside (a press gave it the keyboard): says how to get back.
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.key("escape");
  assert(text(w.byId("hint-text")).startsWith("Click the terminal to type there"), text(w.byId("hint-text")));
  noErrors(w);
  pass("the pane form and docking: | and the dock button split the pane the owner was in (props {space, dock: a token}), record it in comet.panes, give the keyboard back to it and switch back (one pane per space a tab: that pane gets the keyboard instead); a pane shows its own space, a smaller top bar (⤢, no ← RAM, the path clear of Herdr's grip), takes the keyboard only when clicked, shows the Inspector over the map on a click (i shows or hides it, its ✕ and Esc hide it, Esc then clears the pick, then gives the keyboard back to the pane it's beside); off screen it asks nothing, back it asks at once; (B1) its space closed elsewhere while marked, it opens it again a moment later; (PS) a move of the mark leaves it on its own space; Q closes that pane alone, never a bare pane.close");
}

// ---- (B1) the mark, "Dock where?" and the Inspector toggle (contract.md, Dec 10 ~03:45) ----------------------
const B1P50 = () => [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
const B1TOK = () => ({ "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } });
const API = () => riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb7", index: 1, name: "server", active: true }] });
{
  // @ (and a click on the chip) lists the spaces under the chip, the marked one picked and with comet's icon; j k move,
  // Esc closes; Enter marks: close the old space, open the new, then comet.mark; every copy moves to it at once (its
  // place for that space back, its picture asked afresh), the old space's place written as it was left.
  const w = await world({ spaces: [riftSpace(), API()], pics: [FAM], claim: true, shared: { "comet.place.sp2": { folder: "", sel: null, nest: 2 } } });
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go("src", null, cx));
  await w.frame();
  await w.key("@", { key_char: "@" });
  assert(m.menu?.kind === "mark" && m.menu.i === 0 && w.byId("comet-menu-mark") && w.byId("menu-0") && w.byId("menu-1"), "@: the spaces, the marked one picked");
  assert.deepEqual(m.menu.items.map(x => [x.label, x.marked]), [["rift", true], ["api", false]], "the marked one with comet's icon");
  const icons = w.tree().all.filter(n => n.kind === "svg" && n.ops.some(o => o[0] === "src" && o[1].endsWith("icons/comet.svg")));
  assert(icons.length >= 3, `comet's icon on the chip and the rows (lit on the marked one): ${icons.length}`);
  assert(text(w.byId("comet-hint")).includes("j k  move"), "the menu's keys on the hint line");
  await w.key("j");
  assert.equal(m.menu.i, 1, "j moves");
  await w.key("k");
  assert.equal(m.menu.i, 0, "k moves back");
  await w.key("escape");
  assert(m.menu === null && !w.byId("comet-menu-mark") && m.sel === null && m.nav.folder === "src", "Esc closes it, nothing else");
  await w.hover("top-chip");
  assert(text(w.byId("hint-text")).startsWith("rift is the marked space") && text(w.byId("comet-hint")).endsWith("click  mark another  @"), text(w.byId("comet-hint")));
  await w.hover("top-chip", false);
  // (A pick alone isn't written at once: the move writes it, with the place.)
  S.call(w.root, "event", cx => m.select("file:src/b.rs", cx));
  await w.click("top-chip");
  assert(m.menu?.kind === "mark", "a click on the chip opens it too");
  await w.hover("menu-1");
  assert(text(w.byId("hint-text")).startsWith("Mark api: the comet layout shows it (each pane shows its own space), and comet stops watching"), text(w.byId("hint-text")));
  await w.hover("menu-1", false);
  await w.key("j");
  const e0 = w.h.events.length;
  await w.key("enter");
  await w.frame(1);
  await w.frame(10);
  const ev = w.h.events.slice(e0).filter(e => /^exec (open|close)|^shared comet\.mark/.test(e));
  // (Then the copy, following the mark, opens it as every copy does: comet-core keeps it open once.)
  assert.deepEqual(ev.slice(0, 3), [`exec close --space ${RIFT}`, "exec open --space sp2", "shared comet.mark"], `close the old, open the new, then the mark: ${ev}`);
  assert.equal(w.h.shared.get("comet.mark").space, "sp2");
  assert(!w.core.open.has(RIFT) && w.core.open.has("sp2"), "rift no longer watched, api watched");
  assert(m.space.id === "sp2" && m.nav.folder === "" && m.nav.nest === 2, "the copy moved: api's place back");
  assert.deepEqual(w.h.shared.get(`comet.place.${RIFT}`), { folder: "src", sel: "file:src/b.rs", nest: null, whole: true }, "rift's place written as it was left, its pick too (whole: as the harness keeps it for the older checks)");
  await w.frame(10);
  assert(w.core.calls.some(c => c[0] === "next" && c[2] === "sp2"), "api's picture asked for");
  w.core.push({ ...FAM, seq: FAM.seq + 5, space: { ...FAM.space, id: "sp2", name: "api" } });
  await w.frame();
  await w.frame();
  assert.equal(text(w.byId("top-chip")), "api", "the chip names it");
  // A press elsewhere (the map) closes the list; a second click on the chip too.
  await w.key("@", { key_char: "@" });
  await w.click("file:src/b.rs").catch(() => w.click("map-scroll"));
  assert.equal(m.menu, null, "a click on the map closes the list");
  await w.click("top-chip");
  assert(m.menu?.kind === "mark", "(open)");
  await w.click("top-chip");
  assert.equal(m.menu, null, "the chip again closes it");
  // Enter on the marked one: says so, changes nothing.
  await w.key("@", { key_char: "@" });
  const n = w.core.calls.length;
  await w.key("enter");
  assert(w.core.calls.length === n && text(w.byId("hint-text")) === "api is the marked space already", text(w.byId("hint-text")));
  noErrors(w);
}
{
  // Watched all the time: marking another space leaves the old one open (its record goes on).
  const w = await world({ spaces: [riftSpace(), API()], pics: [{ ...FAM, space: { ...FAM.space, always: true } }], claim: true, always: [RIFT] });
  const m = w.monitor();
  await w.frame();
  await w.key("@", { key_char: "@" });
  await w.key("j");
  await w.key("enter");
  await w.frame(10);
  assert(!w.core.calls.some(c => c[0] === "close") && w.core.calls.some(c => c.join(" ") === "open --space sp2"), "no close for a space watched all the time");
  assert.equal(m.space.id, "sp2");
  noErrors(w);
}
{
  // comet.mark from another copy (or RAM): the layout's copy moves at once; cleared: the plain grid.
  const w = await world({ spaces: [riftSpace(), API()], pics: [FAM], claim: true });
  const m = w.monitor();
  S.setShared("comet.mark", { space: "sp2", at: Date.now() });
  await w.frame();
  await w.frame(10);
  assert(m.space.id === "sp2" && w.core.calls.some(c => c.join(" ") === "open --space sp2"), "moved, and opened");
  S.setShared("comet.mark", null);
  await w.frame();
  await w.frame(10);
  assert(m.space === null && m.state === "none" && !m.L && w.byId("map-notice") === null, "cleared: the plain grid");
  assert.equal(text(w.byId("top-chip")), "", "the chip empty");
  const n = w.core.calls.length;
  await w.frame(30000);
  assert.equal(w.core.calls.length, n, "nothing asked without a mark");
  noErrors(w);
}
{
  // The Inspector toggle in the layout: i and the top bar's button (lit while it shows); hidden, the map takes its
  // room; kept per form in shared comet.insp.<form>, written only when it changes.
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor();
  assert(w.byId("comet-insp") && has(w.byId("top-insp"), "bg"), "shown at first, its button lit");
  const lit = JSON.stringify(w.byId("top-insp").ops.find(o => o[0] === "bg"));
  await w.hover("top-insp");
  assert(text(w.byId("comet-hint")).endsWith("click  hide it (the map takes its room)  i"), text(w.byId("comet-hint")));
  await w.hover("top-insp", false);
  w.h.sharedWrites = [];
  await w.key("i", { key_char: "i" });
  await w.frame();
  assert(!w.byId("comet-insp") && w.h.shared.get("comet.insp.layout")?.shown === false, "i hides it");
  assert(JSON.stringify(w.byId("top-insp").ops.find(o => o[0] === "bg")) !== lit, "its button no longer lit");
  const body = w.byId("comet-body");
  assert.equal(body.kidsResolved.length, 1, "the map alone in the body: it takes the Inspector's room");
  await w.click("top-insp");
  await w.frame();
  assert(w.byId("comet-insp") && w.h.shared.get("comet.insp.layout")?.shown === true, "the button shows it again");
  assert.deepEqual(w.h.sharedWrites.filter(x => x[0].startsWith("comet.insp")).map(x => x[1]), [{ shown: false }, { shown: true }], "written only when it changes");
  // Kept for the next copy of the form, the pane's apart.
  await w.key("i", { key_char: "i" });
  const w2 = await world({ pics: [FAM], claim: true, shared: { "comet.insp.layout": { shown: false } } });
  assert(!w2.byId("comet-insp"), "the next copy: hidden as it was left");
  noErrors(w2);
  // A pane's: hidden at first; a click shows it (written once, however many clicks), apart from the layout's.
  // ((U1) A pane under PANE_SIDE: its Inspector over the map.)
  const wp = await world({ pics: [FAM], props: { dock: "tok1" }, panes: B1P50(), focused: FOCUS, claim: false, slot: "p50", size: [710, 900], shared: { ...B1TOK(), "comet.insp.layout": { shown: false } } });
  assert(!wp.byId("comet-insp"), "a pane's hidden at first");
  wp.h.sharedWrites = [];
  await wp.click("file:src/b.rs");
  await wp.click("file:src/a.rs");
  assert(wp.byId("comet-insp") && wp.h.shared.get("comet.insp.layout")?.shown === false, "a click shows it, the layout's choice apart");
  assert.deepEqual(wp.h.sharedWrites.filter(x => x[0] === "comet.insp.pane").map(x => x[1]), [{ shown: true }], "written once");
  noErrors(wp);
}
{
  // "Dock where?" in the layout: under the dock button; first beside the terminal you came from, then each space with
  // its tabs (Herdr's names) and New tab. A tab of another space: a comet pane split right of one of its panes (a
  // terminal), recorded, then back to comet.back's layout and the keyboard to that terminal (pane.focus shows it).
  // (api's tab holds another mod's pane before its terminal: the terminal is the one split.)
  const panes = [...PANES(), { pane: "p69", terminal: null, mod: "notes", tab: "tb7", title: "notes", name: null, focused: false, zoomed: false },
    { pane: "p70", terminal: "t70", tab: "tb7", title: "zsh", name: null, focused: true, zoomed: false }];
  const w = await world({ spaces: [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }] }), API()],
    pics: [FAM], panes, focused: FOCUS, shared: { "comet.back": "ram" } });
  const m = w.monitor();
  await w.click("top-dock");
  assert.deepEqual(m.menu.items.map(x => [x.kind, x.label]), [["beside", "Beside the terminal you came from"], ["head", "rift"], ["tab", "1"], ["tab", "2"], ["new", "New tab"],
    ["head", "api"], ["tab", "server"], ["new", "New tab"]], "its items");
  const box = w.byId("comet-menu-dock");
  assert(box && box.ops.some(o => o[0] === "right") && box.ops.some(o => o[0] === "top" && o[1] > 0), "under the dock button");
  for (let i = 0; i < 4; i++) await w.key("j");
  assert.equal(m.menu.i, 6, "j skips the spaces' names: api › server");
  await w.hover("menu-6");
  assert(text(w.byId("hint-text")).startsWith("Move the monitor to api › server, beside one of its terminals"), text(w.byId("hint-text")));
  await w.hover("menu-6", false);
  w.h.ran.length = 0;
  await w.key("enter");
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.split", "p70"]], "split right of api's terminal");
  assert.deepEqual(w.h.ran[0].args.props, { dock: w.h.ran[0].args.props.dock, space: "sp2" }, "(PS) its props: the dock token and the space it goes to");
  await S.advance(60);
  const made = w.h.splits.at(-1);
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.split", "p70"], ["layout.switch", "ram"], ["pane.focus", "p70"]], "recorded, back, the keyboard to the terminal beside it");
  assert.deepEqual(w.h.shared.get("comet.panes")[w.h.ran[0].args.props.dock], { pane: made.pane, space: "sp2", beside: "p70" }, "(PS) recorded with the space it sits in");
  assert(made.tab === "tb7" && w.h.focused.pane === "p70" && w.h.focused.tab === "tb7", "the destination shown, its terminal has the keyboard");
  noErrors(w);
}
{
  // In a pane: the move. A new copy in the other tab, the keyboard to the terminal beside it, then the old pane closed
  // by its id. New tab: tab.new {space, mod: "comet", props: {dock}}, the keyboard to the new pane. A pane alone in its
  // space's only tab stays and says why.
  const panes = [...B1P50(), { pane: "p70", terminal: "t70", tab: "tb7", title: "zsh", name: null, focused: true, zoomed: false }];
  const w = await world({ spaces: [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }] }), API()],
    pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, slot: "p50", shared: B1TOK() });
  const m = w.monitor();
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.key("|", { key_char: "|" });
  assert(m.menu?.kind === "dock" && w.byId("comet-menu-dock"), "| in a pane: Dock where?");
  await w.click("top-dock");
  assert.equal(m.menu, null, "in a pane too, its button again closes it");
  await w.click("top-dock");
  assert(m.menu?.kind === "dock", "and opens it");
  await w.click("comet-hint");
  assert.equal(m.menu, null, "a press elsewhere (the hint line) closes it");
  await w.key("|", { key_char: "|" });
  m.menu.i = 3;
  w.h.ran.length = 0;
  await w.key("enter");
  await S.advance(60);
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane]), [["pane.split", "p9"], ["pane.focus", "p9"], ["pane.close", "p50"]], "split in tab 2, its terminal focused, the old pane closed by its id");
  assert(w.h.panes.some(p => p.mod === "comet" && p.tab === "tb2") && !w.h.panes.some(p => p.pane === "p50") && w.h.focused.pane === "p9", "moved; the keyboard with the terminal beside it");
  await S.closeCopy(w.root);
  // New tab in api.
  const w2 = await world({ spaces: [riftSpace(), API()], pics: [FAM], props: { dock: "tok1" }, panes: B1P50(), focused: FOCUS, claim: false, slot: "p50", shared: B1TOK() });
  const m2 = w2.monitor();
  w2.fire(w2.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w2.key("|", { key_char: "|" });
  m2.menu.i = m2.menu.items.findIndex(x => x.kind === "new" && x.space === "sp2");
  w2.h.ran.length = 0;
  await w2.key("enter");
  assert.deepEqual(w2.h.ran.map(x => x.name), ["tab.new"]);
  assert.deepEqual(w2.h.ran[0].args, { space: "sp2", mod: "comet", props: { dock: w2.h.ran[0].args.props.dock, space: "sp2" } }, "tab.new {space, mod, props: {dock, space}}");
  await S.advance(60);
  const nt = w2.h.newTabs.at(-1);
  assert.deepEqual(w2.h.ran.map(x => [x.name, x.args.pane]), [["tab.new", undefined], ["pane.focus", nt.pane], ["pane.close", "p50"]], "the new tab shown, the old pane closed");
  assert.deepEqual(w2.h.shared.get("comet.panes")[w2.h.ran[0].args.props.dock], { pane: nt.pane, space: "sp2", beside: null }, "(PS) recorded with the space it sits in");
  await S.closeCopy(w2.root);
  // Alone in its space's only tab: the new copy is made, the old one stays and says why.
  const w3 = await world({ spaces: [riftSpace(), API()], pics: [FAM], props: { dock: "tok1" }, claim: false, slot: "p50", shared: B1TOK(),
    panes: [{ pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false },
      { pane: "p70", terminal: "t70", tab: "tb7", title: "zsh", name: null, focused: true, zoomed: false }], focused: { ...FOCUS, pane: "p50", terminal: null } });
  const m3 = w3.monitor();
  w3.fire(w3.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w3.key("|", { key_char: "|" });
  m3.menu.i = m3.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb7");
  w3.h.ran.length = 0;
  await w3.key("enter");
  await S.advance(60);
  await w3.frame();
  assert.deepEqual(w3.h.ran.map(x => [x.name, x.args.pane]), [["pane.split", "p70"], ["pane.focus", "p70"]], "made there, the keyboard there, the old pane not closed");
  assert(text(w3.byId("hint-text")).includes("this pane stays, as it's alone in its space's only tab and closing it would close the space"), text(w3.byId("hint-text")));
  // The tab it's in already: says so.
  w3.fire(w3.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w3.key("|", { key_char: "|" });
  m3.menu.i = m3.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb1");
  w3.h.ran.length = 0;
  await w3.key("enter");
  assert(!w3.h.ran.length && text(w3.byId("hint-text")) === "The monitor is in rift › 1 already", text(w3.byId("hint-text")));
  noErrors(w3);
  pass("(B1) the mark, Dock where? and the Inspector toggle: @ and the chip list the spaces (j k, Esc, the marked one with comet's icon), Enter closes the old space (not one watched all the time), opens the new, then writes comet.mark, and the copy moves there (its place back, the old one's written, its picture asked); comet.mark from another copy moves the layout's copy, cleared shows the plain grid and asks nothing; i and the top bar's button hide and show the Inspector (the map takes its room), kept per form, written only when it changes; | in both forms opens Dock where? under the dock button (beside the terminal you came from, each space with its tabs, New tab): a tab gets a comet pane right of its terminal, the layout goes back and the keyboard goes to that terminal; in a pane the old pane then closes by its id, a new tab is tab.new {space, mod, props: {dock}}, a lone pane stays and says why, the tab it's in says so");
}

// ---- the keys' table (keys.js) and a space comet-core can't measure (part M2) ------------------------------
{
  // One table: every key runs its entry (spelled as typed, so < is "<" on a keyboard where it comes as shift-,),
  // and the hint line lists what the table says, per form.
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor();
  const ran = [];
  for (const [k, does] of Object.entries(m.does)) m.does[k] = cx => { ran.push(k); return does(cx); };
  const press = async (keystroke, key_char, modifiers) => w.key(keystroke, { key_char, modifiers });
  await press("shift-,", "<", { shift: true });
  await press("shift-.", ">", { shift: true });
  await press("shift-\\", "|", { shift: true });
  assert.deepEqual(ran, ["fewer", "more", "dockMenu"], "<, > and | by the character typed");
  await press("escape");
  ran.length = 0;
  ran.length = 0;
  for (const [ks, ch] of [["j"], ["k"], ["down"], ["up"], ["]"], ["["], ["l"], ["h"], ["right"], ["left"], ["enter", "\n"], ["o"], ["escape"]]) await press(ks, ch ?? (ks.length === 1 ? ks : undefined));
  assert.deepEqual(ran, ["next", "prev", "next", "prev", "circleNext", "circlePrev", "into", "up", "into", "up", "open", "open", "escape"]);
  ran.length = 0;
  // The owner's keys (contract ~20:20) as Herdr reports them on the Mac and on Linux (GPUI parse_keystroke,
  // keystroke_from_xkb): a ⇧ letter as the key with ⇧ held, with its character or without one; ! and , as their
  // characters, or as keystrokes of their own (GPUI drops the ⇧ there); Caps Lock's Q (no ⇧) is q.
  for (const [ks, ch, mods] of [["shift-w", "W", { shift: true }], ["shift-w", undefined, { shift: true }], ["!", "!"], ["!", undefined], [",", ","], [",", undefined],
    ["q", "q"], ["q", "Q"]]) await press(ks, ch, mods);
  assert.deepEqual(ran, ["watch", "watch", "alert", "alert", "settings", "settings", "back", "back"], `W, ! and , typed or shifted; q back, Caps Lock or not: ${ran}`);
  // (W's words on the hint line go after their 6 s.)
  await S.advance(6500);
  await w.frame();
  ran.length = 0;
  await press("shift-q", undefined, { shift: true });
  assert.deepEqual(ran, ["close"], "Q without its character: close");
  ran.length = 0;
  await press("i", "i");
  assert.deepEqual(ran, ["inspector"], "(B1) i in both forms");
  await press("i", "i");
  ran.length = 0;
  const r = await press("cmd-j", "j", { platform: true });
  assert(!r.stopped && !ran.length, "chords with ⌘ go on to Herdr");
  ran.length = 0;
  const r2 = await press("shift-q", "Q", { shift: true });
  assert(r2.stopped && ran.join() === "close", "Q closes");
  // The hint line's keys: the table's, the layout's and a pane's.
  const { barKeys, KEYS } = w.mod.keys;
  // (B1) i, | and @ in both forms. (The comets pass, B2: f the search bar and { } the comet count listed; e and A named
  // by the chips' and the whole-space button's words.)
  // (The merge: i and | give way on the hint line, their top-bar buttons naming them; @ stays.)
  for (const form of ["layout", "pane"]) assert.deepEqual(barKeys(form).map(x => x[0]), ["j k", "l h", "g s", "[ ]", "< >", "f", "{ }", "+ -", "0", "\u23ce", "@", "q", "Q", "W", ",", "!", "esc"], form);
  for (const x of KEYS) assert(m.does[x.does], `${x.does}: an action the monitor has`);
  noErrors(w);
  // (Q above cleared the mark: a monitor with one lists them.)
  const w2 = await world({ pics: [FAM], claim: true });
  assert(text(w2.byId("comet-hint")).includes("< >nesting") && text(w2.byId("comet-hint")).includes("@mark"), `the hint line lists them: ${text(w2.byId("comet-hint"))}`);
  noErrors(w2);
}
{
  // A space whose folder is the home folder (comet-core: space.depth null, every folder in it folded and not
  // counted): the nesting starts at 1; each > opens a level more (--unfold, a level at a time) while a level
  // brings more folders; the home's guarded folders (Desktop, Documents, ...) stay folded until entered.
  const H = { seq: 3, at: FAM.at, space: { id: "home", name: "~", folder: "/Users/owner", always: false, agents: [] }, files: [
    { path: ".git", folder: true, folded: true, count: null, cells: [] },
    { path: "Desktop", folder: true, folded: true, count: null, cells: [] },
    { path: "Projects", folder: true, folded: true, count: null, cells: [] },
    { path: "notes", folder: true, folded: true, count: null, cells: [] },
    { path: ".zshrc", did: "read", last: FAM.at - 1000, score: 1 },
  ], outside: [], procs: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  const w = await world({ spaces: [riftSpace({ id: "home", name: "~", folder: "/Users/owner" })], pics: [H] });
  w.core.depth.home = null;
  w.core.inside.Projects = [{ path: "Projects/comet", folder: true, folded: true, count: null, cells: [] }, { path: "Projects/x.md" }];
  w.core.inside.notes = [{ path: "notes/a.md" }];
  w.core.inside["Projects/comet"] = [{ path: "Projects/comet/README.md" }];
  const m = w.monitor(), card = p => m.L.cards.find(c => c.path === p);
  w.core.push({ ...H, seq: 4 });
  await w.frame();
  await w.frame();
  assert(m.pic.space.depth === null && m.nav.nestNow() === 1, "depth not known: 1 level");
  assert.deepEqual(w.core.unfolds.at(-1), ["Projects", "notes"], "1 level: the home's folders asked for with their files, not Desktop nor .git");
  assert(card("Projects").kind === "card" && card("notes").kind === "card" && card("Desktop").kind === "folded", "Desktop stays folded (macOS guards it)");
  assert(card("Projects/comet").kind === "folded", "the next level a field of dots");
  await w.key(">", { key_char: ">" });
  await w.frame();
  assert(m.nav.nestNow() === 2 && w.core.unfolds.at(-1).includes("Projects/comet") && card("Projects/comet").kind === "card", "> opens a level more");
  await w.key(">", { key_char: ">" });
  assert(m.nav.nestNow() === 2 && text(w.byId("hint-text")).startsWith("2 levels of boxes: as deep as the folders in ~ go"), "no more folders: > says so");
  await w.click("dir:Desktop");
  assert(m.nav.folder === "Desktop" && w.core.unfolds.at(-1)[0] === "Desktop", "entering Desktop opens it (macOS may ask the owner then)");
  noErrors(w);
  pass("the keys' table: every key runs its entry, spelled as typed (< > | from their characters, whatever shift does), ⌘ chords left to Herdr, i only in a pane; the hint line lists the table's keys per form; a home space (space.depth null): the nesting starts at 1, > opens a level at a time while there are more folders, the guarded folders stay folded until entered");
}

// ---- what's drawn over the canvas (the merge): a pane's Inspector, the corner controls ----------------------------
{
  // Herdr hands the pointer to every part under it (no mod part blocks those behind: GPUI's hitboxes are all
  // "normal" in mods), and a pane passes its presses on (Herdr focuses the pane). So over a pane's Inspector and over
  // the corner controls the canvas finds no map part, starts no drag, picks and clears nothing, and leaves the wheel
  // to the Inspector.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  // ((U1) A pane under PANE_SIDE: its Inspector over the map, dragged to its least so the map keeps room.)
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [710, 900],
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, "comet.insp.pane": { w: 260 } }, view: "fit" });
  const m = w.monitor(), cv = m.canvas;
  await w.click("file:src/a.rs");
  assert(m.sel === "file:src/a.rs" && w.byId("comet-insp"), "a click: picked, the Inspector over the map");
  // The corner controls share what the Inspector leaves of the map: the zoom control moves to its left (a click on the
  // Inspector would reach a control under it), and they go where it leaves too little.
  {
    const iw0 = m.paneInspW(), z0 = w.byId("map-zoom");
    assert(z0 && opv(z0, "right") >= iw0 && cv.corners().zoom, `the zoom control left of the Inspector (right ${opv(z0, "right")}, the Inspector ${iw0} wide)`);
    const room = cv.w - iw0, { corners } = w.mod.canvas, { nestWidths } = w.mod.draw;
    assert.deepEqual(cv.corners(), corners(room, cv.h, nestWidths(m.nav.nestNow())), "planned for what the Inspector leaves");
    // (A press on the control where it's drawn now: no drag of the map from it.)
    const cp = { x: cv.w - iw0 - 15 * U - 6, y: cv.h - 15 * U - 6 };
    w.fire(w.canvasNode(), "on_mouse_down:left", w.canvasEvent(cp, { button: "left", click_count: 1 }));
    assert(!cv.drag && cv.hit(cp) === null, "a press on the moved control: no drag, no map part");
    w.fire(w.canvasNode(), "on_click", { click_count: 1, modifiers: {} });
    await w.frame();
  }
  // A spot on the map under the Inspector: a map part there, and the Inspector over it.
  const iw = m.paneInspW(), parts = w.parts();
  const under = parts.map(q => ({ q, p: { x: Math.max(q.x + 2, cv.w - iw + 4), y: q.y + q.h / 2 } })).find(({ q, p }) => p.x < q.x + q.w && p.x > cv.w - iw && w.topAt(p, parts) === q.id && p.y < cv.h - 80);
  assert(under, "(a map part under the Inspector)");
  const v0 = { ...cv.v };
  await w.pointAt(under.p);
  assert(cv.hit(under.p) === null && !cv.hot, `over the Inspector: no map part (${under.q.id} is under it)`);
  w.fire(w.canvasNode(), "on_mouse_down:left", w.canvasEvent(under.p, { button: "left", click_count: 1 }));
  await w.frame();
  assert(!cv.drag, "a press there starts no drag");
  w.fire(w.canvasNode(), "on_window_mouse_move", w.canvasEvent({ x: under.p.x - 60, y: under.p.y - 40 }, { pressed_button: "left" }));
  w.fire(w.canvasNode(), "on_click", { click_count: 1, modifiers: {} });
  await w.frame();
  assert(m.sel === "file:src/a.rs" && w.byId("comet-insp") && cv.v.x === v0.x && cv.v.y === v0.y, "its click clears nothing, and nothing moved");
  {
    const ev = w.canvasEvent(under.p, { delta: { x: 0, y: -80 }, touch_phase: "moved", modifiers: {} });
    w.h.stopped = false;
    w.fire(w.canvasNode(), "on_scroll_wheel", ev);
    await w.frame();
    assert(cv.v.y === v0.y && !w.h.stopped, "the wheel over the Inspector: left to it (the map doesn't move)");
    w.fire(w.canvasNode(), "on_pinch", w.canvasEvent(under.p, { delta: 0.2, touch_phase: "moved", modifiers: {} }));
    await w.frame();
    assert(cv.v.z === v0.z, "nor does a pinch there zoom it");
  }
  // Hidden (Esc), the controls are back at the map's right edge.
  await w.key("escape");
  assert(!w.byId("comet-insp") && opv(w.byId("map-zoom"), "right") < 20 * U, "the Inspector hidden: the zoom control at the right edge again");
  // The nesting control's spot, with a box moved under it: no map part, no drag from a press there.
  const plan = cv.corners();
  assert(plan.nest, "(the nesting control drawn)");
  {
    // (A box whose middle no comet's head or name pill covers.)
    const clear = x => { const mx = x.x + x.w / 2, my = x.y + x.h / 2; return !m.L.circles.some(c => Math.hypot(c.x - mx, c.y - my) < 40 * U || (c.name && mx >= c.name.x - 4 && mx <= c.name.x + c.name.w + 4 && my >= c.name.y - 4 && my <= c.name.y + c.name.h + 4)); };
    const np = { x: w.mod.look.NEST_IN + 6, y: cv.h - w.mod.look.NEST_IN - 6 }, b = m.L.order.find(x => x.id.startsWith("file:") && clear(x)), z = cv.v.z;
    await setView(w, { x: b.x + b.w / 2 - np.x / z, y: b.y + b.h / 2 - np.y / z, z });
    assert.equal(w.topAt(np), b.id, `(${b.id} under the nesting control)`);
    assert(cv.hit(np) === null, "over the nesting control: no map part");
    w.fire(w.canvasNode(), "on_mouse_down:left", w.canvasEvent(np, { button: "left", click_count: 1 }));
    assert(!cv.drag, "and a press there starts no drag");
  }
  noErrors(w);
  // A pane the Inspector covers whole: no corner control under it.
  {
    const narrow = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [420, 900],
      shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } }, view: "fit" });
    const nm = narrow.monitor();
    await narrow.click("file:src/a.rs");
    assert(narrow.byId("comet-insp") && nm.paneInspW() >= nm.canvas.w - 0.5 && !narrow.byId("map-zoom") && !narrow.byId("comet-nest"),
      "a pane the Inspector covers whole: no corner control under it");
    noErrors(narrow);
  }
  pass("what's over the canvas: over a pane's Inspector and the corner controls the canvas finds no map part, starts no drag, picks and clears nothing, and leaves the wheel to the Inspector; the corner controls share what the Inspector leaves (the zoom control moves to its left, none where it covers the map whole) (Herdr hands the pointer to every part under it, and a pane passes its presses on)");
}

// ---- the merge's canvas rules: Fit kept while the view is untouched; a closed monitor's view stays forgotten ----
{
  // Fitted by the canvas (no view kept), the view follows the map's size: a resize, a bigger map. Moved or zoomed by
  // the owner, it stays as he left it; his Fit (0) fits it again, and keeps it fitted.
  const w = await world({ pics: [FAM], view: "fit", claim: true });
  const m = w.monitor(), cv = m.canvas, { fitView } = w.mod.canvas;
  // ((FP1) In the free part beside the floating Inspector: canvas.js fitIn.)
  const fits = what => { const f = cv.fitIn(m.L); assert(near(cv.v.z, f.z, 1e-9) && near(cv.v.x, f.x, 1e-6) && near(cv.v.y, f.y, 1e-6), `${what}: fitted (${cv.v.z} vs ${f.z})`); };
  fits("the first map");
  await w.resize(2000, 1300);
  fits("a resize");
  const more = n => { const p = JSON.parse(JSON.stringify(FAM)); p.seq = FAM.seq + n; p.files.push({ path: "extra", folder: true }, ...Array.from({ length: 6 * n }, (_, i) => ({ path: `extra/f${String(i).padStart(3, "0")}.rs` }))); return p; };
  const h0 = m.L.h;
  w.core.push(more(10));
  await w.frame();
  await w.frame();
  assert(m.L.h > h0, "(a bigger map)");
  fits("a bigger map");
  await wheelAt(w, { x: 200, y: 200 }, { x: 0, y: -60 });
  const kept = { ...cv.v };
  w.core.push(more(20));
  await w.frame();
  await w.frame();
  assert(cv.v.z === kept.z && cv.v.y === kept.y, "moved by the owner: a bigger map leaves the view be");
  await w.resize(1900, 1250);
  assert(cv.v.z === kept.z, "and so does a resize");
  await w.key("0", { key_char: "0" });
  fits("0");
  w.core.push(more(30));
  await w.frame();
  await w.frame();
  fits("after 0, a bigger map");
  noErrors(w);
}
{
  // Q, then the copy ends: the view's keys stay removed (the settling's timer and the copy's end write nothing).
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor(), key = `comet.view.${RIFT}.layout`;
  await setView(w, { x: 40, y: 40, z: 0.8 });
  await w.frame(600);
  assert.deepEqual(w.h.shared.get(key), { x: 40, y: 40, z: 0.8 }, "(the view kept)");
  await setView(w, { x: 60, y: 60, z: 0.9 });
  await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  await w.frame(600);
  await S.closeCopy(w.root);
  assert.equal(w.h.shared.get(key), null, "Q: the view forgotten, the copy's end writes nothing over it");
  // A pane whose monitor was closed elsewhere: its own view forgotten too, before its copy ends.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  // ((PS) No mark: no other view shows rift, so the pane's Q closes it in the engine.)
  const wp = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [900, 900],
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, "comet.mark": null } });
  const pk = `comet.view.${RIFT}.pane`;
  await setView(wp, { x: 30, y: 30, z: 0.7 });
  await wp.frame(600);
  assert.deepEqual(wp.h.shared.get(pk), { x: 30, y: 30, z: 0.7 }, "(the pane's view kept)");
  await setView(wp, { x: 50, y: 50, z: 0.75 });
  // (B1: a pane no longer closes itself when comet.open leaves its space out; Q in it closes the monitor.)
  wp.fire(wp.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await wp.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  await wp.frame(1);
  await wp.frame(600);
  assert(wp.monitor().nav.done, "(Q in the pane: closed)");
  await S.closeCopy(wp.root);
  assert.equal(wp.h.shared.get(pk), null, "Q in a pane: its view forgotten, its copy's end writes nothing");
  noErrors(wp);
}
{
  // A part of the zoom control under the pointer that a narrower map takes away (its figure) lets go of its words.
  // ((FP1) The Inspector folded: the canvas's own corner.)
  const w = await world({ pics: [FAM], claim: true, shared: { "comet.insp.layout": { shown: false } } });
  const m = w.monitor();
  w.fire(w.canvasNode(), "on_size_change", { width: 500, height: 600 });
  w.fire(w.byId("comet-map"), "on_size_change", { width: 500, height: 600 });
  await w.frame();
  await w.hover("zoom-level");
  assert(text(w.byId("hint-text")).startsWith("The map is at"), text(w.byId("hint-text")));
  w.fire(w.canvasNode(), "on_size_change", { width: 320, height: 600 });
  w.fire(w.byId("comet-map"), "on_size_change", { width: 320, height: 600 });
  await w.frame();
  assert(!w.byId("zoom-level") && !text(w.byId("comet-hint")).startsWith("The map is at"), `the figure gone, its words too: ${text(w.byId("comet-hint"))}`);
  // A part still drawn keeps its words over a new picture: + and the nesting's figure.
  await w.hover("zoom-in");
  w.core.push({ ...FAM, seq: FAM.seq + 40 });
  await w.frame();
  assert(text(w.byId("hint-text")).startsWith("Zoom in"), `+ under the pointer through a picture: ${text(w.byId("hint-text"))}`);
  await w.hover("zoom-in", false);
  w.fire(w.canvasNode(), "on_size_change", { width: 600, height: 600 });
  w.fire(w.byId("comet-map"), "on_size_change", { width: 600, height: 600 });
  await w.frame();
  await w.hover("nest-value");
  assert(text(w.byId("hint-text")).startsWith("Nesting:"), text(w.byId("hint-text")));
  w.fire(w.canvasNode(), "on_size_change", { width: 290, height: 600 });
  w.fire(w.byId("comet-map"), "on_size_change", { width: 290, height: 600 });
  await w.frame();
  assert(!w.byId("nest-value") && !text(w.byId("comet-hint")).startsWith("Nesting:"), `the nesting's figure gone, its words too: ${text(w.byId("comet-hint"))}`);
  noErrors(w);
}
{
  // The strip nests its boxes (a box's hover inside the strip's): in GPUI's order (hover listeners run child first,
  // parent last) the box speaks, not the strip. And the strip's room: a window just tall enough for it lays the map
  // out again with it, though the canvas keeps about its shape.
  const w = await world({ pics: [FAM], claim: true, size: [1800, 450] });
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go("src", null, cx));
  await w.frame();
  assert(!m.L.strip, "450 px tall: no room for the strip");
  await w.resize(1800, 470);
  assert(m.L.strip && w.byId("strip"), "470 px: the strip");
  const box = m.L.strip.items[0];
  await w.moveTo([box.id, "strip"]);
  assert(text(w.byId("hint-text")).startsWith(box.path), `the box under the pointer speaks, not the strip: ${text(w.byId("hint-text"))}`);
  noErrors(w);
  pass("the merge's canvas rules: fitted by the canvas, the view follows a resize and a bigger map until the owner moves or zooms it (his 0 fits it again and keeps it fitted); Q's forgotten view, and a pane's closed elsewhere, stay forgotten past the copy's end; a control's part taken away lets go of its words");
}

// ---- the owner's keys (contract.md ~20:20): q back without closing, Q closes, W, !, , and o -------------------
{
  // q in the monitor's own layout goes back (to RAM, as ^b M and ← RAM), closing nothing; its words say so.
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor();
  await w.hover("top-close");
  assert(text(w.byId("hint-text")).endsWith("\u2190 CATALYST and q keep it") && text(w.byId("comet-hint")).endsWith("click  close it  Q"), text(w.byId("comet-hint")));
  await w.hover("top-close", false);
  w.h.ran.length = 0;
  const r = await w.key("q", { key_char: "q" });
  assert(r.stopped && w.h.ran.some(x => x.name === "layout.switch" && x.args.name === "ram"), "q: back to RAM");
  assert(!w.core.calls.some(c => c[0] === "close") && !m.nav.done, "q closes nothing");
  // o opens the pick as Enter does: a file in $EDITOR, a folder entered.
  S.call(w.root, "event", cx => m.select("file:src/a.rs", cx));
  w.h.ran.length = 0;
  await w.key("o", { key_char: "o" });
  assert(w.h.ran.find(x => x.name === "tab.new")?.args.argv.at(-1).endsWith("/src/a.rs"), "o on a file: in $EDITOR");
  S.call(w.root, "event", cx => m.select("dir:src", cx));
  await w.key("o", { key_char: "o" });
  assert.equal(m.nav.folder, "src", "o on a folder: entered");
  // ! the newest alert, , the settings, W the mark; the words of their parts name them.
  await w.key("!", { key_char: "!" });
  assert.equal(m.sel, "out:~/.ssh/id_ed25519", "! picks the newest alert's file");
  w.h.overlays.length = 0;
  await w.key(",", { key_char: "," });
  assert.equal(w.h.overlays.at(-1)?.props?.role, "settings", ", opens comet's settings");
  // . the eye beside the nesting control (the fix pass: its own section has the rule): on, then off again.
  const dot = await w.key(".", { key_char: "." });
  assert(dot.stopped && m.nav.all === true && !w.h.ran.some(x => x.name === "layout.switch") && m.state === "ok", ". switches the eye on");
  await w.key(".", { key_char: "." });
  assert(m.nav.all === false, ". again: off");
  // Q closes it: comet-core close, the mark cleared; the layout stays (B1).
  w.h.ran.length = 0;
  await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  assert(w.core.calls.some(c => c[0] === "close") && !w.h.ran.some(x => x.name === "layout.switch") && w.h.shared.get("comet.mark") === null, "Q: closed, the mark cleared, the layout stays");
  noErrors(w);
}
{
  // q in a pane gives the keyboard back to the terminal it's beside (as Esc with nothing left to clear), whatever
  // is picked, closing nothing; Q closes the monitor from a pane too.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [700, 900],
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  const m = w.monitor();
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  S.call(w.root, "event", cx => m.select("file:src/a.rs", cx));
  await w.frame();
  w.h.ran.length = 0;
  await w.key("q", { key_char: "q" });
  assert(w.h.ran.some(x => x.name === "pane.focus" && x.args.pane === "p1"), `q in a pane: the keyboard to the terminal beside it (${w.h.ran.map(x => x.name)})`);
  assert(m.sel === "file:src/a.rs" && !w.core.calls.some(c => c[0] === "close"), "the pick kept, nothing closed");
  assert(w.mod.keys.barKeys("pane").some(([k, what]) => k === "q" && what === "back"), "a pane's hint line lists q back (where there's room)");
  await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  await w.frame();
  assert(w.h.paneClosed?.some(x => x.pane === "p50") && !w.core.calls.some(c => c[0] === "close"), "(PS) Q in a pane: that pane closed (the mark still shows its space)");
  noErrors(w);
  pass("the owner's keys (contract ~20:20): q goes back without closing (the layout's to RAM, a pane's keyboard to its terminal), Q closes in both forms, o opens the pick as Enter does, ! the newest alert, , the settings, W the mark; the hint words name them");
}

// ---- part M2's review: what Herdr does that the first checks didn't model ----------------------------------
{
  // A press in a pane goes on to Herdr's wrapper around the mod pane, which makes it the focused pane (so ^b x and
  // Herdr's other pane keys then act on it, not the terminal beside it); in the layout the press stops at the
  // monitor (its block drags the window).
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, slot: "p50",
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  for (const id of ["file:src/b.rs", "dir:src", "map-scroll", "comet-hint", "top-gear", "nest-more"]) {
    w.h.focused = { ...FOCUS };
    w.bubble(w.byId(id), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    assert.equal(w.h.focused.pane, "p50", `a press on ${id} reaches Herdr's pane wrapper: the comet pane focused`);
  }
  assert(w.monitor().kb.is_focused(), "and the monitor has the keyboard");
  noErrors(w);
}
{
  // Q in the layout: serve answers the next waiting for the space (space.open false) before close's own answer;
  // the copy closing it doesn't open it again.
  const w = await world({ pics: [FAM], claim: true });
  const before = w.core.calls.length;
  await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  await w.frame(30000);
  assert(!w.core.calls.slice(before).some(c => c[0] === "open") && !w.core.open.has(RIFT), `closed, not opened again: ${w.core.calls.slice(before).map(c => c[0])}`);
  noErrors(w);
}
{
  // A comet pane alone in its space's only tab (its terminal gone): closing it would close the space (Herdr asks
  // "Close space?"), so it stays, saying the monitor is closed. Alone in a tab of a space with other tabs: its tab
  // goes with it.
  for (const [tabs, closes] of [[[{ id: "tb1", index: 1, name: "1", active: true }], false],
    [[{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }], true]]) {
    const panes = [{ pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false }];
    const w = await world({ spaces: [riftSpace({ tabs })], pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: { ...FOCUS, pane: "p50" }, claim: false,
      shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
    // (B1: Q in the pane closes the monitor; its space closed elsewhere opens it again while marked.)
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
    await w.frame(10);
    await w.frame();
    assert.equal(Boolean(w.h.paneClosed?.length), closes, `${tabs.length} tab(s): ${closes ? "closed" : "left"}`);
    if (!closes) {
      // (Its own words: comet docked it, so "wasn't put here by comet" would be wrong; it stays for its space.)
      assert.equal(w.monitor().state, "lone", "the lone pane's own state");
      assert.equal(text(w.byId("map-notice")), "This monitor is closedThis pane is its space's only pane: close it with Herdr's own pane close.");
      const hint = text(w.byId("comet-hint"));
      assert(hint.includes("closing it would close the space") && !hint.includes("wasn't put here by comet"), `the lone pane's hint: ${hint}`);
    }
    noErrors(w);
  }
}
{
  // The nesting opens only what comet-core folds for being deep (and small): a folder of 120 files and a small
  // one git ignores, inside the nesting, stay fields of dots (entering one opens it).
  const D = deep();
  D.files.splice(D.files.findIndex(f => f.path === "assets"), 0, { path: "app/fixtures", folder: true, folded: true, count: 120, cells: new Array(120).fill(0) },
    { path: "app/dist", folder: true, folded: true, count: 25, cells: new Array(25).fill(0) });
  D.files.sort((a, b) => a.path < b.path ? -1 : 1);
  const w = await world({ spaces: [riftSpace({ id: D.space.id, name: "web", folder: "/Users/owner/web" })], pics: [D] });
  const m = w.monitor();
  await w.frame();
  assert(!w.core.unfolds.some(u => u.includes("app/fixtures") || u.includes("app/dist")), "not asked for with their files");
  assert(m.L.cards.find(c => c.path === "app/fixtures").kind === "folded" && m.L.cards.find(c => c.path === "app/dist").kind === "folded", "fields of dots");
  noErrors(w);
}
{
  // The g chord: a press ends it, and the part under the pointer speaks over it.
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor();
  await w.key("g", { key_char: "g" });
  await w.hover("file:src/b.rs");
  assert(text(w.byId("hint-text")).startsWith("src/b.rs"), "a hovered part's words over the chord's");
  await w.hover("file:src/b.rs", false);
  assert(text(w.byId("hint-text")).startsWith("g, then s:"), "the chord's words when nothing's hovered");
  await w.click("file:src/b.rs");
  assert(!m.nav.chord && m.sel === "file:src/b.rs", "a click ends it");
  await w.key("j");
  assert.notEqual(m.sel, "file:src/b.rs", "and the next j moves");
  noErrors(w);
}
{
  // A short pane: the strip "elsewhere" isn't drawn (no room), nor the nesting's control in a tiny map; nothing
  // runs past the map's area (clipped). A narrow pane's top bar lets its least needed buttons go (the keys stay).
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [700, 260],
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go("src", null, cx));
  await w.frame();
  assert(!m.L.strip && w.byId("comet-strip-none"), "260 px: no room for the strip");
  for (const id of ["comet-map", "comet-mapcol", "comet-body", "comet-top"]) assert(has(w.byId(id), "overflow_hidden"), `${id} clips`);
  w.fire(w.byId("comet-map"), "on_size_change", { width: 680, height: 60 });
  await w.frame();
  assert(!w.byId("comet-nest") && w.byId("comet-nest-none"), "a map 60 px tall: no nesting control");
  await w.resize(700, 900);
  assert(m.L.strip && w.byId("strip"), "tall again: the strip");
  w.fire(w.byId("comet-map"), "on_size_change", { width: 680, height: 600 });
  await w.frame();
  assert(w.byId("comet-nest"), "and the control");
  assert(m.L.strip.items.length >= 2, `a pane's strip: narrower boxes, so some fit (${m.L.strip.items.length})`);
  // (The merge's one order: the mark chip, the alerts and the ✕ always stay; the rest give way so nothing runs past
  // the bar's right edge.)
  const used = () => { const top = w.byId("comet-top"), kids = top.kidsResolved.filter(k => typeof k !== "string");
    return kids.reduce((a, k) => a + (opv(k, "w") ?? opv(k, "min_w") ?? 0), 0) + (opv(top, "gap") ?? 0) * (kids.length - 1); };
  for (const W of [420, 340]) {
    await w.resize(W, 900);
    const ids = w.ids(x => x.startsWith("top-"));
    assert(ids.includes("top-chip") && ids.includes("top-close") && ids.includes("top-alerts"), `${W} px: the chip, the alerts and the ✕ stay (${ids})`);
    assert(used() <= W + 1e-6, `${W} px: nothing past the bar's right edge (${used()})`);
  }
  // (A2b) Tracking: its chip stays beside the mark's, its room kept first, nothing past the right edge.
  S.setShared("comet.track", { space: RIFT, terminal: "t1", label: "&1 kiro cargo test --workspace", at: 3 });
  for (const W of [420, 340]) {
    await w.resize(W, 900);
    const ids = w.ids(x => x.startsWith("top-"));
    assert(ids.includes("top-chip") && ids.includes("top-track") && ids.includes("top-track-x") && ids.includes("top-close") && ids.includes("top-alerts"), `${W} px, tracking: the chips, the alerts and the ✕ stay (${ids})`);
    assert(used() <= W + 1e-6, `${W} px, tracking: nothing past the bar's right edge (${used()}: ${w.byId("comet-top").kidsResolved.filter(k => typeof k !== "string").map(k => `${S.idOf(k) ?? k.kind}=${Math.round(opv(k, "w") ?? opv(k, "min_w") ?? 0)}`)})`);
  }
  // (Merge 3) Follow's crosshair (A2c) in the same order, with and without the tracking chip (A2b), follow on and off:
  // a pane's buttons go missed's count, ⤢, the gear, the pin, the crosshair, the Inspector's, the dock's (the
  // crosshair after the pin, as follow built it); the search field, the kind chips and the whole-space button have
  // gone before any of them; the crosshair, while it shows, lit only while following.
  const ORDER = ["top-missed", "top-expand", "top-gear", "top-look", "top-mark", "top-follow", "top-insp", "top-dock"];
  const bgOf = () => JSON.stringify(w.byId("top-follow")?.ops.find(o => o[0] === "bg")), bgs = {};
  for (const follow of [false, true]) for (const track of [false, true]) {
    if (m.canvas.followOn !== follow) { S.call(w.root, "event", cx => m.canvas.setFollow(follow, cx)); await w.frame(); }
    S.setShared("comet.track", track ? { space: RIFT, terminal: "t1", label: "&1 kiro cargo test --workspace", at: 3 } : null);
    for (const W of [420, 340]) {
      await w.resize(W, 900);
      const ids = w.ids(x => x.startsWith("top-")), say = `${W} px, follow ${follow ? "on" : "off"}${track ? ", tracking" : ""}`;
      assert(["top-chip", "top-alerts", "top-close", ...(track ? ["top-track", "top-track-x"] : [])].every(x => ids.includes(x)), `${say}: the chips, the alerts and the ✕ stay (${ids})`);
      assert(used() <= W + 1e-6, `${say}: nothing past the bar's right edge (${used()})`);
      const kept = ORDER.filter(x => ids.includes(x)), gone = ORDER.length - kept.length;
      assert.deepEqual(kept, ORDER.slice(gone), `${say}: a pane's buttons go in one order, the crosshair after the pin (${ids})`);
      assert(!gone || !ids.some(x => x === "top-find-text" || x === "top-whole" || x.startsWith("top-kind:")), `${say}: the filters gave way first (${ids})`);
      if (ids.includes("top-follow")) (bgs[follow] ??= new Set()).add(bgOf());
    }
  }
  assert(bgs.false?.size === 1 && bgs.true?.size === 1 && ![...bgs.true].some(b => bgs.false.has(b)), `the crosshair lit only while following (${JSON.stringify(Object.fromEntries(Object.entries(bgs).map(([k, v]) => [k, [...v]])))})`);
  S.call(w.root, "event", cx => m.canvas.setFollow(false, cx));
  await w.frame();
  // (Merge 4) Tracking in a pane under about 330 px: the tracking chip goes to its icon (a terminal: what's tracked)
  // and its ✕, so the bar never runs past its right edge; at 340 px it keeps its words. The chip's words on the hint
  // line as the pointer is on it; its ✕ still stops tracking.
  S.setShared("comet.track", { space: RIFT, terminal: "t1", label: "&1 kiro cargo test --workspace", at: 3 });
  const chipIcon = () => { const t = w.tree(), c = w.byId("top-track", t), x = w.byId("top-track-x", t);
    return t.all.find(n => n.kind === "svg" && w.ancestors(n, t).includes(c) && !w.ancestors(n, t).includes(x)) ?? null; };
  for (const [W, small] of [[340, false], [320, true], [300, true]]) {
    await w.resize(W, 900);
    const ids = w.ids(x => x.startsWith("top-")), say = `${W} px, tracking`, words = text(w.byId("top-track"));
    assert(["top-chip", "top-track", "top-track-x", "top-alerts", "top-close"].every(x => ids.includes(x)), `${say}: the chips, the alerts and the ✕ stay (${ids})`);
    assert(used() <= W + 1e-6, `${say}: nothing past the bar's right edge (${used()}: ${w.byId("comet-top").kidsResolved.filter(k => typeof k !== "string").map(k => `${S.idOf(k) ?? k.kind}=${Math.round(opv(k, "w") ?? opv(k, "min_w") ?? 0)}`)})`);
    if (small) assert(opv(chipIcon(), "src") === "mods/comet/icons/terminal.svg" && words === "", `${say}: the tracking chip at its icon and ✕ (${JSON.stringify(words)})`);
    else assert(!chipIcon() && words.startsWith("tracking"), `${say}: the tracking chip keeps its words (${JSON.stringify(words)})`);
  }
  // (A search kept: (merge 5) in a pane its lit magnifier, counted before a pane's buttons go; the chip keeps its words
  // while a pane's buttons can still give way, nothing past the bar's edge.)
  S.call(w.root, "event", cx => { m.filters.find = "cargo"; m.filters.good = "cargo"; m.filters.changed(null, cx); });
  await w.resize(600, 900);
  assert(!chipIcon() && text(w.byId("top-track")).startsWith("tracking") && w.byId("top-dock") && used() <= 600 + 1e-6, `600 px, a search kept: the tracking chip keeps its words, a pane's buttons not all gone, nothing past the edge (${used()}: ${w.ids(x => x.startsWith("top-"))})`);
  S.call(w.root, "event", cx => { m.filters.find = ""; m.filters.good = ""; m.filters.changed(null, cx); });
  await w.resize(300, 900);
  await w.resize(300, 900);
  await w.hover("top-track");
  assert(text(w.byId("comet-hint")).startsWith("Tracking &1 kiro"), `the icon's words on the hint line (cut to the pane): ${text(w.byId("comet-hint"))}`);
  await w.hover("top-track", false);
  await w.click("top-track-x");
  await w.frame(10);
  assert(w.h.shared.get("comet.track") === null && !w.byId("top-track"), "its ✕ stops tracking");
  S.setShared("comet.track", null);
  await w.resize(260, 900);
  const ids = w.ids(x => x.startsWith("top-"));
  assert(ids.includes("top-close") && ids.includes("top-alerts") && ids.includes("top-chip") && !ids.includes("top-expand") && !ids.includes("top-missed"), `260 px: ${ids}`);
  noErrors(w);
}
{
  // Folder after folder: each change asks at once (the call waiting left aside) with a 2 s wait for a while, so a
  // call left aside lets go of its serve connection soon; never more than 3 in flight at once.
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor();
  let most = 0;
  const watch = () => { most = Math.max(most, m.asks); };
  const n0 = nextsOf(w).length;
  for (let i = 0; i < 6; i++) { S.call(w.root, "event", cx => m.nav.go(i % 2 ? "" : "src", null, cx)); await w.frame(); watch(); }
  assert(most <= 3, `at most 3 calls in flight (${most})`);
  await S.advance(2500);
  await w.frame();
  const since = nextsOf(w).slice(n0);
  assert(since.length >= 2 && since.every(c => c[c.indexOf("--wait") + 1] === "2"), `every call since the first change waits 2 s: ${since.map(c => c[c.indexOf("--wait") + 1])}`);
  // The call made before the first change keeps its 20 s wait; the rest have let go but the loop's own.
  assert(m.asks <= 2, `the short waits let go (${m.asks} in flight)`);
  await S.advance(12000);
  await w.frame();
  await w.frame(25000);
  assert.equal(nextsOf(w).at(-1)[nextsOf(w).at(-1).indexOf("--wait") + 1], "20", "a while later: the usual 20 s wait");
  noErrors(w);
}
{
  // The path's parts: a part under the pointer that the next draw folds into "…" lets go of its words; the first
  // part has the space's name as the picture has it.
  const D = deep();
  D.space.name = "web-renamed";
  // (B1: 1,000 px, as the mark chip takes some of the path's room; A2c: 1,060 px, as follow's crosshair takes a button's;
  // (LM1) 1,120 px, as the Look button takes one more.)
  const w = await world({ spaces: [riftSpace({ id: D.space.id, name: "web", folder: "/Users/owner/web" })], pics: [D], size: [1120, 900] });
  const m = w.monitor();
  // (B1) The mark chip has the space's name as the picture has it; the path's first part is the space's folder.
  assert(text(w.byId("top-chip")).startsWith("web-renamed"), "the picture's name, on the chip");
  assert.equal(text(w.byId("top-path:")), D.space.folder.split("/").filter(Boolean).at(-1), "the path's first part: the space's folder by its name");
  S.call(w.root, "event", cx => m.nav.go("app/ui", null, cx));
  await w.frame();
  await w.hover("top-path:app");
  assert(text(w.byId("hint-text")).startsWith("app/ · a folder above"));
  S.call(w.root, "event", cx => m.nav.go("app/ui/forms/deeper", null, cx));
  await w.frame();
  await w.frame(1);
  await w.frame();
  const drawn = w.ids(x => x.startsWith("top-path"));
  assert(drawn.includes("top-path-more") && !drawn.includes("top-path:app"), `at 900 px the path folds app into …: ${drawn}`);
  assert(!m.hovers.some(h => h.el === "top-path:app") && !text(w.byId("hint-text")).startsWith("app/"), "the part folded into … lets go of its words");
  noErrors(w);
}
{
  // A pane off screen: no fades ticking (its parts aren't redrawn while its tab isn't shown).
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false,
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  w.h.spaces = [{ ...riftSpace(), tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] }];
  await w.frame(1100);
  const counts = () => [...w.h.renders].filter(([v]) => ["InspPart", "HintPart", "MapPart"].includes(v.constructor.name)).map(([, n]) => n).join();
  const before = counts();
  await w.frame(5000);
  assert.equal(counts(), before, "nothing redrawn off screen");
  noErrors(w);
}
{
  // a in a pane on the part already picked: the Inspector at once; a pick that goes away takes it with it.
  // ((U1b) A pane under PANE_SIDE, whose Inspector is hidden until asked for.)
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [710, 900],
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  const m = w.monitor();
  await w.press("file:src/b.rs");
  S.call(w.root, "event", cx => m.select("out:~/.ssh/id_ed25519", cx));
  await w.frame();
  assert(!w.byId("comet-insp"));
  await w.key("!", { key_char: "!" });
  assert(w.byId("comet-insp"), "! on the part picked: the Inspector");
  const less = JSON.parse(JSON.stringify(FAM));
  less.seq += 1;
  less.outside = less.outside.filter(o => o.path !== "~/.ssh/id_ed25519");
  less.alerts = [];
  w.core.push(less);
  await w.frame();
  await w.frame();
  // (B1) The Inspector stays as the owner set it (shared comet.insp.pane): the pick gone, it shows the space.
  assert(!m.sel && w.byId("comet-insp") && w.h.shared.get("comet.insp.pane")?.shown === true, "the pick gone: the Inspector shows the space");
  await w.key("i", { key_char: "i" });
  await w.key("j");
  assert(m.sel && !w.byId("comet-insp") && w.h.shared.get("comet.insp.pane")?.shown === false, "i hid it: the next j picks without it");
  noErrors(w);
}
{
  // The nesting's limit inside a folder: as deep as the folders it lists there go (all listed), not the space's.
  const D = deep();
  D.files.push({ path: "zz", folder: true }, { path: "zz/a.ts" });
  const w = await world({ spaces: [riftSpace({ id: D.space.id })], pics: [D] });
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go("zz", null, cx));
  await w.frame();
  assert.equal(m.nav.nestMax(), 1, "zz holds no folders: 1 level");
  await w.key(">", { key_char: ">" });
  assert(text(w.byId("hint-text")).includes("as deep as the folders in zz/ go"), text(w.byId("hint-text")));
  noErrors(w);
}
{
  // (B1, PS) A pane Herdr brings back as it starts: it shows the space it sits in, marked or not (it opens it; the mark
  // no longer decides a pane's space), no pane closed.
  for (const marked of [true, false]) {
    const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
    const w = await world({ pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, opened: [],
      shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, "comet.mark": marked ? { space: RIFT, at: 1 } : null } });
    await w.frame(100);
    assert(w.core.calls[0].join(" ") === `open --space ${RIFT}` && w.core.open.has(RIFT) && nextsOf(w).length > 0, `${marked ? "marked" : "(PS) no mark"}: opened: ${w.core.calls.map(c => c.join(" "))}`);
    assert(!w.h.paneClosed?.length, "no pane closed");
    noErrors(w);
  }
  // In the layout, | before open has answered: not yet (a pane docked then would find its space closed).
  const w = await world({ pics: [FAM], panes: PANES(), focused: FOCUS, start: false });
  w.core.sleep.open = 3000;
  w.open();
  await w.frame();
  await w.resize(1800, 1100);
  await S.advance(200);
  w.h.ran.length = 0;
  await w.key("|", { key_char: "|" });
  await w.key("enter");
  assert(!w.h.ran.length && text(w.byId("hint-text")).startsWith("The monitor isn't open yet: | puts it beside"), text(w.byId("hint-text")));
  await w.frame(3500);
  await w.key("|", { key_char: "|" });
  await w.key("enter");
  assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus"], "open: | docks");
  await S.advance(60);
  noErrors(w);
}
{
  // A failed open that next would say too (no_space): next asked as before, open again only 10 s later.
  const w = await world({ pics: [CAT], start: false });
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
  pass("part M2's review: a press in a pane reaches Herdr's pane wrapper (the pane focused); q's close isn't undone by the picture serve sends first; a pane alone in its space's only tab stays (closing it would close the space); the nesting opens only small deep folders; the g chord ends on a press and the hovered part speaks over it; short and narrow panes: no strip or control without room, everything clipped, the least needed buttons go; folder after folder: 2 s waits a while, at most 3 calls in flight; the path's hovers let go of folded parts, its name the picture's; off screen nothing ticks; a in a pane shows the Inspector, a pick gone takes it; the nesting's limit from the folder's own folders; a pane whose space isn't open as it starts opens nothing (open alone) and closes its pane, or alone in the only tab stays closed; | before open has answered: not yet; a failed open waits 10 s");
}

// ---- part M2's planted bugs: what the first checks let through ----------------------------------------------
{
  // Inside app (comet-core says the deepest file is 6 folders down): the nesting up to 5 (counted from app); the
  // small deep folds at app/ui/forms open together, a big one (120 files) and a deleted one stay fields, as does one
  // a level past the nesting; the nesting kept in the place as it changes; every folder on the way named with
  // --unfold; h from app/ui up to app.
  const D = deep(), SP = D.space.id;
  const fold = (path, more = {}) => ({ path, folder: true, folded: true, count: 10, cells: new Array(more.count ?? 10).fill(0), ...more });
  D.files.push(fold("app/ui/forms/big", { count: 120 }), fold("app/ui/forms/gone", { gone: true }), fold("app/ui/forms/ok"));
  D.files.sort((a, b) => a.path < b.path ? -1 : 1);
  const w = await world({ spaces: [riftSpace({ id: SP, name: "web", folder: "/Users/owner/web" })], pics: [D] });
  w.core.depth[SP] = 6;
  w.core.inside["app/ui/forms/ok"] = [fold("app/ui/forms/ok/next", { count: 3 }), { path: "app/ui/forms/ok/a.ts" }];
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go("app", null, cx));
  await w.frame();
  await w.frame();
  assert.equal(m.nav.nestMax(), 5, "inside app: as deep as comet-core says, counted from app (6 - 1)");
  const asked = w.core.unfolds.at(-1);
  assert(asked.includes("app/ui/forms/ok") && asked.includes("app/ui/forms/deeper"), `the small ones asked for: ${asked}`);
  assert(!asked.includes("app/ui/forms/big") && !asked.includes("app/ui/forms/gone"), `not the big one, nor the deleted one: ${asked}`);
  assert(!asked.includes("app/ui/forms/ok/next"), `nor one a level past the nesting: ${asked}`);
  assert(nextsOf(w).at(-1).includes("--after"), `then it waits for something new again: ${nextsOf(w).at(-1).join(" ")}`);
  await w.key(">", { key_char: ">" });
  assert.equal(w.h.shared.get(`comet.place.${SP}`)?.nest, 4, "the nesting kept as it changes");
  S.call(w.root, "event", cx => m.nav.go("app/ui/forms", null, cx));
  // (Three calls in flight by now, two of them left aside: the new one waits for the loop's own, a 2 s wait.)
  await w.frame(2100);
  assert.deepEqual(w.core.unfolds.at(-1).slice(0, 3), ["app", "app/ui", "app/ui/forms"], `every folder on the way: ${w.core.unfolds.at(-1)}`);
  S.call(w.root, "event", cx => m.nav.go("app/ui", null, cx));
  await w.frame();
  await w.key("h");
  assert(m.nav.folder === "app" && m.sel === "dir:app/ui", `h from app/ui: app, app/ui picked (${m.nav.folder}, ${m.sel})`);
  noErrors(w);
}
{
  // A level of deep folds holding more files together than the map draws (60 of 40 and deeper's 7: 2,407, over the
  // 2,000 file boxes a layout holds; the merge: M2 wrote 9 of 40, 367, for 300): all of it stays fields of dots.
  const D = deep(), SP = D.space.id;
  for (let i = 0; i < 60; i++) D.files.push({ path: `app/ui/forms/p${i}`, folder: true, folded: true, count: 40, cells: new Array(40).fill(0) });
  D.files.sort((a, b) => a.path < b.path ? -1 : 1);
  const w = await world({ spaces: [riftSpace({ id: SP, name: "web", folder: "/Users/owner/web" })], pics: [D] });
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go("app", null, cx));
  await w.frame();
  await w.frame();
  assert(w.core.unfolds.at(-1).join() === "app" && !w.core.unfolds.some(u => u.includes("app/ui/forms/p0")), `the level never asked for: ${w.core.unfolds.map(u => u.join(" "))}`);
  noErrors(w);
}
{
  // The folder budget: past 200 folder boxes the open folder with the most folders under it folds first (vendor,
  // 50 of them), then the next (lib00, 5): the other 33 stay open. (The merge: M2 wrote it for 60 folder boxes,
  // ten libs; the budget is 200 now, RD-19, RD-36: 34 libs of 5 and vendor's 50, 255 folders.)
  const P = { seq: 5, at: FAM.at, space: { ...FAM.space }, files: [], outside: [], procs: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  const lib = i => `lib${String(i).padStart(2, "0")}`;
  for (let i = 0; i < 34; i++) {
    P.files.push({ path: lib(i), folder: true });
    for (let j = 0; j < 5; j++) P.files.push({ path: `${lib(i)}/s${j}`, folder: true }, { path: `${lib(i)}/s${j}/f.rs` });
  }
  P.files.push({ path: "vendor", folder: true });
  for (let k = 0; k < 50; k++) P.files.push({ path: `vendor/v${String(k).padStart(2, "0")}`, folder: true }, { path: `vendor/v${String(k).padStart(2, "0")}/f.rs` });
  const w = await world({ pics: [P], size: [2600, 1300] });
  const m = w.monitor(), card = p => m.L.cards.find(c => c.path === p);
  assert(card("vendor").kind === "folded" && card("lib00").kind === "folded" && card("lib01").kind === "card" && card("lib33").kind === "card",
    `vendor and lib00 folded: ${m.L.cards.filter(c => c.kind === "folded" && !c.path.includes("/")).map(c => c.path)}`);
  assert(m.L.cards.filter(c => c.kind === "card").length <= 200, "at most 200 folder boxes");
  noErrors(w);
}
{
  // A deep fold asked for that turns out to hold more files than the map draws (comet-core counted 7, its listing
  // has 2,400; the merge: M2 wrote 400, for 300 file boxes): the box budget folds it again, and it isn't asked for
  // again while here.
  const D = deep(), SP = D.space.id, DEEPER = "app/ui/forms/deeper";
  const w = await world({ spaces: [riftSpace({ id: SP, name: "web", folder: "/Users/owner/web" })], pics: [D] });
  w.core.inside[DEEPER] = Array.from({ length: 2400 }, (_, i) => ({ path: `${DEEPER}/f${String(i).padStart(4, "0")}.ts` }));
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go("app", null, cx));
  for (let i = 0; i < 4; i++) await w.frame();
  assert(w.core.unfolds.some(u => u.includes(DEEPER)), "asked for once");
  assert(!w.core.unfolds.at(-1).includes(DEEPER) && !w.core.unfolds.at(-2).includes(DEEPER), `then no more: ${w.core.unfolds.slice(-3).map(u => u.join(" "))}`);
  noErrors(w);
}
{
  // Q, then the copy ends (Q's layout switch ends it): the place stays forgotten (the copy's end writes nothing
  // over it); comet.open carries the unseen alerts (RAM's red dot).
  const w = await world({ pics: [FAM], claim: true, start: false });
  w.core.unseen[RIFT] = 2;
  w.open();
  await w.frame();
  await w.resize(1800, 1100);
  await S.advance(200);
  assert.equal(w.h.shared.get("comet.open")?.spaces?.[0]?.unseen, 2, "comet.open: rift, 2 unseen");
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go("src", null, cx));
  await w.frame();
  await w.key("j");
  assert(m.sel && w.h.shared.get(`comet.place.${RIFT}`).sel === null, "(a pick alone waits for the copy's end)");
  await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  await w.frame();
  await S.closeCopy(w.root);
  assert.deepEqual(w.h.shared.get(`comet.place.${RIFT}`), { folder: "", sel: null, nest: null, whole: true }, "forgotten but the nesting (and the view), after the copy's end too");
}
{
  // An open that failed (no_space, Herdr's list just behind: open again 10 s later), then q while close is slow:
  // nothing opens the monitor again while it's closing, whatever pictures come meanwhile.
  const w = await world({ pics: [FAM], claim: true, start: false });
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
  await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  for (let i = 0; i < 4; i++) { w.core.push({ ...FAM, seq: FAM.seq + 1 + i }); await S.advance(2000); await w.frame(); }
  assert(w.monitor().nav.closing && !w.core.calls.slice(n).some(c => c[0] === "open"), `nothing opened while closing: ${w.core.calls.slice(n).map(c => c[0])}`);
  noErrors(w);
}
{
  // The layout's monitor closed by something else (comet-core close from a shell): the layout, which the owner is
  // looking at, opens it again, at most once in 10 s however many pictures say it's closed.
  const w = await world({ pics: [FAM], claim: true });
  const opens = () => w.core.calls.filter(c => c[0] === "open").length;
  assert.equal(opens(), 1);
  for (let i = 0; i < 6; i++) { w.core.open.delete(RIFT); w.core.push({ ...FAM, seq: FAM.seq + 1 + i }); await S.advance(500); await w.frame(); }
  assert.equal(opens(), 2, "opened again once in 3 s");
  noErrors(w);
}
const P50 = () => [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
const TOK = () => ({ "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } });
{
  // A pane: it doesn't take the keyboard as it starts; a popup closing (comet.kb newer) gives it the keyboard only
  // while it's Herdr's focused pane; Esc with nothing to clear and the terminal it was beside gone: says so, and
  // focuses nothing.
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, slot: "p50", shared: TOK() });
  const m = w.monitor();
  await S.advance(500);
  await w.frame();
  assert(!m.kb.is_focused(), "not as it starts (the terminal keeps the keyboard)");
  S.setShared("comet.kb", { at: Date.now() + 1 });
  await w.frame();
  await S.advance(1);
  assert(!m.kb.is_focused(), "comet.kb while the terminal is the focused pane: the keyboard stays there");
  await w.press("map-scroll");
  assert(m.kb.is_focused(), "a press takes it");
  w.h.keyboard = null;
  await S.advance(5);
  S.setShared("comet.kb", { at: Date.now() });
  await w.frame();
  await S.advance(1);
  assert(m.kb.is_focused(), "comet.kb while it's the focused pane: the keyboard back");
  w.h.panes = w.h.panes.filter(p => p.pane !== "p1");
  w.h.ran.length = 0;
  await w.key("escape");
  assert(!w.h.ran.some(x => x.name === "pane.focus") && text(w.byId("hint-text")).startsWith("Click the terminal to type there"), text(w.byId("hint-text")));
  noErrors(w);
}
{
  // A pane's Inspector over the map, then the folder shown deleted (back at the top, nothing picked): no Inspector.
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, slot: "p50", shared: TOK() });
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go("src", null, cx));
  await w.frame();
  await w.click("file:src/b.rs");
  assert(w.byId("comet-insp"), "the Inspector over the map");
  const P = JSON.parse(JSON.stringify(FAM));
  P.seq += 1;
  P.files = P.files.filter(f => f.path !== "src" && !f.path.startsWith("src/"));
  w.core.push(P);
  await w.frame();
  await w.frame();
  // (B1: the Inspector stays as the owner set it, showing the space.)
  assert(m.nav.folder === "" && !m.sel && w.byId("comet-insp") && text(w.byId("comet-inspector")).length > 0, "src gone: back at the top, nothing picked, the Inspector on the space");
  noErrors(w);
}
{
  // A pane Herdr closed (its own pane close): as its copy ends, its entry leaves comet.panes (the others stay).
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false,
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" }, tok2: { pane: "p60", space: "sp2", beside: "p9" } } } });
  w.h.panes = w.h.panes.filter(p => p.pane !== "p50");
  await S.closeCopy(w.root);
  assert.deepEqual(Object.keys(w.h.shared.get("comet.panes")), ["tok2"], "its entry dropped");
}
{
  // A pane's strip: boxes narrower than the layout's (so a pane beside a terminal shows some).
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes: P50(), focused: FOCUS, claim: false, size: [700, 900], shared: TOK() });
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go("src", null, cx));
  await w.frame();
  assert(m.L.strip.items.length && m.L.strip.items.every(x => x.w === w.mod.look.STRIP_BW_PANE), `${m.L.strip.items.map(x => x.w)}`);
  noErrors(w);
}
{
  // Herdr busy, making the pane 180 ms after the split: the docker keeps looking (every 50 ms, 2 s at most).
  const w = await world({ pics: [FAM], panes: PANES(), focused: FOCUS, shared: { "comet.back": "ram" } });
  w.h.commandLag = 180;
  w.h.ran.length = 0;
  await w.key("|", { key_char: "|" });
  await w.key("enter");
  await S.advance(400);
  await w.frame();
  assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus", "layout.switch"], "found, recorded, then the switch");
  assert.equal(w.h.shared.get("comet.panes")?.[w.h.ran[0].args.props.dock]?.pane, w.h.splits.at(-1).pane);
  noErrors(w);
}
{
  // A comet pane comet.panes doesn't name already in that tab (listed first: one whose record went), so | makes a new
  // one: the pane recorded is the new one. ((Fix 2) One it names, whatever space it was docked for, gets the keyboard
  // instead, since every pane shows the mark: the fix pass's check below.)
  const panes = [{ pane: "p40", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }, ...PANES()];
  const w = await world({ pics: [FAM], panes, focused: FOCUS, shared: { "comet.back": "ram" } });
  await w.key("|", { key_char: "|" });
  await w.key("enter");
  await S.advance(60);
  const token = w.h.ran.find(x => x.name === "pane.split").args.props.dock, made = w.h.splits.at(-1).pane;
  assert(made !== "p40" && w.h.shared.get("comet.panes")[token]?.pane === made, `the new pane recorded, not the older one: ${JSON.stringify(w.h.shared.get("comet.panes"))}`);
  noErrors(w);
}
{
  // The strip: a sensitive file alone, even beside other touched files of its folder; a process whose last file is
  // inside a folded folder on the strip sits on that box; a step from the strip to the map is a tie (the merge: M2
  // drew none, waiting for the canvas).
  const P = JSON.parse(JSON.stringify(FAM)), at = FAM.at, kiro = FAM.procs.find(p => p.name === "kiro");
  P.files.splice(P.files.findIndex(f => f.path === "src/a.rs"), 0,
    { path: "src/fs", folder: true }, { path: "src/fs/a.rs", did: "write", last: at - 500, score: 3 }, { path: "src/fs/key.pem", sensitive: true, did: "read", last: at - 700, score: 1 },
    { path: "src/net", folder: true }, { path: "src/net/tcp.rs", did: "read", last: at - 100, score: 2 });
  const RUSTC = "9200@1796731729000", RG = "9100@1796731729000";
  P.procs.push({ ...kiro, id: RUSTC, pid: 9200, name: "rustc", at: "target/debug/deps/x.rlib", trail: [["target/debug/deps/x.rlib", at - 50]], parent: null, count: 1 },
    { ...kiro, id: RG, pid: 9100, name: "rg", at: "src/net/tcp.rs", trail: [["src/fs/a.rs", at - 600], ["src/net/tcp.rs", at - 100]], parent: null, count: 1 });
  const w = await world({ pics: [P], claim: true, size: [2600, 1100] });
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go("src/net", null, cx));
  await w.frame();
  const S0 = m.L.strip, key = S0.items.find(x => x.path === "src/fs/key.pem");
  assert(key && key.sensitive && !key.group, `the sensitive file alone: ${S0.items.map(x => x.path)}`);
  assert(S0.items.some(x => x.path === "src/fs/a.rs" && !x.group), "src/fs's other file alone too (one left in its group)");
  assert.equal(S0.circles.find(c => c.id === RUSTC)?.on.path, "target", "rustc (in target/debug) on the strip's target");
  const rg = m.L.trails.find(t => t.id === RG);
  assert(rg && rg.ties.length === 1 && rg.ties[0].p.strip && !rg.ties[0].q.strip && rg.ties[0].last && !rg.steps.length, "rg's step from src/fs (on the strip) to tcp.rs: a tie");
  assert(!("scrumbs" in rg) && !("crumbs" in rg), "no round dots (solid lines)");
  noErrors(w);
}
{
  // The strip's trails (the merge, contract ~17:20, RD-4, RD-19): a circle whose last file is on the strip sits on its
  // box there, and its trail runs from the canvas's place at the zoom to the strip: a tie drawn twice, over the
  // canvas (clipped at its bottom edge, under the circles) and over the strip (a nested view of its own), the same
  // curve in both, its map end moving with the view, its strip end staying; the last one stops short of its circle.
  // A step from the strip back to a map circle is a tie too, and a long trail's older ties share one path.
  const P = JSON.parse(JSON.stringify(FAM)), at = FAM.at, kiro = FAM.procs.find(p => p.name === "kiro");
  P.files.splice(P.files.findIndex(f => f.path === "src/a.rs"), 0,
    { path: "src/fs", folder: true }, { path: "src/fs/a.rs", did: "write", last: at - 100, score: 3 }, { path: "src/fs/b.rs", did: "read", last: at - 900, score: 1 },
    { path: "src/net", folder: true }, { path: "src/net/tcp.rs", did: "read", last: at - 600, score: 2 }, { path: "src/net/udp.rs", did: "read", last: at - 700, score: 1 });
  const OUT = "9300@1796731729000", BACK = "9301@1796731729000", LONG = "9302@1796731729000";
  const zig = Array.from({ length: 22 }, (_, i) => [i % 2 ? "src/fs/b.rs" : "src/net/udp.rs", at - 3000 + i * 100]);
  P.procs.push({ ...kiro, id: OUT, pid: 9300, name: "out", at: "src/fs/a.rs", trail: [["src/net/tcp.rs", at - 600], ["src/fs/a.rs", at - 100]], parent: null, count: 1 },
    { ...kiro, id: BACK, pid: 9301, name: "back", at: "src/net/udp.rs", trail: [["src/fs/b.rs", at - 900], ["src/net/udp.rs", at - 700]], parent: null, count: 1 },
    { ...kiro, id: LONG, pid: 9302, name: "long", at: "src/net/tcp.rs", trail: [...zig, ["src/net/tcp.rs", at - 50]], parent: null, count: 1 });
  const w = await world({ pics: [P], claim: true, size: [2600, 1300] });
  const m = w.monitor(), U2 = U, L0 = () => m.L;
  S.call(w.root, "event", cx => m.nav.go("src/net", null, cx));
  await w.frame();
  await w.resize(2600, 1300);
  const S0 = m.L.strip, cv = m.canvas, look = w.mod.look;
  const sc = S0.circles.find(c => c.id === OUT), tr = m.L.trails.find(t => t.id === OUT), tcp = m.L.order.find(x => x.path === "src/net/tcp.rs");
  assert(sc && sc.on.path === "src/fs", "out's circle on the strip's src/fs box");
  assert(tr && tr.ties.length === 1 && !tr.steps.length && !tr.ties[0].p.strip && tr.ties[0].q.strip && tr.ties[0].last, "its trail: one tie, from tcp.rs on the map to the strip");
  assert(m.L.tied && w.byId("map-ties") && w.byId("strip-ties"), "drawn on the canvas and on the strip");
  // The same curve in both halves: the canvas's in its px, the strip's in its own (STRIP_MT under the canvas, inside its border).
  const ox = look.STRIP_BORDER, oy = cv.h + look.STRIP_MT + look.STRIP_BORDER;
  const calls = id => sub(w.byId(id)).flatMap(n => n.ops.filter(o => o[0] === "path").map(o => o[1].calls));
  const pt = c => c.find(x => x[0] === "move_to").slice(1), end = c => c.find(x => x[0] === "curve_to").slice(1, 3);
  const from = (list, x, y) => list.find(c => near(pt(c)[0], x, 1e-6) && near(pt(c)[1], y, 1e-6));
  const mapEnd = () => ({ x: (tcp.x + tcp.w - 28 * U2 - cv.v.x) * cv.v.z, y: (tcp.y + tcp.h - 26 * U2 - cv.v.y) * cv.v.z });
  const half = () => { const e = mapEnd(); return from(calls("strip-ties"), e.x - ox, e.y - oy); };
  const check = what => {
    const e = mapEnd(), a = from(calls("map-ties"), e.x, e.y), b = half();
    assert(a, `${what}: the canvas's half starts at tcp.rs where the canvas shows it (${e.x}, ${e.y}; ${calls("map-ties").map(c => pt(c).join(","))})`);
    assert(b && near(end(b)[0], end(a)[0] - ox, 1e-6) && near(end(b)[1], end(a)[1] - oy, 1e-6), `${what}: the strip's half is the same curve in the strip's px`);
    const stop = Math.hypot(end(b)[0] - sc.x, end(b)[1] - sc.y);
    assert(near(stop, 12 * U2, 1e-6), `${what}: it stops 12 px short of the circle (${stop})`);
  };
  check("as drawn");
  const strip0 = end(half());
  // The view moved (the wheel) and zoomed (+): the canvas's end follows the map, the strip's end stays; the strip's half
  // is drawn again with the canvas (its nested view), nothing else of the strip.
  await wheelAt(w, { x: 300, y: 300 }, { x: -40, y: -120 });
  assert(w.rendered.map(v => v.constructor.name).includes("TiesPart") && !w.rendered.map(v => v.constructor.name).includes("StripPart"), `a move redraws the strip's half alone: ${w.rendered.map(v => v.constructor.name)}`);
  check("moved");
  await w.key("+", { key_char: "+" });
  check("zoomed");
  const sc2 = m.L.strip.circles.find(c => c.id === OUT);
  assert(sc2.x === sc.x && sc2.y === sc.y && Math.hypot(end(half())[0] - strip0[0], end(half())[1] - strip0[1]) <= 24 * U2, "the strip's end where it was (by its circle)");
  // A step from the strip back to a map circle (back: b.rs, then udp.rs): a tie, stopping short of the circle at its zoom.
  const bt = m.L.trails.find(t => t.id === BACK), bc = m.L.circles.find(c => c.id === BACK);
  assert(bt && bt.ties.length === 1 && bt.ties[0].p.strip && !bt.ties[0].q.strip, "back's trail: a tie from the strip");
  // A long trail (22 steps zigzagging between udp.rs on the map and b.rs on the strip): its newest 8 ties each a path,
  // the older ones in one.
  const lt = m.L.trails.find(t => t.id === LONG);
  assert(lt && lt.ties.length === 8 && lt.olderTies && lt.olderTies.ties.length >= 1, `long's ties: 8 and the older ones together (${lt?.ties.length}, ${lt?.olderTies?.ties.length})`);
  // (Wider toward the circle, as the trails were before the comets' tails: the newest tie the widest.)
  for (let i = 1; i < lt.ties.length; i++) assert(lt.ties[i].d > lt.ties[i - 1].d, `long's ties wider toward its circle (${lt.ties.map(t => t.d)})`);
  const paths = calls("strip-ties").length, mapped = t => !(t.p.strip && t.q.strip);
  assert.equal(paths, m.L.trails.reduce((a, t) => a + (t.ties?.length ?? 0) + (t.olderTies ? 1 : 0), 0), "one path a tie on the strip, one for each trail's older ties");
  assert.equal(calls("map-ties").length, m.L.trails.reduce((a, t) => a + t.ties.filter(mapped).length + (t.olderTies?.ties.some(mapped) ? 1 : 0), 0),
    "on the canvas only those with an end on the map (cargo's, all on the strip, aren't)");
  assert(m.L.trails.some(t => t.ties.length && !t.ties.some(mapped)), "(a trail all on the strip)");
  // A box touched in the last second glows on the strip too (as the map's do).
  const hot = m.L.strip.items.find(x => x.hot && !x.gone);
  assert(hot && sub(w.byId("strip")).some(n => near(opv(n, "left"), hot.x - 5 * U2) && near(opv(n, "top"), hot.y - 5 * U2)), `${hot?.path}: its glow`);
  // A new picture: the strip's half drawn again with it.
  w.core.push({ ...P, seq: P.seq + 50 });
  // ((LAG) The view's last step, a wheel's, just came: the picture waits HOLD_MS for the wheel to end.)
  await w.frame(w.mod.canvas.HOLD_MS);
  assert(w.rendered.map(v => v.constructor.name).includes("TiesPart"), `a picture redraws the strip's ties: ${w.rendered.map(v => v.constructor.name)}`);
  // The ties solid (the owner, Dec 10: no dotted trails), in their colors; no round dots on the strip's boxes.
  const tieLines = ["strip-ties", "map-ties"].flatMap(id => sub(w.byId(id)).filter(n => n.kind === "path"));
  assert(tieLines.length && tieLines.every(n => opv(n, "path").kind === "stroke" && opv(n, "path").dash === null), "the ties solid lines on both halves");
  assert(!sub(w.byId("strip")).some(n => has(n, "rounded_full") && near(opv(n, "size"), 8 * U2)), "no round dot on b.rs's box");
  // Under the circles: the canvas's half is in the map's layer before them.
  const layer = w.byId("map-world"), kids = layer.kidsResolved.map(k => S.idOf(k) ?? "");
  assert(kids.indexOf("map-ties") >= 0 && kids.indexOf("map-ties") < kids.length - 1, `the ties under the circles: ${kids}`);
  // Over the strip's names, icons, counts and meters, under its circles; on the canvas the name's pill over them.
  const sn = w.byId("strip").kidsResolved, si = sn.findIndex(k => S.idOf(k) === "strip-ties");
  const lastTop = Math.max(...sn.map((k, i) => String(S.idOf(k) ?? "").startsWith("else:") || opv(k, "opacity") === 0.85 ? i : -1));
  const firstCircle = sn.findIndex(k => String(S.idOf(k) ?? "").startsWith("strip:"));
  assert(lastTop >= 0 && si > lastTop && (firstCircle < 0 || si < firstCircle), `the strip's ties over its boxes' names and meters, under its circles: ${sn.map(k => S.idOf(k))}`);
  const drawnBox = m.L.boxes.find(b => w.byId(b.id));
  await w.hover(drawnBox.id);
  const k2 = w.byId("map-world").kidsResolved.map(k => S.idOf(k) ?? "");
  assert(w.byId("map-name") && k2.indexOf("map-lit") > k2.indexOf("map-ties") && k2.indexOf("map-lit") < k2.indexOf("map-circles"), `the name's pill over the ties, under the circles: ${k2}`);
  await w.leaveCanvas();
  // The processes gone (a picture without any): no ties left on the strip either.
  const gone = JSON.parse(JSON.stringify(P));
  gone.seq = P.seq + 60;
  gone.procs = [];
  gone.alerts = [];
  w.core.push(gone);
  await w.frame();
  await w.frame();
  assert(!m.L.tied && !calls("strip-ties").length && !w.byId("map-ties"), `the ties gone with their processes (${calls("strip-ties").length} left on the strip)`);
  // Back at the space's folder: no strip, no ties.
  await w.key("g", { key_char: "g" });
  await w.key("s", { key_char: "s" });
  assert(!m.L.strip && !m.L.tied && !w.byId("map-ties") && w.byId("strip-ties-none") === null, "the space's folder: no ties");
  noErrors(w);
  pass("the strip's trails: a circle on the strip sits on its box, and its trail runs from the canvas's place at the zoom to the strip, the same curve over the canvas and over the strip, its map end following the view (moved and zoomed), its strip end staying, stopping short of its circle; a step back from the strip is a tie too; the newest 8 ties each a path, the older together; the round dots on the strip's boxes; under the circles");
}
{
  // A pane's path keeps clear of the middle of its top bar (Herdr's grip for moving panes): at 800 px the path to
  // app/ui/forms/deeper (about 350 px) folds into … though the bar has about 400 px for it (B1: 800, not 700, as the
  // mark chip and two buttons now take some of the bar).
  const D = deep(), SP = D.space.id, LONG = "app/ui/forms/deeper";
  const panes = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false },
    { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ spaces: [riftSpace({ id: SP, name: "web", folder: "/Users/owner/web" })], pics: [D], props: { space: SP, dock: "tok1" }, panes,
    focused: { ...FOCUS, space: SP }, claim: false, size: [800, 900], shared: { "comet.panes": { tok1: { pane: "p50", space: SP, beside: "p1" } } } });
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go(LONG, null, cx));
  await w.frame();
  await w.frame();
  assert(w.byId("top-path-more"), `folded: ${w.ids(x => x.startsWith("top-path"))} (${LONG})`);
  noErrors(w);
}
{
  // The nesting's control: at the deepest its › does nothing (no click), at 1 its ‹ likewise.
  const D = deep(), SP = D.space.id;
  const w = await world({ spaces: [riftSpace({ id: SP, name: "web", folder: "/Users/owner/web" })], pics: [D] });
  const m = w.monitor();
  while (m.nav.nestNow() < m.nav.nestMax()) await w.key(">", { key_char: ">" });
  assert(!w.byId("nest-more").handlers.on_click && w.byId("nest-fewer").handlers.on_click, `at the deepest (${m.nav.nestNow()}): › no click, ‹ one`);
  while (m.nav.nestNow() > 1) await w.key("<", { key_char: "<" });
  assert(!w.byId("nest-fewer").handlers.on_click && w.byId("nest-more").handlers.on_click, "at 1: ‹ no click, › one");
  noErrors(w);
  pass("part M2's planted bugs: inside a folder the nesting counted from it, the small deep folds of a level opened together (not a big, a deleted or a too deep one), a level over the box budget left folded, a fold that turns out too big not asked for again; every folder on the way named; h up one level; the nesting kept as it changes; the place forgotten after q and the copy's end; comet.open's unseen counts; nothing opened while closing; the layout reopens a monitor closed elsewhere at most once in 10 s; a pane takes the keyboard neither as it starts nor on comet.kb while the terminal is focused; Esc with its terminal gone says so; a pane's Inspector goes with the folder shown; a closed pane's entry dropped as its copy ends; a pane's strip narrower; docking waits for a busy Herdr and records the new pane, not an older one; the folder budget folds the folder with the most folders first; after a change's call the loop waits with --after again; a sensitive file alone on the strip, a circle in a folded folder there, no trail across; a pane's path clear of Herdr's grip; the control's ends do nothing");
}

// ---- the fix pass (the review of the merged monitor, Dec 9 ~23:05: mon-review-notes.md) -------------------------
// Every string drawn anywhere in tree T (each element's own text children).
const drawnText = t => t.all.flatMap(n => (n.kidsResolved ?? n.kids ?? []).filter(k => typeof k === "string"));
const CONTROL = /[\x00-\x1f\x7f]/;
{
  // Names from outside (the review's finding 1): file, folder, strip box, program and argument names holding an
  // escape code, a newline, a tab, a bell, quotes and spaces, and one such folder entered (the path bar shows it).
  // No drawn text holds a control character (words.js shown() draws them as control pictures), and Enter's tab.new
  // gets the raw path as one argument, its tab's name without them (finding 5).
  const N = "a\x1b[31mred\n\"q\" 'x'\tb\x07 c", D = `${N}dir`, F = `${D}/${N}file.rs`, T = `${N}top.txt`, at = FAM.at;
  const proc = { ...JSON.parse(JSON.stringify(FAM.procs[1])), id: "4800@1", pid: 4800, name: N, argv: [N, `--x=${N}`, "plain arg"], argc: 3,
    parent: null, agent: null, running: true, ended: null, at: F, trail: [[`src/${N}.rs`, at - 300], [T, at - 200], [F, at - 100]], files: [[F, 2, at - 100]] };
  const P = { seq: 60, at, space: { ...FAM.space }, files: [
    { path: D, folder: true, score: 5 },
    { path: F, did: "write", last: at - 100, score: 3 },
    { path: `${D}/plain.rs`, did: "read", last: at - 150, score: 1 },
    { path: "src", folder: true, score: 2 },
    { path: `src/${N}.rs`, did: "read", last: at - 300, score: 1 },
    { path: T, did: "new", last: at - 200, score: 1 },
  ].sort((a, b) => a.path < b.path ? -1 : 1), outside: [{ path: `~/${N}out`, did: "read", last: at - 500, score: 1 }], procs: [proc],
    alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  const w = await world({ pics: [P], panes: PANES(), focused: FOCUS });
  const m = w.monitor();
  const clean = where => { const bad = drawnText(w.tree()).filter(s => CONTROL.test(s)); assert.deepEqual(bad.map(s => JSON.stringify(s)), [], `${where}: no drawn text holds a control character`); };
  assert(m.L.where(F) && m.L.where(`src/${N}.rs`), "the picture drawn (its names as they are)");
  clean("the map");
  await w.hover(`file:src/${N}.rs`);
  clean("a box's hint");
  await w.hover(`file:src/${N}.rs`, false);
  // Into the folder: the path bar and the frame's title show its name; the strip "elsewhere" the rest's.
  await w.click(`dir:${D}`);
  assert(m.nav.folder === D && m.L.strip?.items.some(x => x.path === `src/${N}.rs`) && m.L.strip.items.some(x => x.path === T), `entered, the strip: ${m.L.strip?.items.map(x => JSON.stringify(x.path))}`);
  assert(drawnText(w.tree()).some(s => s.includes("\u241b[31mred\u240a")), "the escape code and the newline drawn as control pictures");
  clean("entered: the path bar, the frame, the strip");
  await w.hover(`else:src/${N}.rs`);
  clean("a strip box's hint");
  await w.hover(`else:src/${N}.rs`, false);
  await w.click(`core:${proc.id}`);
  assert(m.sel === `circle:${proc.id}`, "the program picked: the Inspector shows it");
  assert(drawnText(w.tree()).some(s => s.includes("--x=a\u241b[31mred")), "its command line in the Inspector, as control pictures");
  clean("the Inspector for the program (its name, its command line)");
  await w.hover(`core:${proc.id}`);
  clean("the circle's hint");
  await w.hover(`core:${proc.id}`, false);
  await w.click(`file:${F}`);
  clean("the Inspector for the file");
  w.h.ran.length = 0;
  await w.key("enter");
  const tab = w.h.ran.find(x => x.name === "tab.new")?.args;
  assert(tab, "Enter opened the file");
  assert.equal(tab.argv.at(-1), `${FAM.space.folder}/${F}`, "tab.new's argument list ends with the raw path, as one argument");
  assert.deepEqual(tab.argv.slice(0, 3), ["exec", "sh", "-c"], "(the path is $1 of sh -c, never in the script)");
  assert(!CONTROL.test(tab.name) && tab.name.includes("file.rs"), `the tab's name without control characters: ${JSON.stringify(tab.name)}`);
  clean("the message after Enter");
  noErrors(w);
  pass("names from outside: file, folder, strip box, program and argument names with an escape code, a newline, a tab, a bell, quotes and spaces (one such folder entered: the path bar, the frame, the strip) draw no control character anywhere, hints and the Inspector included; Enter gives tab.new the raw path as one argument and a tab name without them");
}
{
  // A fitted view isn't written (the review's finding 2): five bigger pictures while the canvas keeps the map fitted
  // write no comet.view.*; a zoom, then a move, each write it once as they settle; Fit lets the kept view go (once),
  // and the pictures after write nothing.
  const w = await world({ pics: [FAM], view: "fit", claim: true });
  const m = w.monitor(), cv = m.canvas, key = `comet.view.${m.space.id}.layout`, writes = [], set0 = w.h.shared.set.bind(w.h.shared);
  w.h.shared.set = (k, v) => { if (String(k).startsWith("comet.view.")) writes.push([k, v]); return set0(k, v); };
  const more = n => { const p = JSON.parse(JSON.stringify(FAM)); p.seq = FAM.seq + n; p.files.push({ path: "extra", folder: true }, ...Array.from({ length: 6 * n }, (_, i) => ({ path: `extra/f${String(i).padStart(3, "0")}.rs` }))); return p; };
  const grow = async n => { const z = cv.v.z; w.core.push(more(n)); await w.frame(); await w.frame(); await S.advance(700); await w.frame(); return z; };
  const zs = [];
  for (let n = 1; n <= 5; n++) zs.push(await grow(n * 4));
  assert(cv.fitted && zs.some(z => Math.abs(z - cv.v.z) > 1e-6), `the canvas refitted the bigger maps (zoom ${zs.join(", ")} -> ${cv.v.z})`);
  assert.deepEqual(writes, [], "fitted: nothing written while the owner hasn't touched the view");
  assert.equal(w.h.shared.get(key) ?? null, null, "(nothing kept: it comes back as Fit)");
  await w.key("+", { key_char: "+" });
  await w.frame(700);
  assert.equal(writes.length, 1, `a zoom settled: written once (${JSON.stringify(writes)})`);
  assert.deepEqual(writes[0][1], { x: Math.round(cv.v.x * 100) / 100, y: Math.round(cv.v.y * 100) / 100, z: Math.round(cv.v.z * 10000) / 10000 });
  await wheelAt(w, { x: 300, y: 200 }, { x: 0, y: -40 });
  await w.frame(700);
  assert.equal(writes.length, 2, "a move settled: once more");
  await grow(24);
  await grow(28);
  assert.equal(writes.length, 2, "bigger pictures after a zoom: the view stays, nothing written");
  await w.key("0", { key_char: "0" });
  await w.frame(700);
  assert(cv.fitted && writes.length === 3 && writes[2][1] === null, `Fit: the kept view let go once, so Fit comes back (${JSON.stringify(writes.slice(2))})`);
  await grow(32);
  await grow(36);
  assert.equal(writes.length, 3, "fitted again: nothing written");
  noErrors(w);
  pass("a fitted view isn't written: five bigger pictures refit the map and write no comet.view.*; a zoom and a move are each written once as they settle; Fit lets the kept view go once; later pictures write nothing");
}
{
  // A dock waits for its pane (the review's finding 6): q, ← RAM and Q wait while it does (each says so), so the
  // copy doesn't end before the pane is recorded; Herdr busy 180 ms: recorded, then one switch.
  const w = await world({ pics: [FAM], panes: PANES(), focused: FOCUS, shared: { "comet.back": "ram" } });
  w.h.commandLag = 180;
  w.h.ran.length = 0;
  await w.key("|", { key_char: "|" });
  await w.key("enter");
  await S.advance(60);
  assert(w.monitor().nav.docking, "the dock waits for its pane");
  await w.key("q");
  assert(!w.h.ran.some(x => x.name === "layout.switch") && text(w.byId("hint-text")).startsWith("Putting the monitor beside your terminal: back in a moment"), `q waits: ${text(w.byId("hint-text"))}`);
  await w.click("top-back");
  assert(!w.h.ran.some(x => x.name === "layout.switch"), "← RAM waits too");
  const calls = w.core.calls.length;
  await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  assert(!w.core.calls.slice(calls).some(c => c[0] === "close") && text(w.byId("hint-text")).includes("Q closes it once its pane is there"), `Q waits: ${text(w.byId("hint-text"))}`);
  await S.advance(400);
  await w.frame();
  const token = w.h.ran.find(x => x.name === "pane.split").args.props.dock;
  assert.equal(w.h.shared.get("comet.panes")?.[token]?.pane, w.h.splits.at(-1).pane, "the pane recorded");
  assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus", "layout.switch"], "then one switch back, the dock's own");
  noErrors(w);
  pass("a dock waits for its pane: q, ← RAM and Q wait while it does (each says so), the pane is recorded, then the dock's one switch back");
}
{
  // Off screen with the engine down (the review's finding 8): a pane asks nothing, open neither (it checks it's on
  // screen first); on screen again, it asks.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const off = { ...riftSpace(), tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] };
  const w = await world({ spaces: [off], pics: [FAM], mode: "no_engine", props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false,
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  await S.advance(30000);
  await w.frame();
  assert.deepEqual(w.core.calls.map(c => c[0]), [], `off screen, the engine down: nothing asked in 30 s (${w.core.calls.map(c => c[0])})`);
  w.h.spaces = [riftSpace()];
  await S.advance(2500);
  await w.frame();
  assert(w.core.calls.some(c => c[0] === "open"), `on screen: it asks (${w.core.calls.map(c => c[0])})`);
  noErrors(w);
  pass("off screen with the engine down a pane asks nothing, open neither; on screen again it asks");
}

// ---- the eye (`.`): folders git ignores and .git in the nesting (contract.md ~20:20, the owner's choice) ----------
{
  // The engine's shapes (mac-scene: "depth" and "depth_all" in space, a folded box's `why`): off (the default) the
  // nesting goes up to space.depth and opens a fold only when its reasons are all `deep`; on, up to space.depth_all,
  // and `ignored` and `git` folds open too; `big` never; the 40-file rule either way. Turned off above space.depth,
  // the nesting comes down to it. One switch per space, kept with its nesting in comet.place.<id> (only while on),
  // written only when it changes. The eye beside the nesting control, its hint naming `.`.
  const at = FAM.at, f = (path, why, count) => ({ path, folder: true, folded: true, why, count, cells: new Array(Math.min(count, 50)).fill(0) });
  const E = { seq: 70, at, space: { ...FAM.space, depth_all: 5 }, files: [
    f(".git", ["git"], 30), f("build", ["ignored"], 6),
    { path: "src", folder: true, score: 2 }, { path: "src/main.rs", did: "read", last: at - 100, score: 1 },
    { path: "src/x", folder: true }, { path: "src/x/y", folder: true }, f("src/x/y/big", ["deep", "big"], 30), f("src/x/y/deep", ["deep"], 3),
    { path: "src/x/y/lib.rs" }, f("src/x/y/out", ["deep", "ignored"], 5),
    f("target", ["ignored"], 182),
  ], outside: [], procs: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  const w = await world({ pics: [E], view: "fit" });
  w.core.depth[RIFT] = 4;
  const m = w.monitor(), key = `comet.place.${RIFT}`, writes = [], set0 = w.h.shared.set.bind(w.h.shared);
  w.h.shared.set = (k, v) => { if (k === key) writes.push(v); return set0(k, v); };
  w.core.push({ ...E, seq: 71 });
  await w.frame();
  await w.frame();
  const asked = () => w.core.unfolds.at(-1) ?? [];
  assert(m.pic.space.depth === 4 && m.pic.space.depth_all === 5 && m.nav.all === false && m.nav.nestNow() === 3 && m.nav.nestMax() === 4, `off: up to space.depth (${m.nav.nestNow()} of ${m.nav.nestMax()})`);
  const eye = () => w.byId("nest-eye"), icon = () => eye().kidsResolved.find(k => typeof k !== "string");
  assert(eye() && opv(icon(), "text_color") !== w.mod.look.FG && opv(eye(), "border_color") === w.mod.look.FRAME_STROKE, "the eye beside the nesting control, dim while off");
  await w.hover("nest-eye");
  assert(text(w.byId("hint-text")).startsWith("Folders git ignores and .git: left out of the nesting, which goes up to 4 levels here") && text(w.byId("comet-hint")).endsWith("click  count them in  ."), `its hint names .: ${text(w.byId("comet-hint"))}`);
  await w.hover("nest-eye", false);
  await w.key(">", { key_char: ">" });
  await w.frame();
  assert(m.nav.nestNow() === 4 && asked().includes("src/x/y/deep"), `off, 4 levels: the deep fold opens (${asked()})`);
  for (const p of ["src/x/y/out", "src/x/y/big", "build", ".git", "target"]) assert(!asked().includes(p), `off: ${p} stays shut (${asked()})`);
  await w.key(">", { key_char: ">" });
  assert(m.nav.nestNow() === 4 && text(w.byId("hint-text")).startsWith("4 levels of boxes: as deep as the folders in rift go"), "off: > stops at space.depth");
  assert.deepEqual(writes, [{ folder: "", sel: null, nest: 4, whole: true }], "the nesting written as it changed (no eye while off)");
  // On, with `.`: up to space.depth_all; the ignored and git folds open, not the big ones.
  writes.length = 0;
  const r = await w.key(".", { key_char: "." });
  await w.frame();
  assert(r.stopped && m.nav.all === true && m.nav.nestMax() === 5, `on: up to space.depth_all (${m.nav.nestMax()})`);
  for (const p of ["src/x/y/deep", "src/x/y/out", "build", ".git"]) assert(asked().includes(p), `on: ${p} opens (${asked()})`);
  for (const p of ["src/x/y/big", "target"]) assert(!asked().includes(p), `on: ${p} stays shut, big or over 40 files (${asked()})`);
  assert(opv(icon(), "text_color") === w.mod.look.FG && opv(eye(), "border_color") !== w.mod.look.FRAME_STROKE, "lit while on");
  assert(text(w.byId("hint-text")).startsWith("Folders git ignores and .git now count in the nesting"), text(w.byId("hint-text")));
  assert.deepEqual(writes, [{ folder: "", sel: null, nest: 4, all: true, whole: true }], "written once, with the nesting");
  await w.key(">", { key_char: ">" });
  assert(m.nav.nestNow() === 5, "on: > goes to space.depth_all");
  await w.key(">", { key_char: ">" });
  assert(m.nav.nestNow() === 5, "and no further");
  // Pictures that change nothing write nothing.
  writes.length = 0;
  for (let i = 0; i < 3; i++) { w.core.push({ ...E, seq: 72 + i }); await w.frame(); await w.frame(); }
  assert.deepEqual(writes, [], "pictures: the place not written again");
  // Off, with a click on the eye: the nesting comes down to space.depth.
  await w.hover("nest-eye");
  assert(text(w.byId("comet-hint")).endsWith("click  leave them out  ."), text(w.byId("comet-hint")));
  await w.click("nest-eye");
  await w.frame();
  assert(m.nav.all === false && m.nav.nest === 4 && m.nav.nestNow() === 4, `off above space.depth: down to it (${m.nav.nest})`);
  for (const p of ["src/x/y/out", "build", ".git"]) assert(!asked().includes(p), `off again: ${p} shut (${asked()})`);
  assert.deepEqual(writes.at(-1), { folder: "", sel: null, nest: 4, whole: true }, "written without the eye");
  // A press on the eye is the eye's, not the canvas's (no drag, no pick under it).
  const look = w.mod.look, cv = m.canvas, nw = w.mod.draw.nestWidths(m.nav.nestNow())[cv.corners().nest];
  assert(cv.covered({ x: look.NEST_IN + nw + w.mod.draw.EYE_GAP + 6, y: cv.h - look.NEST_IN - 6 }), "the eye's spot is over the canvas");
  // Kept per space: a new copy starts with the eye on when the place says so.
  await w.key(".", { key_char: "." });
  const w2 = await world({ pics: [{ ...E, seq: 80 }], shared: { [key]: { folder: "", sel: null, nest: 4, all: true } } });
  assert(w2.monitor().nav.all === true, "a new copy: the eye as kept");
  noErrors(w2);
  pass("the eye (.): off, the nesting goes up to space.depth and opens only folds that are deep alone; on (. or a click on the eye beside the nesting control, lit then), up to space.depth_all and ignored and git folds open too; big ones and those over 40 files never; off above space.depth the nesting comes down to it; kept per space with the nesting (only while on), written only when it changes; its hint names .; its spot isn't the canvas's");
}
{
  // A home space (space.depth and depth_all null, every fold saying `home`) works as before: the nesting opens a level
  // at a time; guarded folders stay; .git (["git", "home"]) only with the eye on. And with the eye on, a .git without
  // `why` (an older comet-core) still never opens: the rule before `why`.
  const H = { seq: 3, at: FAM.at, space: { id: "home", name: "~", folder: "/Users/owner", always: false, agents: [], depth_all: null }, files: [
    { path: ".git", folder: true, folded: true, count: null, why: ["git", "home"], cells: [] },
    { path: "Desktop", folder: true, folded: true, count: null, why: ["guarded", "home"], cells: [] },
    { path: "Projects", folder: true, folded: true, count: null, why: ["home"], cells: [] },
    { path: "notes", folder: true, folded: true, count: null, why: ["home"], cells: [] },
    { path: ".zshrc", did: "read", last: FAM.at - 1000, score: 1 },
  ], outside: [], procs: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  const w = await world({ spaces: [riftSpace({ id: "home", name: "~", folder: "/Users/owner" })], pics: [H] });
  w.core.depth.home = null;
  w.core.inside.Projects = [{ path: "Projects/comet", folder: true, folded: true, count: null, why: ["home"], cells: [] }, { path: "Projects/x.md" }];
  const m = w.monitor();
  w.core.push({ ...H, seq: 4 });
  await w.frame();
  await w.frame();
  assert.deepEqual(w.core.unfolds.at(-1), ["Projects", "notes"], "1 level: the home's folders, not Desktop nor .git");
  await w.key(">", { key_char: ">" });
  await w.frame();
  assert(m.nav.nestNow() === 2 && w.core.unfolds.at(-1).includes("Projects/comet"), "> opens a level more, as before");
  await w.key(".", { key_char: "." });
  await w.frame();
  assert(w.core.unfolds.at(-1).includes(".git") && !w.core.unfolds.at(-1).includes("Desktop"), `the eye on: .git too, Desktop never (${w.core.unfolds.at(-1)})`);
  const old = await world({ pics: [{ ...FAM, files: [...FAM.files, { path: ".git", folder: true, folded: true, count: 8, cells: [] }, { path: "src/q", folder: true }, { path: "src/q/r", folder: true }, { path: "src/q/r/s", folder: true, folded: true, count: 4, cells: [] }].sort((a, b) => a.path < b.path ? -1 : 1) }] });
  await old.key(">", { key_char: ">" });
  const om = old.monitor(), was = [om.nav.nestNow(), om.nav.nestMax()];
  await old.key(".", { key_char: "." });
  await old.frame();
  // (No depth_all: the eye changes neither the nesting nor its limit here, and is lit all the same.)
  const lit = old.byId("nest-eye").kidsResolved.find(k => typeof k !== "string");
  assert(om.nav.all && was.join() === [om.nav.nestNow(), om.nav.nestMax()].join() && opv(lit, "text_color") === old.mod.look.FG, `the eye lit though the numbers stay (${was})`);
  assert(old.core.unfolds.at(-1).includes("src/q/r/s") && !old.core.unfolds.at(-1).includes(".git"), `no why: deep and small opens, .git never, eye or not (${old.core.unfolds.at(-1)})`);
  noErrors(old);
  pass("the eye at a home space: the nesting a level at a time as before, guarded folders shut, .git only with the eye on; pictures without why keep the rule before it");
}

// ---- a color per process (the owner, Dec 10 2026: "each process should be it's own color"; hues.js) ----------
{
  const mod = await (await import("./harness.mjs")).loadMod(), { Hues, procColor } = mod.hues, { PALETTE, HUES, LEAVE_OUT, GRAY, DIM } = mod.look;
  // The palette: about ten hues, none red or gray, all different; a hue can be left out by name.
  assert(PALETTE.length >= 9 && PALETTE.length <= 12 && new Set(PALETTE).size === PALETTE.length, `about ten hues: ${PALETTE}`);
  assert(!PALETTE.includes("#ff6b6b") && !PALETTE.includes("#7d8a83") && LEAVE_OUT.length === 0 && HUES.length === PALETTE.length, "no red, no gray, none left out yet");
  const lum = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const c of PALETTE) assert((lum(c) + 0.05) / (lum("#0a100d") + 0.05) >= 7, `${c} reads clearly on the background (contrast ${((lum(c) + 0.05) / (lum("#0a100d") + 0.05)).toFixed(1)})`);
  const pr = (id, name, more = {}) => ({ id, name, at: "src/a.rs", running: true, ended: null, ...more });
  const pic = (...procs) => ({ procs });
  // A new circle takes the first free hue; each its own while there are enough.
  let h = new Hues(), P1 = pic(pr("a", "cargo"), pr("b", "rustc"), pr("c", "git"));
  h.take(P1, 0);
  assert.deepEqual(P1.procs.map(p => p.hue), PALETTE.slice(0, 3), "the first free hues, in the engine's order");
  // It keeps its hue across pictures, and through an exec (the same circle, the newer name).
  const P2 = pic(pr("c", "git"), pr("a", "rustc-driver"), pr("b", "rustc"));
  h.take(P2, 1);
  assert.deepEqual(P2.procs.map(p => [p.id, p.hue]), [["c", PALETTE[2]], ["a", PALETTE[0]], ["b", PALETTE[1]]], "kept across pictures and through an exec");
  // An ended circle keeps it while it's on the map (5 s), then frees it.
  const P3 = pic(pr("a", "rustc-driver", { running: false, ended: 1000 }), pr("b", "rustc"), pr("c", "git"));
  h.take(P3, 5999);
  assert.equal(P3.procs[0].hue, PALETTE[0], "ended 5 s ago at most: still its hue (dim on the map)");
  h.take(P3, 6000);
  assert(h.users[0] === 0 && !h.of.has("a"), "off the map: its hue freed");
  assert.equal(procColor(P3.procs[0]), PALETTE[0], "its color kept (its boxes keep it as they fade) while no other circle has the hue");
  // A name gets its old hue back when it's free; else the first free one.
  const P4 = pic(pr("a", "rustc-driver", { running: false, ended: 1000 }), pr("b", "rustc"), pr("c", "git"), pr("d", "cargo"));
  h.take(P4, 7000);
  assert.equal(P4.procs[3].hue, PALETTE[0], "cargo again: its old hue, free");
  assert(!("hue" in P4.procs[0]) && procColor(P4.procs[0]) === DIM, "the gone one's color goes once another circle takes the hue (its boxes neutral)");
  P4.procs.shift();
  const P5 = pic(pr("b", "rustc"), pr("c", "git"), pr("d", "cargo"), pr("e", "cargo"));
  h.take(P5, 7100);
  assert.equal(P5.procs[3].hue, PALETTE[3], "a second cargo while the first has it: the first free hue");
  h.take(pic(pr("d", "cargo")), 7110);
  const P5c = pic(pr("d", "cargo"), pr("f", "git"));
  h.take(P5c, 7120);
  assert.equal(P5c.procs[1].hue, PALETTE[2], "git again while an earlier hue is free too: git's own old hue, not the first free");
  // Outsiders take none: gray.
  const P6 = pic(pr("o", "mdworker", { outside: true }));
  h.take(P6, 7200);
  assert(!("hue" in P6.procs[0]) && procColor(P6.procs[0]) === GRAY, "from outside the space: gray, no hue");
  // More circles than hues: the hue freed longest ago, a second circle on a hue only once every hue has one.
  h = new Hues(["#111111", "#222222", "#333333"]);
  const Q = ids => pic(...ids.map(id => pr(id, id)));
  h.take(Q(["p1", "p2", "p3"]), 0);
  h.take(Q(["p3"]), 1);          // p1 and p2 go: freed in that order (p1 first)
  h.take(Q(["p3", "p4", "p5"]), 2);
  assert.deepEqual([h.of.get("p4"), h.of.get("p5")], [0, 1], "free hues first");
  h.take(Q(["p3", "p4", "p5", "p6"]), 3);
  assert.equal(h.of.get("p6"), 2, "none free: the one never freed (p3's) counts as freed longest ago");
  h.take(Q(["p3", "p4", "p5", "p6", "p7"]), 4);
  assert.equal(h.of.get("p7"), 0, "then, of the hues with one circle, the one freed longest ago (p1's)");
  pass("a color per process (hues.js): about ten hues, none red or gray, each clear on the background; a new circle takes its name's old hue if free, else the first free; kept across pictures and through an exec; freed when the circle leaves the map; with more circles than hues the one freed longest ago; outsiders gray");
}
{
  // On the map: each circle a hue, its fill, its name and its trail; kept across pictures and through an exec; an
  // alert's ring and its trail's end red; an outsider a gray ring with no trail.
  const P = picture("families");
  const w = await world({ pics: [P], claim: false });
  let t = await w.frame();
  const m = w.monitor(), on = () => [...m.L.circles, ...(m.L.strip?.circles ?? [])].filter(c => !c.pr.outside);
  const before = new Map(on().map(c => [c.id, c.color]));
  assert(before.size >= 3 && new Set(before.values()).size === before.size, `each circle on screen its own hue: ${[...before.values()]}`);
  for (const tr of m.L.trails) {
    const c = m.L.circles.find(k => k.id === tr.id);
    if (c && !c.alert) assert(tr.steps.every(s => s.color === c.color) && tr.ties.every(s => s.color === c.color), `${c.pr.name}: its trail in its hue`);
  }
  const insp = w.monitor().describe();
  assert(insp.procs.every(p => p.color === (before.get(p.id) ?? (P.procs.find(x => x.id === p.id).outside ? "#7d8a83" : "#6f9a7e"))), "the Inspector's list in the same hues (gone ones dim)");
  // An exec: the same circle, the newer name, the same hue; the others keep theirs.
  const next = JSON.parse(JSON.stringify(P)), ex = next.procs.find(p => p.running && !p.outside && before.has(p.id));
  ex.name = "rustc-exec";
  next.seq = P.seq + 1;
  w.core.push(next);
  t = await w.frame();
  for (const c of on()) if (before.has(c.id)) assert.equal(c.color, before.get(c.id), `${c.pr.name}: its hue kept across pictures${c.id === ex.id ? " and through its exec" : ""}`);
  assert.equal(m.L.circles.find(c => c.id === ex.id).pr.name, "rustc-exec", "(the exec's newer name)");
  // Alerts stay red: the alarmed circle's ring, its trail turning red toward it.
  const al = m.L.circles.find(c => c.alert);
  assert(al, "a circle with an alert");
  const el = w.byId(al.id, t);
  assert(el.kidsResolved.some(k => opv(k, "border_color") === "#ff6b6b"), "its red ring");
  const atr = m.L.trails.find(x => x.id === al.id);
  if (atr?.steps.length) assert.equal(atr.steps.at(-1).color, w.mod.look.mix(al.color, "#ff6b6b", 1), "its trail red at its end");
  // Outsiders: gray rings, no trail.
  const out = m.L.circles.find(c => c.pr.outside);
  assert(out && out.color === "#7d8a83" && !m.L.trails.some(x => x.id === out.id), "an outsider gray, no trail");
  noErrors(w);
  pass("a color per process on the map: each circle on screen its own hue (fill, name, trail, the Inspector's list), kept across pictures and through an exec; alerts' rings and trails red; outsiders gray rings without trails");
}

{
  // The boxes (the owner's choice (a), Dec 10 2026): every place that colored by what was done follows the process
  // that touched it last, with an icon for what was done; sensitive files and alerts stay red; the fade as it was.
  const P = picture("families");
  const w = await world({ pics: [P], claim: false });
  let t = await w.frame();
  const m = w.monitor(), L = m.L, hueOf = id => L.circles.find(c => c.id === id)?.color;
  const last = e => [...(e.who ?? [])].sort((x, y) => y[3] - x[3])[0]?.[0];
  let n = 0;
  for (const x of L.order.filter(x => x.did)) {
    const pr = P.procs.find(p => p.id === last(x.entry)), want = !pr ? null : pr.outside ? "#7d8a83" : hueOf(pr.id) ?? null;
    assert.equal(x.by, want, `${x.path}: its last toucher's color (${pr?.name})`);
    if (want && want !== "#7d8a83") n++;
  }
  assert(n >= 3, "boxes, folders and outside boxes in their processes' hues");
  // A folded folder's dots and its badge in its toucher's color, its icon before the badge.
  const tgt = L.order.find(x => x.path === "target"), field = L.fields.find(f => f.path === "target"), cargo = P.procs.find(p => p.name === "cargo");
  assert(tgt.by === hueOf(cargo.id) && field.color === hueOf(cargo.id), "target (written by cargo): cargo's color, its dots too");
  assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/pencil.svg" && opv(n, "text_color") === tgt.by), "a pencil in cargo's color on it");
  // An outside box: its toucher's color and icon; a sensitive one red, its icon in the sensitive color.
  const tmp = L.oboxes.find(b => b.path === "$TMPDIR/rustdoctest"), key = L.oboxes.find(b => b.sensitive);
  assert(tmp.by === hueOf(cargo.id) && opv(w.byId(tmp.id, t), "border_color") === w.mod.look.mix("#16241c", tmp.by, 0.22 + 0.78 * tmp.s), "an outside box in cargo's color");
  assert.equal(opv(w.byId(key.id, t), "border_color"), "#ff6b6b", "a sensitive file stays red");
  assert(t.all.some(n => n.kind === "svg" && opv(n, "src") === "mods/comet/icons/eye.svg" && opv(n, "text_color") === "#ffd6d6"), "its eye (read) in the sensitive color");
  // The fade as before: the box's tint from its brightness.
  const a = L.boxes.find(b => b.path === "src/a.rs");
  assert.deepEqual([opv(w.byId(a.id, t), "bg"), opv(w.byId(a.id, t), "border_color")], [w.mod.look.mix("#16241c", a.by, 0.05 + 0.17 * a.s), w.mod.look.mix("#16241c", a.by, 0.22 + 0.78 * a.s)], "the fade as it was");
  // The Inspector for a file: who touched it, each row its process's color and an icon for what it did.
  await w.click("file:src/a.rs");
  t = await w.frame();
  const rows = sub(w.byId("comet-inspector")).filter(x => String(S.idOf(x) ?? "").startsWith("insp-who:"));
  assert(rows.length >= 2, "who touched src/a.rs");
  for (const r of rows) {
    const id = S.idOf(r).slice(9), c = P.procs.find(p => p.id === id), col = hueOf(id) ?? (c?.outside ? "#7d8a83" : "#6f9a7e");
    const kids = sub(r);
    assert(kids.some(k => k.kind === "svg" && /icons\/(eye|pencil|plus)\.svg$/.test(opv(k, "src")) && opv(k, "text_color") === col), `${c?.name}: its icon in its color`);
    assert(kids.some(k => /^(read|written|new|deleted)/.test(text(k)) && opv(k, "text_color") === col), `${c?.name}: what it did in its color`);
  }
  // The Inspector for a process: its read and written counts in its own color.
  await w.click(`core:${cargo.id}`);
  t = await w.frame();
  const ins = sub(w.byId("comet-inspector"));
  const kinded = ins.filter(k => ["#6fe3d3", "#ffb547"].includes(String(opv(k, "text_color"))) && opv(k, "text_color") !== hueOf(cargo.id));
  assert(!kinded.length && ins.some(k => text(k) === "written" && opv(k, "text_color") === hueOf(cargo.id)), `cargo's counts in cargo's color (${hueOf(cargo.id)}), not by what was done: ${kinded.map(k => text(k) + " " + opv(k, "text_color"))}`);
  noErrors(w);
  pass("boxes in their processes' colors (the owner's choice a): every touched box, folder, folded field and outside box the color of the process that touched it last, with an icon for what was done (eye, pencil, plus); sensitive files red; the fade as before; the Inspector's who rows and a process's counts in the process's color");
}
{
  // The strip: its boxes in their last toucher's colors, with the icon.
  const P = picture("families");
  const w = await world({ pics: [P], claim: false });
  await w.frame();
  await w.click("dir:src");
  await w.key("l");
  let t = await w.frame();
  const m = w.monitor(), S0 = m.L.strip;
  if (S0) {
    assert(S0.items.some(x => x.did && w.mod.look.PALETTE.includes(x.by)), `the strip's boxes in their processes' hues: ${S0.items.map(x => x.path + " " + x.by)}`);
    for (const b of S0.items.filter(x => x.did && !x.sensitive)) {
      const el = sub(w.byId("strip")).find(x => S.idOf(x) === b.id);
      assert(el && sub(el).some(k => k.kind === "svg" && opv(k, "text_color") === (b.by ?? "#6f9a7e")), `${b.path}: on the strip, its icon in its toucher's color`);
    }
    pass("the strip's boxes in their last toucher's colors, each with its icon");
  } else pass("the strip (none shown for src in this picture)");
  noErrors(w);
}

// ---- the stub refuses what Herdr refuses -------------------------------------------
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  assert.throws(() => S.div().no_such_method(), /isn't a builder method/, "a method Herdr doesn't have");
  assert.throws(() => S.div().bg("red"), /#hex/, "a color that isn't #hex");
  assert.throws(() => S.div().w(NaN), /not a length/, "NaN as a length");
  assert.throws(() => S.div().rounded("50%"), /absolute length/);
  assert.throws(() => S.div().spring("color"), /can't move/);
  assert.throws(() => S.run("layout.switch", { nam: "ram" }), /takes no argument/);
  assert.throws(() => S.run("tab.new", { space: 3 }), /must be a string/);
  const e = S.div(); S.div().child(e);
  assert.throws(() => S.div().child(e), /used twice/);
  assert.throws(() => Math.max(...new Array(70000).fill(1)), /too many arguments/);
  let stale = null;
  S.call(w.monitor().top.view, "event", cx => { stale = cx; });
  assert.throws(() => stale.notify(), /no longer valid/);
  pass("the stub refuses what Herdr refuses: unknown builder methods, non-#hex colors, NaN lengths, % corners, motion on a property that can't move, run() arguments Herdr doesn't take, an element used twice, over 65,535 call arguments, a cx kept past its call");
}

// ---- the visible set (view.js; contract.md, the comets pass): the search bar, the kind chips, the comet count,
// ---- where they came from, the touched view's life, packed and fixed, programs' own files ----
{
  const { view: V, layout: Lm } = await (await import("./harness.mjs")).loadMod();
  // Smart case: no capital, any case; a capital, exactly; an invalid pattern says so.
  assert.equal(V.pattern("cargo").re.test("Cargo test"), true, "no capital: any case");
  assert.equal(V.pattern("Cargo").re.test("cargo test"), false, "a capital: that case");
  assert.equal(V.pattern("Cargo").re.test("Cargo test"), true);
  assert.deepEqual([V.pattern("(").ok, V.pattern("").ok, V.pattern("").re], [false, true, null], "an invalid pattern isn't ok; no text is no filter");
  // The fold rule's examples (contract.md): a name without its leading dot starts with the program's or the agent's.
  assert.deepEqual([V.progName("kiro-cli"), V.progName("python3.12"), V.progName("Cargo"), V.progName("node-18")], ["kiro", "python", "cargo", "node"]);
  for (const [path, names, want] of [["~/.kiro/logs/x.log", ["kiro"], true], ["~/Library/Application Support/kiro-cli/data.db", ["kiro"], true],
    ["$TMPDIR/kiro-log", ["kiro"], true], ["~/.zshenv", ["zsh"], true], ["~/.cargo/registry/index", ["cargo"], true], ["~/.gitconfig", ["cargo"], false],
    ["~/.cargo/registry", ["git"], false], ["/private/etc/ssl/openssl.cnf", ["cargo"], false], ["~/.sh_history", ["s"], false]])
    assert.equal(V.ownedBy(path, names), want, `${path} for ${names}`);
  const T = 1796731741000;
  const busy = n => ({ read: Array(30).fill(0).map((_, i) => i >= 20 ? n : 0), written: Array(30).fill(0) });
  const pic = () => ({ seq: 3, at: T, space: { id: "sp1", name: "web", folder: "/w", always: false, agents: ["kiro"] }, unseen: 1, hidden_reads: 0, missed: 0,
    procs: [
      { id: "A", name: "kiro", argv: ["kiro", "chat"], agent: "kiro", parent: null, running: true, started: T - 60000, at: "src/a.rs", trail: [["src/b.rs", T - 9000], ["src/a.rs", T - 1000]],
        files: [["src/a.rs", 2, T - 1000], ["~/.kiro/logs/x.log", 1, T - 100]], last30: busy(1) },
      { id: "B", name: "bash", argv: ["/bin/bash", "-c", "cargo test"], agent: "kiro", parent: "A", running: true, started: T - 50000, at: null, files: [], last30: busy(0) },
      { id: "C", name: "cargo", argv: ["cargo", "test", "-q"], agent: "kiro", parent: "B", running: true, started: T - 40000, at: "target", trail: [["src/b.rs", T - 30000], ["target", T - 200]],
        files: [["target", 40, T - 200], ["src/b.rs", 1, T - 30000], ["~/.cargo/registry", 3, T - 20000]], last30: busy(9) },
      { id: "D", name: "Git", argv: ["git", "status"], agent: "kiro", parent: "B", running: true, started: T - 30000, at: "src/c.rs", trail: [["src/c.rs", T - 20000]],
        files: [["src/c.rs", 1, T - 20000]], last30: busy(3) },
      { id: "E", name: "cat", argv: ["cat", "~/.ssh/id"], agent: "kiro", parent: "B", running: true, started: T - 5000, at: "~/.ssh/id", files: [["~/.ssh/id", 1, T - 4000]], last30: busy(0) },
    ],
    files: [
      { path: "src", folder: true },
      { path: "src/a.rs", did: "write", last: T - 1000, score: 2, who: [["A", "write", 2, T - 1000]] },
      { path: "src/b.rs", did: "read", last: T - 9000, score: 1, who: [["A", "read", 1, T - 9000], ["C", "read", 1, T - 30000]] },
      { path: "src/c.rs", did: "new", last: T - 20000, score: 1, who: [["D", "new", 1, T - 20000]] },
      { path: "src/old.rs" },
      { path: "src/gone.rs", did: "write", last: T - 3000, gone: T - 2000, who: [["A", "write", 1, T - 3000]] },
      { path: "target", folder: true, folded: true, count: 120, cells: [0, 1, 0.5], did: "write", last: T - 200, score: 40, who: [["C", "write", 40, T - 200]] },
    ],
    outside: [
      { path: "~/.cargo/registry", did: "read", last: T - 20000, score: 3, who: [["C", "read", 3, T - 20000]] },
      { path: "~/.kiro/logs/x.log", did: "write", last: T - 100, score: 1, who: [["A", "write", 1, T - 100]] },
      { path: "~/.ssh/id", did: "read", last: T - 4000, score: 1, sensitive: true, who: [["E", "read", 1, T - 4000]] },
      { path: "/private/etc/ssl/openssl.cnf", did: "read", last: T - 30000, score: 1, who: [["C", "read", 1, T - 30000]] },
    ],
    alerts: [{ path: "~/.ssh/id", proc: "E", at: T - 4000 }] });
  const ids = s => [...s].sort();
  // Nothing filters in the whole space with no own files: null (everything, as before).
  // ((H1) Not null any more: the whole space dims each box by its ticks left.)
  { const p = pic(); p.outside = p.outside.filter(e => !e.path.includes(".cargo") && !e.path.includes(".kiro")); const v = V.visibleSet(p, { whole: true });
    assert(v.boxes === null && v.lit === null && v.dim.size === 0 && v.procs.size === p.procs.length && v.ticks.get("src/a.rs") > 0, "nothing narrows: everything, each box with its ticks left"); }
  // Programs' own files: folded into the comet's count, not boxes; a sensitive or alerted one stays a box.
  {
    const v = V.visibleSet(pic(), { whole: true });
    assert.deepEqual(ids(v.own.keys()), ["A", "C"]);
    assert.deepEqual([v.own.get("C").count, v.own.get("C").paths, v.own.get("A").paths], [1, ["~/.cargo/registry"], ["~/.kiro/logs/x.log"]], "cargo's ~/.cargo, kiro's ~/.kiro (by its program and its agent)");
    assert(!v.boxes.has("~/.cargo/registry") && !v.boxes.has("~/.kiro/logs/x.log") && v.boxes.has("~/.ssh/id") && v.boxes.has("/private/etc/ssl/openssl.cnf") && v.boxes.has("src/old.rs"), "own files aren't boxes; the rest of the whole space is");
    const L = Lm.layout(pic(), { width: 1200, now: T, visible: v });
    assert.deepEqual(L.oboxes.map(b => b.path).sort(), ["/private/etc/ssl/openssl.cnf", "~/.ssh/id"], "the map draws no box for them");
    assert.deepEqual(L.circles.find(c => c.id === "C").own, { count: 1, paths: ["~/.cargo/registry"] }, "the comet carries its own files' count");
    // By its agent's name too (a node that runs for kiro), and never a sensitive file (it stays a box, alert or not).
    const p = pic();
    p.procs.push({ id: "N", name: "node", argv: ["node", "x.js"], agent: "kiro", parent: "A", running: true, started: T - 1000, at: null, files: [["~/.kiro/cache", 1, T - 900]] });
    p.outside.push({ path: "~/.kiro/cache", did: "read", last: T - 900, score: 1, who: [["N", "read", 1, T - 900]] },
      { path: "~/.node/known", did: "read", last: T - 900, score: 1, sensitive: true, who: [["N", "read", 1, T - 900]] });
    const n = V.visibleSet(p, { whole: true });
    assert.deepEqual([n.own.get("N")?.paths, n.boxes.has("~/.node/known")], [["~/.kiro/cache"], true], "node for kiro: kiro's file is its own; a sensitive one stays a box");
    const W = Lm.layout(pic(), { width: 1200, now: T });
    assert.equal(W.oboxes.length, 4, "(without the visible set, all four)");
    assert(W.circles.every(c => !c.own && !c.dim));
  }
  // The search bar: name or command line, smart case; where they came from dim; an alert always shows.
  {
    const v = V.visibleSet(pic(), { whole: true, find: "cargo" });
    assert.deepEqual([ids(v.procs), ids(v.dim), v.matches], [["B", "C", "E"], ["A"], 2], "cargo (by name) and bash -c cargo (by its command line); cat for its alert; kiro dim");
    assert.deepEqual(ids(V.visibleSet(pic(), { whole: true, find: "git" }).procs), ["D", "E"], "no capital: Git matches git");
    assert.deepEqual(ids(V.visibleSet(pic(), { whole: true, find: "Git status" }).procs), ["E"], "a capital: exactly (Git's command line is git status)");
    assert.deepEqual(ids(V.visibleSet(pic(), { whole: true, find: "Git" }).procs), ["D", "E"], "a capital matches its name");
    assert(v.lit.has("target") && v.lit.has("src/b.rs") && !v.lit.has("src/a.rs") && v.lit.has("~/.ssh/id"), "lit: what the shown comets touched, and the alerted file");
    const L = Lm.layout(pic(), { width: 1200, now: T, visible: v });
    const byP = p => L.byPath.get(p);
    assert.deepEqual([byP("src/a.rs").unlit, byP("src/a.rs").did, byP("src/b.rs").did, byP("target").did], [true, null, "read", "write"], "the rest drawn plain, in their places");
    const k = L.circles.find(c => c.id === "A");
    assert(k && k.dim && !L.trails.some(t => t.id === "A"), "kiro, where cargo came from: a dim head with no trail");
    assert(L.trails.some(t => t.id === "C") && !L.circles.some(c => c.id === "D"), "cargo's trail; git hidden");
  }
  // The kind chips: reads only lights where something was read, trails only through those, hides who read nothing.
  {
    const v = V.visibleSet(pic(), { whole: true, kinds: ["read"] });
    assert.deepEqual(ids(v.procs), ["A", "C", "E"], "kiro, cargo and cat read; git made a new file only");
    assert.deepEqual([...v.lit].sort(), ["/private/etc/ssl/openssl.cnf", "src/b.rs", "~/.ssh/id"], "only the reads lit");
    const L = Lm.layout(pic(), { width: 1200, now: T, visible: v });
    assert.equal(L.byPath.get("src/a.rs").unlit, true);
    assert.equal(V.visibleSet(pic(), { whole: true, kinds: ["read", "write", "new", "gone"] })?.lit ?? null, null, "all four: no chip narrows");
    const g = V.visibleSet(pic(), { whole: true, kinds: ["gone"] });
    assert.deepEqual([ids(g.procs), [...g.lit].sort()], [["A", "E"], ["src/gone.rs", "~/.ssh/id"]], "deleted: the deleted box, by the last to touch it (and the alert)");
  }
  // The comet count: busiest over the last 10 s (running first) or the most recent; the picked one always; after the search bar.
  {
    assert.deepEqual(ids(V.visibleSet(pic(), { whole: true, count: 1 }).procs), ["C", "E"], "1 busiest: cargo (and cat's alert)");
    assert.deepEqual(ids(V.visibleSet(pic(), { whole: true, count: 2 }).procs), ["C", "D", "E"]);
    assert.deepEqual(ids(V.visibleSet(pic(), { whole: true, count: 1, rank: "recent" }).procs), ["A", "E"], "1 most recent: kiro (its log, 0.1 s ago)");
    assert.deepEqual(ids(V.visibleSet(pic(), { whole: true, count: 1, pick: "D" }).procs), ["C", "D", "E"], "the picked comet always shows");
    assert.deepEqual(ids(V.visibleSet(pic(), { whole: true, count: 1, find: "git|kiro" }).procs), ["D", "E"], "the count after the search bar: of kiro and git, git is busier");
    const p = pic(); p.procs[2].running = false; p.procs[2].ended = T - 100;
    assert.deepEqual(ids(V.visibleSet(p, { whole: true, count: 1 }).procs), ["D", "E"], "running ones first");
  }
  // The touched view: a box only while it has ticks left (H1: a new box 60, a tick a second), dimming; an alerted file
  // until it's seen; stopped ticks: none goes.
  {
    const p = pic(), at = s => V.visibleSet(p, { now: T + s * 1000 });
    assert.deepEqual([...at(0).boxes].sort(), ["/private/etc/ssl/openssl.cnf", "src/a.rs", "src/b.rs", "src/c.rs", "src/gone.rs", "target", "~/.ssh/id"], "touched ones only (no src/old.rs, no own files)");
    assert(at(0).ticks.get("src/a.rs") > at(30).ticks.get("src/a.rs"), "it dims as its ticks go");
    assert.equal(at(25).boxes.has("/private/etc/ssl/openssl.cnf"), true, "touched 55 s ago: still there");
    assert.equal(at(31).boxes.has("/private/etc/ssl/openssl.cnf"), false, "61 s ago: gone");
    assert.equal(at(3600).boxes.has("~/.ssh/id"), true, "an alerted file stays while its alert is unseen");
    { const q = pic(); q.procs[4].at = null; assert.equal(V.visibleSet(q, { now: T + 3600000 }).boxes.has("~/.ssh/id"), true, "(by its alert alone, nothing on it)"); }
    p.unseen = 0;
    assert.equal(at(3600).boxes.has("~/.ssh/id"), true, "(its comet still sits on it)");
    p.procs[4].at = null;
    assert.equal(at(3600).boxes.has("~/.ssh/id"), false, "seen, and nothing on it: it goes");
    assert.equal(at(3600).boxes.has("target"), true, "a comet's box stays while it's on it");
    assert.equal(V.visibleSet(p, { now: T + 7200000, ticks: { tick_s: null } }).boxes.has("/private/etc/ssl/openssl.cnf"), true, "the ticks stopped: it stays");
    const L = Lm.layout(p, { width: 1200, now: T + 30000, visible: at(30) });
    assert(!L.byPath.has("src/old.rs") && L.byPath.has("src/a.rs") && near(L.byPath.get("src/a.rs").s, 0.15 + 0.85 * at(30).ticks.get("src/a.rs") / 180, 1e-9), "the map: untouched ones not drawn, the touched dimmed by their ticks left");
  }
  // Fixed keeps the whole listing's places; packed lays out only them.
  {
    const p = pic(), whole = Lm.layout(p, { width: 1200, now: T });
    const fixed = Lm.layout(p, { width: 1200, now: T, visible: V.visibleSet(p, { now: T, places: "fixed" }) });
    const packed = Lm.layout(p, { width: 1200, now: T, visible: V.visibleSet(p, { now: T, places: "packed" }) });
    assert.deepEqual([fixed.byPath.get("src/c.rs").x, fixed.byPath.get("src/c.rs").y], [whole.byPath.get("src/c.rs").x, whole.byPath.get("src/c.rs").y], "fixed: the same place");
    assert(!fixed.byPath.has("src/old.rs") && !packed.byPath.has("src/old.rs"));
    const was = whole.byPath.get("src/gone.rs"), now = packed.byPath.get("src/gone.rs"), still = fixed.byPath.get("src/gone.rs");
    assert(now.x < was.x && still.x === was.x, "packed: src/old.rs's place is taken by the next one; fixed: it stays empty");
    assert.equal(V.visibleSet(p, { now: T, places: "packed", whole: true })?.packed, false, "the whole space is never packed");
    // (The merge: the touched view, fixed or packed, leaves the strip where idle agents rest, as the whole space does:
    // the frame and the band start at x = 96, every box right of it.)
    const GUT = (await (await import("./harness.mjs")).loadMod()).comets.GUT;
    for (const [what, Lx] of [["whole", whole], ["fixed", fixed], ["packed", packed]]) {
      assert(Lx.frame.x === GUT && Lx.band.x === GUT, `${what}: the frame and the band at x ${GUT} (${Lx.frame.x}, ${Lx.band.x})`);
      assert([...Lx.boxes, ...Lx.oboxes].every(b => b.x >= GUT), `${what}: every box right of the strip`);
    }
  }
  pass("the visible set (view.js): smart-case search over names and command lines; the kind chips (reads only, deleted); the comet count (busiest, most recent, the picked one, after the search bar, running first); dim ancestors without tails; alerts always; the touched view's life on a stepped clock; fixed and packed; programs' own files folded into the comet's count");
}

// ---- the merge: one settings reader (the drawing's trail style and the filters' settings), only for a copy that asks
// comet-core: none without a mark, once as a copy that follows a mark first asks for a picture, again on a newer
// comet.settings.at
{
  const w = await world({ pics: [FAM], shared: { "comet.mark": null } });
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
  pass("the merge: one settings reader, only for a copy that asks comet-core (none with no mark, once as a copy that follows a mark first asks for a picture, once again on each newer comet.settings.at)");
}
// ---- the merge: one menu at a time (B1's mark list and Dock where?, B2's kind chips' menu)
{
  const w = await world({ pics: [FAM] });
  await w.frame();
  const m = w.monitor();
  await w.key("e", { key_char: "e" });
  assert(m.filters.menu && !m.menu, "e opens the kind chips' menu");
  await w.click("top-chip");
  await w.frame();
  assert(m.menu?.kind === "mark" && !m.filters.menu, "the mark chip's list opens and the kind menu closes");
  m.filters.openMenu(w.cx ?? null);
  await w.frame();
  assert(m.filters.menu && !m.menu, "the kind menu opens and the mark's list closes");
  noErrors(w);
  pass("the merge: one menu at a time (the mark's list or Dock where?, and the kind chips' menu, close each other)");
}
// ---- the filters (filter.js; contract.md, the comets pass): A, { }, f and the search bar, e's menu, comet.place,
// ---- the settings they use ----
{
  const w = await world({ pics: [CAT], whole: false });
  await w.frame();
  const m = w.monitor(), F = m.filters, place = () => w.h.shared.get(`comet.place.${RIFT}`) ?? {};
  const FIELDS = ["whole", "find", "kinds", "count"], kept = () => FIELDS.filter(k => k in place());
  const say = () => text(w.byId("hint-text"));
  assert.equal(F.whole, false, "the touched view by default");
  assert.deepEqual(kept(), [], "none of them kept while they're the defaults");
  // The settings: read once the copy asks comet-core (after its first next), again on a newer comet.settings.at.
  const settingsCalls = () => w.core.calls.filter(c => c[0] === "settings").length;
  assert.equal(settingsCalls(), 1, "read once as the copy starts");
  assert(w.core.calls.findIndex(c => c[0] === "settings") > w.core.calls.findIndex(c => c[0] === "next"), "after it asked for a picture");
  w.core.settings.rank = "recent"; w.core.settings.box_life_s = null; w.core.settings.places = "packed";
  await w.frame();
  assert.equal(settingsCalls(), 1, "not again while comet.settings.at is the same");
  S.setShared("comet.settings.at", Date.now() + 1);
  await w.frame(); await w.frame(10);
  assert.equal(settingsCalls(), 2, "again on a newer comet.settings.at");
  assert.deepEqual([F.settings.rank, F.settings.box_life_s, F.settings.places], ["recent", null, "packed"], "the filters use the new settings");
  assert(F.last && F.last.packed === true, "the visible set follows them (packed)");
  // A: the whole space, kept as whole: true; again: the touched view, and whole is gone from the place.
  const before = m.L.oboxes.length;
  await w.key("shift-a", { key: "a", key_char: "A", modifiers: { shift: true } });
  assert.equal(F.whole, true);
  assert.equal(place().whole, true, "whole: true while the whole space shows");
  assert(m.L.oboxes.length >= before, "the whole space draws every outside place (but programs' own)");
  assert(say().startsWith("The whole space"), say());
  await w.key("shift-a", { key: "a", key_char: "A", modifiers: { shift: true } });
  assert.equal(F.whole, false);
  assert.deepEqual(kept(), [], "back to the touched view: whole left out of the place");
  // { }: from all, one fewer than are drawn; down to 1; } up to 20, then all.
  const drawn = m.L.circles.filter(c => !c.dim).length;
  assert(drawn >= 3, `the scene draws several comets (${drawn})`);
  await w.key("{", { key_char: "{" });
  assert.equal(F.count, drawn - 1, "{ from all: one fewer than are drawn");
  assert.equal(place().count, drawn - 1, "kept as count");
  assert(F.last.procs.size <= drawn, `the count, and cat for its alert (${F.last.procs.size})`);
  for (let i = 0; i < 25; i++) await w.key("{", { key_char: "{" });
  assert.equal(F.count, 1, "down to 1");
  assert.equal(say(), "1 comet: the fewest");
  for (let i = 0; i < 19; i++) await w.key("}", { key_char: "}" });
  assert.equal(F.count, 20, "} up to 20");
  await w.key("}", { key_char: "}" });
  assert.equal(F.count, null, "then all");
  assert(!("count" in place()), "all: count left out of the place");
  await w.key("}", { key_char: "}" });
  assert.equal(say(), "Every comet shows: the most");
  // f: typing goes to the search bar (j too); Esc leaves it keeping the filter; Esc again clears it.
  const sel0 = m.sel;
  await w.key("f", { key_char: "f" });
  assert.equal(F.typing, true, "f puts the cursor in the search bar");
  for (const ch of "cargj") await w.key(ch, { key_char: ch });
  await w.key("backspace");
  await w.key("o", { key_char: "o" });
  assert.deepEqual([F.find, F.good, m.sel], ["cargo", "cargo", sel0], "typed into the bar (j, k and the rest don't move the pick)");
  assert(!("find" in place()), "not written at each key (each write redraws every mod)");
  const shownNames = () => [...F.last.procs].map(id => CAT.procs.find(p => p.id === id).name).sort();
  assert(shownNames().includes("cargo") && !shownNames().includes("nvim") && !shownNames().includes("git"), `cargo's comets: ${shownNames()}`);
  assert(shownNames().includes("cat"), "cat for its alert");
  await w.key("(", { key_char: "(" });
  assert.deepEqual([F.find, F.good, F.bad()], ["cargo(", "cargo", true], "an invalid pattern keeps the last good filter");
  assert(shownNames().includes("cargo") && !shownNames().includes("nvim"), "(still cargo's)");
  await w.key("backspace");
  await w.key("escape");
  assert.deepEqual([F.typing, F.find], [false, "cargo"], "Esc leaves the bar, the filter kept");
  assert.equal(place().find, "cargo", "kept in the place as the bar is left");
  await w.key("escape");
  assert.deepEqual([F.find, F.good], ["", ""], "Esc again clears it");
  assert(!("find" in place()), "and the place forgets it");
  assert.equal(F.last === null || F.last.matches === null, true, "no search: no match count");
  // e: the kinds as a menu: j k, Enter alone (again: all), Space adds or removes, Esc.
  await w.key("e", { key_char: "e" });
  assert.deepEqual(F.menu, { at: 0 }, "e opens the menu on read");
  await w.key("j", { key_char: "j" });
  await w.key("enter");
  assert.deepEqual([F.menu, F.kinds, place().kinds], [null, ["write"], ["write"]], "Enter: written alone, the menu closed, kept");
  await w.key("e", { key_char: "e" });
  await w.key("space", { key_char: " " });
  assert.deepEqual(F.kinds, ["read", "write"], "Space adds read");
  await w.key("k", { key_char: "k" });
  await w.key("space", { key_char: " " });
  assert.deepEqual(F.kinds, ["read", "write", "gone"], "k wraps to deleted; Space adds it");
  await w.key("k", { key_char: "k" });
  await w.key("space", { key_char: " " });
  assert.equal(F.kinds, null, "all four: every kind (left out of the place)");
  assert(!("kinds" in place()));
  await w.key("escape");
  assert.equal(F.menu, null, "Esc closes the menu");
  await w.key("e", { key_char: "e" });
  await w.key("enter");
  assert.deepEqual(F.kinds, ["read"], "read alone");
  await w.key("e", { key_char: "e" });
  await w.key("enter");
  assert.equal(F.kinds, null, "read alone again: all");
  noErrors(w);
}
{
  // Restored from comet.place; an invalid find kept as text, no filter.
  const w = await world({ pics: [CAT], shared: { [`comet.place.${RIFT}`]: { folder: "", sel: null, nest: 2, whole: true, find: "git", kinds: ["read", "bogus"], count: 99 } } });
  await w.frame();
  const F = w.monitor().filters;
  assert.deepEqual([F.whole, F.find, F.good, F.kinds, F.count], [true, "git", "git", ["read"], 20], "restored (a count over 20 is 20; unknown kinds dropped)");
  const w2 = await world({ pics: [CAT], shared: { [`comet.place.${RIFT}`]: { find: "(" } } });
  await w2.frame();
  const F2 = w2.monitor().filters;
  assert.deepEqual([F2.find, F2.good, F2.bad()], ["(", "", true], "an invalid find: kept as text, no filter");
  // ((RX3) Before any pass too: visible() drops a good one pattern() no longer takes, but restore() never takes it.)
  const w2b = await world({ pics: [CAT], start: false, shared: { [`comet.place.${RIFT}`]: { find: "(" } } });
  w2b.open();
  assert.deepEqual([w2b.monitor().filters.find, w2b.monitor().filters.good], ["(", ""], "restore() never takes an invalid find");
  // ((Merge 6) Nor one JS's RegExp takes but rx.js refuses, a backreference: muts-merge4 Z5 (restore() asking JS's
  // RegExp) survived without it, visible() dropping it at the first pass.)
  const w2c = await world({ pics: [CAT], start: false, shared: { [`comet.place.${RIFT}`]: { find: "(cargo)\\1" } } });
  w2c.open();
  assert.deepEqual([w2c.monitor().filters.find, w2c.monitor().filters.good], ["(cargo)\\1", ""], "restore() never takes a pattern rx.js refuses (a backreference JS's RegExp takes)");
  // An engine before the five settings: the defaults.
  const w3 = await world({ pics: [CAT] });
  w3.core.noView = true;
  w3.core.settings.rank = "recent";
  S.setShared("comet.settings.at", Date.now() + 5);
  await w3.frame(); await w3.frame(10);
  assert.deepEqual(w3.monitor().filters.settings, w3.mod.view.DEFAULTS, "an older engine: the defaults");
  noErrors(w3);
  pass("the filters (filter.js): A the whole space or the touched view (whole: true kept only while on); { } from all to one fewer than drawn, down to 1, up to 20 then all; f typing (j too), an invalid pattern keeping the last good one, Esc keeps, Esc again clears, written as the bar is left; e's menu (j k, Enter alone and again all, Space adds or removes, Esc); restored from comet.place; the settings read after the first next and on a newer comet.settings.at, the defaults from an older engine");
}
// ---- the search bar's matcher (rx.js; the comets pass, part RX): JS's regex syntax matched in linear time (no
// ---- pattern can freeze Herdr), its refusals in words, smart case, each text's answer kept, a kept pattern too ----
{
  const { view: V, rx: X } = await (await import("./harness.mjs")).loadMod();
  const yes = (p, t) => { const r = V.pattern(p); assert(r.ok, `${p}: ${r.error}`); return r.re.test(t); };
  // Each supported piece, with JS's meaning.
  for (const [p, t, want] of [
    ["cargo", "cargo test", true], ["carg0", "cargo", false], ["a.c", "abc", true], ["a.c", "a\nc", false], ["a.c", "a\rc", false], ["a.c", "a\u2028c", false],
    ["[abc]x", "bx", true], ["[a-c]x", "dx", false], ["[^a-c]x", "dx", true], ["[^a-c]x", "cx", false], ["[\\d_]+$", "v_12", true], ["[\\]]", "]", true], ["[a\\-z]", "-", true],
    ["[-a]", "-", true], ["[a-]", "-", true], ["[^]", "\n", true], ["[]", "a", false], ["[\\b]", "\b", true], ["[.]", "a", false],
    ["\\d+", "v12", true], ["\\d", "v", false], ["\\D", "1", false], ["\\w+", "_x", true], ["\\W", "abc", false], ["\\s", "a\tb", true], ["\\s", "a\u00a0b", true], ["\\S", "  ", false],
    ["a\\.b", "a.b", true], ["a\\.b", "axb", false], ["\\\\", "a\\b", true], ["\\/x", "/x", true], ["\\t", "a\tb", true], ["\\n", "a\nb", true], ["\\r", "a\rb", true],
    ["\\x41", "A", true], ["\\u00e9", "\u00e9", true], ["\\0", "a\0", true], ["\\f\\v", "\f\v", true],
    ["^ab", "abc", true], ["^ab", "cab", false], ["ab$", "cab", true], ["ab$", "abc", false], ["^$", "", true], ["^a$", "b\na", false],
    ["\\bfoo\\b", "a foo b", true], ["\\bfoo\\b", "afoob", false], ["\\Bfoo", "afoo", true], ["\\Bfoo", "a foo", false],
    ["(ab)+c", "xababc", true], ["(?:ab)+c", "xac", false], ["(?<n>ab){2}", "abab", true], ["a|b", "b", true], ["(a|bc)d", "bcd", true], ["x(a|)y", "xy", true],
    ["a*b", "b", true], ["a+b", "b", false], ["a?b", "ab", true], ["a{2}", "xay", false], ["a{2}", "xaay", true], ["a{2,}", "aaaa", true], ["a{2,3}b", "aab", true], ["^a{2,3}$", "aaaa", false],
    ["a*?b", "aab", true], ["a+?b", "b", false], ["a??b", "b", true], ["a{2}?b", "aab", true], ["a{2,}?$", "aaa", true],
    ["a{", "a{", true], ["}x", "}x", true], ["]", "]", true], ["a{1,x}", "a{1,x}", true], ["(a*)*b", "aab", true], ["(|a)+$", "x", true],
    ["^a{2,3}$", "aaa", true], ["^(ab)+c$", "ababc", true], ["[zb]", "b", true], ["^\\w$", "_", true], ["x\\s", "x\u00a0", true],
    // (Any case as JS's i flag: a non-ASCII letter never as an ASCII one; final sigma as sigma, in a class too.)
    ["s", "\u017f", false], ["k", "\u212a", false], ["\u03c3", "\u03c2", true], ["[\u03c2]", "\u03c3", true], ["\u00e9", "\u00c9", true],
  ]) {
    assert.equal(yes(p, t), want, `${JSON.stringify(p)} on ${JSON.stringify(t)}`);
    assert.equal(new RegExp(p, V.pattern(p).re.ignoreCase ? "i" : "").test(t), want, `(JS agrees: ${JSON.stringify(p)})`);
  }
  // Refused, each in words the hint bar shows.
  for (const [p, words] of [["(a)\\1", "comet's search has no backreferences"], ["(?<n>a)\\k<n>", "comet's search has no backreferences"],
    ["a(?=b)", "comet's search has no lookahead or lookbehind"], ["a(?!b)", "comet's search has no lookahead or lookbehind"],
    ["(?<=a)b", "comet's search has no lookahead or lookbehind"], ["(?<!a)b", "comet's search has no lookahead or lookbehind"],
    ["a{101}", "comet's search counts up to 100"], ["a{2,101}", "comet's search counts up to 100"], ["a{101,}", "comet's search counts up to 100"],
    ["x".repeat(201), "comet's search takes up to 200 characters"], ["(\\S{100}){100}", "comet's search: too many repeats in one pattern"],
    ["\\p{L}", "comet's search doesn't know \\p"], ["\\cJ", "comet's search doesn't know \\c"], ["(?i:a)", "comet's search doesn't know (?i"], ["\\00", "comet's search has no octal escapes"],
    ["\\x4", "\\x takes two hex digits"], ["\\u12g4", "\\u takes four hex digits"], ["[\\d-z]", "a range in [ ] goes between two characters"],
    ["(", "a ( without its )"], ["a)", "a ) without its ("], ["[a", "a [ without its ]"], ["a\\", "a \\ at the end"], ["*a", "nothing to repeat"], ["a**", "nothing to repeat"],
    ["^*", "nothing to repeat"], ["\\b+", "nothing to repeat"], ["a{2}{3}", "nothing to repeat"], ["[z-a]", "a range out of order: z-a"], ["a{3,1}", "a count out of order: {3,1}"],
    ["(?<1>a)", "a group's name: a letter, then letters or digits, then >"], ["(?<n>a)(?<n>b)", "the group name n twice"]])
    assert.deepEqual(V.pattern(p), { ok: false, re: null, error: words }, JSON.stringify(p));
  assert(V.pattern("x".repeat(200)).ok && V.pattern("a{100}").ok && V.pattern("a{0,100}").ok, "200 characters and a count of 100 are fine");
  // Smart case: a capital written as itself makes it exact; escapes (\S \W \D \B) don't, non-ASCII capitals do.
  assert.equal(V.pattern("\\S+test").re.test("cargo unitTest"), true, "\\S+test: any case (the S is an escape's)");
  for (const p of ["\\S+test", "\\Wx", "\\Dx", "\\Bx", "\\x41"]) assert.equal(V.pattern(p).re.ignoreCase, true, `${p}: any case`);
  assert.equal(V.pattern("Test").re.test("cargo test"), false, "Test: exactly");
  assert.deepEqual([V.pattern("Ünit").re.ignoreCase, V.pattern("Ünit").re.test("cargo ünit"), V.pattern("ünit").re.test("cargo ÜNIT")], [false, false, true], "Ünit exactly; ünit any case");
  assert.deepEqual([V.pattern("[A-Z]x").re.ignoreCase, V.pattern("[a-z]x").re.test("Ax")], [false, true], "a capital in a class counts; [a-z] takes A any case");
  assert.equal(V.pattern("\u{10400}x").re.ignoreCase, false, "a capital outside the BMP (a surrogate pair) counts");
  // The differential test: seeded random patterns of the supported pieces, each on seeded random texts, any case and
  // exactly: every answer JS's RegExp's.
  const SEED = 20261210;
  let seed = SEED;
  const R = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(R() * a.length)];
  const LITS = ["a", "a", "b", "c", "A", "B", "k", "s", "i", "0", "1", " ", "-", "_", ",", "\u00e9", "\u00c9", "\u03c3", "{", "}", "]"];
  const ESCS = ["\\.", "\\-", "\\\\", "\\/", "\\(", "\\)", "\\[", "\\]", "\\{", "\\}", "\\*", "\\+", "\\?", "\\|", "\\^", "\\$", "\\t", "\\n", "\\x41", "\\x61", "\\u00e9", "\\u00c9", "\\u03a3"];
  const SETS = ["\\d", "\\D", "\\w", "\\W", "\\s", "\\S", "."];
  const ITEMS = ["a", "b", "A", "k", "S", "0", "_", " ", "\u00e9", "\u03c3", "\\d", "\\w", "\\s", "\\S", "\\W", "\\D", "\\]", "\\-", "\\\\", "\\b", ".", "a-c", "A-C", "0-9", "x-z", "\\x41-\\x43", "\u00e0-\u00ff", "^", "\u03c2"];
  const QS = ["*", "+", "?", "{2}", "{0,2}", "{1,}", "{2,3}", "{0}", "{1}"];
  const TEXT = ["a", "a", "a", "b", "b", "c", "A", "B", "C", "k", "K", "\u212a", "s", "S", "\u017f", "i", "I", "\u0130", "\u0131", "0", "1", " ", " ", "\t", "\n", "-", "_", ".", ",",
    "\u00e9", "\u00c9", "\u03c3", "\u03c2", "\u03a3", "\u00df", "{", "}", "]", "/", "\\", "x"];
  let names = 0;
  const cls = () => { const k = 1 + Math.floor(R() * 3); let s = R() < 0.3 ? "[^" : "["; for (let j = 0; j < k; j++) s += pick(ITEMS); return s + (R() < 0.15 ? "-" : "") + "]"; };
  const term = d => {
    const r = R();
    let a, q = true;
    if (r < 0.34) a = pick(LITS); else if (r < 0.44) a = pick(ESCS); else if (r < 0.57) a = pick(SETS); else if (r < 0.7) a = cls();
    else if (r < 0.8 || d <= 0) { a = pick(["^", "$", "\\b", "\\B"]); q = false; }
    else a = pick(["(", "(?:", `(?<g${names++}>`]) + alt(d - 1) + ")";
    return a + (q && R() < 0.35 ? pick(QS) + (R() < 0.25 ? "?" : "") : "");
  };
  const cat = d => { let s = ""; for (let j = Math.floor(R() * 5); j > 0; j--) s += term(d); return s; };
  function alt(d) { let s = cat(d); while (R() < 0.2) s += "|" + cat(d); return s; }
  let patterns = 0, checked = 0, matched = 0;
  // (RX2: a second seed too.)
  for (const S of [SEED, SEED + 1]) for (let n = 0, _ = (seed = S); n < 400; n++) {
    names = 0;
    const p = alt(2);
    const texts = Array.from({ length: 50 }, () => { let t = ""; for (let j = Math.floor(R() * 25); j > 0; j--) t += pick(TEXT); return t; });
    for (const fold of [false, true]) {
      let js = null, mine = null;
      try { js = new RegExp(p, fold ? "i" : ""); } catch { js = null; }
      try { mine = X.compile(p, fold); } catch { mine = null; }
      assert.equal(mine === null, js === null, `(seed ${S}, pattern ${n}) ${JSON.stringify(p)} fold ${fold}: refused by one of them only`);
      if (!js) continue;
      for (const t of texts) {
        const want = js.test(t);
        assert.equal(mine.test(t), want, `(seed ${S}, pattern ${n}) ${JSON.stringify(p)}${fold ? " any case" : ""} on ${JSON.stringify(t)}`);
        checked++; if (want) matched++;
      }
    }
    patterns++;
  }
  assert(checked >= 30000 && matched > checked * 0.1 && matched < checked * 0.9, `(the test means something: ${matched} of ${checked} answers yes)`);
  // In linear time: the patterns that make JS backtrack, each in a few ms (a short one first: JS's own takes seconds).
  const ms = (p, t) => { const re = V.pattern(p).re, t0 = performance.now(); const v = re.test(t); return [v, performance.now() - t0]; };
  // (Each text holds the letters the pattern needs, so the states are stepped over all of it, not skipped.)
  { const [v, took] = ms("(\\S+\\s*)+X", "X" + "a".repeat(26) + "!"); assert(!v && took < 50, `(\\S+\\s*)+X on 26 characters: ${took.toFixed(1)} ms`); }
  const a2000 = "a".repeat(2000), times = {};
  for (const [p, t, want] of [["(\\S+\\s*)+X", "X" + a2000 + "!", false], ["(a+)+b", "b" + a2000 + "!", false], ["(a|a)*b", a2000 + "b", true],
    [".*a.*b.*c", "ab".repeat(1000), false], ["\\S*\\S*\\S*X", a2000 + "X", true]]) {
    const [v, took] = ms(p, t);
    times[p] = Number(took.toFixed(2));
    assert(v === want && took < 100, `${p} on 2,000 characters: ${v}, ${took.toFixed(1)} ms`);
  }
  // A text without the letters the pattern needs in a row isn't stepped through (the bar's plain words cost nothing).
  { const re = V.pattern("ca.go\\sbuild").re; assert.deepEqual([re.need, re.run("x".repeat(5000)), re.run("CARGO BUILD")], ["build", false, true], "build needed; found any case"); }
  // Each text's answer kept while the pattern stays (a new picture only matches new processes), at most CACHE.
  {
    const re = V.pattern("ca.go\\s").re, run = re.run.bind(re);
    let runs = 0;
    re.run = t => { runs++; return run(t); };
    assert.deepEqual([re.test("cargo test"), re.test("cargo test"), re.test("nvim"), runs], [true, true, false, 2], "the same text answered once");
    assert.equal(V.pattern("ca.go\\s").re, re, "the same pattern: the same matcher, its answers with it");
    // (RX3) Bounded by characters (CACHE_CHARS, about 1 MB): many short texts all kept, long ones the newest that fit.
    for (let j = 0; j < 5000; j++) re.test(`t${j}`);
    assert.equal(re.seen.size, 5002, "5,000 short texts all kept");
    const L = "x".repeat(3990);
    for (let j = 0; j < 400; j++) re.test(`${L}${j}`);
    let sum = 0;
    for (const t of re.seen.keys()) sum += t.length;
    assert(re.chars === sum && sum <= X.CACHE_CHARS && sum > X.CACHE_CHARS - 4000 && re.seen.has(`${L}399`) && !re.seen.has(`${L}0`) && !re.seen.has("t0"),
      `no more than CACHE_CHARS kept (${sum} characters in ${re.seen.size} texts), the newest`);
    assert.notEqual(V.pattern("ca.go\\S").re.seen, re.seen, "another pattern starts afresh");
  }
  pass(`the search bar's matcher (rx.js): every supported piece as JS has it, each refusal in its words, smart case on literal capitals only (non-ASCII too), the differential test (seeds ${SEED} and ${SEED + 1}: ${patterns} patterns, ${checked} answers, ${matched} yes, as JS's), in linear time (ms on 2,000 characters: ${JSON.stringify(times)}), each text's answer kept`);
}
{
  // A pattern kept in comet.place comes back through the same matcher: one that backtracks for ages in JS's own takes
  // no time on a long command line; a refused one is kept as text, no filter, the hint bar saying why.
  const P = JSON.parse(JSON.stringify(CAT));
  const pr = JSON.parse(JSON.stringify(P.procs.find(p => p.name === "cat") ?? P.procs[0]));
  P.procs.push({ ...pr, id: "999@1", pid: 999, name: "rustc", argv: ["rustc", "a".repeat(2000) + "!"], parent: null });
  const t0 = performance.now();
  const w = await world({ pics: [P], shared: { [`comet.place.${RIFT}`]: { whole: true, find: "(\\S+\\s*)+X" } } });
  await w.frame(); await w.frame(10);
  const F = w.monitor().filters;
  assert.deepEqual([F.find, F.good, F.bad(), F.last?.matches, F.last?.procs.has("999@1")], ["(\\S+\\s*)+X", "(\\S+\\s*)+X", false, 1, false],
    "restored and matched: ld's command line (it has an X), not the long one");
  assert(performance.now() - t0 < 5000, `(in ${(performance.now() - t0).toFixed(0)} ms)`);
  const w2 = await world({ pics: [CAT], shared: { [`comet.place.${RIFT}`]: { whole: true, find: "(cargo)\\1" } } });
  await w2.frame();
  const F2 = w2.monitor().filters;
  assert.deepEqual([F2.find, F2.good, F2.bad(), F2.last?.matches ?? null], ["(cargo)\\1", "", true, null], "a refused one: kept as text, no filter");
  await w2.key("f", { key_char: "f" });
  assert.equal(text(w2.byId("hint-text")), "Not a pattern yet: (cargo)\\1 \u00b7 comet's search has no backreferences \u00b7 the map keeps the last good one", "the hint bar says why");
  noErrors(w); noErrors(w2);
  pass("the search bar's matcher for a pattern kept in comet.place: one that backtracks in JS's own on a 2,000-character command line, restored and matched at once; a refused one kept as text with no filter, the hint bar saying why");
}
{
  // (RX2) The matcher's work bounded: the NFA's size counted before anything is built (MAX_STATES), one set per class
  // node shared by its copies, a lazy DFA over the NFA, and a budget per pass over a picture's texts: past it the
  // pattern is refused as too slow for these command lines, the pass stopped at once, the last good one kept and
  // the refused one never kept.
  const { view: V, rx: X } = await (await import("./harness.mjs")).loadMod();
  const msOf = f => { const t0 = performance.now(); const v = f(); return [v, performance.now() - t0]; };
  // Over the cap: refused at once in its own words (each spells out to thousands of states; the first built 2,000
  // before, the last took 1.7 s and 422 MB of Sets before its refusal).
  for (const p of ["(\\S{100}){100}", "(?:.{0,99}){10}[!]", "(.{0,99}){10}$", "a{100}b{100}c{60}", "(?:[\\u0100-\\u10ff]{100}){19}", "(?:[\\u0100-\\u10ff]{100}){20}"]) {
    const [r, took] = msOf(() => V.pattern(p));
    assert.deepEqual(r, { ok: false, re: null, error: "comet's search: too many repeats in one pattern" }, `${p}: over the cap`);
    assert(took < 30, `${p}: refused in ${took.toFixed(1)} ms`);
  }
  assert.equal(X.MAX_STATES, 256, "the cap");
  { const r = V.pattern("a{100}b{100}c{50}"); assert(r.ok && r.re.nfa.kind.length === 251 && r.re.test("a".repeat(100) + "b".repeat(100) + "c".repeat(50)), "just under the cap: accepted, 251 states"); }
  // One set per class node, its copies sharing it: a class of 4,000 members a hundred times compiles at once.
  {
    const [r, took] = msOf(() => V.pattern("[\\u0100-\\u10ff]{100}"));
    assert(r.ok && r.re.nfa.sets.length === 1 && took < 30, `one set, ${took.toFixed(1)} ms`);
    assert.deepEqual([r.re.test("\u0100".repeat(99) + "\u10ff"), r.re.test("\u0100".repeat(99) + "a")], [true, false], "and it matches");
  }
  // Any case on a big class as JS's i flag: a member with the character's capital (the review's cases: a big range
  // with a letter whose case class is odd), and each of the BMP's odd members in one.
  {
    let n = 0;
    const big = "\\u3000-\\u4000", same = (p, t) => { n++; assert.equal(X.compile(p, true).test(t), new RegExp(p, "i").test(t), `${p} any case on ${JSON.stringify(t)}`); };
    for (const [m, t] of [["k", "\u212A"], ["\\u01C5", "\u01C6"], ["\\u01C5", "\u01C4"], ["\\u03C2", "\u03C3"], ["\\u03C3", "\u03C2"], ["\\u03C9", "\u2126"], ["\\u00E5", "\u212B"], ["s", "\u017F"],
      ["i", "\u0130"], ["\\u0131", "I"], ["\\u1E9E", "\u00DF"], ["\\u0345", "\u0399"], ["\\u03B9", "\u0345"], ["\\u1FBE", "\u03B9"]])
      for (const p of [`[${m}${big}]`, `[^${m}${big}]`, `[${m}]`, `[^${m}]`]) same(p, t);
    assert.equal(n, 56, "the review's 56");
    for (const [up, ms] of X.OTHERS) for (const m of ms) for (const c of [m, up, String.fromCharCode(up).toLowerCase().charCodeAt(0)]) {
      const u = x => "\\u" + x.toString(16).padStart(4, "0");
      for (const p of [`[${u(m)}${big}]`, `[${u(c)}${big}]`, `[^${u(c)}${big}]`]) for (const t of [m, up, c]) same(p, String.fromCharCode(t));
    }
    assert.deepEqual([X.OTHERS.size, [...X.OTHERS.values()].flat().length], [23, 25], "the 25 odd members under their 23 capitals");
  }
  // The review's fuzzer's shapes (its atoms, counts and texts; two seeds): every answer JS's RegExp's. (In a node of its
  // own, rx-fuzz.mjs: most of its patterns are refused by one or both, and a throw costs ms in this process.)
  const FZ = spawnSync(process.execPath, [join(REPO, "tests", "mod", "rx-fuzz.mjs")], { env: process.env, encoding: "utf8", timeout: 60000 });
  assert.equal(FZ.status, 0, `rx-fuzz.mjs: ${FZ.stderr || FZ.stdout}`);
  const fuzzed = JSON.parse(FZ.stdout).answers;
  assert(fuzzed > 100000, `(the fuzz means something: ${fuzzed} answers)`);
  // The bar's usual patterns, each a fresh pass (a new keystroke) over the rustc scene's texts (its longest lines 1,943
  // characters): far under the budget.
  const SC = picture("scene-rustc-scan"), texts = SC.procs.flatMap(pr => [String(pr.name ?? ""), V.cmdline(pr)]), usual = {};
  for (const p of ["cargo", "rustc|cargo", "rustc.*--edition", "\\d+", "^node", "\\btest\\b"]) {
    const re = V.pattern(p).re;
    re.pass();
    const [n, took] = msOf(() => texts.filter(t => re.test(t)).length);
    usual[p] = { n, work: re.work, ms: Number(took.toFixed(2)) };
    assert(re.work < X.BUDGET / 20 && took < 20, `${p} on the rustc scene: ${re.work} of ${X.BUDGET}, ${took.toFixed(1)} ms`);
    assert.equal(n, texts.filter(t => new RegExp(p, re.ignoreCase ? "i" : "").test(t)).length, `${p}: as JS's`);
  }
  // A pass starts afresh (pass()); the DFA's states stay bounded (DFA_STATES, then dropped and the walk goes on), its
  // answers JS's; a pattern anchored at ^ stops once nothing waits.
  { const re = V.pattern("cargo").re; re.pass(); assert.equal(re.work, 0, "a pass starts at 0"); }
  {
    let sd = 3;
    const ab = Array.from({ length: 4000 }, () => ((sd = (Math.imul(sd, 1103515245) + 12345) >>> 0) >>> 16) & 1 ? "a" : "b").join("");
    const re = X.compile("[ab]*a[ab]{9}$", false);
    re.pass();
    assert.deepEqual([re.test(ab), re.states.length > 900], [/[ab]*a[ab]{9}$/.test(ab), true], `about a thousand DFA states (${re.states.length}, ${re.work} work), as JS's`);
    for (let j = 0; j < X.DFA_STATES; j++) re.state([j], 1);
    assert(re.states.length <= X.DFA_STATES, `the DFA bounded: ${re.states.length} states`);
    for (const t of ["a".repeat(10), "b" + "a".repeat(9) + "b", ab.slice(0, 2000) + "abbbbbbbbb"]) { re.pass(); assert.equal(re.test(t), /[ab]*a[ab]{9}$/.test(t), "after it was dropped"); }
    const hat = X.compile("^c", false);
    hat.pass();
    assert.deepEqual([hat.test("x" + "c".repeat(4000)), hat.work < 100], [false, true], `^c stops after the first character (${hat.work})`);
  }
  // On a 4,000-character command line, a fresh pass each: patterns just under the cap answer or are refused as too
  // slow, in a few ms either way, the work never past the budget by more than one step and one text.
  const unit = "--crate-name miette_derive --edition=2018 /Users/owner/.cargo/registry/src/index.crates.io-6f17d22bba15001f/miette-derive-5.10.0/src/lib.rs ";
  const long = unit.repeat(Math.ceil(4000 / unit.length)).slice(0, 4000), OVER = 4 * X.MAX_STATES * X.VISIT + long.length, hard = {};
  for (const [p, want] of [[".{0,99}.{0,27}[!]", false], ["(.{0,50}){2}$", true], ["(?:\\S{0,9}\\s){12}$", false], ["(?:[a-z]{0,20}[^a-z]){6}", true], ["(?:[a-z]{0,20}[^a-z]){6}$", "too slow"]]) {
    const re = X.compile(p, true);
    re.pass();
    const [v, took] = msOf(() => { try { return re.test(long); } catch (err) { if (err instanceof X.TooSlow) return "too slow"; throw err; } });
    hard[p] = { v, work: re.work, ms: Number(took.toFixed(2)) };
    assert(v === want && re.work <= X.BUDGET + OVER && took < 50, `${p} on 4,000 characters: ${v}, ${re.work} of ${X.BUDGET}, ${took.toFixed(1)} ms`);
    if (v !== "too slow") assert.equal(v, new RegExp(p, "i").test(long), `${p}: as JS's`);
  }
  // The budget in the monitor: a pattern past it on a picture's texts is refused as too slow (the bar red, the reason on
  // the hint line), the last good one kept in use and in comet.place, the refused one never; a kept one that's too slow
  // at the start leaves no search.
  const P = JSON.parse(JSON.stringify(CAT));
  const pr = JSON.parse(JSON.stringify(P.procs.find(x => x.name === "cat") ?? P.procs[0]));
  P.procs.push({ ...pr, id: "998@1", pid: 998, name: "rustc", argv: long.split(" "), parent: null });
  // ((RX3) And a line of 40,000 seeded random letters and signs: the $ forms take many budgets on it alone, even with
  // the DFA's steps kept from an unfinished pass before.)
  let sd = 11;
  const rnd = Array.from({ length: 40000 }, () => { sd = (Math.imul(sd, 1103515245) + 12345) >>> 0; const r = (sd >>> 16) % 30; return r < 24 ? String.fromCharCode(97 + r) : "-/._0 "[r - 24]; }).join("");
  P.procs.push({ ...pr, id: "999@1", pid: 999, name: "gen", argv: ["gen", rnd], parent: null });
  const w0slow = p => V.pattern(p).slow === true;
  // ((RX3) Its $ form takes more than the budget on the long line alone ({3}$ no longer does once it goes first), and
  // no check before refused it (rx.js keeps refusals for the whole module: the "hard" list refused [a-z]'s).)
  const GOOD = "(?:[a-y]{0,20}[^a-y]){6}", SLOW = GOOD + "$";
  assert(!w0slow(SLOW), "(no check refused it before)");
  const w = await world({ pics: [P], whole: false });
  await w.frame();
  const m = w.monitor(), F = m.filters, RED = w.mod.look.RED, place = () => w.h.shared.get(`comet.place.${RIFT}`) ?? {};
  await w.key("f", { key_char: "f" });
  for (const ch of GOOD) await w.key(ch, { key_char: ch });
  for (let k = 0; k < 10 && F.going; k++) await w.frame(w.mod.filter.GO_ON_MS);
  const M0 = F.last.matches;
  assert.deepEqual([F.good, F.bad(), M0 > 0, F.last.procs.has("998@1")], [GOOD, false, true, true], `${GOOD}: good, ${M0} match`);
  const t0 = performance.now();
  await w.key("$", { key_char: "$" });
  const took = performance.now() - t0;
  // (RX3) The cat scene's texts first, then the long line: unfinished, then refused a tick later by the long line alone.
  for (let k = 0; k < 10 && F.going; k++) await w.frame(w.mod.filter.GO_ON_MS);
  assert.deepEqual([F.find, F.good, F.bad(), w.mod.view.pattern(SLOW).slow, F.last.matches, F.going], [SLOW, GOOD, true, true, M0, null], "too slow: refused, the last good one in use");
  assert.equal(opv(w.byId("top-find"), "border_color"), RED, "the bar red");
  assert.equal(text(w.byId("hint-text")), `Too slow: ${SLOW} \u00b7 ${X.TOO_SLOW} \u00b7 the map keeps the last good one (${GOOD})`, "the hint line says why");
  assert(took < 500, `(the keystroke in ${took.toFixed(0)} ms)`);
  await w.key("escape");
  assert.equal(place().find, GOOD, "Esc keeps the last good one, not the refused one");
  w.core.push({ ...P, seq: (P.seq ?? 1) + 1 });
  await w.frame(); await w.frame(10);
  assert.deepEqual([F.good, F.bad(), F.last.matches, place().find], [GOOD, true, M0, GOOD], "a new picture: still the last good one, the refused one still red");
  // Each pass has its own budget: the last good one stays good over many passes with new long command lines.
  for (let k = 0; k < 6; k++) {
    const Q = JSON.parse(JSON.stringify(P));
    for (let j = 0; j < 10; j++) Q.procs.push({ ...pr, id: `9${k}${j}@1`, pid: 9000 + 10 * k + j, name: "rustc", argv: [`p${k}x${j}`, ...long.split(" ")], parent: null });
    F.visible(Q, m.now(), m.T);
  }
  assert.deepEqual([F.good, w.mod.view.pattern(GOOD).ok, F.last.matches > M0], [GOOD, true, true], "60 more long lines over six passes: still good");
  // The pattern to fall back on is the last visible set's: once that set is gone (a moved mark resets the filters),
  // none.
  {
    const was = F.last;
    F.drawn = { set: was, find: GOOD };
    F.last = null;
    F.find = F.good = "(?:[a-r]{0,20}[^a-r]){6}$";
    // ((RX3) Refused in the first pass, by its first text alone (a process named with the random line: a name is
    // matched before its command line), so no pass goes unfinished first and the fallback is the drawn set's.)
    const PR = { ...P, procs: [{ ...pr, id: "995@1", pid: 995, name: rnd, argv: ["x"], parent: null }, ...P.procs] };
    F.visible(PR, m.now(), m.T);
    assert.deepEqual([F.good, F.last.matches ?? null], ["", null], "a refusal after the set has gone: no search, not the other one");
  }
  // Kept before (an older comet, or another copy's), too slow at the start: no search, the bar red.
  const w2 = await world({ pics: [P], shared: { [`comet.place.${RIFT}`]: { find: SLOW } } });
  await w2.frame(); await w2.frame(10);
  const F2 = w2.monitor().filters;
  assert.deepEqual([F2.find, F2.good, F2.bad(), F2.last?.matches ?? null], [SLOW, "", true, null], "a kept one too slow: no search, kept as text");
  await w2.key("f", { key_char: "f" });
  assert.equal(text(w2.byId("hint-text")), `Too slow: ${SLOW} \u00b7 ${X.TOO_SLOW} \u00b7 the map shows every process`, "its hint");
  noErrors(w); noErrors(w2);
  pass(`the matcher's work bounded (RX2): over the cap (${X.MAX_STATES} states) refused at once; one set per class node; any case on big classes as JS's (the review's 56 and the odd members); the review's fuzz shapes, seeds 7 and 20261211 (${fuzzed} answers, as JS's); the usual patterns on the rustc scene (${JSON.stringify(usual)}); just under the cap on 4,000 characters (${JSON.stringify(hard)}); past the budget (${X.BUDGET}) refused as too slow, the last good one in use and kept, the refused one never, a kept one too slow at the start leaving no search`);
}
{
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
    const w = await world({ pics: [BUSY], whole: false });
    await w.frame();
    const m = w.monitor(), F = m.filters;
    await w.key("f", { key_char: "f" });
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
    await w.key("f", { key_char: "f" });
    await w.key("backspace"); await w.key("backspace");
    assert(tick() <= 1, "one timer at most");
    await w.key("escape"); await w.key("escape");
    for (let k = 0; k < 5; k++) await w.frame(FL.GO_ON_MS);
    assert.deepEqual([F.going, tick(), F.good], [null, 0, ""], "cleared: no timer left");
    noErrors(w);
  }
  // A pass that never finishes (its answers never all kept): refused after GO_ON_PASSES passes.
  {
    const p = "test|bench|x{3}y", w = await world({ pics: [CAT], whole: false });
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
    const w = await world({ pics: [BUSY], whole: false });
    await w.frame();
    const m = w.monitor(), F = m.filters, tick = () => w.h.timers.filter(t => !t.cancelled && /this\.tick\(/.test(String(t.fn))).length;
    await w.key("f", { key_char: "f" });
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
    const w = await world({ pics: [CAT], whole: false });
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
    const w = await world({ pics: [P1], whole: false, shared: { [`comet.place.${RIFT}`]: { find: START } } });
    await w.frame(); await w.frame(10);
    const F = w.monitor().filters;
    assert.deepEqual([F.find, F.good, F.bad(), V.pattern(START).slow, F.last?.matches ?? null, F.going], [START, "", true, true, null, null], "a kept one refused by its first pass: no search, kept as text");
    noErrors(w);
  }
  // 4. A refusal holds in every copy: a good pattern another copy refused since is refused here too, and never saved.
  {
    const TWO = "(?:[a-s]{0,20}[^a-s]){6}$";
    assert(!V.pattern(TWO).slow, "(no check refused it before)");
    const w = await world({ pics: [CAT], whole: false, shared: { [`comet.place.${RIFT}`]: { find: TWO } } });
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
    const w = await world({ pics: [CAT], whole: false });
    await w.frame();
    const m = w.monitor(), F = m.filters, P2 = JSON.parse(JSON.stringify(CAT)), pr = JSON.parse(JSON.stringify(P2.procs[0]));
    await w.key("f", { key_char: "f" });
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
  pass(`the matcher's last round (RX3): a class's ranges merged and binary-searched (the review's big class ${(1000 * big.ms / big.units).toFixed(3)} us a unit in node against . ${(1000 * dot.ms / dot.units).toFixed(3)}); needed letters per branch; a busy build's first pass over a few ticks, never refused (${JSON.stringify(ticks)}), one timer, none left, nothing shared written; each picture's pass afresh (45 pictures); the stop inside a text; a kept one refused at the start; a refusal in every copy; the far steps bounded; the fallback itself too slow`);
}
{
  // The top bar's filters (draw.js filterEls): the magnifier, the field, the match count, red while invalid; the kind
  // chips (a click alone, again all, ⌘-click adds or removes); e's menu under them; the whole-space button; in a narrow
  // pane the magnifier alone, opening the field. The comet count beside the nesting control.
  const w = await world({ pics: [CAT], whole: false });
  let t = await w.frame();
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
  assert(text(w.byId("hint-text")).startsWith("Searching names and command lines"), text(w.byId("hint-text")));
  await w.key("[", { key_char: "[" });
  assert.equal(opv(find(), "border_color"), RED, "red while the pattern is invalid");
  assert(!w.byId("top-find-count"), "no count for an invalid pattern");
  assert(text(w.byId("hint-text")).startsWith("Not a pattern yet: cargo["), text(w.byId("hint-text")));
  await w.key("backspace");
  assert.notEqual(opv(find(), "border_color"), RED, "good again");
  await w.key("escape");
  await w.key("escape");
  // (Drawn by A1's look (the merge): where the shown comets came from, a dim head at DIM_HEAD without glow, tail or
  // launch arc; a comet's own files, a "+N" chip in its name pill.)
  await w.key("f", { key_char: "f" });
  for (const ch of "^rustc$") await w.key(ch, { key_char: ch });
  await w.key("escape");
  const CMd = w.mod.comets, td = w.tree(), coreOp = c => opv(w.byId(`core:${c.id}`, td), "opacity");
  const dimC = m.L.circles.find(c => c.dim && c.pr.name === "cargo"), ownC = m.L.circles.find(c => c.own);
  assert(dimC && near(coreOp(dimC), CMd.DIM_HEAD * (dimC.running ? 1 : 0.4), 1e-9) && !dimC.tail && !dimC.arc, `cargo, where rustc came from: a dim head without tail or arc (${m.L.circles.map(c => c.pr.name + (c.dim ? " dim" : "") + " " + coreOp(c))})`);
  assert(!td.all.some(n => has(n, "rounded_full") && w.ancestors(n, td).includes(w.byId(dimC.id, td)) && String(opv(n, "bg") ?? "").startsWith(dimC.color) && opv(n, "bg") !== dimC.color), "no glow on a dim head");
  assert(m.L.circles.filter(c => !c.dim).every(c => near(coreOp(c), c.running ? 1 : 0.4, 1e-9)), "the shown ones not dimmed so");
  assert(ownC && text(w.byId(`own:${ownC.id}`, td)) === `+${ownC.own.count}` && w.ancestors(w.byId(`own:${ownC.id}`, td), td).includes(w.byId(`tag:${ownC.id}`, td)), `${ownC?.pr.name}: its own files' count, +${ownC?.own.count}, in its name pill`);
  await w.key("escape");
  // The kind chips: the boxes' icons; a click shows that kind alone, again all; ⌘-click adds or removes.
  const icons = ["read", "write", "new", "gone"].map(k => opv(svgOf(w.byId(`top-kind:${k}`)), "src"));
  assert.deepEqual(icons, ["mods/comet/icons/eye.svg", "mods/comet/icons/pencil.svg", "mods/comet/icons/plus.svg", "mods/comet/icons/close.svg"], "eye, pencil, plus, ✕");
  await w.click("top-kind:read");
  assert.deepEqual(F.kinds, ["read"], "a click: read alone");
  assert.notEqual(opv(w.byId("top-kind:read"), "bg"), opv(w.byId("top-kind:write"), "bg"), "the picked chip lit");
  await w.click("top-kind:read");
  assert.equal(F.kinds, null, "a second click: all");
  await w.click("top-kind:write", 1, { platform: true });
  assert.deepEqual(F.kinds, ["read", "new", "gone"], "⌘-click takes one out");
  await w.click("top-kind:write", 1, { platform: true });
  assert.equal(F.kinds, null, "⌘-click again puts it back: all");
  await w.hover("top-kind:new");
  assert(text(w.byId("hint-text")).startsWith("Only new files") && text(w.byId("comet-hint")).includes("click  new files only"), text(w.byId("comet-hint")));
  await w.hover("top-kind:new", false);
  // e's menu: under the chips (where the bar says they end), its row lit where j and k are.
  await w.key("e", { key_char: "e" });
  t = w.tree();
  const menu = w.byId("kind-menu", t);
  assert(menu && has(menu, "absolute") && near(opv(menu, "right"), m.chipsRight) && opv(menu, "top") > 0, "the menu under the chips");
  assert.deepEqual(menu.kidsResolved.map(k => S.idOf(k)), ["kind-menu:read", "kind-menu:write", "kind-menu:new", "kind-menu:gone"]);
  await w.key("j", { key_char: "j" });
  assert.equal(opv(w.byId("kind-menu:write"), "bg"), w.mod.look.RAISED, "j lights the next row");
  await w.click("kind-menu:new");
  assert.deepEqual([F.kinds, F.menu, w.byId("kind-menu")], [["new"], null, null], "a click on a row: that kind alone, the menu closed");
  await w.click("top-kind:new");
  // The whole-space button.
  await w.click("top-whole");
  assert.equal(F.whole, true, "the whole-space button");
  assert.notEqual(opv(w.byId("top-whole"), "bg"), opv(w.byId("top-kind:new"), "bg"), "lit while on");
  await w.click("top-whole");
  assert.equal(F.whole, false);
  // The comet count beside the nesting control: a comet icon, ‹ N ›, all.
  const count = w.byId("comet-count");
  assert(count && w.ancestors(count, w.tree()).includes(w.byId("comet-nest-box")), "beside the nesting control");
  assert(opv(svgOf(count), "src") === "mods/comet/icons/comet.svg", "a comet icon");
  assert.equal(text(w.byId("count-value")), "all");
  const drawn = m.L.circles.filter(c => !c.dim).length;
  await w.click("count-fewer");
  assert.deepEqual([F.count, text(w.byId("count-value"))], [drawn - 1, String(drawn - 1)], "‹ one fewer");
  await w.click("count-more");
  assert.equal(text(w.byId("count-value")), String(drawn), "› one more");
  await w.hover("count-value");
  assert(text(w.byId("hint-text")).startsWith(`How many comets show: ${drawn}, the busiest over the last 10 s`) && text(w.byId("hint-text")).includes("{ fewer, } more"), text(w.byId("hint-text")));
  await w.hover("count-value", false);
  noErrors(w);
  // A narrow pane: the magnifier alone; a click opens the field.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w2 = await world({ spaces: [{ ...riftSpace(), active: true }], pics: [CAT], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, size: [700, 900], claim: false,
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  await w2.frame();
  assert(w2.byId("top-find") && !w2.byId("top-find-text"), "a narrow pane: the magnifier alone");
  await w2.click("top-find");
  assert(w2.monitor().filters.typing && w2.byId("top-find-text"), "a click opens the field");
  noErrors(w2);
  pass("the top bar's filters: the magnifier, the field with its cursor, the match count, red while invalid (its words on the hint line); the kind chips with the boxes' icons (a click alone, again all, ⌘-click out and back in, lit while picked, their words); e's menu under the chips, j lighting its rows, a row's click alone; the whole-space button lit while on; the comet count beside the nesting control (a comet icon, ‹ N ›, all, its words); a narrow pane's magnifier opening the field");
}

// ---- the settings window's view rows (part B2): trail style, a box's life, places, which comets win, moving dots ----
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  const open = async () => {
    await w.key(",", { key_char: "," });
    const spec = w.h.overlays.at(-1), win = S.open(w.mod.main.default, spec.props);
    w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
    const W = { win, t: null };
    W.draw = async () => { await S.settle(); S.draw(win); W.t = S.tree(win); return W.t; };
    W.sid = id => W.t.all.find(n => S.idOf(n) === id);
    // (Drawn again once comet-core's answer is in: the next click is on the window as it then is.)
    W.click = async id => { const n = W.sid(id); assert(n, `${id} drawn`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); await W.draw(); };
    await W.draw();
    await W.click("settings-section-map");
    return W;
  };
  const W = await open();
  for (const id of ["trail-style", "box-life", "places", "rank", "grid-motion"]) assert(W.sid(`settings-row-${id}`), `the ${id} row`);
  assert(text(W.sid("settings-row-trail-style")).startsWith("Trail style") && text(W.sid("settings-row-box-life")).includes("10 s, 30 s, 1 min, 5 min, 15 min, 1 h, never"), "titles and choices in words");
  assert.equal(text(W.sid("settings-box-life-value")), "1 min", "a box's life: 1 min at first");
  const at0 = w.h.shared.get("comet.settings.at");
  await W.click("settings-trail-style-dots");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "trail-style", "dots"], "a click on dots: settings trail-style dots");
  assert.equal(w.core.settings.trail_style, "dots");
  const at1 = w.h.shared.get("comet.settings.at");
  // ((LM1) It carries comet-core's answer: {at, answer}.)
  assert(Number.isFinite(at1?.at) && at1?.at !== at0?.at && at1?.answer?.trail_style === "dots", "comet.settings.at written after the change, with comet-core's answer");
  await W.click("settings-box-life-more");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "box-life", "300"], "+: 5 min");
  for (let i = 0; i < 3; i++) await W.click("settings-box-life-more");
  assert.deepEqual([w.core.calls.at(-1), text(W.sid("settings-box-life-value"))], [["settings", "box-life", "never"], "never"], "up to never");
  await W.click("settings-places-packed");
  await W.click("settings-rank-recent");
  assert.deepEqual(w.core.calls.slice(-2), [["settings", "places", "packed"], ["settings", "rank", "recent"]]);
  const before = w.core.calls.length;
  await W.click("settings-rank-recent");
  assert.equal(w.core.calls.length, before, "the choice already set: nothing asked");
  await W.click("settings-row-grid-motion");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "grid-motion", "on"], "moving dots: a switch");
  // The monitor reads them again (comet.settings.at newer).
  await w.frame(); await w.frame(10);
  assert.deepEqual([w.monitor().filters.settings.rank, w.monitor().filters.settings.box_life_s, w.monitor().filters.settings.places], ["recent", null, "packed"], "the monitor follows");
  // The keys: k up a row (from moving dots, clicked last, to which comets win), Enter the next choice.
  w.fire(W.t.root, "on_key_down", { key: "k", keystroke: "k", key_char: "k", modifiers: {} });
  w.fire(W.t.root, "on_key_down", { key: "enter", keystroke: "enter", modifiers: {} });
  await W.draw(); await W.draw();
  assert.deepEqual(w.core.calls.at(-1), ["settings", "rank", "busiest"], "Enter on a choice row: the next choice");
  // An engine before them: it refuses the command; the row says so, the rest of the window stays as it was.
  w.core.noView = true;
  w.h.shared.set("comet.settings.at", 1);
  const at2 = 1;
  await W.click("settings-places-fixed");
  assert.deepEqual(w.core.refused.at(-1), ["settings", "places", "fixed"], "comet-core refuses it");
  assert(text(W.sid("settings-row-places")).includes("comet-core here doesn't have this setting yet"), "the row says so");
  assert(!W.sid("settings-problem"), "no problem line over the window");
  assert.equal(w.h.shared.get("comet.settings.at"), at2, "nothing written for a refused change");
  noErrors(w);
  pass("the settings window's view rows: trail style, how long an untouched box stays (10 s to 1 h, never), places, which comets win, moving dots; each runs its comet-core settings command, writes comet.settings.at after a change and the monitor reads them again; a choice already set asks nothing; an engine that refuses one: the row says so");
}

// ---- the Try switches (part B2's share: the settings window's Try section, and own in view.js) ----
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  const m = w.monitor(), L0 = m.L;
  assert(L0.circles.some(c => c.own) && !L0.oboxes.some(b => b.path === "~/.cargo/registry"), "own on (no comet.try): cargo's ~/.cargo folded");
  await w.key(",", { key_char: "," });
  const spec = w.h.overlays.at(-1), win = S.open(w.mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
  let t;
  const draw = async () => { await S.settle(); S.draw(win); t = S.tree(win); };
  const sid = id => t.all.find(n => S.idOf(n) === id);
  const click = async id => { const n = sid(id); assert(n, `${id} drawn`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, t); await draw(); await draw(); };
  await draw();
  await click("settings-section-try");
  // ((T1) Thin trails before Thick tails.)
  // ((UX1) Rings after Sizes by generation: both about the heads.)
  const keys = ["arcs", "wrappers", "family", "rest", "own", "sizes", "rings", "lines", "thin", "thick"];
  for (const k of keys) assert(sid(`settings-row-try-${k}`) && sid(`settings-try-${k}`).kidsResolved.length === 1, `${k}: a switch, on at first`);
  // ((U1) Glow: off at first, its switch without the check.)
  assert(sid("settings-row-try-glow") && sid("settings-try-glow").kidsResolved.length === 0, "glow: a switch, off at first");
  assert.deepEqual(t.all.map(n => S.idOf(n)).filter(x => /^settings-row-try-/.test(x ?? "")), [...keys, "glow"].map(k => `settings-row-try-${k}`), "in this order, lines from the Inspector, then (T1) thin trails, (U1) thick tails and the glow last");
  assert(text(sid("settings-row-try-own")).includes("+N"), "each with a line saying what it changes");
  assert(text(sid("settings-row-try-lines")).startsWith("Lines from the Inspector") && text(sid("settings-row-try-lines")).includes("from its row in the Inspector's list to its head on the map"), "lines: its plain line");
  assert.equal(w.h.shared.get("comet.try"), undefined, "nothing written while none changed");
  const calls = w.core.calls.length;
  await click("settings-row-try-own");
  assert.deepEqual(w.h.shared.get("comet.try"), { own: false }, "a switch changed: comet.try written, that key alone");
  assert.equal(w.core.calls.length, calls, "no comet-core command: the monitor's own");
  assert.equal(sid("settings-try-own").kidsResolved.length, 0, "shown off");
  // The monitor lays out again: programs' own files are boxes again.
  await w.frame(); await w.frame(10);
  assert(!m.L.circles.some(c => c.own) && m.L.oboxes.some(b => b.path === "~/.cargo/registry"), "own off: ~/.cargo's places are boxes again, no +N");
  await click("settings-row-try-own");
  assert.deepEqual(w.h.shared.get("comet.try"), { own: true }, "on again");
  await w.frame(); await w.frame(10);
  assert(m.L.circles.some(c => c.own), "folded again");
  // view.js alone: own false folds nothing.
  const V = w.mod.view, pic = picture("scene-cat-read");
  { const off = V.visibleSet(pic, { whole: true, own: false });
    assert(V.visibleSet(pic, { whole: true }).own.size > 0 && off.own.size === 0 && off.folded.size === 0 && off.boxes === null, "own: false: nothing folded (the whole space: everything)"); }
  noErrors(w);
  pass("the Try switches: the settings window's Try section (arcs, wrappers, family, rest, own, sizes, lines), each on at first with a line saying what it changes; a change writes comet.try (that key; nothing before any change), no comet-core command; own off: programs' own files are boxes again (view.js), and back");
}

// ---- part P: presets (contract.md Dec 10 ~04:50) -------------------------------------------------------------
// The settings window as another copy of the mod (as above), drawn again once its answers are in.
async function settingsWin(w, overlay = "ov1") {
  await w.key(",", { key_char: "," });
  const spec = w.h.overlays.at(-1), win = S.open(w.mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay };
  const W = { win, t: null };
  W.draw = async () => { await S.settle(); S.draw(win); W.t = S.tree(win); return W.t; };
  W.sid = id => W.t.all.find(n => S.idOf(n) === id);
  W.click = async id => { const n = W.sid(id); assert(n, `${id} drawn`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); await W.draw(); };
  W.type = async (keystroke, key_char) => { w.fire(W.t.root, "on_key_down", { key: keystroke, keystroke, key_char, modifiers: {} }); await W.draw(); await W.draw(); };
  W.lit = () => W.t.all.filter(n => /^settings-preset-(default|classic|calm|space|mine-\d+|custom)$/.test(S.idOf(n) ?? "") && (n.ops.some(o => o[0] === "bg" && o[1] === "#e0b050") || S.idOf(n) === "settings-preset-custom")).map(n => S.idOf(n));
  await W.draw(); await W.draw();
  return W;
}
// ((U1) and thick tails: eight now; and the glow, off at first and in every preset: nine. (T1) Thin trails: ten.)
// ((UX1) and rings.)
const TRY7 = ["arcs", "wrappers", "family", "rest", "own", "sizes", "lines", "thin", "thick", "glow", "rings"];
const tryOf = (off = []) => Object.fromEntries(TRY7.map(k => [k, !off.includes(k) && k !== "glow"]));
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  const W = await settingsWin(w);
  const amber = w.mod.look.AMBER;
  W.lit = () => W.t.all.filter(n => /^settings-preset-(default|classic|calm|space|mine-\d+|custom)$/.test(S.idOf(n) ?? "") && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === amber))).map(n => S.idOf(n));
  // The row, at the top of every section's page, the shipped presets in order; the values as they come are Default's.
  for (const sec of ["watch", "map", "try"]) {
    await W.click(`settings-section-${sec}`);
    const page = W.sid("settings-page"), first = page.kidsResolved?.[0] ?? page.kids?.[0];
    assert.equal(S.idOf(first), "settings-presets", `${sec}: the Presets row first on the page`);
    assert.deepEqual(W.t.all.map(n => S.idOf(n)).filter(x => /^settings-preset-(default|classic|calm|space)$/.test(x ?? "")), ["settings-preset-default", "settings-preset-classic", "settings-preset-calm", "settings-preset-space"], "Default, Classic, Calm, Space");
  }
  assert.deepEqual(W.lit(), ["settings-preset-default"], "the values as they come: Default lit, no custom");
  assert(text(W.sid("settings-presets")).includes("Default: every setting as it comes, every Try switch on."), "the lit one's line");
  // Picking one: each view setting that differs, through comet-core settings as the rows run them; every Try switch.
  const cmds = () => w.core.calls.filter(c => c[0] === "settings" && c.length > 1);
  const atWrites = () => (w.h.sharedWrites ?? []).filter(([k]) => k === "comet.settings.at").length;
  let n0 = cmds().length, a0 = atWrites();
  await W.click("settings-preset-classic");
  assert.deepEqual(cmds().slice(n0), [["settings", "trail-style", "dots"]], "Classic: trail dots (places already fixed)");
  assert.deepEqual(w.h.shared.get("comet.try"), tryOf(["wrappers", "sizes", "arcs", "rest", "own", "family", "lines", "thin", "thick", "rings"]), "Classic's Try switches (P2: lines off too; U1: thick tails too; T1: thin trails too)");
  assert.equal(atWrites(), a0 + 1, "comet.settings.at written once, after its commands");
  assert.deepEqual(W.lit(), ["settings-preset-classic"], "Classic lit");
  n0 = cmds().length; a0 = atWrites();
  await W.click("settings-preset-calm");
  // ((H1) Calm's ticks twice as fast, in shared comet.ticks: no comet-core command for them.)
  assert.deepEqual(cmds().slice(n0), [["settings", "trail-style", "lines"]], "Calm: lines again (the grid already still)");
  assert.deepEqual(w.h.shared.get("comet.try"), tryOf(["arcs"]), "Calm: arcs off, family on");
  assert.deepEqual(w.h.shared.get("comet.ticks"), { start: 60, feed: 20, tick_s: 0.5 }, "Calm: a tick every 0.5 s");
  assert.equal(atWrites(), a0 + 1, "once for its command");
  assert.deepEqual(W.lit(), ["settings-preset-calm"]);
  // The monitor follows (comet.ticks read at each visible set).
  await w.frame(); await w.frame(10);
  assert.equal(w.monitor().filters.ticks().tick_s, 0.5, "the monitor ticks twice as fast");
  n0 = cmds().length;
  await W.click("settings-preset-space");
  assert.deepEqual(cmds().slice(n0), [["settings", "grid-motion", "on"]], "Space: moving dots, the rest Default");
  assert.deepEqual(w.h.shared.get("comet.try"), tryOf(), "Space: every Try switch on");
  assert.deepEqual(w.h.shared.get("comet.ticks"), { start: 60, feed: 20, tick_s: 1 }, "Space: the ticks as at first");
  n0 = cmds().length;
  const tw = (w.h.sharedWrites ?? []).filter(([k]) => k === "comet.try").length;
  await W.click("settings-preset-default");
  assert.deepEqual(cmds().slice(n0), [["settings", "grid-motion", "off"]], "Default: the grid still again");
  assert.equal((w.h.sharedWrites ?? []).filter(([k]) => k === "comet.try").length, tw, "no Try switch changed: comet.try not written");
  assert.deepEqual(W.lit(), ["settings-preset-default"]);
  // Picking the preset the values already are: nothing asked.
  n0 = cmds().length;
  await W.click("settings-preset-default");
  assert.equal(cmds().length, n0, "already Default: no command");
  // After any change, the row says custom: a view row, then a Try switch.
  await W.click("settings-section-map");
  await W.click("settings-places-packed");
  assert.deepEqual(W.lit(), ["settings-preset-custom"], "a view setting changed: custom");
  assert(text(W.sid("settings-presets")).includes("custom: the settings below aren't any preset's."));
  await W.click("settings-places-fixed");
  assert.deepEqual(W.lit(), ["settings-preset-default"], "back to Default's values");
  await W.click("settings-section-try");
  await W.click("settings-row-try-lines");
  assert.deepEqual(w.h.shared.get("comet.try"), { ...tryOf(), lines: false }, "lines off");
  assert.deepEqual(W.lit(), ["settings-preset-custom"], "a Try switch changed: custom");
  // An engine before the view settings: the rows say so, the Try switches still set.
  w.core.noView = true;
  const n1 = cmds().length;
  // ((H1) Classic: Calm has no comet-core command now.)
  await W.click("settings-preset-classic");
  assert.deepEqual(w.core.refused.slice(-1), [["settings", "trail-style", "dots"]], "comet-core refuses what it doesn't have");
  assert(text(W.sid("settings-row-try-arcs")) && w.h.shared.get("comet.try").arcs === false, "Classic's Try switches set all the same");
  assert(cmds().length > n1);
  w.core.noView = false;
  await S.closeCopy(W.win);
  noErrors(w);
  pass("part P, presets: a Presets row first on every section's page (Default, Classic, Calm, Space); the values as they come are Default's; picking one runs each view setting that differs through comet-core settings (one comet.settings.at after them) and sets every Try switch (comet.try written only if one changes); the monitor follows; after any change (a view row or a Try switch) the row says custom, and back on a preset's values it's lit again");
}

// ---- part P: Save as preset, into ~/.config/comet/presets.json (a home folder of the check's own) ----------------
{
  const w = await world({ pics: [CAT] });
  const disk = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-home."));
  w.h.disk = disk;
  const file = join(disk, ".config/comet/presets.json"), home = w.h.home;
  try {
    await w.frame();
    let W = await settingsWin(w);
    const amber = w.mod.look.AMBER;
    const lit = () => W.t.all.filter(n => /^settings-preset-/.test(S.idOf(n) ?? "") && !/-(delete|save|name.*)$/.test(S.idOf(n)) && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === amber))).map(n => S.idOf(n));
    assert.deepEqual((w.h.files ?? []).filter(f => f[0] === "read").map(f => f[1]), [`${home}/.config/comet/presets.json`], "presets.json read as the window opens");
    // Calm, then a change of its own (packed places): custom; saved as "Mine".
    await W.click("settings-preset-calm");
    await W.click("settings-section-map");
    await W.click("settings-places-packed");
    assert.deepEqual(lit(), ["settings-preset-custom"]);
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
    const saved = JSON.parse(readFileSync(file, "utf8"));
    // ((H1) Calm's ticks too; its box_life_s is comet-core's as it was, 60. (FD) And the Trail fade, 25% as it comes.)
    assert.deepEqual(saved, { presets: [{ name: "Mine", settings: { trail_style: "lines", box_life_s: 60, places: "packed", rank: "busiest", grid_motion: false }, try: tryOf(["arcs"]), ticks: { start: 60, feed: 20, tick_s: 0.5 }, fade: 0.25 }] }, "the values now, under its name ((S1) no Slide the view: presets leave it alone)");
    assert(!W.sid("settings-preset-name"), "the field closes");
    assert.deepEqual(lit(), ["settings-preset-mine-0"], "listed after the shipped ones, lit");
    assert(text(W.sid("settings-presets")).includes("Mine: places packed, launch arcs off, a tick every 0.5 s."), "its line: how it differs from Default");
    assert(text(W.sid("settings-preset-said")).includes("Saved Mine in ~/.config/comet/presets.json."));
    // Default, then Mine again: its values back.
    await W.click("settings-preset-default");
    const n1 = w.core.calls.filter(c => c[0] === "settings" && c.length > 1).length;
    await W.click("settings-preset-mine-0");
    assert.deepEqual(w.core.calls.filter(c => c[0] === "settings" && c.length > 1).slice(n1), [["settings", "places", "packed"]], "a saved one sets its values");
    assert.deepEqual(w.h.shared.get("comet.try"), tryOf(["arcs"]));
    // A shipped preset's name is refused; another window's preset written meanwhile is kept (the file read again).
    await W.click("settings-preset-save");
    for (const ch of "calm") await W.type(ch, ch);
    await W.type("enter", "\n");
    assert(text(W.sid("settings-preset-said")).includes("calm is a shipped preset's name"), "a shipped name refused");
    assert.equal(JSON.parse(readFileSync(file, "utf8")).presets.length, 1, "nothing written");
    await W.click("settings-preset-name-cancel");
    writeFileSync(file, JSON.stringify({ presets: [...saved.presets, { name: "Other", settings: { trail_style: "dots" }, try: { sizes: false }, note: "kept" }] }));
    await W.click("settings-preset-save");
    for (const ch of "Mine") await W.type(ch, ch);
    // (And another window writes in the moment between this one's read and its write: Herdr refuses that write, and
    // the file is read again.)
    w.h.beforeWrite = p => { const d = JSON.parse(readFileSync(p, "utf8")); d.presets.push({ name: "Third" }); writeFileSync(p, JSON.stringify(d)); };
    await W.type("enter", "\n");
    const after = JSON.parse(readFileSync(file, "utf8")).presets;
    assert.deepEqual(after.map(p => p.name), ["Other", "Third", "Mine"], "one of the same name replaced, another window's kept, one written meanwhile too");
    assert(!W.sid("settings-preset-said") || !text(W.sid("settings-preset-said")).includes("wasn't written"), "written on the second try");
    writeFileSync(file, JSON.stringify({ presets: after.filter(p => p.name !== "Third") }, null, 2));
    assert.equal(after[0].note, "kept", "an entry left as it was written");
    // A new window lists them, in the file's order, after the shipped ones.
    await S.closeCopy(W.win);
    W = await settingsWin(w, "ov2");
    assert.deepEqual([text(W.sid("settings-preset-mine-0")), text(W.sid("settings-preset-mine-1"))], ["Other", "Mine"], "read when the window opens");
    // One written by hand, with values left out: those are the defaults, its Try switches not named on.
    await W.click("settings-preset-mine-0");
    assert.deepEqual(w.h.shared.get("comet.try"), tryOf(["sizes"]), "a Try switch the file doesn't name is on");
    assert(text(W.sid("settings-presets")).includes("Other: trail style dots, sizes by generation off."), "its line");
    // Deleting: the ✕ asks for a second click.
    const before = readFileSync(file, "utf8");
    await W.click("settings-preset-mine-0-delete");
    assert.equal(readFileSync(file, "utf8"), before, "one click: nothing deleted");
    assert(text(W.sid("settings-preset-mine-0-delete")).includes("delete?"), "it asks");
    await W.click("settings-preset-mine-0-delete");
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")).presets.map(p => p.name), ["Mine"], "the second deletes it");
    assert.equal(text(W.sid("settings-preset-mine-0")), "Mine");
    assert(!W.sid("settings-preset-mine-1"));
    // Default's values saved as Plain: Plain lit (saved last); in a window opened after, Default (shipped first).
    await W.click("settings-preset-default");
    await W.click("settings-preset-save");
    for (const ch of "Plain") await W.type(ch, ch);
    await W.type("enter", "\n");
    assert.deepEqual(lit(), ["settings-preset-mine-1"], "the one saved last lit");
    await S.closeCopy(W.win);
    W = await settingsWin(w, "ov3");
    assert.deepEqual(lit(), ["settings-preset-default"], "a new window: the shipped one first");
    // A file that doesn't parse: left alone, said; nothing saved or deleted.
    writeFileSync(file, "{\"presets\": [oops");
    await S.closeCopy(W.win);
    W = await settingsWin(w, "ov4");
    assert(text(W.sid("settings-preset-said")).includes("~/.config/comet/presets.json doesn't parse, so it's left as it is"), "said");
    const writes = w.h.files.filter(f => f[0] === "write").length;
    await W.click("settings-preset-save");
    assert(!W.sid("settings-preset-name"), "Save as preset does nothing");
    assert.equal(readFileSync(file, "utf8"), "{\"presets\": [oops", "the file as it was");
    assert.equal(w.h.files.filter(f => f[0] === "write").length, writes, "nothing written");
    // A file where the folder should be, put there after the window opened: the folder check before the write says
    // so, nothing written; a window opened then says presets.json can't be read, and Save as preset does nothing.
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
    assert.equal(readFileSync(join(disk, ".config/comet"), "utf8"), "a file\n", "left as it was");
    await S.closeCopy(W.win);
    W = await settingsWin(w, "ov6");
    assert(text(W.sid("settings-preset-said")).includes("~/.config/comet/presets.json can't be read ("), "said as the window opens");
    await W.click("settings-preset-save");
    assert(!W.sid("settings-preset-name"), "Save as preset does nothing");
    await S.closeCopy(W.win);
    noErrors(w);
  } finally { rmSync(disk, { recursive: true, force: true }); }
  pass("part P, Save as preset: a name typed in the row (keys go to it; Enter saves; a shipped name refused), the values now written with writeTextFile into ~/.config/comet/presets.json after the folder is checked (none yet: Herdr makes it), read back and lit, listed after the shipped ones; the file read again before each write (another window's entries kept, one of the same name replaced); read when a window opens; a saved one's ✕ deletes it on a second click; a file that doesn't parse, or a file where the folder should be, is left alone and said");
}

// ---- part P2: Classic without the Inspector's lines; Esc while naming cancels it; [ and ] step the presets ---------
{
  const w = await world({ pics: [CAT] });
  const disk = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-home."));
  w.h.disk = disk;
  const file = join(disk, ".config/comet/presets.json");
  mkdirSync(join(disk, ".config/comet"), { recursive: true });
  writeFileSync(file, JSON.stringify({ presets: [{ name: "Mine", settings: { places: "packed" }, try: { sizes: false } }] }));
  try {
    await w.frame();
    let W = await settingsWin(w);
    const amber = w.mod.look.AMBER;
    const lit = () => W.t.all.filter(n => /^settings-preset-(default|classic|calm|space|mine-\d+|custom)$/.test(S.idOf(n) ?? "") && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === amber))).map(n => S.idOf(n));
    const cmds = () => w.core.calls.filter(c => c[0] === "settings" && c.length > 1);
    const hint = () => text(W.sid("settings-hint"));
    // Esc as GPUI dispatches it (Herdr 0.1.21): a cx.bind_keys binding whose context the focused root declares sits
    // deeper than Herdr's Overlay context (escape: overlay.close), so its action goes to the root's on_action;
    // without one, Herdr closes the window (close() runs).
    const contexts = () => W.t.root.ops.filter(o => o[0] === "key_context").map(o => o[1]);
    const esc = async () => {
      const b = (w.h.bindings ?? []).filter(x => x.keystroke === "escape" && contexts().includes(x.context)).at(-1);
      if (!b) { await S.closeCopy(W.win); return "overlay.close"; }
      w.h.stopped = false;
      assert(w.fire(W.t.root, `on_action:${b.action}`, { action: b.action }), `the root answers ${b.action}`);
      await W.draw(); await W.draw();
      return b.action;
    };
    // 2. Classic: every look the first one had, so no lines from the Inspector either.
    await W.click("settings-preset-classic");
    assert.equal(w.h.shared.get("comet.try").lines, false, "Classic: lines from the Inspector off");
    assert(text(W.sid("settings-presets")).includes("sizes, lines from the Inspector, thin trails, thick tails, glow or rings."), "Classic's line says so (UX1: rings too)");
    await W.click("settings-preset-default");
    assert.equal(w.h.shared.get("comet.try").lines, true, "Default: on again");
    // 4. Esc while a name is typed: the typing ends, the window stays, nothing written; then Esc is Herdr's again.
    assert(!contexts().includes("CometPresetName"), "not naming: no context of its own (Esc is Herdr's overlay.close)");
    assert(hint().includes("escape") && hint().includes("close"));
    await W.click("settings-preset-save");
    for (const ch of "Mi") await W.type(ch, ch);
    assert(contexts().includes("CometPresetName"), "naming: the root declares the name's context");
    assert(hint().includes("escape") && hint().includes("cancel") && !hint().includes("close"), "the hint line: escape cancel");
    const before = readFileSync(file, "utf8"), writes = (w.h.files ?? []).filter(f => f[0] === "write").length, closed = w.h.closedOverlays.length;
    assert.equal(await esc(), "comet_settings.unname", "Esc while naming: the window's own action, not overlay.close");
    assert(!W.sid("settings-preset-name"), "the field closes");
    assert(W.sid("settings-preset-save"), "Save as preset is back");
    assert.equal(w.h.closedOverlays.length, closed, "the window stays open");
    assert(!w.h.dead.has(W.win), "the window's copy runs on");
    assert.equal(readFileSync(file, "utf8"), before, "nothing saved");
    assert.equal((w.h.files ?? []).filter(f => f[0] === "write").length, writes, "nothing written");
    assert(!contexts().includes("CometPresetName"), "the context goes with the field");
    await W.type("j", "j");
    assert.equal(W.win.window.row, 1, "keys are the window's again (j moves)");
    // 5. [ and ]: shipped ones first, then the saved; nothing past either end; the row's hint names them.
    assert.deepEqual(lit(), ["settings-preset-default"]);
    let n0 = cmds().length;
    await W.type("[", "[");
    assert.equal(cmds().length, n0, "[ on the first: nothing");
    assert.deepEqual(lit(), ["settings-preset-default"]);
    const seen = [];
    for (let i = 0; i < 5; i++) { await W.type("]", "]"); seen.push(lit()[0]); }
    assert.deepEqual(seen, ["settings-preset-classic", "settings-preset-calm", "settings-preset-space", "settings-preset-mine-0", "settings-preset-mine-0"], "] steps on, the saved one after the shipped, then stops");
    assert.deepEqual(w.h.shared.get("comet.try"), tryOf(["sizes"]), "Mine's Try switches set");
    n0 = cmds().length;
    await W.type("]", "]");
    assert.equal(cmds().length, n0, "] on the last: nothing");
    await W.type("[", "[");
    assert.deepEqual(lit(), ["settings-preset-space"], "[ back one");
    assert.equal(w.h.shared.get("comet.try").sizes, true);
    // From custom: steps from the one picked last.
    await W.click("settings-section-map");
    await W.click("settings-rank-recent");
    assert.deepEqual(lit(), ["settings-preset-custom"]);
    n0 = cmds().length;
    await W.type("[", "[");
    assert.deepEqual(lit(), ["settings-preset-calm"], "custom after Space: [ to Calm");
    assert(cmds().slice(n0).some(c => c[1] === "rank" && c[2] === "busiest"), "Calm's rank set back");
    // While naming, [ and ] are the name's.
    await W.click("settings-preset-save");
    n0 = cmds().length;
    await W.type("[", "["); await W.type("]", "]");
    assert(text(W.sid("settings-preset-name")).startsWith("[]"), "typed into the name");
    assert.equal(cmds().length, n0, "no preset stepped");
    assert.equal(await esc(), "comet_settings.unname");
    // The row's hint names them: a pill's, and the hint line's keys.
    assert(hint().includes("[ ]") && hint().includes("preset"), "the hint line: [ ] preset");
    w.fire(W.sid("settings-preset-space"), "on_hover", true); await W.draw();
    assert(hint().includes("[ ]"), `a preset's hint names [ ]: ${hint()}`);
    w.fire(W.sid("settings-preset-space"), "on_hover", false); await W.draw();
    // None picked and custom (a new window): ] the first, [ the last.
    await W.click("settings-section-map");
    await W.click("settings-rank-recent");
    await S.closeCopy(W.win);
    W = await settingsWin(w, "ov2");
    assert.deepEqual(lit(), ["settings-preset-custom"], "a new window: rank recent is no preset's");
    await W.type("]", "]");
    assert.deepEqual(lit(), ["settings-preset-default"], "custom, none picked: ] the first");
    await W.click("settings-section-map");
    await W.click("settings-rank-recent");
    await S.closeCopy(W.win);
    W = await settingsWin(w, "ov3");
    assert.deepEqual(lit(), ["settings-preset-custom"]);
    await W.type("[", "[");
    assert.deepEqual(lit(), ["settings-preset-mine-0"], "custom, none picked: [ the last (the saved one)");
    // After all that, Esc not naming: Herdr's overlay.close.
    assert.equal(await esc(), "overlay.close", "Esc not naming: Herdr closes the window");
    noErrors(w);
  } finally { rmSync(disk, { recursive: true, force: true }); }
  pass("part P2: Classic turns lines from the Inspector off too; Esc while a preset's name is typed cancels the typing and keeps the window (a binding in the window's own key context, declared only while naming, deeper than Herdr's Overlay escape), Esc otherwise still closes it; [ and ] step through the presets, the shipped ones first, then the saved ones, stopping at the ends, from custom stepping from the one picked last (none: ] the first, [ the last), typed into a name while naming; the row's hint and the hint line name them");
}

// ---- (A2b) the touched view's layout (the lead, Dec 10 ~06:20: 40 ms at 2,000 files against 31 ms for the whole space):
// ---- a box it doesn't draw is never made, every drawn one where the whole space puts it ----
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  const { layout, prefixes } = w.mod.layout, { visibleSet } = w.mod.view, { parentOf } = w.mod.look;
  // Folders three deep (a/b/c), touched and untouched files at each depth, a folded folder, outside places.
  const at = 1796731741000, files = [], outside = [];
  let k = 0;
  const file = path => { k++; files.push(k % 3 ? { path, did: k % 2 ? "read" : "write", last: at - (k * 7919) % 50000, score: 1 + k % 9 } : { path }); };
  for (const a of ["src", "lib"]) {
    files.push({ path: a, folder: true, score: 9 });
    for (let i = 0; i < 4; i++) file(`${a}/f${i}.rs`);
    for (const b of ["one", "two", "three"]) {
      files.push({ path: `${a}/${b}`, folder: true, score: 5 });
      for (let i = 0; i < 3; i++) file(`${a}/${b}/g${i}.rs`);
      files.push({ path: `${a}/${b}/deep`, folder: true, score: 2 });
      for (let i = 0; i < 2; i++) file(`${a}/${b}/deep/h${i}.rs`);
    }
  }
  files.push({ path: "untouched", folder: true, score: 1 }, { path: "untouched/x.rs" }, { path: "untouched/y.rs" });
  files.push({ path: "target", folder: true, folded: true, count: 99, did: "write", last: at - 100, cells: [0, 1, 0, 0.5], score: 50 });
  files.push({ path: "old", folder: true, folded: true, count: 9, did: "read", last: at - 3600 * 1000, cells: [0, 1], score: 1 });
  for (let i = 0; i < 6; i++) outside.push({ path: `~/.out/p${i}`, did: "read", last: at - i * 20000, score: 1 + i });
  const pic = { seq: 3, at, space: { id: RIFT, name: "rift", folder: "/x/rift", always: false, agents: [] }, files, outside, procs: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  const o = { width: 2400, now: at, root: "", nest: 9 };
  const all = layout(pic, o), place = new Map(all.order.map(it => [it.id, it]));
  for (const [life, places] of [[60, "fixed"], [15, "fixed"], [60, "packed"]]) {
    const V = visibleSet(pic, { now: at, whole: false, life, places });
    const L = layout(pic, { ...o, visible: V });
    const ups = new Set([...V.boxes].flatMap(p => prefixes(parentOf(p))));
    const want = [...all.order].filter(it => it.kind === "card" ? ups.has(it.path) : V.boxes.has(it.path) || ups.has(it.path)).map(it => it.id);
    assert.deepEqual(L.order.map(it => it.id).sort(), [...want].sort(), `${places} ${life} s: exactly the boxes drawn and the folders they're in`);
    assert(want.length < all.order.length && want.some(id => id === "dir:src/one/deep") && !want.includes("dir:untouched") && !want.includes("dir:old"), `some boxes go (${want.length} of ${all.order.length}), a folder three deep stays`);
    assert.equal(L.boxes.length + L.oboxes.length + L.cards.length, L.order.length, "no box made and left in a list");
    assert.deepEqual(L.fields.map(f => f.path).sort(), L.cards.filter(c => c.kind === "folded").map(c => c.path).sort(), "a field for each folded box drawn, no other");
    assert.deepEqual([...L.byPath.keys()].sort(), L.order.map(it => it.path).sort(), "where() finds only what's drawn");
    if (places === "fixed") for (const it of L.order) { const a = place.get(it.id); assert(a && a.x === it.x && a.y === it.y && a.w === it.w, `${it.id} where the whole space puts it`); }
  }
  noErrors(w);
  pass("(A2b) the touched view's layout: a box it doesn't draw is never made (no list, field or where() holds it), a folder's box shows while something drawn is in it (three deep too), fixed: every drawn box where the whole space puts it; packed: the same boxes");
}

// ---- (A2b) the Inspector's comet list (contract.md, Dec 10 ~05:10): nothing picked, the comets on screen as a family
// ---- tree; hovering a row lights its family, a click picks it, Esc goes back to the list ----
{
  const w = await world({ pics: [FAM], claim: false });
  await w.frame();
  const m = w.monitor(), L = m.L, D = m.D, byId = new Map(FAM.procs.map(p => [p.id, p]));
  const onScreen = [...L.circles, ...(L.strip?.circles ?? [])].map(c => c.id);
  const rows = () => w.ids(x => x.startsWith("insp-proc:")).map(x => x.slice(10));
  assert.deepEqual([...rows()].sort(), [...onScreen].sort(), "a row for each comet on screen, and no other (FAM's agent shell and the wrappers have none)");
  assert(text(w.byId("insp-list-label")) === "comets", "under the space's name, 'comets'");
  const on = new Set(onScreen), nearest = id => { for (let u = byId.get(id).parent, n = 0; u && n < 64; u = byId.get(u)?.parent, n++) if (on.has(u)) return u; return null; };
  D.procs.forEach((p, i) => {
    const up = nearest(p.id);
    if (!up) { assert.equal(p.depth, 0, `${p.name}: a root`); return; }
    const j = D.procs.findIndex(q => q.id === up);
    assert(j >= 0 && j < i && D.procs[j].depth === p.depth - 1 && D.procs.slice(j + 1, i).every(q => q.depth > D.procs[j].depth), `${p.name} under ${byId.get(up).name}, the nearest it came from on screen`);
  });
  // At each level running ones first, then in the order they started.
  for (let i = 1; i < D.procs.length; i++) {
    const a = D.procs[i - 1], b = D.procs[i];
    if (a.depth === b.depth && nearest(a.id) === nearest(b.id)) assert(Number(a.running) > Number(b.running) || (a.running === b.running && byId.get(a.id).started <= byId.get(b.id).started), `${a.name} before ${b.name}`);
  }
  const kiro = D.procs.find(p => p.name === "kiro"), rustc = D.procs.find(p => p.name === "rustc"), cargo = D.procs.find(p => p.name === "cargo");
  assert(kiro.depth === 0 && cargo.depth === 1 && rustc.depth === 2, `kiro, then what it ran, indented (kiro ${kiro.depth}, cargo ${cargo.depth}, rustc ${rustc.depth})`);
  const row = id => w.byId(`insp-proc:${id}`);
  assert(opv(row(rustc.id), "pl") > opv(row(cargo.id), "pl") && opv(row(cargo.id), "pl") > opv(row(kiro.id), "pl"), "drawn indented");
  // A row: its hue dot, its name and count, how long it has run, the kind's icon and its file.
  const r = text(row(rustc.id)), rc = L.circles.find(c => c.id === rustc.id);
  assert(r.startsWith("rustc \u00d712") && r.includes("0:12") && r.endsWith("a.rs"), `rustc's row: ${r}`);
  const t = w.tree(), inRow = id => t.all.filter(n => w.ancestors(n, t).includes(row(id)));
  assert(inRow(rustc.id).some(n => opv(n, "bg") === rc.color && has(n, "rounded_full")), "its dot in its comet's hue");
  const DID = w.mod.look.DID_ICON;
  assert(rustc.did && inRow(rustc.id).some(n => n.kind === "svg" && opv(n, "src") === DID[rustc.did]), `the kind's icon (${rustc.did})`);
  // An ended one: how long it ran.
  const cat = D.procs.find(p => p.name === "cat"), catP = byId.get(cat.id);
  assert(!cat.running && text(row(cat.id)).includes(w.mod.look.clock(catP.ended - catP.started)), `cat ran ${w.mod.look.clock(catP.ended - catP.started)}: ${text(row(cat.id))}`);
  // (The order alone, words.js: running first, then by start, at each level.)
  const IS = w.mod.words.inspectSpace, fake = { circles: [{ id: "a", pr: { id: "a", name: "a", running: false, started: 1, ended: 5 }, color: "#112233" },
    { id: "b", pr: { id: "b", name: "b", running: true, started: 2 }, color: "#223344" }, { id: "c", pr: { id: "c", name: "c", running: true, started: 1 }, color: "#334455" }], where: () => null };
  assert.deepEqual(IS({ procs: fake.circles.map(c => c.pr) }, 10, fake).procs.map(p => p.id), ["c", "b", "a"], "running first, then in the order they started");
  // (The kind its own touch of the file, not the file's latest: a read of a file someone else wrote.)
  const e = { path: "x.rs", did: "write", who: [["b", "write", 1, 9], ["c", "read", 2, 8]] };
  const fk = { circles: fake.circles.map(c => ({ ...c, pr: { ...c.pr, at: "x.rs" } })), where: p => p === "x.rs" ? { entry: e } : null };
  const kinds = Object.fromEntries(IS({ procs: fk.circles.map(c => c.pr) }, 10, fk).procs.map(p => [p.id, p.did]));
  assert.deepEqual(kinds, { a: "write", b: "write", c: "read" }, "each its own touch's kind (none of its own: the file's)");
  const kw = (FAM.files.find(f => f.path === byId.get(kiro.id).at)?.who ?? []).find(x => x[0] === kiro.id);
  assert.equal(kiro.did, kw?.[1] ?? FAM.files.find(f => f.path === "src/b.rs")?.did ?? null, "the kind of its own touch of that file");
  // Hovering a row lights the family on the map (and lets go).
  w.rendered.length = 0;
  await w.hover(`insp-proc:${cargo.id}`);
  assert.equal(m.canvas.focus(), cargo.id, "a row under the pointer: its comet's family lit");
  assert(w.rendered.some(v => v.constructor.name === "TailsPart"), "the comets drawn again for it");
  const lit = t2 => t2.all.filter(n => n.kind === "path" && w.ancestors(n, t2).includes(w.byId("map-tails", t2)) && opv(n, "opacity") > 0.5).length;
  await w.hover(`insp-proc:${cargo.id}`, false);
  assert.equal(m.canvas.focus(), null, "off it: nothing lit");
  // A click picks the comet; Esc goes back to the list.
  await w.click(`insp-proc:${cargo.id}`);
  assert(m.sel === `circle:${cargo.id}` && text(w.byId("comet-inspector")).startsWith("cargo"), "a click picks it: its details");
  await w.key("escape");
  assert(m.sel === null && rows().length === onScreen.length, "Esc: back to the list");
  void lit;
  noErrors(w);
  // A pane: a comet picked from its Inspector's list, Esc goes back to the list (the Inspector stays); again, it hides.
  // ((U1b) A pane under PANE_SIDE, whose Inspector comes over the map, at its least; the map fitted, so cargo's head is in it.)
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const p = await world({ spaces: [{ ...riftSpace(), active: false }, riftSpace({ id: "sp2", name: "api", active: true, folder: "/Users/owner/api" })], pics: [FAM],
    props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, size: [710, 900], claim: false, view: "fit", shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, "comet.insp.pane": { w: 260 } } });
  const pm = p.monitor();
  await p.click("top-insp");
  assert(p.byId("comet-insp") && p.ids(x => x.startsWith("insp-proc:")).length > 0, "its button: the pane's Inspector over the map, the list in it");
  await p.click(`insp-proc:${cargo.id}`);
  assert(pm.sel === `circle:${cargo.id}` && p.byId("comet-insp"), "a row picked");
  await p.key("escape");
  assert(pm.sel === null && p.byId("comet-insp") && p.byId(`insp-proc:${cargo.id}`), "Esc: back to the list, the Inspector stays");
  await p.key("escape");
  assert(!p.byId("comet-insp"), "Esc again hides it");
  await p.click(`core:${cargo.id}`);
  await p.key("escape");
  assert(!p.byId("comet-insp") && pm.sel === `circle:${cargo.id}`, "a pick on the map: Esc hides the Inspector first, as before");
  noErrors(p);
  pass("(A2b) the Inspector's comet list: nothing picked, a row for each comet on screen as a family tree (each under the nearest one it came from on screen: kiro, cargo, rustc indented; running first, then by start), each with its hue dot, its name and count, how long it has run, the kind's icon of its touch and its file; a row under the pointer lights its family on the map; a click picks it, Esc goes back to the list (in a pane too, the Inspector staying; a pick on the map: Esc hides it first, as before)");
}

// ---- (A2b) the lines from the Inspector's comet list (contract.md, Dec 10 ~05:10): from each row a thin line in its hue
// ---- to its comet's head, or to the map's edge pointing at it; a layer of its own, only while the list shows ----
{
  const w = await world({ pics: [FAM], claim: false });
  await w.frame();
  const m = w.monitor(), cv = m.canvas, Dr = w.mod.draw, EDGE = w.mod.look.EDGE;
  const lines = () => { const t = w.tree(), layer = w.byId("insp-lines", t); return layer ? layer.kidsResolved.filter(n => n.kind === "path").map(n => { const o = n.ops.find(x => x[0] === "path"); return { path: o[1], color: o[2], o: opv(n, "opacity") }; }) : null; };
  const strokes = () => (lines() ?? []).filter(l => l.path.kind === "stroke"), points = () => (lines() ?? []).filter(l => l.path.kind === "fill");
  // The rows' heights as the lines count them: the Inspector's border, its padding, the space's name, the label, the rows.
  const insp = w.byId("comet-inspector"), scroll = w.byId("insp-scroll"), head = scroll.kidsResolved[0];
  assert(near(opv(insp, "border"), Dr.INSP_BORDER, 1e-9) && near(opv(scroll, "py"), 14 * U, 1e-9) && near(opv(scroll, "gap"), Dr.LIST_GAP, 1e-9) && near(opv(head, "h"), 52 * U, 1e-9)
    && near(opv(w.byId("insp-list-label"), "h"), Dr.LIST_LABEL_H, 1e-9), "the Inspector drawn as the lines count it");
  // (The sums, by hand: border 1.5, padding 14, the name 52, gaps 2, the label 20, rows 28 + 2, half a row.)
  for (const i of [0, 1, 5]) assert(near(Dr.listRowY(i), (1.5 + 14 + 52 + 2 + 20 + 2 + i * 30 + 14) * U, 1e-9), `row ${i}'s middle`);
  assert(near(Dr.listDotX(2), (1.5 + 20 + 6 + 2 * 14 + 6) * U, 1e-9), "a row's dot, two deep");
  const D = m.D, plan = m.linesDrawn;
  assert(plan && plan.length === strokes().length && plan.length === D.procs.filter(p => m.L.circles.some(c => c.id === p.id) || m.L.strip?.circles.some(c => c.id === p.id)).length, `a line for each row with its comet on screen (${plan?.length})`);
  // ((FP1) The lines' layer over the map (its 0, 0), the Inspector floating at its place.)
  const P = m.panelAt(), ix = P.x;
  D.procs.slice(0, D.max).forEach((p, i) => {
    assert(near(opv(w.byId(`insp-proc:${p.id}`), "h"), Dr.LIST_ROW, 1e-9), "each row as tall as the lines count it");
    const l = plan.find(x => x.id === p.id), c = m.L.circles.find(x => x.id === p.id);
    if (!l || !c) return;
    assert(near(l.s.y, P.y + Dr.listRowY(i), 1e-6) && near(l.s.x, ix + Dr.listDotX(p.depth) - 7 * U, 1e-6), `${p.name}: from its row's dot`);
    const hx = (c.x - cv.v.x) * cv.v.z, hy = (c.y - cv.v.y) * cv.v.z;
    const inView = hx >= 0 && hx <= cv.w && hy >= 0 && hy <= cv.h && !(hx >= P.x && hx <= P.x + P.w && hy >= P.y && hy <= P.y + P.h);
    // (Merge 2: a head as drawn, A2a's headQ: far out the smallest keep 8 px across, the bigger their size over them.)
    if (inView) assert(!l.out && Math.hypot(l.e.x - hx, l.e.y - hy) <= (c.r * Math.max(cv.v.z, 8 / (2 * Math.min(c.r, 6 * U))) + 2 * U) + 1e-6, `${p.name}: to its head`);
    else assert(l.out && l.e.x >= 0 && l.e.x <= cv.w && l.e.y >= 0 && l.e.y <= cv.h, `${p.name}: out of view, to the map's edge`);
    assert.equal(l.color, c.dim ? w.mod.look.DIM : c.color, `${p.name}: in its hue`);
  });
  const st = strokes();
  assert(st.every(l => l.path.w <= 2 * U) && st.every(l => l.path.calls[0][0] === "move_to" && l.path.calls[1][0] === "curve_to"), "thin, one curve each");
  // (Merge 2) Far out a head keeps its generation's size (A2a's draw.js headQ: Kiro 16 px across, what it ran 11, theirs
  // 8): a line stops at the head's edge as drawn, never inside it.
  {
    const v1 = { ...cv.v }, zf = 0.3;
    cv.set({ x: v1.x + cv.w / v1.z / 2 - cv.w / zf / 2, y: v1.y + cv.h / v1.z / 2 - cv.h / zf / 2, z: zf }, null);
    await w.frame();
    const far = (m.linesDrawn ?? []).filter(l => !l.out), gens = new Set();
    for (const l of far) {
      const c = m.L.circles.find(x => x.id === l.id);
      if (!c) continue;
      const hx = (c.x - cv.v.x) * cv.v.z, hy = (c.y - cv.v.y) * cv.v.z, drawn = c.r * Math.max(cv.v.z, 8 / (2 * Math.min(c.r, 6 * U)));
      const d = Math.hypot(l.e.x - hx, l.e.y - hy);
      assert(d >= drawn - 1e-6 && d <= drawn + 2 * U + 1e-6, `far out (${cv.v.z.toFixed(2)}): ${c.name?.text ?? c.id}'s line stops at its head's edge as drawn (${d.toFixed(2)} from its middle, the head ${drawn.toFixed(2)})`);
      gens.add(c.gen);
    }
    assert(cv.v.z < 0.6 && gens.has(0) && gens.size >= 2, `far out: lines to heads of two generations, Kiro's among them (${[...gens]} at ${cv.v.z})`);
    cv.set(v1, null);
    await w.frame();
  }
  // A view that leaves comets out of it: their lines end at the map's edge with a point toward them.
  const v0 = { ...cv.v };
  cv.set({ x: v0.x - cv.w / v0.z * 0.9, y: v0.y, z: v0.z }, null);
  await w.frame();
  const after = m.linesDrawn;
  assert(after && after.some(l => l.out) && points().length === after.filter(l => l.out).length, `moved: the comets out of view pointed at from the map's edge (${after?.filter(l => l.out).length} of ${after?.length})`);
  for (const l of after.filter(x => x.out)) {
    assert(l.e.x >= 0 && l.e.x <= cv.w && l.e.y >= 0 && l.e.y <= cv.h, "the end on the map's edge, inside it");
    const c = m.L.circles.find(x => x.id === l.id), hx = (c.x - cv.v.x) * cv.v.z, hy = (c.y - cv.v.y) * cv.v.z;
    assert((hx - l.e.x) * l.out.x + (hy - l.e.y) * l.out.y > 0, "the point toward its head");
  }
  cv.set(v0, null);
  await w.frame();
  // Only while the list shows: a pick, the Inspector hidden, or the Try switch off: none.
  const cargo = FAM.procs.find(p => p.name === "cargo");
  await w.click(`insp-proc:${cargo.id}`);
  assert(!m.linesDrawn && !w.byId("insp-lines"), "a comet picked: its details, no lines");
  await w.key("escape");
  assert(m.linesDrawn && w.byId("insp-lines"), "back to the list: the lines again");
  S.setShared("comet.try", { lines: false });
  await w.frame(50); await w.frame(50);
  assert(!m.linesDrawn && !w.byId("insp-lines"), "comet.try.lines false: none");
  S.setShared("comet.try", {});
  await w.frame(50); await w.frame(50);
  assert(m.linesDrawn, "a missing key: on");
  await w.key("i", { key_char: "i" });
  await w.frame();
  assert(!w.byId("insp-lines") && !w.byId("insp-lines-none"), "the Inspector hidden: no lines layer");
  noErrors(w);
  // A pane: the lines inside the map, under its Inspector (which comes over the map), out from its left edge.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const p = await world({ spaces: [{ ...riftSpace(), active: false }, riftSpace({ id: "sp2", name: "api", active: true, folder: "/Users/owner/api" })], pics: [FAM],
    props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, size: [710, 900], claim: false, shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, "comet.insp.pane": { w: 260 } } });
  const pm = p.monitor();
  assert(!pm.linesDrawn, "a pane's Inspector hidden: no lines");
  await p.click("top-insp");
  const mapKids = p.byId("comet-map").kidsResolved.map(n => S.idOf(n));
  // (U1) Over the Inspector too, as the layout's: they leave it at its rows' dots across its left padding.
  assert(pm.linesDrawn && mapKids.indexOf("comet-insp") >= 0 && mapKids.indexOf("insp-lines") > mapKids.indexOf("comet-insp"), `over the map and its Inspector (${mapKids})`);
  const left = pm.canvas.w - pm.paneInspW();
  assert(pm.linesDrawn.every(l => l.s.x > left && (l.out ? l.e.x <= left : l.e.x < left)), "out from under the Inspector's left edge, to heads in what it leaves of the map");
  noErrors(p);
  // A short window: (U2) the list's part as tall as the Inspector leaves under its label (it scrolls by itself: no
  // "+N more"), the rows near the view built; a line only for a row in view.
  const sh = await world({ pics: [FAM], claim: false, size: [1800, 380] });
  await sh.frame();
  const sm = sh.monitor(), drawnRows = sh.ids(x => x.startsWith("insp-proc:")).length, ih = 380 - w.mod.look.TOP_H - w.mod.look.HINT_H - 2 * 16 * U;
  const SW = sm.D.list, seenRows = sm.D.procs.filter((_p, i) => Dr.listSeen(i, SW)).length;
  assert(sm.D.procs.length > seenRows && drawnRows === SW.to - SW.from && !text(sh.byId("insp-scroll")).includes("more"), `${drawnRows} of ${sm.D.procs.length} rows built, ${seenRows} in view, no "+N more"`);
  assert(Dr.LIST_TOP + SW.h + 14 * U <= ih + 1e-6, "the list's part fits the Inspector's height");
  assert(sm.linesDrawn.length <= seenRows, "a line only for a row in view");
  noErrors(sh);
  pass("(A2b) the lines from the Inspector's comet list: from each row's hue dot (rows of fixed heights, as the lines count them) a thin curve in its comet's hue to its head, or, out of view, to the map's edge with a point toward it; they follow the view; only while the list shows (none for a pick, with the Inspector hidden or comet.try.lines false; a missing key on); in a pane over the map and its Inspector");
}

// ---- (A2b) tracking, the monitor's side (contract.md, Dec 10 ~05:45): shared comet.track {space, terminal, label, at}:
// ---- only that terminal's family (where they came from dim), a top-bar chip with a ✕ that keeps the mark; a mark moved
// ---- to another space, or cleared, clears it ----
{
  const api = riftSpace({ id: "sp2", name: "api", folder: "/Users/owner/api" });
  const w = await world({ spaces: [{ ...riftSpace(), active: true }, { ...api, active: false }], pics: [FAM], claim: false });
  await w.frame();
  const m = w.monitor(), byId = new Map(FAM.procs.map(p => [p.id, p]));
  const lit = () => m.L.circles.filter(c => !c.dim).map(c => c.id).sort(), every = lit();
  const alerted = new Set((FAM.alerts ?? []).map(a => a.proc));
  assert(!w.byId("top-track"), "nothing tracked: no chip");
  S.setShared("comet.track", { space: RIFT, terminal: "t2", label: "&2 nvim", at: 5 });
  await w.frame(); await w.frame(10);
  const t2 = lit();
  assert(t2.length >= 1 && t2.every(id => byId.get(id).terminal === "t2" || alerted.has(id)) && t2.some(id => byId.get(id).name === "nvim"), `only t2's comets (and an alert's): ${t2.map(id => byId.get(id).name)}`);
  assert(every.some(id => !t2.includes(id) && byId.get(id).name === "claude"), "claude's, in another terminal, gone");
  const V = m.filters.last;
  assert(V && [...V.procs].every(id => byId.get(id).terminal === "t2" || alerted.has(id)), "the visible set: that terminal's processes");
  assert(V.lit instanceof Set, "tracking narrows what's lit");
  // Its boxes lit: only what they (and an alert's process) touched.
  for (const path of V.lit) {
    const e = [...FAM.files, ...FAM.outside].find(f => f.path === path);
    assert((e?.who ?? []).some(x => V.procs.has(x[0])) || (FAM.alerts ?? []).some(a => a.path === path), `${path}: touched by a tracked comet`);
  }
  // The chip: "tracking &2 nvim" right of the mark chip, with its ✕.
  const ids = w.ids(x => x.startsWith("top-"));
  assert.deepEqual(ids.slice(0, 3), ["top-chip", "top-track", "top-track-x"], `the chip beside the mark's (${ids.slice(0, 4)})`);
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
  pass("(A2b) tracking (comet.track): only that terminal's comets (an alert's too), its boxes lit only where they touched; where they came from in another terminal dim; a chip 'tracking &2 nvim' beside the mark chip with its words, its ✕ clears comet.track and keeps the mark, said; a track for another space does nothing here; the mark moved to another space, or cleared, clears it; read as RAM writes it");
}

// ---- (merge 2) the parts together: a preset picked in the settings window (part P) reaches the monitor's moving
// ---- dots (A2a, settings' grid_motion) and the lines from the Inspector's comet list (A2b, comet.try.lines) ----
{
  const w = await world({ pics: [FAM] });
  await w.frame();
  const m = w.monitor();
  const quarters = () => (w.canvasNode()?.kidsResolved ?? []).filter(k => String(S.idOf(k) ?? "").startsWith("map-star-")).length;
  const lineCount = () => { const l = w.byId("insp-lines", w.tree()); return l ? l.kidsResolved.filter(n => n.kind === "path").length : 0; };
  const settle = async () => { await w.frame(); await w.frame(10); await w.frame(50); };
  assert(quarters() === 0 && !m.motion() && lineCount() > 0 && m.linesDrawn?.length, `as it comes: still dots, the lines drawn (${lineCount()})`);
  const W = await settingsWin(w);
  await W.click("settings-preset-space");
  await settle();
  const looping = () => (w.canvasNode()?.kidsResolved ?? []).filter(k => /^map-star-/.test(String(S.idOf(k) ?? "")) && k.ops.some(o => o[0] === "loop" && o[1] === "opacity")).length;
  assert(m.motion() && quarters() === 4 && looping() === 4, `Space: the monitor's dots move (grid_motion ${m.filters.settings.grid_motion}, ${quarters()} layers of stars, ${looping()} looping)`);
  assert(lineCount() > 0, "Space: the lines still drawn (every Try switch on)");
  // ((S1) No twinkle step any more: the stars' loops run in Herdr, so neither the canvas nor the Inspector's lines are
  // drawn again for them; A2a's "one canvas draw a step" is none.)
  {
    const lp = () => [...w.h.renders].filter(([v]) => v.constructor.name === "LinesPart").reduce((a, [, n]) => a + n, 0);
    const mp = () => [...w.h.renders].filter(([v]) => v.constructor.name === "MapPart").reduce((a, [, n]) => a + n, 0);
    const l0 = lp(), m0 = mp();
    for (let t = 0; t < 8000; t += 100) await w.frame(100);
    // (Every map draw here comes with the lines' (a new picture's, a tick's): none of the canvas alone, as a step was.)
    assert(mp() - m0 === lp() - l0 && !("twinkling" in m.canvas), `the stars draw nothing in JavaScript (lines ${lp() - l0}, map ${mp() - m0} in 8 s: no canvas draw alone)`);
  }
  await W.click("settings-preset-classic");
  await settle();
  assert(w.h.shared.get("comet.try").lines === false && !m.motion() && quarters() === 0, "Classic: still dots, lines off");
  assert(lineCount() === 0 && !m.linesDrawn, `Classic: no lines from the Inspector (${lineCount()})`);
  await W.click("settings-preset-default");
  await settle();
  assert(lineCount() > 0 && m.linesDrawn?.length && quarters() === 0, "Default: the lines back, the dots still");
  await S.closeCopy(W.win);
  noErrors(w);
  pass("(merge 2) the parts together: Space picked in the settings window moves the monitor's dots (four layers of stars, the timer waiting), Classic stills them and takes the Inspector's lines away (comet.try.lines false), Default brings the lines back with still dots");
}

// ---- (A2c) follow: a camera that keeps a comet in view (the owner, Dec 10 ~04:00, decided ~04:05) ----------------
// F and the crosshair; the view moves only when the followed comet's head leaves the middle 50% of the canvas (screen
// space), gliding there; the picked comet, else the busiest, switching when it ends or another has led 3 s; his drag or
// scroll turns it off, zooming keeps it; off by default, kept per space with the view. A picture series: FAM with cargo
// the busiest, then cargo travelling, rustc busier, cargo ending.
{
  const RID = riftSpace().id, VKEY = `comet.view.${RID}.layout`;
  let seq = FAM.seq;
  const series = (edit = () => {}) => { const p = JSON.parse(JSON.stringify(FAM)); p.seq = ++seq; edit(p, n => p.procs.find(x => x.name === n)); return p; };
  const busier = (pr, n) => { pr.last30.read[pr.last30.read.length - 1] = n; };
  const base = series((_p, P) => busier(P("cargo"), 40));
  const w = await world({ pics: [base] });
  await w.frame(600);
  const m = w.monitor(), cv = m.canvas, V = w.mod.view;
  const push = async (edit, ms = 0) => { if (ms) await w.frame(ms); w.core.push(series((p, P) => { busier(P("cargo"), 40); edit?.(p, P); })); return w.frame(); };
  const idOf = n => m.L.circles.find(c => c.pr?.name === n)?.id, cOf = id => m.L.circles.find(c => c.id === id);
  const W = () => cv.free().w, scr = c => ({ x: (c.x - cv.v.x) * cv.v.z, y: (c.y - cv.v.y) * cv.v.z });
  const mid = c => near(scr(c).x, W() / 2, 1) && near(scr(c).y, cv.h / 2, 1);
  const put = (id, fx, fy, z = cv.v.z) => { const c = cOf(id); return setView(w, { x: c.x - fx * W() / z, y: c.y - fy * cv.h / z, z }); };
  const springs = () => (w.byId("map-world")?.ops ?? []).filter(o => o[0] === "spring").map(o => [o[1], o[2]]);
  const lit = () => JSON.stringify(w.byId("top-follow")?.ops.find(o => o[0] === "bg"));
  const F = () => w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
  const CARGO = idOf("cargo"), RUSTC = idOf("rustc");
  assert(CARGO && RUSTC && cOf(CARGO).running && !cOf(CARGO).dim, "(the picture: cargo and rustc running comets)");
  assert.equal(V.ranked(m.L.circles.filter(c => c.running && !c.dim).map(c => c.pr), "busiest")[0].id, CARGO, "(cargo the busiest)");
  // Off by default: the crosshair drawn unlit, the layer without springs; a new picture moves nothing.
  assert(w.byId("top-follow") && !cv.followOn && springs().length === 0, "off at first: the crosshair, no springs");
  const unlit = lit();
  await put(CARGO, 0.9, 0.5, 1);
  await w.frame(600);
  let v0 = { ...cv.v };
  await push();
  assert.deepEqual(cv.v, v0, "off: a new picture moves nothing");
  // F: on, lit, said, then cargo glides to the middle ((W1) comet's own steps, no spring on the layer); kept with the view.
  await F();
  assert(cv.followOn && lit() !== unlit, "F: on, the crosshair lit");
  assert(text(w.byId("hint-text")).startsWith("Follow: the view keeps the picked comet, else the busiest"), text(w.byId("hint-text")));
  assert(springs().length === 0 && cv.glide, "the view glides by comet's own steps: no spring on the layer");
  assert.deepEqual(cv.v, v0, "(its first step a frame on)");
  await w.frame(700);
  assert(mid(cOf(CARGO)) && cv.aim === CARGO, `F: cargo, the busiest, brought to the middle (${JSON.stringify(scr(cOf(CARGO)))} in ${W()} x ${cv.h})`);
  await w.frame(600);
  assert.deepEqual(w.h.shared.get(VKEY), { z: cv.v.z, follow: true }, "kept with the view: follow true, and the zoom (where the view is, is the comet's: merge 3)");
  // The dead zone: inside the middle 50% a new picture moves nothing; past it the view puts cargo back in the middle.
  for (const [fx, fy] of [[0.7, 0.3], [0.26, 0.74], [0.5, 0.26]]) {
    await put(CARGO, fx, fy, 1); await w.frame(600); v0 = { ...cv.v };
    await push();
    assert.deepEqual(cv.v, v0, `in the middle (${fx}, ${fy}): no move`);
  }
  for (const [fx, fy] of [[0.8, 0.5], [0.5, 0.2], [0.1, 0.9]]) {
    await put(CARGO, fx, fy, 1); await w.frame(600);
    await push(); await w.frame(700);
    assert(mid(cOf(CARGO)), `out of the middle (${fx}, ${fy}): back in the middle`);
  }
  // In screen space: cargo travels to another file; zoomed in the view moves, zoomed out it stays (same travel).
  const from = { ...cOf(CARGO) };
  const travel = (p, P) => { const c = P("cargo"); c.at = "src/d.rs"; c.trail.push(["src/d.rs", FAM.at + 500]); };
  const probe = series(travel);
  const LP = m.canvas.lay(probe, { width: m.mapW, now: m.now(), ...m.nav.opts(), tries: w.mod.comets?.tries?.(null) ?? undefined, visible: m.filters.visible(probe, m.now()) });
  const to = LP.circles.find(c => c.pr?.name === "cargo"), dx = Math.abs(to.x - from.x), dy = Math.abs(to.y - from.y);
  assert(dx + dy > 20, `(cargo travels: ${dx}, ${dy})`);
  const need = Math.min(dx > 0 ? W() / 4 / dx : Infinity, dy > 0 ? cv.h / 4 / dy : Infinity);
  const zIn = Math.min(4, need * 1.6), zOut = Math.max(0.1, need * 0.5);
  assert(zIn > need && zOut < need, "(a zoom where the travel leaves the middle, and one where it doesn't)");
  await put(CARGO, 0.5, 0.5, zOut); await w.frame(600); v0 = { ...cv.v };
  await push(travel);
  assert.deepEqual(cv.v, v0, `zoomed out (${zOut.toFixed(2)}): the same travel stays in the middle, no move`);
  await push();
  await put(CARGO, 0.5, 0.5, zIn); await w.frame(600); v0 = { ...cv.v };
  await push(travel); await w.frame(700);
  assert(cv.v.x !== v0.x || cv.v.y !== v0.y, `zoomed in (${zIn.toFixed(2)}): the travel leaves the middle, the view moves`);
  assert(mid(cOf(CARGO)) && cv.v.z === zIn, "and puts cargo back in the middle, at that zoom");
  await push();
  await w.key("0");
  await w.frame(600);
  // The picked comet wins; Esc: the busiest again.
  await put(RUSTC, 0.85, 0.15); await w.frame(600);
  // (Picked as a click picks it: rustc's head sits under cargo's in this picture.)
  S.call(w.root, "event", cx => m.select(`circle:${RUSTC}`, cx)); await w.frame(); await w.frame(700);
  assert(m.sel === `circle:${RUSTC}` && mid(cOf(RUSTC)), "a picked comet is the one followed");
  await w.key("escape"); await w.key("escape");
  await put(CARGO, 0.9, 0.9); await w.frame(600);
  await push(); await w.frame(700);
  assert(!m.sel && mid(cOf(CARGO)), "no pick: the busiest again");
  // Another busier: followed only once it has led 3 s; the one followed ending: the next at once.
  const rustcLeads = (_p, P) => busier(P("rustc"), 90);
  await push(rustcLeads);
  assert.equal(cv.aim, CARGO, "rustc busier: cargo still followed");
  await push(rustcLeads, 1500);
  assert.equal(cv.aim, CARGO, "1.5 s on: still cargo");
  await push(rustcLeads, 1600);
  assert.equal(cv.aim, RUSTC, "3 s on: rustc");
  await push();
  assert.equal(cv.aim, RUSTC, "cargo the busiest again: rustc kept for now");
  await push(undefined, 1600); await push(undefined, 1600);
  assert.equal(cv.aim, CARGO, "back to cargo once it has led 3 s");
  await push((_p, P) => { const c = P("cargo"); c.running = false; c.ended = m.now() - 200; });
  assert(cOf(CARGO) && !cOf(CARGO).running, "(cargo ended, still on the map)");
  assert(cv.aim && cv.aim !== CARGO && cOf(cv.aim)?.running, `cargo ended: the next at once (${cv.aim})`);
  await push();
  // Zooming keeps it: a pinch, ⌘ and the wheel, + - 0. No glide while it zooms, again once it settles.
  for (const zoom of [() => onCanvas(w, "on_pinch", { x: 300, y: 200 }, { delta: 0.2, touch_phase: "moved" }), () => wheelAt(w, { x: 300, y: 200 }, { x: 0, y: 80 }, { platform: true }),
    () => w.key("="), () => w.key("-", { key: "-", key_char: "-" }), () => w.key("0")]) {
    await zoom();
    assert(cv.followOn, "a zoom keeps follow on");
  }
  await onCanvas(w, "on_pinch", { x: 300, y: 200 }, { delta: 0.2, touch_phase: "moved" });
  assert(cv.zooming && !cv.glides() && springs().length === 0, "while it zooms: no glide (the view would lag its zoomed parts)");
  await w.frame(600);
  assert(cv.glides() && springs().length === 0, "settled: moves glide again (comet's own steps, no spring)");
  // A press that moves 3 px keeps it; a drag past DRAG_PX turns it off, said; no glide.
  const p0 = w.spot(`core:${cv.aim}`), press = () => w.bubble(w.canvasNode(), "on_mouse_down:left", { button: "left", click_count: 1, ...w.canvasEvent(p0) });
  const moveTo = q => { const ev = { ...w.canvasEvent(q), pressed_button: "left" }; w.fire(w.canvasNode(), "on_window_mouse_move", ev); w.fire(w.canvasNode(), "on_mouse_move", ev); };
  const release = q => { w.fire(w.canvasNode(), "on_window_mouse_up:left", { button: "left", click_count: 1, ...w.canvasEvent(q) }); w.fire(w.canvasNode(), "on_click", { click_count: 1, modifiers: {} }); };
  press(); await w.frame(); moveTo({ x: p0.x + 3, y: p0.y }); await w.frame(); release({ x: p0.x + 3, y: p0.y }); await w.frame();
  assert(cv.followOn, "3 px: a click, follow stays");
  press(); await w.frame(); moveTo({ x: p0.x + 30, y: p0.y + 10 }); await w.frame();
  assert(!cv.followOn && lit() === unlit && !cv.glides() && !cv.glide && springs().length === 0, "a drag: follow off, the crosshair unlit, no glide");
  assert(text(w.byId("hint-text")).startsWith("Follow is off: you moved the map"), text(w.byId("hint-text")));
  release({ x: p0.x + 30, y: p0.y + 10 }); await w.frame(600);
  assert(!("follow" in (w.h.shared.get(VKEY) ?? {})), "kept off");
  v0 = { ...cv.v };
  await push((_p, P) => busier(P("rustc"), 200));
  assert.deepEqual(cv.v, v0, "off: nothing moves the view");
  // The crosshair turns it on again; the wheel without the zoom modifier turns it off.
  // ((W1) The pointer leaves the map for the crosshair, as in Herdr: the drag, which now starts where a glide had got
  // to, may leave a head under the canvas's last pointer, whose words the hint line would keep.)
  S.call(w.root, "event", cx => cv.hovered(false, cx));
  await w.click("top-follow");
  assert(cv.followOn && lit() !== unlit, "the crosshair: on");
  await w.hover("top-follow");
  assert(text(w.byId("hint-text")).startsWith("Follow is on:") && text(w.byId("comet-hint")).endsWith("click  stop following  F"), text(w.byId("comet-hint")));
  await w.hover("top-follow", false);
  await wheelAt(w, { x: 300, y: 200 }, { x: 0, y: -40 });
  assert(!cv.followOn, "a scroll: follow off");
  await w.click("top-follow");
  await F();
  assert(!cv.followOn && text(w.byId("hint-text")).startsWith("Follow is off ("), "F again: off");
  // j k while following: a box's pick leaves the view to the follow (else the view would go to the box and back).
  await F(); await w.key("escape"); await w.key("escape"); await w.frame(600);
  assert(!m.sel && cv.aim, "(no pick: the busiest followed)");
  await put(cv.aim, 0.6, 0.4, 3); await w.frame(600); v0 = { ...cv.v };
  // ((FP1) What's in view: the free part beside the floating Inspector.)
  const r0 = { x0: cv.v.x, y0: cv.v.y, x1: cv.v.x + cv.free().w / cv.v.z, y1: cv.v.y + cv.h / cv.v.z };
  const far = m.L.order.find(b => b.kind === "file" && (b.x > r0.x1 || b.x + b.w < r0.x0 || b.y > r0.y1 || b.y + b.h < r0.y0));
  assert(far, "(a box out of view)");
  // (As j picks: select with reveal, main.js step.)
  S.call(w.root, "event", cx => m.select(far.id, cx, { reveal: true })); await w.frame();
  assert(m.sel === far.id && cv.v.x === v0.x && cv.v.y === v0.y, "j while following: the box is picked, the view stays on the comet");
  await w.key("j");
  assert(m.sel?.startsWith("file:") && cv.v.x === v0.x && cv.v.y === v0.y, "and j itself");
  noErrors(w);
  // Kept per space: a copy with follow kept starts following, its crosshair lit; a fitted view keeps {follow: true} alone.
  {
    const w2 = await world({ pics: [base], shared: { [VKEY]: { x: 0, y: 0, z: 1, follow: true } } });
    await w2.frame(600);
    assert(w2.monitor().canvas.followOn && JSON.stringify(w2.byId("top-follow").ops.find(o => o[0] === "bg")) !== unlit, "follow kept: on at the start, lit");
    const w3 = await world({ pics: [base], view: "fit" });
    await w3.frame(600);
    assert(!w3.monitor().canvas.followOn && w3.h.shared.get(VKEY) == null, "(fitted, off: nothing kept)");
    await w3.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
    await w3.frame(30);
    const kept = w3.h.shared.get(VKEY);
    assert(kept?.follow === true, `on: kept (${JSON.stringify(kept)})`);
    noErrors(w3);
  }
  pass("follow (A2c): F and the crosshair (lit while on, its words on the hint line); off at first; on, the view glides ((W1) comet's own steps, no spring; none while zooming, again once it settles) and the followed comet comes to the middle; it moves only when the comet's head leaves the middle 50% (screen space: the same travel moves a zoomed-in view, not a zoomed-out one); the picked comet, else the busiest; another busier is followed after 3 s, the followed one ending switches at once; zooming keeps it, a drag past 4 px or a scroll turns it off (said); kept per space with the view ({x, y, z, follow} or {follow} while fitted); a box's pick leaves the view to the follow");
}

// ---- (merge 3) the parts together with follow (A2c): the Inspector's lines while the layer glides (A2b); the filters
// ---- (B2, A2b's tracking) decide what's followed; presets (P) leave follow alone; a moved mark (B1) resets it ----
{
  const RID = riftSpace().id, VKEY = `comet.view.${RID}.layout`, api = riftSpace({ id: "sp2", name: "api", folder: "/Users/owner/api" });
  let seq = FAM.seq;
  const series = (edit = () => {}) => { const p = JSON.parse(JSON.stringify(FAM)); p.seq = ++seq; edit(p, n => p.procs.find(x => x.name === n)); return p; };
  const busier = (pr, n) => { pr.last30.read[pr.last30.read.length - 1] = n; };
  const w = await world({ spaces: [{ ...riftSpace(), active: true }, { ...api, active: false }], pics: [series((_p, P) => busier(P("cargo"), 40))] });
  await w.frame(600);
  const m = w.monitor(), cv = m.canvas, ev = f => S.call(w.root, "event", f);
  const push = async edit => { w.core.push(series((p, P) => { busier(P("cargo"), 40); edit?.(p, P); })); await w.frame(); return w.frame(10); };
  const idOf = n => m.L.circles.find(c => c.pr?.name === n)?.id, cOf = id => m.L.circles.find(c => c.id === id), nameOf = id => cOf(id)?.pr?.name;
  const onMap = () => m.L.circles.filter(c => !c.dim).map(c => c.id);
  const W = () => cv.free().w;
  const put = (id, fx, fy, z = cv.v.z) => { const c = cOf(id); return setView(w, { x: c.x - fx * W() / z, y: c.y - fy * cv.h / z, z }); };
  const CARGO = idOf("cargo");
  const refollow = async () => { ev(cx => cv.setFollow(false, cx)); ev(cx => cv.setFollow(true, cx)); await w.frame(100); assert.equal(cv.aim, CARGO, "(following cargo, the busiest)"); };
  await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
  await w.frame(100);
  assert(cv.followOn && cv.aim === CARGO, "(following cargo, the busiest)");
  // ((W1) The Inspector's lines while the view glides: comet moves the view itself, a step a frame, the layer and the
  // lines drawn at each step for the view then, so cargo's line ends on its head all along. Before, Herdr's springs took
  // the layer there over ~350 ms while the lines were drawn for the end place at once: the owner saw the wires come off.)
  const lineOf = () => m.linesDrawn?.find(l => l.id === CARGO);
  assert(lineOf(), "(cargo's line drawn)");
  // (Cargo put at 90% across, then a picture: its chase glides the view.)
  ev(cx => { const c = cOf(CARGO); cv.set({ x: c.x - 0.9 * W(), y: c.y - 0.5 * cv.h, z: 1 }, cx, true); });
  const v0 = { ...cv.v };
  await push();
  const to = { ...cv.goal() }, c = cOf(CARGO), z = cv.v.z;
  assert(cv.glide && (to.x !== v0.x || to.y !== v0.y), "(the view glides to bring cargo back to the middle)");
  const head = v => ({ x: (c.x - v.x) * z, y: (c.y - v.y) * z }), d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const edge = (c.r ?? 8 * U) * w.mod.draw.headQ(c.r ?? 8 * U, Math.max(z, w.mod.canvas.KMIN)) + 2 * U;
  let steps = 0, mids = 0;
  for (let i = 0; i < 80 && cv.glide; i++) {
    await w.frame(16);
    const v = cv.v, line = lineOf(), layer = w.byId("map-world");
    assert(!layer.ops.some(o => o[0] === "spring") && near(opv(layer, "left"), -v.x * z, 0.01) && near(opv(layer, "top"), -v.y * z, 0.01), `step ${i}: the layer at the view drawn, no spring`);
    assert(line && near(d(line.e, head(v)), edge, 0.5), `step ${i}: cargo's line ends on its head (${line && d(line.e, head(v)).toFixed(2)} px from it, ${edge.toFixed(2)} its edge)`);
    steps++;
    if (d(head(v), head(v0)) > 50 && d(head(v), head(to)) > 50) mids++;
  }
  assert(!cv.glide && cv.v.x === to.x && cv.v.y === to.y && steps >= 10 && mids >= 3, `the glide ends on its target in steps, the line on the head at each (${steps} steps, ${mids} well between)`);
  // (The same when F turns follow on with cargo off the middle: the first move comes with no new picture, and the lines
  // are drawn for it too.)
  ev(cx => cv.setFollow(false, cx));
  ev(cx => { const c = cOf(CARGO); cv.set({ x: c.x - 0.9 * W(), y: c.y - 0.5 * cv.h, z: 1 }, cx, true); });
  await w.frame(600);
  const v2 = { ...cv.v };
  await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
  await w.frame(100);
  const v3 = { ...cv.v }, line3 = lineOf();
  assert((v3.x !== v2.x || v3.y !== v2.y) && line3 && near(d(line3.e, head(v3)), edge, 0.5), `F: the first move draws the lines for it (${line3 && d(line3.e, head(v3)).toFixed(1)} px from cargo's head)`);
  // The filters decide what's followed: a followed comet the search bar, the kind chips, the comet count or tracking
  // hides (or leaves as a dim head) is followed no longer, at once (not after 3 s), and follow picks only from the
  // comets on screen.
  const hidden = what => {
    const shown = onMap();
    assert(!shown.includes(CARGO), `(${what}: cargo hidden or dim: ${shown.map(nameOf)})`);
    assert(cv.aim !== CARGO && (cv.aim == null || shown.includes(cv.aim)), `${what}: cargo followed no longer, the comet followed one on screen (${nameOf(cv.aim) ?? cv.aim})`);
  };
  ev(cx => m.filters.setText("nvim", cx)); await push();
  hidden("the search bar 'nvim'");
  assert.equal(nameOf(cv.aim), "nvim", "the search bar: nvim, the one on screen, followed at once");
  ev(cx => m.filters.escape(cx)); await push(); await refollow();
  const kind = ["gone", "new", "write", "read"].find(k => { ev(cx => m.filters.chip(k, false, cx)); const out = !m.filters.visible(m.pic, m.now())?.procs?.has(CARGO); ev(cx => m.filters.chip(k, false, cx)); return out; });
  assert(kind, "(a kind chip that hides cargo)");
  ev(cx => m.filters.chip(kind, false, cx)); await push();
  hidden(`the kind chip '${kind}' alone`);
  ev(cx => m.filters.chip(kind, false, cx)); await push(); await refollow();
  // (The comet count at 1 with rustc the busiest: cargo, where it came from, a dim head.)
  while (m.filters.count !== 1) ev(cx => m.filters.fewer(cx));
  await push((_p, P) => busier(P("rustc"), 90));
  hidden("the comet count at 1");
  assert.equal(nameOf(cv.aim), "rustc", "the comet count: rustc, the one shown, followed at once");
  ev(cx => { m.filters.count = null; m.filters.changed(null, cx); }); await push(); await refollow();
  S.setShared("comet.track", { space: RIFT, terminal: "t2", label: "&2 nvim", at: 5 });
  await w.frame(); await push();
  hidden("tracking &2 nvim");
  assert.equal(nameOf(cv.aim), "nvim", "tracking: nvim, in the tracked terminal, followed at once");
  S.setShared("comet.track", null); await w.frame(); await push(); await refollow();
  // Presets (part P) leave follow alone, and follow is in none of them.
  {
    const SW = await settingsWin(w);
    for (const p of ["classic", "space", "calm", "default"]) {
      await SW.click(`settings-preset-${p}`);
      await w.frame(); await w.frame(600);
      assert(cv.followOn && w.h.shared.get(VKEY)?.follow === true && !("follow" in (w.h.shared.get("comet.try") ?? {})), `the preset ${p}: follow still on, kept; comet.try without it`);
    }
    await S.closeCopy(SW.win);
    const src = readFileSync(join(MOD, "settings.js"), "utf8"), presets = src.slice(src.indexOf("export const PRESETS"), src.indexOf("PRESETS_DIR"));
    assert(presets.length > 100 && !/follow/i.test(presets), "no shipped preset names follow");
  }
  // A moved mark (B1) resets follow: the new space's own (nothing kept: off), and back, the old space's (kept: on).
  // (Merge 4, review 3's finding 5) Following at 200% (the owner's zoom while following: {z: 2, follow: true} kept): the
  // mark to api and back brings rift back at 200% (placed()'s keepZ), not Fit's zoom, and its next save keeps it.
  await setView(w, { ...cv.v, z: 2 }); await w.frame(600);
  assert(cv.followOn && cv.v.z === 2 && JSON.stringify(w.h.shared.get(VKEY)) === JSON.stringify({ z: 2, follow: true }), `(following at 200%, kept: ${JSON.stringify(w.h.shared.get(VKEY))})`);
  S.setShared("comet.mark", { space: "sp2", at: 20 });
  await w.frame(); await w.frame(10); await w.frame(600);
  assert(!cv.followOn && cv.aim == null, "the mark moved to api: follow off (api keeps none)");
  assert.notEqual(cv.v.z, 2, "(api at its own zoom)");
  S.setShared("comet.mark", { space: RIFT, at: 21 });
  await w.frame(); await w.frame(10); await w.frame(600);
  assert(cv.followOn, "the mark back on rift: its follow, kept with its view, on again");
  assert.equal(cv.v.z, 2, "the mark back on rift: at its kept zoom, 200%, not Fit's");
  await w.frame(600);
  assert.deepEqual(w.h.shared.get(VKEY), { z: 2, follow: true }, "and rift's kept view still holds the zoom");
  // (Cleared: the plain grid, no layout to read a kept follow from; follow off, the crosshair unlit if drawn.)
  const litNow = () => JSON.stringify(w.byId("top-follow")?.ops.find(o => o[0] === "bg"));
  const onBg = litNow();
  S.setShared("comet.mark", null);
  await w.frame(); await w.frame(10);
  assert(!cv.followOn && (!w.byId("top-follow") || litNow() !== onBg), "the mark cleared: follow off");
  noErrors(w);
  pass("(merge 3) the parts together with follow: the Inspector's lines are drawn for the view's new place at once while the layer glides (their head ends don't glide); the search bar, a kind chip, the comet count and tracking each stop following a comet they hide, follow taking one on screen at once; presets leave follow on and name it nowhere; a moved mark resets it to the new space's own");
}

// ---- (merge 3, the monitor review's finding) follow's kept view: while following, where the view is comes from the
// ---- comet, so a comet on the move writes nothing to comet.view.<id>.<form> (each write redraws every mod) ----
{
  const RID = riftSpace().id, VKEY = `comet.view.${RID}.layout`;
  let seq = FAM.seq, hop = 0;
  const series = (edit = () => {}) => { const p = JSON.parse(JSON.stringify(FAM)); p.seq = ++seq; edit(p, n => p.procs.find(x => x.name === n)); return p; };
  const busier = (pr, n) => { pr.last30.read[pr.last30.read.length - 1] = n; };
  // (Cargo, the busiest, moving between files: a picture each, the view left to settle after each.)
  const moving = () => series((_p, P) => { const c = P("cargo"); busier(c, 40); const f = ["src/d.rs", "src/b.rs"][hop++ % 2]; c.at = f; c.trail.push([f, FAM.at + 100 * hop]); });
  const w = await world({ pics: [series((_p, P) => busier(P("cargo"), 40))] });
  await w.frame(600);
  const m = w.monitor(), cv = m.canvas, ev = f => S.call(w.root, "event", f);
  const writes = () => (w.h.sharedWrites ?? []).filter(([k]) => k === VKEY).map(([, v]) => v);
  const run = async n => { let moves = 0; const w0 = writes().length;
    for (let i = 0; i < n; i++) { const v = { ...cv.v }; w.core.push(moving()); await w.frame(); await w.frame(600); if (cv.v.x !== v.x || cv.v.y !== v.y) moves++; }
    return { moves, writes: writes().slice(w0) }; };
  await setView(w, { ...cv.v, z: 2 }); await w.frame(600);
  const off = await run(12);
  assert.deepEqual(off.writes, [], `follow off, 12 pictures with cargo moving at 200%: no writes (${JSON.stringify(off.writes)})`);
  await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
  await w.frame(600);
  assert.deepEqual(writes().at(-1), { z: 2, follow: true }, `F: follow kept with the zoom, not where the view is (${JSON.stringify(writes().at(-1))})`);
  const on = await run(12);
  assert(on.moves >= 6, `(following, the view moves with cargo: ${on.moves} of 12)`);
  assert.deepEqual(on.writes, [], `following, 12 pictures with cargo moving: no writes from the moves (${on.moves} moves, ${on.writes.length} writes: ${JSON.stringify(on.writes.slice(0, 2))})`);
  // The owner's zoom while following: its zoom kept once it settles; follow off: the whole view.
  await w.key("="); await w.frame(600);
  assert.deepEqual(writes().at(-1), { z: Math.round(cv.v.z * 10000) / 10000, follow: true }, `a zoom while following: the zoom kept (${JSON.stringify(writes().at(-1))})`);
  const n0 = writes().length;
  await run(4);
  assert.equal(writes().length, n0, "and the moves after it write nothing");
  await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
  await w.frame(600);
  assert.deepEqual(writes().at(-1), { x: Math.round(cv.v.x * 100) / 100, y: Math.round(cv.v.y * 100) / 100, z: Math.round(cv.v.z * 10000) / 10000 }, `follow off: the whole view kept (${JSON.stringify(writes().at(-1))})`);
  noErrors(w);
  // Read back: {z, follow: true} starts following at that zoom, the followed comet in the middle.
  const w2 = await world({ pics: [series((_p, P) => busier(P("cargo"), 40))], shared: { [VKEY]: { z: 2, follow: true } } });
  await w2.frame(600);
  const c2 = w2.monitor().canvas, cargo = w2.monitor().L.circles.find(c => c.pr?.name === "cargo");
  const sx = (cargo.x - c2.v.x) * c2.v.z, sy = (cargo.y - c2.v.y) * c2.v.z, W2 = c2.free().w;
  assert(c2.followOn && c2.v.z === 2 && near(sx, W2 / 2, 1) && near(sy, c2.h / 2, 1), `{z: 2, follow: true} read back: following at 200%, cargo in the middle (z ${c2.v.z}, ${sx.toFixed(0)}, ${sy.toFixed(0)} in ${W2} x ${c2.h})`);
  noErrors(w2);
  pass("(merge 3) follow's kept view: following, 12 pictures with cargo moving at 200% write nothing (the view's place is the comet's); F keeps {z, follow: true}, the owner's zoom its zoom, follow off the whole view; {z, follow: true} reads back as following at that zoom");
}

// ---- (fix 2) the comets pass's monitor review (mon-review2-notes.md): the filters follow the mark (finding 1); a
// ---- preset that fails partway (4); one comet pane a tab (5); a lone pane keeps its record (7); presets.json's names (8) ----
const API2 = () => riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb9", index: 1, name: "1", active: true }] });
{
  // Finding 1: each space shows its own search, kinds, comet count and view as the mark moves, and nothing of one
  // space's is kept in the other's place. rift keeps none (the touched view, everything); api keeps the whole space
  // and written files only.
  const apiPlace = { folder: "", sel: null, nest: null, whole: true, kinds: ["write"] };
  const w = await world({ spaces: [riftSpace(), API2()], pics: [FAM], claim: true, whole: false, shared: { "comet.place.sp2": apiPlace } });
  await w.frame(600);
  const m = w.monitor(), F = m.filters, none = { find: "", good: "", kinds: null, count: null, whole: false, typing: false, menu: null };
  const state = () => ({ find: F.find, good: F.good, kinds: F.kinds, count: F.count, whole: F.whole, typing: F.typing, menu: F.menu });
  const shiftA = () => w.key("A", { key: "a", key_char: "A", modifiers: { shift: true } });
  // On rift: "cargo" searched, a comet fewer, then the kinds' menu opened.
  await w.key("f", { key_char: "f" });
  for (const ch of "cargo") await w.key(ch, { key_char: ch });
  await w.key("escape");
  await w.key("{", { key: "[", key_char: "{", modifiers: { shift: true } });
  const riftF = F.place();
  assert(riftF.find === "cargo" && Number.isInteger(riftF.count) && !riftF.whole && !riftF.kinds, `rift's filters: ${JSON.stringify(riftF)}`);
  await w.key("e", { key_char: "e" });
  assert(F.menu, "the kinds' menu open");
  // The mark moved to api (another copy, or RAM): api's own, nothing of rift's.
  S.setShared("comet.mark", { space: "sp2", at: 5 });
  await w.frame(); await w.frame(10);
  assert.equal(m.space?.id, "sp2", "the copy follows the mark");
  assert.deepEqual(state(), { ...none, kinds: ["write"], whole: true }, "api: the whole space and written files only (its place); no search, every comet, the menu closed");
  assert(F.bar().find === "" && F.bar().matches === null, "the bar: no search, no count of rift's");
  assert.deepEqual(w.h.shared.get("comet.place.sp2"), apiPlace, "api's place as it was");
  const apiWrites = () => (w.h.sharedWrites ?? []).filter(([k]) => k === "comet.place.sp2").length, aw = apiWrites();
  m.nav.save();
  assert.equal(apiWrites(), aw, "api's place recorded as kept, its filters with it: a save with nothing changed writes nothing");
  assert.deepEqual(w.h.shared.get(`comet.place.${RIFT}`), { folder: "", sel: null, nest: null, ...riftF }, "rift's kept as it was left");
  // A change on api (A twice) writes api's own: nothing of rift's.
  await shiftA(); await shiftA();
  const kept = w.h.shared.get("comet.place.sp2");
  assert(kept.whole === true && JSON.stringify(kept.kinds) === '["write"]' && !("find" in kept) && !("count" in kept), `api's place after a change: ${JSON.stringify(kept)}`);
  // Typing in api's bar as the mark moves back: rift's own again, the typing ended.
  await w.key("f", { key_char: "f" });
  await w.key("x", { key_char: "x" });
  assert(F.typing && F.find === "x", "typing on api");
  S.setShared("comet.mark", { space: RIFT, at: 6 });
  await w.frame(); await w.frame(10);
  assert.equal(m.space?.id, RIFT);
  assert.deepEqual(state(), { ...none, find: "cargo", good: "cargo", count: riftF.count }, "rift: its search and comet count again, the touched view, every kind, not typing");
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
  pass("(fix 2) the filters follow the mark: a moved mark brings the new space's own search, kinds, comet count and view (each back to its default where its place keeps none), the typing ended and the kinds' menu closed; nothing of one space's filters is shown in or kept into another's place");
}
{
  // Finding 4: a preset's commands first, its Try switches only once every one has gone through; one that fails stops
  // the batch and the window says which preset was applied only in part, and why; an old problem doesn't stop a batch.
  const w = await world({ pics: [CAT] });
  Object.assign(w.core.settings, { trail_style: "dots", box_life_s: 300, places: "packed", rank: "recent", grid_motion: true });
  S.setShared("comet.try", { arcs: false });
  await w.frame();
  const W = await settingsWin(w);
  const amber = w.mod.look.AMBER;
  W.lit = () => W.t.all.filter(n => /^settings-preset-(default|classic|calm|space|mine-\d+|custom)$/.test(S.idOf(n) ?? "") && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === amber))).map(n => S.idOf(n));
  const cmds = () => w.core.calls.filter(c => c[0] === "settings" && c.length > 1);
  const writes = k => (w.h.sharedWrites ?? []).filter(([x]) => x === k).length;
  const problem = () => text(W.sid("settings-problem"));
  // (The Nth settings command of the window's: SLOW past Herdr's 30 s, or REFUSED as an engine without it refuses it.)
  const exec0 = w.core.exec;
  let nth = 0, slow = 0, refuse = 0;
  w.core.exec = (args, opts, rec) => {
    if (args[0] === "settings" && args.length > 1) {
      nth++;
      if (nth === refuse) { w.core.calls.push(args); w.core.refused.push(args);
        return new Promise(r => setImmediate(() => r({ code: 1, stdout: `${JSON.stringify({ comet: 1, kind: "error", code: "bad_args", message: `settings ${args[1]}: unknown`, help: "" })}\n`, stderr: "" }))); }
      if (nth === slow) { w.core.sleep.settings = 31000; try { return exec0(args, opts, rec); } finally { w.core.sleep.settings = 0; } }
    }
    return exec0(args, opts, rec);
  };
  // Default from five settings of others': the third too slow. The first two set, none after it, comet.try as it was.
  nth = 0; slow = 3;
  let n0 = cmds().length, a0 = writes("comet.settings.at"), t0 = writes("comet.try");
  await W.click("settings-preset-default");
  await S.settle(); await S.advance(30100); await S.settle(); await W.draw(); await W.draw();
  assert.deepEqual(cmds().slice(n0), [["settings", "trail-style", "lines"], ["settings", "box-life", "60"], ["settings", "places", "fixed"]], "the third too slow: nothing run after it");
  assert.equal(writes("comet.try"), t0, "comet.try not written");
  assert.deepEqual(w.h.shared.get("comet.try"), { arcs: false }, "the Try switches as they were");
  assert.equal(writes("comet.settings.at"), a0 + 1, "comet.settings.at once: two settings did change");
  assert.equal(problem(), "Default was applied only in partcomet-core took longer than 30 s to answer and was stopped \u00b7 set: trail style, box life in comet-core (not used now) \u00b7 not set: places, which comets win, moving dots, the Try switches");
  assert.deepEqual(W.lit(), ["settings-preset-custom"], "the values are no preset's: custom");
  // An old problem (comet-core missing a moment), then Classic, whose first setting comet-core here refuses (an engine
  // without it): the batch goes on (the old problem cleared first), the rest set, the Try switches too, and it's said.
  w.core.mode = "missing";
  await W.click("settings-section-map");
  await W.click("settings-rank-busiest");
  assert(problem().startsWith("comet-core isn't installed"), "an old problem");
  w.core.mode = "ok";
  nth = 0; slow = 0; refuse = 1;
  n0 = cmds().length; a0 = writes("comet.settings.at");
  await W.click("settings-preset-classic");
  assert.deepEqual(cmds().slice(n0), [["settings", "trail-style", "dots"], ["settings", "places", "fixed"], ["settings", "rank", "busiest"], ["settings", "grid-motion", "off"]], "every command run, the refused first one too");
  assert.deepEqual([w.core.settings.places, w.core.settings.rank, w.core.settings.grid_motion], ["fixed", "busiest", false], "the rest set");
  assert.deepEqual(w.h.shared.get("comet.try"), tryOf(["wrappers", "sizes", "arcs", "rest", "own", "family", "lines", "thin", "thick", "rings"]), "Classic's Try switches set");
  assert.equal(writes("comet.settings.at"), a0 + 1);
  assert.equal(problem(), "Classic was applied only in partcomet-core here doesn't have trail style yet, so the monitor uses its default \u00b7 the rest is set");
  // An old problem, then a batch that goes through: no problem said, the Try switches set.
  w.core.mode = "missing";
  await W.click("settings-rank-recent");
  assert(problem().startsWith("comet-core isn't installed"), "an old problem again");
  w.core.mode = "ok";
  nth = 0; refuse = 0;
  n0 = cmds().length;
  // ((H1) Space: Calm has no comet-core command now (its ticks are comet.ticks), and an old problem stays when nothing
  // asks comet-core again.)
  await W.click("settings-preset-space");
  assert.deepEqual(cmds().slice(n0), [["settings", "grid-motion", "on"]], "Space: its moving dots");
  assert(!W.sid("settings-problem"), "nothing said over the window");
  assert.deepEqual(w.h.shared.get("comet.try"), tryOf(), "Space's Try switches");
  assert.deepEqual(W.lit(), ["settings-preset-space"]);
  // The first command failing: nothing set, so it wasn't applied.
  w.core.mode = "missing";
  t0 = writes("comet.try");
  await W.click("settings-preset-calm");
  assert(problem().startsWith("Calm wasn't appliedcomet-core isn't installed") && problem().endsWith(" \u00b7 not set: moving dots, the Try switches"), problem());
  assert.equal(writes("comet.try"), t0, "comet.try not written");
  w.core.mode = "ok";
  w.core.exec = exec0;
  await S.closeCopy(W.win);
  noErrors(w);
  pass("(fix 2) a preset's Try switches are written only once all its comet-core settings commands have gone through; one that fails (too slow) stops the batch, the window saying in its problem place which preset was applied only in part (or not at all), why, and what was and wasn't set; a setting comet-core here doesn't have is said and the rest set; an old problem is cleared before a batch, so it doesn't stop one");
}
{
  // Finding 5: one comet pane a tab, whatever space it was docked for. A pane docked beside p1 while rift was marked;
  // the mark moved to api: | and Enter (beside the terminal you came from) give that pane the keyboard, no second one.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ spaces: [riftSpace(), API2()], pics: [FAM], panes, focused: FOCUS, claim: true,
    shared: { "comet.back": "ram", "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  await w.frame(600);
  S.setShared("comet.mark", { space: "sp2", at: 5 });
  await w.frame(); await w.frame(10); await w.frame(600);
  const m = w.monitor();
  assert(m.space?.id === "sp2" && m.nav.opened, "api marked, its monitor open");
  w.h.ran.length = 0;
  await w.key("|", { key_char: "|" });
  await w.key("enter");
  await S.advance(60);
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.focus", "p50"], ["layout.switch", "ram"]], "the comet pane in that tab gets the keyboard: no pane.split");
  noErrors(w);
  pass("(fix 2) one comet pane a tab: after the mark moves, | beside the terminal you came from gives the comet pane already in that tab the keyboard (whatever space its record names), as a move to a tab does, and splits no second one");
}
{
  // Finding 7: Q keeps the records of the panes it leaves. From the layout: p50 (beside p1) closed, its record gone;
  // p60, alone in api's only tab, stays, and keeps its record.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false },
    { pane: "p60", terminal: null, mod: "comet", tab: "tb9", title: "comet", name: null, focused: false, zoomed: false }];
  const rec = { tok1: { pane: "p50", space: RIFT, beside: "p1" }, tok2: { pane: "p60", space: RIFT, beside: "p8" } };
  for (const refused of [false, true]) {
    const w = await world({ spaces: [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }] }), API2()],
      pics: [FAM], panes, focused: FOCUS, claim: true, shared: { "comet.panes": rec } });
    await w.frame(600);
    // (Herdr refusing pane.close: that pane stays, and keeps its record too.)
    if (refused) w.h.refuseRun = { "pane.close": "pane.close: refused" };
    w.h.ran.length = 0;
    const pw = (w.h.sharedWrites ?? []).filter(([k]) => k === "comet.panes").length;
    await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
    await w.frame(10); await w.frame();
    if (!refused) {
      assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane), ["p50"], "p50 closed; p60 left (closing it would close api)");
      assert.deepEqual(w.h.shared.get("comet.panes"), { tok2: rec.tok2 }, "p60's record kept, p50's gone");
      assert.equal((w.h.sharedWrites ?? []).filter(([k]) => k === "comet.panes").length, pw + 1, "comet.panes written once");
    } else assert.deepEqual(w.h.shared.get("comet.panes"), { tok1: { ...rec.tok1, closed: true }, tok2: rec.tok2 }, "p50 not closed: its record kept too, (PS) closed (it shows rift no more)");
    noErrors(w);
  }
}
{
  // The lone pane's own Q: it stays, its record with it ((PS) closed); (PS) @ pointing it at a space, it's a monitor
  // that knows its own pane again, and a second Q says again that it stays (not that it can't close itself).
  const panes = [{ pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false }];
  const rec = { tok1: { pane: "p50", space: RIFT, beside: "p1" } };
  const w = await world({ spaces: [riftSpace(), API2()], pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: { ...FOCUS, pane: "p50" }, claim: false, shared: { "comet.panes": rec } });
  const Q = async () => { w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} }); await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } }); await w.frame(10); await w.frame(); };
  await Q();
  const m = w.monitor();
  assert.equal(m.state, "lone", "it stays: its space's only pane");
  assert.deepEqual(w.h.shared.get("comet.panes"), { tok1: { ...rec.tok1, closed: true } }, "its record kept, (PS) closed");
  assert.equal(m.nav.myPane(), "p50", "it knows its own pane");
  S.setShared("comet.mark", { space: "sp2", at: 9 });
  await w.frame(); await w.frame(10); await w.frame(600);
  assert.equal(m.state, "lone", "(PS) another space marked: it stays as it said");
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.key("@", { key_char: "@" });
  m.menu.i = m.menu.items.findIndex(x => x.id === "sp2");
  await w.key("enter");
  await w.frame(); await w.frame(10); await w.frame(600);
  assert(m.space?.id === "sp2" && m.state !== "lone" && m.state !== "closed" && !m.nav.done, `(PS) @ api: a monitor again (${m.state})`);
  await Q();
  assert.equal(m.state, "lone", "Q again: it stays as its space's only pane, saying so");
  assert(!(w.h.paneClosed ?? []).length, "never closed");
  noErrors(w);
}
{
  // A pane beside a terminal: its own Q closes it, its record goes; Herdr refusing the close, the record stays.
  for (const refused of [false, true]) {
    const panes = [PANES()[0], { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false }];
    const rec = { tok1: { pane: "p50", space: RIFT, beside: "p1" } };
    const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: { ...FOCUS, pane: "p50" }, claim: false, shared: { "comet.panes": rec } });
    if (refused) w.h.refuseRun = { "pane.close": "pane.close: refused" };
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
    await w.frame(10); await w.frame();
    assert.deepEqual(w.h.shared.get("comet.panes"), refused ? { tok1: { ...rec.tok1, closed: true } } : {}, refused ? "not closed: its record kept ((PS) closed)" : "closed: its record gone");
    assert.equal(Boolean((w.h.paneClosed ?? []).length), !refused);
    noErrors(w);
  }
  pass("(fix 2) Q keeps comet.panes' records of the panes it leaves standing (alone in their space's only tab): such a pane still knows its own pane, and (PS) pointed at a space again its Q says it stays as its space's only pane; the panes it closes lose theirs");
}
{
  // Finding 8: presets.json's names. A name's length counted in characters when the file is read, as typing counts it
  // (24 emoji: saved, said and listed); a name with a newline or an escape code drawn as shown() draws it; a leading
  // UTF-8 byte order mark skipped.
  const w = await world({ pics: [CAT] });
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
    writeFileSync(file, `\uFEFF${JSON.stringify({ presets: [{ name: odd, settings: { places: "packed" } }, { name: esc, try: { sizes: false } }, { name: emoji }] })}`);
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
    assert(text(W.sid("settings-presets")).includes("c\u241b[31md: sizes by generation off."), "its line");
    await W.click("settings-preset-mine-0-delete");
    await W.click("settings-preset-mine-0-delete");
    assert(text(W.sid("settings-preset-said")).includes("Deleted a\u240ab from"), text(W.sid("settings-preset-said")));
    assert(!W.t.all.some(n => typeof n !== "string" && (n.kids ?? []).some(k => typeof k === "string" && /[\u0000-\u001f]/.test(k))), "no text drawn with a control character");
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")).presets.map(p => p.name), [esc, emoji], "the write after a byte order mark: the rest kept");
    await S.closeCopy(W.win);
    noErrors(w);
  } finally { rmSync(disk, { recursive: true, force: true }); }
  pass("(fix 2) presets.json's names: counted in characters when read, as typing counts them (24 emoji save, are said and listed); a newline or an escape code in one drawn as shown() draws it (its pill, its hint, its line, Deleted); a leading UTF-8 byte order mark skipped, and the file written after it");
}

// ---- (merge 4) the parts together: fix 2's filters that follow the mark (Filters.reset(), then restore()) with RX's
// ---- matcher (rx.js): each space's kept pattern matched by its own matcher as the mark goes A -> B -> A; a refused
// ---- one kept on one space sticks to no other; follow across a mark move with the reset ----
{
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
  const w = await world({ spaces: [riftSpace(), API2()], pics: [busy()], whole: false,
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
    const drawn = m.L.circles.filter(c => !c.dim && !alerted.has(c.pr?.id) && c.pr?.id !== pick).map(c => c.pr.name).sort();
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
  await w.key("f", { key_char: "f" });
  assert.equal(text(w.byId("hint-text")), `Not a pattern yet: ${REFUSED} \u00b7 comet's search has no backreferences \u00b7 the map keeps the last good one`, "the hint: rx.js's reason, no last good pattern of api's");
  await move("sp2", 9);
  look(B, "api after rift's refused one");
  assert.notEqual(opv(w.byId("top-find"), "border_color"), RED, "api's bar not red");
  assert(!F.typing, "the typing ended with the move");
  assert.equal(w.h.shared.get("comet.place.sp2")?.find, B, "api's place: its own pattern, not rift's refused text");
  assert.notEqual(w.h.shared.get(`comet.place.${RID}`)?.find, B, "rift's place: not api's pattern");
  noErrors(w);
  // Follow across the moves with the reset: each space's kept follow, the comet followed one its own filters show
  // (rift's search shows cargo, api's nvim and claude: nvim the busier), and A2c's dead zone keeps working after.
  const w2 = await world({ spaces: [riftSpace(), API2()], pics: [busy()], whole: false,
    shared: { [`comet.place.${RID}`]: { whole: true, find: A }, "comet.place.sp2": { whole: true, find: B },
      [`comet.view.${RID}.layout`]: { z: 1, follow: true }, "comet.view.sp2.layout": { z: 1, follow: true } } });
  await w2.frame(600);
  const m2 = w2.monitor(), c2 = m2.canvas, nm = id => m2.L?.circles.find(c => c.id === id)?.pr?.name;
  const move2 = async (space, at) => { S.setShared("comet.mark", { space, at }); await w2.frame(); await w2.frame(10); w2.core.push(busy()); await w2.frame(); await w2.frame(600); assert.equal(m2.space?.id, space); };
  assert(c2.followOn && nm(c2.aim) === "cargo", `rift: following cargo, the busiest its search shows (${nm(c2.aim)})`);
  await move2("sp2", 5);
  assert(c2.followOn && nm(c2.aim) === "nvim", `api: following nvim, the busiest its search shows, not rift's cargo (${nm(c2.aim)})`);
  await move2(RID, 6);
  assert(c2.followOn && nm(c2.aim) === "cargo", `rift again: following cargo (${nm(c2.aim)})`);
  // (The view keeps up: cargo put at 90% across, the next picture brings it back to the middle.)
  const W2 = () => c2.free().w, cargo = () => m2.L.circles.find(c => c.pr?.name === "cargo");
  S.call(w2.root, "event", cx => c2.set({ x: cargo().x - 0.9 * W2() / c2.v.z, y: cargo().y - 0.5 * c2.h / c2.v.z, z: c2.v.z }, cx, true));
  const v0 = { ...c2.v };
  w2.core.push(busy()); await w2.frame(); await w2.frame(600);
  const sx = (cargo().x - c2.v.x) * c2.v.z;
  assert(c2.followOn && (c2.v.x !== v0.x || c2.v.y !== v0.y) && Math.abs(sx - W2() / 2) < W2() / 4, `rift: the view brings cargo back into the middle (${sx.toFixed(0)} of ${W2()})`);
  noErrors(w2);
  pass("(merge 4) the parts together: as the mark goes rift -> api -> rift -> api, each space's kept pattern comes back and is matched by rx.js's matcher for its own text (any case for \\Susers, which JS's RegExp under the old smart case missed), the processes counted and drawn its own; a refused pattern kept on rift leaves it red with no filter at all (api's pattern not left behind it), the hint giving rx.js's reason, and sticks to neither place of api's; follow across the moves follows each space's busiest shown comet and keeps the view on it");
}

// ---- (merge 4, review 3's finding 6) a preset that differs only in Try switches: no comet-core command, so a
// ---- preset's words from before ("applied only in part") go; a problem comet-core gave stays (nothing asked it again) ----
{
  const w = await world({ pics: [CAT] });
  Object.assign(w.core.settings, { trail_style: "dots", box_life_s: 300, places: "packed", rank: "recent", grid_motion: true });
  S.setShared("comet.try", { arcs: false });
  const disk = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-home."));
  w.h.disk = disk;
  // (Two presets of one's own with the values Default leaves when its third command is too slow, and other Try switches.)
  const vals = { trail_style: "lines", box_life_s: 60, places: "packed", rank: "recent", grid_motion: true };
  mkdirSync(join(disk, ".config/comet"), { recursive: true });
  writeFileSync(join(disk, ".config/comet/presets.json"), JSON.stringify({ presets: [{ name: "sizes off", settings: vals, try: { arcs: false, sizes: false } }, { name: "rest off", settings: vals, try: { arcs: false, rest: false } }] }));
  try {
    await w.frame();
    const W = await settingsWin(w);
    const problem = () => text(W.sid("settings-problem")), cmds = () => w.core.calls.filter(c => c[0] === "settings" && c.length > 1);
    const exec0 = w.core.exec;
    let nth = 0;
    w.core.exec = (args, opts, rec) => {
      if (args[0] === "settings" && args.length > 1 && ++nth === 3) { w.core.sleep.settings = 31000; try { return exec0(args, opts, rec); } finally { w.core.sleep.settings = 0; } }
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
    assert.deepEqual(w.h.shared.get("comet.try"), tryOf(["arcs", "sizes"]), "its Try switches set");
    assert(!W.sid("settings-problem"), `the words about Default gone: ${problem()}`);
    // A problem comet-core gave (missing a moment) stays through a Try-only pick: nothing asked comet-core again.
    w.core.mode = "missing";
    await W.click("settings-section-map");
    await W.click("settings-rank-busiest");
    assert(problem().startsWith("comet-core isn't installed"), problem());
    await W.click("settings-preset-mine-1");
    await W.draw();
    assert.deepEqual(w.h.shared.get("comet.try"), tryOf(["arcs", "rest"]), "the other's Try switches set");
    assert(problem().startsWith("comet-core isn't installed"), `comet-core's own problem kept: ${problem()}`);
    w.core.mode = "ok";
    await S.closeCopy(W.win);
    noErrors(w);
  } finally { rmSync(disk, { recursive: true, force: true }); }
  pass("(merge 4, review 3) a preset that differs only in Try switches runs no comet-core command and clears a preset's words from before (Default applied only in part), its Try switches set; a problem comet-core itself gave stays, since nothing asked it again");
}

// ---- (merge 5) the parts together: RX2's too-slow refusal (rx.js's budget, filter.js visible()'s hook) with fix 2's
// ---- filters that follow the mark, follow (A2c) and the comet count (B2): a refusal is never kept and stays on its own
// ---- space, each space's last good pattern its own; after a moved mark the hook falls back to no search ----
{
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
  const w = await world({ spaces: [riftSpace(), API2()], pics: [series()], whole: false,
    shared: { [`comet.place.${RID}`]: { whole: true, find: GOOD }, "comet.place.sp2": { whole: true, find: B } } });
  await w.frame(600);
  const m = w.monitor(), F = m.filters, RED = w.mod.look.RED, place = id => w.h.shared.get(`comet.place.${id}`) ?? {};
  const move = async (space, at) => { S.setShared("comet.mark", { space, at }); await w.frame(); await w.frame(10); w.core.push(series()); await w.frame(); await w.frame(600); assert.equal(m.space?.id, space, `(the copy on ${space})`); };
  const shown = () => [...(F.last?.procs ?? [])].filter(id => !alerted.has(id)).sort();
  const drawn = () => m.L.circles.filter(c => !c.dim && !alerted.has(c.pr?.id)).map(c => c.pr.id).sort();
  const red = () => opv(w.byId("top-find"), "border_color") === RED;
  const look = (t, where) => {
    assert.deepEqual([F.find, F.good, F.bad(), red(), shown(), drawn()], [t, t, false, false, want(t), want(t)], `${where}: its own pattern, good, drawn (${JSON.stringify([F.find, F.good, shown()])})`);
  };
  look(GOOD, "rift");
  // Too slow as it's typed: the bar red, the reason on the hint line, rift's last good one in use.
  await w.key("f", { key_char: "f" });
  await w.key("$", { key_char: "$" });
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
  await w.key("f", { key_char: "f" });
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
  assert.deepEqual([shown(), drawn()], [ALL.filter(id => !alerted.has(id)), m.L.circles.filter(c => !c.dim && !alerted.has(c.pr?.id)).map(c => c.pr.id).sort()], "every comet, not api's pattern's");
  assert(drawn().includes("4700@1796731729000/kiro/bash/cargo"), "cargo drawn (api's pattern would hide it)");
  await w.key("f", { key_char: "f" });
  assert.equal(text(w.byId("hint-text")), `Too slow: ${SLOW2} \u00b7 ${X.TOO_SLOW} \u00b7 the map shows every process`, "the hint: no search");
  await w.key("escape");
  await w.key("A", { key_char: "A" });
  assert.equal(place(RID).find, undefined, `a save keeps no refused text (${JSON.stringify(place(RID))})`);
  noErrors(w);
  // Follow and the comet count through a refusal: rift keeps one comet and follow; the refused pattern leaves both
  // working on the last good one's comets, and } then shows two.
  const w2 = await world({ spaces: [riftSpace(), API2()], pics: [series()], whole: false,
    shared: { [`comet.place.${RID}`]: { whole: true, find: GOOD, count: 1 }, [`comet.view.${RID}.layout`]: { z: 1, follow: true } } });
  await w2.frame(600);
  const m2 = w2.monitor(), F2 = m2.filters, c2 = m2.canvas, nm = id => m2.L?.circles.find(c => c.id === id)?.pr?.id;
  const drawn2 = () => m2.L.circles.filter(c => !c.dim && !alerted.has(c.pr?.id)).map(c => c.pr.id).sort();
  const CARGO = "4700@1796731729000/kiro/bash/cargo";
  assert.deepEqual([c2.followOn, nm(c2.aim), drawn2()], [true, CARGO, [CARGO]], `one comet, followed (${JSON.stringify([nm(c2.aim), drawn2()])})`);
  await w2.key("f", { key_char: "f" });
  await w2.key("$", { key_char: "$" });
  assert.deepEqual([F2.find, F2.good, F2.bad(), F2.count], [SLOW1, GOOD, true, 1], "refused, the last good one and the count kept");
  w2.core.push(series()); await w2.frame(); await w2.frame(600);
  assert.deepEqual([c2.followOn, nm(c2.aim), drawn2()], [true, CARGO, [CARGO]], `through the refusal: one comet, still followed (${JSON.stringify([nm(c2.aim), drawn2()])})`);
  await w2.key("escape");
  await w2.key("}", { key_char: "}" });
  w2.core.push(series()); await w2.frame(); await w2.frame(600);
  assert.deepEqual([F2.count, drawn2(), c2.followOn, nm(c2.aim), F2.bad()], [2, want(GOOD), true, CARGO, true], `} shows two, follow stays on cargo (${JSON.stringify([F2.count, drawn2(), nm(c2.aim)])})`);
  assert.deepEqual([w2.h.shared.get(`comet.place.${RID}`)?.find, w2.h.shared.get(`comet.place.${RID}`)?.count], [GOOD, 2], "kept: the last good one and the count");
  noErrors(w2);
  pass("(merge 5) the parts together: a pattern too slow on rift's command lines (RX2) as it's typed keeps rift's last good one in use; the mark moved while typing: api's own pattern, not red, its hint its own, rift's place keeping its last good one and never the refused text; back on rift its own again; a kept pattern too slow on rift after a move from api falls back to no search (every comet, the bar red, the hint saying so), never api's pattern, and a save keeps no refused text; follow and the comet count keep working through a refusal (one comet followed, then } two)");
}

// ---- (merge 5) a kept search in a pane (merge 4's question, taken as suggested): its open field (188 px) ran past a
// ---- narrow pane's edge; in a pane it's the lit magnifier with its count, its text on the hint line as the pointer is
// ---- on it, f or a click opening the field; counted in the one drop order; red while refused or too slow ----
{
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
  const w = await world({ pics: [P], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [600, 900],
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, [`comet.place.${RIFT}`]: { whole: true, find: "cargo" } } });
  await w.frame();
  const m = w.monitor(), F = m.filters, L = w.mod.look;
  assert(m.form === "pane" && F.find === "cargo" && F.last?.matches > 0, `(a pane with cargo kept: ${m.form}, ${F.last?.matches})`);
  const N = String(F.last.matches);
  const used = () => { const top = w.byId("comet-top"), kids = top.kidsResolved.filter(k => typeof k !== "string");
    return kids.reduce((a, k) => a + (opv(k, "w") ?? opv(k, "min_w") ?? 0), 0) + (opv(top, "gap") ?? 0) * (kids.length - 1); };
  const glass = () => { const t = w.tree(), f = w.byId("top-find", t); return t.all.find(n => n.kind === "svg" && w.ancestors(n, t).includes(f)) ?? null; };
  const lit = () => [opv(w.byId("top-find"), "bg"), opv(w.byId("top-find"), "border_color"), opv(glass(), "text_color")];
  const ORDER = ["top-missed", "top-expand", "top-gear", "top-look", "top-mark", "top-follow", "top-insp", "top-dock"];
  const TRACK = { space: RIFT, terminal: "t1", label: "&1 kiro cargo test --workspace", at: 3 };
  for (const track of [false, true]) {
    S.setShared("comet.track", track ? TRACK : null);
    for (const W of [600, 420, 340]) {
      await w.resize(W, 900);
      const ids = w.ids(x => x.startsWith("top-")), say = `${W} px${track ? ", tracking" : ""}`;
      assert(ids.includes("top-find") && !ids.includes("top-find-text") && text(w.byId("top-find-count")) === N, `${say}: the kept search as its magnifier and count (${ids}; ${text(w.byId("top-find-count"))})`);
      assert.deepEqual(lit(), [L.alpha(L.FG, 0.12), L.alpha(L.FG, 0.55), L.FG], `${say}: lit`);
      assert(used() <= W + 1e-6, `${say}: nothing past the bar's right edge (${used()}: ${w.byId("comet-top").kidsResolved.filter(k => typeof k !== "string").map(k => `${S.idOf(k) ?? k.kind}=${Math.round(opv(k, "w") ?? opv(k, "min_w") ?? 0)}`)})`);
      assert(["top-chip", "top-alerts", "top-close", ...(track ? ["top-track", "top-track-x"] : [])].every(x => ids.includes(x)), `${say}: the chips, the alerts and the ✕ stay (${ids})`);
      const kept = ORDER.filter(x => ids.includes(x));
      assert.deepEqual(kept, ORDER.slice(ORDER.length - kept.length), `${say}: a pane's buttons go in the one order (${ids})`);
      if (kept.length < ORDER.length) assert(!ids.some(x => x === "top-whole" || x.startsWith("top-kind:")), `${say}: the other filters gave way first (${ids})`);
      // ((LM1) With the Look button, ⤢ gives way at 600 px too (^b M stays).)
      if (W === 600 && !track) assert(ORDER.slice(2).every(x => ids.includes(x)), `600 px: a pane's buttons all there but missed's count and ⤢ (${ids})`);
      if (track && W >= 420) assert(text(w.byId("top-track")).startsWith("tracking"), `${say}: the tracking chip keeps its words`);
    }
  }
  // (The kept magnifier's room comes out of the tracking chip's words first, as the mark chip's name is cut only past
  // "tracking…": at 680 px the tracking chip at "tracking…" and the mark chip keeping some of its name.)
  S.setShared("comet.track", TRACK);
  await w.resize(680, 900);
  assert(text(w.byId("top-chip")).startsWith("ri") && text(w.byId("top-track")) === "tracking\u2026" && used() <= 680 + 1e-6, `680 px, tracking: the tracking chip's words go first, the mark chip keeps some of its name (${JSON.stringify([text(w.byId("top-chip")), text(w.byId("top-track"))])})`);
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
  for (const [W, end] of [[340, "\u258f"], [420, "o\u258f"], [600, "cargo\u258f"]]) {
    await w.resize(W, 900);
    assert(used() <= W + 1e-6 && text(w.byId("top-find-text")).endsWith(end), `${W} px, typing: nothing past the edge, the text's end (${used()}: ${JSON.stringify(text(w.byId("top-find-text")))})`);
  }
  await w.key("escape");
  assert(!F.typing && !w.byId("top-find-text") && text(w.byId("top-find-count")) === N, "Esc: the magnifier and count again, the search kept");
  await w.key("f", { key_char: "f" });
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
  const w2 = await world({ pics: [FAM], shared: { [`comet.place.${RIFT}`]: { whole: true, find: "cargo" } } });
  await w2.frame();
  assert(w2.byId("top-find-text") && text(w2.byId("top-find-text")).startsWith("cargo"), "the layout: the field open with its text");
  noErrors(w2);
  pass("(merge 5) a kept search in a pane: its lit magnifier and count at 600, 420 and 340 px, with and without tracking (the field gave way, a pane's buttons in the one order, nothing past the bar's edge, the tracking chip's words kept at 420 and up); its text first on the hint line; a click or f opens the field (nothing past the edge while typing), Esc the magnifier again; a refused or too-slow pattern: the magnifier red, no count, its words on the hint line; the monitor's own layout keeps the field");
}

// ---- (merge 5) the settings window warns when comet-core won't take settings.json (the owner's answer to the engine
// ---- part's question, taken as suggested): `comet-core settings` answers why (null when serve takes it, else a
// ---- sentence with no path); an older engine doesn't carry it ----
{
  const w = await world({ pics: [CAT] });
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
  pass("(merge 5) the settings window's warning line: an answer with why (comet-core won't take settings.json) shows one line at the window's top, a lit warning icon, the sentence and then that comet-core doctor says how to fix it (no path of the window's own); why null or no why (an older engine): nothing; the next answer decides (a change answered without it: the line goes; with it: back)");
}

// ---- (merge 5, RX2's run: muts-rx X44 survived) each visible() starts its search pass afresh: two pictures, each pass
// ---- under the budget and the two together over it, keep a good pattern good ----
{
  const unit = "--crate-name miette_derive --edition=2018 /Users/owner/.cargo/registry/src/index.crates.io-6f17d22bba15001f/miette-derive-5.10.0/src/lib.rs ";
  const long = unit.repeat(Math.ceil(4000 / unit.length)).slice(0, 4000);
  const w = await world({ pics: [FAM] });
  await w.frame();
  const m = w.monitor(), F = m.filters, V = w.mod.view, X = w.mod.rx ?? (await (await import("./harness.mjs")).loadMod()).rx;
  // (Steps through every line to its end: no needed letters, and $ only matches there.)
  const P = "(?:\\S{0,9}\\s){12}$", rc = FAM.procs.find(x => x.name === "rustc");
  const pic = k => { const p = JSON.parse(JSON.stringify(FAM)); for (let j = 0; j < 30; j++) p.procs.push({ ...JSON.parse(JSON.stringify(rc)), id: `5${k}${j}@1`, pid: 5000 + 100 * k + j, argv: [`p${k}x${j}`, ...long.split(" ")], parent: null }); return p; };
  F.find = F.good = P;
  const works = [];
  for (const k of [1, 2]) { F.visible(pic(k), m.now(), m.T); works.push(V.pattern(P).re?.work ?? null); }
  assert.deepEqual([F.good, V.pattern(P).ok], [P, true], `two passes of 30 fresh 4,000-character lines: still good (${works})`);
  assert(works.every(n => n > X.BUDGET / 2 && n < X.BUDGET) && works[0] + works[1] > X.BUDGET, `(each pass under the budget, the two together over it: ${works} of ${X.BUDGET})`);
  noErrors(w);
  pass(`(merge 5) each visible() starts its search pass afresh: two pictures of 30 fresh 4,000-character command lines, ${works.join(" and ")} of the budget's ${X.BUDGET} each, keep a good pattern good`);
}

// ---- (merge 6) RX3's unfinished first pass with the parts: a kept search in a pane (its lit magnifier's count and its
// ---- hint wait while the pass goes on, then the right count), the mark moved mid-pass (no stale timer, the other
// ---- space's own pattern), follow through it, a too-slow refusal in a pane (the magnifier red); one timer at most,
// ---- none once done, nothing shared written by it; a pass ending inside a picture's layout draws its count ----
{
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
    const w = await world({ spaces: [riftSpace(), API2()], pics: [JSON.parse(JSON.stringify(FAM))], props: { space: RID, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [600, 900],
      shared: { "comet.panes": { tok1: { pane: "p50", space: RID, beside: "p1" } }, ...Object.fromEntries(Object.entries(places).map(([id, pl]) => [`comet.place.${id}`, pl])), ...more } });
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
    S.setShared("comet.panes", { tok1: { pane: "p50", space: RID, beside: "p1", point: "sp2" } });
    await w.frame(); await w.frame(1);
    assert.deepEqual([m.space?.id, F.good, F.going, timers(), m.pic], ["sp2", Q, null, 1, null], "moved: api's own pattern, rift's pass gone, the one timer still waiting");
    // (The old timer fires, then something is redrawn before api's first picture: no timer asked for by a pass that went.)
    await w.frame(FL.GO_ON_MS);
    await w.key("i", { key_char: "i" });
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
    S.setShared("comet.panes", { tok1: { pane: "p50", space: RID, beside: "p1", point: "sp2" } });
    await w2.frame(); await w2.frame(1);
    assert.deepEqual([K.m.space?.id, K.F.going?.find, K.F.going?.space, K.timers()], ["sp2", Q2, "sp2", 1], "api's own pass at once: the one timer");
    const r2 = await K.ticks();
    assert.deepEqual([K.F.going, K.F.last.matches, K.timers(), r2.peak <= 1, r2.writes], [null, want(Q2, busy()), 0, true, 0], `api's own done (${JSON.stringify(r2)})`);
    noErrors(w2);
  }
  // 3. Follow through an unfinished pass: on, aimed at a comet drawn, before and after it's done.
  {
    // (cargo on FAM: something to follow while the busy picture's pass goes on.)
    const P = "cargo|--test", pic = busy();
    assert(!V.pattern(P).slow, "(P fresh)");
    const w = await inPane(pic, { [RID]: { find: P } }, { [`comet.view.${RID}.pane`]: { z: 1, follow: true } });
    const { m, F, timers, ticks } = kit(w), c = m.canvas;
    const aimed = () => Boolean(c.aim) && m.L.circles.some(x => x.id === c.aim && !x.dim);
    assert.deepEqual([F.going?.find, c.followOn, aimed(), timers()], [P, true, true, 1], "unfinished: follow on, aimed at a comet drawn, one timer");
    const r = await ticks();
    assert.deepEqual([F.going, c.followOn, aimed(), timers(), r.writes, r.peak <= 1], [null, true, true, 0, 0, true], `done after ${r.n} ticks: follow still on and aimed (${JSON.stringify(r)})`);
    said.follow = r.n;
    noErrors(w);
  }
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
  pass(`(merge 6) RX3's unfinished first pass with the parts: a kept search in a pane at 600 px, its lit magnifier's count and its hint waiting ("still searching"), then the right count (${said.pane} ticks); the mark moved mid-pass: rift's pass gone with it, no timer asked for by it, api's own pattern going on and done with its own count (${said.moved} ticks), rift's place its own; follow on and aimed through it (${said.follow} ticks); too slow in a pane: lit and waiting, then red with no count (${said.slow} ticks); one timer at most, none once done, nothing shared written by the ticks; a new picture's count drawn, and a pass ending inside a picture's layout too`);
}

// ---- (merge 6, review 5 of RX3) an unfinished pass's ticks lay nothing out; the set kept is the current picture's (an
// ---- alert arriving mid-pass drawn at once); the branches' letters for 8 branches at most; a class that can't merge
// ---- is a few comparisons; a closed monitor's queued tick does nothing; goOn() asks first; the answers capped ----
{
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
  const open = async (P, pic) => {
    const w = await world({ pics: [JSON.parse(JSON.stringify(FAM))], shared: { [`comet.place.${RIFT}`]: { find: P } } });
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
    const lay0 = m.canvas.lay.bind(m.canvas), ref0 = m.refresh.bind(m);
    m.canvas.lay = (...a) => { lays++; return lay0(...a); };
    m.refresh = (...a) => { refreshes++; return ref0(...a); };
    const per = [];
    for (let k = 0; k < 40 && F.going; k++) { lays = refreshes = 0; await w.frame(FL.GO_ON_MS); per.push([lays, refreshes]); }
    m.canvas.lay = lay0; m.refresh = ref0;
    assert(per.length >= 2 && !F.going, `(done after ${per.length} ticks, one at least unfinished)`);
    assert(per.slice(0, -1).every(([l, r]) => l === 0 && r === 0) && per.at(-1)[0] === 1 && per.at(-1)[1] >= 1, `unfinished ticks lay out and draw nothing, the last one lays out once: ${JSON.stringify(per)}`);
    assert.deepEqual([timers(), F.last.matches], [0, B.procs.filter(pr => V.matches({ test: t => new RegExp(P, "i").test(t) }, pr)).length], "done: no timer, the right count");
    said.ticks = per.length;
    noErrors(w);
  }
  // 2. An alert arriving mid-pass: the set kept is made from the new picture (the kept set's comets standing in for
  // the search), so the alert's process and box are drawn at once and ! finds it; new processes wait for the pass.
  {
    const P = "--test|benchmarks", CAT = "9999@1", PATH = "~/.ssh/id_ed25519";
    assert(!V.pattern(P).slow, "(P fresh)");
    const first = busy();
    const { w, m, F } = await open(P, first);
    assert(F.going?.find === P, "(unfinished)");
    const kept = [...F.last.procs].sort();
    // (200 more new lines, so the pass is unfinished again, and a cat reading the key with its alert.)
    const P2 = busy(90, 200, first), at = P2.at;
    P2.procs.push({ ...JSON.parse(JSON.stringify(T0)), id: CAT, pid: 9999, name: "cat", argv: ["cat", "/Users/owner/.ssh/id_ed25519"], parent: null, files: [[PATH, "read", at]], at: PATH });
    P2.outside = [...(P2.outside ?? []), { path: PATH, did: "read", last: at, sensitive: true, who: [[CAT, "read", 1, at]] }];
    P2.alerts = [...(P2.alerts ?? []), { path: PATH, proc: CAT, at, kind: "read" }];
    P2.unseen = (P2.unseen ?? 0) + 1;
    w.core.push(P2); await w.frame(); await w.frame(1);
    assert(F.going?.find === P, `(still unfinished on the new picture: ${JSON.stringify(F.going)})`);
    assert.deepEqual([F.last.procs.has(CAT), F.last.boxes?.has(PATH) ?? null, m.L.circles.some(c => c.pr?.id === CAT), m.L.oboxes.some(b => b.path === PATH)], [true, true, true, true], "the alert's process and box in the set and drawn at once");
    assert.deepEqual([...F.last.procs].filter(id => id !== CAT).sort(), kept, "the kept set's comets, no new one before the pass is done");
    await w.key("!", { key_char: "!" });
    assert.equal(m.sel, `out:${PATH}`, "! finds the alert's box");
    for (let k = 0; k < 20 && F.going; k++) await w.frame(FL.GO_ON_MS);
    assert(!F.going && F.last.procs.has(CAT) && F.last.procs.has("7179@1"), "done: the new lines too");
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
  pass(`(merge 6, review 5 of RX3) an unfinished pass's ticks run the pass alone, laying out and drawing nothing until it's done (${said.ticks} ticks, the last laying out once); an alert arriving mid-pass drawn at once with its box (the set kept made from the new picture, the kept comets standing in for the search, no new one before the pass is done) and ! finds it; a closed monitor's queued tick makes no pass; goOn() takes the timer's slot only once it's asked for; the branches' letters looked for natively for ${X.EITHER_MAX} branches at most; a class that can't merge read ${said.reads} ranges for three tests; the answers capped at ${X.CACHE_ENTRIES}`);
}

// ---- (merge 7, review 6 of merge 6) an unfinished tick costs the pass alone (the search before the rest of the set,
// ---- the kept set kept as it is); the search's matches stand in whatever is tracked; the kept matches come before
// ---- the chips and the count; relayouts reuse the pass going on (a pane's opening spends one budget); the ticks
// ---- 50 ms apart; a refusal's words under 900 px ----
{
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
    const w = await world({ pics: [JSON.parse(JSON.stringify(FAM))], shared: { [`comet.place.${RIFT}`]: place } });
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
    const v0 = F.visible.bind(F), lay0 = m.canvas.lay.bind(m.canvas);
    F.visible = (...a) => { inside = true; try { return v0(...a); } finally { inside = false; } };
    m.canvas.lay = (...a) => { lays++; return lay0(...a); };
    const per = [];
    for (let k = 0; k < 40 && F.going; k++) { reads = lays = 0; const n0 = F.going.passes; await w.frame(FL.GO_ON_MS); per.push([reads, lays, F.going ? F.going.passes - n0 : "done"]); }
    F.visible = v0; m.canvas.lay = lay0;
    assert(per.length >= 2 && !F.going, `(done after ${per.length} ticks, one at least unfinished: ${JSON.stringify(per)})`);
    assert(per.slice(0, -1).every(([r, l, d]) => r === 0 && l === 0 && d === 1), `unfinished ticks: the pass alone, going on each tick, no set made past it and nothing laid out ([outside reads, lays, passes]: ${JSON.stringify(per)})`);
    assert(per.at(-1)[0] > 0 && per.at(-1)[1] === 1, `the done tick makes the set and lays it out once (${JSON.stringify(per.at(-1))})`);
    assert.equal(F.last.matches, B.procs.filter(pr => V.matches({ test: t => new RegExp(P, "i").test(t) }, pr)).length, "done: the right count");
    said.ticks = per.length;
    noErrors(w);
  }
  // 2. The kept matches come before the chips and the count: count 1 kept, a pass unfinished, } pressed: two comets drawn
  // at once (and a chip: the kept set's other comet back as written-only goes).
  {
    const P = "cargo|nvim|--test", B = busy(false, 90);
    assert(!V.pattern(P).slow, "(P fresh)");
    const { w, m, F } = await open({ find: P, count: 1 }, B);
    // (The comets drawn the pattern matches: cat, with FAM's alert, shows always.)
    const drawn = () => m.L.circles.filter(c => !c.dim && ["cargo", "nvim"].includes(c.pr?.name)).map(c => c.pr.name).sort();
    assert.deepEqual([F.going?.find, F.count, drawn().length], [P, 1, 1], `(count 1, the pass unfinished: one comet drawn: ${drawn()})`);
    await w.key("}", { key_char: "}" });
    assert.deepEqual([F.going?.find, F.count, drawn()], [P, 2, ["cargo", "nvim"]], "} pressed mid-pass: two comets drawn at once");
    said.kept = drawn().join(" and ");
    noErrors(w);
  }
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
      w = await world({ spaces: [riftSpace(), API2()], pics: [B], props: { space: RID, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [600, 900],
        shared: { "comet.panes": { tok1: { pane: "p50", space: RID, beside: "p1" } }, [`comet.place.${RID}`]: { find: P } } });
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
  pass(`(merge 7, review 6 of merge 6) an unfinished tick costs the pass alone: no visible set made past it and nothing laid out, the pass going on each tick (${said.ticks} ticks on a busy build of 250 rustc lines with 50 files each and 100 outside boxes, the done one making the set and laying it out once); count 1 kept, } pressed mid-pass: ${said.kept} drawn at once; tracking stopped mid-pass: another terminal's match shows at once; a pane's opening on a busy build: ${said.opening} visible sets, one pass; the ticks 50 ms apart; a refusal's words at 600 px without the reason`);
}

// ---- (merge 7b) a search that never ends refused after about 2 s; a long refused pattern shortened in the middle so
// ---- the words about the map stay whole (600 and 1600 px, in a pane and in the layout) ----
{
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
      const w = await world({ pics: [JSON.parse(JSON.stringify(FAM))], shared: { [`comet.place.${RIFT}`]: { find: P } } });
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
        ? await world({ spaces: [riftSpace(), API2()], pics: [JSON.parse(JSON.stringify(FAM))], props: { space: RID, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [W, 900],
          shared: { "comet.panes": { tok1: { pane: "p50", space: RID, beside: "p1" } }, [`comet.place.${RID}`]: place } })
        : await world({ pics: [JSON.parse(JSON.stringify(FAM))], size: [W, 900], shared: { [`comet.place.${RIFT}`]: place } });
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
  pass(`(merge 7b) a search that never ends refused after GO_ON_PASSES (${FL.GO_ON_PASSES}) passes: ${said.refused} in Herdr's engine; a refused pattern's words whole on the hint line, a long pattern shortened in the middle so what the map shows stays (${said.words} cases: 600 and 1600 px, in a pane and in the layout, with and without a last good one, typing and with the pointer on the search); the processes' files indexed by path once a set (${said.reads}), every visible set as with the scan (${said.same})`);
}

// ---- (LAG) the map's moves cost less: a drag's and a pointer's steps applied at most once a frame, the latest
// ---- (canvas.js pace, flush, drawn); a step of the view inside the built region draws the canvas (and the lines)
// ---- alone, building no grid or edge path (gridPath, edgesEl); a hover lighting a family builds no tail; a new
// ---- picture waits while a drag or a wheel goes on, the newest taken when it ends (main.js take, gestureOver); the
// ---- grid's paths, paint's colors and the hues' names bounded ----
{
  const B = big();
  const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [1800, 1100] });
  const m = w.monitor(), cv = m.canvas, C = w.mod.canvas, D = w.mod.draw, LK = w.mod.look;
  await w.frame();
  let sets = 0, rehits = 0;
  const set0 = cv.set, rehit0 = cv.rehit;
  cv.set = function (v, cx) { sets++; return set0.call(this, v, cx); };
  cv.rehit = function (cx) { rehits++; return rehit0.call(this, cx); };
  const names = () => [...new Set(w.rendered.map(v => v.constructor.name))].sort();
  const mid = { x: Math.round(cv.w / 2), y: Math.round(cv.h / 2) };
  const moveTo = (p, held = true) => { const ev = { ...w.canvasEvent(p), ...(held ? { pressed_button: "left" } : {}) };
    w.fire(w.canvasNode(), "on_window_mouse_move", ev); w.fire(w.canvasNode(), "on_mouse_move", ev); };
  const release = p => { w.fire(w.canvasNode(), "on_window_mouse_up:left", { button: "left", click_count: 1, ...w.canvasEvent(p) }); w.fire(w.canvasNode(), "on_click", { click_count: 1, modifiers: {} }); };
  // (The canvas's own paths: the darker edges' and the grid's, its first kids.)
  const own = () => w.canvasNode().kidsResolved.filter(k => k.kind === "path").map(k => opv(k, "path"));
  // (The Inspector's lines: their paths drawn, and every draw of them and the native path calls it makes.)
  const host = globalThis.__cometHost, lineCount = () => { const l = w.byId("insp-lines", w.tree()); return l ? l.kidsResolved.filter(n => n.kind === "path").length : 0; };
  let lineDraws = 0, linePaths = 0;
  const drawLines0 = m.drawLines;
  m.drawLines = function (cx) { lineDraws++; const a = host.pathCalls; try { return drawLines0.call(this, cx); } finally { linePaths += host.pathCalls - a; } };
  assert(m.linesDrawn?.length && lineCount() > 0, `(the Inspector's lines drawn before the drag: ${lineCount()})`);
  w.bubble(w.canvasNode(), "on_mouse_down:left", { button: "left", click_count: 1, ...w.canvasEvent(mid) });
  await w.frame();
  // (Counted from the drag's first step: the press drew the canvas, and the lines with it, before any move.)
  lineDraws = 0; linePaths = 0;
  const v0 = { ...cv.v };
  sets = 0;
  moveTo({ x: mid.x - 10, y: mid.y });
  assert(sets === 1 && near(cv.v.x, v0.x + 10 / v0.z, 1e-9), `a drag's first step at once (${sets})`);
  // 1. Steps before the canvas is drawn again (120 events a second, a frame every 8-16 ms): kept, the latest applied
  // once it's drawn.
  for (const dx of [20, 30, 40]) moveTo({ x: mid.x - dx, y: mid.y - dx / 4 });
  assert(sets === 1 && near(cv.v.x, v0.x + 10 / v0.z, 1e-9), `three steps before the canvas is drawn: kept, none applied (${sets})`);
  // (The canvas drawn, then the 0 ms timer its draw asked for, well inside FRAME_MS.)
  await w.frame();
  await w.frame(1);
  assert(sets === 2 && near(cv.v.x, v0.x + 40 / v0.z, 1e-9) && near(cv.v.y, v0.y + 10 / v0.z, 1e-9), `the canvas drawn: the latest alone applied (${sets}, ${JSON.stringify(cv.v)})`);
  // 2. A step inside the built region: the canvas (and the Inspector's lines, while drawn) alone, no path built for
  // the grid or the edges (the same built paths, the grid's element placed at its first dot).
  const before = own();
  assert(before.length >= 5 && before.some(p => p.dash), `(the canvas's edges and grid: ${before.length} paths)`);
  moveTo({ x: mid.x - 47, y: mid.y - 13 });
  await w.frame();
  const drawn = names();
  assert(drawn.includes("MapPart") && drawn.every(n => ["MapPart", "TiesPart"].includes(n)), `a step of the view during a drag draws the canvas alone, not the Inspector's lines: ${drawn}`);
  // (The owner, Dec 10 2026: the Inspector's lines hidden while he drags, back when he lets go.)
  assert(!w.byId("insp-lines", w.tree()) && w.byId("insp-lines-none", w.tree()), "a drag going on: the Inspector's lines hidden");
  assert(lineDraws === 0 && linePaths === 0, `a drag's frames build no line path (${lineDraws} draws of the lines, ${linePaths} path calls)`);
  const after = own();
  assert(after.length === before.length && after.every((p, i) => p === before[i]), "a step of the view builds no grid or edge path (the kept ones)");
  // 3. A picture during the drag waits; the newest is taken at its end.
  const seq0 = Number(m.pic.seq);
  w.core.push({ ...B, seq: seq0 + 1, at: B.at + 1000 });
  await w.frame(1000);
  w.core.push({ ...B, seq: seq0 + 2, at: B.at + 2000 });
  await w.frame(1000);
  assert(!names().includes("WorldPart"), `nor the fades' relayout (${names()})`);
  assert(Number(m.pic.seq) === seq0 && Number(m.held?.pic?.seq) === seq0 + 2, `pictures during a drag wait, the newest kept (${m.pic.seq}, held ${m.held?.pic?.seq})`);
  // (The owner, Dec 10 2026: except one that brings a new alert, taken at once; alerts always show.)
  const A = { ...B, alerts: [...B.alerts, { path: "~/.out/place_0", proc: B.procs[6].id, at: B.at + 2400 }] };
  w.core.push({ ...A, seq: seq0 + 3, at: B.at + 2500 });
  await w.frame(1);
  assert(Number(m.pic.seq) === seq0 + 3 && !m.held && cv.dragging(), `a picture with a new alert during a drag taken at once (${m.pic.seq}, held ${m.held?.pic?.seq})`);
  assert(!w.byId("insp-lines", w.tree()) && lineDraws === 0, `the drag goes on: the lines still hidden (${lineDraws} draws)`);
  w.core.push({ ...A, seq: seq0 + 4, at: B.at + 2800 });
  await w.frame(1);
  assert(Number(m.pic.seq) === seq0 + 3 && Number(m.held?.pic?.seq) === seq0 + 4, `the next with no new alert waits (${m.pic.seq}, held ${m.held?.pic?.seq})`);
  release({ x: mid.x - 47, y: mid.y - 13 });
  await w.frame();
  assert(Number(m.pic.seq) === seq0 + 4 && !m.held, `the drag's end: the newest taken (${m.pic.seq})`);
  await w.frame();
  assert(lineCount() > 0 && lineDraws > 0 && m.linesDrawn?.length, `the drag's end: the Inspector's lines back (${lineCount()} paths, ${lineDraws} draws)`);
  m.drawLines = drawLines0;
  // 4. A wheel step: a picture just after it waits HOLD_MS (a wheel has no end event), then it's taken.
  await w.frame(C.HOLD_MS);
  await wheelAt(w, mid, { x: 0, y: -40 });
  w.core.push({ ...A, seq: seq0 + 5, at: B.at + 3000 });
  await w.frame();
  assert.equal(Number(m.pic.seq), seq0 + 4, "a picture just after a wheel step waits");
  await w.frame(C.HOLD_MS);
  assert.equal(Number(m.pic.seq), seq0 + 5, `taken HOLD_MS (${C.HOLD_MS} ms) after the wheel's last step`);
  // (One with a new alert just after a wheel step: at once.)
  await wheelAt(w, mid, { x: 0, y: 40 });
  w.core.push({ ...A, seq: seq0 + 6, at: B.at + 3050, alerts: [...A.alerts, { path: "~/.out/place_1", proc: B.procs[7].id, at: B.at + 3040 }] });
  await w.frame();
  assert(cv.busy() && Number(m.pic.seq) === seq0 + 6, `a picture with a new alert just after a wheel step taken at once (${m.pic.seq})`);
  // 5. Pointer moves (no button): at most one applied a frame, the latest; one that lights a comet's family builds
  // no tail (the bands' kept paths, opacities set).
  await w.frame(C.HOLD_MS);
  w.fire(w.canvasNode(), "on_hover", true);
  const spotOf = id => { try { return w.spot(id); } catch { return null; } };
  const boxes = w.ids(id => id.startsWith("file:")).map(id => [id, spotOf(id)]).filter(([, p]) => p).slice(0, 2);
  assert.equal(boxes.length, 2, "(two boxes in view)");
  const ptr = p => w.fire(w.canvasNode(), "on_mouse_move", w.canvasEvent(p));
  ptr(boxes[0][1]);
  await w.frame();
  await w.frame();
  rehits = 0;
  ptr(boxes[1][1]); ptr(boxes[0][1]); ptr(boxes[1][1]);
  assert.equal(rehits, 1, `three moves before the light is drawn again: one applied (${rehits})`);
  await w.frame();
  await w.frame(1);
  assert(rehits === 2 && cv.hot?.el === boxes[1][0], `the light drawn: the latest move applied (${rehits}, ${cv.hot?.el})`);
  const tailed = m.L.circles.find(c => c.tail && !c.dim && spotOf(`core:${c.id}`));
  assert(tailed, "(a comet with a tail in view)");
  const bands = () => sub(w.byId("map-world")).filter(tailPath).map(n => [opv(n, "path"), opv(n, "opacity")]);
  const t0 = bands();
  ptr(spotOf(`core:${tailed.id}`));
  await w.frame();
  const tails = w.rendered.some(v => v.constructor.name === "TailsPart");
  await w.frame(1);
  const t1 = bands();
  assert(cv.focus() === tailed.id && tails, "(the pointer on the comet: its family lit, the tails drawn again)");
  assert(t1.length === t0.length && t1.every((b, i) => b[0] === t0[i][0]), `a hover lighting a family builds no tail (${t1.filter((b, i) => b[0] !== t0[i]?.[0]).length} of ${t1.length} bands' paths new)`);
  assert(t1.some((b, i) => b[1] !== t0[i][1]), "only the opacities change");
  // 6. The caches bounded: the grid's paths (a zoom or a size each), paint's colors (each parsed once; the mixes as
  // look.js mix() makes them), the hues' programs' names.
  for (let i = 0; i < 30; i++) await setView(w, { x: cv.v.x, y: cv.v.y, z: 0.3 + 0.07 * i });
  assert(C.gridKept() <= C.GRID_KEPT && C.GRID_KEPT <= 10, `30 zooms: ${C.gridKept()} grid paths kept`);
  const tint = (c, s) => LK.mix(LK.TILE_BG, c, 0.06 + 0.24 * s);
  const F = Array.from({ length: 400 }, (_, i) => ({ color: "#" + ((i * 40503 + 0x123456) & 0xffffff).toString(16).padStart(6, "0"), s: (i % 7) / 7 }));
  D.paint({ boxes: [], oboxes: [], fields: F });
  assert(F.every(f => f.tint === tint(f.color, f.s)), "paint's mixes as look.js mix() makes them");
  assert(D.kept().colors <= 256, `400 colors: ${D.kept().colors} kept`);
  for (const b of m.L.boxes) {
    const c = LK.touchColor(b);
    if (b.sensitive || !c) continue;
    assert(b.fill === LK.mix(LK.TILE_BG, c, 0.05 + 0.17 * b.s) && b.line === LK.mix(LK.TILE_BG, c, 0.22 + 0.78 * b.s) && b.tile === LK.mix(LK.TILE_BG, c, 0.22 + 0.6 * b.s), `${b.path}: its colors as mix() makes them`);
  }
  const Hu = new w.mod.hues.Hues(), N = w.mod.hues.NAMES_KEPT;
  for (let k = 0; k < N + 300; k++) Hu.take({ procs: [{ id: `p${k}`, pid: 10 + k, name: `prog${k}`, at: "a.rs", running: true }], files: [] }, 1000 + k);
  assert(Hu.byName.size <= N && Hu.byName.has(`prog${N + 299}`) && !Hu.byName.has("prog0"), `${N + 300} programs' names: ${Hu.byName.size} kept (NAMES_KEPT ${N}), the newest`);
  noErrors(w);
  pass(`(LAG) the map's moves cost less: a drag's steps and the pointer's moves applied at most once a frame (the latest, once the canvas or the light is drawn); a step of the view draws the canvas alone and builds no grid or edge path; the Inspector's lines hidden during a drag (none built in its frames), back at its end; pictures during a drag wait and the newest is taken at its end, and one just after a wheel step ${C.HOLD_MS} ms later, but one bringing a new alert at once; a hover lighting a family builds no tail (opacities only); the grid's paths, paint's colors and the hues' names bounded`);
}

// ---- (U1) the Inspector's rows (the owner: "if some process has a large time in inpector like 22:19:20 the last 20 is
// ---- coming below instead of pushing the folder name to the right"): a row's time on one line, as wide as its text;
// ---- the file's name after it gives way with "…"; the rows keep their fixed height (the lines count on it) ----
const U1 = {};
{
  const w = await world({ pics: [FAM], claim: false });
  await w.frame();
  const Dr = w.mod.draw, act = w.monitor().act, L = w.mod.look, tw = (t, s) => [...t].length * s * 0.6;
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
    const used = 12 * U + depth * Dr.LIST_INDENT + 12 * U + tw(text(name), Dr.NAME) + tw(time, 12 * U) + 12 * U + 4 * 8 * U + tw(ft, 12 * U);
    assert(used <= inner + 1e-6, `${time} at ${iw}, ${depth} deep: the row's parts fit its ${inner.toFixed(1)} px (${used.toFixed(1)})`);
    assert(near(opv(row, "h"), Dr.LIST_ROW, 1e-9) && has(row, "flex_none"), "the row keeps its fixed height");
    U1[`${time}@${iw}`] = ft;
  }
  assert(U1["123:45:06@300"].length < U1["0:21@300"].length, `a longer time: the file's name gives way (${U1["0:21@300"]} / ${U1["123:45:06@300"]})`);
  noErrors(w);
  pass(`(U1) the Inspector's rows: the time on one line as wide as its text ("0:21", "22:22:03", "123:45:06" at 498, 300 and 260 px wide, up to 2 deep), the file's name after it cut with "…" to what's left ("${U1["123:45:06@300"]}" beside "${U1["0:21@300"]}"), the name after it where the room is least, the rows' fixed height kept`);
}

// ---- (U1) the lines in both forms (the owner: "lines are not properly coming from the inspector when it's on pane"):
// ---- a pane's drawn over its Inspector, out of the rows' dots across its left padding; a line to a head out of view
// ---- ends on the map's edge nearest it among its top, bottom and left, never up the Inspector's edge ----
{
  const bez = (l, t) => ({ x: (1 - t) ** 2 * l.s.x + 2 * t * (1 - t) * l.c.x + t * t * l.e.x, y: (1 - t) ** 2 * l.s.y + 2 * t * (1 - t) * l.c.y + t * t * l.e.y });
  const offChecks = async (w, m, form) => {
    const cv = m.canvas, v0 = { ...cv.v }, pane = form === "pane", ox = 0, oy = 0, inset = 8 * U, said = { n: 0, edges: new Set() };
    for (const [fx, fy] of [[-0.9, 1.2], [0, 1.2], [-0.9, 0], [-0.9, -1.2], [0.9, 0.3]]) {
      cv.set({ x: v0.x + cv.w / v0.z * fx, y: v0.y + cv.h / v0.z * fy, z: v0.z }, null);
      await w.frame();
      const x0 = ox, y0 = oy, y1 = oy + cv.h, x1 = cv.free().x + cv.free().w, v = cv.v;
      for (const l of (m.linesDrawn ?? []).filter(l => l.out)) {
        said.n++;
        const c = m.L.circles.find(x => x.id === l.id), h = { x: ox + (c.x - v.x) * v.z, y: oy + (c.y - v.y) * v.z };
        // ((FP1) A head under the floating Inspector: to its edge, the point toward it.)
        if (h.x >= x1 && h.x <= cv.w && h.y >= y0 && h.y <= y1) { assert(near(l.e.x, x1 - inset, 1e-6) && l.out.x > 0, `${form}: ${l.id} under the Inspector: to its edge`); said.edges.add("under"); continue; }
        const top = near(l.e.y, y0 + inset, 1e-6), bottom = near(l.e.y, y1 - inset, 1e-6), left = near(l.e.x, x0 + inset, 1e-6);
        assert(top || bottom || left, `${form} (${fx}, ${fy}): ${l.id}'s end on the map's top, bottom or left (${l.e.x.toFixed(1)}, ${l.e.y.toFixed(1)}; the Inspector's side at ${x1.toFixed(1)})`);
        // (The nearest of the three to the head.)
        const ax = Math.max(0, x0 - h.x, h.x - x1), ay = Math.max(0, y0 - h.y, h.y - y1);
        const d = { top: Math.hypot(ax, h.y - y0), bottom: Math.hypot(ax, h.y - y1), left: Math.hypot(h.x - x0, ay) }, best = Math.min(d.top, d.bottom, d.left);
        // (A corner is on two edges: the nearer of them.)
        const on = [top && "top", bottom && "bottom", left && "left"].filter(Boolean).reduce((a, b) => d[b] < d[a] ? b : a);
        assert(d[on] <= best + 1e-6, `${form}: ${l.id} ends on the edge nearest its head (${on} ${d[on].toFixed(1)}, nearest ${best.toFixed(1)})`);
        said.edges.add(on);
        assert((h.x - l.e.x) * l.out.x + (h.y - l.e.y) * l.out.y > 0, `${form}: ${l.id}'s point toward its head`);
        // (Never up the Inspector's edge: next to its side the line keeps near its row's height.)
        for (let k = 0; k <= 60; k++) {
          const q = bez(l, k / 60);
          if (q.x <= x1 && q.x >= x1 - 16 * U) assert(Math.abs(q.y - l.s.y) <= 40 * U, `${form} (${fx}, ${fy}): ${l.id}'s line runs along the Inspector's edge (${(x1 - q.x).toFixed(1)} px from it, ${Math.abs(q.y - l.s.y).toFixed(1)} from its row)`);
        }
      }
    }
    cv.set(v0, null);
    await w.frame();
    return said;
  };
  const w = await world({ pics: [FAM], claim: false });
  await w.frame();
  const lay = await offChecks(w, w.monitor(), "layout");
  assert(lay.n >= 6 && lay.edges.has("top") && lay.edges.has("bottom") && lay.edges.has("left"), `the layout: lines out of view checked (${lay.n}, ${[...lay.edges]})`);
  noErrors(w);
  // A pane, its Inspector over the map.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const p = await world({ spaces: [{ ...riftSpace(), active: false }, riftSpace({ id: "sp2", name: "api", active: true, folder: "/Users/owner/api" })], pics: [FAM],
    props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, size: [710, 900], claim: false, shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, "comet.insp.pane": { w: 260 } } });
  const pm = p.monitor(), Dr = p.mod.draw;
  await p.click("top-insp");
  const kids = p.byId("comet-map").kidsResolved.map(n => S.idOf(n)), left = pm.canvas.w - pm.paneInspW();
  assert(kids.indexOf("insp-lines") > kids.indexOf("comet-insp") && kids.indexOf("comet-insp") >= 0, `a pane's lines drawn over its Inspector (${kids})`);
  pm.D.procs.slice(0, pm.D.max).forEach((r, i) => {
    const l = pm.linesDrawn.find(x => x.id === r.id);
    if (l) assert(l.s.x > left && l.s.x < left + Dr.listDotX(r.depth) && near(l.s.y, Dr.listRowY(i), 1e-6) && l.c.x < l.s.x && near(l.c.y, l.s.y, 1e-9), `${r.name}: out of its row's dot, leftward across the Inspector's padding`);
  });
  const pn = await offChecks(p, pm, "pane");
  assert(pn.n >= 6 && pn.edges.has("top"), `a pane: lines out of view checked (${pn.n}, ${[...pn.edges]})`);
  noErrors(p);
  pass(`(U1) the lines in both forms: a pane's drawn over its Inspector, out of each row's dot leftward across its left padding; a line to a head out of view ends on the map's top, bottom or left, the one nearest the head (${lay.n} in the layout, ${pn.n} in a pane, over five views), its point toward the head, and never runs along the Inspector's edge (within 20 px of its side, within 50 px of its row's height)`);
}

// ---- (U1) thick tails (the owner: "only some comets have thick trails like the mockup-comets png others are still
// ---- appearing like lines"): the Try switch "thick" (on at first) keeps a tail near its head's width for most of its
// ---- length, tapering only toward its end, never thinner than 3 px on screen; the launch arcs and the Inspector's
// ---- lines thinner and fainter than any tail, the hovered row's line brighter; a comet on one box says why it has none ----
{
  const C = await import(pathToFileURL(join(MOD, "comets.js")).href);
  // The profile: 86% of the head's width or more over the first 65% of the length, then down to 30% at the end.
  for (const total of [120, 600, 2400]) {
    const w = 17 * U, at = f => C.thickAt(f * total, total, w);
    for (const f of [0, 0.1, 0.25, 0.5, 0.65]) assert(at(f) >= 0.86 * w - 1e-9, `${total} px long: ${(at(f) / w).toFixed(2)} of the head's width at ${f} of it`);
    assert(near(at(1), 0.3 * w, 1e-9) && near(at(0), w, 1e-9), "the head's width at the head, 30% of it at the end");
    for (let k = 1; k <= 100; k++) assert(at(k / 100) <= at((k - 1) / 100) + 1e-12, "it never widens away from the head");
    // (Today's taper, the switch off: a fifth of the head's width half way along a 600 px tail.)
    if (total === 600) assert(C.widthAt(300 * U, w) < 0.25 * w, "today's taper thins from the head");
  }
  // Each pair of a band's ring (point I faces N-1-I): the tail's width there.
  const widths = poly => { const n = poly.length >> 1, out = []; for (let i = 0, j = n - 1; i < j; i++, j--) out.push(Math.hypot(poly[2 * i] - poly[2 * j], poly[2 * i + 1] - poly[2 * j + 1])); return out; };
  // ((T1) Thick tails do something only with Thin trails off.)
  const w = await world({ pics: [FAM], claim: false, shared: { "comet.try": { thin: false } } }), m = w.monitor();
  await w.frame();
  const tails = m.L.circles.filter(c => c.tail && c.tail.len > 40);
  assert(tails.length >= 3 && m.L.tries.thick === true, `thick tails on at first (${tails.length} tails)`);
  for (const c of tails) {
    // (The bands that end within the first 65% of it.)
    const bs = c.tail.bands, held = bs.filter((b, k) => k + 1 < bs.length && bs[k + 1].s0 <= c.tail.len * 0.65), ws = held.flatMap(b => widths(b.poly));
    if (ws.length) assert(Math.min(...ws) >= 0.86 * c.tw - 0.05, `${c.id}: near its head's width over most of it (${Math.min(...ws).toFixed(1)} of ${c.tw.toFixed(1)})`);
  }
  // On screen at any zoom: 3 px at the least (the switch off: as thin as today's taper makes it).
  const Dr = w.mod.draw, drawn = (L, z) => Dr.tailsContent(L, { view: w.mod.canvas.detail(z), focus: null, dots: false }).node.kids.filter(n => n.kind === "path");
  const ringW = n => { const q = opv(n, "path").calls.find(k => k[0] === "add_polygon")[1], f = q.flat(); return widths(f); };
  const said = {};
  for (const z of [0.08, 0.3, 1, 2.5]) {
    // ((U1) The tails' bands: not their glow under them.)
    const fills = drawn(m.L, z).filter(n => opv(n, "path").kind === "fill" && !String(opv(n, "id") ?? "").startsWith("glow:")), least = Math.min(...fills.flatMap(ringW));
    assert(fills.length >= 10 && least >= C.THICK_MIN - 1e-6, `at ${z}: every tail ${C.THICK_MIN} px wide on screen at the least (${least.toFixed(2)})`);
    said[z] = least;
    // The launch arcs: 1 px on screen at any zoom, fainter than the tail's brightest band; the lines' layer apart.
    const arcs = drawn(m.L, z).filter(n => opv(n, "path").kind === "stroke");
    assert(arcs.length >= 2 && arcs.every(n => opv(n, "path").w === 1 && opv(n, "opacity") <= 0.3 + 1e-9), `at ${z}: the launch arcs 1 px, 0.3 bright at most`);
    assert(Math.max(...fills.map(n => opv(n, "opacity"))) > 0.3 + 0.2, "a lit tail's brightest band brighter than any arc");
  }
  // The settings window's Try rows: "Thick tails".
  assert(readFileSync(join(MOD, "settings.js"), "utf8").includes('["thick", "Thick tails", '), "a Try switch of its own in the settings window");
  // The Inspector's lines: 1 px, the hovered row's line brighter and wider than every other.
  const first = m.D.procs[0];
  assert(m.linesDrawn?.length >= 2 && m.linesDrawn.every(l => l.w === 1 && l.o <= 0.45 + 1e-9), "the lines 1 px, fainter than a tail, none hovered");
  await w.hover(`insp-proc:${first.id}`);
  const hot = m.linesDrawn.find(l => l.id === first.id), rest = m.linesDrawn.filter(l => l.id !== first.id);
  assert(hot && hot.w > 1 && rest.every(l => l.w === 1 && l.o < hot.o), `the hovered row's line brighter (${hot?.o} over ${Math.max(...rest.map(l => l.o))})`);
  const kids = w.byId("insp-lines").kidsResolved.filter(n => n.kind === "path" && opv(n, "path").kind === "stroke");
  assert(kids.some(n => opv(n, "path").w === hot.w) && kids.every(n => opv(n, "path").w <= 1.6 + 1e-9), "drawn so");
  await w.hover(`insp-proc:${first.id}`, false);
  // A comet on one box only: no tail, and the hint line says why.
  const still = m.L.circles.find(c => !c.dim && !c.tail && c.pts?.length === 1);
  assert(still, "(a comet on one box in the picture)");
  const h = m.hintOf({ kind: "circle", pid: still.id });
  assert(/no tail: it touched one file only, so it hasn't moved/.test(h.text), `said (${h.text})`);
  const moved = m.L.circles.find(c => c.tail);
  assert(!/no tail/.test(m.hintOf({ kind: "circle", pid: moved.id }).text), "not for a comet with a tail");
  noErrors(w);
  // The switch off (shared comet.try.thick false): today's taper, no floor.
  const w2 = await world({ pics: [FAM], claim: false, shared: { "comet.try": { thick: false, thin: false } } }), m2 = w2.monitor();
  await w2.frame();
  assert(m2.L.tries.thick === false, "the switch off");
  for (const c of m2.L.circles.filter(c => c.tail && c.tail.len > 40)) {
    const b = c.tail.bands[0], n = b.poly.length >> 1;
    // (The head's end of the first band is today's width there.)
    assert(near(widths(b.poly)[n / 2 - 1], C.widthAt(0, c.tw), 0.05) || near(widths(b.poly)[0], C.widthAt(b.s0, c.tw), 2), "today's widths");
  }
  const off = Math.min(...drawn(m2.L, 0.08).filter(n => opv(n, "path").kind === "fill").flatMap(ringW));
  assert(off < C.THICK_MIN - 0.5, `off, far out: thinner than ${C.THICK_MIN} px somewhere (${off.toFixed(2)})`);
  noErrors(w2);
  pass(`(U1) thick tails (the Try switch "thick", on at first): near the head's width over the first 65% of a tail (86% at the least), 30% of it at the end, ${C.THICK_MIN} px on screen at the least at every zoom (${Object.entries(said).map(([z, v]) => `${v.toFixed(1)} at ${z}`).join(", ")}); off: today's taper; the launch arcs 1 px at 0.3 at most, the Inspector's lines 1 px, the hovered row's brighter and 1.6 px; a comet on one box says it has no tail since it hasn't moved`);
}

// ---- (U1) a row's hover names what it touched (the owner: "I want that to happen as I hover on the process on the
// ---- inpector as well. So the folder/file which was touched by the process will show it's name like that"): while the
// ---- pointer is on a process row, the boxes its process touched show their names in pills as the hover pill does, at
// ---- any zoom; 30 at most, the most recently touched first, none covering another; leaving the row takes them away ----
{
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const check = (m, w, pr, form) => {
    const R = m.rowNamesDrawn, cv = m.canvas, pane = form === "pane", ox = 0, oy = 0;
    assert(R && R.placed.length >= 1 && R.placed.length <= 30, `${form}: names drawn (${R?.placed.length})`);
    const x1 = cv.free().x + cv.free().w;
    for (const [i, a] of R.placed.entries()) {
      for (const b of R.placed.slice(i + 1)) assert(!overlap(a, b), `${form}: ${a.id} and ${b.id} don't cover each other`);
      assert(a.x >= ox && a.x + a.w <= x1 + 1e-6 && a.y >= oy && a.y + a.h <= oy + cv.h + 1e-6, `${form}: ${a.id} inside the map's part on screen`);
      const n = w.byId(`row-name:${a.id}`), it = m.L.where(pr.files.find(f => m.L.where(f[0])?.id === a.id)[0]);
      assert(n && w.ancestors(n).includes(w.byId("insp-lines")) && opv(n, "text_size") === undefined, `${form}: ${a.id}'s pill drawn in the lines' layer`);
      const t = n.kidsResolved[0];
      assert(opv(t, "text_size") >= 12 - 1e-9 && text(n).length > 0 && (text(n) === w.mod.words.shown(it.name) || text(n).endsWith("\u2026")), `${form}: its full name, 12 px at the least (${text(n)})`);
    }
    // (The most recently touched first: the placed ones in the order of their last touch.)
    const last = id => Math.max(...pr.files.filter(f => m.L.where(f[0])?.id === id).map(f => f[2]));
    for (let i = 1; i < R.placed.length; i++) assert(last(R.placed[i - 1].id) >= last(R.placed[i].id), `${form}: newest first`);
    return R.placed.length;
  };
  const w = await world({ pics: [FAM], claim: false }), m = w.monitor();
  await w.frame();
  // (The row whose process touched the most boxes.)
  const boxesOf = id => new Set((m.pic.procs.find(q => q.id === id)?.files ?? []).map(f => m.L.where(f[0])?.id).filter(Boolean)).size;
  const row = m.D.procs.slice(0, m.D.max).reduce((a, b) => boxesOf(b.id) > boxesOf(a.id) ? b : a), pr = m.pic.procs.find(q => q.id === row.id);
  assert(boxesOf(row.id) >= 2, `(a row whose process touched ${boxesOf(row.id)} boxes)`);
  assert(!w.ids(x => x.startsWith("row-name:")).length, "no names before a row is under the pointer");
  await w.hover(`insp-proc:${row.id}`);
  const n1 = check(m, w, pr, "layout");
  // At any zoom: far out too (the map's own names are gone there).
  const v0 = { ...m.canvas.v };
  m.canvas.set({ ...v0, z: 0.12 }, null);
  await w.frame();
  const far = check(m, w, pr, "layout far out");
  m.canvas.set(v0, null);
  await w.frame();
  await w.hover(`insp-proc:${row.id}`, false);
  assert(!w.ids(x => x.startsWith("row-name:")).length && !m.rowNamesDrawn, "leaving the row takes them away");
  noErrors(w);
  // 30 at most, the newest first: a process that touched 60 files.
  const B = big();
  B.procs[0].files = B.files.filter(f => !f.folder && !f.folded).slice(0, 60).map((f, j) => [f.path, 1, B.at - j * 100]);
  const wb = await world({ pics: [B], claim: false, view: "fit" }), mb = wb.monitor();
  await wb.frame();
  await wb.hover(`insp-proc:${B.procs[0].id}`);
  const nb = check(mb, wb, B.procs[0], "60 touched");
  assert(nb <= 30 && nb >= 10, `30 at most (${nb})`);
  noErrors(wb);
  // A pane: left of its Inspector.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const p = await world({ spaces: [{ ...riftSpace(), active: false }, riftSpace({ id: "sp2", name: "api", active: true, folder: "/Users/owner/api" })], pics: [FAM],
    props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, size: [710, 900], claim: false, shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  const pm = p.monitor();
  await p.click("top-insp");
  await p.hover(`insp-proc:${row.id}`);
  const np = check(pm, p, pm.pic.procs.find(q => q.id === row.id), "pane");
  noErrors(p);
  pass(`(U1) a row's hover names what its process touched: pills as the hover pill's (the box's full name, 12 px at the least), ${n1} at the fit, ${far} far out, ${nb} of 60 (30 at most), ${np} in a pane left of its Inspector; the most recently touched first, none covering another, inside the map's part on screen; leaving the row takes them away`);
}

// ---- (U1) names when zoomed out (the owner: "when I zoom out the names dissapear on files/folders"): a folder's title or a
// ---- file's name the box doesn't hold runs on past it into the map, or is cut with "…" to 8 letters at the least; it
// ---- gives way only where it would cover another name, a comet's pill or a head (pills first, then folders' titles,
// ---- then files' names, the most recently touched first), 12 px on screen at the least ----
{
  const PAD = 3, pad = r => ({ x: r.x - PAD, y: r.y - PAD, w: r.w + 2 * PAD, h: r.h + 2 * PAD });
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const said = {};
  for (const [name, pic] of [["families", FAM], ["big", big()]]) {
    const w = await world({ pics: [pic], claim: true }), m = w.monitor(), cv = m.canvas, L = m.L, D = w.mod.draw, shownOf = w.mod.words.shown;
    let spilled = 0, titlesOut = 0;
    for (const z0 of [0.06, 0.1, 0.16, 0.25, 0.4, 0.6, 1]) {
      await setView(w, { x: 0, y: 0, z: z0 });
      // (The canvas keeps its least zoom.)
      const V = cv.view(), z = V.z, lab = D.labelsOf(L, V), t = w.tree(), world_ = sub(w.byId("map-content", t));
      const heads = L.circles.filter(c => w.byId(`core:${c.id}`, t)).map(c => { const r = (c.r ?? 8 * U) * D.headQ(c.r ?? 8 * U, V.k); return { x: c.x * z - r, y: c.y * z - r, w: 2 * r, h: 2 * r, head: c.id }; });
      const boxes = new Map([...L.boxes, ...L.oboxes].map(b => [b.id, b]));
      const fileR = (b, n) => ({ x: (b.x + 14 * U) * z, y: (b.y + 14 * U) * z, w: n.room, h: n.s * 1.25 });
      const placed = [...[...lab.pills.values()].map(p => ({ ...p, pill: 1 })), ...[lab.frame, lab.band].filter(Boolean).map(r => ({ ...r, title: "frame" })), ...[...lab.titles].map(([id, T]) => ({ x: T.x, y: T.y, w: T.room, h: T.s * 1.25, title: id })),
        ...[...lab.names].map(([id, n]) => ({ ...fileR(boxes.get(id), n), file: id }))];
      // (No name covers another, a pill or a head: as wide as drawn; none past the map's edges.)
      for (const p of placed) assert(p.x >= -1e-6 && p.y >= -1e-6 && p.x + p.w <= L.w * z + 1e-6 && p.y + p.h <= L.h * z + 1e-6, `${name} at ${z}: ${p.file ?? p.title ?? "a pill"} inside the map`);
      for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) assert(!overlap(placed[i], placed[j]), `${name} at ${z}: two names overlap (${JSON.stringify([placed[i], placed[j]])})`);
        if (!placed[i].pill) for (const h of heads) assert(!overlap(placed[i], h), `${name} at ${z}: ${placed[i].file ?? placed[i].title}'s name covers ${h.head}'s head`);
      }
      // (Drawn as placed: whole, or 8 letters at the least with its …, 12 px at the least.)
      for (const [id, n] of lab.names) {
        const b = boxes.get(id), el = world_.find(x => has(x, "text_size") && near(opv(x, "left"), (b.x + 14 * U) * z, 1e-9) && near(opv(x, "top"), (b.y + 14 * U) * z, 1e-9));
        const full = shownOf(b.name), tx = el ? text(el) : "";
        assert(el && near(opv(el, "w"), n.room, 1e-9) && opv(el, "text_size") >= 12 - 1e-9, `${name} at ${z}: ${b.path}'s name drawn ${n.room} wide at 12 px at the least`);
        assert(tx === full || (tx.endsWith("\u2026") && [...tx].length >= Math.min([...full].length, 8)), `${name} at ${z}: ${b.path}'s name whole or 8 letters (${tx})`);
        const room = (b.w - 28 * U - (w.mod.look.DID_ICON[b.did] && V.small ? 12 * U + 6 * U : 0)) * z;
        if (n.room > room + 1e-6) spilled++;
        // (Where the box holds it, it stays in the box, as before.)
        if (room >= [...full].length * n.s * 0.6 && (b.h - 14 * U) * z >= n.s * 1.25) assert(n.room <= room + 1e-6, `${name} at ${z}: ${b.path}'s name in its box`);
      }
      for (const [id, T] of lab.titles) {
        const c = L.cards.find(x => x.id === id), el = world_.find(x => opv(x, "font_weight") === 700 && near(opv(x, "left"), T.x, 1e-9) && near(opv(x, "top"), T.y, 1e-9));
        assert(el && near(opv(el, "w"), T.room, 1e-9) && opv(el, "text_size") >= 12 - 1e-9, `${name} at ${z}: ${c.path}'s title drawn ${T.room} wide`);
        if (T.room > (c.w - 2 * w.mod.look.PAD) * z + 1e-6) titlesOut++;
      }
      // (A file left out would cover what was placed before it: a pill, a head, a title, or a file touched as recently or more;
      // or it would run on past its box and FAR_NAMES did already.)
      const before = x => placed.filter(p => !p.file || (boxes.get(p.file).s ?? 0) >= (x.s ?? 0));
      const holds = (b, s) => { const room = (b.w - 28 * U - (w.mod.look.DID_ICON[b.did] && V.small ? 12 * U + 6 * U : 0)) * z;
        return room >= Math.min([...shownOf(b.name)].length, 8) * s * 0.6 - 1e-9 && (b.h - 14 * U) * z >= s * 1.25; };
      const runsOn = [...lab.names].filter(([id, n]) => !holds(boxes.get(id), n.s)).length;
      // (40 at the most: far out, the most recently touched.)
      assert(runsOn <= 40, `${name} at ${z}: 40 names running on past their boxes at the most (${runsOn})`);
      for (const b of boxes.values()) {
        if (lab.names.has(b.id) || runsOn >= 40 && !holds(b, Math.max(13 * U * z, 12))) continue;
        const s = Math.max(13 * U * z, 12), full = shownOf(b.name), least = { x: (b.x + 14 * U) * z, y: (b.y + 14 * U) * z, w: Math.min([...full].length, 8) * s * 0.6, h: s * 1.25 };
        const r = V.region;
        if (r && !(b.x + b.w >= r.x0 && b.x <= r.x1 && b.y + b.h >= r.y0 && b.y <= r.y1)) continue;
        // (Running on, never past the map's edges.)
        if (!holds(b, s) && (least.y + least.h > L.h * z || least.x + least.w > L.w * z)) continue;
        assert([...before(b), ...heads].some(p => overlap(pad(least), p.head ? p : pad(p))), `${name} at ${z}: ${b.path} left out though nothing was in its way`);
      }
      said[`${name}@${z}`] = lab.names.size;
    }
    assert(spilled > 0, `${name}: names running on past their boxes far out (${spilled})`);
    if (name === "big") {
      // (A folder's title its strip doesn't hold runs on past the folder: laid out 1,400 wide, far out.)
      const L2 = w.mod.layout.layout(pic, { width: 1400, now: pic.at, nest: 3, strip: true, stripW: 1400 }), z = 0.06, lab = D.labelsOf(L2, w.mod.canvas.detail(z));
      for (const [id, T] of lab.titles) { const c = L2.cards.find(x => x.id === id); if (T.room > (c.w - 2 * w.mod.look.PAD) * z + 1e-6) titlesOut++; }
      assert(titlesOut > 0, `${name}: folders' titles running on past their folders far out (${titlesOut})`);
    }
    noErrors(w);
  }
  pass(`(U1) names when zoomed out: a name its box doesn't hold runs on past it or is cut to 8 letters at the least, giving way only to names, pills and heads placed before it (the most recently touched files first); files' names drawn: ${Object.entries(said).map(([k, v]) => `${v} ${k}`).join(", ")}`);
}

// ---- (U1) a glow round the tails, as in the mockup (its blurred copies 1.65, 2.4 and 3.4 times as wide at 0.18, 0.09 and
// ---- 0.05): the Try switch "glow", off at first, one wide faint band under each tail, its built path kept per zoom and
// ---- across pictures as the bands' are; Classic turns it off ----
{
  const C = await import(pathToFileURL(join(MOD, "comets.js")).href);
  const widths = poly => { const n = poly.length >> 1, out = []; for (let i = 0, j = n - 1; i < j; i++, j--) out.push(Math.hypot(poly[2 * i] - poly[2 * j], poly[2 * i + 1] - poly[2 * j + 1])); return out; };
  // (Off at first: on f2000 at fit it took a new picture's render past 15 ms in Herdr's engine. Switched on here.)
  // ((T1) The glow shows only with Thin trails off.)
  const w = await world({ pics: [FAM], claim: false, shared: { "comet.try": { glow: true, thin: false } } }), m = w.monitor(), Dr = w.mod.draw, V = w.mod.canvas.detail(1);
  await w.frame();
  const tails = m.L.circles.filter(c => c.tail && !c.dim);
  assert(m.L.tries.glow === true && tails.length >= 3, `on once switched on (${tails.length} tails)`);
  const draw = L => Dr.tailsContent(L, { view: V, focus: null, dots: false }).node.kids.filter(n => n.kind === "path");
  const kids = draw(m.L), idOf = n => String(opv(n, "id") ?? "");
  for (const c of tails) {
    const g = kids.filter(n => idOf(n) === `glow:${c.id}`);
    assert.equal(g.length, 1, `${c.id}: one glow band`);
    // (Under its bands: they're drawn right after it.)
    const i = kids.indexOf(g[0]), next = kids.slice(i + 1, i + 1 + c.tail.bands.length);
    assert(next.length === c.tail.bands.length && next.every(n => opv(n, "path").kind === "fill" && !idOf(n)), `${c.id}: under its bands`);
    // (GLOW_W times as wide as the tail at each of its points, about its middle.)
    const tw = c.tail.bands.flatMap(b => widths(b.poly)), gw = widths(c.tail.glow);
    assert(C.GLOW_W === 2.4 && near(Math.max(...gw), 2.4 * Math.max(...tw), 1e-6) && near(Math.min(...gw), 2.4 * Math.min(...tw), 1e-6), `${c.id}: 2.4 times as wide as the tail`);
    assert(near(opv(g[0], "opacity"), Math.min(1, 0.16 * c.tail.bands[0].o * (c.running ? 1 : 0.5)), 1e-9), `${c.id}: faint, 0.16 of its head's band (${opv(g[0], "opacity")})`);
  }
  // Kept: a draw again at the zoom builds no path again; a new picture with the same tail takes it over.
  const pathOf = (list, id) => opv(list.find(n => idOf(n) === `glow:${id}`), "path");
  const again = draw(m.L);
  assert(tails.every(c => pathOf(again, c.id) === pathOf(kids, c.id)), "drawn again at the zoom: the same built paths");
  const L2 = w.mod.layout.layout(m.pic, { width: m.L.w, now: m.pic.at, nest: 3, strip: Boolean(m.L.strip), stripW: m.L.w, tries: m.L.tries });
  const t2 = L2.circles.filter(c => c.tail && !c.dim && samePts(c.tail.glow, m.L.circles.find(x => x.id === c.id)?.tail?.glow));
  const k2 = draw(L2);
  assert(t2.length >= 2 && t2.every(c => pathOf(k2, c.id) === pathOf(kids, c.id)), `a new picture with the same tails: their glow's paths taken over (${t2.length})`);
  const Vz = w.mod.canvas.detail(0.5), k3 = Dr.tailsContent(L2, { view: Vz, focus: null, dots: false }).node.kids;
  assert(t2.every(c => opv(k3.find(n => idOf(n) === `glow:${c.id}`), "path") !== pathOf(k2, c.id)), "a new zoom: built again");
  noErrors(w);
  // Off, and at first (no key): none.
  for (const sh of [{ "comet.try": { glow: false } }, {}]) {
    const off = await world({ pics: [FAM], claim: false, shared: sh });
    await off.frame();
    assert(off.monitor().L.tries.glow === false && !off.monitor().L.circles.some(c => c.tail?.glow) && !draw(off.monitor().L).some(n => idOf(n).startsWith("glow:")), `off${sh["comet.try"] ? "" : " at first"}: no glow`);
    noErrors(off);
  }
  // The settings window's Try row "Glow", after "Thick tails"; Classic turns it off.
  const st = readFileSync(join(MOD, "settings.js"), "utf8");
  assert(st.includes('["glow", "Glow", ') && st.indexOf('["glow", "Glow", ') > st.indexOf('["thick", "Thick tails", '), "a Try switch of its own, after Thick tails");
  assert(/preset\("Classic"[^)]*\[[^\]]*"glow"/s.test(st), "Classic turns it off");
  pass(`(U1) a glow round the tails: one band ${C.GLOW_W} times as wide under each tail at ${C.GLOW_O} of its head's band's brightness (the Try switch "Glow", off at first, Classic off), its built path kept at a zoom and taken over by a new picture with the same tail`);
}

// ---- (PS) a docked pane shows its own space (contract.md, Dec 10 ~16:15): the layout the marked space, a pane the
// ---- space it sits in unless @ pointed it elsewhere; | moves; off screen nothing asked; Q per form; tracking per
// ---- view; a space no view shows closed in the engine ----
const PSA = () => riftSpace({ id: "spA", name: "alpha", folder: "/Users/owner/alpha", tabs: [{ id: "tbA", index: 1, name: "1", active: true }] });
const PSB = () => riftSpace({ id: "spB", name: "beta", active: false, folder: "/Users/owner/beta", tabs: [{ id: "tbB", index: 1, name: "1", active: true }] });
const PSC = () => riftSpace({ id: "spC", name: "gamma", active: false, folder: "/Users/owner/gamma", tabs: [{ id: "tbC", index: 1, name: "1", active: true }] });
const psPane = (pane, tab) => ({ pane, terminal: null, mod: "comet", tab, title: "comet", name: null, focused: false, zoomed: false });
const psTerm = (pane, tab) => ({ pane, terminal: `t${pane}`, tab, title: "zsh", name: null, focused: true, zoomed: false });
async function psWorld({ mark = "spC", rec, panes, places = {} } = {}) {
  const w = await world({ spaces: [PSA(), PSB(), PSC()], pics: [FAM], opened: [],
    panes: panes ?? [psTerm("pA1", "tbA"), psPane("pA", "tbA"), psTerm("pB1", "tbB"), psPane("pB", "tbB"), psTerm("pC1", "tbC")],
    focused: { space: "spA", tab: "tbA", pane: "pA1", terminal: "tpA1", shown: null, agent: null, cwd: "/" },
    shared: { "comet.mark": mark ? { space: mark, at: 1 } : null, "comet.panes": rec ?? { tA: { pane: "pA", space: "spA", beside: "pA1" }, tB: { pane: "pB", space: "spB", beside: "pB1" } },
      ...Object.fromEntries(Object.entries(places).map(([id, pl]) => [`comet.place.${id}`, pl])) } });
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
{
  // Two panes in two spaces and the layout: each its own space's picture, place and filters; the layout the marked
  // space meanwhile. A pane whose space isn't on screen asks nothing, not even open; shown again it asks at once.
  const w = await psWorld({ places: { spA: { whole: true, folder: "src", find: "cargo" }, spB: { whole: true, find: "kiro" } } });
  const pa = w.pane({ dock: "tA", space: "spA" }), pb = w.pane({ dock: "tB", space: "spB" });
  await w.all(10); await w.all(10);
  const L = w.monitor(), A = pa.monitor, B = pb.monitor;
  assert.deepEqual([L.form, L.space?.id, A.form, A.space?.id, B.form, B.space?.id], ["layout", "spC", "pane", "spA", "pane", "spB"], "the layout shows the marked space, each pane the space it sits in");
  assert(A.pic?.space?.id === "spA" && A.pic.files.some(f => f.path === "only-spA.txt") && w.core.open.has("spA"), "pane A: alpha opened, alpha's own picture");
  assert(nextsFor(w, "spC") > 0 && L.pic && !L.pic.files.some(f => f.path === "only-spA.txt"), "the layout: gamma's picture meanwhile");
  assert.deepEqual([A.nav.folder, A.filters.good, B.nav.folder, B.filters.good], ["src", "cargo", "", "kiro"], "each its own space's place and filters");
  assert(B.pic === null && !w.core.calls.some(c => c.includes("spB")), "pane B, beta not on screen: nothing asked, not even open");
  for (const x of w.h.spaces) x.active = x.id === "spB";
  const nA = nextsFor(w, "spA");
  await w.all(2100); await w.all(10);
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
  assert.deepEqual(A.menu.items.map(x => [x.label, x.marked, Boolean(x.own)]), [["alpha", true, true], ["beta", false, false], ["gamma", false, false]], "@ in a pane: the space it shows carries comet's icon; the one it sits in is its own");
  S.call(pa, "event", cx => A.menuPick(1, cx));
  await w.all(10); await w.all(10);
  assert.deepEqual([A.space?.id, w.h.shared.get("comet.panes").tA.point, w.h.shared.get("comet.mark")?.space, L.space?.id, B.space?.id], ["spB", "spB", "spC", "spC", "spB"], "@ beta: this pane alone shows beta; the mark and the other views stay");
  assert(w.core.calls.slice(n0).some(c => c.join(" ") === "close --space spA") && !w.core.open.has("spA"), "alpha, shown nowhere now: closed in the engine");
  assert.deepEqual([A.nav.folder, A.filters.good], ["", "kiro"], "beta's own place and filters in it");
  S.call(pa, "event", cx => A.openMenu("mark", cx));
  S.call(pa, "event", cx => A.menuPick(0, cx));
  await w.all(10); await w.all(600);
  assert.deepEqual([A.space?.id, "point" in w.h.shared.get("comet.panes").tA], ["spA", false], "@ alpha, the space it sits in: back, the point dropped");
  assert(!w.core.calls.slice(n0).some(c => c.join(" ") === "close --space spB") && w.core.open.has("spB") && w.core.open.has("spA"), "beta, still shown by pane B, kept open; alpha opened again");
  assert.deepEqual([A.nav.folder, A.filters.good], ["src", "cargo"], "alpha's place and filters back");
  // Tracking alpha's terminal: every view of alpha, the others left alone; a pane's own move clears nothing; (F3, the
  // owner's "I'm okay with your suggestions") the mark moving to another space keeps it while a view shows alpha, and
  // moves the layout alone.
  S.setShared("comet.track", { space: "spA", terminal: "tpA1", label: "&1 cargo test", at: 5 });
  await w.all(10);
  assert(A.tracked()?.terminal === "tpA1" && B.tracked() === null && L.tracked() === null, "tracking in alpha: pane A tracks, pane B and the layout are left alone");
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
{
  // | moves pane A to gamma's tab: the new pane sits in gamma and shows it; the old pane closes by its id, and alpha,
  // shown nowhere now, closes in the engine. Pointed at beta (@), then moved to alpha's tab, it keeps showing beta.
  const w = await psWorld({ mark: "spB" });
  const pa = w.pane({ dock: "tA", space: "spA" });
  await w.all(10); await w.all(10);
  const A = pa.monitor;
  assert(A.space?.id === "spA" && A.nav.opened, "(pane A shows alpha, open)");
  const n0 = w.core.calls.length;
  S.call(pa, "event", cx => A.nav.moveTo({ kind: "tab", tab: "tbC", space: "spC", spaceName: "gamma", label: "1" }, cx));
  await w.all(60); await w.all(10);
  const made = w.h.splits.at(-1), split = w.h.ran.find(x => x.name === "pane.split"), tok = split.args.props.dock;
  assert.deepEqual([made.tab, split.args.props.space, w.h.shared.get("comet.panes")[tok]], ["tbC", "spC", { pane: made.pane, space: "spC", beside: "pC1" }], "split in gamma's tab, its props and record naming gamma");
  const pc = w.pane({ dock: tok, space: "spC" });
  await w.all(10); await w.all(10);
  assert.equal(pc.monitor.space?.id, "spC", "the moved pane shows gamma, where it sits");
  assert(w.h.paneClosed?.some(x => x.pane === "pA") && w.core.calls.slice(n0).some(c => c.join(" ") === "close --space spA") && !w.core.open.has("spA"), "the old pane closed by its id; alpha, shown nowhere now, closed in the engine");
  // (The owner is in gamma now, where the moved pane is.)
  for (const x of w.h.spaces) x.active = x.id === "spC";
  S.call(pc, "event", cx => pc.monitor.nav.point("spB", "beta", cx));
  await w.all(10); await w.all(2100);
  assert(pc.monitor.space?.id === "spB" && pc.monitor.nav.opened, "(@ beta)");
  const n1 = w.core.calls.length;
  S.call(pc, "event", cx => pc.monitor.nav.moveTo({ kind: "tab", tab: "tbA", space: "spA", spaceName: "alpha", label: "1" }, cx));
  await w.all(60); await w.all(10);
  const split2 = w.h.ran.filter(x => x.name === "pane.split").at(-1), made2 = w.h.splits.at(-1);
  assert.deepEqual(w.h.shared.get("comet.panes")[split2.args.props.dock], { pane: made2.pane, space: "spA", beside: "pA1", point: "spB" }, "its point goes with it");
  const pd = w.pane({ dock: split2.args.props.dock, space: "spA" });
  await w.all(10);
  assert.equal(pd.monitor.space?.id, "spB", "moved to alpha's tab, it shows beta still");
  assert(!w.core.calls.slice(n1).some(c => c[0] === "close"), "beta, marked, never closed by the move");
  noErrors(w);
}
{
  // Q in the layout: the marked space closed, the mark cleared, only the panes showing it closed by their ids; alpha's
  // pane stays and still shows alpha. Before that, the layout's @ moving the mark away from beta while beta's panes
  // show it: beta stays open.
  // (tX: the record of a pane Herdr no longer has, once in gamma: it shows nothing. pD: alone in delta's only tab,
  // pointed at beta.)
  const panes = [psTerm("pA1", "tbA"), psPane("pA", "tbA"), psTerm("pB1", "tbB"), psPane("pB", "tbB"), psPane("pB2", "tbB"), psTerm("pC1", "tbC"), psPane("pD", "tbD")];
  const rec = { tA: { pane: "pA", space: "spA", beside: "pA1" }, tB: { pane: "pB", space: "spB", beside: "pB1" }, tB2: { pane: "pB2", space: "spB", beside: "pB1" },
    tX: { pane: "p999", space: "spC", beside: "pC1" }, tD: { pane: "pD", space: "spD", beside: null, point: "spB" } };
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
  await w.key("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  await w.all(10); await w.all(10);
  assert.deepEqual(w.core.calls.slice(n0).filter(c => c[0] === "close"), [["close", "--space", "spC"], ["close", "--space", "spB"]], "Q: the marked space closed");
  assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane), ["pB", "pB2"], "beta's panes closed by their ids; alpha's left, and delta's alone in its space");
  assert.deepEqual([w.h.shared.get("comet.panes"), w.h.shared.get("comet.mark")], [{ tA: rec.tA, tD: { ...rec.tD, closed: true } }, null], "alpha's pane's record kept, delta's lone one kept closed; the mark cleared");
  assert.equal(pa.monitor.space?.id, "spA", "alpha's pane still shows alpha");
  w.core.push({ ...FAM, seq: FAM.seq + 5 });
  await w.all(10); await w.all(2100); await w.all(10);
  assert(pd.monitor.space === null && pd.monitor.state === "none" && !w.core.open.has("spB"), `the lone pane left standing shows nothing, and beta isn't opened again (${pd.monitor.state})`);
  noErrors(w);
}
{
  // The layout's | beside the terminal you came from, in gamma while beta is marked: the pane sits in gamma, its props
  // and record name gamma, and it shows gamma.
  const w = await psWorld({ mark: "spB", rec: {} });
  w.h.focused = { space: "spC", tab: "tbC", pane: "pC1", terminal: "tpC1", shown: null, agent: null, cwd: "/" };
  await w.all(600);
  w.h.ran.length = 0;
  S.call(w.root, "event", cx => w.monitor().nav.dock(cx));
  await w.all(60); await w.all(10);
  const split = w.h.ran.find(x => x.name === "pane.split"), made = w.h.splits.at(-1);
  assert.deepEqual([split?.args.pane, split?.args.props.space, w.h.shared.get("comet.panes")[split?.args.props.dock]], ["pC1", "spC", { pane: made.pane, space: "spC", beside: "pC1" }], "docked beside gamma's terminal: props and record name gamma");
  const pc = w.pane({ dock: split.args.props.dock, space: "spC" });
  await w.all(10);
  assert.deepEqual([pc.monitor.space?.id, w.monitor().space?.id], ["spC", "spB"], "the pane shows gamma; the layout beta, the mark");
  noErrors(w);
}
{
  // A pane an older comet docked (its props the token alone) with no record yet: the marked space, as before; its record
  // come, the space it sits in.
  const w = await psWorld({ mark: "spC", rec: {} });
  const pz = w.pane({ dock: "tZ" });
  await w.all(10);
  assert.equal(pz.monitor.space?.id, "spC", "no record, no space in its props: the mark's");
  S.setShared("comet.panes", { tZ: { pane: "pA", space: "spC", beside: "pA1" } });
  await w.all(10); await w.all(10);
  assert.equal(pz.monitor.space?.id, "spA", "its record come: the space it sits in");
  noErrors(w);
  pass("(PS) a docked pane shows its own space: the layout the marked space, each pane the space it sits in, with that space's picture, place and filters; a pane whose space isn't on screen asks nothing, not even open, and catches up at once when shown; @ in a pane shows another space in it alone (its record's point; the mark and the other views stay) and @ with the space it sits in brings it back; | moves a pane to another space, which it then shows, unless @ pointed it elsewhere (its point goes with it); tracking applies to the views of the tracked terminal's space alone, a pane's move clears nothing, a mark moved elsewhere clears it; the layout's Q closes the marked space and only the panes showing it; a space no view shows any more (a pane pointed or moved away, or gone) closed in the engine, one a pane or the mark still shows kept open, also when the mark moves away from it");
}

// ---- (U1b) a drag's end draws the Inspector's lines (LAG's gap): none were drawn before a drag, a picture with a new
// ---- alert taken during it makes some (hidden while the drag goes on), and the drag's end draws them, whether it ends
// ---- by the window's release or by the click Herdr sends for it ----
{
  const said = [];
  for (const end of ["release", "click"]) {
    // (No comets at first: the comet list has no rows, so there are no lines.)
    const P0 = JSON.parse(JSON.stringify(FAM));
    P0.procs = []; P0.alerts = []; P0.unseen = 0;
    for (const f of [...P0.files, ...P0.outside]) delete f.who;
    const w = await world({ pics: [P0], claim: false });
    const m = w.monitor(), cv = m.canvas;
    await w.frame();
    const lineCount = () => { const l = w.byId("insp-lines", w.tree()); return l ? l.kidsResolved.filter(n => n.kind === "path").length : 0; };
    assert(w.byId("comet-insp") && !m.linesDrawn && lineCount() === 0, `${end}: no lines before the drag (${JSON.stringify(m.linesDrawn)})`);
    const mid = { x: Math.round(cv.w / 2), y: Math.round(cv.h / 2) };
    const moveTo = p => { const ev = { ...w.canvasEvent(p), pressed_button: "left" }; w.fire(w.canvasNode(), "on_window_mouse_move", ev); w.fire(w.canvasNode(), "on_mouse_move", ev); };
    w.bubble(w.canvasNode(), "on_mouse_down:left", { button: "left", click_count: 1, ...w.canvasEvent(mid) });
    await w.frame();
    moveTo({ x: mid.x - 30, y: mid.y - 10 });
    await w.frame();
    assert(cv.dragging(), `${end}: a drag going on`);
    // A picture with comets and a new alert during the drag: taken at once (alerts always show), its lines hidden.
    const seq0 = Number(m.pic.seq), A = JSON.parse(JSON.stringify(FAM)), pr = A.procs.find(p => p.name === "cargo") ?? A.procs[0];
    A.seq = seq0 + 1;
    A.alerts = [...(A.alerts ?? []), { path: "~/.ssh/config", proc: pr.id, at: (A.at ?? 0) + 100 }];
    w.core.push(A);
    await w.frame(1);
    await w.frame();
    assert(Number(m.pic.seq) === seq0 + 1 && cv.dragging() && m.D.procs?.length > 0, `${end}: the alert's picture taken during the drag (${m.pic.seq}, ${m.D.procs?.length} rows)`);
    assert(lineCount() === 0 && w.byId("insp-lines-none", w.tree()), `${end}: its lines hidden while the drag goes on`);
    // The drag ends: its lines drawn (no picture or fade needed).
    const at = { ...w.canvasEvent({ x: mid.x - 30, y: mid.y - 10 }) };
    if (end === "release") w.fire(w.canvasNode(), "on_window_mouse_up:left", { button: "left", click_count: 1, ...at });
    w.fire(w.canvasNode(), "on_click", { click_count: 1, modifiers: {} });
    await w.frame();
    assert(!cv.dragging() && m.linesDrawn?.length > 0 && lineCount() === m.linesDrawn.length, `${end}: the drag's end draws its lines (${m.linesDrawn?.length} planned, ${lineCount()} drawn)`);
    said.push(`${end} ${lineCount()}`);
    noErrors(w);
  }
  pass(`(U1b) a drag's end draws the Inspector's lines that a picture with a new alert made during it, none drawn before (${said.join(", ")} lines)`);
}

// ---- (U1b) a refusal's reason by fit (merge 7b's question 2, taken as suggested): the reason only when the words about
// ---- the map stay whole with it, the pattern and the last good one down to their ellipses at the least, not by the
// ---- 900 px line; from 900 to ~1,170 px its long words had left no room and the line cut the map's words ----
{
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
      ? await world({ pics: [JSON.parse(JSON.stringify(FAM))], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [1000, 900], shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } })
      : await world({ pics: [JSON.parse(JSON.stringify(FAM))], size: [1000, 900] });
    await w.frame();
    const wm = w.monitor(), WF = wm.filters;
    S.call(w.root, "event", cx => { WF.focus(cx); WF.setText(SLOW, cx); });
    await w.frame();
    const typed = text(w.byId("hint-text"));
    assert(WF.bad() && typed === `Too slow: ${SLOW} \u00b7 the map shows every process` && n(typed) <= FL.hintChars(wm.winW), `${form} at 1,000 px: the words whole, no reason (${typed})`);
    noErrors(w);
  }
  pass(`(U1b) a refusal's reason by fit: without it from 900 px while it leaves no room for the words about the map, with it from ${Object.entries(seen).map(([k, v]) => `${v} px (${k})`).join(", ")}; the line never cuts them; a pane and the layout at 1,000 px draw them whole`);
}

// ---- (T1) thin trails (the owner, Dec 10 2026, after trying the live build: "thick line trails don't look good. let's
// ---- have the simple bright thin line"): the Try switch "thin", on at first: a tail is one thin line along its curve,
// ---- 2 px on screen at every zoom, near full brightness at its head and fading toward its oldest end, drawn as strokes
// ---- (no filled band, no glow, whatever Thick tails and Glow say), each piece's built path kept at a zoom and taken
// ---- over by a new picture where its comet didn't move; the launch arcs and the Inspector's lines thinner and fainter;
// ---- off, today's bands (Thick tails and Glow as before); the rows' words and the presets ----
{
  const CM = await import(pathToFileURL(join(MOD, "comets.js")).href), THIN_W = CM.THIN_W;
  assert(THIN_W >= 1.5 && THIN_W <= 2.5 && CM.ARC_W < THIN_W, `about 2 px (${THIN_W}), a launch arc thinner (${CM.ARC_W})`);
  // (Glow switched on and Thick tails on at first: Thin trails on hides both.)
  const w = await world({ pics: [FAM], claim: false, shared: { "comet.try": { glow: true } } }), m = w.monitor(), Dr = w.mod.draw;
  await w.frame();
  const tails = m.L.circles.filter(c => c.tail && !c.dim), running = tails.filter(c => c.running);
  assert(m.L.tries.thin === true && m.L.tries.thick === true && m.L.tries.glow === true && tails.length >= 3 && running.length >= 2, `on at first, with thick tails and the glow on (${tails.length} tails)`);
  // ((FD) One piece a stretch, the floor's sharing one: the section "(FD) a trail's brightness in order" checks them.)
  assert(tails.every(c => c.tail.bands.length === 0 && !c.tail.glow && c.tail.line.length >= 1 && c.tail.line.length <= c.pts.length - 1), "no bands or glow laid out: a line of pieces");
  const ptsOf = n => opv(n, "path").calls.find(k => k[0] === "add_polygon")[1], hue = n => n.ops.find(o => o[0] === "path")[2];
  const said = {};
  for (const z of [0.08, 0.5, 2.5]) {
    const kids = Dr.tailsContent(m.L, { view: w.mod.canvas.detail(z), focus: null, dots: false }).node.kids.filter(n => n.kind === "path");
    // ((FD) Filled: only the round joins, one where an older piece meets a newer one at an angle.)
    assert(kids.filter(n => opv(n, "path").kind === "fill").length === tails.reduce((a, c) => a + c.tail.line.filter(b => b.join).length, 0) && !kids.some(n => String(opv(n, "id") ?? "").startsWith("glow:")), `${z}: no filled band, no glow`);
    const strokes = kids.filter(n => opv(n, "path").kind === "stroke" && opv(n, "path").calls.some(k => k[0] === "add_polygon")), arcs = kids.filter(n => opv(n, "path").calls.some(k => k[0] === "curve_to"));
    assert.equal(strokes.length, tails.reduce((a, c) => a + c.tail.line.length, 0), `${z}: a stroke a piece`);
    let k = 0, faint = Infinity;
    for (const c of tails) {
      // (In the layout's order: each comet's pieces, its head's first.)
      const mine = strokes.slice(k, k += c.tail.line.length), q = mine.map(ptsOf), d = c.tail.dense;
      assert(mine.every(n => opv(n, "path").kind === "stroke" && opv(n, "path").w === THIN_W && opv(n, "path").dash === null && opv(n, "path").calls.length === 1 && hue(n) === c.color),
        `${z}: ${c.id}: solid strokes ${THIN_W} px wide on screen, one native call each, in its hue`);
      // One line: the pieces end to end, from its oldest file to its head, as long as its curve at the zoom.
      for (let i = 0; i + 1 < q.length; i++) assert(near(q[i][0][0], q[i + 1].at(-1)[0], 1e-9) && near(q[i][0][1], q[i + 1].at(-1)[1], 1e-9), `${z}: ${c.id}: piece ${i} meets piece ${i + 1}`);
      assert(near(q[0].at(-1)[0], c.x * z, 1e-6) && near(q[0].at(-1)[1], c.y * z, 1e-6) && near(q.at(-1)[0][0], d[0].x * z, 1e-6) && near(q.at(-1)[0][1], d[0].y * z, 1e-6), `${z}: ${c.id}: from its oldest file to its head`);
      const len = q.reduce((a, p) => a + p.slice(1).reduce((b, pt, i) => b + Math.hypot(pt[0] - p[i][0], pt[1] - p[i][1]), 0), 0);
      assert(near(len, c.tail.len * z, 1e-6 * Math.max(1, len)), `${z}: ${c.id}: the whole curve (${len.toFixed(2)} of ${(c.tail.len * z).toFixed(2)})`);
      // Bright at the head, fading toward the oldest end (an ended comet's at half). ((FD) By the order of its moves: the
      // newest stretch full, each older one Trail fade dimmer.)
      const os = mine.map(n => opv(n, "opacity")), f = c.running ? 1 : 0.5;
      assert(os.every((o, i) => i === 0 || o < os[i - 1] - 1e-9), `${z}: ${c.id}: fading away from the head (${os.map(o => o.toFixed(2))})`);
      assert(near(os[0], f, 1e-9) && c.tail.line.every((b, i) => near(os[i], f * CM.stretchO(b.k, CM.FADE), 1e-9)), `${z}: ${c.id}: its brightness at the head and the end`);
      if (c.running) faint = Math.min(faint, os[0]);
      said[z] = [os[0], os.at(-1)];
    }
    // The launch arcs: thinner and fainter than any running trail ((FD) than its newest stretch: its older ones fade below them).
    assert(arcs.length >= 2 && arcs.every(n => opv(n, "path").w < THIN_W && opv(n, "opacity") < faint - 0.1), `${z}: the launch arcs thinner and fainter than a trail (${faint.toFixed(2)} at its faintest)`);
  }
  // The Inspector's lines: thinner and fainter too (none hovered).
  const faintest = Math.min(...running.flatMap(c => c.tail.line.filter(b => b.k === 0).map(b => b.o)));
  assert(m.linesDrawn?.length >= 2 && m.linesDrawn.every(l => l.w < THIN_W && l.o < faintest), `the Inspector's lines thinner and fainter than a trail (${Math.max(...(m.linesDrawn ?? []).map(l => l.o))} under ${faintest.toFixed(2)})`);
  noErrors(w);
  // Kept: a draw again at the zoom builds none; a new picture where a comet didn't move takes its pieces' paths over,
  // the one that moved builds its own again.
  {
    const B = big();
    const w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [1800, 1100] });
    const m = w.monitor(), D = w.mod.draw, PB = S.PathBuilder, stroke0 = PB.stroke, at = B.at + 1000;
    const lay = pic => m.canvas.lay(pic, { width: m.mapW, now: pic.at, ...m.nav.opts(), tries: m.L.tries, visible: m.filters.visible(pic, pic.at) });
    const tailed = L => L.circles.filter(c => c.tail && !c.dim), piecesOf = L => tailed(L).reduce((a, c) => a + c.tail.line.length, 0);
    const L0 = m.L, X = tailed(L0).find(c => c.running);
    const plainFiles = B.files.filter(f => !f.folder).map(f => f.path), B1 = structuredClone(B), p = B1.procs.find(q => q.id === X.id), fx = plainFiles[(plainFiles.indexOf(p.at) + 5) % plainFiles.length];
    p.trail = [...p.trail.slice(1), [fx, at]]; p.at = fx; B1.at = at; B1.seq++;
    const L1 = lay(B1), x1 = L1.circles.find(c => c.id === X.id), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
    assert(L0.tries.thin === true && x1?.tail?.line && !same(x1.tail.line[0].poly, X.tail.line[0].poly), "(X's line moved)");
    assert(tailed(L1).filter(c => c.id !== X.id).every(c => { const o = L0.circles.find(q => q.id === c.id); return c.tail.line.every((b, i) => same(b.poly, o.tail.line[i].poly)); }), "(the rest as before)");
    let built = 0;
    PB.stroke = wd => { if (wd === THIN_W) built++; return stroke0(wd); };
    try {
      const draw = (L, z) => { built = 0; const kids = D.tailsContent(L, { view: w.mod.canvas.detail(z), focus: null, dots: false }).node.kids.filter(n => n.kind === "path" && opv(n, "path").w === THIN_W); return { built, paths: kids.map(n => opv(n, "path")) }; };
      const z1 = 0.41, z2 = 0.57;
      assert(![z1, z2].includes(m.canvas.v.z), "(zooms the monitor hasn't drawn at)");
      const d0 = draw(L0, z1);
      assert.equal(d0.built, piecesOf(L0), `a zoom's first draw builds every piece (${d0.built})`);
      const d0b = draw(L0, z1);
      assert(d0b.built === 0 && d0b.paths.every((q, i) => q === d0.paths[i]), `drawn again at the zoom: none built, the same paths (${d0b.built})`);
      const d1 = draw(L1, z1);
      assert.equal(d1.built, x1.tail.line.length, `the next picture, one comet moved: only its ${x1.tail.line.length} pieces built (${d1.built} of ${piecesOf(L1)})`);
      const pathsOf = (L, d, id) => { let k = 0; const out = []; for (const c of tailed(L)) for (const _ of c.tail.line) { if (c.id === id) out.push(d.paths[k]); k++; } return out; };
      assert(tailed(L1).filter(c => c.id !== X.id).every(c => pathsOf(L1, d1, c.id).every((q, i) => q === pathsOf(L0, d0, c.id)[i])), "the comets that didn't move keep their built paths");
      assert(pathsOf(L1, d1, X.id).every(q => !d0.paths.includes(q)), "the moved comet's built again");
      assert.equal(draw(L1, z2).built, piecesOf(L1), "a new zoom: every piece built again");
    } finally {
      PB.stroke = stroke0;
    }
    noErrors(w);
  }
  // Off: today's bands, as Thick tails and Glow say (filled, the same polygons as tailOf makes without it).
  for (const [sh, thick, glow] of [[{ thin: false, glow: true }, true, true], [{ thin: false, thick: false }, false, false]]) {
    const off = await world({ pics: [FAM], claim: false, shared: { "comet.try": sh } }), Lo = off.monitor().L;
    await off.frame();
    const tl = Lo.circles.filter(c => c.tail && !c.dim);
    assert(Lo.tries.thin === false && tl.length >= 3 && tl.every(c => !c.tail.line && c.tail.bands.length >= 1), `off (${JSON.stringify(sh)}): bands, no line`);
    for (const c of tl) {
      const t = CM.tailOf(c.pts, c.tw, thick, glow);
      assert(t.bands.length === c.tail.bands.length && t.bands.every((b, i) => samePts(b.poly, c.tail.bands[i].poly)) && Boolean(c.tail.glow) === glow, `off: ${c.id}'s bands today's (thick ${thick}, glow ${glow})`);
    }
    const all = off.mod.draw.tailsContent(Lo, { view: off.mod.canvas.detail(1), focus: null, dots: false }).node.kids, kids = all.filter(n => n.kind === "path");
    assert(kids.length === all.length, `off: paths only, no dot (${all.length - kids.length})`);
    assert(!kids.some(n => opv(n, "path").w === THIN_W) && kids.filter(n => opv(n, "path").kind === "fill" && !String(opv(n, "id") ?? "").startsWith("glow:")).length === tl.reduce((a, c) => a + c.tail.bands.length, 0), "off: drawn as filled bands, no thin stroke");
    noErrors(off);
  }
  // The settings window's rows: Thin trails before Thick tails; their words say Thin trails hides them. The presets:
  // Default, Calm and Space on, Classic off (its dotted trails).
  const st = readFileSync(join(MOD, "settings.js"), "utf8"), rows = w.mod.settings.TRY_ROWS, row = k => rows.find(r => r[0] === k);
  assert(row("thin")?.[1] === "Thin trails" && rows.indexOf(row("thin")) + 1 === rows.indexOf(row("thick")) && /thin bright line/.test(row("thin")[2]), "a Try row of its own, before Thick tails");
  assert(["thick", "glow"].every(k => /^With Thin trails off: /.test(row(k)[2]) && /Thin trails on hides it\.$/.test(row(k)[2])), "Thick tails' and Glow's words say Thin trails hides them");
  const P = Object.fromEntries(w.mod.settings.PRESETS.map(p => [p.name, p]));
  assert(P.Default.try.thin === true && P.Calm.try.thin === true && P.Space.try.thin === true && P.Classic.try.thin === false && P.Classic.settings.trail_style === "dots", "presets: Default, Calm and Space on, Classic off (dots)");
  assert(st.includes("lines from the Inspector, thin trails, thick tails, glow or rings"), "Classic's words say so (UX1: rings too)");
  pass(`(T1) thin trails (the Try switch "thin", on at first): a tail one line of strokes end to end along its curve (one a stretch), ${THIN_W} px on screen at every zoom, no band and no glow whatever Thick tails and Glow say; ${Object.entries(said).map(([z, [a, b]]) => `${a.toFixed(2)} at the head, ${b.toFixed(2)} at the end at ${z}`).join("; ")}; the launch arcs and the Inspector's lines thinner and fainter; each piece's path kept at a zoom and taken over by a new picture where its comet didn't move; off, today's bands as Thick tails and Glow say; Classic off, Default, Calm and Space on`);
}

// ---- (F3) focus around the Inspector (the owner: "say if I make my inpector panel bigger and even if it's in the center, I
// ---- think the inpector is covering it so the focus is not as good as I want it to be"): where a pane's Inspector comes
// ---- over the map, what centers the view or keeps something in view uses the part left of it, at its width now (260 px,
// ---- its default, 60%): Fit, + and - around the middle, a pick's focus, a comet-list row's click, follow's middle and
// ---- glide target, the corner controls.
{
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const at = iw => world({ spaces: [{ ...riftSpace(), active: false }, riftSpace({ id: "sp2", name: "api", active: true, folder: "/Users/owner/api" })], pics: [FAM],
    props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, size: [710, 900], claim: false,
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, "comet.insp.pane": { shown: true, ...(iw === null ? {} : { w: iw }) } } });
  const said = [];
  for (const iw of [260, null, 5000]) {
    const w = await at(iw), m = w.monitor(), cv = m.canvas, K = w.mod.canvas, LK = w.mod.look;
    await w.frame();
    const L = m.L, cut = cv.w - cv.free().w, W = cv.w - cut, name = iw === 260 ? "260 px" : iw === null ? "its default" : "60%";
    const want = iw === 260 ? 260 : iw === null ? Math.min(LK.INSP_W, m.mapW) : Math.min(m.winW * 0.6, m.mapW);
    assert(m.paneInsp() && near(cut, want, 0.5) && W > 100, `${name}: the Inspector over the map, ${want} px (${cut} of ${cv.w})`);
    const run = f => { S.call(w.root, "event", f); return w.frame(); };
    // Fit: the whole map in the part left of the Inspector, in its middle.
    await run(cx => cv.fit(cx));
    let v = cv.v;
    const mid = (L.w / 2 - v.x) * v.z;
    assert(near(mid, W / 2, 0.5) && (L.w - v.x) * v.z <= W + 0.5 && near(v.z, K.fitZ(L, W, cv.h), 1e-9), `${name}: Fit, the map in the middle of the part left of the Inspector (${mid} of ${W}, ${v.z})`);
    // + and -, nothing picked: around that part's middle.
    const c0 = { x: v.x + W / 2 / v.z, y: v.y + cv.h / 2 / v.z }, z0 = v.z;
    await run(cx => cv.zoomBy(1, cx));
    v = cv.v;
    assert(v.z > z0 && near(v.x + W / 2 / v.z, c0.x, 1e-6) && near(v.y + cv.h / 2 / v.z, c0.y, 1e-6), `${name}: + zooms around that part's middle`);
    await run(cx => cv.zoomBy(-1, cx));
    v = cv.v;
    assert(near(v.x + W / 2 / v.z, c0.x, 1e-6), `${name}: - too`);
    // A pick under the Inspector: brought into the part left of it (j, k, [ ], a, a click on a found one).
    await run(cx => cv.zoomBy(1, cx));
    const far = [...L.order].filter(b => !b.strip && b.kind !== "else" && b.kind !== "frame").sort((a, b) => (b.x + b.w) - (a.x + a.w))[0], r = K.rectOf(far);
    await run(cx => cv.set({ x: r.x + r.w / 2 - (W + cut / 2) / cv.v.z, y: r.y + r.h / 2 - cv.h / 2 / cv.v.z, z: cv.v.z }, cx, true));
    assert((r.x - cv.v.x) * cv.v.z > W, `${name}: (${far.id} under the Inspector)`);
    await run(cx => m.select(far.id, cx, { reveal: true }));
    const right = (r.x + r.w - cv.v.x) * cv.v.z;
    assert(m.sel === far.id && right <= W + 1e-6 && (r.x - cv.v.x) * cv.v.z >= 0, `${name}: the pick brought into the part left of the Inspector (its right edge at ${right} of ${W})`);
    await run(cx => m.select(null, cx));
    // A comet-list row's click: its comet brought into that part.
    const rows = w.ids(x => x.startsWith("insp-proc:")), cs = L.circles.filter(c => rows.includes(`insp-proc:${c.id}`) && !c.dim && Number.isFinite(c.x));
    const c = cs.sort((a, b) => b.x - a.x)[0], cr = K.rectOf(m.find(`circle:${c.id}`));
    await run(cx => cv.set({ x: cr.x + cr.w / 2 - (W + cut / 2) / cv.v.z, y: cr.y + cr.h / 2 - cv.h / 2 / cv.v.z, z: cv.v.z }, cx, true));
    assert((cr.x - cv.v.x) * cv.v.z > W, `${name}: (${c.name}'s head under the Inspector)`);
    await w.click(`insp-proc:${c.id}`);
    const cRight = (cr.x + cr.w - cv.v.x) * cv.v.z;
    assert(m.sel === `circle:${c.id}` && cRight <= W + 1e-6 && (cr.x - cv.v.x) * cv.v.z >= 0, `${name}: a comet-list row's click brings its comet into the part left of the Inspector (${cRight} of ${W})`);
    // Follow: the comet followed (the picked one) kept in that part's middle zone, its glide to that part's middle.
    await run(cx => cv.set({ x: c.x - (W + cut / 2) / cv.v.z, y: c.y - cv.h / 2 / cv.v.z, z: cv.v.z }, cx, true));
    await run(cx => cv.setFollow(true, cx));
    await w.frame(200);
    const hx = (c.x - cv.v.x) * cv.v.z, hy = (c.y - cv.v.y) * cv.v.z;
    assert(cv.followOn && near(hx, W / 2, 0.5) && near(hy, cv.h / 2, 0.5), `${name}: follow brings its comet to the middle of the part left of the Inspector (${hx} of ${W})`);
    // Inside that part's middle zone, it stays; past it, though still left of the Inspector, it moves.
    const hi = (1 + K.FOLLOW_ZONE) / 2 * W;
    await run(cx => cv.set({ x: c.x - (hi - 4) / cv.v.z, y: cv.v.y, z: cv.v.z }, cx, true));
    assert(!cv.chase(null), `${name}: inside the middle zone of that part (${hi - 4} < ${hi}): no move`);
    await run(cx => cv.set({ x: c.x - (hi + 4) / cv.v.z, y: cv.v.y, z: cv.v.z }, cx, true));
    assert(hi + 4 < W && cv.chase(null) && near((c.x - cv.v.x) * cv.v.z, W / 2, 0.5), `${name}: past it (${hi + 4} > ${hi}, left of the Inspector at ${W}): back to its middle`);
    // The corner controls left of it.
    assert(near(opv(w.byId("map-zoom"), "right"), 12 * U + cut, 1e-6), `${name}: the zoom control left of the Inspector`);
    said.push(`${name} ${Math.round(cut)} px`);
    noErrors(w);
  }
  pass(`(F3) focus around the Inspector: a pane's Inspector over the map (${said.join(", ")}): Fit, + and - around the middle, a pick and a comet-list row's click brought into view, follow's middle zone and glide target, and the corner controls use the part of the map left of it at its width now`);
}

// ---- (F3) a row's place on hover (the owner: "comets focus is focusing the file/folder right but when I hover on the list
// ---- from the inspector. It should focus on the file/folder and prioritize that over the recent one"): the pointer resting
// ---- ~250 ms on an Inspector row naming a place (a picked comet's file, a comet-list row's current file) brings it into
// ---- the part of the map in view (gliding, only when outside that part's middle), outlined with its name pill; follow
// ---- waits meanwhile; leaving, the view stays and follow goes on by its rule; a quick move down the list moves nothing
// ---- and nothing shared is written ----
{
  const w = await world({ pics: [FAM], claim: false }), m = w.monitor(), cv = m.canvas, K = w.mod.canvas;
  await w.frame();
  const run = f => { S.call(w.root, "event", f); return w.frame(); };
  const mid = it => { const r = K.rectOf(it); return { x: (r.x + r.w / 2 - cv.v.x) * cv.v.z, y: (r.y + r.h / 2 - cv.v.y) * cv.v.z }; };
  // A comet picked whose files list has two rows with boxes on the map.
  let c = null, rows = [];
  for (const k of m.L.circles.filter(x => !x.dim)) {
    await run(cx => m.select(`circle:${k.id}`, cx));
    rows = w.ids(x => x.startsWith("insp-file:")).filter(id => ["file", "folded", "dir"].includes(m.L.where(id.slice(10))?.kind));
    if (rows.length >= 2) { c = k; break; }
  }
  assert(c, "(a comet with two files on the map)");
  const [ra, rb] = rows, A = m.L.where(ra.slice(10)), B = m.L.where(rb.slice(10));
  const away = async it => { const r = K.rectOf(it); await run(cx => cv.set({ x: r.x + r.w / 2 - 0.92 * cv.w / cv.v.z, y: r.y + r.h / 2 - 0.5 * cv.h / cv.v.z, z: cv.v.z }, cx, true)); await w.frame(700); };
  await away(A);
  const v0 = { ...cv.v };
  w.h.sharedWrites = [];
  await w.hover(ra);
  assert(cv.glides() && !has(w.byId("map-world"), "spring"), "a row naming a place under the pointer: moves glide ((W1) comet's own steps, no spring on the layer)");
  await w.frame(120);
  assert(cv.v.x === v0.x && cv.v.y === v0.y, "120 ms on the row: nothing moved yet");
  await w.frame(160);
  assert(cv.glide, "250 ms on it: the view glides");
  await w.frame(700);
  const at = mid(A);
  assert(near(at.x, cv.mid().x, 0.5) && near(at.y, cv.mid().y, 0.5), `250 ms on it: ${A.id} brought to the middle of the map in view (${at.x}, ${at.y})`);
  const ring = w.byId("map-light"), pill = w.byId("map-name");
  assert(ring && near(opv(ring, "left"), A.x * cv.v.z, 1e-6) && pill && text(pill).includes(A.name ?? w.mod.look.baseName(ra.slice(10))), `outlined, with its name pill (${pill && text(pill)})`);
  await w.hover(ra, false);
  assert(cv.v.x !== v0.x && near(mid(A).x, cv.mid().x, 0.5) && !w.byId("map-light"), "the pointer gone from it: the view stays where it is, the outline goes");
  await w.frame(1000);
  assert.deepEqual(w.h.sharedWrites.filter(x => x[0].startsWith("comet.view.")), [], "nothing of the view kept for it");
  // Inside the middle zone already, though not at its middle: a rest on its row moves nothing more.
  await run(cx => cv.set({ x: cv.v.x + 30 / cv.v.z, y: cv.v.y, z: cv.v.z }, cx, true));
  const vIn = { ...cv.v };
  await w.hover(ra);
  await w.frame(300);
  assert(cv.v.x === vIn.x && cv.v.y === vIn.y && w.byId("map-light"), "inside that part's middle zone: outlined, the view not moved");
  // (A row gone from the Inspector, GPUI telling no exit for it: its hover ends there.)
  await run(cx => m.select(null, cx));
  assert(!m.place && !w.byId("map-light"), "the row gone from the Inspector: its hover ended, the outline gone");
  await run(cx => m.select(`circle:${c.id}`, cx));
  w.pointer.delete(ra);
  // A quick move down the list: nothing moves at any row.
  await away(B);
  const v1 = { ...cv.v };
  w.h.sharedWrites = [];
  for (const id of [ra, rb, ra, rb]) { await w.hover(id); await w.frame(100); await w.hover(id, false); }
  await w.frame(400);
  assert(cv.v.x === v1.x && cv.v.y === v1.y && w.h.sharedWrites.length === 0, "a quick move down the list: the map doesn't jump at each row, nothing written");
  // Follow waits while the row is under the pointer, and goes on by its own rule once it isn't.
  await run(cx => cv.setFollow(true, cx));
  await w.frame(200);
  await w.hover(rb);
  await w.frame(300); await w.frame(700);
  assert(near(mid(B).x, cv.mid().x, 0.5), `following, a row's place first (${mid(B).x})`);
  const head = { x: c.x, y: c.y };
  await run(cx => cv.set({ x: head.x - 0.95 * cv.w / cv.v.z, y: cv.v.y, z: cv.v.z }, cx, true));
  assert(!cv.chase(null), "the comet followed off the middle: follow doesn't pull the view back while the row is under the pointer");
  await w.hover(rb, false);
  const v2 = { ...cv.v };
  await w.frame();
  assert(cv.v.x === v2.x && cv.followOn, "the pointer gone: the view stays, follow still on");
  assert(cv.chase(null) && near((head.x - cv.v.x) * cv.v.z, cv.seen() / 2, 0.5), "and follow goes on by its rule: its comet off the middle, back to it");
  await run(cx => cv.setFollow(false, cx));
  noErrors(w);
  // A comet-list row's current file: its place too.
  await run(cx => m.select(null, cx));
  const pf = w.ids(x => x.startsWith("insp-procfile:")).map(id => ({ id, d: m.D.procs.find(p => `insp-procfile:${p.id}` === id) })).find(x => x.d && ["file", "folded", "dir"].includes(m.L.where(x.d.path)?.kind));
  assert(pf, "(a comet-list row whose current file is on the map)");
  const P = m.L.where(pf.d.path);
  await away(P);
  await w.hover(pf.id);
  await w.frame(300); await w.frame(700);
  assert(near(mid(P).x, cv.mid().x, 0.5) && w.byId("map-light"), `a comet-list row's current file under the pointer: ${P.id} brought into view, outlined`);
  assert(/the map shows it/.test(text(w.byId("hint-text"))), `its words on the hint line (${text(w.byId("hint-text"))})`);
  await w.hover(pf.id, false);
  noErrors(w);
  pass(`(F3) a row's place on hover: 250 ms on an Inspector row naming a place brings it into the part of the map in view, gliding, outlined with its name pill; follow waits meanwhile and goes on by its rule after; a quick move down the list moves nothing; nothing shared written`);
}

// ---- (F3) the owner's three approved changes ("I'm okay with your suggestions"): a docked pane off screen about 25 s stops
// ---- recording its space (close) unless it's watched all the time or another view on screen shows it, and back on screen
// ---- opens it again, the hint line saying since when; ⤢ in a pane marks the pane's space first; a tracked terminal stays
// ---- tracked while any view shows its space, even after the mark moves elsewhere ----
{
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const offWorld = (shared = {}, more = [], always = []) => world({ pics: [always.length ? { ...FAM, space: { ...FAM.space, always: true } } : FAM], props: { space: RIFT, dock: "tok1" }, panes: [...panes, ...more], focused: FOCUS, claim: false, always,
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, "comet.mark": null, ...shared } });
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
    const w = await offWorld({ "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" }, tok2: { pane: "p51", space: RIFT, beside: "p1" } } }, [p2]);
    await w.frame();
    w.h.spaces = hidden();
    w.core.timeout();
    await S.advance(40000);
    assert.equal(closes(w), 0, "another pane on screen shows it: kept");
    noErrors(w);
    // Another pane showing it, off screen too: closed all the same.
    const p3 = { pane: "p52", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
    const w3 = await offWorld({ "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" }, tok3: { pane: "p52", space: RIFT, beside: "p1" } } }, [p3]);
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
    const w = await world({ spaces: [riftSpace(), other], pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false,
      shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, "comet.mark": { space: "sp2", at: 1 } } });
    await w.frame();
    w.h.shared.set("layout", "ram");
    w.h.ran.length = 0;
    await w.click("top-expand");
    await w.frame(10);
    assert.equal(w.h.shared.get("comet.mark")?.space, RIFT, "⤢: the pane's space marked first");
    assert.deepEqual(w.h.ran.map(x => [x.name, x.args.name]), [["layout.switch", "comet"]], "then the layout (which shows the same space)");
    noErrors(w);
  }
  {
    // Tracking: kept while a pane shows its space after the mark moves; gone once no view shows it.
    const other = riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api" });
    const w = await world({ spaces: [riftSpace(), other], pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false,
      shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, "comet.mark": { space: RIFT, at: 1 } } });
    await w.frame();
    S.setShared("comet.track", { space: RIFT, terminal: "p1t", label: "&1 cargo test", at: 5 });
    await w.frame(10);
    S.setShared("comet.mark", { space: "sp2", at: 9 });
    await w.frame(10);
    await w.frame(10);
    assert.equal(w.h.shared.get("comet.track")?.terminal, "p1t", "the mark moved elsewhere: kept, the pane still shows its space");
    const w2 = await world({ spaces: [riftSpace(), other], pics: [FAM], claim: false, shared: { "comet.mark": { space: RIFT, at: 1 } } });
    await w2.frame();
    S.setShared("comet.track", { space: RIFT, terminal: "p1t", label: "&1 cargo test", at: 5 });
    await w2.frame(10);
    S.setShared("comet.mark", { space: "sp2", at: 9 });
    await w2.frame(10);
    await w2.frame(10);
    assert.equal(w2.h.shared.get("comet.track"), null, "the mark moved elsewhere and no view shows its space: it goes");
    noErrors(w2);
  }
  pass("(F3) the approved changes: a docked pane off screen about 25 s stops recording its space (close), kept while watched all the time, while another pane on screen or the mark shows it; back on screen opened again, the hint line saying since when; ⤢ in a pane marks its space first; a tracked terminal kept while a view shows its space after the mark moves, gone once none does");
}

// ---- (F3) review 7's small ones: a brightness that isn't a number can't leave a hole in the touch order (read in render);
// ---- a drag whose copy went off screen before its release ends at the held picture's timer; a search pass waits for a
// ---- gesture's end, those waits not counted among its passes ----
{
  const { touchOrder } = await import(pathToFileURL(join(MOD, "layout.js")).href);
  const o = touchOrder({ boxes: [{ id: "a", s: 0.5 }, { id: "b", s: NaN }, { id: "c", s: "x" }, { id: "d", s: 1 }], oboxes: [{ id: "e" }] });
  assert(o.length === 5 && o.every(x => x && x.id) && o[0].id === "d", `the touch order whole with a NaN or text brightness (${o.map(x => x?.id)})`);
  // A drag of the map in a pane whose tab a key hid before the release: the picture that came waits, then the drag ends.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [1240, 900],
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  const m = w.monitor(), cv = m.canvas;
  await w.frame();
  let empty = null;
  for (let y = 40; !empty && y < cv.h - 80; y += 9) for (let x = 40; !empty && x < cv.w - 300; x += 9) if (!w.topAt({ x, y })) empty = { x, y };
  w.fire(w.canvasNode(), "on_mouse_down:left", { button: "left", click_count: 1, ...w.canvasEvent(empty) });
  await w.frame();
  w.fire(w.canvasNode(), "on_window_mouse_move", w.canvasEvent({ x: empty.x + 40, y: empty.y + 30 }, { pressed_button: "left" }));
  await w.frame(20);
  assert(cv.dragging(), "(a drag of the map going on)");
  const L0 = m.L;
  S.call(w.root, "event", cx => m.take(newerOf(JSON.parse(JSON.stringify(FAM))), cx));
  await w.frame();
  assert(m.held && m.L === L0, "(the picture that came waits)");
  w.h.spaces = [{ ...riftSpace(), tabs: [{ id: "tb1", index: 1, name: "1", active: false }, { id: "tb2", index: 2, name: "2", active: true }] }];
  await w.frame(350);
  assert(!cv.drag && !cv.dragging() && !m.held && m.L !== L0, "off screen before the release: the drag ends at the held picture's timer, the picture taken");
  noErrors(w);
  // A search pass going on: during a gesture its ticks wait, uncounted; at the gesture's end it goes on.
  const w2 = await world({ pics: [FAM], claim: false }), m2 = w2.monitor(), F = m2.filters;
  await w2.frame();
  let runs = 0;
  const vis = F.visible.bind(F);
  F.visible = (...a) => { if (a[3]) runs++; return vis(...a); };
  F.going = { find: F.good, space: m2.space?.id ?? null, passes: 7 };
  m2.canvas.stepAt = Date.now();
  S.call(w2.root, "event", cx => F.goOn(cx));
  await w2.frame(120);
  assert(runs === 0 && F.going?.passes === 7, `a wheel step 120 ms ago: the pass waits, uncounted (${runs} ticks run, ${F.going?.passes} passes)`);
  await w2.frame(400);
  assert(runs >= 1, `the gesture over: it goes on (${runs})`);
  noErrors(w2);
  pass("(F3) review 7's small ones: the touch order whole with a brightness that isn't a number; a drag whose pane went off screen before its release ends at the held picture's timer and the picture is taken; a search pass's ticks wait during a gesture, uncounted, and go on after it");
}

// ---- (CATALYST) the ram layout named CATALYST on screen (the owner, Dec 10 2026: "also inside comet it says RAM when I
// ---- want to go back. The project is called CATALYST right. So it should say that instead"): the back button and its
// ---- hint (re-aimed above), the close button's hint, the keys' mouse words, a closed pane's hints; another layout as
// ---- Herdr names it.
{
  const { words: Wd, keys: K } = await (await import("./harness.mjs")).loadMod();
  assert(Wd.layoutWord("ram") === "CATALYST" && Wd.layoutWord("traveler") === "traveler" && Wd.layoutWord("main") === "main", "layoutWord: ram is CATALYST, the others as named");
  const backs = [...K.KEYS, ...K.ALSO].filter(k => k.does === "back");
  assert(backs.length === 2 && backs.every(k => k.mouse === "\u2190 CATALYST"), `the keys' mouse words for back (${backs.map(k => k.mouse).join(", ")})`);
  const eng = readFileSync(join(MOD, "engine.js"), "utf8");
  assert((eng.match(/\(its \u2715, Q, or CATALYST's comet icon\)/g) ?? []).length === 2 && !/\bRAM\b/.test(eng.replace(/\/\/.*$/gm, "")), "a closed pane's hints name CATALYST's comet icon, and no word on screen says RAM");
  const w = await world({ pics: [FAM], claim: true });
  await w.hover("top-close");
  assert(text(w.byId("hint-text")).includes("\u2190 CATALYST and q keep it"), text(w.byId("hint-text")));
  await w.hover("top-close", false);
  noErrors(w);
  const w2 = await world({ pics: [FAM], layouts: ["main", "ram", "comet", "traveler"], shared: { "comet.back": "traveler" } });
  assert.equal(text(w2.byId("top-back")), "traveler", "another layout as Herdr names it");
  noErrors(w2);
  pass("(CATALYST) the ram layout named CATALYST on screen: the back button and its hint, the close button's hint, the keys' mouse words, a closed pane's hints; another layout as Herdr names it");
}

// ---- (H1) a box's ticks to live (contract.md Dec 10 ~17:00; the owner: "imagine a character on game whose health is
// ---- constantly [falling] and he constantly has to get something to keep himself alive ... in ticks like in screeps"):
// ---- a new box 60 ticks, each touch feeds 20, 180 at most, one taken every tick (the slider, comet.ticks), at 0 it dies
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  const V = w.mod.view, Lm = w.mod.layout, T0 = 1_000_000_000;
  const P = (at, seq, files, extra = {}) => ({ at, seq, space: { id: "s1", name: "s1", folder: "/x" }, files, outside: [], procs: [], alerts: [], ...extra });
  const F1 = (path, n, last, id = "a") => ({ path, did: "read", last, who: [[id, "read", n, last]] });
  const ks = (v, ps) => ps.map(p => v.ticks.get(p) ?? 0);
  // Touched once, ten times and forty times, at three speeds of the clock.
  for (const tick of [0.5, 1, 5]) {
    const H = new V.Health(), T = { tick_s: tick }, ms = tick * 1000;
    const p1 = P(T0, 1, [F1("once", 1, T0), F1("ten", 1, T0), F1("forty", 40, T0)]);
    assert.deepEqual(ks(V.visibleSet(p1, { now: T0, ticks: T, health: H }), ["once", "ten", "forty"]), [60, 60, 180], `${tick} s: a new box 60 ticks; forty touches 60 + 39 x 20, 180 at most`);
    const t2 = T0 + 10000, lost = Math.floor(10000 / ms), p2 = P(t2, 2, [F1("once", 1, T0), F1("ten", 10, t2), F1("forty", 40, T0)]);
    assert.deepEqual(ks(V.visibleSet(p2, { now: t2, ticks: T, health: H }), ["once", "ten", "forty"]), [60 - lost, 180, 180 - lost], `${tick} s: 10 s on, ${lost} ticks taken; nine more touches feed ten up to 180`);
    // The same picture again (as after the engine's wait) feeds nothing; one more touch on it, 20.
    const p3 = P(t2, 3, [F1("two", 1, T0)]), p4 = P(t2 + 1, 4, [F1("two", 2, t2)]), H2 = new V.Health();
    V.visibleSet(p3, { now: t2, ticks: T, health: H2 });
    assert.equal(V.visibleSet(p4, { now: t2 + 1, ticks: T, health: H2 }).ticks.get("two"), 60 - lost + 20, `${tick} s: a second touch feeds 20`);
    assert.equal(V.visibleSet(JSON.parse(JSON.stringify(p4)), { now: t2 + 1, ticks: T, health: H2 }).ticks.get("two"), 60 - lost + 20, `${tick} s: the same counts again feed nothing`);
    assert.deepEqual(ks(V.visibleSet(JSON.parse(JSON.stringify(p2)), { now: t2, ticks: T, health: H }), ["once", "ten", "forty"]), [60 - lost, 180, 180 - lost], `${tick} s: nor here`);
    const at = t => V.visibleSet(p2, { now: t, ticks: T, health: H });
    assert(at(T0 + 60 * ms - 1).boxes.has("once") && !at(T0 + 60 * ms).boxes.has("once"), `${tick} s: touched once, it dies after 60 ticks (${60 * tick} s)`);
    assert(at(t2 + 180 * ms - 1).boxes.has("ten") && !at(t2 + 180 * ms).boxes.has("ten") && !at(T0 + 180 * ms).boxes.has("forty"), `${tick} s: a full box dies after 180 ticks untouched`);
    assert(near(at(t2 + 90 * ms).ticks.get("ten"), 90, 1e-9), `${tick} s: one tick a ${tick} s`);
  }
  // Dead, then touched again: a new box (60, not fed), and the clock's speed changed: no tick given back.
  {
    const H = new V.Health(), T = { tick_s: 1 }, p1 = P(T0, 1, [F1("x", 1, T0)]);
    V.visibleSet(p1, { now: T0, ticks: T, health: H });
    assert.equal(V.visibleSet(p1, { now: T0 + 61000, ticks: T, health: H }).ticks.has("x"), false, "dead at 60 s");
    const p2 = P(T0 + 70000, 2, [F1("x", 2, T0 + 70000)]);
    assert.equal(V.visibleSet(p2, { now: T0 + 70000, ticks: T, health: H }).ticks.get("x"), 60, "touched again: a new box, 60 ticks");
    assert.equal(V.visibleSet(p2, { now: T0 + 100000, ticks: { tick_s: 10 }, health: H }).ticks.get("x"), 30, "30 s on, the clock slowed to 10 s: still 30 left");
    assert.equal(V.visibleSet(p2, { now: T0 + 150000, ticks: { tick_s: 10 }, health: H }).ticks.get("x"), 25, "then a tick every 10 s");
    assert.equal(V.visibleSet(p2, { now: T0 + 150000, ticks: { tick_s: null }, health: H }).ticks.get("x"), 25, "stopped then");
    assert.equal(V.visibleSet(p2, { now: T0 + 9e9, ticks: { tick_s: null }, health: H }).ticks.get("x"), 25, "stopped: none taken");
    assert.equal(V.visibleSet(p2, { now: T0 + 9e9, ticks: { tick_s: null }, health: H }).decaying, false, "nothing to lay out again while stopped");
  }
  // An unseen alert's box loses no tick; seen, it ticks down from then.
  {
    const H = new V.Health(), al = [{ path: "key", proc: "a", at: T0 }];
    const p1 = P(T0, 1, [F1("key", 1, T0)], { alerts: al, unseen: 1 });
    const v1 = V.visibleSet(p1, { now: T0 + 3600000, health: H });
    assert(v1.boxes.has("key") && v1.ticks.get("key") === 60 && !v1.decaying, "unseen an hour on: still 60 ticks, nothing ticking");
    const p2 = P(T0 + 3600000, 2, [F1("key", 1, T0)], { alerts: al, unseen: 0 });
    assert.equal(V.visibleSet(p2, { now: T0 + 3600000 + 30000, health: H }).ticks.get("key"), 30, "seen: 30 s later, 30 left");
  }
  // A folded folder lives as long as its healthiest file; the whole space keeps every box, dimmed by its ticks.
  {
    const files = [{ path: "src", folder: true }, { path: "src/a", folder: true }, F1("src/a/x", 1, T0), F1("src/a/y", 40, T0), F1("top.rs", 1, T0)];
    const p = P(T0, 1, files), H = new V.Health();
    const v = V.visibleSet(p, { now: T0 + 30000, health: H });
    const L = Lm.layout(p, { width: 1400, now: T0 + 30000, nest: 1, visible: v });
    const a = L.cards.find(c => c.path === "src/a"), top = L.boxes.find(b => b.path === "top.rs");
    assert(a?.kind === "folded" && a.ticks === 150 && near(a.bar, 150 / 180, 1e-9), `folded src/a: its healthiest file's 150 ticks (${a?.ticks})`);
    assert(near(top.bar, 30 / 180, 1e-9) && near(top.s, 0.15 + 0.85 * 30 / 180, 1e-9), "a box's meter and brightness are its ticks left of 180");
    assert(near(L.cards.find(c => c.path === "src").bar, 150 / 180, 1e-9), "an open folder's meter its healthiest box's");
    const W = V.visibleSet(p, { now: T0 + 70000, whole: true, health: H }), LW = Lm.layout(p, { width: 1400, now: T0 + 70000, nest: 1, visible: W });
    const dead = LW.boxes.find(b => b.path === "top.rs");
    assert(dead && dead.bar === 0 && near(dead.s, 0.15, 1e-9) && near(LW.cards.find(c => c.path === "src/a").bar, 110 / 180, 1e-9), "the whole space: a dead box kept at its dimmest, no meter; the rest dimmed by their ticks");
    // (Dead while its age alone would still be bright: a tick every 0.25 s, 20 s on.)
    const Q = V.visibleSet(p, { now: T0 + 20000, whole: true, ticks: { tick_s: 0.25 }, health: new V.Health() }), LQ = Lm.layout(p, { width: 1400, now: T0 + 20000, nest: 1, visible: Q });
    assert(near(LQ.boxes.find(x => x.path === "top.rs").s, 0.15, 1e-9), "dead at 15 s, 20 s on: its dimmest, not its age's brightness");
    const TV = V.visibleSet(p, { now: T0 + 70000, health: H });
    assert(!TV.boxes.has("top.rs") && TV.boxes.has("src/a/y"), "the touched view: the dead box goes");
  }
  // comet.ticks off its steps: the defaults.
  assert.deepEqual(V.ticksOf({ start: 7, feed: "x", tick_s: 3 }), { start: 60, feed: 20, tick_s: 1 }, "comet.ticks off its steps: the defaults");
  assert.deepEqual(V.ticksOf({ start: 120, feed: 5, tick_s: null }), { start: 120, feed: 5, tick_s: null }, "on them: as they are");
  // Another space: the ticks start again from its picture; a space shown again too (the filters' own Health).
  {
    const H = new V.Health(), q = (sp, at, seq, n, last) => ({ ...P(at, seq, [F1("x", n, last)]), space: { id: sp, name: sp, folder: "/x" } });
    V.visibleSet(q("s1", T0, 1, 1, T0), { now: T0, health: H });
    V.visibleSet(q("s1", T0 + 5000, 2, 5, T0 + 5000), { now: T0 + 5000, health: H });
    assert.equal(H.level("x", T0 + 5000, 1), 135, "fed four times at 55 left: 135");
    V.visibleSet(q("s2", T0 + 6000, 7, 1, T0 + 6000), { now: T0 + 6000, health: H });
    assert.equal(V.visibleSet(q("s1", T0 + 10000, 3, 5, T0 + 5000), { now: T0 + 10000, health: H }).ticks.get("x"), 135, "s1 shown again: from its picture (5 touches as at the last, 140, then 5 s), not its old count (130)");
    const F = w.monitor().filters, h0 = F.health;
    F.reset();
    assert(F.health !== h0 && F.health.boxes.size === 0, "the mark moved: the filters' ticks start again");
  }
  noErrors(w);
  pass("(H1) ticks to live: a new box 60, each touch 20 more, 180 at most, one taken a tick (0.5, 1 and 5 s: touched once, ten and forty times, each dying on time); the same picture again feeds nothing; dead and touched again it's new; a change of the clock gives no tick back, stopped takes none; an unseen alert's box loses none, seen it ticks from then; a folded folder its healthiest file's, an open one's meter too; the whole space keeps a dead box at its dimmest; another space, or the same shown again, starts from its picture");
}

// ---- (H1) the tick slider beside the comet count, ( and ), the hint's ticks left, the settings window's Ticks rows
{
  const w = await world({ pics: [CAT] });
  await w.frame();
  const m = w.monitor(), F = m.filters, ticks = () => w.h.shared.get("comet.ticks");
  const notch = i => w.byId(`life-notch-${i}`), lit = () => [0, 1, 2, 3, 4, 5, 6].filter(i => notch(i)?.kidsResolved?.[0] && near(opv(notch(i).kidsResolved[0], "size") ?? 0, 8 * U, 1e-6));
  assert(w.byId("comet-life") && w.byId("comet-count"), "the slider beside the comet count");
  // Only where the map's bottom has room for it beside the count (LIFE_ROOM more).
  {
    const C = w.mod.canvas, plan = { zoom: "wide", nest: "full" }, nw = w.mod.draw.nestWidths(3);
    let least = 0; for (let x = 200; x < 3000 && !least; x++) if (C.countFits(x, plan, nw)) least = x;
    assert(least && !C.lifeFits(least, plan, nw) && !C.lifeFits(least + w.mod.look.LIFE_ROOM - 1, plan, nw) && C.lifeFits(least + w.mod.look.LIFE_ROOM, plan, nw), `the slider needs its room beside the count (${least} px)`);
  }
  assert.deepEqual([lit(), text(w.byId("life-value"))], [[4], "1s"], "a tick a second at first: its notch lit (slow on the left: stopped, 10, 5, 2, 1, 0.5, 0.25 s)");
  assert.equal(ticks(), undefined, "comet.ticks not written before any change");
  await w.key("shift-9", { key: "9", key_char: "(", modifiers: { shift: true } });
  assert.deepEqual([ticks(), lit(), text(w.byId("life-value"))], [{ tick_s: 2 }, [3], "2s"], "( slower: a tick every 2 s");
  await w.key("shift-0", { key: "0", key_char: ")", modifiers: { shift: true } });
  await w.key("shift-0", { key: "0", key_char: ")", modifiers: { shift: true } });
  await w.key("shift-0", { key: "0", key_char: ")", modifiers: { shift: true } });
  await w.key("shift-0", { key: "0", key_char: ")", modifiers: { shift: true } });
  assert.deepEqual([ticks().tick_s, lit(), text(w.byId("life-value"))], [0.25, [6], "\u00bcs"], ") faster, to 0.25 s");
  const n0 = (w.h.sharedWrites ?? []).filter(([k]) => k === "comet.ticks").length;
  await w.key("shift-0", { key: "0", key_char: ")", modifiers: { shift: true } });
  assert.equal((w.h.sharedWrites ?? []).filter(([k]) => k === "comet.ticks").length, n0, "the fastest: nothing written");
  assert(text(w.byId("hint-text")).includes("the fastest"), "and said");
  await w.click("life-notch-0");
  assert.deepEqual([ticks().tick_s, lit(), text(w.byId("life-value"))], [null, [0], "\u2016"], "a click on the first notch: stopped");
  assert(m.L.boxes.every(b => !b.did || b.ticks > 0), "stopped: no box dies");
  await w.hover("life-notch-2");
  const h = text(w.byId("hint-text"));
  assert(h.includes("ticks: 60 new, +20 a touch, 180 at most") && h.includes("this step: a tick every 5 s, a new box lives 5 min") && h.includes("(( slower, ) faster)"), `its words on the hint line (${h})`);
  await w.hover("life-notch-2", false);
  // The lit notch again: nothing written. The map follows the clock: 1 s again, the boxes' meters as their ticks.
  const n1 = (w.h.sharedWrites ?? []).filter(([k]) => k === "comet.ticks").length;
  await w.click("life-notch-0");
  assert.equal((w.h.sharedWrites ?? []).filter(([k]) => k === "comet.ticks").length, n1, "the step already set: nothing written");
  await w.click("life-notch-4");
  assert.equal(ticks().tick_s, 1, "the fifth notch: a tick a second");
  const b = m.L.boxes.find(x => x.did && !x.sensitive);
  assert(near(b.bar, b.ticks / 180, 1e-9) && b.ticks < 180, "the meters as the ticks left");
  // The hint on a box: its ticks left.
  await w.hover(b.id);
  assert(text(w.byId("hint-text")).includes(`${Math.ceil(b.ticks)} ticks left`), `the box's hint: its ticks left (${text(w.byId("hint-text"))})`);
  await w.hover(b.id, false);
  // A folder's meter in the color of what touched it last (a folded one's here: the scene's open folders aren't touched).
  {
    const t = await w.frame(), c = m.L.cards.find(x => x.did && x.bar > 0 && x.by), z = m.canvas.v.z;
    const mh = Math.max(w.mod.draw.METER_LEAST, w.mod.draw.METER_H * z);
    assert(c && t.all.some(n => near(opv(n, "left"), (c.x + 16 * U) * z, 1e-6) && near(opv(n, "top"), (c.y + w.mod.draw.CARD_METER) * z - mh / 2, 1e-6) && opv(n, "bg") === c.by), `${c?.path}'s meter in ${c?.by}`);
  }
  // The settings window's Ticks rows: start, feed, the tick; comet-core's box life said unused.
  const W = await settingsWin(w);
  await W.click("settings-section-ticks");
  await W.click("settings-ticks-start-more");
  assert.deepEqual(ticks(), { tick_s: 1, start: 120 }, "start 120");
  await W.click("settings-ticks-feed-less"); await W.click("settings-ticks-feed-less");
  for (let i = 0; i < 4; i++) await W.click("settings-ticks-tick-more");
  assert.deepEqual(ticks(), { tick_s: null, start: 120, feed: 5 }, "feed 5, stopped");
  assert(text(W.sid("settings-row-ticks-start")).includes("360 at most"), "the most a box holds: three times the start");
  assert(text(W.sid("settings-presets")).includes("custom"), "the presets row: custom");
  await W.click("settings-section-map");
  assert(text(W.sid("settings-page")).includes("no longer decides how long a box stays"), "comet-core's box life: not used now");
  await S.closeCopy(W.win);
  // A copy elsewhere follows comet.ticks (render watches it): laid out again.
  const L0 = m.L;
  w.h.shared.set("comet.ticks", { tick_s: 5 });
  await w.frame(); await w.frame(10);
  assert(m.L !== L0, "comet.ticks changed elsewhere: the map laid out again");
  // The map laid out again each second while a box loses ticks, not once nothing does.
  const old = JSON.parse(JSON.stringify(CAT));
  old.at += 40000;
  m.take(old, null);
  assert(m.filters.last?.decaying === true && m.warm(), "a box still losing ticks 40 s on: warm");
  w.h.shared.set("comet.ticks", { tick_s: null });
  m.relayout();
  assert(m.filters.last?.decaying === false, "stopped: nothing loses ticks");
  noErrors(w);
  pass("(H1) the tick slider: seven notches beside the comet count (slow on the left: stopped, 10, 5, 2, 1, 0.5, 0.25 s), the one set lit, its figure; ( slower, ) faster (the ends said, nothing written), a click on a notch; comet.ticks written only on a change, every copy laid out again; its words only on the hint line; a box's hint says its ticks left; the settings window's Ticks rows (start, feed, the tick) and comet-core's box life said unused; the map laid out again while a box loses ticks, not while stopped");
}

// ---- (FD) a trail's brightness in order (the owner, Dec 10 2026, after trying thin trails live: "brightness of comet lines
// ---- should be in order. The recent glows brighter in comparison. there should be visible decay difference. And
// ---- obviously I can adjust this in setttings"; on the joins: "round the joins"): a stretch is one move, from one file to
// ---- the next; the newest full, each older one Trail fade dimmer (shared comet.fade, 25% at first), never below 10%, one
// ---- brightness a stretch whatever its length, the step at the file; dots by stretch; a dim or unfocused comet
// ---- multiplies; a round join wherever two pieces meet at an angle; Settings › Map's Trail fade row; the presets ----
{
  const CM = await import(pathToFileURL(join(MOD, "comets.js")).href), R = CM.THIN_W / 2;
  // A trail of 8 files: 7 stretches, its newest a long jump; the far part straight lines, the near part smoothed.
  const files = [{ x: 0, y: 0 }, { x: 700, y: 120 }, { x: 1400, y: 0 }, { x: 2100, y: 160 }, { x: 2300, y: 40 }, { x: 2500, y: 180 }, { x: 2700, y: 60 }, { x: 5200, y: 1500 }];
  const at = (b, i) => ({ x: b.poly[2 * i], y: b.poly[2 * i + 1] }), last = b => at(b, b.poly.length / 2 - 1);
  const t25 = CM.tailOf(files, 12, true, false, true, 0.25);
  assert.deepEqual(t25.line.map(b => b.o), [1, 0.75, 0.5625, 0.421875, 0.31640625, 0.2373046875, 0.177978515625], `25%: the stretches 1, 0.75, 0.5625 ... exactly (${t25.line.map(b => b.o)})`);
  assert.deepEqual(t25.line.map(b => b.k), [0, 1, 2, 3, 4, 5, 6], "one piece a stretch");
  // Each a step at its file: piece K runs from file 6-K to file 7-K.
  t25.line.forEach((b, k) => assert(nearP(at(b, 0), files[6 - k], 1e-6) && nearP(last(b), files[7 - k], 1e-6), `stretch ${k}: from file ${6 - k} to file ${7 - k}`));
  // The long newest jump: one stretch, full all along (its length the jump's curve).
  const jump = t25.line[0], jl = Array.from({ length: jump.poly.length / 2 - 1 }, (_, i) => Math.hypot(at(jump, i + 1).x - at(jump, i).x, at(jump, i + 1).y - at(jump, i).y)).reduce((a, b) => a + b, 0);
  assert(jump.o === 1 && jl > 2800 && near(jump.s0, 0, 1e-9) && jl / t25.len > 0.4, `a long newest jump still full (${jl.toFixed(0)} of ${t25.len.toFixed(0)} px)`);
  // 0%: one brightness all along, one piece; 50%: down to the floor, the stretches there sharing one piece.
  const t0 = CM.tailOf(files, 12, true, false, true, 0), t50 = CM.tailOf(files, 12, true, false, true, 0.5);
  assert(t0.line.length === 1 && t0.line[0].o === 1 && !t0.line[0].join && nearP(at(t0.line[0], 0), files[0], 1e-6) && nearP(last(t0.line[0]), files[7], 1e-6), "0%: one brightness all along");
  assert.deepEqual(t50.line.map(b => b.o), [1, 0.5, 0.25, 0.125, CM.FADE_FLOOR], "50%: 1, 0.5, 0.25, 0.125, then the floor");
  assert(nearP(at(t50.line[4], 0), files[0], 1e-6) && nearP(last(t50.line[4]), files[3], 1e-6) && t50.line[4].k === 4, "the floor's stretches share one piece (files 0 to 3)");
  assert(CM.stretchO(50, 0.05) === CM.FADE_FLOOR && near(CM.stretchO(1, 0.05), 0.95, 1e-12) && CM.stretchO(44, 0.05) > CM.FADE_FLOOR && CM.FADE === 0.25, "never below 10%");
  // Two files at one spot (a move of no length): no step between them.
  // (In the far part, where the curve keeps both: the head's jump longer than SMOOTH.)
  const S3 = 3 * CM.SMOOTH, twice = CM.tailOf([{ x: 0, y: 0 }, { x: S3, y: 0 }, { x: S3, y: 0 }, { x: S3, y: S3 }, { x: S3, y: S3 + 1.2 * CM.SMOOTH }], 12, true, false, true, 0.25);
  assert.deepEqual(twice.line.map(b => b.o), [1, 0.75, 0.5625], "two files at one spot: no step between them");
  // A trail of one stretch: full.
  const one = CM.tailOf([{ x: 0, y: 0 }, { x: 400, y: 300 }], 12, true, false, true, 0.5);
  assert(one.line.length === 1 && one.line[0].o === 1 && !one.line[0].join, "a trail of one stretch: full brightness");
  // A bad shared value: 25%; a value off the steps at its nearest.
  for (const v of [undefined, null, "0.3", NaN, -0.1, 0.51, 3, {}, [0.3]]) assert.equal(CM.fadeOf(v), 0.25, `a bad value (${JSON.stringify(v)}) is 25%`);
  assert(CM.fadeOf(0) === 0 && CM.fadeOf(0.5) === 0.5 && CM.fadeOf(0.33) === 0.35, "0 and 50% kept, 0.33 at 35%");
  // Dots by stretch: each as bright as the stretch it's on (its size as before).
  const dots = CM.dotsOf(t25.dense, 12, t25), plain = CM.dotsOf(t25.dense, 12);
  let k = 0;
  const cum = [0];
  for (let i = t25.dense.length - 1; i > 0; i--) cum.push(cum.at(-1) + Math.hypot(t25.dense[i].x - t25.dense[i - 1].x, t25.dense[i].y - t25.dense[i - 1].y));
  dots.forEach((d, i) => { const s = (i + 1) * CM.DOT_GAP; while (k < t25.steps.length && t25.steps[k] < s - 1e-9) k++; assert(d.o === CM.stretchO(k, 0.25) && d.r === plain[i].r, `dot ${i} as bright as its stretch (${k})`); });
  assert(new Set(dots.map(d => d.o)).size === 7 && dots[0].o === 1, "dots: the seven stretches' brightness");
  // The round join where two pieces meet at an angle: at the file, a slice of a disc THIN_W wide, behind both square ends,
  // so the two strokes and it cover a disc round the file: no notch at any angle; a turn under 4°: none.
  const covered = (P, n, o, J, q) => {
    const d = { x: q.x - P.x, y: q.y - P.y };
    // (In a stroke: ahead of its square end, within R of its line.)
    const inStroke = u => d.x * u.x + d.y * u.y >= -1e-9 && Math.abs(d.x * u.y - d.y * u.x) <= R + 1e-9;
    if (inStroke(n) || inStroke(o)) return true;
    // (In the join: inside its polygon, the point then its arc's points R out.)
    const g = [{ x: J[0], y: J[1] }]; for (let i = 2; i < J.length; i += 2) g.push({ x: J[0] + R * J[i], y: J[1] + R * J[i + 1] });
    const side = (a, b) => Math.sign((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x));
    const sides = g.map((a, i) => side(a, g[(i + 1) % g.length])).filter(x => x !== 0);
    return sides.every(x => x === sides[0]);
  };
  let seen = 0;
  for (const deg of [5, 15, 30, 45, 60, 90, 120, 135, 150, 170, 179, 179.99]) {
    for (const rot of [0, 1.1, 2.7, 4.4]) {
      const th = deg * Math.PI / 180, P = { x: 3000, y: 2000 }, o = { x: Math.cos(rot), y: Math.sin(rot) }, n = { x: -Math.cos(rot + th), y: -Math.sin(rot + th) };
      // (Far apart, so the joint's samples are the files: the far part is straight lines.)
      // (The head's jump longer than SMOOTH: the smoothed part is that jump alone, the file a corner of straight lines.)
      const S3 = 3 * CM.SMOOTH, S4 = 4.2 * CM.SMOOTH, pts = [{ x: P.x + S3 * o.x, y: P.y + S3 * o.y }, P, { x: P.x + S3 * n.x, y: P.y + S3 * n.y }, { x: P.x + S4 * n.x, y: P.y + S4 * n.y }];
      const t = CM.tailOf(pts, 12, true, false, true, 0.25), piece = t.line.find(b => nearP(at(b, 0), P, 1e-6));
      assert(piece && piece.k >= 1 && piece.join, `${deg}°: a join at the file (${t.line.length} pieces)`);
      const J = piece.join;
      assert(nearP({ x: J[0], y: J[1] }, P, 1e-9) && near(Math.atan2(J[3], J[2]) - Math.atan2(J[J.length - 1], J[J.length - 2]), 0, 7) && Array.from({ length: (J.length - 2) / 2 }, (_, i) => Math.hypot(J[2 + 2 * i], J[3 + 2 * i])).every(l => near(l, 1, 1e-9)), `${deg}°: its point the file, its arc unit vectors`);
      // (Behind both square ends: no point of its arc inside either stroke.)
      for (let i = 2; i < J.length; i += 2) assert(J[i] * n.x + J[i + 1] * n.y <= 1e-9 && J[i] * o.x + J[i + 1] * o.y <= 1e-9, `${deg}°: the join behind both ends`);
      // (Round to within its polygon's chords, JOIN_STEP apart on the arc: R (1 - cos 15°), 0.03 px.)
      const rho = Math.cos(CM.JOIN_STEP / 2) * 0.9999;
      for (let a = 0; a < 360; a += 3) { const q = { x: P.x + rho * R * Math.cos(a * Math.PI / 180), y: P.y + rho * R * Math.sin(a * Math.PI / 180) }; assert(covered(P, n, o, J, q), `${deg}° at ${rot}: no notch at ${a}°`); seen++; }
    }
  }
  const tan1 = Math.tan(Math.PI / 180), S1 = 3 * CM.SMOOTH, straight = CM.tailOf([{ x: 0, y: 0 }, { x: S1, y: 0 }, { x: 2 * S1, y: S1 * tan1 }, { x: 3.4 * S1, y: 2.4 * S1 * tan1 }], 12, true, false, true, 0.25);
  assert(straight.line.length === 3 && straight.line.every(b => !b.join), "a turn of 1° at a file: no join (a gap too thin to show)");
  // Drawn: at every zoom, each join right after its piece, in its brightness (the focus and an ended comet multiplying),
  // a fill THIN_W wide on screen; kept with its piece at a zoom.
  const w = await world({ pics: [FAM], claim: false }), m = w.monitor(), Dr = w.mod.draw;
  await w.frame();
  const tails = m.L.circles.filter(c => c.tail && !c.dim);
  assert(m.L.fade === 0.25 && tails.every(c => c.tail.fade === 0.25), "25% at first (no shared comet.fade)");
  const fam = CM.familyOf(m.L.circles, tails[0].id), dimmed = tails.filter(c => !fam.has(c.id));
  assert(dimmed.length >= 1, "(a comet outside the family)");
  const zooms = {};
  for (const z of [0.08, 0.5, 2.5]) for (const focus of [null, tails[0].id]) {
    const kids = Dr.tailsContent(m.L, { view: w.mod.canvas.detail(z), focus, dots: false }).node.kids.filter(n => n.kind === "path" && !opv(n, "path").calls.some(c => c[0] === "curve_to"));
    let i = 0;
    for (const c of tails) {
      const f = (!focus || CM.familyOf(m.L.circles, focus).has(c.id) ? 1 : CM.DIM_TAIL) * (c.running ? 1 : 0.5);
      for (const b of c.tail.line) {
        const s = kids[i++];
        assert(opv(s, "path").kind === "stroke" && near(opv(s, "opacity"), Math.min(1, CM.stretchO(b.k, 0.25) * f), 1e-12), `${z}: ${c.id}: stretch ${b.k} at ${CM.stretchO(b.k, 0.25)} x ${f}`);
        if (!b.join) continue;
        const j = kids[i++], g = opv(j, "path").calls.find(x => x[0] === "add_polygon")[1];
        assert(opv(j, "path").kind === "fill" && opv(j, "opacity") === opv(s, "opacity"), `${z}: ${c.id}: its join right after it, in its brightness`);
        assert(near(g[0][0], b.join[0] * z, 1e-9) && near(g[0][1], b.join[1] * z, 1e-9) && g.slice(1).every(p => near(Math.hypot(p[0] - g[0][0], p[1] - g[0][1]), R, 1e-9)), `${z}: ${c.id}: the join at its file, ${CM.THIN_W} px wide on screen`);
        zooms[z] = (zooms[z] ?? 0) + 1;
      }
    }
    assert.equal(i, kids.length, `${z}: every piece and join, nothing else`);
  }
  assert(Object.values(zooms).every(v => v >= 2), `joins drawn (${JSON.stringify(zooms)})`);
  // The dots option: each dot its stretch's brightness times the comet's.
  const dk = Dr.tailsContent(m.L, { view: w.mod.canvas.detail(1), focus: null, dots: true }).node.kids.filter(n => n.kind !== "path");
  const wantDots = tails.flatMap(c => CM.dotsOf(c.tail.dense, c.tw, c.tail).map(d => Math.min(1, d.o * (c.running ? 1 : 0.5))));
  assert(dk.length === wantDots.length && dk.every((n, i) => near(opv(n, "opacity"), wantDots[i], 1e-12)) && new Set(wantDots).size >= 3, `dots by stretch (${dk.length} of ${wantDots.length}, ${new Set(wantDots).size} brightnesses; ${dk.findIndex((n, i) => !near(opv(n, "opacity"), wantDots[i], 1e-12))})`);
  // Kept: a join built once a zoom with its piece; a redraw builds none.
  const PB = S.PathBuilder, fill0 = PB.fill;
  let fills = 0;
  PB.fill = () => { fills++; return fill0(); };
  try {
    const z = 0.43, joins = tails.reduce((a, c) => a + c.tail.line.filter(b => b.join).length, 0);
    Dr.tailsContent(m.L, { view: w.mod.canvas.detail(z), focus: null, dots: false });
    assert.equal(fills, joins, `a zoom's first draw builds each join once (${fills})`);
    fills = 0;
    Dr.tailsContent(m.L, { view: w.mod.canvas.detail(z), focus: null, dots: false });
    assert.equal(fills, 0, "drawn again at the zoom: no join built");
  } finally { PB.fill = fill0; }
  noErrors(w);
  // The fade changed while the map shows: laid out again, the kept paths reused (only the brightness changes).
  {
    const w = await world({ pics: [FAM], claim: false }), m = w.monitor(), D = w.mod.draw, PB = S.PathBuilder, stroke0 = PB.stroke;
    await w.frame();
    const z = m.canvas.v.z, L0 = m.L;
    // (A piece's join is built with it: counting the thin strokes counts both.)
    let built = 0;
    PB.stroke = wd => { if (wd === CM.THIN_W) built++; return stroke0(wd); };
    try {
      D.tailsContent(L0, { view: m.canvas.view(), focus: null, dots: false });
      built = 0;
      S.setShared("comet.fade", 0.2);
      await w.frame(50); await w.frame(50);
      assert(m.L !== L0 && m.L.fade === 0.2, "a change of comet.fade: laid out again at 20%");
      const kids = D.tailsContent(m.L, { view: m.canvas.view(), focus: null, dots: false }).node.kids.filter(n => n.kind === "path" && opv(n, "path").kind === "stroke" && opv(n, "path").w === CM.THIN_W);
      const want = m.L.circles.filter(c => c.tail && !c.dim).flatMap(c => c.tail.line.map(b => Math.min(1, CM.stretchO(b.k, 0.2) * (c.running ? 1 : 0.5))));
      assert(kids.length === want.length && kids.every((n, i) => near(opv(n, "opacity"), want[i], 1e-12)), "drawn at 20% at once");
      assert(m.canvas.v.z === z && built === 0 && m.L.circles.some(c => c.tail?.line?.some(b => b.join)), `the kept paths reused: none built (${built})`);
      // (And the next picture's layout reads it too.)
      const L1 = m.L, P1 = structuredClone(FAM);
      P1.seq = (FAM.seq ?? 0) + 1; P1.at = FAM.at + 1000;
      w.core.push(P1);
      await w.frame(50); await w.frame(50);
      assert(m.L !== L1 && m.pic?.seq === P1.seq && m.L.fade === 0.2, `the next picture laid out at 20% too (${m.L.fade})`);
    } finally { PB.stroke = stroke0; }
    S.setShared("comet.fade", null);
    noErrors(w);
  }
  // A bad shared value read as 25%; a good one as it is, from the first picture on.
  for (const [v, f] of [["x", 0.25], [0.9, 0.25], [-1, 0.25], [0.4, 0.4]]) {
    const b = await world({ pics: [FAM], claim: false, shared: { "comet.fade": v } });
    await b.frame();
    assert(b.monitor().L.fade === f && b.monitor().L.circles.filter(c => c.tail && !c.dim).every(c => c.tail.line[0].o === 1 && (c.tail.line[1]?.o ?? 1 - f) === 1 - f), `comet.fade ${JSON.stringify(v)}: read as ${f * 100}%`);
    noErrors(b);
  }
  // The row: Settings › Map, right after Trail style; - and + (clicks and keys) in 5% steps, 0 and 50% the ends; one shared
  // write a change; the presets 25% each, another fade "custom"; Save as preset keeps it.
  {
    const w = await world({ pics: [CAT] });
    await w.frame();
    const W = await settingsWin(w), writes = () => (w.h.sharedWrites ?? []).filter(([k]) => k === "comet.fade").length, amber = w.mod.look.AMBER;
    W.lit = () => W.t.all.filter(n => /^settings-preset-(default|classic|calm|space|mine-\d+|custom)$/.test(S.idOf(n) ?? "") && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === amber))).map(n => S.idOf(n));
    await W.click("settings-section-map");
    const ids = W.t.all.map(n => S.idOf(n)).filter(x => /^settings-row-/.test(x ?? ""));
    assert.equal(ids[ids.indexOf("settings-row-trail-style") + 1], "settings-row-trail-fade", `right after Trail style (${ids.join(", ")})`);
    const row = text(W.sid("settings-row-trail-fade"));
    assert(row.startsWith("Trail fade") && row.includes("How much dimmer each older stretch of a comet's trail is than the one after it, so its newest moves stand out (a stretch is one move, from one file to the next).") && row.includes("With Thin trails off (Try), the solid tails fade by distance instead.") && row.includes("0% to 50%, 25% at first"), `its words (${row})`);
    assert.equal(text(W.sid("settings-trail-fade-value")), "25%", "25% at first");
    assert.deepEqual(W.lit(), ["settings-preset-default"], "Default lit at 25%");
    let n = writes();
    await W.click("settings-trail-fade-more");
    assert(w.h.shared.get("comet.fade") === 0.3 && writes() === n + 1 && text(W.sid("settings-trail-fade-value")) === "30%", "+: 30%, written once");
    assert.deepEqual(W.lit(), ["settings-preset-custom"], "30%: custom");
    for (let i = 0; i < 6; i++) await W.click("settings-trail-fade-more");
    n = writes();
    assert(w.h.shared.get("comet.fade") === 0.5 && text(W.sid("settings-trail-fade-value")) === "50%", "up to 50%");
    await W.click("settings-trail-fade-more");
    assert(writes() === n && w.h.shared.get("comet.fade") === 0.5, "+ at 50%: nothing written");
    // (Keys: the row's place on the page, then - and +.)
    // (The cursor on Trail length, the page's first row, as a section's click leaves it: Trail fade two down.)
    await W.click("settings-section-map");
    await W.type("down", ""); await W.type("down", "");
    await W.type("-", "-");
    assert(w.h.shared.get("comet.fade") === 0.45, "-: 45%");
    await W.type("=", "+");
    assert(w.h.shared.get("comet.fade") === 0.5, "+: 50%");
    n = writes();
    await W.type("=", "+");
    assert(writes() === n && w.h.shared.get("comet.fade") === 0.5, "the + key at 50%: nothing written");
    for (let i = 0; i < 12; i++) await W.type("-", "-");
    n = writes();
    assert(w.h.shared.get("comet.fade") === 0 && text(W.sid("settings-trail-fade-value")) === "0%", "down to 0%");
    await W.type("-", "-");
    assert(writes() === n, "- at 0%: nothing written");
    // Presets: each 25%; picking one sets it (one write); Save as preset keeps it, and a saved one at another fade says so.
    assert(w.mod.settings.PRESETS.every(p => p.fade === 0.25), "every preset 25%");
    n = writes();
    await W.click("settings-preset-default");
    assert(w.h.shared.get("comet.fade") === 0.25 && writes() === n + 1, "Default: 25% again, one write");
    assert.deepEqual(W.lit(), ["settings-preset-default"]);
    await W.click("settings-preset-default");
    assert.equal(writes(), n + 1, "picked again: nothing written");
    noErrors(w);
  }
  pass(`(FD) a trail's brightness in order: at 25% a trail of 8 files 1, 0.75, 0.5625 ... 0.178 exactly, a stretch a piece, the step at its file, a long newest jump full; 0% one piece; 50% down to the floor, its stretches sharing one piece; dots by stretch; the focus and an ended comet multiply; a round join at every file where pieces meet at an angle (no notch at ${seen} points round 48 bends), ${CM.THIN_W} px on screen at every zoom, in the newer piece's brightness, kept with it; a fade change reuses the kept paths; a bad comet.fade 25%; the Trail fade row after Trail style, 0 to 50% in 5% steps, one write a change; every preset 25%, another fade custom`);
}

// ---- (W1) follow's slide by comet (the owner: "when I move on the grid the wires don't disconnect and connect but when
// ---- focus is on it disconnects and connect why?"): follow's and a row's place glide by comet's own steps, a step a
// ---- frame on the spring's curve (critically damped, 350 ms), the layer, the Inspector's lines and a row's names drawn
// ---- at the view at each step, ending exactly on the target; a new target mid-glide keeps the place and the speed; the
// ---- owner's wheel stops it where it is; no timer once it ends; off screen it jumps to its end ----
{
  let seq = FAM.seq;
  const series = (edit = () => {}) => { const p = JSON.parse(JSON.stringify(FAM)); p.seq = ++seq; edit(p, n => p.procs.find(x => x.name === n)); return p; };
  const busier = (pr, n) => { pr.last30.read[pr.last30.read.length - 1] = n; };
  const w = await world({ pics: [series((_p, P) => busier(P("cargo"), 40))] });
  await w.frame(600);
  const m = w.monitor(), cv = m.canvas, ev = f => S.call(w.root, "event", f), EDGE = w.mod.look.EDGE, GAP = w.mod.look.GAP;
  const push = async edit => { w.core.push(series((p, P) => { busier(P("cargo"), 40); edit?.(p, P); })); await w.frame(); };
  const cargo = () => m.L.circles.find(c => c.pr?.name === "cargo"), W = () => cv.free().w;
  const put = fx => ev(cx => { const c = cargo(); cv.set({ x: c.x - fx * W() / cv.v.z, y: c.y - 0.5 * cv.h / cv.v.z, z: cv.v.z }, cx, true); });
  // (Herdr's spring for FOLLOW_SPRING, response 350 ms, damping 1: x(t) = to + (d + (u + w d) t) e^(-w t), w = 2 pi / 350.)
  const w0 = 2 * Math.PI / 350, at = (s, u, to, t) => to + ((s - to) + (u + w0 * (s - to)) * t) * Math.exp(-w0 * t);
  const d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), layer = () => w.byId("map-world");
  // (The glide's timers waiting in the stub: the ones that would step it.)
  const timers = () => w.h.timers.filter(t => !t.cancelled && String(t.fn).includes("glideStep")).length;
  let calls = 0;
  const step0 = cv.glideStep;
  assert(typeof step0 === "function", "the canvas steps a glide itself (glideStep)");
  cv.glideStep = function (cx) { calls++; return step0.call(this, cx); };
  await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
  await w.frame(700);
  const CARGO = cargo().id;
  assert(cv.followOn && cv.aim === CARGO, "(following cargo)");
  // (A comet-list row under the pointer: its process's names in the lines' layer, as the lines are.)
  const row = m.D.procs.find(p => p.id === CARGO);
  assert(row, "(cargo's row in the Inspector's list)");
  await w.hover(`insp-proc:${CARGO}`);
  assert(m.rowNamesDrawn?.placed.length >= 1, "(cargo's names drawn while its row is under the pointer)");
  // A follow move: cargo put at 90% across, a picture: the view glides back, from where it is, at rest. (The picture
  // at once: a fade's relayout would chase first.)
  put(0.9);
  const s0 = { ...cv.v };
  await push();
  assert(cv.glide && cv.v.x === s0.x && cv.v.y === s0.y, "a picture with cargo off the middle: the view glides, from where it is (nothing moved at once)");
  const to = { ...cv.goal() }, t0 = cv.glide.at, c = cargo(), z = cv.v.z;
  assert(near((c.x - to.x) * z, W() / 2, 0.5) && near((c.y - to.y) * z, cv.h / 2, 0.5), "toward cargo in the middle");
  assert(!w.byId("map-world").ops.some(o => o[0] === "spring"), "no spring on the map's layer");
  const head = v => ({ x: (c.x - v.x) * z, y: (c.y - v.y) * z });
  const edge = (c.r ?? 8 * U) * w.mod.draw.headQ(c.r ?? 8 * U, Math.max(z, w.mod.canvas.KMIN)) + 2 * U;
  // (A row's name's place in the layer: its pill's left less the layer's, the same at every step but where the room's
  // edge holds it; at the end, at rest, as drawn without a glide.)
  const rel = () => new Map((m.rowNamesDrawn?.placed ?? []).filter(p => p.x > EDGE + 4.01 && p.x + p.w < EDGE + cv.w - 4.01).map(p => [p.id, { x: p.x - EDGE - opv(layer(), "left"), y: p.y - GAP - opv(layer(), "top") }]));
  const frames = [];
  for (let i = 0; i < 80 && cv.glide; i++) {
    await w.frame(16);
    const v = { ...cv.v }, line = m.linesDrawn?.find(l => l.id === CARGO), L = layer();
    frames.push({ v, t: cv.glide ? cv.glide.at - t0 : null, line: line && { ...line.e }, rel: rel(), spring: L.ops.some(o => o[0] === "spring"), left: opv(L, "left"), top: opv(L, "top") });
  }
  assert(!cv.glide && cv.v.x === to.x && cv.v.y === to.y, `it ends exactly on its target (${JSON.stringify(cv.v)} for ${JSON.stringify(to)})`);
  const mid = frames.filter(f => f.t !== null);
  assert(mid.length >= 20 && mid.length <= 40 && frames.length <= mid.length + 1, `a step a frame: ${mid.length} steps, one in each 16 ms frame, the last on the target (${frames.length} frames)`);
  // (Each frame's view a step on from the last one's: none skipped.)
  assert(frames.every((f, i) => i === 0 ? d(f.v, s0) > 0 : d(f.v, frames[i - 1].v) > 0), `every frame drew a new step (${frames.filter((f, i) => i > 0 && d(f.v, frames[i - 1].v) === 0).length} frames without one)`);
  for (const f of mid) assert(near(f.v.x, at(s0.x, 0, to.x, f.t), 1e-6) && near(f.v.y, at(s0.y, 0, to.y, f.t), 1e-6), `${f.t} ms in: on the spring's curve (${f.v.x} for ${at(s0.x, 0, to.x, f.t)})`);
  for (const f of frames) assert(!f.spring && near(f.left, -f.v.x * z, 1e-6) && near(f.top, -f.v.y * z, 1e-6), `${f.t} ms in: the layer drawn at the view, no spring`);
  // The lines' ends on the heads at three steps well into the glide (the head's place on screen: the layer's as drawn).
  const three = [mid[2], mid[Math.floor(mid.length / 3)], mid[Math.floor(mid.length / 2)]];
  for (const f of three) {
    assert(d(head(f.v), head(s0)) > 20 && d(head(f.v), head(to)) > 5, `(${f.t} ms in: between the start and the end, ${d(head(f.v), head(s0)).toFixed(1)} px from the start)`);
    assert(f.line && near(d(f.line, head(f.v)), edge, 0.5), `${f.t} ms in: cargo's line ends on its head (${f.line && d(f.line, head(f.v)).toFixed(2)} px from it, its edge ${edge.toFixed(2)})`);
  }
  // A row's names likewise: each pill's place in the layer as at rest.
  const end = rel();
  assert(end.size >= 1, `(a name away from the room's edges: ${end.size})`);
  let named = 0;
  for (const f of three) for (const [id, p] of f.rel) { const q = end.get(id); if (!q) continue; named++; assert(near(p.x, q.x, 0.5) && near(p.y, q.y, 0.5), `${f.t} ms in: ${id}'s name on its box (${(p.x - q.x).toFixed(2)} px off)`); }
  assert(named >= 3, `(names checked at the three steps: ${named})`);
  // No timer once it ends: no step comes.
  const n0 = calls;
  await w.frame(16); await w.frame(500);
  assert(calls === n0 && !cv.gliding && timers() === 0, `no timer once it ends (${calls - n0} steps after it, ${timers()} waiting)`);
  // A new target mid-glide keeps the place and the speed: no jump.
  put(0.9);
  await push();
  for (let i = 0; i < 6; i++) await w.frame(16);
  assert(cv.glide, "(gliding again)");
  const g0 = { v: { ...cv.v }, u: { ...cv.glide.u }, at: cv.glide.at }, to2 = { x: cv.goal().x, y: cv.goal().y - 200 / z, z };
  assert.equal(timers(), 1, "(one timer for its next step)");
  ev(cx => cv.set(to2, cx));
  assert.equal(timers(), 1, "a new target: still one timer for the next step");
  assert(cv.glide && cv.v.x === g0.v.x && cv.v.y === g0.v.y && cv.glide.u.x === g0.u.x && cv.glide.u.y === g0.u.y && cv.goal().y === to2.y, "a new target mid-glide: the place and the speed kept");
  await w.frame(16);
  const t1 = cv.glide.at - g0.at;
  assert(t1 > 0 && near(cv.v.x, at(g0.v.x, g0.u.x, to2.x, t1), 1e-6) && near(cv.v.y, at(g0.v.y, g0.u.y, to2.y, t1), 1e-6), `the next step on the new curve from that place and speed (${cv.v.y} for ${at(g0.v.y, g0.u.y, to2.y, t1)})`);
  for (let i = 0; i < 80 && cv.glide; i++) await w.frame(16);
  assert(!cv.glide && cv.v.x === to2.x && cv.v.y === to2.y, "and it ends on the new target");
  // The owner's wheel stops it at once, where it is; the step goes from there.
  put(0.9);
  await push();
  for (let i = 0; i < 6; i++) await w.frame(16);
  assert(cv.glide, "(gliding again)");
  const vb = { ...cv.v };
  await wheelAt(w, { x: 300, y: 200 }, { x: 0, y: -40 });
  assert(!cv.glide && !cv.gliding && timers() === 0 && !cv.followOn && cv.v.x === vb.x && cv.v.y === vb.y, "the owner's scroll: the glide stops at once, where it is, its timer cancelled");
  // (Its step applied at the frame's end, LAG's pace.)
  await w.frame(16);
  assert(!cv.glide && !cv.followOn && near(cv.v.x, vb.x, 1e-9) && near(cv.v.y, vb.y + 40 / (m.zoom || 1) / z, 1e-9), `the owner's scroll: the glide stops where it is, the scroll's step from there (${cv.v.y - vb.y})`);
  const n1 = calls, vs = { ...cv.v };
  await w.frame(600);
  assert(calls === n1 && cv.v.x === vs.x && cv.v.y === vs.y, "and nothing more moves it");
  // Off screen: a glide jumps to its end, and no timer after.
  await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
  await w.frame(700);
  put(0.9);
  await push();
  await w.frame(16); await w.frame(16);
  assert(cv.glide, "(gliding again)");
  const to3 = { ...cv.goal() }, off = m.offScreen;
  m.offScreen = () => true;
  await w.frame(40);
  const n2 = calls;
  assert(!cv.glide && cv.v.x === to3.x && cv.v.y === to3.y && timers() === 0, "off screen: at its end at once");
  await w.frame(500);
  assert(calls === n2, "and no timer after");
  // And a glide that starts off screen: the view put there at once.
  put(0.9);
  await push();
  assert(!cv.glide && near((cargo().x - cv.v.x) * z, W() / 2, 0.5), "a move off screen: at once, no glide");
  m.offScreen = off;
  // A pinch stops it at once too; F (follow off) stops it where it is; closing ends it; a drag started during a glide
  // moves the map from where the glide got to.
  const again = async () => { put(0.9); await push(); await w.frame(16); await w.frame(16); assert(cv.glide, "(gliding again)"); };
  await again();
  await onCanvas(w, "on_pinch", { x: 300, y: 200 }, { delta: 0.2, touch_phase: "moved" });
  assert(!cv.glide && timers() === 0, "a pinch: the glide stops at once");
  await w.frame(600);
  await again();
  const vf = { ...cv.v };
  await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
  await w.frame(16);
  assert(!cv.followOn && !cv.glide && cv.v.x === vf.x && cv.v.y === vf.y, "F, follow off: the glide stops where it is");
  await w.frame(600);
  assert(cv.v.x === vf.x && cv.v.y === vf.y, "(and stays)");
  await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
  await w.frame(700);
  await again();
  m.closed = true;
  const n3 = calls;
  await w.frame(40);
  assert(!cv.glide && calls <= n3 + 1 && timers() === 0, "closed: the glide ends, no timer");
  m.closed = false;
  await again();
  const p0 = { x: 400, y: 300 }, vp = { ...cv.v };
  w.bubble(w.canvasNode(), "on_mouse_down:left", { button: "left", click_count: 1, ...w.canvasEvent(p0) });
  await w.frame(16); await w.frame(16); await w.frame(16);
  const vd = { ...cv.v };
  assert(d(vd, vp) > 0, "(the glide goes on while the button is only pressed)");
  const ev2 = { ...w.canvasEvent({ x: p0.x + 30, y: p0.y }), pressed_button: "left" };
  w.fire(w.canvasNode(), "on_window_mouse_move", ev2); w.fire(w.canvasNode(), "on_mouse_move", ev2);
  assert(!cv.glide && near(cv.v.x, vd.x - 30 / (m.zoom || 1) / cv.v.z, 1e-6) && near(cv.v.y, vd.y, 1e-6), `a drag started during a glide: from where the glide got to (${(cv.v.x - vd.x).toFixed(2)})`);
  w.fire(w.canvasNode(), "on_window_mouse_up:left", { button: "left", click_count: 1, ...w.canvasEvent({ x: p0.x + 30, y: p0.y }) });
  w.fire(w.canvasNode(), "on_click", { click_count: 1, modifiers: {} });
  await w.frame(600);
  await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
  await w.frame(700);
  // A zoom while following doesn't glide: + zooms at once, a glide going on let go.
  put(0.9);
  await push();
  await w.frame(16); await w.frame(16);
  assert(cv.glide, "(gliding again)");
  const zb = cv.v.z;
  await w.key("=");
  assert(cv.followOn && cv.v.z > zb * 1.2 && !cv.glide && timers() === 0, `+ while following: zoomed at once (${zb} -> ${cv.v.z}), no glide`);
  await w.hover(`insp-proc:${CARGO}`, false);
  noErrors(w);
  pass(`(W1) follow's slide by comet: a follow move glides the view by comet's own steps (${mid.length} steps of 16 ms for ${d(head(s0), head(to)).toFixed(0)} px), each on the spring's curve (350 ms, critically damped) and the last exactly on the target, no spring on the layer; the layer, the Inspector's lines and a row's names drawn at the view at each step (the lines' ends on the heads, the names on their boxes, within 0.5 px); a new target mid-glide keeps the place and the speed (one timer still); the owner's scroll stops it where it is (its timer cancelled); no timer once it ends; off screen it jumps to its end; a zoom while following is at once`);
}

// ---- (U2) every comet in a list that scrolls (the owner, Dec 10 2026: "The comets panel is not showing all processes in
// ---- a scrollable windows instead says 10+ more. why?"): the space's comet list holds every comet in a part that scrolls
// ---- by itself (the wheel or the trackpad over it), only the rows near the view built; the lines from the rows in view;
// ---- the scroll kept while the list changes (the top row stays put), back at the top for another space ----
{
  const B = big({ circles: 300 }), ONE = riftSpace({ id: B.space.id, name: "space", folder: B.space.folder }), TWO = riftSpace({ id: "spO", name: "other", active: false, folder: "/Users/owner/other" });
  const w = await world({ spaces: [ONE, TWO], pics: [B], claim: false });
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
  const v0 = { ...m.canvas.v }, met = new Set(built());
  await wheel(-300);
  assert(near(m.D.list.top, 300, 1e-9) && JSON.stringify(m.canvas.v) === JSON.stringify(v0), `the wheel down: 300 px down the list, the map still (${m.D.list.top})`);
  // Every comet reachable by scrolling: each one built at some scroll, the last in view at the end.
  for (const id of built()) met.add(id);
  for (let k = 0; k < 60 && m.D.list.top < Dr.listTopMost(300, m.D.list.h); k++) { await wheel(-400); for (const id of built()) met.add(id); assert(built().length <= most, `never more than a screen built (${built().length})`); }
  assert(met.size === 300 && inView().some(([, i]) => i === 299), `every comet reached by scrolling (${met.size}), the last in view at the end`);
  await wheel(-400);
  assert(near(m.D.list.top, Dr.listTopMost(300, m.D.list.h), 1e-9), "no further than the end");
  // The lines from the rows in view only, from where those rows are now.
  await wheel(4000 * 3);
  await wheel(-1234);
  const W = m.D.list, ix = m.panelAt().x;
  const want = inView().filter(([p]) => m.L.circles.some(c => c.id === p.id)).map(([p]) => p.id);
  assert(W.top > 0 && m.linesDrawn && JSON.stringify(m.linesDrawn.map(l => l.id)) === JSON.stringify(want), `after a scroll the lines from the rows in view (${m.linesDrawn?.length} of ${want.length})`);
  for (const l of m.linesDrawn) { const i = m.D.procs.findIndex(p => p.id === l.id); assert(near(l.s.y, oy + Dr.listRowY(i) - W.top, 1e-9) && l.s.x > ix, `${l.id}: from its row's dot as it sits now`); }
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
  assert(m.listHot() === String(hp.id) && m.linesDrawn.find(l => l.id === hp.id)?.w === w.mod.main.LINE_HOT_W, "a row in view: its comet lit, its line the bright one");
  await wheel(-2000);
  assert(!built().includes(hp.id) && m.listHot() === null, "scrolled away: the row's hover ends with it");
  // A comet coming in above: the rows in view stay where they are (the top row kept).
  await wheel(2000);
  const top0 = m.D.list.top, ids0 = inView().map(([p]) => p.id), first = B.procs[1];
  const B2 = JSON.parse(JSON.stringify(B));
  B2.seq += 1; B2.at += 1000;
  B2.procs.unshift({ ...JSON.parse(JSON.stringify(first)), id: `9999@${B.at - 30000}`, pid: 9999, started: B.at - 30000, running: true, ended: null });
  w.core.push(B2);
  await w.frame(); await w.frame(20);
  assert.equal(m.D.procs.length, 301, "the new comet listed");
  assert(m.D.procs[0].id === `9999@${B.at - 30000}` && near(m.D.list.top, top0 + STEP, 1e-9) && JSON.stringify(inView().map(([p]) => p.id)) === JSON.stringify(ids0), `a comet coming in above: the rows in view kept (${top0} -> ${m.D.list.top})`);
  // At the very top the list stays at the top: the new one shows.
  await wheel(100000);
  const B3 = JSON.parse(JSON.stringify(B2));
  B3.seq += 1; B3.at += 1000;
  B3.procs.unshift({ ...JSON.parse(JSON.stringify(first)), id: `9998@${B.at - 40000}`, pid: 9998, started: B.at - 40000, running: true, ended: null });
  w.core.push(B3);
  await w.frame(); await w.frame(20);
  assert(m.D.list.top === 0 && built()[0] === `9998@${B.at - 40000}`, "at the top: the new comet shows at the top");
  // Another space: its list from the top.
  await wheel(-900);
  assert(m.D.list.top > 0, "scrolled");
  S.setShared("comet.mark", { space: TWO.id, at: 7 });
  for (let k = 0; k < 4; k++) await w.frame(20);
  assert(m.space.id === TWO.id && m.D?.kind === "space" && m.D.list.top === 0, `another space: its list from the top (${m.space?.id}, ${m.D?.list?.top})`);
  noErrors(w);
  assert.deepEqual(plainHovers(w.tree()), [], "every hovered part has an id");
  pass("(U2) every comet in a list that scrolls: 300 comets all listed (no \"+N more\"), the wheel over the list scrolls it (the map stays), only about a screen of rows built at any scroll, every comet reached, no further than the end; the lines from the rows in view only, from where they sit; a row's hover in view, ended when it's scrolled away; a comet coming in above keeps the rows in view (at the top the new one shows); another space starts at the top; its words on the hint line");
}

// ---- (U2) a HEAP row let go on a comet pane (the owner: "I can drag a process from the heap and put it on a open comet ui
// ---- on a pane or the icon"): while RAM's side column drags a HEAP row (shared ram.track.drag {at, space, terminal,
// ---- label}) a docked comet pane follows the window's moves; over it (the whole pane) an amber outline round its map and
// ---- the hint line's words; a release over it writes comet.track (the pane pointed at the terminal's space first when
// ---- it shows another); nothing on a release elsewhere, nothing once RAM cleared it, the keyboard never taken ----
{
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
  assert(Z.space?.id === "spA" && (w.h.shared.get("comet.track") ?? null) === null && text(S.tree(pz).all.find(n => S.idOf(n) === "hint-text")).includes("doesn't know its own pane"), "no record: nothing tracked, and said");
  noErrors(w);
  pass("(U2) a HEAP row let go on a comet pane: the pane follows the window's moves only while RAM's ram.track.drag lasts (120 s at most); over it (anywhere in the pane) an amber outline round its map and \"Let go to track <label> in comet\"; a release over it writes comet.track (another space's: the pane pointed there first, the mark kept), its chip shows; nothing on a release elsewhere, after a move without the button, or once RAM cleared the drag; the keyboard never taken");
}

// ---- (H2) held while pointed at (the owner, Dec 10 2026, trying the live ticks: "when I'm hovering on a row that row
// ---- should wait till I let go of the hover. The health can still drop but as long as my mouse is on that it [shouldn't]
// ---- go away"): a box at 0 ticks stays on the map while the pointer is on an Inspector row naming it or on the box
// ---- itself, its meter 0 and its hint saying so; its ticks fall as ever; the pointer gone, it goes within a second; fed
// ---- meanwhile it lives on; no layout for a move of the pointer, nothing shared written ----
{
  const V = w0 => w0.mod.view;
  // The rule itself (view.js): a box named and drawn at the last set stays at 0 ticks; one already gone doesn't come back.
  {
    const w = await world({ pics: [CAT] });
    await w.frame();
    const v = V(w), T0 = 1_000_000_000, T = { tick_s: 1 };
    const P = (at, seq, files, procs = []) => ({ at, seq, space: { id: "s1", name: "s1", folder: "/x" }, files, outside: [], procs, alerts: [] });
    const F1 = (path, n, last, id = "a") => ({ path, did: "read", last, who: [[id, "read", n, last]] });
    const pr = { id: "a", name: "cat", files: [["x", 1, T0], ["src/a/y", 1, T0]] };
    const files = [F1("x", 1, T0), F1("z", 1, T0), { path: "src", folder: true }, { path: "src/a", folder: true }, F1("src/a/y", 1, T0), F1("w", 1, T0)];
    const p = P(T0, 1, files, [pr]), H = new v.Health(), at = (t, point) => v.visibleSet(p, { now: t, ticks: T, health: H, point });
    at(T0 + 59000, { procs: ["a"] });
    const s = at(T0 + 61000, { procs: ["a"] });
    assert(s.boxes.has("x") && s.boxes.has("src/a/y") && !s.ticks.has("x") && s.held.has("x") && s.held.has("src/a/y"), "dead under a comet's row: its boxes stay, held at 0 ticks");
    assert(!s.boxes.has("z") && !s.held.has("z"), "a box the row doesn't name dies on time");
    assert.equal(H.level("x", T0 + 61000, 1), 0, "its ticks fell as ever: 0");
    assert(!s.decaying, "nothing held at 0 is still decaying");
    const s2 = at(T0 + 62000, null);
    assert(!s2.boxes.has("x") && !s2.held.size, "the pointer gone: the next set leaves it out");
    const s3 = at(T0 + 63000, { procs: ["a"] });
    assert(!s3.boxes.has("x") && !s3.held.size, "back on the row: a box already gone doesn't come back");
    // A box on the map named by its path, a folder by every box in it; the whole space holds nothing (it keeps every box).
    const H2 = new v.Health(), b = (t, point, whole = false) => v.visibleSet(p, { now: t, ticks: T, health: H2, point, whole });
    b(T0 + 59000, { paths: ["w"], under: ["src"] });
    const s4 = b(T0 + 61000, { paths: ["w"], under: ["src"] });
    assert(s4.held.has("w") && s4.held.has("src/a/y") && !s4.boxes.has("x") && !s4.boxes.has("z"), "a box on the map and a folder's boxes held; the rest die");
    assert(!b(T0 + 62000, { paths: ["w"] }, true).held.size, "the whole space: none held (every box stays, dimmed)");
    // From the whole space back to the touched view, pointed at: the dead ones go with the switch (none held).
    const s6 = b(T0 + 63000, { paths: ["w"], under: ["src"] });
    assert(!s6.held.size && !s6.boxes.has("w") && !s6.boxes.has("src/a/y"), "from the whole space to the touched view: the dead ones go, none held");
    // A folded folder held by a file in it, its meter 0, its words.
    const H3 = new v.Health();
    v.visibleSet(p, { now: T0 + 59000, ticks: T, health: H3, point: { procs: ["a"] } });
    const s5 = v.visibleSet(p, { now: T0 + 61000, ticks: T, health: H3, point: { procs: ["a"] } });
    const L = w.mod.layout.layout(p, { width: 1400, now: T0 + 61000, nest: 1, visible: s5 }), f = L.cards.find(c => c.path === "src/a");
    assert(f?.kind === "folded" && f.ticks === 0 && f.bar === 0 && f.held, `folded src/a held at 0 ticks by its file (${f?.kind} ${f?.ticks} ${f?.held})`);
    const xb = L.boxes.find(q => q.path === "x");
    assert(xb && xb.ticks === 0 && xb.bar === 0 && xb.held, "a held box: its meter 0");
    assert(w.mod.words.hintFor(xb, p, T0 + 61000).text.includes("0 ticks left \u00b7 stays while you point at it"), `its words (${w.mod.words.hintFor(xb, p, T0 + 61000).text})`);
    assert(!L.boxes.find(q => q.path === "w"), "a box not named: gone");
    noErrors(w);
  }
  // In the monitor: a comet's row, a picked comet's file row, the box itself. (Every process running: their rows stay.)
  const LIVE = JSON.parse(JSON.stringify(CAT));
  for (const q of LIVE.procs) { q.running = true; delete q.ended; }
  const w = await world({ pics: [LIVE], shared: { "comet.ticks": { tick_s: 0.25 } }, claim: false, whole: false }), m = w.monitor();
  await w.frame();
  const run = f => { S.call(w.root, "event", f); return w.frame(); };
  let lays = 0;
  const lay0 = m.canvas.lay.bind(m.canvas);
  m.canvas.lay = (...a) => { lays++; return lay0(...a); };
  const writes = () => (w.h.sharedWrites ?? []).length;
  const ats = () => new Set(m.pic.procs.map(q => q.at).filter(Boolean));
  const tk = path => m.filters.last.ticks.get(path) ?? 0;
  const boxAt = path => m.L.byPath.get(path), spotted = id => { try { return Boolean(w.spot(id)); } catch { return false; } };
  // A comet-list row whose process touched a file box on the map (in view) no comet sits on; another box it doesn't name.
  const rows = m.D.procs.slice(0, m.D.max);
  let row = null, X = null;
  for (const r of rows) {
    const pr = m.pic.procs.find(q => q.id === r.id);
    if (!pr?.running) continue;
    const xs = (pr?.files ?? []).map(f => f[0]).filter(p => boxAt(p)?.kind === "file" && !ats().has(p) && tk(p) > 0 && spotted(boxAt(p).id)).sort((a, b) => tk(a) - tk(b));
    if (xs.length && (!X || tk(xs[0]) < tk(X))) { row = r; X = xs[0]; }
  }
  assert(row && X, "(a comet row naming a file box on the map)");
  const names = V(w).pointedAt(m.pic, { procs: [row.id] });
  const Y = [...m.L.boxes, ...m.L.oboxes].filter(q => q.did && !names(q.path) && !ats().has(q.path) && tk(q.path) > 0 && !q.sensitive).map(q => q.path).sort((a, b) => tk(a) - tk(b))[0];
  assert(Y, "(a box the row doesn't name)");
  const x0 = tk(X);
  await w.moveTo([`insp-proc:${row.id}`]);
  // Half way: its ticks still fall.
  await w.frame(Math.floor(x0 / 2) * 250);
  assert(tk(X) > 0 && tk(X) < x0, `under the row its ticks fall as ever (${x0} -> ${tk(X)})`);
  await w.frame(Math.max(x0, tk(Y)) * 250 + 1500);
  assert(boxAt(X) && boxAt(X).ticks === 0 && boxAt(X).bar === 0 && boxAt(X).held && m.filters.last.held.has(X), `${X} at 0 ticks stays while its comet's row is under the pointer, its meter 0`);
  assert(!boxAt(Y), `${Y}, not named, died on time`);
  // (The warm loop held off from here, so every layout counted is the pointer's.)
  const warm0 = m.warm;
  m.warm = () => false;
  await w.frame(1100);
  assert(boxAt(X)?.held, `(the warm loop off: ${X} held at 0)`);
  const w0 = writes();
  // A layout in the frame between the pointer leaving the row and the canvas finding the box under it (canvas.js pace)
  // keeps it: a part just left still names for LET_GO_MS.
  await w.hover(`insp-proc:${row.id}`, false);
  await run(cx => { m.relayout(); m.refresh({ map: true }, cx); });
  assert(boxAt(X)?.held, `${X}: a layout just after the pointer left the row keeps it (a part just left names for ${w.mod.main.LET_GO_MS} ms)`);
  // Onto the box itself (from the row: both name it): it stays (the row's other held boxes, if any, go: one layout at
  // most); its hint says so.
  const l1 = lays, others = [...m.filters.last.held].filter(p => p !== X).length;
  await w.moveTo([boxAt(X).id]);
  await w.frame(400);
  assert(boxAt(X)?.held && lays - l1 === (others ? 1 : 0) && [...m.filters.last.held].join() === X, `on the box itself it stays, the row's ${others} others gone in ${lays - l1} layout`);
  assert(text(w.byId("hint-text")).includes("0 ticks left \u00b7 stays while you point at it"), `its hint (${text(w.byId("hint-text"))})`);
  // Back and forth between the row and the box, and across the top bar: nothing laid out.
  const l2 = lays;
  for (let i = 0; i < 3; i++) { await w.moveTo([`insp-proc:${row.id}`]); await w.frame(30); await w.moveTo([boxAt(X).id]); await w.frame(30); }
  await w.frame(400);
  assert.equal(lays, l2, "moves among what names it: no layout");
  // The pointer gone: within a second, gone.
  const l4 = lays;
  await w.moveTo([]);
  await w.frame(1000);
  assert(!boxAt(X) && !m.filters.last.held.size, `${X}: the pointer gone, gone within a second`);
  assert.equal(lays - l4, 1, "one layout for it");
  m.warm = warm0;
  assert.equal(writes(), w0, "nothing shared written");
  // Nothing held: moves lay nothing out.
  const l3 = lays;
  for (const r of rows.slice(0, 4)) { await w.moveTo([`insp-proc:${r.id}`]); await w.frame(30); }
  await w.moveTo([]); await w.frame(30);
  assert.equal(lays, l3, "nothing held: a move of the pointer lays nothing out");
  noErrors(w);
  // A picked comet's file row; fed meanwhile, it lives on with its ticks.
  {
    const w = await world({ pics: [LIVE], shared: { "comet.ticks": { tick_s: 0.25 } }, claim: false, whole: false }), m = w.monitor();
    await w.frame();
    const run = f => { S.call(w.root, "event", f); return w.frame(); };
    const tk = path => m.filters.last.ticks.get(path) ?? 0, boxAt = path => m.L.byPath.get(path);
    const ats = new Set(m.pic.procs.map(q => q.at).filter(Boolean));
    let pick = null, Z = null;
    for (const pr of m.pic.procs) {
      const zs = (pr.files ?? []).map(f => f[0]).filter(p => boxAt(p)?.kind === "file" && !ats.has(p) && tk(p) > 0).sort((a, b) => tk(a) - tk(b));
      if (zs.length && (!Z || tk(zs[0]) < tk(Z))) { pick = pr; Z = zs[0]; }
    }
    await run(cx => m.select(`circle:${pick.id}`, cx));
    assert(w.byId(`insp-file:${Z}`), `(${pick.name}'s file row for ${Z})`);
    await w.moveTo([`insp-file:${Z}`]);
    await w.frame(tk(Z) * 250 + 1500);
    assert(boxAt(Z)?.held && boxAt(Z).ticks === 0, `${Z} at 0 stays while the picked comet's file row is under the pointer`);
    // Touched again meanwhile: it lives on its ticks, and the pointer gone it stays.
    const pic = JSON.parse(JSON.stringify(m.pic)), now = m.now();
    pic.at = now; pic.seq = (pic.seq ?? 0) + 1;
    const e = pic.files.find(f => f.path === Z) ?? pic.outside.find(f => f.path === Z);
    e.last = now; e.who[0][2] += 1; e.who[0][3] = now;
    await run(cx => m.take(pic, cx));
    assert(boxAt(Z) && !boxAt(Z).held && boxAt(Z).ticks === 60, `fed meanwhile: it lives on its ticks (${boxAt(Z)?.ticks})`);
    await w.moveTo([]);
    await w.frame(1000);
    assert(boxAt(Z) && boxAt(Z).ticks > 0, "the pointer gone: still there on its ticks");
    noErrors(w);
  }
  pass("(H2) held while pointed at: a box at 0 ticks stays on the map while the pointer is on its comet's row, a picked comet's file row or the box itself (a folded folder by a file in it), its meter 0 and its hint \"0 ticks left \u00b7 stays while you point at it\"; its ticks fall as ever, a box not named dies on time; the pointer gone it goes within a second, and doesn't come back for it; fed meanwhile it lives on its ticks; no layout for a move of the pointer, nothing shared written");
}

// ---- (P1) a busy map's names laid out near-linearly, every one where it was ----------------------------------------
{
  const C = await import(pathToFileURL(join(MOD, "comets.js")).href), { layout } = await import(pathToFileURL(join(MOD, "layout.js")).href), AT_P1 = big().at;
  // The names' places as main 8f575b5 worked them out (each name weighed against every head and every name placed
  // before it: a cost growing with the square of the comets), copied here whole to compare with: its sides, its order
  // of sides, its overlap and its loop.
  const ov = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const oldSides = (dir, rest) => {
    if (rest || !dir) return ["r", "a", "b", "ar", "br", "al", "bl", "l"];
    const [dx, dy] = dir;
    if (Math.abs(dx) >= Math.abs(dy)) { const f = dx > 0 ? "r" : "l"; return [f, "a", "b", "a" + f, "b" + f, f === "l" ? "ar" : "al", f === "l" ? "br" : "bl", f === "r" ? "l" : "r"]; }
    const f = dy > 0 ? "b" : "a";
    return [f, "r", "l", f + "r", f + "l", f === "b" ? "ar" : "br", f === "b" ? "al" : "bl", f === "b" ? "a" : "b"];
  };
  const oldPlace = (x, y, r, w, h, sides, blocked, bounds) => {
    const g = r + 6 * U;
    const at = { r: [x + g, y - h / 2], l: [x - g - w, y - h / 2], a: [x - w / 2, y - g - h + 2 * U], b: [x - w / 2, y + g - 2 * U],
      ar: [x + r * 0.6, y - r * 0.6 - h - 4 * U], al: [x - r * 0.6 - w, y - r * 0.6 - h - 4 * U], br: [x + r * 0.6, y + r * 0.6 + 4 * U], bl: [x - r * 0.6 - w, y + r * 0.6 + 4 * U] };
    let best = null;
    sides.forEach((side, rank) => {
      const [px, py] = at[side], box = { x: px, y: py, w, h };
      let cost = rank * 0.5;
      if (bounds && (px < bounds.x0 || py < bounds.y0 || px + w > bounds.x1 || py + h > bounds.y1)) cost += 1e6;
      for (const b of blocked) cost += ov(box, b);
      if (!best || cost < best.cost) best = { cost, rank, side, ...box };
    });
    return best;
  };
  const oldNames = L => {
    const list = L.circles, out = new Map(), bounds = { x0: 0, y0: 0, x1: Math.max(L.w, 1), y1: Math.max(L.h, 1) };
    const blocked = list.map(c => ({ x: c.x - c.r - 3 * U, y: c.y - c.r - 3 * U, w: 2 * c.r + 6 * U, h: 2 * c.r + 6 * U }));
    for (const c of [...list].sort((a, b) => a.gen - b.gen)) {
      const { w, h } = c.name, mine = blocked.filter(b => !(Math.abs(b.x + b.w / 2 - c.x) < 0.01 && Math.abs(b.y + b.h / 2 - c.y) < 0.01));
      const at = oldPlace(c.x, c.y, c.r, w, h, oldSides(c.dir, c.rest), mine, bounds);
      out.set(c, at);
      if (c.tag !== false) blocked.push({ x: at.x - 2 * U, y: at.y - 2 * U, w: w + 4 * U, h: h + 4 * U });
    }
    return out;
  };
  const oldArc = (L, c) => {
    const k = L.circles.filter(x => x.up === c.up).indexOf(c), b = k % 2 ? -0.16 : 0.16, p = c.arc.p, q = c.arc.q;
    return { k, x: (p.x + q.x) / 2 - (q.y - p.y) * b, y: (p.y + q.y) / 2 + (q.x - p.x) * b };
  };
  const dir = join(REPO, "tests", "mod", "pictures"), pics = readdirSync(dir).filter(f => f.endsWith(".json")).map(f => [f.replace(".json", ""), JSON.parse(readFileSync(join(dir, f), "utf8"))]);
  for (const n of [50, 250, 500]) pics.push([`big(${n})`, big({ circles: n })], [`crowded(${n})`, big({ circles: n, folders: 1, per: 12, top: 3 })]);
  let names = 0, pushed = 0, arcs = 0, odd = 0;
  for (const [what, pic] of pics) for (const width of [1200, 2400]) for (const off of width === 1200 ? [[], ["sizes"]] : [[]]) {
    const L = layout(JSON.parse(JSON.stringify(pic)), { width, now: pic.at, root: "", nest: 3, stripW: width, strip: true, tries: tryOf(off) }), old = oldNames(L);
    for (const c of L.circles) {
      const o = old.get(c);
      assert(Object.is(c.name.x, o.x) && Object.is(c.name.y, o.y) && c.name.side === o.side,
        `${what} at ${width}${off.length ? " " + off : ""}: ${c.id}'s name ${c.name.side} (${c.name.x}, ${c.name.y}), as before ${o.side} (${o.x}, ${o.y})`);
      names++;
      if (o.cost > o.rank * 0.5) pushed++;
      if (c.arc) {
        const a = oldArc(L, c);
        assert(Object.is(c.arc.c.x, a.x) && Object.is(c.arc.c.y, a.y), `${what}: ${c.id}'s launch arc bows as before (its ${a.k}th sibling)`);
        arcs++;
        if (a.k % 2) odd++;
      }
    }
    // (Near-linear: about 20 rects a name on a busy map, where every head and every name before it was.)
    // (Each name is weighed against its own head at least.)
    if (L.circles.length >= 250) assert(L.looks >= L.circles.length && L.looks <= 100 * L.circles.length, `${what}: ${L.looks} rects weighed for ${L.circles.length} names (old: ${Math.round(1.5 * L.circles.length ** 2)})`);
  }
  // (A head at no plain place (NaN): its rect is near everything, every cost NaN, every name on its first side, as
  // before: Math's path then, not the finite one.)
  {
    const pic = big({ circles: 50, folders: 1, per: 12, top: 3 }), L = layout(pic, { width: 1200, now: pic.at, root: "", nest: 3, stripW: 1200, strip: true });
    L.circles[3].x = NaN;
    C.lay(L, pic);
    const old = oldNames(L);
    for (const c of L.circles) { const o = old.get(c); assert(Object.is(c.name.x, o.x) && Object.is(c.name.y, o.y) && c.name.side === o.side, `a NaN head among them: ${c.id}'s name ${c.name.side}, as before ${o.side}`); }
  }
  assert(pushed >= 500 && arcs >= 20 && odd >= 5, `the pictures put names on others (${pushed} of ${names} pushed off a side or over something) and siblings' arcs bow both ways (${arcs}, ${odd} the other way)`);
  // placeName itself, its finite path and Math's, against the old one: random pills among random rects (seeded), every
  // side's order; with a NaN rect (Math's path only, as lay takes it) as before too.
  let sd = 11;
  const rn = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 400; i++) {
    const x = rn() * 600, y = rn() * 400, r = 5 + rn() * 12, w = 30 + rn() * 170, h = 20 + rn() * 9, sides = oldSides(i % 3 ? [rn() - 0.5, rn() - 0.5] : null, i % 7 === 0);
    const bl = Array.from({ length: 1 + Math.floor(rn() * 30) }, () => ({ x: rn() * 700 - 50, y: rn() * 500 - 50, w: 5 + rn() * 200, h: 5 + rn() * 40 }));
    const bounds = { x0: 0, y0: 0, x1: 640, y1: 440 }, o = oldPlace(x, y, r, w, h, sides, bl, bounds);
    for (const plain of [true, false]) {
      const a = C.placeName(x, y, r, w, h, sides, bl, bounds, plain);
      assert(Object.is(a.x, o.x) && Object.is(a.y, o.y) && a.side === o.side && Object.is(a.cost, o.cost), `placeName (${plain ? "finite" : "Math's"} path): ${a.side} at ${a.cost}, as before ${o.side} at ${o.cost}`);
    }
    if (i % 4 === 0) {
      const nb = [...bl.slice(0, 2), { x: NaN, y: y, w: 10, h: 10 }, ...bl.slice(2)], a = C.placeName(x, y, r, w, h, sides, nb, bounds), on = oldPlace(x, y, r, w, h, sides, nb, bounds);
      assert(a.side === on.side && Object.is(a.x, on.x) && Object.is(a.cost, on.cost), `placeName with a NaN rect: ${a.side}, as before ${on.side}`);
    }
  }
  // The tails' curve (catmull, its lerps written out) as 8f575b5 drew it, bit for bit, through every comet's files above
  // and a few made ones.
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const oldCatmull = (points, n = 10, alpha = 0.5) => {
    const pts = points.filter((p, i) => i === 0 || Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) > 0.5);
    if (pts.length < 2) return pts.map(p => ({ x: p.x, y: p.y }));
    if (pts.length === 2) return Array.from({ length: n + 1 }, (_, k) => lerp(pts[0], pts[1], k / n));
    const P = [lerp(pts[0], pts[1], -1), ...pts, lerp(pts[pts.length - 2], pts[pts.length - 1], 2)], out = [];
    const nxt = (t, a, b) => t + Math.max(1e-3, Math.hypot(b.x - a.x, b.y - a.y)) ** alpha;
    for (let i = 1; i < P.length - 2; i++) {
      const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
      const t0 = 0, t1 = nxt(t0, p0, p1), t2 = nxt(t1, p1, p2), t3 = nxt(t2, p2, p3);
      const m = Math.max(2, Math.min(n, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y) / (14 * U))));
      for (let k = 0; k < m; k++) {
        const t = t1 + (t2 - t1) * k / m;
        const a1 = lerp(p0, p1, (t - t0) / (t1 - t0)), a2 = lerp(p1, p2, (t - t1) / (t2 - t1)), a3 = lerp(p2, p3, (t - t2) / (t3 - t2));
        const b1 = lerp(a1, a2, (t - t0) / (t2 - t0)), b2 = lerp(a2, a3, (t - t1) / (t3 - t1));
        out.push(lerp(b1, b2, (t - t1) / (t2 - t1)));
      }
    }
    out.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
    return out;
  };
  const curves = [[{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 4 }], [{ x: 3, y: 7 }, { x: 903.3, y: -40.1 }, { x: 900, y: 40 }, { x: 13.7, y: 2.2 }, { x: 500, y: 500 }]];
  for (const n of [50, 500]) { const L = layout(big({ circles: n, folders: 1, per: 12, top: 3 }), { width: 1200, now: AT_P1, root: "", nest: 3, stripW: 1200, strip: true }); for (const c of L.circles) if (c.pts?.length >= 2) curves.push(c.pts); }
  let samples = 0;
  for (const pts of curves) {
    const a = C.catmull(pts), b = oldCatmull(pts);
    assert(a.length === b.length && a.every((p, i) => Object.is(p.x, b[i].x) && Object.is(p.y, b[i].y)), `a tail's curve through ${pts.length} files as before, bit for bit`);
    samples += a.length;
  }
  assert(curves.length > 400 && samples > 10000, `curves compared: ${curves.length}, ${samples} samples`);
  // The grid itself: random rects (seeded), added between questions; every rect that overlaps a region comes back, in
  // the order added, once, and few others; one too big for the grid, or at no plain place, comes back every time; a
  // region of that kind gives every rect.
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const G = C.rectGrid(), rects = [], idx = new Map();
  const add = b => { idx.set(b, rects.length); rects.push(b); G.add(b); };
  const wild = [{ x: -50000, y: -50000, w: 100000, h: 100000 }, { x: NaN, y: 10, w: 5, h: 5 }, { x: 10, y: 10, w: Infinity, h: 5 }, { x: 3e8, y: 0, w: 5, h: 5 }];
  let asked = 0, got = 0, hit = 0;
  const ask = () => {
    const x0 = rnd() * 6000 - 500, y0 = rnd() * 6000 - 500, q = { x: x0, y: y0, w: rnd() * 400, h: rnd() * 120 };
    const near = G.near(q.x, q.y, q.x + q.w, q.y + q.h), at = near.map(b => idx.get(b));
    assert(at.every((k, i) => i === 0 || k > at[i - 1]), "near(): in the order added, each once");
    for (const b of rects) if (ov(q, b) > 0) { assert(near.includes(b), `near(): a rect overlapping the region is there (${JSON.stringify(b)} for ${JSON.stringify(q)})`); hit++; }
    for (const b of wild) if (rects.includes(b)) assert(near.includes(b), `near(): a rect the grid can't hold is near everything (${JSON.stringify(b)})`);
    asked++; got += near.length;
  };
  for (let i = 0; i < 1500; i++) { add({ x: rnd() * 5000, y: rnd() * 5000, w: 1 + rnd() * 220, h: 1 + rnd() * 60 }); if (i % 10 === 0) ask(); }
  for (const b of wild) add(b);
  for (let i = 0; i < 1500; i++) { add({ x: rnd() * 5000, y: rnd() * 5000, w: 1 + rnd() * 220, h: 1 + rnd() * 60 }); if (i % 10 === 0) ask(); }
  assert(hit > 200 && got / asked < 40, `near(): every overlapping rect (${hit}) and few more: ${(got / asked).toFixed(1)} a question of ${rects.length}`);
  // (A region over GRID_MOST cells, one that leaves rects out too: every rect, not its cells walked one by one.)
  for (const q of [[NaN, 0, 10, 10], [0, 0, Infinity, 10], [-1e9, 0, 10, 10], [0, 0, 5000, 5000], [0, 0, 2000, 2000]]) {
    const all = G.near(...q);
    assert(all.length === rects.length && all.every((b, i) => b === rects[i]), `near(${q}): every rect, in order`);
  }
  pass("(P1) a busy map's names laid out near-linearly (comets.js rectGrid: a name is weighed against the heads and names near its head, not all of them): every name on the scenes and on 50, 250 and 500 comets (spread, and crowding 15 boxes), at two widths and with the sizes off, where main 8f575b5's loop puts it, bit for bit, every launch arc's bow too, and every tail's curve; about 20 rects a name at most on a busy map; the grid gives every overlapping rect in the order added, once, a rect or region it can't hold as everything");
}

// ---- (P1) the glide's checks that were missing (W1's planted bugs W24, W29-W32 survived): follow's zone is weighed
// ---- against where the view is going; a glide's target is kept on a new map; the Inspector's edge keeps where a glide
// ---- goes; the mark moving ends a glide; a pinch stops one at once even while the frame's steps are kept ----
{
  let seq = FAM.seq + 5000;
  const series = (edit = () => {}) => { const p = JSON.parse(JSON.stringify(FAM)); p.seq = ++seq; edit(p, n => p.procs.find(x => x.name === n)); return p; };
  const busier = (pr, n) => { pr.last30.read[pr.last30.read.length - 1] = n; };
  const w = await world({ pics: [series((_p, P) => busier(P("cargo"), 40))] });
  await w.frame(600);
  const m = w.monitor(), cv = m.canvas, K = w.mod.canvas, ev = f => S.call(w.root, "event", f);
  const push = async edit => { w.core.push(series((p, P) => { busier(P("cargo"), 40); edit?.(p, P); })); await w.frame(); };
  const cargo = () => m.L.circles.find(c => c.pr?.name === "cargo"), W = () => cv.free().w;
  const put = fx => ev(cx => { const c = cargo(); cv.set({ x: c.x - fx * W() / cv.v.z, y: c.y - 0.5 * cv.h / cv.v.z, z: cv.v.z }, cx, true); });
  const timers = () => w.h.timers.filter(t => !t.cancelled && String(t.fn).includes("glideStep")).length;
  const gliding = async () => { put(0.9); await push(); await w.frame(16); await w.frame(16); assert(cv.glide, "(gliding)"); };
  const end = async () => { for (let i = 0; i < 80 && cv.glide; i++) await w.frame(16); };
  await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
  await w.frame(700);
  assert(cv.followOn && cv.aim === cargo().id, "(following cargo)");
  // (W24) Mid-glide cargo moves a little (8 px on screen): it's still in the middle of where the view is going, so the
  // glide keeps its target (weighed against the view now, it's off the middle: a new target).
  await gliding();
  const to = { ...cv.goal() }, c = cargo(), x0 = c.x;
  assert(cv.v.x !== to.x || cv.v.y !== to.y, "(still on its way)");
  c.x = x0 + 8 / cv.v.z;
  ev(cx => cv.chase(cx));
  assert(cv.glide && cv.goal().x === to.x && cv.goal().y === to.y, `cargo a little off the middle of where the view goes: the glide keeps its target (${cv.goal().x - to.x})`);
  c.x = x0;
  await end();
  assert(!cv.glide && cv.v.x === to.x && cv.v.y === to.y, "(and ends there)");
  // (W32) A pinch while the glide's last step isn't drawn yet (the frame's steps kept, LAG's pace): the glide stops at
  // once, not at the frame's end.
  await gliding();
  cv.drawWait = true;
  w.fire(w.canvasNode(), "on_pinch", w.canvasEvent({ x: 300, y: 200 }, { delta: 0.2, touch_phase: "moved" }));
  assert(!cv.glide && timers() === 0, "a pinch with a step not drawn yet: the glide stops at once, its timer cancelled");
  await w.frame(16); await w.frame(600);
  assert(!cv.glide && timers() === 0, "(and doesn't start again)");
  // (W31) The mark moving (the next layout reads the new space's view): a glide going on ends with it, no timer left.
  assert(cv.followOn, "(still following)");
  await gliding();
  cv.reset();
  assert(!cv.glide && !cv.gliding && timers() === 0, "the mark moved: the old space's glide ends, its timer cancelled");
  noErrors(w);
}
{
  // A row's place glides (follow off): (W30) the Inspector's edge moving keeps where the glide goes; (W29) a new
  // layout keeps its target on the map.
  const w = await world({ pics: [FAM], claim: false }), m = w.monitor(), cv = m.canvas, K = w.mod.canvas;
  await w.frame();
  const run = f => { S.call(w.root, "event", f); return w.frame(); };
  let c = null, rows = [];
  for (const k of m.L.circles.filter(x => !x.dim)) {
    await run(cx => m.select(`circle:${k.id}`, cx));
    rows = w.ids(x => x.startsWith("insp-file:")).filter(id => ["file", "folded", "dir"].includes(m.L.where(id.slice(10))?.kind));
    if (rows.length >= 1) { c = k; break; }
  }
  assert(c, "(a comet with a file on the map)");
  const A = m.L.where(rows[0].slice(10));
  const away = async () => { const r = K.rectOf(A); await run(cx => cv.set({ x: r.x + r.w / 2 - 0.92 * cv.w / cv.v.z, y: r.y + r.h / 2 - 0.5 * cv.h / cv.v.z, z: cv.v.z }, cx, true)); await w.frame(700); };
  const glide = async () => { await away(); await w.hover(rows[0]); await w.frame(280); assert(cv.glide && !cv.followOn, "(a row's place: gliding, follow off)"); };
  await glide();
  const to = { ...cv.goal() };
  await w.frame(16);
  assert(cv.glide && (cv.v.x !== to.x || cv.v.y !== to.y), "(still on its way)");
  await run(cx => cv.cutMoved(cx));
  assert(cv.glide && cv.goal().x === to.x && cv.goal().y === to.y, `the Inspector's edge moved mid-glide: the glide still goes to the row's place (${cv.goal().x - to.x}, ${cv.goal().y - to.y})`);
  for (let i = 0; i < 80 && cv.glide; i++) await w.frame(16);
  assert(!cv.glide && cv.v.x === to.x && cv.v.y === to.y, "and ends there");
  await w.hover(rows[0], false);
  await w.frame(400);
  // (W29) A target past the map's edge (as a smaller map leaves one) at a layout: brought onto the map.
  await glide();
  const L = m.L, Wv = cv.seen(), far = { x: L.w + 5000, y: L.h + 5000, z: cv.v.z }, on = K.clampView(far, L, Wv, cv.h);
  assert(on.x < far.x && on.y < far.y, "(past the map's edge)");
  cv.glide.to = far;
  await run(cx => { m.relayout(); m.refresh({ map: true }, cx); });
  assert(m.L !== L && cv.glide, "(a new layout, the glide going on)");
  const g = cv.goal(), want = K.clampView(far, m.L, cv.seen(), cv.h);
  assert(g.x === want.x && g.y === want.y, `a new layout: the glide's target kept on the map (${g.x}, ${g.y} for ${want.x}, ${want.y})`);
  for (let i = 0; i < 80 && cv.glide; i++) await w.frame(16);
  const v = cv.v, ok = K.clampView(v, m.L, cv.seen(), cv.h);
  assert(!cv.glide && v.x === ok.x && v.y === ok.y, "and the view ends on the map");
  await w.hover(rows[0], false);
  noErrors(w);
  pass("(P1) the glide's checks that were missing: mid-glide, cargo a little off the middle of where the view goes keeps the glide's target (W24); a pinch with a step not drawn yet stops it at once (W32); the mark moving ends it, no timer left (W31); a row's place glide goes on to the row's place when the Inspector's edge moves (W30), and a target past the map's edge is brought onto the map at a new layout (W29)");
}

// ---- (P1) the hold's and the count's checks that were missing: (H2's H24) a held box no longer pointed at keeps the
// ---- warm loop going when nothing else does (its row gone from the Inspector without an exit) and goes within a second;
// ---- (H1's muts-filter H13) the comet count's figure drawn again at each change of N, where nothing else changes (the
// ---- whole space: the same boxes, the same nesting) ----
{
  const LIVE = JSON.parse(JSON.stringify(CAT));
  for (const q of LIVE.procs) { q.running = true; delete q.ended; }
  const w = await world({ pics: [LIVE], shared: { "comet.ticks": { tick_s: 0.25 } }, claim: false, whole: false }), m = w.monitor();
  await w.frame();
  const tk = path => m.filters.last.ticks.get(path) ?? 0, boxAt = path => m.L.byPath.get(path), ats = () => new Set(m.pic.procs.map(q => q.at).filter(Boolean));
  const spotted = id => { try { return Boolean(w.spot(id)); } catch { return false; } };
  let row = null, X = null;
  for (const r of m.D.procs.slice(0, m.D.max)) {
    const pr = m.pic.procs.find(q => q.id === r.id);
    if (!pr?.running) continue;
    const xs = (pr?.files ?? []).map(f => f[0]).filter(p => boxAt(p)?.kind === "file" && !ats().has(p) && tk(p) > 0 && spotted(boxAt(p).id)).sort((a, b) => tk(a) - tk(b));
    if (xs.length && (!X || tk(xs[0]) < tk(X))) { row = r; X = xs[0]; }
  }
  assert(row && X, "(a comet row naming a file box on the map)");
  await w.moveTo([`insp-proc:${row.id}`]);
  // Every other box dead and nothing touched for a while: only the held box can keep the warm loop going.
  const most = Math.max(0, ...m.filters.last.ticks.values());
  await w.frame(most * 250 + 1500);
  await w.frame(32000);
  assert(boxAt(X)?.held && m.filters.last.held.has(X) && !m.filters.last.decaying, `(${X} held at 0 ticks, nothing else losing ticks)`);
  // The row gone from the Inspector without an exit (as refresh drops it): nothing points at the box now.
  m.hovers = m.hovers.filter(h => !/^insp-/.test(String(h.el)));
  m.lately = [];
  assert(m.pointed() === null && m.warm(), "a held box no longer pointed at keeps the warm loop going");
  await w.frame(1100);
  assert(!boxAt(X) && !m.filters.last.held.size, `${X}: within a second it goes`);
  noErrors(w);
}
{
  const w = await world({ pics: [FAM] }), m = w.monitor(), F = m.filters;
  await w.frame();
  if (!F.whole) await w.click("top-whole");
  assert(F.whole && w.byId("count-value"), `(the whole space ${F.whole}, the count shown ${Boolean(w.byId("count-value"))})`);
  const n0 = m.L.circles.filter(c => !c.dim).length, nest0 = [m.nav.nestNow(), m.nav.nestMax()];
  assert(n0 >= 4, `(${n0} comets)`);
  // (While the search bar has the keyboard, as the owner types a pattern and clicks ‹ ›: N isn't saved meanwhile, so no
  // shared value changes; the stub redraws every view that read one at any write.)
  S.call(w.root, "event", cx => F.focus(cx));
  await w.frame();
  assert(F.typing, "(typing in the search bar)");
  for (const [id, want] of [["count-fewer", n0 - 1], ["count-fewer", n0 - 2], ["count-fewer", n0 - 3], ["count-more", n0 - 2]]) {
    await w.click(id);
    assert.deepEqual([F.count, text(w.byId("count-value"))], [want, String(want)], `${id}: the figure drawn again (${want})`);
  }
  assert.deepEqual([m.nav.nestNow(), m.nav.nestMax()], nest0, "(the nesting the same all along)");
  noErrors(w);
  pass("(P1) the hold's and the count's checks that were missing: a held box whose row left the Inspector without an exit keeps the warm loop going though nothing else does, and goes within a second (H24); the comet count's figure drawn again at each ‹ and › in the whole space, where the boxes and the nesting stay the same, while the search bar has the keyboard (H13)");
}

// ---- (X1) moving dots that show: stars over the still grid, each layer's level on a div ----
{
  // The owner: "moving grid does not show any difference". Herdr never paints a path's own opacity: its NativePath
  // paints with its Background's own factor, and GPUI's paint_path multiplies that by the opacity the path's
  // ancestors set (a div's paint), so the old quarters' levels never showed (every dot stayed #1d3026 in six shots
  // 0.8 s apart). Now the still grid stays as it is and stars twinkle over it: four layers, each an id'd div whose
  // opacity Herdr eases natively, holding one path of a scattered 32nd of the grid's dots in a bright color.
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor(), cv = m.canvas, C = w.mod.canvas;
  const kids = () => w.canvasNode().kidsResolved;
  const stills = () => kids().filter(k => k.kind === "path" && opv(k, "path").dash);
  const stillOff = JSON.stringify(stills().map(k => [opv(k, "path"), k.ops.find(o => o[0] === "path")[2], opv(k, "left"), opv(k, "top"), opv(k, "w"), opv(k, "h")]));
  w.core.settings.grid_motion = true;
  S.setShared("comet.settings.at", Date.now());
  await w.frame(50);
  await w.frame(50);
  assert(m.motion(), "on");
  // 1. Nothing in the grid leans on a path's own opacity (Herdr paints none).
  const walk = (n, out = []) => { if (n && typeof n === "object") { out.push(n); for (const k of n.kidsResolved ?? []) walk(k, out); } return out; };
  const gridParts = kids().filter(k => String(S.idOf(k) ?? "").startsWith("map-") ? /^map-(star|grid)-/.test(S.idOf(k)) : k.kind === "path");
  const ownOpacity = gridParts.flatMap(k => walk(k)).filter(n => n.kind === "path" && n.ops.some(o => o[0] === "opacity" || (o[0] === "transition" && o[1] === "opacity")));
  assert.equal(ownOpacity.length, 0, `no path in the grid carries an opacity of its own (${ownOpacity.length}: Herdr never paints it)`);
  // 2. The still grid as it is, whether the dots move or not.
  const stillOn = JSON.stringify(stills().map(k => [opv(k, "path"), k.ops.find(o => o[0] === "path")[2], opv(k, "left"), opv(k, "top"), opv(k, "w"), opv(k, "h")]));
  assert(stills().length === 1 && stillOn === stillOff, "the still grid as it is (one path, #1d3026, the same dots)");
  // 3. Four layers over it, each an id'd div with its level and a 500 ms native fade, holding a path in the stars' color.
  const layers = () => kids().filter(k => /^map-star-\d$/.test(S.idOf(k) ?? ""));
  assert.equal(layers().length, 4, "four layers of stars");
  const order = kids().map(k => /^map-star-/.test(S.idOf(k) ?? "") ? "star" : k.kind === "path" && opv(k, "path").dash ? "grid" : S.idOf(k) ?? k.kind);
  assert(order.indexOf("grid") < order.indexOf("star") && order.lastIndexOf("star") < order.indexOf("map-world"), `the stars over the still grid, under the map (${order})`);
  const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const { s, p } = C.gridOf(cv.v), T = C.STAR_TILE;
  for (const [g, n] of layers().entries()) {
    assert(n.kind === "div" && S.idOf(n) === `map-star-${g}`, `layer ${g}: an id'd div`);
    // ((S1) Its level swung natively on the div by a loop: the (S1) section checks the loop.)
    const lp = n.ops.find(o => o[0] === "loop");
    assert(lp && lp[1] === "opacity", `layer ${g}: its level moved natively on the div (${JSON.stringify(lp)})`);
    const star = n.kidsResolved.filter(k => k.kind === "path");
    assert.equal(star.length, 1, `layer ${g}: one path`);
    const color = star[0].ops.find(o => o[0] === "path")[2];
    assert(typeof color === "string" && (lum(color) + 0.05) / (lum("#1d3026") + 0.05) >= 6, `layer ${g}: a star far brighter than the still dots (${color})`);
    const path = opv(star[0], "path");
    assert(near(path.dash[0], 2.2, 1e-9) && near(path.dash[0] + path.dash[1], T * p, 1e-6), `layer ${g}: the grid's dot size, a tile apart`);
    assert(near(opv(n, "w"), opv(star[0], "w"), 1e-9) && opv(n, "w") >= cv.w + T * p - 1e-6 && opv(n, "h") >= cv.h + T * p - 1e-6, `layer ${g}: a tile past the canvas`);
  }
  // 4. The stars are the grid's own dots, the same ones in the map at every pan and zoom: each on a still dot's spot,
  // each layer's dots STARS[g] in the map's tile, all of them over the canvas, rows down to its bottom.
  const whole = v => { const f = ((v % 1) + 1) % 1; return f < 1e-6 || f > 1 - 1e-6; };
  const starsOf = n => {
    const path = opv(n.kidsResolved.find(k => k.kind === "path"), "path"), gx = opv(n, "left"), gy = opv(n, "top"), step = path.dash[0] + path.dash[1];
    const out = [], moves = path.calls.filter(k => k[0] === "move_to"), lines = path.calls.filter(k => k[0] === "line_to");
    moves.forEach((k, i) => { for (let x = k[1]; x < lines[i][1] - 1e-6; x += step) out.push([x + 1.1 + gx, k[2] + gy]); });
    return { out, rows: moves.map(k => k[2] + gy), ends: lines.map(k => k[1] + gx) };
  };
  for (const v of [null, { x: -5000, y: -3000, z: 0.4 }, { x: 37, y: 11, z: 2.5 }, { x: 20000, y: 9000, z: 0.5 }, { x: 37 + 3 * 26 + 5, y: 11 - 7 * 26, z: 2.5 }]) {
    if (v) await setView(w, v);
    const { s, p } = C.gridOf(cv.v), g0 = stills()[0], gx = opv(g0, "left"), gy = opv(g0, "top");
    const set = [];
    for (const [g, n] of layers().entries()) {
      const { out, rows, ends } = starsOf(n);
      assert(rows.length && rows.at(-1) >= cv.h - T * p && ends.every(e => e >= cv.w), `${JSON.stringify(cv.v)}: layer ${g} over the whole canvas`);
      for (const [x, y] of out) {
        assert(whole((x - gx) / p) && whole((y - gy) / p), `${JSON.stringify(cv.v)}: a star on a still dot's spot (${x}, ${y}; the grid from ${gx}, ${gy}, ${p} apart)`);
        const c = Math.round(cv.v.x / s + x / p), r = Math.round(cv.v.y / s + y / p), tc = ((c % T) + T) % T, tr = ((r % T) + T) % T;
        assert(C.STARS[g].some(([a, b]) => a === tc && b === tr), `${JSON.stringify(cv.v)}: layer ${g}'s star at the map's dot ${c}, ${r} (${tc}, ${tr} in the tile) is one of its own`);
        if (x >= 0 && y >= 0 && x <= cv.w && y <= cv.h) set.push(`${c}:${r}`);
      }
      const seen = new Set(out.map(([x, y]) => { const c = Math.round(cv.v.x / s + x / p), r = Math.round(cv.v.y / s + y / p); return `${((c % T) + T) % T},${((r % T) + T) % T}`; }));
      assert(C.STARS[g].every(([a, b]) => seen.has(`${a},${b}`)), `layer ${g}: every one of its tile's stars drawn`);
    }
    assert(new Set(set).size === set.length, "no dot in two layers");
  }
  // (A pan of whole dots keeps every star on its map dot: the same map dots lit, only moved on screen.)
  await setView(w, { x: 37, y: 11, z: 2.5 });
  const lit = () => { const out = new Set(); for (const [g, n] of layers().entries()) for (const [x, y] of starsOf(n).out) { const { s, p } = C.gridOf(cv.v); if (x >= 0 && y >= 0 && x <= cv.w && y <= cv.h) out.add(`${g}:${Math.round(cv.v.x / s + x / p)}:${Math.round(cv.v.y / s + y / p)}`); } return out; };
  const a = lit();
  await setView(w, { x: 37 + 26 * 0.4 * 2, y: 11 + 26 * 0.4 * 3, z: 2.5 });
  const b = lit(), both = [...a].filter(k => b.has(k)).length;
  assert(both >= 0.6 * Math.min(a.size, b.size) && both > 0, `a pan keeps the stars on their dots (${both} of ${a.size} and ${b.size} the same dots)`);
  // (A move of the view builds no star path: the kept ones, the layers only placed.)
  const starPaths = () => layers().map(n => opv(n.kidsResolved.find(k => k.kind === "path"), "path"));
  const sp0 = starPaths();
  await setView(w, { x: cv.v.x + 26 * 0.4 * 3 + 7, y: cv.v.y - 26 * 0.4 * 2 - 3, z: cv.v.z });
  assert(sp0.length === 4 && starPaths().every((q, i) => q === sp0[i]), "a move of the view builds no star path (the kept ones)");
  // (5. The levels: (S1) a loop each now, checked in the (S1) section.)
  // 6. The row's words: it twinkles, it doesn't drift.
  const row = w.mod.settings.VIEW_ROWS.find(r => r.field === "grid_motion");
  assert.equal(row.about, "The dot grid twinkles slowly, like stars.");
  noErrors(w);
  pass("(X1) moving dots that show: no grid path carries a level of its own (Herdr never paints it); the still grid as it is, and over it four layers of stars, each an id'd div whose level Herdr moves natively holding one path of the grid's own dots in a color far brighter than #1d3026, a tile (16 dots) apart, every layer's stars the STARS table's dots of the map's tile at every pan and zoom, a tile past the canvas, none in two layers; a pan keeps them on their dots; the row says \"The dot grid twinkles slowly, like stars.\"");
}

// ---- (X1) Slide the view (Settings › Map, shared comet.slide): on at first; off, following a comet and an Inspector
// ---- row's place jump there instead of sliding (Herdr doesn't tell mods of macOS's Reduce motion); presets on ----
{
  // 1. The row: the Map section's last, a switch, on at first; nothing written until it changes; a change writes
  // comet.slide once, no comet-core command.
  {
    const w = await world({ pics: [CAT] });
    await w.frame();
    w.h.sharedWrites = [];
    const W = await settingsWin(w);
    const amber = w.mod.look.AMBER;
    W.lit = () => W.t.all.filter(n => /^settings-preset-(default|classic|calm|space|mine-\d+|custom)$/.test(S.idOf(n) ?? "") && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === amber))).map(n => S.idOf(n));
    await W.click("settings-section-map");
    const ids = W.t.all.map(n => S.idOf(n)).filter(x => /^settings-row-/.test(x ?? ""));
    assert.equal(ids.at(-1), "settings-row-slide", `the Map section's last row (${ids.join()})`);
    assert(text(W.sid("settings-row-slide")).startsWith("Slide the view") && text(W.sid("settings-row-slide")).includes("(off: it jumps there at once)"), `its words: ${text(W.sid("settings-row-slide"))}`);
    assert.equal(W.sid("settings-slide").kidsResolved.length, 1, "on at first");
    assert.equal(w.h.shared.get("comet.slide"), undefined, "nothing written while it hasn't changed");
    const calls = w.core.calls.length;
    await W.click("settings-row-slide");
    assert.deepEqual((w.h.sharedWrites ?? []).filter(([k]) => k === "comet.slide").map(x => x[1]), [false], "a click: comet.slide false, written once");
    assert(W.sid("settings-slide").kidsResolved.length === 0 && w.core.calls.length === calls, "shown off; no comet-core command");
    // (Its hint, as any switch's.)
    w.fire(W.sid("settings-row-slide"), "on_hover", true);
    await W.draw();
    assert(text(W.sid("settings-hint")).startsWith("Slide the view: off"), `its hint: ${text(W.sid("settings-hint"))}`);
    // ((S1) Presets leave it alone: the (S1) section checks it.)
    await S.closeCopy(W.win);
    noErrors(w);
  }
  // 2. Off: a follow move jumps there at once (no glide, no glide timer); on: it slides; turned off mid-glide, the
  // next step puts it at its end.
  {
    let seq = FAM.seq;
    const series = (edit = () => {}) => { const p = JSON.parse(JSON.stringify(FAM)); p.seq = ++seq; edit(p, n => p.procs.find(x => x.name === n)); return p; };
    const busier = (pr, n) => { pr.last30.read[pr.last30.read.length - 1] = n; };
    const w = await world({ pics: [series((_p, P) => busier(P("cargo"), 40))] });
    await w.frame(600);
    const m = w.monitor(), cv = m.canvas, ev = f => S.call(w.root, "event", f);
    const push = async () => { w.core.push(series((_p, P) => busier(P("cargo"), 40))); await w.frame(); };
    const cargo = () => m.L.circles.find(c => c.pr?.name === "cargo"), Fr = () => cv.free(), Wd = () => Fr().w;
    const put = fx => ev(cx => { const c = cargo(); cv.set({ x: c.x - (Fr().x + fx * Wd()) / cv.v.z, y: c.y - (Fr().y + 0.5 * Fr().h) / cv.v.z, z: cv.v.z }, cx, true); });
    const middle = () => { const c = cargo(), z = cv.v.z; return near((c.x - cv.v.x) * z, Fr().x + Wd() / 2, 0.5) && near((c.y - cv.v.y) * z, Fr().y + Fr().h / 2, 0.5); };
    const timers = () => w.h.timers.filter(t => !t.cancelled && String(t.fn).includes("glideStep")).length;
    await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
    await w.frame(700);
    assert(cv.followOn && cv.aim === cargo().id, "(following cargo)");
    S.setShared("comet.slide", false);
    await w.frame();
    put(0.9);
    await push();
    assert(!cv.glide && !cv.gliding && timers() === 0 && middle(), `off: the view jumps to cargo at once, no glide (${JSON.stringify(cv.v)})`);
    S.setShared("comet.slide", true);
    await w.frame();
    put(0.9);
    const s0 = { ...cv.v };
    await push();
    assert(cv.glide && cv.v.x === s0.x && cv.v.y === s0.y, "on: it slides (a glide, nothing moved at once)");
    await w.frame(16); await w.frame(16); await w.frame(16);
    assert(cv.glide && !middle() && (cv.v.x !== s0.x || cv.v.y !== s0.y), "(on its way)");
    S.setShared("comet.slide", false);
    await w.frame(16); await w.frame(16);
    assert(!cv.glide && !cv.gliding && timers() === 0 && middle(), `turned off mid-glide: at its end at once (${JSON.stringify(cv.v)})`);
    noErrors(w);
  }
  // 3. Off: an Inspector row's place jumps into view when the pointer rests on its row.
  {
    const w = await world({ pics: [FAM], claim: false }), m = w.monitor(), cv = m.canvas, K = w.mod.canvas;
    await w.frame();
    const run = f => { S.call(w.root, "event", f); return w.frame(); };
    const mid = it => { const r = K.rectOf(it); return { x: (r.x + r.w / 2 - cv.v.x) * cv.v.z, y: (r.y + r.h / 2 - cv.v.y) * cv.v.z }; };
    let rows = [];
    for (const k of m.L.circles.filter(x => !x.dim)) {
      await run(cx => m.select(`circle:${k.id}`, cx));
      rows = w.ids(x => x.startsWith("insp-file:")).filter(id => ["file", "folded", "dir"].includes(m.L.where(id.slice(10))?.kind));
      if (rows.length) break;
    }
    assert(rows.length, "(a comet with a file on the map)");
    const A = m.L.where(rows[0].slice(10)), r = K.rectOf(A);
    await run(cx => cv.set({ x: r.x + r.w / 2 - 0.92 * cv.w / cv.v.z, y: r.y + r.h / 2 - 0.5 * cv.h / cv.v.z, z: cv.v.z }, cx, true));
    await w.frame(700);
    S.setShared("comet.slide", false);
    await w.frame();
    await w.hover(rows[0]);
    await w.frame(280);
    const at = mid(A);
    assert(!cv.glide && !cv.gliding && near(at.x, cv.free().x + cv.free().w / 2, 0.5) && near(at.y, cv.free().y + cv.free().h / 2, 0.5), `off: 250 ms on its row, ${A.id} jumped to the middle of the part the Inspector leaves at once (${at.x}, ${at.y}; gliding ${Boolean(cv.glide)})`);
    noErrors(w);
  }
  // (4. Saved presets: (S1) they hold no Slide the view, checked in the (S1) section.)
  pass("(X1) Slide the view: the Map section's last row, a switch on at first, nothing written until it changes, then comet.slide once (no comet-core command); off, a follow move and an Inspector row's place jump there at once (no glide, no timer), on they slide, and turned off mid-glide the next step puts the view at its end");
}

// ---- (S1) stars that fade smoothly (a native loop each, no keyed state, no timer), and presets that leave Slide the
// ---- view alone (a comfort setting, as Reduce motion is) ----
{
  // The owner: "Moving dots work now. But they should be smooth." The lead's 20 shots 0.1 s apart never caught a star
  // between out and lit, though Herdr's shot runs the frames a running fade asks for before it captures (control.rs
  // save_shot -> render_current_to_image): X1's 500 ms transition was always at its end. Herdr's loop
  // (materialize.rs apply_loops) reads only its clock, so it can't jump that way, and needs no timer or render.
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor(), C = w.mod.canvas;
  const mp = () => [...w.h.renders].filter(([v]) => v.constructor.name === "MapPart").reduce((a, [, n]) => a + n, 0);
  w.core.settings.grid_motion = true;
  S.setShared("comet.settings.at", Date.now());
  await w.frame(50);
  await w.frame(50);
  const layers = () => w.canvasNode().kidsResolved.filter(k => /^map-star-\d$/.test(S.idOf(k) ?? ""));
  assert(m.motion() && layers().length === 4, "on: four layers of stars");
  // 1. The motion's shape as Herdr's source needs it: on the div (Herdr never paints a path's own opacity), one
  // loop("opacity", {from, to, period, easing}) with numbers for from and to, a period of 100 ms or more, one of its
  // easings; nothing else moving or setting the level (a transition or spring sampled from keyed state jumped).
  const loops = layers().map((n, g) => {
    const lps = n.ops.filter(o => o[0] === "loop");
    assert(lps.length === 1 && lps[0][1] === "opacity", `layer ${g}: one loop of its opacity (${JSON.stringify(lps)})`);
    const q = lps[0][2];
    assert([q.from, q.to].every(v => Number.isFinite(v) && v >= 0 && v <= 1) && Math.abs(q.to - q.from) === 1, `layer ${g}: from out to lit, or lit to out (${q.from} to ${q.to})`);
    assert(Number.isFinite(q.period) && q.period >= 100 && q.period / 2 >= 1000 && q.period / 2 <= 1600, `layer ${g}: brightening and dimming over about 1 to 1.5 s each (${q.period} ms a cycle)`);
    assert.equal(q.easing, "ease-in-out", `layer ${g}: ease-in-out`);
    assert(!n.ops.some(o => ["transition", "spring", "opacity"].includes(o[0])), `layer ${g}: nothing else moving or setting its level (${n.ops.map(o => o[0])})`);
    const path = n.kidsResolved.find(k => k.kind === "path");
    assert(path && !path.ops.some(o => ["loop", "opacity", "transition", "spring"].includes(o[0])), `layer ${g}: the motion on the div, not on its path`);
    return q;
  });
  // 2. The levels' sequence Herdr draws (apply_loops: phase = clock % period / period, a triangle, eased each way,
  // clamped to 0..1), a frame every 33 ms (Herdr wakes a loop's view ~30 times a second) over two minutes from three
  // starts of its clock: every star goes out and lights again each cycle, smoothly (no change over 0.1 a frame, a pop being 1).
  const ease = x => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const level = (q, now) => { const ph = (now % q.period) / q.period, x = ph < 0.5 ? ph * 2 : 2 - ph * 2; return Math.min(1, Math.max(0, q.from + (q.to - q.from) * ease(x))); };
  for (const start of [0, 777, 123456]) {
    let prev = null, worst = 0, minTotal = Infinity, maxTotal = 0, minTop = Infinity;
    const lows = loops.map(() => 0), highs = loops.map(() => 0);
    for (let t = start; t < start + 120000; t += 33) {
      const L = loops.map(q => level(q, t));
      if (prev) worst = Math.max(worst, ...L.map((v, i) => Math.abs(v - prev[i])));
      L.forEach((v, i) => { if (v < 0.02) lows[i]++; if (v > 0.98) highs[i]++; });
      const tot = L.reduce((a, b) => a + b, 0);
      minTotal = Math.min(minTotal, tot); maxTotal = Math.max(maxTotal, tot); minTop = Math.min(minTop, Math.max(...L));
      prev = L;
    }
    assert(worst <= 0.1, `from ${start}: no star pops (the largest change in a frame ${worst.toFixed(3)})`);
    assert(lows.every(n => n > 0) && highs.every(n => n > 0), `from ${start}: every layer goes out and lights (${lows}; ${highs})`);
    // 3. Staggered, so the field never blinks as a whole: its light (the four levels together) the same at every frame,
    // and always a layer at least half lit.
    assert(maxTotal - minTotal <= 0.05 && minTop >= 0.5, `from ${start}: the field never blinks as a whole (its light ${minTotal.toFixed(2)} to ${maxTotal.toFixed(2)} layers, the brightest at least ${minTop.toFixed(2)})`);
  }
  // (The pairs: each period two layers, one starting out and one lit; the pairs' periods differ, so they drift apart.)
  const byPeriod = new Map();
  for (const q of loops) byPeriod.set(q.period, [...(byPeriod.get(q.period) ?? []), q.from]);
  assert(byPeriod.size === 2 && [...byPeriod.values()].every(f => f.length === 2 && f.includes(0) && f.includes(1)), `two pairs, each one out and one lit at its start, of two periods (${JSON.stringify([...byPeriod])})`);
  // 4. No JavaScript for them: idle, the map is drawn as often as with still dots (its ticks), none for the stars, and
  // the canvas keeps no twinkle timer.
  const idle = async () => { const m0 = mp(); for (let t = 0; t < 6000; t += 250) await w.frame(250); return mp() - m0; };
  const on = await idle();
  w.core.settings.grid_motion = false;
  S.setShared("comet.settings.at", Date.now() + 1);
  await w.frame(50);
  await w.frame(50);
  const off = await idle();
  assert(on <= off && !("twinkling" in m.canvas) && typeof m.canvas.twinkle !== "function", `idle with moving dots: no draw for the stars (${on} map draws in 6 s, ${off} with still dots) and no timer`);
  noErrors(w);
  // 5. Presets leave Slide the view alone: none holds it; with it off, Default's values are Default (not custom);
  // picking presets never writes comet.slide; a saved one holds no slide, and one saved before with it off says
  // nothing of it and leaves it as it is.
  {
    const w = await world({ pics: [CAT] });
    const disk = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-home."));
    w.h.disk = disk;
    const file = join(disk, ".config/comet/presets.json");
    mkdirSync(join(disk, ".config/comet"), { recursive: true });
    writeFileSync(file, JSON.stringify({ presets: [{ name: "Old", settings: { grid_motion: true }, slide: false }] }));
    await w.frame();
    w.h.sharedWrites = [];
    const W = await settingsWin(w);
    const amber = w.mod.look.AMBER;
    const lit = () => W.t.all.filter(n => /^settings-preset-(default|classic|calm|space|mine-\d+|custom)$/.test(S.idOf(n) ?? "") && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === amber))).map(n => S.idOf(n));
    const slides = () => (w.h.sharedWrites ?? []).filter(([k]) => k === "comet.slide").map(x => x[1]);
    assert(w.mod.settings.PRESETS.every(p => !("slide" in p)), "no shipped preset holds Slide the view");
    await W.click("settings-section-map");
    await W.click("settings-row-slide");
    await S.settle(); await W.draw();
    assert(w.h.shared.get("comet.slide") === false && slides().length === 1, "off by its row");
    assert.deepEqual(lit(), ["settings-preset-default"], `with it off, Default's values are Default, not custom (${lit()})`);
    for (const id of ["settings-preset-space", "settings-preset-classic", "settings-preset-calm", "settings-preset-default", "settings-preset-mine-0"]) {
      await W.click(id);
      await S.settle(); await W.draw();
      assert(w.h.shared.get("comet.slide") === false, `${id}: Slide the view left off`);
    }
    assert.deepEqual(slides(), [false], `picking presets wrote no comet.slide (${slides()})`);
    assert(!text(W.sid("settings-presets")).includes("slide"), `a preset saved with it off says nothing of it (${text(W.sid("settings-presets"))})`);
    await W.click("settings-preset-save");
    for (const ch of "Mine") await W.type(ch, ch);
    await W.type("enter", "\n");
    await S.settle(); await W.draw();
    const saved = JSON.parse(readFileSync(file, "utf8")).presets.find(p => p.name === "Mine");
    assert(saved && !("slide" in saved), `a saved preset holds no slide (${JSON.stringify(saved)})`);
    await S.closeCopy(W.win);
    rmSync(disk, { recursive: true, force: true });
    noErrors(w);
  }
  pass("(S1) stars that fade smoothly: each layer one native loop of its opacity on its div (from out to lit or back, ease-in-out, 1.2 s and 1.4 s each way; no transition, spring or level of its own, nothing on its path); Herdr's levels over two minutes from any clock: every star out and lit each cycle, no change over 0.1 a frame; two pairs of one period, one dimming as the other lights, so the field's light is the same at every frame (never blinks as a whole); no draw or timer for them while idle. Presets leave Slide the view alone: none holds it, Default with it off is Default, picking any writes no comet.slide, a saved one holds none and an old one's slide is ignored");
}

// ---- (P2) a comet's tail kept between pictures: comets.js lay hands on the layout before's tail of a comet made from the
// ---- same points, width, Try switches and fade (keptTail), the same object, bit for bit what building it gives --------
{
  const C = await import(pathToFileURL(join(MOD, "comets.js")).href), { layout } = await import(pathToFileURL(join(MOD, "layout.js")).href);
  // Bit for bit: the same kinds and keys, every number the same (Object.is: -0 and NaN too), typed arrays alike: the
  // first place two differ, or null.
  const diff = (a, b, at) => {
    if (Object.is(a, b)) return null;
    if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return `${at}: ${String(a)} / ${String(b)}`;
    if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return `${at}: a ${a.constructor?.name} / a ${b.constructor?.name}`;
    if (ArrayBuffer.isView(a)) {
      if (a.length !== b.length) return `${at}: ${a.length} / ${b.length} long`;
      for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return `${at}[${i}]: ${a[i]} / ${b[i]}`;
      return null;
    }
    const ka = Object.keys(a), kb = Object.keys(b);
    if (ka.join() !== kb.join()) return `${at}: keys ${ka} / ${kb}`;
    for (const k of ka) { const d = diff(a[k], b[k], `${at}.${k}`); if (d) return d; }
    return null;
  };
  const copy = pic => JSON.parse(JSON.stringify(pic));
  const opts = (pic, T, fade, before = null) => ({ width: 1200, now: pic.at, root: "", nest: 3, stripW: 1200, strip: true, tries: T, fade, before });
  // The picture a second later: a tenth of its running comets with a file (one at least, spread through the list) each
  // on one more file (the layout probe's nextOf).
  const nextOf = pic => {
    const P = copy(pic), at = (P.at ?? 0) + 1000, files = (P.files ?? []).filter(f => !f.folder), run = (P.procs ?? []).filter(p => p.running && p.at && !p.outside && (p.trail ?? []).length);
    const n = Math.min(run.length, Math.max(1, Math.round((P.procs ?? []).length / 10)));
    for (let i = 0; i < n && files.length; i++) {
      const p = run[Math.floor(i * run.length / n)], f = files[(Math.max(0, files.findIndex(x => x.path === p.at)) + 5 + 11 * i) % files.length];
      p.trail = [...p.trail.slice(1), [f.path, at]];
      p.at = f.path;
    }
    return { ...P, seq: (P.seq ?? 0) + 1, at };
  };
  // (What a tail is made from, as the check sees it: its comet's points and width.)
  const samePts = (a, b) => Boolean(a && b) && a.length === b.length && a.every((p, i) => Object.is(p.x, b[i].x) && Object.is(p.y, b[i].y));
  let kept = 0, built = 0, compared = 0, byWidth = 0, byPts = 0;
  // L laid out with L0 as the layout before, F the same picture afresh: every comet's tail (its heading and name too)
  // the same, bit for bit; a tail is L0's object exactly when SAME says so (its inputs the same), else a new one.
  const check = (what, L, F, L0, same) => {
    assert.equal(L.circles.length, F.circles.length, `${what}: as many comets`);
    const by0 = new Map(L0.circles.map(c => [c.id, c]));
    L.circles.forEach((c, i) => {
      const f = F.circles[i];
      assert.equal(c.id, f.id, `${what}: the comets in the same order`);
      const d = diff(c.tail, f.tail, `${c.id}'s tail`) ?? diff(c.dir, f.dir, `${c.id}'s heading`) ?? diff(c.name, f.name, `${c.id}'s name`);
      assert(!d, `${what}: the tail handed on and the one built differ: ${d}`);
      compared++;
      if (!c.tail) return;
      const o = by0.get(c.id), k = Boolean(o?.tail) && c.tail === o.tail, want = Boolean(o?.tail) && same(c, o);
      assert.equal(k, want, `${what}: ${c.id}'s tail ${k ? "handed on" : "built again"} (its points ${samePts(c.pts, o?.pts) ? "the same" : "not the same"}, its width ${o ? `${o.tw} then, ${c.tw} now` : "new"})`);
      if (k) kept++; else { built++; if (o?.tail && !samePts(c.pts, o.pts)) byPts++; else if (o?.tail && !Object.is(c.tw, o.tw)) byWidth++; }
      // (Never anything of another comet's.)
      if (!k) for (const x of L0.circles) assert(x.tail !== c.tail, `${what}: ${c.id}'s tail is no other comet's`);
    });
  };
  const sameIn = (c, o) => samePts(c.pts, o.pts) && Object.is(c.tw, o.tw), never = () => false;
  const dir = join(REPO, "tests", "mod", "pictures");
  const scenes = readdirSync(dir).filter(f => f.endsWith(".json")).sort().map(f => [f.replace(".json", ""), JSON.parse(readFileSync(join(dir, f), "utf8"))]);
  const bigs = [300, 500].flatMap(n => [[`big(${n})`, big({ circles: n })], [`crowded(${n})`, big({ circles: n, folders: 1, per: 12, top: 3 })]]);
  const T0 = C.tries(null);
  const looks = [["thin", T0], ["bands", { ...T0, thin: false }], ["bands thin-edged with glow", { ...T0, thin: false, thick: false, glow: true }]];
  for (const [name, pic] of [...scenes, ...bigs]) for (const [look, T] of name.includes("(") ? looks.slice(0, 2) : looks) {
    const what = `${name} (${look})`, L0 = layout(copy(pic), opts(pic, T));
    // The same picture again (a picture where nothing moved, or a relayout): every tail handed on.
    const L1 = layout(copy(pic), opts(pic, T, undefined, L0));
    check(`${what}, again`, L1, layout(copy(pic), opts(pic, T)), L0, sameIn);
    const by0 = new Map(L0.circles.map(c => [c.id, c.tail]));
    assert(L1.circles.every(c => !c.tail || c.tail === by0.get(c.id)), `${what}, again: every tail handed on`);
    // The next picture, a tenth of the comets moved: theirs (and any whose points moved with them) built again.
    const P2 = nextOf(pic);
    check(`${what}, the next picture`, layout(copy(P2), opts(P2, T, undefined, L0)), layout(copy(P2), opts(P2, T)), L0, sameIn);
    // Another Trail fade, the line or bands switched: every tail built again.
    check(`${what}, the fade 10%`, layout(copy(pic), opts(pic, T, 0.1, L0)), layout(copy(pic), opts(pic, T, 0.1)), L0, never);
    const T2 = { ...T, thin: !T.thin };
    check(`${what}, thin ${T2.thin ? "on" : "off"}`, layout(copy(pic), opts(pic, T2, undefined, L0)), layout(copy(pic), opts(pic, T2)), L0, never);
    // (Thick or glow switched alone: built again, with the bands (where they change it) and with the line alike.)
    for (const k of ["thick", "glow"]) { const T3 = { ...T, [k]: !T[k] }; check(`${what}, ${k} ${T3[k] ? "on" : "off"}`, layout(copy(pic), opts(pic, T3, undefined, L0)), layout(copy(pic), opts(pic, T3)), L0, never); }
    // Sizes off: the same points, another width for every comet but a command's (generation 1): those built again.
    const T4 = { ...T, sizes: false };
    check(`${what}, sizes off`, layout(copy(pic), opts(pic, T4, undefined, L0)), layout(copy(pic), opts(pic, T4)), L0, sameIn);
  }
  // The scenes one after another, each laid out with the one before it.
  for (const [, T] of looks) {
    let L0 = null;
    for (const [name, pic] of scenes) {
      const L = layout(copy(pic), opts(pic, T, undefined, L0));
      if (L0) check(`${name} after the scene before`, L, layout(copy(pic), opts(pic, T)), L0, sameIn);
      L0 = L;
    }
  }
  // (A head at no plain place, NaN: its tail never handed on, as NaN is no number's same.)
  {
    const pic = big({ circles: 40 }), L0 = layout(copy(pic), opts(pic, T0)), L1 = layout(copy(pic), opts(pic, T0)), c0 = L0.circles.find(c => c.tail), c1 = L1.circles.find(c => c.id === c0.id);
    c0.pts[1] = { x: NaN, y: c0.pts[1].y }; c1.pts[1] = { x: NaN, y: c1.pts[1].y };
    C.lay(L0, pic); C.lay(L1, pic, null, L0);
    assert(c1.tail && c1.tail !== c0.tail && !diff(c1.tail, C.tailOf(c1.pts, c1.tw, T0.thick, T0.glow, T0.thin, L1.fade), "NaN"), "a point at NaN: its tail built again, as tailOf makes it");
    const z0 = { ...L0.circles[2].pts[0] };
    for (const [L, x] of [[L0, 0], [L1, -0]]) { const c = L.circles.find(q => q.id === L0.circles[2].id); c.pts[0] = { x, y: z0.y }; }
    C.lay(L0, pic); C.lay(L1, pic, null, L0);
    const a = L0.circles.find(q => q.id === L0.circles[2].id), b = L1.circles.find(q => q.id === a.id);
    assert(a.tail && b.tail && a.tail !== b.tail, "a point at 0 then -0: built again (tailOf keeps the sign)");
    // (Its first points the same but one fewer, its newest: built again.)
    const d = L1.circles.find(q => q.tail && q.pts.length >= 4 && q.id !== a.id && q.id !== c1.id);
    C.lay(L1, pic, null, L0);
    assert(d.tail === L0.circles.find(q => q.id === d.id).tail, "(laid out again: handed on)");
    const L2 = layout(copy(pic), opts(pic, T0)), d2 = L2.circles.find(q => q.id === d.id);
    d2.pts = d.pts.slice(0, -1).map(p => ({ ...p }));
    C.lay(L2, pic, null, L1);
    assert(d2.tail && d2.tail !== d.tail && !diff(d2.tail, C.tailOf(d2.pts, d2.tw, T0.thick, T0.glow, T0.thin, L2.fade), "fewer"), "a point fewer, the first ones the same: built again, as tailOf makes it");
  }
  assert(kept > 5000 && built > 5000 && byWidth > 300 && byPts > 300, `tails compared: ${compared} comets; ${kept} handed on, ${built} built again (${byPts} whose points moved, ${byWidth} only their width)`);
  // In the monitor: take() and relayout() give the layout before (main.js): a picture where nothing moved hands on every
  // tail, a fade changed builds them all again, a relayout with nothing changed hands them on.
  {
    const B = big({ circles: 60 }), w = await world({ spaces: [riftSpace({ id: B.space.id })], pics: [B], size: [1800, 1100] }), m = w.monitor(), L0 = m.L;
    const tails = L => new Map(L.circles.filter(c => c.tail).map(c => [c.id, c.tail])), t0 = tails(L0);
    assert(t0.size >= 40, `(${t0.size} tails)`);
    w.core.push({ ...copy(B), seq: B.seq + 1, at: B.at + 1000 });
    await w.frame();
    const L1 = m.L, t1 = tails(L1);
    assert(L1 !== L0 && L1.seq === B.seq + 1, "(the next picture laid out)");
    assert(t1.size === t0.size && [...t1].every(([id, t]) => t0.get(id) === t), "the next picture, nothing moved: every tail the one before");
    w.h.shared.set("comet.fade", 0.1);
    m.relayout();
    const t2 = tails(m.L);
    assert(m.L.fade === 0.1 && [...t2].every(([id, t]) => t1.get(id) !== t), "the fade changed: every tail built again");
    const L2 = m.L;
    m.relayout();
    assert(m.L !== L2 && [...tails(m.L)].every(([id, t]) => t2.get(id) === t), "laid out again, nothing changed: every tail handed on");
    noErrors(w);
  }
  pass(`(P2) a comet's tail kept between pictures (comets.js keptTail): the layout before's tail of a comet whose points, width, Try switches and fade are the same is handed on, the same object, bit for bit what building it gives, on every scene and 300 and 500 comets spread and crowded, nothing moved, a tenth moved, the fade, thin, thick and glow switched, sizes off, the scenes one after another (${kept} handed on, ${built} built again); a NaN point or a 0 turned -0 builds it again; in the monitor a picture where nothing moved and a relayout hand on every tail, a fade change builds them all`);
}

// ---- (P2) every tail as 0d4fac8 built it: comets.js tailOf (and dotsOf) with less garbage (no object or array a sample
// ---- where a flat Float64Array does) gives the same tails bit for bit (tests/mod/tails-p2.json: a hash a group of
// ---- tails, made with 0d4fac8's comets.js; after a change meant to change tails, COMET_TAILS_WRITE=1 writes it again) --
{
  const { createHash } = await import("node:crypto");
  const C = await import(pathToFileURL(join(MOD, "comets.js")).href), { layout } = await import(pathToFileURL(join(MOD, "layout.js")).href);
  // (Every value exactly: a number as its 64 bits (-0 and NaN too), a typed array's each, keys in order.)
  const bits = new Float64Array(1), word = new BigUint64Array(bits.buffer);
  const ser = (v, out) => {
    if (typeof v === "number") { bits[0] = v; out.push(word[0].toString(16)); }
    else if (v === null || v === undefined || typeof v === "boolean") out.push(String(v));
    else if (typeof v === "string") out.push(JSON.stringify(v));
    else if (ArrayBuffer.isView(v)) { out.push(`${v.constructor.name}(`); for (let i = 0; i < v.length; i++) ser(v[i], out); out.push(")"); }
    else if (Array.isArray(v)) { out.push("["); for (const x of v) ser(x, out); out.push("]"); }
    else { out.push("{"); for (const k of Object.keys(v)) { out.push(k); ser(v[k], out); } out.push("}"); }
  };
  // The tails' points: every comet's on the scenes and on 300 comets spread and crowded, and made ones (seeded): 1 to 40
  // points, some on the one before (no length), some within half a px of it, some back on the one before (a hairpin),
  // some far (past the smoothed part), some at -0.
  const groups = [];
  const dir = join(REPO, "tests", "mod", "pictures");
  for (const f of readdirSync(dir).filter(f => f.endsWith(".json")).sort()) { const pic = JSON.parse(readFileSync(join(dir, f), "utf8")), L = layout(pic, { width: 1200, now: pic.at, root: "", nest: 3, stripW: 1200, strip: true }); groups.push([f.replace(".json", ""), L.circles.filter(c => c.pts?.length).map(c => [c.pts, c.tw])]); }
  for (const [name, pic] of [["big(300)", big({ circles: 300 })], ["crowded(300)", big({ circles: 300, folders: 1, per: 12, top: 3 })]]) { const L = layout(pic, { width: 1200, now: pic.at, root: "", nest: 3, stripW: 1200, strip: true }); groups.push([name, L.circles.filter(c => c.pts?.length).map(c => [c.pts, c.tw])]); }
  let sd = 5;
  const rn = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648, made = [];
  for (let i = 0; i < 300; i++) {
    const pts = [{ x: rn() * 3000, y: rn() * 2000 }], n = 1 + Math.floor(rn() * 40);
    for (let k = 1; k < n; k++) {
      const p = pts[k - 1], r = rn();
      pts.push(r < 0.08 ? { x: p.x, y: p.y } : r < 0.14 ? { x: p.x + rn() * 0.3, y: p.y - rn() * 0.3 } : r < 0.22 && k >= 2 ? { ...pts[k - 2] } : r < 0.3 ? { x: rn() * 4000, y: rn() * 3000 } : r < 0.33 ? { x: -0, y: p.y } : { x: p.x + (rn() - 0.5) * 400, y: p.y + (rn() - 0.5) * 300 });
    }
    made.push([pts, 3 + rn() * 20]);
  }
  groups.push(["made", made]);
  const looks = [["thin", [true, false, true, 0.25]], ["thin 0", [true, false, true, 0]], ["thin 50%", [true, false, true, 0.5]], ["thin 10%", [true, false, true, 0.1]],
    ["thick", [true, false, false, 0.25]], ["plain", [false, false, false, 0.25]], ["thick glow", [true, true, false, 0.25]], ["plain glow", [false, true, false, 0.4]]];
  const got = {}, file = join(REPO, "tests", "mod", "tails-p2.json");
  let tails = 0, bandsN = 0, pieces = 0, joins = 0, rings = 0, dots = 0;
  for (const [g, sets] of groups) for (const [look, [thick, glow, thin, fade]] of looks) {
    const out = [];
    for (const [pts, w] of sets) {
      // (The dots: at two fades (they take the tail's stretches and fade), and fading with distance once.)
      const tl = C.tailOf(pts, w, thick, glow, thin, fade), d1 = look === "thin" || look === "plain glow" ? C.dotsOf(tl.dense, w, tl) : [], d2 = look === "thin" ? C.dotsOf(tl.dense, w) : [];
      ser(tl, out); ser(d1, out); ser(d2, out);
      tails++; bandsN += tl.bands.length; pieces += tl.line?.length ?? 0; joins += (tl.line ?? []).filter(x => x.join).length; rings += tl.glow ? 1 : 0; dots += d1.length;
    }
    got[`${g}|${look}`] = createHash("sha256").update(out.join(",")).digest("hex").slice(0, 16);
  }
  if (process.env.COMET_TAILS_WRITE) writeFileSync(file, JSON.stringify(got, null, 1) + "\n");
  const want = JSON.parse(readFileSync(file, "utf8")), off = Object.keys(want).filter(k => want[k] !== got[k]);
  assert(Object.keys(want).length === groups.length * looks.length && off.length === 0, `the tails as 0d4fac8 built them (${off.length} of ${Object.keys(want).length} groups differ: ${off.slice(0, 6).join(", ")})`);
  assert(tails > 7000 && bandsN > 20000 && pieces > 15000 && joins > 10000 && rings > 1500 && dots > 100000, `tails compared: ${tails} (${bandsN} bands, ${pieces} pieces, ${joins} joins, ${rings} glows, ${dots} dots)`);
  pass(`(P2) every tail as 0d4fac8 built it, bit for bit (tailOf and dotsOf with less garbage: a band's points, its normals and its two sides flat, a thin piece's points straight into its Float64Array, the distances back from the head a Float64Array): ${tails} tails on the scenes, 300 comets spread and crowded and 300 made trails (points on the one before, within half a px, hairpins, far jumps, -0), thin at four fades, thick, plain and with a glow (${bandsN} bands, ${pieces} pieces, ${joins} joins, ${rings} glows, ${dots} dots)`);
}

// ---- (OP1) paths' brightness in their paint: every window.paint_path the monitor draws carries its brightness in its
// ---- Background (Background.solid(color).opacity(o), kept by color and brightness), none on the element ----
{
  // Herdr never paints an opacity set on a paint_path element (v0.1.21 path.rs paints a path with its Background's own
  // factor alone; .opacity() and an opacity motion land in the element's style, which only lays it out): the owner saw the
  // Inspector's lines, set to 0.14-0.45, at full color, and so drew the Trail fade, the thin trails' pieces and joins, the
  // launch arcs, the glow and the strip's ties. (stub.mjs refuses such an opacity at the next PASS line; harness.mjs's opv
  // reads a path's opacity from its paint.)
  const own = n => n.ops.some(o => o[0] === "opacity" || (["transition", "spring", "loop"].includes(o[0]) && o[1] === "opacity"));
  const LAYERS = ["insp-lines", "map-tails", "map-ties", "strip-ties"], said = { lines: 0, points: 0, arcs: 0, pieces: 0, joins: 0, older: 0, bands: 0, glows: 0, ties: 0, full: 0 }, dim = new Set();
  // Every path drawn now: none with an opacity of its own, each painted with a Background whose factor is 0 to 1; one
  // outside the dimmed layers (the grid's dots, the stars in their fading divs, the darker edges, a folded field's dots)
  // at full, as designed.
  const allPaths = (w, what) => {
    const t = w.tree(), ps = t.all.filter(n => n.kind === "path");
    assert(ps.length >= 10, `${what}: paths drawn (${ps.length})`);
    assert.deepEqual(ps.filter(own).map(n => S.idOf(n) ?? "path"), [], `${what}: no path with an opacity of its own (Herdr never paints it)`);
    assert(ps.every(n => paintOf(n)?.__bg && Number.isFinite(paintOf(n).o) && paintOf(n).o >= 0 && paintOf(n).o <= 1), `${what}: each painted with a Background, its brightness 0 to 1`);
    const inLayer = n => w.ancestors(n, t).some(a => LAYERS.includes(S.idOf(a)));
    const rest = ps.filter(n => !inLayer(n));
    assert(rest.every(n => paintOf(n).o === 1), `${what}: the grid, the stars, the edges at full in their paint (${rest.filter(n => paintOf(n).o !== 1).length} not)`);
    said.full += rest.length;
    assert.deepEqual(S.refused(), [], `${what}: nothing refused`);
    return t;
  };
  // The Inspector's lines in the layer's order: a line at its plan's brightness, then a point toward a head out of view
  // 0.2 brighter, each in its hue.
  const linesOk = (w, t, what) => {
    const m = w.monitor(), kids = w.byId("insp-lines", t)?.kidsResolved.filter(n => n.kind === "path") ?? [], plan = m.linesDrawn ?? [];
    let i = 0;
    for (const l of plan) {
      const s = kids[i++];
      assert(s && opv(s, "path").kind === "stroke" && paintOf(s).color === l.color && paintOf(s).o === l.o, `${what}: ${l.id}'s line at ${l.o} in its paint (${paintOf(s)?.o})`);
      said.lines++; if (l.o < 1) dim.add(`line ${l.o}`);
      if (!l.out) continue;
      const p = kids[i++], po = Math.min(1, l.o + 0.2);
      assert(p && opv(p, "path").kind === "fill" && paintOf(p).color === l.color && paintOf(p).o === po, `${what}: ${l.id}'s point at ${po} in its paint (${paintOf(p)?.o})`);
      said.points++; if (po < 1) dim.add(`point ${po}`);
    }
    assert.equal(i, kids.length, `${what}: every line and point, nothing else`);
  };
  // The tails' layer in tailsContent's order at zoom 0.5 (the whole map), with and without a comet lit: each launch arc
  // lit or dim, each thin piece (its join with the same paint) or band at its stretch's brightness times the comet's, a
  // glow at GLOW_O of its head's band.
  const tailsOk = (w, what) => {
    const m = w.monitor(), L = m.L, CM = w.mod.comets, Dr = w.mod.draw;
    for (const focus of [null, L.circles.find(c => c.tail && !c.dim && c.up != null)?.id ?? null]) {
      const fam = L.tries?.family === false ? null : CM.familyOf(L.circles, focus), kids = Dr.tailsContent(L, { view: w.mod.canvas.detail(0.5), focus, dots: false }).node.kids;
      let i = 0;
      const next = (kind, color, o, name) => {
        const n = kids[i++];
        assert(n && n.kind === "path" && opv(n, "path").kind === kind && paintOf(n).color === color && near(paintOf(n).o, o, 1e-12), `${what}${focus ? " (one lit)" : ""}: ${name} at ${o} in its paint (${paintOf(n)?.o})`);
        if (o < 1) dim.add(`${name.split(" ").pop()} ${o.toFixed(3)}`);
        return n;
      };
      for (const c of L.circles) {
        if (c.dim) continue;
        const lit = !fam || fam.has(c.id), f = (lit ? 1 : CM.DIM_TAIL) * (c.running ? 1 : 0.5);
        if (c.arc) { next("stroke", c.color, lit ? CM.ARC_LIT : CM.ARC_DIM, `${c.id}'s arc`); said.arcs++; }
        if (!c.tail) continue;
        if (c.tail.line) c.tail.line.forEach((b, k) => {
          const s = next("stroke", c.color, Math.min(1, b.o * f), `${c.id}'s piece`); said.pieces++;
          if (b.join) { const j = next("fill", c.color, Math.min(1, b.o * f), `${c.id}'s join`); assert.equal(paintOf(j), paintOf(s), `${what}: a join painted as its piece`); said.joins++; if (k) said.older++; }
        });
        else {
          if (c.tail.glow) { next("fill", c.color, Math.min(1, CM.GLOW_O * (c.tail.bands[0]?.o ?? 1) * f), `${c.id}'s glow`); said.glows++; }
          for (const b of c.tail.bands) { next("fill", c.color, Math.min(1, b.o * f), `${c.id}'s band`); said.bands++; }
        }
      }
      assert.equal(i, kids.length, `${what}: every arc, piece, join, glow and band, nothing else`);
    }
  };
  // 1. Thin trails (on at first; and a comet zigzagging over five files: joins on its older stretches too), the list's
  // lines: at rest, a row hovered (its line 0.9, its family 0.45, the rest 0.14), and the heads out of view (a point each).
  {
    const Z = JSON.parse(JSON.stringify(FAM)), at = FAM.at, kiro = FAM.procs.find(p => p.name === "kiro");
    Z.procs.push({ ...kiro, id: "9400@1796731729000", pid: 9400, name: "zig", at: "src/c.rs", parent: null, count: 1,
      trail: [["src/a.rs", at - 4000], ["src/d.rs", at - 3000], ["Cargo.toml", at - 2000], ["src/b.rs", at - 1000], ["src/c.rs", at - 100]] });
    const w = await world({ pics: [Z], claim: false }), m = w.monitor(), cv = m.canvas, Dr = w.mod.draw;
    await w.frame();
    assert(m.L.circles.some(c => c.tail?.line) && m.linesDrawn?.length >= 2, "(thin trails and the Inspector's lines drawn)");
    linesOk(w, allPaths(w, "at rest"), "at rest");
    tailsOk(w, "thin trails");
    assert(said.older >= 1, `a join on an older stretch, in that stretch's paint (${said.older} of ${said.joins})`);
    const cargo = m.L.circles.find(c => c.pr.name === "cargo");
    await w.hover(`insp-proc:${cargo.id}`);
    linesOk(w, allPaths(w, "a row hovered"), "a row hovered");
    assert(m.linesDrawn.some(l => l.o === 0.9) && m.linesDrawn.some(l => l.o === 0.14), `a row hovered: its line 0.9, the rest of the list 0.14 (${m.linesDrawn.map(l => l.o)})`);
    await w.hover(`insp-proc:${cargo.id}`, false);
    cv.set({ ...cv.v, x: cv.v.x + 1.5 * cv.w / cv.v.z }, null);
    await w.frame();
    linesOk(w, allPaths(w, "heads out of view"), "heads out of view");
    assert(said.points >= 2, `points toward the heads out of view (${said.points})`);
    // Kept: drawn again, the same paints (none made); each one color and brightness's own.
    const B = S.Background, solid0 = B.solid, layer = () => Dr.tailsContent(m.L, { view: cv.view(), focus: null, dots: false }).node.kids.map(paintOf);
    let made = 0;
    const p0 = layer();
    B.solid = c => { made++; return solid0(c); };
    try {
      const p1 = layer();
      assert(made === 0 && p1.length === p0.length && p1.every((p, i) => p === p0[i]), `drawn again: the same paints, none made (${made})`);
      assert(Dr.pathPaint(cargo.color, 0.25) === Dr.pathPaint(cargo.color, 0.25) && Dr.pathPaint(cargo.color, 0.25) !== Dr.pathPaint(cargo.color, 0.5), "a paint for each color and brightness");
      for (let k = 0; k < Dr.PAINTS_KEPT + 50; k++) Dr.pathPaint("#123456", k / (Dr.PAINTS_KEPT + 50));
      assert(Dr.paintsKept() >= 1 && Dr.paintsKept() <= Dr.PAINTS_KEPT, `kept ${Dr.PAINTS_KEPT} at most (${Dr.paintsKept()})`);
    } finally { B.solid = solid0; }
    noErrors(w);
  }
  // 2. Thin trails off and the glow on: the bands and the glow.
  {
    const w = await world({ pics: [FAM], claim: false, shared: { "comet.try": { glow: true, thin: false } } });
    await w.frame();
    allPaths(w, "bands and glow");
    tailsOk(w, "bands and glow");
    assert(said.bands >= 10 && said.glows >= 3, `bands and glows drawn (${said.bands}, ${said.glows})`);
    noErrors(w);
  }
  // 3. The strip's ties (a folder entered, trails to and from the strip "elsewhere"), on the canvas and on the strip.
  {
    const P = JSON.parse(JSON.stringify(FAM)), at = FAM.at, kiro = FAM.procs.find(p => p.name === "kiro");
    P.files.splice(P.files.findIndex(f => f.path === "src/a.rs"), 0,
      { path: "src/fs", folder: true }, { path: "src/fs/a.rs", did: "write", last: at - 100, score: 3 }, { path: "src/fs/b.rs", did: "read", last: at - 900, score: 1 },
      { path: "src/net", folder: true }, { path: "src/net/tcp.rs", did: "read", last: at - 600, score: 2 }, { path: "src/net/udp.rs", did: "read", last: at - 700, score: 1 });
    const zig = Array.from({ length: 22 }, (_, i) => [i % 2 ? "src/fs/b.rs" : "src/net/udp.rs", at - 3000 + i * 100]);
    P.procs.push({ ...kiro, id: "9300@1796731729000", pid: 9300, name: "out", at: "src/fs/a.rs", trail: [["src/net/tcp.rs", at - 600], ["src/fs/a.rs", at - 100]], parent: null, count: 1 },
      { ...kiro, id: "9302@1796731729000", pid: 9302, name: "long", at: "src/net/tcp.rs", trail: [...zig, ["src/net/tcp.rs", at - 50]], parent: null, count: 1 });
    const w = await world({ pics: [P], claim: true, size: [2600, 1300] }), m = w.monitor();
    S.call(w.root, "event", cx => m.nav.go("src/net", null, cx));
    await w.frame();
    await w.resize(2600, 1300);
    assert(m.L.tied && w.byId("map-ties") && w.byId("strip-ties"), "(the ties drawn on both halves)");
    allPaths(w, "the ties");
    for (const [id, frame] of [["map-ties", "canvas"], ["strip-ties", "strip"]]) {
      const kids = sub(w.byId(id)).filter(n => n.kind === "path"), want = [], mapped = t => !(frame === "canvas" && t.p.strip && t.q.strip);
      for (const tr of m.L.trails) {
        for (const t of tr.ties ?? []) if (mapped(t)) want.push([t.color, t.o]);
        if (tr.olderTies?.ties.some(mapped)) want.push([tr.olderTies.color, tr.olderTies.o]);
      }
      assert(want.length >= 2 && kids.length === want.length && kids.every((n, i) => paintOf(n).color === want[i][0] && paintOf(n).o === want[i][1]),
        `${id}: each tie at its brightness in its paint (${kids.map(n => paintOf(n).o.toFixed(2))} for ${want.map(x => x[1].toFixed(2))})`);
      said.ties += kids.length;
      for (const x of want) if (x[1] < 1) dim.add(`tie ${x[1].toFixed(3)}`);
    }
    assert([...dim].some(d => d.startsWith("tie ")), "a tie dimmer than full");
    noErrors(w);
  }
  const kinds = new Set([...dim].map(d => d.split(" ")[0]));
  assert(["line", "point", "arc", "piece", "join", "band", "glow", "tie"].every(k => kinds.has(k)), `every kind dimmed somewhere (${[...kinds]})`);
  pass(`(OP1) paths' brightness in their paint: every path drawn in the scenes painted with a Background carrying its brightness, none with an opacity of its own (Herdr never paints one; the stub refuses it): the Inspector's ${said.lines} lines (0.14-0.45, the hovered 0.9) and ${said.points} points, ${said.arcs} launch arcs (0.3/0.1), ${said.pieces} thin pieces and ${said.joins} joins (a join its piece's paint), ${said.bands} bands and ${said.glows} glows at their stretches' brightness times the comet's, ${said.ties} ties; ${said.full} others (grid, stars, edges) at full; drawn again the same paints, none made; ${dim.size} brightnesses below full`);
}

// ---- (N1) the nodes (the owner, Dec 10 2026 ~19:05: "The nodes should have a thicker border and much thicker health
// ---- meter", "the health drop on nodes don't look smooth. I want it to look smooth"): every file's, outside box's and
// ---- folder's border 2.5 px at 100% (a sensitive one's a fifth bolder), never under 1.5 px zoomed out, growing with the
// ---- zoom in, the light's outline as wide, the strip's words where they were; the meter 6 px tall at 100% (3 at the
// ---- least), round ends, inside its box clear of its count, its colours as before; its width a native spring (no
// ---- overshoot) to the ticks a second on, given at each warm layout (no extra layout, nothing shared written), a feed
// ---- raising it, none while zooming, at rest again after; its own view, drawn with the world ----
{
  const w = await world({ pics: [FAM], claim: true, shared: { "comet.try": { thin: false } } });
  const m = w.monitor(), L = m.L, D = w.mod.draw;
  assert.deepEqual([D.BOX_EDGE, D.BOX_EDGE_LEAST, D.SENS_EDGE], [2.5, 1.5, 1.2], "2.5 px at 100%, 1.5 at the least, a sensitive box's a fifth bolder");
  for (const z of [0.2, 0.45, 0.6, 0.8, 1, 2.5]) {
    await setView(w, { x: z > 1 ? L.frame.x : 0, y: 0, z });
    const t = w.tree(), want = Math.max(1.5, 2.5 * z), names = 13 * U * z >= 9 - 1e-9;
    let files = 0, cards = 0;
    for (const b of [...L.boxes, ...L.oboxes]) {
      const n = w.byId(b.id, t);
      if (!n) continue;
      if (!names) { if (b.id !== m.sel) assert(!has(n, "border"), `${z}: far out ${b.path} a plain tile`); continue; }
      assert(near(opv(n, "border"), b.sensitive ? 1.2 * want : want, 1e-9), `${z}: ${b.path}'s border ${opv(n, "border")} px (want ${b.sensitive ? 1.2 * want : want})`);
      files++;
    }
    for (const c of L.cards) { const n = w.byId(c.id, t); if (!n) continue; assert(near(opv(n, "border"), want, 1e-9), `${z}: ${c.path}'s border ${opv(n, "border")} px`); cards++; }
    const content = sub(w.byId("map-content", t));
    for (const f of L.fields) {
      const n = content.find(x => has(x, "border") && near(opv(x, "left"), f.x * z, 1e-9) && near(opv(x, "top"), f.y * z, 1e-9) && near(opv(x, "w"), f.w * z, 1e-9));
      if (!n && z > 1) continue;
      assert(n && near(opv(n, "border"), want, 1e-9), `${z}: the folded ${f.path}'s border ${n ? opv(n, "border") : "missing"} px`);
    }
    assert(cards > 0 && (files > 0 || !names), `${z}: (${files} boxes, ${cards} folders seen)`);
    // The light's outline over a box as wide as the box's border.
    const b = L.boxes.find(x => x.did && !x.sensitive && w.byId(x.id, t));
    if (names && b) {
      await w.hover(b.id);
      const ring = w.byId("map-light");
      assert(ring && near(opv(ring, "border"), want, 1e-9), `${z}: the light's outline ${ring ? opv(ring, "border") : "missing"} px`);
      await w.hover(b.id, false);
      // And over a folder's.
      const c = L.cards.find(x => x.kind === "card" && w.byId(x.id, t));
      if (c) {
        await w.hover(c.id);
        const r2 = w.byId("map-light");
        assert(r2 && near(opv(r2, "border"), want, 1e-9), `${z}: the light's outline over ${c.path} ${r2 ? opv(r2, "border") : "missing"} px`);
        await w.hover(c.id, false);
      }
    }
  }
  assert(Math.max(1.5, 2.5 * 1) > 1.5 * U, "(at 100% thicker than a touched box's 1.875 px was)");
  // The picked box far out: a tile outlined as wide.
  await setView(w, { x: 0, y: 0, z: 0.3 });
  const pb = L.boxes.find(x => x.did && !x.sensitive);
  S.call(w.root, "event", cx => { m.sel = pb.id; m.canvas.redraw({ world: true }, cx); });
  await w.frame();
  assert(near(opv(w.byId(pb.id), "border"), 1.5, 1e-9), `far out the picked tile outlined 1.5 px (${opv(w.byId(pb.id), "border")})`);
  // The strip's boxes (drawn at their own size): the same border, their words where they were (the padding gives back what
  // the border took: a touched box's text 1.875 + 12.5 px in, an untouched one's 1 + 12.5, a sensitive one's 2.25 + 12.5).
  {
    const base = { x: 0, y: 0, w: 150 * U, h: 40 * U, s: 1, hot: false, kind: "file", name: "a.rs", bar: 0.5, goal: 0.4 };
    const items = [{ ...base, id: "else:a", path: "a", did: "read", by: "#7aa2f7" }, { ...base, id: "else:b", path: "b", x: 200 * U, did: null, by: null, bar: 0 },
      { ...base, id: "else:c", path: "c", x: 400 * U, did: "read", by: "#7aa2f7", sensitive: true }];
    const el = D.stripEl({ items, circles: [], h: 76 * U, w: 900 * U, compact: false }, { act: { press() {}, clear() {}, hover() {}, pick() {} }, sel: null, space: "s" });
    const kids = el.node.kids.map(k => k.node ?? k), box = id => kids.find(k => S.idOf(k) === id);
    for (const [id, was, now] of [["else:a", 1.5 * U, 2.5], ["else:b", 1, 2.5], ["else:c", 1.8 * U, 3]]) {
      const n = box(id);
      assert(n && near(opv(n, "border"), now, 1e-9) && near(opv(n, "border") + opv(n, "px"), was + 10 * U, 1e-9), `the strip's ${id}: border ${opv(n, "border")}, its words ${opv(n, "border") + opv(n, "px")} px in (were ${was + 10 * U})`);
    }
    const sm = kids.find(k => String(S.idOf(k) ?? "").startsWith("strip-meter:else:a~"));
    assert(sm && near(opv(sm, "h"), 6, 1e-9) && near(opv(sm, "top"), 40 * U - 6 * U - 3, 1e-9) && sm.ops.some(o => o[0] === "spring" && o[1] === "width"), "the strip's meter 6 px, round, gliding, clear of its border");
    assert(near(opv(sm, "w"), 0.4 * (150 * U - 20 * U), 1e-9), "the strip's meter at its goal");
  }
  noErrors(w);
  pass("(N1) the nodes' borders: every file's, outside box's, folder's and folded folder's border 2.5 px at 100% (a sensitive one's 3), thinned with the zoom never under 1.5 px, growing with it zoomed in; far out plain tiles, the picked one outlined 1.5 px; the light's outline as wide as the box's; the strip's boxes too, their words where they were");
}
{
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor(), L = m.L, D = w.mod.draw, look = w.mod.look;
  assert.deepEqual([D.METER_H, D.METER_LEAST], [6, 3], "6 px tall at 100%, 3 at the least");
  for (const z of [0.3, 0.6, 1, 2]) {
    await setView(w, { x: z > 1 ? L.frame.x : 0, y: 0, z });
    const t = w.tree(), mh = Math.max(3, 6 * z), edge = 13 * U * z >= 9 - 1e-9 ? Math.max(1.5, 2.5 * z) : 0, meters = sub(w.byId("map-meters", t));
    let seen = 0;
    for (const b of [...L.cards, ...L.boxes, ...L.oboxes]) {
      const card = b.kind === "card" || b.kind === "folded", color = card ? look.touchColor(b) ?? look.MUTED : b.sensitive ? look.RED : look.touchColor(b);
      const n = meters.find(x => String(S.idOf(x) ?? "").startsWith(`meter:${b.id}~`));
      const inView = z <= 1 && 3 * U * z >= 1;
      if (!(color && b.bar > 0)) { assert(!n, `${z}: ${b.path} no meter`); continue; }
      if (!inView && !n) continue;
      assert(n, `${z}: ${b.path}'s meter`);
      seen++;
      const x = opv(n, "left"), y = opv(n, "top"), wd = opv(n, "w"), h = opv(n, "h");
      assert(near(h, mh, 1e-9) && near(opv(n, "rounded"), mh / 2, 1e-9) && wd >= mh - 1e-9 && opv(n, "opacity") === 0.85 && opv(n, "bg") === color, `${z}: ${b.path}'s meter ${h} px, round, ${opv(n, "bg")}`);
      assert(x >= b.x * z + edge - 1e-9 && x + wd <= (b.x + b.w) * z - edge + 1e-9 && y >= b.y * z + edge - 1e-9 && y + h <= (b.y + b.h) * z - edge + 1e-9, `${z}: ${b.path}'s meter inside its box`);
      if (!card) {
        // Clear of its count (31 px up, 19 tall at 100%), as before.
        assert(y >= (b.y + b.h - 12 * U) * z - 1e-9, `${z}: ${b.path}'s meter under its count`);
        assert(near(x, (b.x + 12 * U) * z, 1e-9) && near(y + h / 2, (b.y + b.h - 7.5 * U) * z, 1e-9), `${z}: ${b.path}'s meter where the 3 px one's middle was`);
      } else assert(near(x, (b.x + 16 * U) * z, 1e-9) && near(y + h / 2, (b.y + 34.5 * U) * z, 1e-9) && y >= (b.y + 30 * U) * z, `${z}: ${b.path}'s meter under its title where the 3 px one's middle was`);
    }
    assert(seen > 0 || 3 * U * z < 1, `${z}: (${seen} meters seen)`);
    // Nothing of the meters in the world part any more (their own view, drawn with it).
    assert(!sub(w.byId("map-content", t)).some(n => opv(n, "opacity") === 0.85 && has(n, "rounded") && near(opv(n, "h") ?? 0, mh, 1e-9)), `${z}: no meter left in the world`);
  }
  noErrors(w);
  pass("(N1) the meter much thicker: 6 px tall at 100% (3 px at the least far out), its ends round, at least as wide as tall, inside its box and clear of its count, its middle where the 3 px one's was (a folder's under its title), in the colour of what touched it last at 0.85; a layer of its own over the map's parts");
}
{
  const w = await world({ pics: [FAM], claim: true });
  await w.frame();
  const m = w.monitor(), D = w.mod.draw, M = 180, track = b => b.w - 24 * U;
  await setView(w, { x: 0, y: 0, z: 1 });
  const meterOf = (b, t = w.tree()) => sub(w.byId("map-meters", t)).find(x => String(S.idOf(x) ?? "").startsWith(`meter:${b.id}~`));
  const B = () => m.L.boxes.find(b => b.path === "src/a.rs");
  assert(m.filters.last.decaying && m.filters.last.next.has("src/a.rs"), "(src/a.rs loses ticks)");
  let b = B(), n = meterOf(b);
  const spring = n.ops.find(o => o[0] === "spring" && o[1] === "width");
  assert(spring && spring[2].damping === 1 && spring[2].response === 2000 && !n.ops.some(o => o[0] === "transition"), `its width a native spring with no overshoot (${JSON.stringify(n.ops.filter(o => o[0] === "spring" || o[0] === "transition"))})`);
  // Its goal the ticks a second on, to a fraction of a tick: between one and two ticks under its whole ticks now.
  assert(b.goal < b.bar && b.bar - b.goal >= 1 / M - 1e-9 && b.bar - b.goal < 2 / M, `its goal a second on (${b.bar * M} now, ${b.goal * M} then)`);
  assert(near(opv(n, "w"), Math.max(6, b.goal * track(b)), 1e-9), `drawn at its goal (${opv(n, "w")})`);
  // To a fraction of a tick: the copy's Health a second on, not counted in whole ticks; a folder's its best file's.
  // ((The fake clock's layouts come 0.3 s past a tick of src/a.rs's: its goal 0.7 into one.))
  assert(near(b.goal * M - Math.floor(b.goal * M), 0.7, 1e-6) && m.filters.health.exact(b.path, m.now(), 1) % 1 !== 0, `its goal ${b.goal * M} ticks: the exact ticks a second on, not whole ones`);
  assert(m.L.cards.some(c => c.kind === "card" && !m.filters.last.ticks.has(c.path) && c.bar > 0 && c.goal < c.bar), "an open folder's meter glides with its best file's");
  // Near its end a round dot as wide as tall.
  const dot = D.metersContent({ w: 900, h: 900, cards: [], boxes: [{ id: "file:d", kind: "file", x: 0, y: 0, w: 172, h: 95, bar: 0.01, goal: 0.001, did: "read", by: "#7aa2f7" }], oboxes: [] }, {}).node.kids[0];
  assert(dot && near(opv(dot.node ?? dot, "w"), 6, 1e-9), `near its end a round dot (${dot && opv(dot.node ?? dot, "w")})`);
  // A second on (the warm loop's layout): a tick's worth less, the same id (it glides on), one layout a second, the meters'
  // view drawn again with the world, nothing shared written.
  let layouts = 0;
  const relayout = m.relayout.bind(m);
  m.relayout = (...a) => { layouts++; return relayout(...a); };
  const writes0 = (w.h.sharedWrites ?? []).length, id0 = S.idOf(n), w0 = opv(n, "w");
  const widths = [];
  for (let k = 0; k < 3; k++) {
    await w.frame(1000);
    assert(w.rendered.some(v => v.constructor.name === "MetersPart"), `second ${k + 1}: the meters drawn again`);
    const nk = meterOf(B());
    assert(nk && S.idOf(nk) === id0 && nk.ops.some(o => o[0] === "spring" && o[1] === "width"), `second ${k + 1}: the same meter (${S.idOf(nk)}), still a spring`);
    widths.push(opv(nk, "w"));
  }
  const tickW = track(b) / M;
  assert(widths.every((x, i) => near((i ? widths[i - 1] : w0) - x, tickW, 1e-6)), `a tick's worth (${tickW.toFixed(3)} px) less each second: ${[w0, ...widths].map(x => x.toFixed(3))}`);
  assert.equal(layouts, 3, `one layout a second, no more (${layouts})`);
  assert.equal((w.h.sharedWrites ?? []).length, writes0, "nothing shared written");
  m.relayout = relayout;
  // A feed: one more touch of it raises its goal; it glides up (the same spring).
  {
    const P = JSON.parse(JSON.stringify(FAM)), now = m.now(), f = P.files.find(x => x.path === "src/a.rs");
    f.who[0][2] += 1; f.who[0][3] = now; f.last = now; P.seq += 1; P.at = now;
    const before = opv(meterOf(B()), "w");
    w.core.push(P);
    await w.frame();
    const nf = meterOf(B());
    assert(nf && opv(nf, "w") > before && nf.ops.some(o => o[0] === "spring" && o[1] === "width"), `fed: its meter grows, gliding (${before.toFixed(2)} -> ${nf ? opv(nf, "w").toFixed(2) : "missing"})`);
  }
  // While the view zooms: no spring (its width follows the zoom at once); settled, the spring back, at rest.
  {
    const r = m.canvas.v;
    await wheelAt(w, { x: 300, y: 300 }, { x: 0, y: 70 }, { platform: true });
    const nz = meterOf(B());
    assert(m.canvas.zooming && nz && !nz.ops.some(o => o[0] === "spring" || o[0] === "transition"), `zooming: no glide (${m.canvas.zooming})`);
    assert(near(opv(nz, "w"), Math.max(Math.max(3, 6 * m.canvas.v.z), B().goal * track(B()) * m.canvas.v.z), 1e-9), "at the new zoom at once");
    await w.frame(w.mod.canvas.SETTLE_MS + 20);
    assert(!m.canvas.zooming && meterOf(B()).ops.some(o => o[0] === "spring" && o[1] === "width"), "settled: the spring back");
    assert(r.z !== m.canvas.v.z, "(zoomed)");
  }
  // A box or folder drawn another size (packed places) starts at rest: the track's width is in the meter's id.
  {
    const c = { id: "dir:x", kind: "card", x: 0, y: 0, w: 300, h: 200, bar: 0.5, goal: 0.4, did: "read", by: "#7aa2f7" };
    const ids = [300, 400].map(cw => S.idOf(D.metersContent({ w: 900, h: 900, cards: [{ ...c, w: cw }], boxes: [], oboxes: [] }, {}).node.kids[0]));
    assert(ids[0] !== ids[1] && ids.every(i => i.startsWith("meter:dir:x~")), `another size, another id (${ids})`);
  }
  // Stopped (the slider's ‖): nothing loses ticks, every goal its bar, nothing glides on.
  {
    const w2 = await world({ pics: [FAM], claim: true, shared: { "comet.ticks": { tick_s: null } } });
    await w2.frame();
    const m2 = w2.monitor();
    assert(!m2.filters.last.decaying && !m2.filters.last.next.size && m2.L.boxes.every(x => x.goal === undefined || near(x.goal, x.bar, 1e-12)), "stopped: every meter at its bar, none to glide to");
    noErrors(w2);
  }
  // H2's held box: at 0, no meter (as before).
  assert.equal(D.metersContent({ w: 900, h: 900, cards: [], boxes: [{ id: "file:h", kind: "file", x: 0, y: 0, w: 172, h: 95, bar: 0, goal: 0, did: "read", by: "#7aa2f7", held: true }], oboxes: [] }, {}).node.kids.length, 0, "a held box at 0: no meter");
  noErrors(w);
  pass("(N1) the meter's drop smooth: its width a native spring (no overshoot, 2 s response) to the ticks a second on (between one and two ticks under its whole ticks now), given at each warm layout (one a second, the same id, a tick's worth less each second); no extra layout and nothing shared written; a feed raises it and it glides up; while the view zooms no spring (it follows the zoom at once), settled the spring back; another size another id (it never glides past its box's edge); stopped, none to glide to; a held box at 0 none; the meters' own view drawn with the world");
}

// ---- (LM1) the Look menu (the owner, Dec 10 2026 ~19:05: "none of the ui changes actually look like they are doing
// ---- anything"; "I'm good with the suggestions"): a palette button left of the gear opens comet's own menu under it,
// ---- drawn by comet (no overlay, nothing dimmed): the trails' switches, Trail style, Trail fade, Moving dots, the Try
// ---- switches, the presets; a click changes it at once and the menu stays; its keys (j k, ⏎ Space, ← →, Esc, T);
// ---- hover words on the hint line; it closes on Esc, a click outside it, the button or T again; one menu at a time;
// ---- in a short pane the rows that fit, the wheel moving them ----
{
  const w = await world({ pics: [FAM], claim: true }), m = w.monitor(), M = w.mod.main;
  await w.frame();
  const ids = () => w.ids(x => x.startsWith("look-row:"));
  assert(w.byId("top-look") && !w.byId("look-menu"), "the palette button in the top bar, the menu closed");
  const topIds = w.ids(x => x.startsWith("top-"));
  assert.equal(topIds.indexOf("top-look") + 1, topIds.indexOf("top-gear"), "left of the gear");
  await w.moveTo(["top-look"]);
  assert.deepEqual([m.H?.text, m.H?.click], ["The look", "the menu"], "its words: The look · click: the menu");
  await w.moveTo([]);
  const overlays = w.h.overlays.length;
  await w.click("top-look");
  const menu = w.byId("look-menu");
  assert(menu && m.look, "a click opens it");
  assert.equal(w.h.overlays.length, overlays, "comet's own menu: no Herdr overlay (nothing dimmed)");
  assert.deepEqual(ids(), M.LOOK.map(x => `look-row:${x.id}`), "every item, in order: thin trails, thick tails, glow, trail style, trail fade, moving dots, arcs, lines, sizes, family, rest, wrappers, +N, presets");
  assert.equal(opv(menu, "right"), Math.max(8 * U, m.menuAt.look), `under the button: its right edge at the button's (${m.menuAt.look})`);
  assert(opv(w.byId("top-look"), "bg") !== "transparent" && opv(w.byId("top-look"), "bg") === w.mod.look.RAISED, "the button lit while it's open");
  assert(text(w.byId("look-row:thick")).includes("(with Thin trails off)") && text(w.byId("look-row:glow")).includes("(with Thin trails off)"), "thick tails and glow say they need thin trails off");
  // A switch: a click changes it at once (the map laid out again in that click), the menu staying.
  const L0 = m.L;
  assert(m.L.tries.thin === true, "(thin trails on at first)");
  w.bubble(w.byId("look-row:thin"), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  w.bubble(w.byId("look-row:thin"), "on_click", { click_count: 1, modifiers: {} });
  assert(w.h.shared.get("comet.try")?.thin === false && m.L !== L0 && m.L.tries.thin === false, "thin trails off: written, and the map laid out again in the click itself");
  await w.frame();
  assert(w.byId("look-menu") && m.look, "the menu stays open after a click on an item");
  assert(opv(w.byId("look-pill:thin"), "bg") !== opv(w.byId("look-pill:thick"), "bg"), "its pill drawn off (thick tails' on)");
  // Hover words.
  await w.moveTo(["look-row:arcs"]);
  assert(m.H?.text?.startsWith("Launch arcs: ") && m.H?.click === "switch it off", `a row's words on the hint line (${m.H?.text})`);
  await w.moveTo([]);
  // The keyboard: j k move (the row lit), ⏎ switches, ← → the fade's − +, Esc closes.
  assert.equal(m.look.at, 0, "(the keyboard on the first row: the one clicked)");
  await w.key("j");
  assert.equal(m.look.at, 1, "j: the next row");
  assert.equal(opv(w.byId("look-row:thick"), "bg"), w.mod.look.RAISED, "the keyboard's row lit");
  assert(m.H?.text?.startsWith("Thick tails: "), "its words on the hint line while the pointer is on nothing");
  await w.key("k");
  await w.key("enter");
  assert(w.h.shared.get("comet.try")?.thin === true && m.L.tries.thin === true, "⏎ switches it back on");
  await w.key("space");
  assert(m.L.tries.thin === false, "Space too");
  await w.key("space");
  for (let i = 0; i < 4; i++) await w.key("down");
  assert.equal(M.LOOK[m.look.at].id, "trail-fade", "(on Trail fade)");
  assert.equal(text(w.byId("look-value:trail-fade")), "25%", "25% at first");
  await w.key("left");
  assert(w.h.shared.get("comet.fade") === 0.2 && m.L.fade === 0.2 && text(w.byId("look-value:trail-fade")) === "20%", "← less: 20%, laid out at once");
  await w.key("right"); await w.key("right");
  assert(w.h.shared.get("comet.fade") === 0.3 && m.L.fade === 0.3, "→ more: 30%");
  await w.click("look-less:trail-fade");
  assert(w.h.shared.get("comet.fade") === 0.25, "its − too");
  // Trail style (comet-core's): a click on dots asks comet-core, the tails drawn as dots as soon as it answers.
  const calls = w.core.calls.length;
  await w.click("look-opt:trail-style:dots");
  await w.frame();
  assert.deepEqual(w.core.calls.slice(calls), [["settings", "trail-style", "dots"]], "dots: settings trail-style dots, nothing else asked");
  assert(m.trailStyle === "dots" && text(w.byId("look-row:trail-style")).includes("dots"), "drawn as dots once comet-core takes it");
  const sat = w.h.shared.get("comet.settings.at");
  assert(Number.isFinite(sat?.at) && sat?.answer?.trail_style === "dots", "comet.settings.at carries comet-core's answer for the other copies");
  // Moving dots: on.
  await w.click("look-row:grid-motion");
  await w.frame();
  assert(w.core.settings.grid_motion === true && m.filters.settings.grid_motion === true, "Moving dots on (comet-core's grid-motion on)");
  // A preset: Classic, then Default again; custom while the values are none.
  const lit = name => opv(w.byId(`look-preset:${name}`), "font_weight") === 700;
  assert(!lit("Default") && opv(w.byId("look-preset-custom"), "font_weight") === 700, "custom lit: dots and moving dots are no preset's");
  await w.click("look-preset:Classic");
  await w.frame(); await w.frame();
  assert(lit("Classic") && !lit("Default") && m.L.tries.thin === false && m.L.tries.arcs === false && m.trailStyle === "dots" && m.filters.settings.grid_motion === false, "Classic: lit, its look drawn");
  await w.click("look-preset:Default");
  await w.frame(); await w.frame();
  assert(lit("Default") && m.L.tries.thin === true && m.trailStyle === "lines" && w.h.shared.get("comet.fade") === 0.25, "Default again");
  // (The Trail fade is a preset's too: another one is custom.)
  await w.click("look-less:trail-fade");
  assert(!lit("Default") && opv(w.byId("look-preset-custom"), "font_weight") === 700, "Default but a 20% fade: custom");
  await w.click("look-more:trail-fade");
  assert(lit("Default"), "(25% again: Default)");
  // (A switch written elsewhere, by another copy's menu or the settings window: the open menu shows it.)
  const off = opv(w.byId("look-pill:glow"), "bg");
  S.setShared("comet.try", { ...(w.h.shared.get("comet.try") ?? {}), arcs: false });
  await w.frame(); await w.frame(16);
  assert(m.look && opv(w.byId("look-pill:arcs"), "bg") === off && m.L.tries.arcs === false, "a switch written elsewhere: the open menu shows it off, the map without arcs");
  S.setShared("comet.try", { ...(w.h.shared.get("comet.try") ?? {}), arcs: true });
  await w.frame(); await w.frame(16);
  // Closing: Esc; T opens and closes it; the button again; a click outside it.
  await w.key("escape");
  assert(!m.look && !w.byId("look-menu"), "Esc closes it");
  await w.key("T", { key: "t", key_char: "T", modifiers: { shift: true } });
  assert(m.look, "T opens it");
  await w.key("T", { key: "t", key_char: "T", modifiers: { shift: true } });
  assert(!m.look, "T again closes it");
  await w.click("top-look");
  await w.click("top-look");
  assert(!m.look, "the button again closes it");
  await w.click("top-look");
  await w.press("comet-body");
  assert(!m.look, "a press outside it closes it");
  // One menu at a time: @ closes it; it closes e's menu.
  await w.click("top-look");
  await w.key("@", { key_char: "@" });
  assert(m.menu?.kind === "mark" && !m.look, "@'s list closes it");
  await w.key("escape");
  await w.key("e", { key_char: "e" });
  assert(m.filters.menu, "(e's menu)");
  await w.click("top-look");
  assert(m.look && !m.filters.menu && !w.byId("kind-menu"), "it closes e's menu");
  noErrors(w);
  // A short pane: the rows that fit, the keyboard's among them; the wheel moves them.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const p = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, size: [700, 420], claim: false, shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  const pm = p.monitor();
  await p.frame();
  await p.click("top-look");
  const shownRows = () => p.ids(x => x.startsWith("look-row:"));
  const r0 = shownRows();
  assert(pm.look && r0.length >= 2 && r0.length < M.LOOK.length, `a short pane: the rows that fit (${r0.length} of ${M.LOOK.length})`);
  const used = M.LOOK.length * (w.mod.draw.LOOK_ROW + 2 * U) + 24 * U;
  assert(r0.length * (w.mod.draw.LOOK_ROW + 2 * U) + 34 * U <= 420 / 1 - w.mod.look.PANE_TOP_H - w.mod.look.PANE_HINT_H, `they fit above the hint line (all would take ${used.toFixed(0)} px)`);
  p.fire(p.byId("look-menu"), "on_scroll_wheel", { delta: { x: 0, y: -40 } });
  await p.frame();
  const r1 = shownRows();
  assert(r1[0] !== r0[0] && r1[0] === r0[1], "the wheel: a row further");
  for (let i = 0; i < M.LOOK.length && pm.look.at !== M.LOOK.length - 1; i++) await p.key("down");
  assert(shownRows().includes("look-row:presets") && pm.look.at === M.LOOK.length - 1, "the keyboard's row kept among those shown (the presets, last)");
  // A narrowing pane's buttons: the gear gives way before the Look button (T stays).
  let lookAlone = 0;
  for (let W = 360; W <= 760; W += 8) {
    await p.resize(W, 420);
    const ids = p.ids(x => x.startsWith("top-"));
    assert(!(ids.includes("top-gear") && !ids.includes("top-look")), `${W} px: the gear goes first (${ids})`);
    if (ids.includes("top-look") && !ids.includes("top-gear")) lookAlone++;
  }
  assert(lookAlone > 0, `(some widths keep the Look button without the gear: ${lookAlone})`);
  noErrors(p);
  pass("(LM1) the Look menu: the palette button left of the gear (its words: The look · the menu) opens comet's own menu under it, no overlay, the button lit; every item in order (thick tails and glow say they need thin trails off); a click on a switch writes it and lays the map out in that click, the menu staying; a row's words on the hint line, the keyboard's row's while the pointer is on nothing; j k, ⏎ and Space, ← → the fade's − +; trail style and moving dots through comet-core, drawn as it answers, its answer shared; presets lit, custom when none, Classic and Default applied; Esc, T, the button again and a press outside close it; @'s list and e's menu one at a time with it; a short pane's rows that fit, the wheel moving them, the keyboard's row kept in view");
}

// ---- (LM1) every setting shown at once (the owner: "as soon as I do something in settings, I should instantly see the
// ---- change, even if the things are already drawn on screen. Like if I choose thick lines then all thin lines instantly
// ---- become thick"): with the picture held back (no new one comes), each setting changed in comet's settings window
// ---- or the Look menu changes what's drawn within one frame of the change (comet-core's settings as soon as it takes
// ---- them: comet.settings.at carries its answer, so no copy asks it again); nothing changes by itself meanwhile ----
{
  // What's drawn under the top bar (the map's column, the Inspector, the lines), as text.
  const sigOf = w => {
    const out = [], skip = (_k, v) => typeof v === "function" ? undefined : v && typeof v === "object" && "ops" in v && "kids" in v ? `[${S.idOf(v) ?? v.kind}]` : v;
    const go = n => { if (n == null) return; if (typeof n !== "object") { out.push(String(n)); return; }
      let ops; try { ops = JSON.stringify(n.ops, skip); } catch { ops = String(n.ops.length); }
      out.push(`${S.idOf(n) ?? ""}|${n.kind ?? ""}|${ops}`); for (const k of n.kidsResolved ?? []) go(k); };
    go(w.byId("comet-body"));
    return out.join("\n");
  };
  const mk = async (opts = {}) => {
    const w = await world({ pics: [FAM], claim: true, ...opts, shared: { "comet.ticks": { tick_s: null }, ...(opts.shared ?? {}) } });
    await w.frame(); await w.frame(16);
    return w;
  };
  // comet's settings window over W (its copy drawn by hand, as Herdr would), at section SEC.
  const win = async (w, sec) => {
    S.call(w.root, "event", cx => w.monitor().settings(cx));
    const spec = w.h.overlays.at(-1), copy = S.open(w.mod.main.default, spec.props);
    w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: `ov-lm${w.h.overlays.length}` };
    const W = { t: null };
    W.draw = async () => { await S.settle(); S.draw(copy); W.t = S.tree(copy); return W.t; };
    W.click = async id => { const n = W.t.all.find(x => S.idOf(x) === id); assert(n, `${id} drawn in the settings window`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); await W.draw(); };
    await W.draw(); await W.draw();
    await W.click(`settings-section-${sec}`);
    return W;
  };
  let checked = 0;
  // CHANGE made (the window's click or the menu's): drawn again within one frame, the picture the same, comet-core not
  // asked for its settings again; nothing changed by itself in the frame before.
  const shows = async (w, what, change) => {
    const m = w.monitor(), pic0 = m.pic;
    await w.frame(16);
    const before = sigOf(w);
    await w.frame(16);
    assert.equal(sigOf(w), before, `${what}: (nothing changes by itself)`);
    const n0 = w.core.calls.length;
    await change();
    // (The stub draws the monitor's root at a frame's end: that draw is Herdr's redraw of every copy on the shared
    // write, where the monitor sees the change; one frame on, it shows.)
    await w.frame();
    await w.frame(16);
    assert(m.pic === pic0, `${what}: (the picture held back)`);
    assert.notEqual(sigOf(w), before, `${what}: drawn again within one frame of the change`);
    assert(!w.core.calls.slice(n0).some(c => c[0] === "settings" && c.length === 1), `${what}: comet-core not asked for its settings again (${JSON.stringify(w.core.calls.slice(n0))})`);
    checked++;
  };
  // The Map section's engine settings and Trail fade, from the window.
  {
    const w = await mk(), W = await win(w, "map");
    await shows(w, "trail style (window)", () => W.click("settings-trail-style-dots"));
    assert(w.monitor().trailStyle === "dots", "(dots)");
    await shows(w, "trail fade (window)", () => W.click("settings-trail-fade-less"));
    await shows(w, "moving dots (window)", () => W.click("settings-row-grid-motion"));
    assert(w.monitor().filters.settings.grid_motion === true, "(moving dots on)");
    // A preset picked in the window: its batch's answer taken at once too (Classic: the grid still again, its Try switches).
    await shows(w, "a preset (window)", () => W.click("settings-preset-classic"));
    assert(w.monitor().filters.settings.grid_motion === false && w.monitor().L.tries.arcs === false, "(Classic's look)");
    noErrors(w);
  }
  // Places: the touched view (packed lays out only the boxes shown), on a picture with boxes the touched view leaves out.
  {
    const D = deep(), w = await mk({ spaces: [riftSpace({ id: D.space.id })], pics: [D], whole: false }), W = await win(w, "map");
    assert(!w.monitor().filters.whole, "(the touched view)");
    await shows(w, "places (window)", () => W.click("settings-places-packed"));
    noErrors(w);
  }
  // Which comets win: two comets shown, on a picture where the busiest two aren't the two most recent.
  {
    const P = picture("scene-busiest"), w = await mk({ spaces: [riftSpace({ id: P.space.id })], pics: [P] }), m = w.monitor();
    for (let i = 0; i < 40 && m.filters.count !== 2; i++) await w.key("{", { key_char: "{" });
    assert.equal(m.filters.count, 2, "(two comets)");
    const W = await win(w, "map");
    await shows(w, "which comets win (window)", () => W.click("settings-rank-recent"));
    noErrors(w);
  }
  // The Ticks: the start, the feed, the tick.
  {
    const w = await mk(), W = await win(w, "ticks");
    await shows(w, "ticks to start (window)", () => W.click("settings-ticks-start-more"));
    await shows(w, "a tick every (window)", () => W.click("settings-ticks-tick-less"));
    noErrors(w);
  }
  // Every Try switch from the window (thick tails and the glow with thin trails off; family dimming with a comet picked;
  // idle agents rest once kiro has rested).
  {
    const w = await mk(), m = w.monitor(), W = await win(w, "try");
    const kiro = m.L.circles.find(c => c.pr.name === "kiro");
    // (The lines run from the Inspector's comet list: nothing picked.)
    await shows(w, "lines (window)", () => W.click("settings-row-try-lines"));
    S.call(w.root, "event", cx => m.select(`circle:${m.L.circles.find(c => c.pr.name === "cargo").id}`, cx));
    await w.frame(3200);
    assert(kiro && m.L.circles.find(c => c.pr.name === "kiro")?.rest, "(kiro resting)");
    for (const k of ["thin", "thick", "glow", "arcs", "wrappers", "family", "rest", "sizes"]) await shows(w, `${k} (window)`, () => W.click(`settings-row-try-${k}`));
    noErrors(w);
  }
  // The Look menu: a switch and Trail fade drawn in the click itself; comet-core's in the frame it answers.
  {
    const w = await mk(), m = w.monitor();
    await w.click("top-look");
    for (const id of ["thin", "thick", "glow", "trail-style", "grid-motion", "arcs", "lines", "sizes"]) await shows(w, `${id} (Look menu)`, () => w.click(`look-row:${id}`));
    await shows(w, "trail fade (Look menu)", () => w.click("look-more:trail-fade"));
    await shows(w, "a preset (Look menu)", () => w.click("look-preset:Classic"));
    noErrors(w);
  }
  pass(`(LM1) every setting shown at once: with the picture held back, ${checked} changes (trail style, trail fade, moving dots, places, which comets win, the ticks, every Try switch, from the settings window; the Look menu's switches, fade and a preset) each drawn again within one frame, comet-core never asked for its settings again (comet.settings.at carries its answer); nothing changed by itself before`);
}

// ---- (FW1) follow with the comet count: follow only ever follows a comet drawn on the map now, the first of those by
// ---- the rank the count uses, and re-aims at once when the count, the rank, the search or the kinds change which show ----
// The owner (Dec 10 2026, ~19:30): "I think follow does not work properly when I set different comet counts". FAM with
// cargo the busiest, then rustc, nvim, claude, mdworker; the most recently active the other way round (nvim first).
// Each check failed on 9dc9fa7 where it says "(9dc9fa7: ...)". (FW1_SOFT=1: every check run, the failing ones listed.)
{
  const bad = [], ok = (c, what) => { if (c) return; if (process.env.FW1_SOFT) { bad.push(what); return; } assert.fail(what); };
  let seq = FAM.seq, at = FAM.at;
  const BUSY = { cargo: 40, rustc: 30, nvim: 20, claude: 10, mdworker: 5 }, RECENT = { nvim: 50, claude: 60, mdworker: 70, rustc: 80, cargo: 90 };
  // A picture: each one's busyness, and its last touch RECENCY ms before the picture's time (on the file it's on).
  const series = ({ busy = BUSY, recent = RECENT, edit } = {}) => { const p = JSON.parse(JSON.stringify(FAM)); p.seq = ++seq; p.at = at; const P = n => p.procs.find(x => x.name === n);
    for (const [n, v] of Object.entries(busy)) { const pr = P(n); pr.last30.read[pr.last30.read.length - 1] = v; }
    for (const [n, ms] of Object.entries(recent)) { const pr = P(n); pr.trail.push([pr.at, at - ms]); }
    edit?.(p, P); return p; };
  const w = await world({ pics: [series()] });
  await w.frame(600);
  const m = w.monitor(), cv = m.canvas, V = w.mod.view, ev = f => S.call(w.root, "event", f);
  const push = async (o, ms = 0) => { if (ms) await w.frame(ms); at += Math.max(ms, 100); w.core.push(series(o)); await w.frame(); return w.frame(10); };
  const cOf = id => m.L.circles.find(c => c.id === id), idOf = n => m.L.circles.find(c => c.pr?.name === n)?.id, nameOf = id => cOf(id)?.pr?.name ?? id;
  const live = () => m.L.circles.filter(c => !c.dim && c.running);
  const first = () => { const l = live(); return l.length ? V.ranked(l.map(c => c.pr), m.filters.settings.rank)[0].id : null; };
  const names = () => live().map(c => c.pr.name).join(", ");
  // (Following the count's first: drawn now, not a dim head, the first of those shown by the count's rank.)
  const follows = (n, what) => ok(cv.aim === idOf(n) && cOf(cv.aim) && !cOf(cv.aim).dim && cv.aim === first(), `${what}: follows ${n}, the first shown by ${m.filters.settings.rank} (follows ${nameOf(cv.aim)}; shown ${names()})`);
  const setCount = n => ev(cx => { m.filters.count = n; m.filters.changed(null, cx); });
  const rank = async r => { w.core.settings.rank = r; S.setShared("comet.settings.at", Date.now() + 1); await w.frame(); await w.frame(10); assert.equal(m.filters.settings.rank, r, `(rank ${r})`); };
  const Fr = () => cv.free(), W = () => Fr().w, scr = (c, v = cv.v) => ({ x: (c.x - v.x) * v.z, y: (c.y - v.y) * v.z });
  const mid = c => near(scr(c).x, Fr().x + W() / 2, 1) && near(scr(c).y, Fr().y + Fr().h / 2, 1);
  const hint = () => text(w.byId("hint-text"));
  // (Follow turned off and on: the first now, no lead kept from before.)
  const refollow = async () => { ev(cx => cv.setFollow(false, cx)); ev(cx => cv.setFollow(true, cx)); await w.frame(100); };
  await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } }); await w.frame(700);
  assert(cv.followOn, "(following)");
  follows("cargo", "busiest, every comet");
  // 1. The counts 5, 3, 1 and all, busiest: cargo, the count's first, each time (no picture needed); a picture on keeps it.
  for (const n of [5, 3, 1, null]) {
    setCount(n); await w.frame();
    ok(m.L.circles.filter(c => !c.dim).length <= (n ?? Infinity) + 0, `(count ${n}: at most ${n} drawn)`);
    follows("cargo", `count ${n ?? "all"}, busiest`);
    await push(); follows("cargo", `count ${n ?? "all"}, busiest, a picture on`);
  }
  // 2. "Which comets win" the most recent: the first of those shown by it, at once, whatever the count (every comet shown
  // the same: the rank changed what first is). (9dc9fa7: cargo kept 3 s, every comet shown.)
  await rank("recent");
  follows("nvim", "the rank turned to the most recent, every comet");
  await refollow();
  ok(hint().startsWith("Follow: the view keeps the picked comet, else the most recently active shown, in view"), `F's words say which (${hint()})`);
  for (const n of [5, 3, 1, null]) { setCount(n); await w.frame(); follows("nvim", `count ${n ?? "all"}, most recent`); await push(); follows("nvim", `count ${n ?? "all"}, most recent, a picture on`); }
  setCount(3); await w.frame();
  await rank("busiest");
  follows("cargo", "count 3, the rank back to the busiest");
  setCount(null); await w.frame(); await push();
  // 3. The count lowered while another leads: the count's own first at once (9dc9fa7: cargo kept, as rustc had led < 3 s).
  await push({ busy: { ...BUSY, rustc: 90 } });
  ok(cv.aim === idOf("cargo"), `rustc busier, every comet shown: cargo still followed for now (${nameOf(cv.aim)})`);
  // (A change that leaves the same comets shown keeps the rule: the whole space, a count of 20 with fewer drawn.)
  ev(cx => m.filters.toggleWhole(cx)); await w.frame();
  ev(cx => { m.filters.count = 20; m.filters.changed(null, cx); }); await w.frame();
  ok(cv.aim === idOf("cargo"), `the whole space and a count of 20, the same comets shown: cargo still followed for now (${nameOf(cv.aim)})`);
  ev(cx => m.filters.toggleWhole(cx)); setCount(null); await w.frame();
  setCount(3); await w.frame();
  follows("rustc", "count 3 while rustc leads");
  // (Count 3, cargo the first again, rustc kept for now: the whole space, the same comets shown (their dim heads too),
  // keeps rustc.)
  await push();
  ok(cv.aim === idOf("rustc") && m.L.circles.some(c => c.dim && c.running), `(count 3, cargo the first again: rustc kept for now, a dim head drawn: ${nameOf(cv.aim)})`);
  ev(cx => m.filters.toggleWhole(cx)); await w.frame();
  ok(cv.aim === idOf("rustc"), `count 3, the whole space: the same comets shown, rustc kept for now (${nameOf(cv.aim)})`);
  ev(cx => m.filters.toggleWhole(cx)); await w.frame();
  await push({ busy: { ...BUSY, rustc: 90 } });
  // (Count 1: rustc alone; cargo, where it came from, a dim head, never followed.)
  setCount(1); await w.frame();
  ok(cOf(idOf("cargo"))?.dim === true, "(count 1: cargo a dim head)");
  follows("rustc", "count 1, rustc the first");
  // (A picture where cargo is the first again: the count shows cargo alone, followed at once.)
  await push(); follows("cargo", "count 1, cargo the first again");
  setCount(null); await w.frame(); await push();
  follows("cargo", "every comet again");
  // 4. The search and a kind chip: one hiding the followed comet, at once the first of those left; one keeping it while
  // another leads, at once that one (9dc9fa7: kept 3 s).
  ev(cx => m.filters.setText("nvim|claude", cx)); await w.frame();
  follows("nvim", "the search 'nvim|claude' hides cargo");
  ev(cx => m.filters.escape(cx)); await w.frame();
  follows("cargo", "the search cleared");
  await push({ busy: { ...BUSY, rustc: 90 } });
  ok(cv.aim === idOf("cargo"), `(rustc busier: cargo kept for now: ${nameOf(cv.aim)})`);
  ev(cx => m.filters.setText("rustc|cargo", cx)); await w.frame();
  follows("rustc", "the search 'rustc|cargo' while rustc leads");
  ev(cx => m.filters.escape(cx)); await w.frame(); await push(); await refollow();
  follows("cargo", "(the search cleared, cargo the first)");
  ev(cx => m.filters.chip("new", false, cx)); await w.frame();
  ok(!live().some(c => c.pr.name === "cargo"), `(new files alone: cargo hidden: ${names()})`);
  follows("rustc", "the kind chip 'new' alone hides cargo");
  ev(cx => m.filters.chip("new", false, cx)); await w.frame(); await push();
  follows("cargo", "(every kind again)");
  await push({ busy: { ...BUSY, rustc: 90 } });
  ev(cx => m.filters.chip("read", false, cx)); await w.frame();
  ok(live().some(c => c.pr.name === "cargo") && live().length < 6, `(read alone: cargo still shown, fewer: ${names()})`);
  follows("rustc", "the kind chip 'read' alone while rustc leads");
  ev(cx => m.filters.chip("read", false, cx)); await w.frame(); await push(); await refollow();
  // (Tracking kiro's terminal while rustc leads: nvim, claude and mdworker hidden, rustc at once.)
  await push({ busy: { ...BUSY, rustc: 90 } });
  ok(cv.aim === idOf("cargo"), `(rustc busier: cargo kept for now: ${nameOf(cv.aim)})`);
  S.setShared("comet.track", { space: RIFT, terminal: "t1", label: "&1 kiro", at: 5 }); await w.frame(); await w.frame(10);
  ok(!live().some(c => c.pr.name === "nvim"), `(tracking &1: nvim hidden: ${names()})`);
  follows("rustc", "tracking &1 while rustc leads");
  S.setShared("comet.track", null); await w.frame(); await w.frame(10); await push(); await push();
  // 5. None shown: follow rests, says so on the hint line (and on the crosshair's), and goes on when one shows.
  // (9dc9fa7: no words.)
  ev(cx => m.filters.setText("zzzz", cx)); await w.frame();
  ok(live().length === 0 && cv.followOn && cv.aim == null && cv.resting === true, "the search shows no comet: follow on, resting");
  ok(hint().startsWith("Follow waits: no running comet shows on the map"), `said on the hint line (${hint()})`);
  await w.hover("top-follow");
  ok(hint().startsWith("Follow is on, waiting: no running comet shows"), `the crosshair says so (${hint()})`);
  await w.hover("top-follow", false);
  ev(cx => cv.setFollow(false, cx)); ev(cx => cv.setFollow(true, cx)); await w.frame();
  ok(hint().startsWith("Follow waits"), `F with none shown: it waits, said (${hint()})`);
  ev(cx => m.filters.setText("nvim", cx)); await w.frame();
  ok(cv.resting === false && !hint().startsWith("Follow waits"), `one shows: going on, the words gone (${hint()})`);
  follows("nvim", "the search 'nvim': going on with it");
  ev(cx => m.filters.escape(cx)); await w.frame(); await push();
  follows("cargo", "(every comet again)");
  // 6. Two taking turns as the most recent: the one followed, no longer the first, is let go after FOLLOW_LEAD_MS
  // whichever leads meanwhile (9dc9fa7: each turn started the lead's 3 s again, cargo followed for ever).
  await rank("recent");
  await push({ recent: { ...RECENT, cargo: 10 } }); await refollow();
  follows("cargo", "(cargo the most recent)");
  let gone = null;
  for (let i = 0; i < 9; i++) {
    const who = i % 2 ? "nvim" : "claude";
    await push({ recent: { nvim: who === "nvim" ? 5 : 300, claude: who === "claude" ? 5 : 300, mdworker: 400, rustc: 400, cargo: 500 + 600 * i } }, 500);
    if (gone === null && cv.aim !== idOf("cargo")) gone = { i, aim: nameOf(cv.aim), first: nameOf(first()) };
  }
  ok(gone !== null && gone.i >= 4 && gone.i <= 6 && gone.aim === gone.first, `nvim and claude taking turns: cargo let go ~3 s on, for the first then (${JSON.stringify(gone)})`);
  await rank("busiest"); await push(); await refollow();
  follows("cargo", "(busiest again)");
  // 7. A glide going on for a comet the count hides: it turns to the one followed now, even one near the middle, never
  // ending on the hidden one's place (9dc9fa7: the glide went on to cargo's old place, rustc left off the middle).
  {
    const c0 = cOf(idOf("cargo")), r0 = cOf(idOf("rustc")), dx = Math.abs(r0.x - c0.x), dy = Math.abs(r0.y - c0.y);
    const z = Math.min(1, 0.15 * W() / Math.max(dx, 1), 0.15 * cv.h / Math.max(dy, 1));
    // (The zoom first, settled (following, a zoom takes the comet's place at once), then cargo put at 90% across.)
    await setView(w, { ...cv.v, z }); await w.frame(600);
    const zNow = cv.v.z;
    await setView(w, { x: c0.x - 0.9 * W() / zNow, y: c0.y - 0.5 * cv.h / zNow, z: zNow }); await w.frame(600);
    await push();
    ok(cv.glide && near(scr(cOf(idOf("cargo")), cv.goal()).x, W() / 2, 1) && !mid(cOf(idOf("cargo"))), "(a glide going to put cargo in the middle)");
    const G = cv.goal(), rs = scr(cOf(idOf("rustc")), G);
    ok(rs.x > W() * 0.25 && rs.x < W() * 0.75 && rs.y > cv.h * 0.25 && rs.y < cv.h * 0.75, `(rustc already in the middle half where the glide goes: ${JSON.stringify(rs)} at ${zNow.toFixed(2)})`);
    await w.frame(48);
    setCount(1); await push({ busy: { ...BUSY, rustc: 90 } });
    follows("rustc", "count 1 mid-glide");
    await w.frame(900);
    ok(!cv.glide && mid(cOf(idOf("rustc"))), `the glide turned to rustc: in the middle at its end (${JSON.stringify(scr(cOf(idOf("rustc"))))}, the middle ${W() / 2}, ${cv.h / 2})`);
    setCount(null); await w.frame(); await push();
  }
  noErrors(w);
  if (bad.length) assert.fail(`${bad.length} failed:\n  ${bad.join("\n  ")}`);
  pass("(FW1) follow with the comet count: the comet followed is always one drawn now (never a dim head or a hidden one), the first of those shown by the rank the count uses (the busiest or the most recently active), at counts 1, 3, 5 and all; at once when the count, the rank, the search or a kind chip change which comets show (lowered while another leads too); two taking turns as the first let the one followed go after 3 s; none shown, it rests, says so on the hint line and the crosshair, and goes on when one shows; a glide going for a comet hidden since turns to the one followed now");
}

// ---- (FP1) the floating Inspector (the owner, Dec 10 2026: "the inspector panel is freely movable and freely resizable
// ---- inside the view. So I could literally place it on left and the lines would still draw"): the map fills the view in
// ---- every form and the Inspector floats over it; its title moves it (a cursor that says so), kept inside the view; each
// ---- row's line leaves the side facing its comet and ends on its head; a head under it is lined to its edge, a point
// ---- toward it; each release writes comet.insp.<form> once, as its distance to its nearest corner ----
const fp1Grip = async (w, kind, dx, dy, steps = 1, ms = 20) => {
  const g = w.byId(`insp-grip:${kind}`);
  if (!g) throw new Error(`nothing drawn with id insp-grip:${kind}`);
  w.fire(g, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 900, y: 500 }, modifiers: {} });
  await w.frame();
  for (let i = 1; i <= steps; i++) {
    w.fire(w.byId("comet-inspector"), "on_window_mouse_move", { position: { x: 900 + dx * i / steps, y: 500 + dy * i / steps }, pressed_button: "left", modifiers: {} });
    await w.frame(ms);
  }
  w.fire(w.byId("comet-inspector"), "on_window_mouse_up:left", { button: "left", click_count: 1, position: { x: 900 + dx, y: 500 + dy } });
  return w.frame(20);
};
const fp1Rect = (P, x, y, wd, ht, d = 0.6) => near(P.x, x, d) && near(P.y, y, d) && near(P.w, wd, d) && near(P.h, ht, d);
// Every line from the list: from its row's side facing its comet, to the head's edge as drawn (within 0.5 px); a head
// under the Inspector: to INSET outside its edge, the point toward the head; off the map: on the map's edge.
const fp1Lines = (w, what) => {
  const m = w.monitor(), cv = m.canvas, Dr = w.mod.draw, P = m.panelAt(), v = cv.v, inset = 8 * U, plan = m.linesDrawn ?? [], seen = { l: 0, r: 0, under: 0, off: 0 };
  assert(plan.length > 0, `${what}: lines drawn`);
  for (const l of plan) {
    const i = m.D.procs.findIndex(p => p.id === l.id), p = m.D.procs[i], c = m.L.circles.find(x => x.id === l.id);
    if (!c) continue;
    const h = { x: (c.x - v.x) * v.z, y: (c.y - v.y) * v.z }, top = m.D.list?.top ?? 0;
    assert(near(l.s.y, P.y + Dr.listRowY(i) - top, 0.5), `${what}: ${p.name}'s line from its row`);
    const onMap = h.x >= 0 && h.x <= cv.w && h.y >= 0 && h.y <= cv.h, hid = onMap && h.x >= P.x && h.x <= P.x + P.w && h.y >= P.y && h.y <= P.y + P.h;
    const leftS = near(l.s.x, P.x + Dr.listDotX(p.depth) - 7 * U, 0.5), rightS = near(l.s.x, P.x + P.w - w.mod.main.ROW_OUT, 0.5);
    if (onMap && !hid) {
      const side = h.x < P.x + P.w / 2 ? "l" : "r";
      assert(side === "l" ? leftS : rightS, `${what}: ${p.name}'s line leaves its row's ${side === "l" ? "left" : "right"} side, facing its comet (${l.s.x.toFixed(1)}; the Inspector ${P.x.toFixed(1)} to ${(P.x + P.w).toFixed(1)}, the head at ${h.x.toFixed(1)})`);
      const r = (c.r ?? 8 * U) * Dr.headQ(c.r ?? 8 * U, Math.max(v.z, w.mod.canvas.KMIN)) + 2 * U;
      assert(!l.out && Math.abs(Math.hypot(l.e.x - h.x, l.e.y - h.y) - r) <= 0.5, `${what}: ${p.name}'s line ends on its head (${Math.hypot(l.e.x - h.x, l.e.y - h.y).toFixed(2)} from it, its edge ${r.toFixed(2)})`);
      seen[side]++;
    } else if (hid) {
      const dx = Math.max(P.x - l.e.x, l.e.x - P.x - P.w, 0), dy = Math.max(P.y - l.e.y, l.e.y - P.y - P.h, 0);
      assert(l.out && near(Math.max(dx, dy), inset, 0.5) && (l.out.x * (h.x - l.e.x) + l.out.y * (h.y - l.e.y)) > 0, `${what}: ${p.name}'s head under the Inspector: its line ends at its edge, the point toward the head`);
      assert(leftS || rightS, `${what}: ${p.name}'s line (to the Inspector's edge) from its row's side`);
      seen.under++;
    } else {
      assert(l.out && l.e.x >= -1e-6 && l.e.x <= cv.w + 1e-6 && l.e.y >= -1e-6 && l.e.y <= cv.h + 1e-6, `${what}: ${p.name} off the map: to the map's edge`);
      seen.off++;
    }
  }
  return seen;
};
{
  const w = await world({ pics: [FAM], claim: false }), m = w.monitor(), cv = m.canvas, L = w.mod.look;
  let t = await w.frame();
  // The map fills the view: the Inspector over it, in the map's own area.
  const ins = w.byId("comet-insp", t);
  assert(ins && S.idOf(t.parent.get(ins)) === "comet-map" && near(cv.w, 1800 - 2 * L.EDGE, 0.6), `the layout's map the whole width (${cv.w}), the Inspector over it`);
  const P0 = m.panelAt();
  assert(fp1Rect(P0, cv.w - P0.w, 0, P0.w, cv.h) && near(opv(ins, "left"), P0.x, 1e-9) && near(opv(ins, "w"), P0.w, 1e-9), "at first at the top right, the view's whole height");
  const g = w.byId("insp-grip:move", t);
  assert(g && has(g, "cursor_move") && !text(g), "its title: a grip with the move cursor, no words on it");
  await w.hover("insp-grip:move");
  assert(text(w.byId("hint-text")).startsWith("The Inspector's title") && text(w.byId("comet-hint")).includes("double-click  back at the top right"), text(w.byId("comet-hint")));
  await w.hover("insp-grip:move", false);
  let s0 = fp1Lines(w, "top right");
  assert(s0.l > 0 && s0.r === 0, "top right: every line from the rows' left sides");
  // The owner's example: 300 px wide, half the height, at the left edge.
  w.h.sharedWrites = [];
  await fp1Grip(w, "l", P0.w - 300 * U, 0);
  await fp1Grip(w, "b", 0, -Math.round(cv.h / 2));
  let P = m.panelAt();
  assert(fp1Rect(P, cv.w - 300 * U, 0, 300 * U, Math.round(cv.h - Math.round(cv.h / 2)), 1), `resized: 300 px wide, half the height (${JSON.stringify(P)})`);
  await fp1Grip(w, "move", -P.x, 0, 6);
  P = m.panelAt();
  const writes = () => w.h.sharedWrites.filter(x => x[0] === "comet.insp.layout").map(x => x[1]);
  assert(near(P.x, 0, 0.6) && near(P.y, 0, 0.6) && near(cv.w, 1800 - 2 * L.EDGE, 0.6), `moved to the left edge (${P.x}), the map still the whole width`);
  assert.equal(writes().length, 3, "one write a release");
  assert.deepEqual(writes()[2], { at: "tl", x: 0, y: 0, w: Math.round(P.w), h: Math.round(P.h) }, "kept as its distance to its nearest corner, the top left");
  const s1 = fp1Lines(w, "left");
  assert(s1.r > 0, "at the left: the lines leave the rows' right sides toward the comets");
  await fp1Grip(w, "move", 0, cv.h, 4);
  P = m.panelAt();
  assert(near(P.y + P.h, cv.h, 0.6) && P.x >= 0, "moved down: at the bottom, inside the view");
  assert.equal(writes().at(-1).at, "bl", "kept from the bottom left");
  fp1Lines(w, "bottom left");
  await fp1Grip(w, "move", 5000, -5000, 4);
  P = m.panelAt();
  assert(near(P.x + P.w, cv.w, 0.6) && near(P.y, 0, 0.6), "dragged past the top right corner: kept inside the view, at that corner");
  fp1Lines(w, "top right, short");
  // A head under it: lined to its edge with a point toward it.
  await fp1Grip(w, "move", -cv.w / 2, cv.h / 4, 2);
  P = m.panelAt();
  const c = m.L.circles.find(x => !x.strip && x.pr?.name === "cargo"), z = cv.v.z;
  await setView(w, { x: c.x - (P.x + P.w / 2) / z, y: c.y - (P.y + P.h / 2) / z, z });
  await w.frame();
  const s2 = fp1Lines(w, "a head under it");
  assert(s2.under >= 1, `a head under the Inspector lined to its edge (${JSON.stringify(s2)})`);
  noErrors(w);
  pass("(FP1) the floating Inspector: the map the whole width under it, its title moves it (the move cursor, words on the hint line) left, down, to the top right, kept inside the view; each release one write, its distance to its nearest corner; each line from its row's side facing its comet to the head's edge (0.5 px); a head under it lined to its edge, the point toward it");
}
// ---- (FP1) its edges and corners resize it (least and most sizes, inside the view); a double-click puts it back at the
// ---- top right at its default size; a drag draws at most once a frame, writes nothing shared and lays nothing out till
// ---- the release; the kept place read back at another view size keeps its distance to its nearest corner ----
{
  const w = await world({ pics: [FAM], claim: false }), m = w.monitor(), cv = m.canvas, L = w.mod.look;
  await w.frame();
  const start = { at: "tl", x: 400, y: 200, w: 400, h: 400 }, put = async () => { S.setShared("comet.insp.layout", { shown: true, ...start }); await w.frame(); await w.frame(); };
  await put();
  assert(fp1Rect(m.panelAt(), 400, 200, 400, 400), `the kept place read (${JSON.stringify(m.panelAt())})`);
  const want = { l: [460, 200, 340, 400], r: [400, 200, 460, 400], t: [400, 240, 400, 360], b: [400, 200, 400, 440], tl: [460, 240, 340, 360], tr: [400, 240, 460, 360], bl: [460, 200, 340, 440], br: [400, 200, 460, 440] };
  const cursor = { l: "cursor_col_resize", r: "cursor_col_resize", t: "cursor_row_resize", b: "cursor_row_resize", tl: "cursor_nwse_resize", br: "cursor_nwse_resize", tr: "cursor_nesw_resize", bl: "cursor_nesw_resize" };
  for (const [k, r] of Object.entries(want)) {
    await put();
    assert(has(w.byId(`insp-grip:${k}`), cursor[k]), `${k}: its resize cursor`);
    await fp1Grip(w, k, 60, 40);
    assert(fp1Rect(m.panelAt(), ...r), `${k} dragged 60, 40: ${JSON.stringify(m.panelAt())}`);
  }
  // The least and the most, inside the view.
  const B = m.panelBounds(m.viewWH()), inside = P => P.x >= -1e-6 && P.y >= -1e-6 && P.x + P.w <= cv.w + 1e-6 && P.y + P.h <= cv.h + 1e-6;
  await put(); w.h.sharedWrites = []; await fp1Grip(w, "br", -5000, -5000);
  const lw = w.h.sharedWrites.filter(x => x[0] === "comet.insp.layout").at(-1)?.[1];
  assert(fp1Rect(m.panelAt(), 400, 200, L.INSP_LEAST, w.mod.main.INSP_H_LEAST) && lw && lw.w === Math.round(L.INSP_LEAST) && lw.h === Math.round(w.mod.main.INSP_H_LEAST), `the least, drawn and written: ${JSON.stringify(m.panelAt())} ${JSON.stringify(lw)}`);
  await put(); await fp1Grip(w, "tl", 5000, 5000);
  assert(near(m.panelAt().w, L.INSP_LEAST, 0.6) && near(m.panelAt().h, w.mod.main.INSP_H_LEAST, 0.6) && near(m.panelAt().x + m.panelAt().w, 800, 0.6), "the least from the top left: its right and bottom stay");
  await put(); w.h.sharedWrites = []; await fp1Grip(w, "br", 5000, 5000);
  let P = m.panelAt();
  const mw = w.h.sharedWrites.filter(x => x[0] === "comet.insp.layout").at(-1)?.[1];
  assert(inside(P) && near(P.w, Math.min(B.whi, cv.w - 400), 0.6) && near(P.y + P.h, cv.h, 0.6) && mw && near(mw.w, Math.min(B.whi, cv.w - 400), 1) && near(mw.h, cv.h - 200, 1),
    `the most, drawn and written: ${JSON.stringify(P)} ${JSON.stringify(mw)} (60% of the window, the view's edge)`);
  await put(); await fp1Grip(w, "tl", -5000, -5000);
  P = m.panelAt();
  assert(inside(P) && near(P.y, 0, 0.6) && near(P.x + P.w, 800, 0.6) && near(P.w, Math.min(B.whi, 800), 0.6), `the most from the top left, inside the view: ${JSON.stringify(P)}`);
  // Past the view's corner during a drag: drawn inside it as it goes.
  await put();
  w.fire(w.byId("insp-grip:move"), "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 900, y: 500 }, modifiers: {} });
  await w.frame();
  w.fire(w.byId("comet-inspector"), "on_window_mouse_move", { position: { x: 900 + 5000, y: 500 - 5000 }, pressed_button: "left", modifiers: {} });
  await w.frame(20);
  const dn = w.byId("comet-insp");
  assert(m.edge && near(opv(dn, "left") + opv(dn, "w"), cv.w, 0.6) && near(opv(dn, "top"), 0, 0.6), `dragged past the top right corner: drawn inside the view as it goes (${opv(dn, "left")}, ${opv(dn, "top")})`);
  w.fire(w.byId("comet-inspector"), "on_window_mouse_up:left", { button: "left", click_count: 1, position: { x: 5900, y: -4500 } });
  await w.frame(20);
  // A drag: drawn at most once a frame, nothing shared written and nothing laid out till the release, then one write.
  await put();
  let lays = 0, drawn = 0;
  const relayout = m.relayout.bind(m), over = m.over, sp = over.set_props.bind(over);
  m.relayout = (...a) => { lays++; return relayout(...a); };
  over.set_props = (...a) => { if (m.edge) drawn++; return sp(...a); };
  w.h.sharedWrites = [];
  w.fire(w.byId("insp-grip:move"), "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 900, y: 500 }, modifiers: {} });
  for (let i = 1; i <= 30; i++) { w.fire(w.byId("comet-inspector"), "on_window_mouse_move", { position: { x: 900 - i, y: 500 + i }, pressed_button: "left", modifiers: {} }); await w.frame(8); }
  await w.frame(20);
  assert(m.edge && fp1Rect(m.panelAt(), 370, 230, 400, 400) && near(opv(w.byId("comet-insp"), "left"), 370, 1e-9), `the drag's place drawn (${JSON.stringify(m.panelAt())})`);
  assert.equal(w.h.sharedWrites.filter(x => x[0] === "comet.insp.layout").length, 0, "nothing shared written during the drag");
  assert.equal(lays, 0, "no layout during the drag");
  assert(drawn >= 15 && drawn <= 18, `drawn at most once a frame: ${drawn} times for 30 steps over 260 ms`);
  assert(cv.busy(), "a gesture goes on (pictures wait)");
  w.fire(w.byId("comet-inspector"), "on_window_mouse_up:left", { button: "left", click_count: 1, position: { x: 870, y: 530 } });
  await w.frame();
  assert.deepEqual(w.h.sharedWrites.filter(x => x[0] === "comet.insp.layout").map(x => x[1]), [{ shown: true, at: "tl", x: 370, y: 230, w: 400, h: 400 }], "one write, at the release");
  assert(!m.edge && !cv.busy() && lays <= 1, `the release ends it (laid out ${lays} times: once at the most, when the free part's width changed)`);
  m.relayout = relayout; over.set_props = sp;
  // A move with no button held ends it (a release Herdr never told).
  w.fire(w.byId("insp-grip:r"), "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 900, y: 500 }, modifiers: {} });
  await w.frame();
  assert(m.edge, "(a press on its right edge: a drag)");
  w.fire(w.byId("comet-inspector"), "on_window_mouse_move", { position: { x: 950, y: 500 }, modifiers: {} });
  await w.frame(20);
  assert(!m.edge, "a move with no button held ends the drag");
  // The double-click on its title (or any grip): back at the top right at its default size.
  w.fire(w.byId("insp-grip:move"), "on_mouse_down:left", { button: "left", click_count: 2, position: { x: 900, y: 500 }, modifiers: {} });
  await w.frame(20);
  P = m.panelAt();
  assert(fp1Rect(P, cv.w - P.w, 0, m.panelDef(m.viewWH()).w, cv.h) && !("at" in (S.shared?.("comet.insp.layout") ?? w.h.shared.get("comet.insp.layout") ?? {})), `a double-click: back at the top right, its default size (${JSON.stringify(P)})`);
  // Kept by its nearest corner: the view another size keeps its distance to that corner.
  S.setShared("comet.insp.layout", { shown: true, at: "br", x: 20, y: 30, w: 300, h: 300 }); await w.frame(); await w.frame();
  await w.resize(1500, 1000);
  P = m.panelAt();
  const rz = w.byId("comet-insp");
  assert(near(P.x + P.w, cv.w - 20, 0.6) && near(P.y + P.h, cv.h - 30, 0.6) && near(P.w, 300, 0.6) && near(opv(rz, "left"), P.x, 1e-6) && near(opv(rz, "top"), P.y, 1e-6),
    `the view resized: still 20, 30 from the bottom right, drawn there (${JSON.stringify(P)} in ${cv.w} x ${cv.h}; drawn at ${opv(rz, "left")}, ${opv(rz, "top")})`);
  await w.resize(900, 700);
  P = m.panelAt();
  assert(near(P.x + P.w, cv.w - 20, 0.6) && near(P.y + P.h, cv.h - 30, 0.6) && inside(P), `smaller: still there, inside (${JSON.stringify(P)})`);
  noErrors(w);
  pass("(FP1) its 4 edges and 4 corners resize it (each its cursor; the least, the most, inside the view); a drag drawn once a frame at the most, nothing written or laid out till the release, one write then; a move with no button ends it; a double-click: the top right, its default size; the kept place keeps its distance to its nearest corner at other view sizes");
}
// ---- (FP1) focus, Fit and follow centre in the biggest free part beside it (left, right, above or below); the corner
// ---- controls and the nest box never under it; folded, its tab on the view's edge nearest it ----
{
  const w = await world({ pics: [FAM], view: "fit", claim: true }), m = w.monitor(), cv = m.canvas, L = m.L, Lk = w.mod.look;
  await w.frame(600);
  // A fitted view, the Inspector dragged to the left edge: at the release fitted again in the free part right of it.
  await fp1Grip(w, "move", -cv.w, 0, 3);
  await w.frame(600);
  {
    const F0 = cv.free(), mx0 = (m.L.w / 2 - cv.v.x) * cv.v.z;
    assert(near(F0.x, m.panelAt().w, 0.6) && near(mx0, F0.x + F0.w / 2, 0.5), `fitted, the Inspector let go at the left: fitted again right of it (${mx0} vs ${F0.x + F0.w / 2})`);
  }
  // The owner's example: at the left edge, 300 px wide, half the height: the free part is right of it.
  S.setShared("comet.insp.layout", { shown: true, at: "tl", x: 0, y: 0, w: 300, h: Math.round(cv.h / 2) }); await w.frame(); await w.frame(600);
  let F = cv.free();
  assert(near(F.x, 300, 0.6) && near(F.w, cv.w - 300, 0.6) && near(F.y, 0, 1e-9) && near(F.h, cv.h, 1e-9), `the biggest free part: right of it (${JSON.stringify(F)})`);
  await w.key("0");
  const mx = (m.L.w / 2 - cv.v.x) * cv.v.z, my = (m.L.h / 2 - cv.v.y) * cv.v.z;
  assert(near(mx, F.x + F.w / 2, 0.5) && cv.v.z <= 1, `Fit: the map's middle across at the free part's (${mx} vs ${F.x + F.w / 2})`);
  // Follow: the followed comet put far left, at the edge: brought to the free part's middle.
  await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
  await w.frame(800);
  const a = () => m.L.circles.find(c => c.id === cv.aim);
  assert(cv.followOn && a(), "(following)");
  const z = cv.v.z;
  await setView(w, { x: a().x - 10 / z, y: a().y - cv.h / 2 / z, z });
  S.call(w.root, "event", cx => cv.chase(cx));
  await w.frame(800); await w.frame(800);
  const hx = (a().x - cv.v.x) * cv.v.z;
  assert(near(hx, F.x + F.w / 2, 0.5), `follow: the comet at the free part's middle (${hx} vs ${F.x + F.w / 2})`);
  await w.key("F", { key: "f", key_char: "F", modifiers: { shift: true } });
  // A wide short one at the top: the free part below it; at the bottom: above it.
  S.setShared("comet.insp.layout", { shown: true, at: "tl", x: 0, y: 0, w: 1000, h: 300 }); await w.frame(); await w.frame(600);
  F = cv.free();
  assert(near(F.y, 300, 0.6) && near(F.h, cv.h - 300, 0.6) && near(F.w, cv.w, 1e-9), `a wide short one at the top: the free part below it (${JSON.stringify(F)})`);
  await w.key("0");
  const my2 = (m.L.h / 2 - cv.v.y) * cv.v.z;
  assert(my2 > F.y && (-cv.v.y) * cv.v.z >= F.y - 1e-6, `Fit below it: the map's top under the Inspector's bottom (${(-cv.v.y) * cv.v.z})`);
  // The corner controls: over their row at the bottom right, the zoom control left of it; at the bottom left, the nest box right of it.
  S.setShared("comet.insp.layout", { shown: true, at: "br", x: 0, y: 0, w: 400, h: 300 }); await w.frame(); await w.frame(50);
  let P = m.panelAt(), zoomEl = w.byId("map-zoom");
  assert(zoomEl && near(opv(zoomEl, "right"), 12 * U + P.w, 1e-6), `at the bottom right: the zoom control left of it (${opv(zoomEl, "right")})`);
  S.setShared("comet.insp.layout", { shown: true, at: "bl", x: 0, y: 0, w: 400, h: 300 }); await w.frame(); await w.frame(50);
  P = m.panelAt();
  const nest = w.byId("comet-nest-box");
  assert(nest && near(opv(nest, "left"), Lk.NEST_IN + P.x + P.w, 1e-6) && cv.covered({ x: P.x + P.w + Lk.NEST_IN + 4, y: cv.h - Lk.NEST_IN - 4 }), `at the bottom left: the nest box right of it (${opv(nest, "left")})`);
  S.setShared("comet.insp.layout", { shown: true, at: "tr", x: 0, y: 0, w: 400, h: 300 }); await w.frame(); await w.frame(50);
  assert(near(opv(w.byId("map-zoom"), "right"), 12 * U, 1e-6) && near(opv(w.byId("comet-nest-box"), "left"), Lk.NEST_IN, 1e-6), "short at the top: the corner controls at the canvas's own corners");
  // Folded: the tab on the view's edge nearest it.
  for (const [kept, side, op] of [[{ at: "tl", x: 0, y: 100, w: 300, h: 300 }, "l", "left"], [{ at: "tr", x: 0, y: 100, w: 300, h: 300 }, "r", "right"], [{ at: "bl", x: 500, y: 0, w: 300, h: 300 }, "b", "bottom"]]) {
    S.setShared("comet.insp.layout", { shown: true, ...kept }); await w.frame(); await w.frame(50);
    await w.click("insp-fold");
    const tab = w.byId("insp-tab");
    assert(!m.inspShown() && tab && near(opv(tab, op), 0, 1e-9), `folded at its ${op}: the tab on the view's ${op} edge`);
    await w.click("insp-tab");
    assert(m.inspShown() && fp1Rect(m.panelAt(), m.panelAt().x, m.panelAt().y, kept.w, kept.h), "the tab brings it back where it was");
  }
  noErrors(w);
  pass("(FP1) Fit and follow centre in the biggest free part beside the Inspector (right of a left one, below a wide short one); the zoom control and the nest box move aside when it comes down over their row; folded, its tab on the view's edge nearest it (left, right, bottom), and back where it was");
}

// ---- (UX1) each comet-list row's port on the side its wire leaves from (the owner: "when I move it to left the wires
// ---- start from right. if the wires start from right, the port from which the wires come from should also go on right"):
// ---- a row whose line leaves the Inspector's right side has its hue dot at its right end, after its file (the rest
// ---- shifted left into its room); the others keep it first, on the left; each line starts just outside its port; a move
// ---- of the view that turns a row's line round moves its port in the same frame ----
const ux1Kids = n => (n?.kidsResolved ?? []).filter(k => k && typeof k === "object");
const ux1Ports = (w, what) => {
  const m = w.monitor(), Dr = w.mod.draw, P = m.panelAt(), t = w.tree(), seen = { l: 0, r: 0 };
  for (const l of m.linesDrawn ?? []) {
    const p = m.D.procs.find(x => x.id === l.id), row = w.byId(`insp-proc:${l.id}`, t), port = w.byId(`insp-port:${l.id}`, t);
    assert(row && port && t.parent.get(port) === row, `${what}: ${p?.name}'s row drawn with its port in it`);
    assert.equal(w.ids(x => x === `insp-port:${l.id}`).length, 1, `${what}: ${p.name}'s port drawn once`);
    const kids = ux1Kids(row), at = kids.indexOf(port);
    if (l.s.side === "r") {
      assert(kids.length >= 5 && at === kids.length - 1, `${what}: ${p.name}'s line leaves the Inspector's right side: its port the row's last part, after its file (${at} of ${kids.length})`);
      assert(near(l.s.x, P.x + P.w - Dr.listDotX(0) + 7 * U, 0.5), `${what}: ${p.name}'s line starts just right of its port (${l.s.x.toFixed(1)})`);
      seen.r++;
    } else {
      assert(at === 0, `${what}: ${p.name}'s line leaves the left side: its port the row's first part (${at} of ${kids.length})`);
      assert(near(l.s.x, P.x + Dr.listDotX(p.depth) - 7 * U, 0.5), `${what}: ${p.name}'s line starts just left of its port (${l.s.x.toFixed(1)})`);
      seen.l++;
    }
  }
  return seen;
};
{
  const w = await world({ pics: [FAM], claim: false }), m = w.monitor(), cv = m.canvas;
  await w.frame();
  const s0 = ux1Ports(w, "top right");
  assert(s0.l > 0 && s0.r === 0, `top right: every port on its row's left (${JSON.stringify(s0)})`);
  // The owner's case: the Inspector moved to the left edge, the comets right of it.
  S.setShared("comet.insp.layout", { shown: true, at: "tl", x: 0, y: 0, w: 420, h: 300 }); await w.frame(); await w.frame(50);
  const s1 = ux1Ports(w, "at the left");
  assert(s1.r > 0, `at the left: the rows lined to comets on their right have their ports on the right (${JSON.stringify(s1)})`);
  // A head brought left of the Inspector's middle (below it): that row's line and its port turn to the left together.
  const P = m.panelAt(), l = (m.linesDrawn ?? []).find(x => x.s.side === "r" && m.L.circles.some(c => c.id === x.id && !c.strip));
  assert(l, "(a row lined right to a comet on the map)");
  const c = m.L.circles.find(x => x.id === l.id), z = cv.v.z;
  await setView(w, { x: c.x - (P.x + P.w * 0.2) / z, y: c.y - (P.y + P.h + 200) / z, z });
  const l2 = (m.linesDrawn ?? []).find(x => x.id === l.id), kids = ux1Kids(w.byId(`insp-proc:${l.id}`));
  assert(l2?.s.side === "l" && S.idOf(kids[0]) === `insp-port:${l.id}`, `the view moved: ${c.pr?.name}'s line leaves the left side and its port is first again, in the same frame (${l2?.s.side})`);
  ux1Ports(w, "after the move");
  // And back: the Inspector at the top right again, every port on the left.
  S.setShared("comet.insp.layout", { shown: true }); await w.frame(); await w.frame(50);
  const s2 = ux1Ports(w, "back at the top right");
  assert(s2.r === 0, `back at the top right: every port on the left (${JSON.stringify(s2)})`);
  noErrors(w);
  pass(`(UX1) each comet-list row's port on its wire's side: at the left edge ${s1.r} rows lined right with their port last (after the file), ${s1.l} on the left first; each line from just outside its port (0.5 px); a move of the view turning a row's line round moves its port in the same frame; back at the top right all ${s2.l} on the left`);
}

// ---- (UX1) a thick ring round every comet's head (the owner: "I once saw a thick circle drawn around the comet circle and
// ---- it looked cool. do that for all comets"): Rings (comet.try.rings, on at first: the Look menu's switch and a Try row)
// ---- ring every head on the map as the picked one is, a little out from it, in its own hue (the brightness in the
// ---- border's colour, no opacity), RING_W thick, dim with a dim or ended head; the one under the pointer (its row's) at
// ---- full and thicker; the picked one's white and thicker; the same at every zoom, scaled with the head; an alerting
// ---- head keeps its red ring alone; off (the Look menu's click): only the picked one's, as before ----
{
  const w = await world({ pics: [FAM], claim: true }), m = w.monitor(), cv = m.canvas, Dr = w.mod.draw, Cm = w.mod.comets;
  await w.frame();
  // (A ring: round, bordered in the hue with a brightness; the name's pill has a border in the hue too, but isn't round.)
  const hueRing = (c, t) => ux1Kids(w.byId(c.id, t)).filter(k => has(k, "border") && has(k, "rounded_full") && String(opv(k, "border_color") ?? "").length === 9 && String(opv(k, "border_color")).startsWith(c.color.slice(0, 7)));
  const whiteRing = (c, t) => ux1Kids(w.byId(c.id, t)).filter(k => has(k, "border") && has(k, "rounded_full") && opv(k, "border_color") === w.mod.look.WHITE);
  const aOf = k => parseInt(String(opv(k, "border_color")).slice(7), 16) / 255;
  const check = (what, hot = null, sel = null) => {
    const t = w.tree(), V = cv.view(), said = { rings: 0 }, fam = Cm.familyOf(m.L.circles, cv.focus());
    for (const c of m.L.circles) {
      if (!w.byId(c.id, t)) continue;
      const r = c.r ?? 8 * U, q = Dr.headQ(r, V.k), rings = hueRing(c, t), run = c.running;
      if (c.id === sel) {
        assert(rings.length === 0 && whiteRing(c, t).length === 1 && near(opv(whiteRing(c, t)[0], "border"), Math.max(1, Dr.RING_HOT * U * q), 1e-9), `${what}: the picked ${c.pr?.name} ringed in white, thicker (${opv(whiteRing(c, t)[0], "border")})`);
        continue;
      }
      if (c.alert) { assert.equal(rings.length, 0, `${what}: ${c.pr?.name} alerting keeps its red ring alone`); continue; }
      assert.equal(rings.length, 1, `${what}: ${c.pr?.name}'s head ringed in its hue`);
      const g = rings[0], me = hot === c.id, lit = !fam || fam.has(c.id), op = (c.dim || !lit ? Cm.DIM_HEAD : 1) * (run ? 1 : 0.4);
      assert(near(opv(g, "size"), (2 * r + 12 * U) * q, 1e-6) && !has(g, "opacity") && has(g, "rounded_full"), `${what}: ${c.pr?.name}'s ring a little out from its head (${opv(g, "size")} across, the head ${2 * r * q}), its brightness in its colour`);
      assert(near(opv(g, "border"), Math.max(Dr.RING_LEAST, (me ? Dr.RING_HOT : Dr.RING_W) * U * q), 1e-9), `${what}: ${c.pr?.name}'s ring ${me ? "thicker, under the pointer" : "thick"} (${opv(g, "border")})`);
      assert(near(aOf(g), me ? (run ? 1 : 0.6) : Dr.RING_O * op, 0.01), `${what}: ${c.pr?.name}'s ring at ${aOf(g).toFixed(2)} (${me ? "full under the pointer" : c.dim ? "dim with its head" : !lit ? "outside the lit family: dim with its head" : run ? "its head's" : "ended: dimmer"})`);
      if (!me && (c.dim || !lit)) said.dim = (said.dim ?? 0) + 1;
      said.rings++;
    }
    return said;
  };
  assert(m.L.tries.rings === true && w.mod.main.LOOK.some(x => x.id === "rings" && x.try === "rings" && x.label === "Rings"), "Rings: on at first, a switch in the Look menu");
  const s0 = check("at first");
  assert(s0.rings >= 3, `at first: every head ringed (${s0.rings})`);
  // The one under the pointer (its Inspector row): brighter and thicker.
  const c1 = m.L.circles.find(x => !x.dim && x.running && !x.alert && w.byId(`insp-proc:${x.id}`));
  await w.hover(`insp-proc:${c1.id}`);
  check("its row under the pointer", c1.id);
  await w.hover(`insp-proc:${c1.id}`, false);
  // Picked: white and thicker.
  S.call(w.root, "event", cx => m.select(`circle:${c1.id}`, cx)); await w.frame();
  check("picked", null, c1.id);
  // Far out: the same rings, scaled with the heads, never thinner than RING_LEAST.
  await setView(w, { x: cv.v.x, y: cv.v.y, z: 0.3 });
  const s1 = check("at 30%", null, c1.id);
  await setView(w, { x: cv.v.x, y: cv.v.y, z: 1.6 });
  check("at 160%", null, c1.id);
  // Off from the Look menu: laid out in the click, only the picked one's white ring, as before.
  await w.click("top-look");
  w.bubble(w.byId("look-row:rings"), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  w.bubble(w.byId("look-row:rings"), "on_click", { click_count: 1, modifiers: {} });
  assert(w.h.shared.get("comet.try")?.rings === false && m.L.tries.rings === false, "the Look menu's Rings: off, written and laid out in the click");
  await w.frame();
  const t = w.tree(), V = cv.view();
  for (const c of m.L.circles) if (w.byId(c.id, t)) assert.equal(hueRing(c, t).length, 0, `off: ${c.pr?.name} without a ring`);
  assert(near(opv(whiteRing(c1, t)[0], "border"), Math.max(1, 2 * U * Dr.headQ(c1.r ?? 8 * U, V.k)), 1e-9), "off: the picked one's white ring as before");
  noErrors(w);
  pass(`(UX1) a thick ring round every comet's head: on at first, ${s0.rings} heads ringed in their hue (${Dr.RING_W} px at 100%, ${Dr.RING_O} of their head's brightness in the colour, dim with a dim or ended head), the one under the pointer's row at full and ${Dr.RING_HOT} px, the picked one's white ${Dr.RING_HOT} px; at 30% (${s1.rings}) and 160% scaled with the heads; the Look menu's Rings off: only the picked one's, as before`);
}

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed`);
