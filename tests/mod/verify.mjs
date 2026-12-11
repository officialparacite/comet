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
// ((FXJ) The call for the current picture at once (a change of the folders to unfold, back on screen): it names the
// picture the monitor has (--after, so the places since come with it) and waits 0 s.)
const na = (space, after, ...unfold) => ["next", "--space", space, "--after", String(after), "--wait", "0", ...unfold.flatMap(p => ["--unfold", p])];
const U = 1.25;
const at = n => ({ x: opv(n, "left"), y: opv(n, "top"), w: opv(n, "w") ?? opv(n, "size"), h: opv(n, "h") ?? opv(n, "size") });
// ((FK2) KB1) The hint line's first words with the pointer on nothing (main.js mouseWays): they named the keys (j k) before.
const IDLE = "a box or a comet: the Inspector";
// ((FK3) KB1: the open menu's picked row (its `i`), clicked where ⏎ picked it: the menus' keys went with comet's keys.)
const menuRow = w => `menu-${w.monitor().menu?.i}`;
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element");
  assert.deepEqual((w.h.foreign ?? []).map(r => r.command), [], "comet runs no program but comet-core");
  assert.deepEqual(w.h.tooltips ?? [], [], "no tooltips anywhere: the hint line says it"); };
// Every part with a hover light or a hover handler has an id (Herdr redraws a hover at once only there).
function plainHovers(t) {
  return t.all.filter(n => (n.ops.some(o => o[0] === "hover") || n.handlers.on_hover) && !S.idOf(n)).map(n => n.kind);
}

// ((B2-X) Shared definitions hoisted from the boxes sections round 2 deleted, in their old order.)
const CAT = picture("scene-cat-read");
const FAM = picture("families");
const famSpace = riftSpace();
// ((W1) At once, as the owner's own step puts it: a move while following would glide.)
const setView = async (w, v) => { S.call(w.root, "event", cx => w.monitor().canvas.set(v, cx, true)); return w.frame(); };
const sub = n => { const out = []; const go = x => { if (!x || typeof x === "string") return; out.push(x); for (const k of x.kidsResolved ?? []) go(k); }; go(n); return out; };
// The settings window as another copy of the mod (as above), drawn again once its answers are in.
async function settingsWin(w, overlay = "ov1") {
  await w.oldKey(",", { key_char: "," });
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
const TRY7 = ["arcs", "wrappers", "family", "rest", "own", "sizes", "lines", "glow", "rings"];
const tryOf = (off = [], width = "thin") => ({ ...Object.fromEntries(TRY7.map(k => [k, !off.includes(k) && k !== "glow"])), width });
// ((B2-X) Round 2 deleted boxes mode: a check of behaviour that stays, written on the boxes, that fails in tree mode
// only because it drives the boxes (clicks a box, reads L.boxes or the free map) is skipped with a line saying so, never
// silently; B2-Y moves each to tests/mod/b2.mjs on the tree, and the merge after (M6) deletes them here with b2y-notes.md's
// "Moved" list. SAY false: a later block of the same section, skipped with it.)
const moving = (what, say = true) => { if (say) console.log(`SKIP (boxes mode's check; B2-Y moves it to b2.mjs, M6 deletes it here): ${what}`); return false; };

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

// ---- what's under the pointer, in GPUI's order (the PC's S3: the alert count not found by the pointer) ----
// GPUI (Herdr v0.1.21's vendored div.rs 3257-3300) tells an element with an on_hover that the pointer left it
// when the pointer moves, or at a paint where it's still drawn; an element that isn't drawn any more tells
// nothing, ever. So the monitor's list of parts under the pointer must drop a part that isn't drawn any more
// itself: a box or circle gone, a circle's name tag no longer drawn (a crowded box draws tags only for the
// running ones, and for the picked one), the alert count gone. Left there, a tag (the deepest part) speaks
// over everything after it: the alert count can't be found by the pointer (w.moveTo: GPUI's rules).
if (moving("#12: what's under the pointer, in GPUI's order: a part still drawn is told …")) {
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
    // ((FK2) KB1: Esc cleared the pick; its mouse way, a click on the map's empty space, clears it now.)
    await w.click("map-scroll");
    assert(!w.byId(`tag:${GIT}`), "(the map's empty space clicked: not picked, no tag)");
    // (The pointer then on nothing: the parts still drawn are told; the tag isn't.)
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
    assert(text(w.byId("comet-hint")).includes(IDLE), `the keys again: ${text(w.byId("comet-hint"))}`);
    noErrors(w);
  }
  pass("what's under the pointer, in GPUI's order: a part still drawn is told it was left (a box moved under a still pointer); one no longer drawn never is, so the monitor drops it itself (a crowded box's tag the next picture doesn't draw, the picked circle's tag gone on Esc, the alert count gone): the pointer then finds the alert count, or the keys show");
}
if (moving("#17 (its .env blocks, kept in #13's place)")) {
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
if (moving("#17 (its .env blocks, kept in #13's place)", false)) {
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
  await w.oldKey("enter");
  assert(!w.h.ran.some(x => x.name === "tab.new") && text(w.byId("hint-text")).includes("sensitive file: comet doesn't open it"), "Enter refuses it");
  await w.click("file:src/.env", 2);
  assert(!w.h.ran.some(x => x.name === "tab.new"), "and so does a double-click");
  noErrors(w);
}
if (moving("#17: the review's map fixes: a sensitive file in the project (by an alert, …")) {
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
if (moving("#18: the Inspector: for a process its name and running time, command, pid, …")) {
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
  assert(!w.byId(`insp-child:${rustc.id}`) && text(w.byId("comet-hint")).includes(IDLE), "the row went away under the pointer: its words too");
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
if (moving("#19: keys and their mouse ways: j k next/previous box (brought into view) …")) {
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
    const r = await w.oldKey(k, { modifiers: mods });
    assert(!r.stopped, `${k} goes on to Herdr`);
  }
  // ((FK2) KB1: j k, the next or previous box, went with their code (main.js step); a click on a box is their mouse way, below.)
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
  // ((FK2) KB1: Esc's clearing went with its code (main.js escape); the click on the map's empty space above is its mouse way.)
  // ((FK2) KB1: [ ], the running circles in turn, went with their code (main.js circleStep); a click on a circle is their mouse way.)
  const cat = FAM.procs.find(p => p.name === "cat");
  await w.click(`core:${cat.id}`);
  assert.equal(m.sel, `circle:${cat.id}`, "a click on a circle picks it, ended or not");
  assert(w.byId(cat.id).kidsResolved.some(k => opv(k, "border_color") === "#e8efe9"), "a white ring round the picked circle");
  await w.click(`tag:${cat.id}`).catch(() => null);
  // l on a picked folder goes into it, h back up (picking the folder it came out of); the rest in "folders and life".
  S.call(w.root, "event", cx => m.select("dir:src", cx));
  await w.oldKey("l");
  assert(m.nav.folder === "src" && m.L.root === "src" && !m.L.cards.some(c => c.path === "src"), "l goes into src: the map shows it alone");
  await w.oldKey("h");
  assert(m.nav.folder === "" && m.sel === "dir:src", "h back up, src picked");
  // (A double-click just after the folder changed does nothing: its second click would land on the new map.)
  await S.advance(900);
  // Enter: the file in $EDITOR, in a new tab of the space; a double-click does the same.
  w.h.ran.length = 0;
  await w.click("file:src/b.rs");
  await w.oldKey("enter");
  const tab = w.h.ran.find(x => x.name === "tab.new");
  assert(tab, "Enter opens a tab");
  assert.deepEqual([tab.args.space, tab.args.name, tab.args.folder], [RIFT, "b.rs", `${famSpace.folder}/src`]);
  assert.deepEqual(tab.args.argv.slice(0, 3), ["exec", "sh", "-c"], "exec'd by the tab's shell, so quitting the editor ends the tab");
  assert.equal(tab.args.argv.at(-1), `${famSpace.folder}/src/b.rs`);
  assert(text(w.byId("hint-text")).startsWith("Opened src/b.rs in your editor"), "and says where it went");
  w.h.ran.length = 0;
  await w.click("file:src/c.rs", 2);
  assert(w.h.ran.find(x => x.name === "tab.new")?.args.argv.at(-1).endsWith("/src/c.rs"), "a double-click on a file opens it too");
  for (const [id, why] of [["out:~/.ssh/id_ed25519", "sensitive"], ["out:$TMPDIR/rustdoctest", "files: a double-click opens one file"]]) {
    w.h.ran.length = 0;
    await w.click(id);
    await w.oldKey("enter");
    assert(!w.h.ran.some(x => x.name === "tab.new"), `${id}: no tab`);
    assert(text(w.byId("hint-text")).includes(why), `${id}: ${text(w.byId("hint-text"))}`);
  }
  await w.click("out:~/.gitconfig");
  w.h.ran.length = 0;
  await w.oldKey("enter");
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
  // a and the alert count: the newest alert's file. ((FK2) KB1: the pick cleared by its mouse way, Esc's code gone.)
  await w.click("map-scroll");
  await w.oldKey("!", { key_char: "!" });
  assert.equal(m.sel, "out:~/.ssh/id_ed25519", "a: the newest alert's file");
  const two = JSON.parse(JSON.stringify(FAM));
  two.seq += 1;
  two.alerts.unshift({ path: "~/.gitconfig", proc: FAM.procs.find(p => p.name === "git").id, at: FAM.at - 2000 });
  two.alerts.push({ path: "$TMPDIR/rustdoctest", proc: FAM.procs.find(p => p.name === "cargo").id, at: FAM.at - 12000 });
  w.core.push(two);
  await w.frame();
  await w.click("map-scroll");
  await w.oldKey("!", { key_char: "!" });
  assert.equal(m.sel, "out:~/.gitconfig", "of several alerts, the newest");
  await w.click("map-scroll");
  assert.equal(m.sel, null, "(cleared)");
  await w.click("top-alerts");
  assert.equal(m.sel, "out:~/.gitconfig", "a click on the alert count does the same");
  // , and the gear: comet's settings.
  w.h.overlays.length = 0;
  await w.oldKey(",", { key_char: "," });
  await w.click("top-gear");
  assert.equal(w.h.overlays.length, 2);
  for (const o of w.h.overlays) assert.deepEqual([o.mod, o.kind, o.props.role], ["comet", "dialog", "settings"]);
  // W and the mark: watched all the time, on and off (comet-core always ID on|off). The mark changes at once,
  // before comet-core answers, and a picture made before the engine read the change doesn't turn it back.
  // The mark is a pin (the crossed-out eye is the outside band's), lit (cyan) while watched all the time.
  const mark = () => { const icon = w.byId("top-mark").kidsResolved[0]; assert.equal(opv(icon, "src"), "mods/comet/icons/pin.svg");
    return opv(icon, "text_color") === "#6fe3d3" && opv(w.byId("top-mark"), "bg") !== "#00000000" ? "on" : opv(icon, "text_color") === "#6f9a7e" ? "off" : "?"; };
  // ((FK3) KB1: W went with comet's keys; the mark's click (its mouse way), drawn before comet-core answers.)
  { const t0 = w.tree(), n = w.byId("top-mark", t0);
    w.bubble(n, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} }, t0);
    w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, t0); }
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
  await w.oldKey("W", { key: "w", key_char: "W", modifiers: { shift: true } });
  await w.frame();
  assert(w.core.calls.filter(c => c[0] === "always").length === 3 && writes() === 2, "a refused change writes no comet.always.at");
  w.core.mode = "ok";
  noErrors(w);
  pass("keys and their mouse ways: j k next/previous box (brought into view) and a click on a box; [ ] the running circles and a click on a circle; l into a folder and h back up; Enter and a double-click open the file in $EDITOR in a tab of its own (refused for sensitive files and groups); a and the alert count; o and the gear; w and the mark; Esc and a click on empty map; ctrl-b and other chords left to Herdr");
}

// ---- the top bar: room for the window buttons, the name, the counts, the buttons ----
// ((FTop) 2,000 px wide: every part with the field open beside the layout's tabs and the counted kind chips; at 1,800 the
// field gives way to its magnifier, the contract's default.)
if (moving("#20: the top bar: room for macOS's window buttons (100 points at any …")) {
  for (const z of [1, 0.7]) {
    const w = await world({ pics: [FAM], zoom: z, size: [2000, 1100] });
    const top = w.byId("comet-top"), first = top.kidsResolved[0];
    assert.equal(opv(first, "w"), Math.ceil(100 / z), `zoom ${z}: ${Math.ceil(100 / z)} px for the window buttons (100 points)`);
    assert.equal(S.idOf(top.kidsResolved[1]), "top-chip");
    // ((FTop) The tabs after the chip in the layout: the shown space's, then Whole Mac's.)
    assert.equal(S.idOf(top.kidsResolved[2]), "top-tabs");
    assert.equal(S.idOf(top.kidsResolved[3]), "top-path");
    const tabIds = w.ids(x => x.startsWith("top-tab"));
    assert(tabIds[0] === "top-tabs" && tabIds.includes(`top-tab:${RIFT}`) && tabIds.at(-2) === "top-tab:mac" && tabIds.at(-1) === "top-tab-name:mac", `the tabs: ${tabIds}`);
    assert.deepEqual(w.ids(x => x.startsWith("top-")), ["top-chip", ...tabIds, "top-path", "top-path:", "top-drag", "top-find", "top-find-text", "top-kind:read", "top-kind:write", "top-kind:new", "top-kind:gone", "top-whole", "top-missed", "top-alerts", "top-mark", "top-look", "top-gear", "top-follow", "top-dock", "top-back", "top-close"],
      "the mark chip, the path (the space's folder), the search bar, the kind chips, the whole-space button, missed N, the alerts, the mark, (LM1) the Look button, the gear, follow's crosshair, the Inspector's button, the dock button, ← RAM, the ✕");
    assert.equal(text(w.byId("top-alerts")), "1");
    assert.equal(text(w.byId("top-missed")), "missed 120");
    assert.equal(text(w.byId("top-back")), "CATALYST");
    noErrors(w);
  }
  const w = await world({ pics: [CAT], size: [2000, 1100] });
  assert.deepEqual(w.ids(x => x.startsWith("top-")), ["top-chip", ...w.ids(x => x.startsWith("top-tab")), "top-path", "top-path:", "top-drag", "top-find", "top-find-text", "top-kind:read", "top-kind:write", "top-kind:new", "top-kind:gone", "top-whole", "top-alerts", "top-mark", "top-look", "top-gear", "top-follow", "top-dock", "top-back", "top-close"], "no missed events: no missed N");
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

// ---- the loop: asking comet-core, and stopping --------------------------------
if (moving("#24: the loop: comet-core by its full path, next --space ID then --after …")) {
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
if (moving("#24", false)) {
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
if (moving("#24", false)) {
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
if (moving("#24", false)) {
  // On Linux the engine is a systemd user service.
  const w = await world({ pics: [CAT], mode: "no_engine", win: { platform: "linux" } });
  await w.frame();
  assert(text(w.byId("comet-hint")).includes("systemctl --user start comet"), text(w.byId("comet-hint")));
  noErrors(w);
}
if (moving("#24", false)) {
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
if (moving("#24", false)) {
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
if (moving("#24", false)) {
  // (B1) No mark: only the dot grid, nothing asked; the chip empty; the hint line says how to mark a space.
  const w = await world({ spaces: [{ ...riftSpace(), active: false }], pics: [CAT] });
  await w.frame();
  assert.equal(w.core.calls.length, 0);
  assert.equal(w.byId("map-notice"), null, "no words on the map: only the dot grid");
  assert.equal(text(w.byId("top-chip")), "", "the chip empty");
  assert.equal(text(w.byId("hint-text")), "No space is marked: click the chip at the top left to pick the space comet shows");
  noErrors(w);
}
if (moving("#24", false)) {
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
if (moving("#24", false)) {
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
if (moving("#24", false)) pass("the loop: comet-core by its full path, next --space ID then --after SEQ, the newest picture kept, its clock never going back and following a picture's at; a picture comet can't draw skipped; no_engine and a missing comet-core each a line on the map and how to fix it on the hint line, asked again (3 s, 10 s); another machine's space and no space: nothing asked; closing sends seen and stops; a hidden window asks slowly");

// ---- comet-core slow, not ready, or elsewhere: Herdr's words and the engine's ----------
// Herdr's exec fails in its own words, prefixed with the call ("`herdr.exec`: ", v0.1.21 host_modules.rs
// 148/157/358): past its timeout "<program> took longer than N s and was stopped", a program it can't start
// "cannot run <program>: <the system's reason>" (src/mods.rs run_blocking 1100-1150). The stub's exec says
// what Herdr says, at its timeout on the fake clock; the fake comet-core answers next's errors in the
// engine's words (fakecore.mjs ENGINE_WORDS).
const plainHint = w => { const s = text(w.byId("comet-hint")) + text(w.byId("map-notice")); assert(!/herdr\.[a-z]/i.test(s), `Herdr's prefix shown: ${s}`); return s; };
if (moving("#25: comet-core slow, not ready or elsewhere: next says its 20 s wait and …")) {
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
  assert(m.state === "ok" && text(w.byId("comet-hint")).includes(IDLE), "under its 35 s: nothing said");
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
  assert(m.seq > seq && text(w.byId("comet-hint")).includes(IDLE), "the next picture: the keys again");
  noErrors(w);
}
if (moving("#25", false)) {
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
if (moving("#25", false)) {
  // The mark's always slow (34 s, past Herdr's 30 s for it: the PC's scen-r18-c3 F): the mark goes back as it
  // was, and says comet-core was slow; comet-core, stopped, changed nothing. (The pictures meanwhile, the 20 s
  // wait's among them, say what the engine has: off.)
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor();
  w.core.sleep.always = 34000;
  await w.oldKey("shift-w", { key: "w", key_char: "W", modifiers: { shift: true } });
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
if (moving("#25", false)) {
  // comet-core there but not runnable (Permission denied): said so, not "isn't installed".
  const w = await world({ pics: [CAT], mode: "unrunnable" });
  await w.frame();
  assert.equal(text(w.byId("map-notice")), "comet-core can't be runPermission denied (os error 13)");
  const said = plainHint(w);
  assert(said.startsWith("~/.local/bin/comet-core is there but can't be run (Permission denied (os error 13)) · install it again: watch/mac/install-engine.sh"), said);
  noErrors(w);
}
if (moving("#25", false)) {
  // Herdr's refusals of a command (run()'s words carry its prefix too): said without it.
  const w = await world({ pics: [FAM] });
  w.h.refuseRun = { "layout.switch": "layout.switch needs name" };
  await w.click("top-back");
  assert.equal(text(w.byId("hint-text")), "Couldn't go back: layout.switch needs name");
  noErrors(w);
}
if (moving("#25", false)) {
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
  assert(text(w.byId("comet-hint")).includes(IDLE), "the next picture: the keys again");
  noErrors(w);
}
if (moving("#25", false)) {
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
  await w.oldKey("shift-w", { key: "w", key_char: "W", modifiers: { shift: true } });
  assert(!w.core.calls.some(c => c[0] === "always") && text(w.byId("hint-text")) === "comet watches this machine's spaces only", "W asks nothing");
  await S.closeCopy(w.root);
  assert.deepEqual(w.core.seen, [], "no seen for it");
  noErrors(w);
}
if (moving("#25", false)) {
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
if (moving("#25", false)) pass("comet-core slow, not ready or elsewhere: next says its 20 s wait and Herdr gives it 35 s; Herdr's own words read (\"took longer than N s and was stopped\": slow, the picture kept and said calmly, asked again; \"cannot run ...: No such file or directory\": not installed; another reason: can't be run), its prefix never shown; the mark's slow always goes back and says why; io said calmly and asked again in 1 s; other_machine: this machine only, asked no more; running and no_space said plainly");

// ---- nested views: a change redraws only its part ------------------------------
if (moving("#26: nested views: a hover redraws the hint line alone (on the map, the …")) {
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
  // ((FK2) KB1: j's step went with its code; a pick as a click on a box makes it (main.js select), the first box's.)
  S.call(w.root, "event", cx => m.select(m.L.order[0].id, cx, { reveal: true }));
  await w.frame();
  assert.deepEqual(w.rendered.map(name).sort(), [...MAP, "InspPart"].sort(), "a pick redraws the map (its canvas, parts, light and circles) and the Inspector");
  // ((FTop) The kind chips count the map's rows per kind: a picture that changes them redraws the top bar too, one that
  // doesn't, not.)
  const counted = JSON.stringify(m.counts());
  w.core.push({ ...picture("scene-rustc-scan") });
  await w.frame();
  const recount = JSON.stringify(m.counts()) !== counted;
  assert.deepEqual(w.rendered.map(name).sort(), [...MAP, "HintPart", "InspPart", ...(recount ? ["TopPart"] : [])].sort(), `a picture redraws the map, the Inspector and the hint line, the top bar only when its counts changed (${recount})`);
  const again = picture("scene-rustc-scan");
  w.core.push({ ...again, seq: again.seq + 1 });
  await w.frame();
  assert(!w.rendered.map(name).includes("TopPart"), "the same counts again: not the top bar");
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
if (moving("#31: moving dots (grid_motion): off by default (one still path); on, the …")) {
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

// ---- comet's settings window -----------------------------------------------------
if (moving("#39: comet's settings window: opened from the gear or o, laid out like …")) {
  const w = await world({ pics: [CAT] });
  await w.frame();
  await w.oldKey(",", { key_char: "," });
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
  // ((FK3) KB1: the window's keys (- + the trail, h l the section, j k and Enter a kind) went; their clicks are above
  // and below.) At its ends (a window opened while comet-core says 2, then 50): never under 2 or over 50.
  for (const [end, id] of [[2, "settings-trail-less"], [50, "settings-trail-more"]]) {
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
    await S.settle();
    assert.equal(w.core.calls.length, n2, end === 2 ? "never under 2" : "never over 50");
    await S.closeCopy(other);
  }
  S.setShared("comet.settings.top", spec.props.at);
  t = await sdraw();
  await click("settings-section-watch");
  await click("settings-row-kind-write");
  assert(!w.core.calls.some(c => c[0] === "settings" && c[1] === "kind" && c[2] === "write"), "a click on a kind that isn't installed does nothing");
  await click("settings-row-kind-close");
  assert.deepEqual(w.core.calls.at(-1), ["settings", "kind", "close", "off"], "a click switches the row back");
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

// ---- the monitor's life (part M2, contract.md ~17:05 and ~17:20): open, close, comet.open, comet.show, the place ----
if (moving("#45: the monitor's life: comet-core open --space ID before its pictures …")) {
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
  await w.oldKey(">", { key_char: ">" });
  w.h.shared.set(`comet.view.${RIFT}.layout`, { zoom: 0.5, x: 1, y: 2 });
  w.h.shared.set(`comet.view.${RIFT}.pane`, { zoom: 1, x: 0, y: 0 });
  await w.hover("top-close");
  assert(text(w.byId("hint-text")).startsWith("Close the monitor for rift and clear the mark: comet stops watching it (unless it's watched all the time)"), text(w.byId("hint-text")));
  assert(text(w.byId("comet-hint")).endsWith("click  close it"));
  await w.hover("top-close", false);
  assert.deepEqual(w.h.shared.get(`comet.place.${RIFT}`), { folder: "src", sel: "file:src/a.rs", nest: m.nav.nest }, "the place, as it changed");
  w.h.ran.length = 0;
  await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  assert.deepEqual(w.core.calls.filter(c => c[0] === "close"), [["close", "--space", RIFT]], "Q: close --space ID");
  assert.deepEqual(w.h.shared.get("comet.open").spaces, [], "comet.open from close's answer: no space open");
  assert.deepEqual(w.h.shared.get(`comet.place.${RIFT}`), { folder: "", sel: null, nest: m.nav.nest }, "the place forgotten but the nesting (and the view)");
  assert(w.h.shared.get(`comet.view.${RIFT}.layout`) === null && w.h.shared.get(`comet.view.${RIFT}.pane`) === null, "the view's keys removed");
  // (B1) The mark cleared; the layout stays, showing the plain grid (q goes back and keeps the mark).
  assert.deepEqual(w.h.ran.map(x => x.name), [], "the layout stays (no pane to close)");
  assert.equal(w.h.shared.get("comet.mark"), null, "Q clears the mark");
  await w.frame(10);
  assert(m.state === "none" && !m.L && w.byId("map-notice") === null, "the plain grid");
  assert.equal(text(w.byId("hint-text")), "No space is marked: click the chip at the top left to pick the space comet shows");
  // Closed here, it isn't opened again by this copy, which asks nothing more.
  const n = w.core.calls.length;
  await S.advance(30000);
  assert(!w.core.calls.slice(n).some(c => c[0] === "open" || c[0] === "next"), "nothing asked after it closed");
  noErrors(w);
}
if (moving("#45", false)) {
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
if (moving("#45", false)) {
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
  await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  await w.frame();
  assert(!w.core.calls.some(c => c[0] === "close") && w.h.shared.get("comet.mark") === null, "Q: the mark cleared, no close asked");
  noErrors(w);
}
if (moving("#45", false)) {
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
if (moving("#45", false)) {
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
if (moving("#45", false)) {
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
if (moving("#46: the pane form and docking: | and the dock button split the pane the …")) {
  // | in the layout: the monitor as a pane beside the pane the owner was in (pane.split right, mod comet, props
  // {space, dock: a new token}), the keyboard back to that pane (pane.focus); Herdr's run() only queues them, so
  // the new pane is looked for as Herdr makes it (the stub's run() queues too), recorded in comet.panes {token:
  // {pane, space, beside}}, and only then the layout switch (it ends the copy).
  const w = await world({ pics: [FAM], panes: PANES(), focused: FOCUS, shared: { "comet.back": "ram" } });
  await w.hover("top-dock");
  assert(text(w.byId("hint-text")).startsWith("Dock where? Beside the terminal you came from, or in another tab or space") && text(w.byId("comet-hint")).endsWith("click  choose"));
  await w.hover("top-dock", false);
  w.h.ran.length = 0;
  // (B1) | opens "Dock where?"; its first item, beside the terminal you came from, is picked: Enter docks as before.
  await w.oldKey("|", { key_char: "|" });
  assert(w.monitor().menu?.kind === "dock" && w.monitor().menu.i === 0 && w.byId("comet-menu-dock"), "| opens Dock where?, its first item picked");
  await w.click(menuRow(w));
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
  await w.oldKey("|", { key_char: "|" });
  await w.click(menuRow(w));
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.focus", made.pane], ["layout.switch", "ram"]], "already there: its pane gets the keyboard");
  await S.settle();
  S.draw(pane);
  await S.advance(1);
  assert(pane.monitor.kb.is_focused(), "the pane's copy took the keyboard as it became the focused pane");
  // The click way: the dock button does the same; no pane to put it beside: says so, runs nothing.
  w.h.focused = { ...FOCUS, pane: null, terminal: null };
  w.h.ran.length = 0;
  await w.click("top-dock");
  await w.click(menuRow(w));
  assert(!w.h.ran.length && text(w.byId("hint-text")) === "No pane to put it beside: open a terminal tab first");
  await S.closeCopy(pane);
  noErrors(w);
}
if (moving("#46", false)) {
  // Herdr doesn't make the pane (a split it refuses: it says why in a toast): nothing recorded, no switch, said so.
  const w = await world({ pics: [FAM], panes: PANES(), focused: FOCUS });
  w.h.refuseSplit = true;
  w.h.ran.length = 0;
  await w.click("top-dock");
  await w.click(menuRow(w));
  await w.frame(2100);
  assert(!w.h.ran.some(x => x.name === "layout.switch") && !w.h.shared.get("comet.panes"), "no switch, nothing recorded");
  assert(text(w.byId("hint-text")).startsWith("The monitor's pane didn't come"), text(w.byId("hint-text")));
  noErrors(w);
}
if (moving("#46", false)) {
  // A pane copy: its own space (props), wherever the pane is; a smaller top bar (no room for the window's
  // buttons, no ← RAM, no dock button: ⤢ instead); the keyboard only when clicked; the Inspector over the map.
  const other = riftSpace({ id: "sp2", name: "api", active: true, folder: "/Users/owner/api" });
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ spaces: [{ ...riftSpace(), active: false }, other], pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, size: [700, 900], claim: false, pin: false,
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  const m = w.monitor();
  assert(m.form === "pane" && m.space.id === RIFT && m.nav.myPane() === "p50" && m.nav.beside() === "p1", "its space the mark's; its pane from comet.panes");
  assert.deepEqual(w.core.calls[0], ["open", "--space", RIFT], "(B1) a pane opens the marked space as the layout does");
  const top = w.byId("comet-top");
  assert(near(opv(top, "h"), 27.2 * U) && opv(top.kidsResolved[0], "w") === 8 * U, "a smaller top bar, no room for the window's buttons");
  // (The merge's one order for a narrow bar: the filters give way first, here to the mark chip and the path.)
  assert.deepEqual(w.ids(x => x.startsWith("top-")), ["top-chip", "top-path", "top-path:", "top-drag", "top-find", "top-missed", "top-alerts", "top-mark", "top-look", "top-gear", "top-follow", "top-dock", "top-expand", "top-overflow", "top-close"], "the chip, the path, the search bar's magnifier alone (a narrow pane: the kind chips and the whole-space button go, (FTop2) into the \u2026 menu before the \u2715), the counts, the mark, (LM1) the Look button, the gear, follow's crosshair, the Inspector's button, the dock button, ⤢, ✕");
  assert(!m.kb.is_focused(), "it doesn't take the keyboard as it starts");
  w.fire(w.tree().root, "on_mouse_move", { position: { x: 1, y: 1 }, modifiers: {} });
  assert(!w.tree().root.handlers.on_mouse_move && !m.kb.is_focused(), "nor when the pointer passes over it");
  await w.press("file:src/b.rs");
  assert(m.kb.is_focused(), "a press takes it");
  // ((IG1) It never hides: there before anything's picked, no \u2715, i and Esc leave it.)
  assert(w.byId("comet-insp"), "the Inspector there before anything's picked");
  await w.click("file:src/b.rs");
  const insp = w.byId("comet-insp");
  assert(insp && has(insp, "absolute") && opv(insp, "w") <= m.mapW, "a click: the Inspector over the map, no wider than it");
  assert(text(w.byId("comet-inspector")).startsWith("b.rs") && !w.byId("insp-close"), "the pick in it, no \u2715");
  await w.oldKey("i", { key_char: "i" });
  assert(w.byId("comet-insp") && m.sel === "file:src/b.rs", "i: nothing");
  // ((FK3) KB1: Esc's clear and give-back went with escape(); a click on the empty map clears the pick.)
  await w.click("map-scroll");
  assert(w.byId("comet-insp") && m.sel === null, "a click on the empty map clears the pick, the Inspector stays");
  S.call(w.root, "event", cx => m.select(m.L.order[0].id, cx));
  await w.frame();
  assert(m.sel && w.byId("comet-insp"), "a pick ((IG1) the Inspector there)");
  await w.oldKey("|", { key_char: "|" });
  await w.click(menuRow(w));
  assert(text(w.byId("hint-text")).startsWith("This monitor is already beside your terminal"), "| then ⏎ in a pane: it's docked already");
  // ⤢: this monitor in its own layout (it shows the mark: comet.back the layout shown, then the switch).
  w.h.shared.set("layout", "ram");
  w.h.ran.length = 0;
  await w.click("top-expand");
  assert.equal(w.h.shared.get("comet.show"), undefined, "comet.show is gone");
  assert.equal(w.h.shared.get("comet.back"), "ram");
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args.name]), [["layout.switch", "comet"]]);
  await w.hover("top-expand");
  assert(text(w.byId("comet-hint")).endsWith("click  open it"), text(w.byId("comet-hint")));
  await w.hover("top-expand", false);
  noErrors(w);
}
if (moving("#46", false)) {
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
  assert.deepEqual(nextsOf(w)[n], na(RIFT, w.monitor().seq), "back on screen: the current picture at once (naming the picture it has, no wait)");
  noErrors(w);
}
if (moving("#46", false)) {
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
if (moving("#46", false)) {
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
if (moving("#46", false)) {
  // A pane with no record of its own (no dock token: put there some other way) can't close itself: Q closes its
  // monitor, and it says so and closes nothing.
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false }];
  const w = await world({ pics: [FAM], props: { space: RIFT }, panes, focused: { ...FOCUS, pane: "p50", terminal: null }, claim: false });
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  await w.frame(10);
  await w.frame();
  assert(!w.h.paneClosed && w.monitor().state === "closed", "nothing closed (the focused pane is this one, but no bare pane.close)");
  assert.equal(text(w.byId("map-notice")), "This monitor is closedClose this pane with Herdr's own pane close.");
  assert(text(w.byId("comet-hint")).includes("wasn't put here by comet, so it can't close itself"), `no record: ${text(w.byId("comet-hint"))}`);
  // ((FK3) KB1: Esc, which gave the keyboard back (or said how to get back), went with escape(); the closed words
  // name no key.)
  assert(!text(w.byId("comet-hint")).includes(", Q,"), `no Q in the closed words: ${text(w.byId("comet-hint"))}`);
  noErrors(w);
  pass("the pane form and docking: | and the dock button split the pane the owner was in (props {space, dock: a token}), record it in comet.panes, give the keyboard back to it and switch back (one pane per space a tab: that pane gets the keyboard instead); a pane shows its own space, a smaller top bar (⤢, no ← RAM, the path clear of Herdr's grip), takes the keyboard only when clicked, shows the Inspector over the map on a click (i shows or hides it, its ✕ and Esc hide it, Esc then clears the pick, then gives the keyboard back to the pane it's beside); off screen it asks nothing, back it asks at once; (B1) its space closed elsewhere while marked, it opens it again a moment later; (PS) a move of the mark leaves it on its own space; Q closes that pane alone, never a bare pane.close");
}

// ---- (B1) the mark, "Dock where?" and the Inspector toggle (contract.md, Dec 10 ~03:45) ----------------------
const B1P50 = () => [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
const B1TOK = () => ({ "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } });
const API = () => riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb7", index: 1, name: "server", active: true }] });
if (moving("#47: (B1) the mark, Dock where? and the Inspector toggle: @ and the chip …")) {
  // @ (and a click on the chip) lists the spaces under the chip, the marked one picked and with comet's icon; j k move,
  // Esc closes; Enter marks: close the old space, open the new, then comet.mark; every copy moves to it at once (its
  // place for that space back, its picture asked afresh), the old space's place written as it was left.
  const w = await world({ spaces: [riftSpace(), API()], pics: [FAM], claim: true, shared: { "comet.place.sp2": { folder: "", sel: null, nest: 2 } } });
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go("src", null, cx));
  await w.frame();
  await w.oldKey("@", { key_char: "@" });
  assert(m.menu?.kind === "mark" && m.menu.i === 0 && w.byId("comet-menu-mark") && w.byId("menu-0") && w.byId("menu-1"), "@: the spaces, the marked one picked");
  assert.deepEqual(m.menu.items.map(x => [x.label, x.marked]), [["rift", true], ["api", false]], "the marked one with comet's icon");
  const icons = w.tree().all.filter(n => n.kind === "svg" && n.ops.some(o => o[0] === "src" && o[1].endsWith("icons/comet.svg")));
  assert(icons.length >= 3, `comet's icon on the chip and the rows (lit on the marked one): ${icons.length}`);
  // ((FK3) KB1: the menu's j k ⏎ went with comet's keys; the hint line names a row's click, and (CUR) a click outside
  // closing it (Esc still does, unnamed).)
  assert(text(w.byId("comet-hint")).includes("click  a row  \u00b7  a click outside closes it"), `the menu's ways on the hint line: ${text(w.byId("comet-hint"))}`);
  await w.oldKey("escape");
  assert(m.menu === null && !w.byId("comet-menu-mark") && m.sel === null && m.nav.folder === "src", "Esc closes it, nothing else");
  await w.hover("top-chip");
  assert(text(w.byId("hint-text")).startsWith("rift is the marked space") && text(w.byId("comet-hint")).endsWith("click  mark another"), text(w.byId("comet-hint")));
  await w.hover("top-chip", false);
  // (A pick alone isn't written at once: the move writes it, with the place.)
  S.call(w.root, "event", cx => m.select("file:src/b.rs", cx));
  await w.click("top-chip");
  assert(m.menu?.kind === "mark", "a click on the chip opens it too");
  await w.hover("menu-1");
  assert(text(w.byId("hint-text")).startsWith("Mark api: the comet layout shows it (each pane shows its own space), and comet stops watching"), text(w.byId("hint-text")));
  await w.hover("menu-1", false);
  const e0 = w.h.events.length;
  await w.click("menu-1");
  await w.frame(1);
  await w.frame(10);
  const ev = w.h.events.slice(e0).filter(e => /^exec (open|close)|^shared comet\.mark/.test(e));
  // (Then the copy, following the mark, opens it as every copy does: comet-core keeps it open once.)
  assert.deepEqual(ev.slice(0, 3), [`exec close --space ${RIFT}`, "exec open --space sp2", "shared comet.mark"], `close the old, open the new, then the mark: ${ev}`);
  assert.equal(w.h.shared.get("comet.mark").space, "sp2");
  assert(!w.core.open.has(RIFT) && w.core.open.has("sp2"), "rift no longer watched, api watched");
  assert(m.space.id === "sp2" && m.nav.folder === "" && m.nav.nest === 2, "the copy moved: api's place back");
  assert.deepEqual(w.h.shared.get(`comet.place.${RIFT}`), { folder: "src", sel: "file:src/b.rs", nest: null }, "rift's place written as it was left, its pick too");
  await w.frame(10);
  assert(w.core.calls.some(c => c[0] === "next" && c[2] === "sp2"), "api's picture asked for");
  w.core.push({ ...FAM, seq: FAM.seq + 5, space: { ...FAM.space, id: "sp2", name: "api" } });
  await w.frame();
  await w.frame();
  // ((FTop) In the layout the shown space's tab names it; the chip is the spaces' list.)
  assert.equal(text(w.byId("top-tab:sp2")), "api", "the tab names it");
  // A press elsewhere (the map) closes the list; a second click on the chip too.
  await w.oldKey("@", { key_char: "@" });
  await w.click("file:src/b.rs").catch(() => w.click("map-scroll"));
  assert.equal(m.menu, null, "a click on the map closes the list");
  await w.click("top-chip");
  assert(m.menu?.kind === "mark", "(open)");
  await w.click("top-chip");
  assert.equal(m.menu, null, "the chip again closes it");
  // Enter on the marked one: says so, changes nothing.
  await w.oldKey("@", { key_char: "@" });
  const n = w.core.calls.length;
  await w.click(menuRow(w));
  assert(w.core.calls.length === n && text(w.byId("hint-text")) === "api is the marked space already", text(w.byId("hint-text")));
  noErrors(w);
}
if (moving("#47", false)) {
  // Watched all the time: marking another space leaves the old one open (its record goes on).
  const w = await world({ spaces: [riftSpace(), API()], pics: [{ ...FAM, space: { ...FAM.space, always: true } }], claim: true, always: [RIFT] });
  const m = w.monitor();
  await w.frame();
  await w.oldKey("@", { key_char: "@" });
  // ((FK3) KB1: api's row clicked, where j and ⏎ went to it.)
  await w.click(`menu-${m.menu.items.findIndex(x => x.id === "sp2")}`);
  await w.frame(10);
  assert(!w.core.calls.some(c => c[0] === "close") && w.core.calls.some(c => c.join(" ") === "open --space sp2"), "no close for a space watched all the time");
  assert.equal(m.space.id, "sp2");
  noErrors(w);
}
if (moving("#47", false)) {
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
if (moving("#47", false)) {
  // ((IG1) The Inspector never hides (the owner: "We can't make the inspector dissappear, it's the core part of the grid"):
  // no top bar button, no i, a kept `shown: false` of an older version left aside, a pane's there at first too.)
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor();
  assert(w.byId("comet-insp") && !w.byId("top-insp"), "shown at first, no button for it");
  w.h.sharedWrites = [];
  await w.oldKey("i", { key_char: "i" });
  await w.frame();
  assert(w.byId("comet-insp") && !w.h.sharedWrites.some(x => x[0].startsWith("comet.insp")), "i: nothing (no key for it)");
  const w2 = await world({ pics: [FAM], claim: true, shared: { "comet.insp.layout": { shown: false } } });
  assert(w2.byId("comet-insp"), "an old kept `shown: false`: shown");
  noErrors(w2);
  const wp = await world({ pics: [FAM], props: { dock: "tok1" }, panes: B1P50(), focused: FOCUS, claim: false, slot: "p50", size: [710, 900], shared: { ...B1TOK(), "comet.insp.layout": { shown: false } } });
  assert(wp.byId("comet-insp") && !wp.byId("insp-close"), "a narrow pane's: there at first, no \u2715");
  wp.h.sharedWrites = [];
  await wp.oldKey("escape");
  assert(wp.byId("comet-insp") && !wp.h.sharedWrites.some(x => x[0].startsWith("comet.insp")), "Esc: it stays");
  noErrors(wp);
}
if (moving("#47", false)) {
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
  // ((FK3) KB1: j, which skipped the spaces' names, went with the menus' keys; api › server's row is clicked.)
  await w.hover("menu-6");
  assert(text(w.byId("hint-text")).startsWith("Move the monitor to api › server, beside one of its terminals"), text(w.byId("hint-text")));
  await w.hover("menu-6", false);
  w.h.ran.length = 0;
  await w.click("menu-6");
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.split", "p70"]], "split right of api's terminal");
  assert.deepEqual(w.h.ran[0].args.props, { dock: w.h.ran[0].args.props.dock, space: "sp2" }, "(PS) its props: the dock token and the space it goes to");
  await S.advance(60);
  const made = w.h.splits.at(-1);
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane ?? x.args.name]), [["pane.split", "p70"], ["layout.switch", "ram"], ["pane.focus", "p70"]], "recorded, back, the keyboard to the terminal beside it");
  assert.deepEqual(w.h.shared.get("comet.panes")[w.h.ran[0].args.props.dock], { pane: made.pane, space: "sp2", beside: "p70" }, "(PS) recorded with the space it sits in");
  assert(made.tab === "tb7" && w.h.focused.pane === "p70" && w.h.focused.tab === "tb7", "the destination shown, its terminal has the keyboard");
  noErrors(w);
}
if (moving("#47", false)) {
  // In a pane: the move. A new copy in the other tab, the keyboard to the terminal beside it, then the old pane closed
  // by its id. New tab: tab.new {space, mod: "comet", props: {dock}}, the keyboard to the new pane. A pane alone in its
  // space's only tab stays and says why.
  const panes = [...B1P50(), { pane: "p70", terminal: "t70", tab: "tb7", title: "zsh", name: null, focused: true, zoomed: false }];
  const w = await world({ spaces: [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }] }), API()],
    pics: [FAM], props: { dock: "tok1" }, panes, focused: FOCUS, claim: false, slot: "p50", shared: B1TOK() });
  const m = w.monitor();
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.oldKey("|", { key_char: "|" });
  assert(m.menu?.kind === "dock" && w.byId("comet-menu-dock"), "| in a pane: Dock where?");
  await w.click("top-dock");
  assert.equal(m.menu, null, "in a pane too, its button again closes it");
  await w.click("top-dock");
  assert(m.menu?.kind === "dock", "and opens it");
  await w.click("comet-hint");
  assert.equal(m.menu, null, "a press elsewhere (the hint line) closes it");
  await w.oldKey("|", { key_char: "|" });
  m.menu.i = 3;
  w.h.ran.length = 0;
  await w.click(menuRow(w));
  await S.advance(60);
  assert.deepEqual(w.h.ran.map(x => [x.name, x.args.pane]), [["pane.split", "p9"], ["pane.focus", "p9"], ["pane.close", "p50"]], "split in tab 2, its terminal focused, the old pane closed by its id");
  assert(w.h.panes.some(p => p.mod === "comet" && p.tab === "tb2") && !w.h.panes.some(p => p.pane === "p50") && w.h.focused.pane === "p9", "moved; the keyboard with the terminal beside it");
  await S.closeCopy(w.root);
  // New tab in api.
  const w2 = await world({ spaces: [riftSpace(), API()], pics: [FAM], props: { dock: "tok1" }, panes: B1P50(), focused: FOCUS, claim: false, slot: "p50", shared: B1TOK() });
  const m2 = w2.monitor();
  w2.fire(w2.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w2.oldKey("|", { key_char: "|" });
  m2.menu.i = m2.menu.items.findIndex(x => x.kind === "new" && x.space === "sp2");
  w2.h.ran.length = 0;
  await w2.click(menuRow(w2));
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
  await w3.oldKey("|", { key_char: "|" });
  m3.menu.i = m3.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb7");
  w3.h.ran.length = 0;
  await w3.click(menuRow(w3));
  await S.advance(60);
  await w3.frame();
  assert.deepEqual(w3.h.ran.map(x => [x.name, x.args.pane]), [["pane.split", "p70"], ["pane.focus", "p70"]], "made there, the keyboard there, the old pane not closed");
  assert(text(w3.byId("hint-text")).includes("this pane stays, as it's alone in its space's only tab and closing it would close the space"), text(w3.byId("hint-text")));
  // The tab it's in already: says so.
  w3.fire(w3.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w3.oldKey("|", { key_char: "|" });
  m3.menu.i = m3.menu.items.findIndex(x => x.kind === "tab" && x.tab === "tb1");
  w3.h.ran.length = 0;
  await w3.click(menuRow(w3));
  assert(!w3.h.ran.length && text(w3.byId("hint-text")) === "The monitor is in rift › 1 already", text(w3.byId("hint-text")));
  noErrors(w3);
  pass("(B1) the mark, Dock where? and the Inspector toggle: @ and the chip list the spaces (j k, Esc, the marked one with comet's icon), Enter closes the old space (not one watched all the time), opens the new, then writes comet.mark, and the copy moves there (its place back, the old one's written, its picture asked); comet.mark from another copy moves the layout's copy, cleared shows the plain grid and asks nothing; i and the top bar's button hide and show the Inspector (the map takes its room), kept per form, written only when it changes; | in both forms opens Dock where? under the dock button (beside the terminal you came from, each space with its tabs, New tab): a tab gets a comet pane right of its terminal, the layout goes back and the keyboard goes to that terminal; in a pane the old pane then closes by its id, a new tab is tab.new {space, mod, props: {dock}}, a lone pane stays and says why, the tab it's in says so");
}

// ---- the owner's keys (contract.md ~20:20): q back without closing, Q closes, W, !, , and o -------------------
if (moving("#51: the owner's keys (contract ~20:20): q goes back without closing (the …")) {
  // q in the monitor's own layout goes back (to RAM, as ^b M and ← RAM), closing nothing; its words say so.
  const w = await world({ pics: [FAM], claim: true });
  const m = w.monitor();
  await w.hover("top-close");
  // ((FK3) KB1: q isn't named any more.)
  assert(text(w.byId("hint-text")).endsWith("\u2190 CATALYST keeps it") && text(w.byId("comet-hint")).endsWith("click  close it"), text(w.byId("comet-hint")));
  await w.hover("top-close", false);
  w.h.ran.length = 0;
  const r = await w.oldKey("q", { key_char: "q" });
  assert(r.stopped && w.h.ran.some(x => x.name === "layout.switch" && x.args.name === "ram"), "q: back to RAM");
  assert(!w.core.calls.some(c => c[0] === "close") && !m.nav.done, "q closes nothing");
  // o opens the pick as Enter does: a file in $EDITOR, a folder entered.
  S.call(w.root, "event", cx => m.select("file:src/a.rs", cx));
  w.h.ran.length = 0;
  await w.oldKey("o", { key_char: "o" });
  assert(w.h.ran.find(x => x.name === "tab.new")?.args.argv.at(-1).endsWith("/src/a.rs"), "o on a file: in $EDITOR");
  S.call(w.root, "event", cx => m.select("dir:src", cx));
  await w.oldKey("o", { key_char: "o" });
  assert.equal(m.nav.folder, "src", "o on a folder: entered");
  // ! the newest alert, , the settings, W the mark; the words of their parts name them.
  await w.oldKey("!", { key_char: "!" });
  assert.equal(m.sel, "out:~/.ssh/id_ed25519", "! picks the newest alert's file");
  w.h.overlays.length = 0;
  await w.oldKey(",", { key_char: "," });
  assert.equal(w.h.overlays.at(-1)?.props?.role, "settings", ", opens comet's settings");
  // . the eye beside the nesting control (the fix pass: its own section has the rule): on, then off again.
  const dot = await w.oldKey(".", { key_char: "." });
  assert(dot.stopped && m.nav.all === true && !w.h.ran.some(x => x.name === "layout.switch") && m.state === "ok", ". switches the eye on");
  await w.oldKey(".", { key_char: "." });
  assert(m.nav.all === false, ". again: off");
  // Q closes it: comet-core close, the mark cleared; the layout stays (B1).
  w.h.ran.length = 0;
  await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  assert(w.core.calls.some(c => c[0] === "close") && !w.h.ran.some(x => x.name === "layout.switch") && w.h.shared.get("comet.mark") === null, "Q: closed, the mark cleared, the layout stays");
  noErrors(w);
}
if (moving("#51", false)) {
  // Q closes the monitor from a pane too. ((CUR) q's give-back in a pane (the keyboard to the terminal beside it) went
  // with its code, nav.js giveBack: KB1's leftover.)
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [700, 900],
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  const m = w.monitor();
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  S.call(w.root, "event", cx => m.select("file:src/a.rs", cx));
  await w.frame();
  w.h.ran.length = 0;
  // ((FK3) KB1: the hint line lists no key; keys.js's barKeys went.)
  await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  await w.frame();
  assert(w.h.paneClosed?.some(x => x.pane === "p50") && !w.core.calls.some(c => c[0] === "close"), "(PS) Q in a pane: that pane closed (the mark still shows its space)");
  noErrors(w);
  pass("the owner's keys (contract ~20:20): q goes back without closing (the layout's to RAM), Q closes in both forms, o opens the pick as Enter does, ! the newest alert, , the settings, W the mark; the hint words name them");
}

// ---- part M2's review: what Herdr does that the first checks didn't model ----------------------------------
if (moving("#52: part M2's review: a press in a pane reaches Herdr's pane wrapper (the …")) {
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
if (moving("#52", false)) {
  // Q in the layout: serve answers the next waiting for the space (space.open false) before close's own answer;
  // the copy closing it doesn't open it again.
  const w = await world({ pics: [FAM], claim: true });
  const before = w.core.calls.length;
  await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  await w.frame(30000);
  assert(!w.core.calls.slice(before).some(c => c[0] === "open") && !w.core.open.has(RIFT), `closed, not opened again: ${w.core.calls.slice(before).map(c => c[0])}`);
  noErrors(w);
}
if (moving("#52", false)) {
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
    await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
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
if (moving("#52", false)) {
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
// ((FK3) KB1: the g chord's section went with its code (nav.js's chord): comet has no keys.)
if (moving("#52", false)) {
  // A short pane: the strip "elsewhere" isn't drawn (no room), nor the nesting's control in a tiny map; nothing
  // runs past the map's area (clipped). A narrow pane's top bar lets its least needed buttons go (the keys stay).
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [700, 260], pin: false,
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
  const ORDER = ["top-missed", "top-expand", "top-gear", "top-look", "top-mark", "top-follow", "top-dock"];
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
  // line as the pointer is on it; its ✕ still stops tracking. ((FTop2) 380 px: the "…" menu's button, there once a
  // pane's buttons give way, takes its room too.)
  S.setShared("comet.track", { space: RIFT, terminal: "t1", label: "&1 kiro cargo test --workspace", at: 3 });
  const chipIcon = () => { const t = w.tree(), c = w.byId("top-track", t), x = w.byId("top-track-x", t);
    return t.all.find(n => n.kind === "svg" && w.ancestors(n, t).includes(c) && !w.ancestors(n, t).includes(x)) ?? null; };
  for (const [W, small] of [[380, false], [320, true], [300, true]]) {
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
if (moving("#52", false)) {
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
  // ((FXJ) The calls at once wait 0 s, the others 2 s.)
  assert(since.length >= 2 && since.every(c => c[c.indexOf("--wait") + 1] === "2" || c[c.indexOf("--wait") + 1] === "0") && since.some(c => c[c.indexOf("--wait") + 1] === "2"), `every call since the first change waits 2 s, or 0 s asking at once: ${since.map(c => c[c.indexOf("--wait") + 1])}`);
  // The call made before the first change keeps its 20 s wait; the rest have let go but the loop's own.
  assert(m.asks <= 2, `the short waits let go (${m.asks} in flight)`);
  await S.advance(12000);
  await w.frame();
  await w.frame(25000);
  assert.equal(nextsOf(w).at(-1)[nextsOf(w).at(-1).indexOf("--wait") + 1], "20", "a while later: the usual 20 s wait");
  noErrors(w);
}
if (moving("#52", false)) {
  // The path's parts: a part under the pointer that the next draw folds into "…" lets go of its words; the first
  // part has the space's name as the picture has it.
  const D = deep();
  D.space.name = "web-renamed";
  // (B1: 1,000 px, as the mark chip takes some of the path's room; A2c: 1,060 px, as follow's crosshair takes a button's;
  // (LM1) 1,120 px, as the Look button takes one more; (FTop) 1,260 px, as the layout's tabs and the counted kind chips
  // take more: 1,200 to 1,300 px show app at app/ui and fold it at app/ui/forms/deeper.)
  const w = await world({ spaces: [riftSpace({ id: D.space.id, name: "web", folder: "/Users/owner/web" })], pics: [D], size: [1260, 900] });
  const m = w.monitor();
  // (B1) The mark chip has the space's name as the picture has it; the path's first part is the space's folder.
  // ((FTop) On the shown space's tab in the layout, cut to the bar's room here (tab names give way first).)
  const tabName = text(w.byId(`top-tab:${D.space.id}`));
  assert(m.tabsNow().find(t => t.here)?.name === "web-renamed" && tabName.endsWith("\u2026") && "web-renamed".startsWith(tabName.slice(0, -1)), `the picture's name, on its tab: ${tabName}`);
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
  // ((MS) A pane narrower than TABS_MIN has no tabs: there the mark chip still carries the space's name, the picture's
  // (FTop moved this check to the layout's tab, which left the chip's name unchecked).)
  const panes = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false },
    { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w2 = await world({ spaces: [riftSpace({ id: D.space.id, name: "web", folder: "/Users/owner/web" })], pics: [D], props: { space: D.space.id, dock: "tok1" }, panes,
    focused: { ...FOCUS, space: D.space.id }, claim: false, size: [600, 900], shared: { "comet.panes": { tok1: { pane: "p50", space: D.space.id, beside: "p1" } } } });
  await w2.frame(); await w2.frame();
  assert(!w2.ids(x => x.startsWith("top-tab:")).length && text(w2.byId("top-chip")).startsWith("web-renamed"), `a 600 px pane: no tabs, the picture's name on the chip (${text(w2.byId("top-chip"))})`);
  noErrors(w2);
}
if (moving("#52", false)) {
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
if (moving("#52", false)) {
  // a in a pane on the part already picked: the Inspector at once; a pick that goes away takes it with it.
  // ((U1b) A pane under PANE_SIDE, whose Inspector is hidden until asked for.)
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ pics: [FAM], props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, claim: false, size: [710, 900],
    shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } } } });
  const m = w.monitor();
  await w.press("file:src/b.rs");
  S.call(w.root, "event", cx => m.select("out:~/.ssh/id_ed25519", cx));
  await w.frame();
  assert(w.byId("comet-insp"), "((IG1) it stays: it never hides)");
  await w.oldKey("!", { key_char: "!" });
  assert(w.byId("comet-insp"), "! on the part picked: the Inspector");
  const less = JSON.parse(JSON.stringify(FAM));
  less.seq += 1;
  less.outside = less.outside.filter(o => o.path !== "~/.ssh/id_ed25519");
  less.alerts = [];
  w.core.push(less);
  await w.frame();
  await w.frame();
  // (B1) The Inspector stays: the pick gone, it shows the space. ((IG1) i: nothing; the next j picks in it.)
  assert(!m.sel && w.byId("comet-insp"), "the pick gone: the Inspector shows the space");
  await w.oldKey("i", { key_char: "i" });
  // ((FK3) KB1: j went; a pick as a click on a box makes it.)
  S.call(w.root, "event", cx => m.select(m.L.order[0].id, cx));
  await w.frame();
  assert(m.sel && w.byId("comet-insp"), "i: nothing; the next pick, the Inspector there");
  noErrors(w);
}
if (moving("#52", false)) {
  // The nesting's limit inside a folder: as deep as the folders it lists there go (all listed), not the space's.
  const D = deep();
  D.files.push({ path: "zz", folder: true }, { path: "zz/a.ts" });
  const w = await world({ spaces: [riftSpace({ id: D.space.id })], pics: [D] });
  const m = w.monitor();
  S.call(w.root, "event", cx => m.nav.go("zz", null, cx));
  await w.frame();
  assert.equal(m.nav.nestMax(), 1, "zz holds no folders: 1 level");
  await w.oldKey(">", { key_char: ">" });
  assert(text(w.byId("hint-text")).includes("as deep as the folders in zz/ go"), text(w.byId("hint-text")));
  noErrors(w);
}
if (moving("#52", false)) {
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
  await w.oldKey("|", { key_char: "|" });
  await w.click(menuRow(w));
  assert(!w.h.ran.length && text(w.byId("hint-text")).startsWith("The monitor isn't open yet: the dock button puts it beside"), text(w.byId("hint-text")));
  await w.frame(3500);
  await w.oldKey("|", { key_char: "|" });
  await w.click(menuRow(w));
  assert.deepEqual(w.h.ran.map(x => x.name), ["pane.split", "pane.focus"], "open: | docks");
  await S.advance(60);
  noErrors(w);
}
if (moving("#52", false)) {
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
  // ((FK3) KB1: j went; a pick as a click on a box makes it.)
  S.call(w.root, "event", cx => m.select(m.L.order[0].id, cx));
  await w.frame();
  assert(m.sel && w.h.shared.get(`comet.place.${RIFT}`).sel === null, "(a pick alone waits for the copy's end)");
  await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  await w.frame();
  await S.closeCopy(w.root);
  assert.deepEqual(w.h.shared.get(`comet.place.${RIFT}`), { folder: "", sel: null, nest: null }, "forgotten but the nesting (and the view), after the copy's end too");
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
  await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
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
  // ((FK3) KB1: Esc's give-back (and its words with the pane beside gone) went with escape().)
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
  // Herdr busy, making the pane 180 ms after the split: the docker keeps looking (every 50 ms, 2 s at most).
  const w = await world({ pics: [FAM], panes: PANES(), focused: FOCUS, shared: { "comet.back": "ram" } });
  w.h.commandLag = 180;
  w.h.ran.length = 0;
  await w.oldKey("|", { key_char: "|" });
  await w.click(menuRow(w));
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
  await w.oldKey("|", { key_char: "|" });
  await w.click(menuRow(w));
  await S.advance(60);
  const token = w.h.ran.find(x => x.name === "pane.split").args.props.dock, made = w.h.splits.at(-1).pane;
  assert(made !== "p40" && w.h.shared.get("comet.panes")[token]?.pane === made, `the new pane recorded, not the older one: ${JSON.stringify(w.h.shared.get("comet.panes"))}`);
  noErrors(w);
}

// ---- the fix pass (the review of the merged monitor, Dec 9 ~23:05: mon-review-notes.md) -------------------------
// Every string drawn anywhere in tree T (each element's own text children).
const drawnText = t => t.all.flatMap(n => (n.kidsResolved ?? n.kids ?? []).filter(k => typeof k === "string"));
const CONTROL = /[\x00-\x1f\x7f]/;
if (moving("#55: names from outside: file, folder, strip box, program and argument …")) {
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
  await w.oldKey("enter");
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
  // A dock waits for its pane (the review's finding 6): q, ← RAM and Q wait while it does (each says so), so the
  // copy doesn't end before the pane is recorded; Herdr busy 180 ms: recorded, then one switch.
  const w = await world({ pics: [FAM], panes: PANES(), focused: FOCUS, shared: { "comet.back": "ram" } });
  w.h.commandLag = 180;
  w.h.ran.length = 0;
  await w.oldKey("|", { key_char: "|" });
  await w.click(menuRow(w));
  await S.advance(60);
  assert(w.monitor().nav.docking, "the dock waits for its pane");
  await w.oldKey("q");
  assert(!w.h.ran.some(x => x.name === "layout.switch") && text(w.byId("hint-text")).startsWith("Putting the monitor beside your terminal: back in a moment"), `q waits: ${text(w.byId("hint-text"))}`);
  await w.click("top-back");
  assert(!w.h.ran.some(x => x.name === "layout.switch"), "← RAM waits too");
  const calls = w.core.calls.length;
  await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
  assert(!w.core.calls.slice(calls).some(c => c[0] === "close") && text(w.byId("hint-text")).includes("its \u2715 closes it once its pane is there"), `Q waits: ${text(w.byId("hint-text"))}`);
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

// ---- a color per process (the owner, Dec 10 2026: "each process should be it's own color"; hues.js) ----------
{
  const mod = await (await import("./harness.mjs")).loadMod(), { Hues, procColor } = mod.hues, { PALETTE, HUES, LEAVE_OUT, GRAY, DIM } = mod.look;
  // The palette: nine hues ((FK, contract.md Dec 11 2026) white went: it's the beam's colour in tree mode, no process's
  // in either mode), none red or gray, all different; a hue can be left out by name.
  assert(PALETTE.length === 9 && new Set(PALETTE).size === PALETTE.length, `nine hues: ${PALETTE}`);
  assert(!PALETTE.includes("#ff6b6b") && !PALETTE.includes("#7d8a83") && !PALETTE.includes(mod.look.WHITE) && LEAVE_OUT.length === 0 && HUES.length === PALETTE.length, "no red, no gray, no white, none left out yet");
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
  pass("a color per process (hues.js): nine hues, none red, gray or white, each clear on the background; a new circle takes its name's old hue if free, else the first free; kept across pictures and through an exec; freed when the circle leaves the map; with more circles than hues the one freed longest ago; outsiders gray");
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
  await w.oldKey("e", { key_char: "e" });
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
if (moving("#69: the filters (filter.js): the whole-space button, Dead boxes gray or …")) {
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
  // The whole-space button: (GR1) Dead boxes gray, shared comet.dead (every space's), never in the place; again: go.
  const before = m.L.oboxes.length;
  await w.click("top-whole");
  assert.equal(F.whole, true);
  assert.equal(w.h.shared.get("comet.dead"), "gray", "comet.dead gray while the whole space shows");
  assert(!("whole" in place()), "nothing of it in the place");
  assert(m.L.oboxes.length >= before, "the whole space draws every outside place (but programs' own)");
  assert(say().startsWith("Dead boxes gray"), say());
  await w.click("top-whole");
  assert.equal(F.whole, false);
  assert.equal(w.h.shared.get("comet.dead"), "go", "comet.dead go again");
  assert.deepEqual(kept(), [], "back to the touched view: nothing in the place");
  // { }: from all, one fewer than are drawn; down to 1; } up to 20, then all.
  const drawn = m.L.circles.filter(c => !c.dim).length;
  assert(drawn >= 3, `the scene draws several comets (${drawn})`);
  await w.oldKey("{", { key_char: "{" });
  assert.equal(F.count, drawn - 1, "{ from all: one fewer than are drawn");
  assert.equal(place().count, drawn - 1, "kept as count");
  assert(F.last.procs.size <= drawn, `the count, and cat for its alert (${F.last.procs.size})`);
  for (let i = 0; i < 25; i++) await w.oldKey("{", { key_char: "{" });
  assert.equal(F.count, 1, "down to 1");
  assert.equal(say(), "1 comet: the fewest");
  for (let i = 0; i < 19; i++) await w.oldKey("}", { key_char: "}" });
  assert.equal(F.count, 20, "} up to 20");
  await w.oldKey("}", { key_char: "}" });
  assert.equal(F.count, null, "then all");
  assert(!("count" in place()), "all: count left out of the place");
  await w.oldKey("}", { key_char: "}" });
  assert.equal(say(), "Every comet shows: the most");
  // f: typing goes to the search bar (j too); Esc leaves it keeping the filter; Esc again clears it.
  const sel0 = m.sel;
  await w.oldKey("f", { key_char: "f" });
  assert.equal(F.typing, true, "f puts the cursor in the search bar");
  for (const ch of "cargj") await w.oldKey(ch, { key_char: ch });
  await w.oldKey("backspace");
  await w.oldKey("o", { key_char: "o" });
  assert.deepEqual([F.find, F.good, m.sel], ["cargo", "cargo", sel0], "typed into the bar (j, k and the rest don't move the pick)");
  assert(!("find" in place()), "not written at each key (each write redraws every mod)");
  const shownNames = () => [...F.last.procs].map(id => CAT.procs.find(p => p.id === id).name).sort();
  assert(shownNames().includes("cargo") && !shownNames().includes("nvim") && !shownNames().includes("git"), `cargo's comets: ${shownNames()}`);
  assert(shownNames().includes("cat"), "cat for its alert");
  await w.oldKey("(", { key_char: "(" });
  assert.deepEqual([F.find, F.good, F.bad()], ["cargo(", "cargo", true], "an invalid pattern keeps the last good filter");
  assert(shownNames().includes("cargo") && !shownNames().includes("nvim"), "(still cargo's)");
  await w.oldKey("backspace");
  await w.oldKey("escape");
  assert.deepEqual([F.typing, F.find], [false, "cargo"], "Esc leaves the bar, the filter kept");
  assert.equal(place().find, "cargo", "kept in the place as the bar is left");
  // ((FK3) KB1: Esc again, which cleared it (filters.escape), went; emptied in the bar, it's cleared.)
  await w.oldKey("f", { key_char: "f" });
  for (let i = 0; i < 5; i++) await w.oldKey("backspace");
  await w.oldKey("escape");
  assert.deepEqual([F.typing, F.find, F.good], [false, "", ""], "emptied in the bar: cleared");
  assert(!("find" in place()), "and the place forgets it");
  assert.equal(F.last === null || F.last.matches === null, true, "no search: no match count");
  // e: the kinds as a menu. ((FK3) KB1: its j k, ⏎ and Space went; a click on a row shows that kind alone (again:
  // all), a ⌘-click adds or removes it, as the chips, and closes it; Esc closes it too.)
  await w.oldKey("e", { key_char: "e" });
  // ((CUR) No row of it lit for a keyboard: the menu holds nothing but that it's open.)
  assert.deepEqual(F.menu, {}, "e opens the menu");
  const row = async (k, modifiers = {}) => { if (!F.menu) await w.oldKey("e", { key_char: "e" }); await w.click(`kind-menu:${k}`, 1, modifiers); };
  await row("write");
  assert.deepEqual([F.menu, F.kinds, place().kinds], [null, ["write"], ["write"]], "a click: written alone, the menu closed, kept");
  await row("read", { platform: true });
  assert.deepEqual(F.kinds, ["read", "write"], "a \u2318-click adds read");
  await row("gone", { platform: true });
  assert.deepEqual(F.kinds, ["read", "write", "gone"], "and deleted");
  await row("new", { platform: true });
  assert.equal(F.kinds, null, "all four: every kind (left out of the place)");
  assert(!("kinds" in place()));
  if (!F.menu) await w.oldKey("e", { key_char: "e" });
  await w.oldKey("escape");
  assert.equal(F.menu, null, "Esc closes the menu");
  await row("read");
  assert.deepEqual(F.kinds, ["read"], "read alone");
  await row("read");
  assert.equal(F.kinds, null, "read alone again: all");
  noErrors(w);
}
if (moving("#69", false)) {
  // Restored from comet.place; an invalid find kept as text, no filter.
  const w = await world({ pics: [CAT], whole: false, shared: { [`comet.place.${RIFT}`]: { folder: "", sel: null, nest: 2, whole: true, find: "git", kinds: ["read", "bogus"], count: 99 } } });
  await w.frame();
  const F = w.monitor().filters;
  assert.deepEqual([F.whole, F.find, F.good, F.kinds, F.count], [false, "git", "git", ["read"], 20], "restored (a count over 20 is 20; unknown kinds dropped; (GR1) a place's whole left alone: Dead boxes is comet.dead's)");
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
  pass("the filters (filter.js): the whole-space button, Dead boxes gray or go (shared comet.dead, never in the place); { } from all to one fewer than drawn, down to 1, up to 20 then all; f typing (j too), an invalid pattern keeping the last good one, Esc keeps, Esc again clears, written as the bar is left; e's menu (j k, Enter alone and again all, Space adds or removes, Esc); restored from comet.place; the settings read after the first next and on a newer comet.settings.at, the defaults from an older engine");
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
  await w2.oldKey("f", { key_char: "f" });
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
  await w.oldKey("f", { key_char: "f" });
  for (const ch of GOOD) await w.oldKey(ch, { key_char: ch });
  for (let k = 0; k < 10 && F.going; k++) await w.frame(w.mod.filter.GO_ON_MS);
  const M0 = F.last.matches;
  assert.deepEqual([F.good, F.bad(), M0 > 0, F.last.procs.has("998@1")], [GOOD, false, true, true], `${GOOD}: good, ${M0} match`);
  const t0 = performance.now();
  await w.oldKey("$", { key_char: "$" });
  const took = performance.now() - t0;
  // (RX3) The cat scene's texts first, then the long line: unfinished, then refused a tick later by the long line alone.
  for (let k = 0; k < 10 && F.going; k++) await w.frame(w.mod.filter.GO_ON_MS);
  assert.deepEqual([F.find, F.good, F.bad(), w.mod.view.pattern(SLOW).slow, F.last.matches, F.going], [SLOW, GOOD, true, true, M0, null], "too slow: refused, the last good one in use");
  assert.equal(opv(w.byId("top-find"), "border_color"), RED, "the bar red");
  assert.equal(text(w.byId("hint-text")), `Too slow: ${SLOW} \u00b7 ${X.TOO_SLOW} \u00b7 the map keeps the last good one (${GOOD})`, "the hint line says why");
  assert(took < 500, `(the keystroke in ${took.toFixed(0)} ms)`);
  await w.oldKey("escape");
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
  await w2.oldKey("f", { key_char: "f" });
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
    await w.oldKey("f", { key_char: "f" });
    const tick = () => w.h.timers.filter(t => !t.cancelled && /this\.tick\(/.test(String(t.fn))).length;
    for (const ch of p.slice(0, -1)) await w.oldKey(ch, { key_char: ch });
    assert(tick() <= 1, `typed fast: one timer at most (${tick()})`);
    for (let k = 0; k < 10 && F.going; k++) await w.frame(FL.GO_ON_MS);
    const prev = F.last;
    await w.oldKey(p.slice(-1), { key_char: p.slice(-1) });
    // ((Merge 6, review 5) The set kept is made from this picture, with the processes the set before matched: the same
    // comets here, the picture being the same.)
    const ids = s => JSON.stringify([...(s?.procs ?? [])].sort());
    assert.deepEqual([F.going?.find, F.good, F.bar().matches, tick(), ids(F.last) === ids(prev)], [p, p, null, 1, true], `${p}: unfinished after the first pass, the map keeping the set it had, the count waiting, one timer`);
    assert.equal(text(w.byId("hint-text")), `Still searching the command lines for ${p}\u2026 \u00b7 esc or \u23ce leaves the bar, the search kept`, "the hint line says so");
    assert(!w.byId("top-find-count"), "no count yet");
    // (Out of the bar, the search kept: the hint line says it all the same.)
    await w.oldKey("escape");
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
    await w.oldKey("f", { key_char: "f" });
    await w.oldKey("backspace"); await w.oldKey("backspace");
    assert(tick() <= 1, "one timer at most");
    // ((FK3) KB1: Esc leaves the bar; Esc again, which cleared it, went: the bar emptied instead.)
    await w.oldKey("escape"); S.call(w.root, "event", cx => F.setText("", cx)); await w.frame();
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
    await w.oldKey("f", { key_char: "f" });
    for (const ch of p.slice(0, -1)) await w.oldKey(ch, { key_char: ch });
    for (let k = 0; k < 10 && F.going; k++) await w.frame(FL.GO_ON_MS);
    const off = m.offScreen;
    m.offScreen = () => true;
    await w.oldKey(p.slice(-1), { key_char: p.slice(-1) });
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
    await w.oldKey("f", { key_char: "f" });
    for (const ch of A) await w.oldKey(ch, { key_char: ch });
    await w.oldKey("escape");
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
if (moving("#74: the top bar's filters: the magnifier, the field with its cursor, the …")) {
  // The top bar's filters (draw.js filterEls): the magnifier, the field, the match count, red while invalid; the kind
  // chips (a click alone, again all, ⌘-click adds or removes); e's menu under them; the whole-space button; in a narrow
  // pane the magnifier alone, opening the field. The comet count beside the nesting control.
  // ((FTop) 2,000 px: at 1,800 the layout's tabs (the shown one and Whole Mac at their least) and the counted kind chips
  // leave the open field no room beside the path's keep, so it gives way to its magnifier there, the contract's default.)
  const w = await world({ pics: [CAT], whole: false, size: [2000, 1100] });
  let t = await w.frame();
  const m = w.monitor(), F = m.filters, RED = w.mod.look.RED;
  const find = () => w.byId("top-find"), svgOf = n => w.tree().all.find(x => x.kind === "svg" && w.ancestors(x, w.tree()).includes(n));
  assert(find() && opv(svgOf(find()), "src") === "mods/comet/icons/search.svg", "the magnifier");
  assert.equal(text(w.byId("top-find-text")), "search", "the field, empty");
  assert(!w.byId("top-find-count"), "no count without a search");
  await w.click("top-find");
  assert(F.typing, "a click on the search bar puts the cursor there");
  for (const ch of "cargo") await w.oldKey(ch, { key_char: ch });
  assert.equal(text(w.byId("top-find-text")), "cargo\u258f", "what's typed, the cursor after it");
  assert.equal(text(w.byId("top-find-count")), String(F.last.matches), "how many processes match");
  assert(F.last.matches >= 2, `cargo matches several (${F.last.matches})`);
  assert(text(w.byId("hint-text")).startsWith("Searching names and command lines"), text(w.byId("hint-text")));
  await w.oldKey("[", { key_char: "[" });
  assert.equal(opv(find(), "border_color"), RED, "red while the pattern is invalid");
  assert(!w.byId("top-find-count"), "no count for an invalid pattern");
  assert(text(w.byId("hint-text")).startsWith("Not a pattern yet: cargo["), text(w.byId("hint-text")));
  await w.oldKey("backspace");
  assert.notEqual(opv(find(), "border_color"), RED, "good again");
  await w.oldKey("escape");
  // ((FK3) KB1: Esc again, which cleared the bar, went: emptied instead.)
  S.call(w.root, "event", cx => F.setText("", cx)); await w.frame();
  // (Drawn by A1's look (the merge): where the shown comets came from, a dim head at DIM_HEAD without glow, tail or
  // launch arc; a comet's own files, a "+N" chip in its name pill.)
  await w.oldKey("f", { key_char: "f" });
  for (const ch of "^rustc$") await w.oldKey(ch, { key_char: ch });
  await w.oldKey("escape");
  const CMd = w.mod.comets, td = w.tree(), coreOp = c => opv(w.byId(`core:${c.id}`, td), "opacity");
  const dimC = m.L.circles.find(c => c.dim && c.pr.name === "cargo"), ownC = m.L.circles.find(c => c.own);
  assert(dimC && near(coreOp(dimC), CMd.DIM_HEAD * (dimC.running ? 1 : 0.4), 1e-9) && !dimC.tail && !dimC.arc, `cargo, where rustc came from: a dim head without tail or arc (${m.L.circles.map(c => c.pr.name + (c.dim ? " dim" : "") + " " + coreOp(c))})`);
  assert(!td.all.some(n => has(n, "rounded_full") && w.ancestors(n, td).includes(w.byId(dimC.id, td)) && String(opv(n, "bg") ?? "").startsWith(dimC.color) && opv(n, "bg") !== dimC.color), "no glow on a dim head");
  assert(m.L.circles.filter(c => !c.dim).every(c => near(coreOp(c), c.running ? 1 : 0.4, 1e-9)), "the shown ones not dimmed so");
  assert(ownC && text(w.byId(`own:${ownC.id}`, td)) === `+${ownC.own.count}` && w.ancestors(w.byId(`own:${ownC.id}`, td), td).includes(w.byId(`tag:${ownC.id}`, td)), `${ownC?.pr.name}: its own files' count, +${ownC?.own.count}, in its name pill`);
  await w.oldKey("escape");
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
  await w.oldKey("e", { key_char: "e" });
  t = w.tree();
  const menu = w.byId("kind-menu", t);
  assert(menu && has(menu, "absolute") && near(opv(menu, "right"), m.chipsRight) && opv(menu, "top") > 0, "the menu under the chips");
  assert.deepEqual(menu.kidsResolved.map(k => S.idOf(k)), ["kind-menu:read", "kind-menu:write", "kind-menu:new", "kind-menu:gone"]);
  // ((FK3) KB1: j, which lit the next row, went with the menu's keys.)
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
  assert(text(w.byId("hint-text")).startsWith(`How many comets show: ${drawn}, the busiest over the last 10 s`) && text(w.byId("hint-text")).includes("\u2039 fewer, \u203a more"), text(w.byId("hint-text")));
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
  pass("the top bar's filters: the magnifier, the field with its cursor, the match count, red while invalid (its words on the hint line); the kind chips with the boxes' icons (a click alone, again all, ⌘-click out and back in, lit while picked, their words); e's menu under the chips, a row's click alone; the whole-space button lit while on; the comet count beside the nesting control (a comet icon, ‹ N ›, all, its words); a narrow pane's magnifier opening the field");
}

// ---- part P: Save as preset, into ~/.config/comet/presets.json (a home folder of the check's own) ----------------
if (moving("#78: part P, Save as preset: a name typed in the row (keys go to it; Enter …")) {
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
    assert.deepEqual(saved, { presets: [{ name: "Mine", settings: { trail_style: "lines", box_life_s: 60, places: "packed", rank: "busiest", grid_motion: false }, try: tryOf(["arcs"]), ticks: { start: 60, feed: 20, tick_s: 0.5 }, fade: 0.25, see: { nodes: 0, panels: 0 }, dead: "go", tint: true, group: true, bursts: "fan" }] }, "the values now, under its name ((S1) no Slide the view: presets leave it alone; (TR1) the see-throughs, solid as they come; (GR1) Dead boxes as Calm has it, go; (CUR) Tint, Group numbered folders and Bursts as they come)");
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

// ---- (A2b) the Inspector's comet list (contract.md, Dec 10 ~05:10): nothing picked, the comets on screen as a family
// ---- tree; hovering a row lights its family, a click picks it, Esc goes back to the list ----
if (moving("#81: (A2b) the Inspector's comet list: nothing picked, a row for each …")) {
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
  // ((FK3) KB1: Esc went (escape()); a click on the empty map clears the pick.)
  await w.click("map-scroll");
  assert(m.sel === null && rows().length === onScreen.length, "a click on the empty map: back to the list");
  void lit;
  noErrors(w);
  // A pane: a comet picked from its Inspector's list, Esc goes back to the list (the Inspector stays); again, it hides.
  // ((U1b) A pane under PANE_SIDE, whose Inspector comes over the map, at its least; the map fitted, so cargo's head is in it.)
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const p = await world({ spaces: [{ ...riftSpace(), active: false }, riftSpace({ id: "sp2", name: "api", active: true, folder: "/Users/owner/api" })], pics: [FAM],
    props: { space: RIFT, dock: "tok1" }, panes, focused: FOCUS, size: [710, 900], claim: false, view: "fit", shared: { "comet.panes": { tok1: { pane: "p50", space: RIFT, beside: "p1" } }, "comet.insp.pane": { pin: true, w: 260 } } });
  const pm = p.monitor();
  assert(p.byId("comet-insp") && p.ids(x => x.startsWith("insp-proc:")).length > 0, "its button: the pane's Inspector over the map, the list in it");
  await p.click(`insp-proc:${cargo.id}`);
  assert(pm.sel === `circle:${cargo.id}` && p.byId("comet-insp"), "a row picked");
  await p.click("map-scroll");
  assert(pm.sel === null && p.byId("comet-insp") && p.byId(`insp-proc:${cargo.id}`), "a click on the empty map: back to the list, the Inspector stays");
  // ((IG1) Esc never hides it.)
  await p.oldKey("escape");
  assert(p.byId("comet-insp"), "Esc again: it stays");
  await p.click(`core:${cargo.id}`);
  await p.click("map-scroll");
  assert(p.byId("comet-insp") && pm.sel === null, "a pick on the map: a click on the empty map clears it, the Inspector stays");
  noErrors(p);
  pass("(A2b) the Inspector's comet list: nothing picked, a row for each comet on screen as a family tree (each under the nearest one it came from on screen: kiro, cargo, rustc indented; running first, then by start), each with its hue dot, its name and count, how long it has run, the kind's icon of its touch and its file; a row under the pointer lights its family on the map; a click picks it, Esc goes back to the list (in a pane too, the Inspector staying; a pick on the map: Esc hides it first, as before)");
}

// ---- (A2b) tracking, the monitor's side (contract.md, Dec 10 ~05:45): shared comet.track {space, terminal, label, at}:
// ---- only that terminal's family (where they came from dim), a top-bar chip with a ✕ that keeps the mark; a mark moved
// ---- to another space, or cleared, clears it ----
if (moving("#83: (A2b) tracking (comet.track): only that terminal's comets (an alert's …")) {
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
if (moving("#84: (merge 2) the parts together: Space picked in the settings window …")) {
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

// ---- (fix 2) the comets pass's monitor review (mon-review2-notes.md): the filters follow the mark (finding 1); a
// ---- preset that fails partway (4); one comet pane a tab (5); a lone pane keeps its record (7); presets.json's names (8) ----
const API2 = () => riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb9", index: 1, name: "1", active: true }] });
{
  // Finding 1: each space shows its own search, kinds, comet count and view as the mark moves, and nothing of one
  // space's is kept in the other's place. rift keeps none (everything); api keeps written files only. ((GR1) Dead boxes is
  // every space's, comet.dead: gray here, in both, as the mark moves.)
  const apiPlace = { folder: "", sel: null, nest: null, kinds: ["write"] };
  const w = await world({ spaces: [riftSpace(), API2()], pics: [FAM], claim: true, whole: false, shared: { "comet.place.sp2": apiPlace, "comet.dead": "gray" } });
  await w.frame(600);
  const m = w.monitor(), F = m.filters, none = { find: "", good: "", kinds: null, count: null, whole: true, typing: false, menu: null };
  const state = () => ({ find: F.find, good: F.good, kinds: F.kinds, count: F.count, whole: F.whole, typing: F.typing, menu: F.menu });
  const shiftA = () => w.click("top-whole");
  // On rift: "cargo" searched, a comet fewer, then the kinds' menu opened.
  await w.oldKey("f", { key_char: "f" });
  for (const ch of "cargo") await w.oldKey(ch, { key_char: ch });
  await w.oldKey("escape");
  await w.oldKey("{", { key: "[", key_char: "{", modifiers: { shift: true } });
  const riftF = F.place();
  assert(riftF.find === "cargo" && Number.isInteger(riftF.count) && !riftF.whole && !riftF.kinds, `rift's filters: ${JSON.stringify(riftF)}`);
  await w.oldKey("e", { key_char: "e" });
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
  assert.deepEqual(w.h.shared.get(`comet.place.${RIFT}`), { folder: "", sel: null, nest: null, ...riftF }, "rift's kept as it was left");
  // A change on api (the whole-space button twice: (GR1) Dead boxes gray and back, every space's) leaves api's own place as
  // it was: nothing of rift's.
  await shiftA(); await shiftA();
  const kept = w.h.shared.get("comet.place.sp2");
  assert(!("whole" in kept) && JSON.stringify(kept.kinds) === '["write"]' && !("find" in kept) && !("count" in kept) && w.h.shared.get("comet.dead") === "gray", `api's place after a change: ${JSON.stringify(kept)}`);
  // Typing in api's bar as the mark moves back: rift's own again, the typing ended.
  await w.oldKey("f", { key_char: "f" });
  await w.oldKey("x", { key_char: "x" });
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
  pass("(fix 2) the filters follow the mark: a moved mark brings the new space's own search, kinds, comet count and view (each back to its default where its place keeps none), the typing ended and the kinds' menu closed; nothing of one space's filters is shown in or kept into another's place");
}
if (moving("#89: (fix 2) a preset's Try switches are written only once all its …")) {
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
  assert.deepEqual(w.h.shared.get("comet.try"), tryOf(["wrappers", "sizes", "arcs", "rest", "own", "family", "lines", "rings"], "tapered"), "Classic's Try switches set");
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
  await w.oldKey("|", { key_char: "|" });
  await w.click(menuRow(w));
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
    await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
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
  const Q = async () => { w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} }); await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } }); await w.frame(10); await w.frame(); };
  await Q();
  const m = w.monitor();
  assert.equal(m.state, "lone", "it stays: its space's only pane");
  assert.deepEqual(w.h.shared.get("comet.panes"), { tok1: { ...rec.tok1, closed: true } }, "its record kept, (PS) closed");
  assert.equal(m.nav.myPane(), "p50", "it knows its own pane");
  S.setShared("comet.mark", { space: "sp2", at: 9 });
  await w.frame(); await w.frame(10); await w.frame(600);
  assert.equal(m.state, "lone", "(PS) another space marked: it stays as it said");
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.oldKey("@", { key_char: "@" });
  m.menu.i = m.menu.items.findIndex(x => x.id === "sp2");
  await w.click(menuRow(w));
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
    await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
    await w.frame(10); await w.frame();
    assert.deepEqual(w.h.shared.get("comet.panes"), refused ? { tok1: { ...rec.tok1, closed: true } } : {}, refused ? "not closed: its record kept ((PS) closed)" : "closed: its record gone");
    assert.equal(Boolean((w.h.paneClosed ?? []).length), !refused);
    noErrors(w);
  }
  pass("(fix 2) Q keeps comet.panes' records of the panes it leaves standing (alone in their space's only tab): such a pane still knows its own pane, and (PS) pointed at a space again its Q says it stays as its space's only pane; the panes it closes lose theirs");
}
if (moving("#92: (fix 2) presets.json's names: counted in characters when read, as …")) {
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
if (moving("#93: (merge 4) the parts together: as the mark goes rift -> api -> rift -> …")) {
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
  await w.oldKey("f", { key_char: "f" });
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
if (moving("#95: (merge 5) the parts together: a pattern too slow on rift's command …")) {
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
  await w.oldKey("f", { key_char: "f" });
  await w.oldKey("$", { key_char: "$" });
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
  await w.oldKey("f", { key_char: "f" });
  assert(text(w.byId("hint-text")).startsWith("Searching names and command lines"), `api's hint: ${text(w.byId("hint-text"))}`);
  await w.oldKey("escape");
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
  await w.oldKey("f", { key_char: "f" });
  assert.equal(text(w.byId("hint-text")), `Too slow: ${SLOW2} \u00b7 ${X.TOO_SLOW} \u00b7 the map shows every process`, "the hint: no search");
  await w.oldKey("escape");
  await w.oldKey("A", { key_char: "A" });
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
  await w2.oldKey("f", { key_char: "f" });
  await w2.oldKey("$", { key_char: "$" });
  assert.deepEqual([F2.find, F2.good, F2.bad(), F2.count], [SLOW1, GOOD, true, 1], "refused, the last good one and the count kept");
  w2.core.push(series()); await w2.frame(); await w2.frame(600);
  assert.deepEqual([c2.followOn, nm(c2.aim), drawn2()], [true, CARGO, [CARGO]], `through the refusal: one comet, still followed (${JSON.stringify([nm(c2.aim), drawn2()])})`);
  await w2.oldKey("escape");
  await w2.oldKey("}", { key_char: "}" });
  w2.core.push(series()); await w2.frame(); await w2.frame(600);
  assert.deepEqual([F2.count, drawn2(), c2.followOn, nm(c2.aim), F2.bad()], [2, want(GOOD), true, CARGO, true], `} shows two, follow stays on cargo (${JSON.stringify([F2.count, drawn2(), nm(c2.aim)])})`);
  assert.deepEqual([w2.h.shared.get(`comet.place.${RID}`)?.find, w2.h.shared.get(`comet.place.${RID}`)?.count], [GOOD, 2], "kept: the last good one and the count");
  noErrors(w2);
  pass("(merge 5) the parts together: a pattern too slow on rift's command lines (RX2) as it's typed keeps rift's last good one in use; the mark moved while typing: api's own pattern, not red, its hint its own, rift's place keeping its last good one and never the refused text; back on rift its own again; a kept pattern too slow on rift after a move from api falls back to no search (every comet, the bar red, the hint saying so), never api's pattern, and a save keeps no refused text; follow and the comet count keep working through a refusal (one comet followed, then } two)");
}

// ---- (merge 5) a kept search in a pane (merge 4's question, taken as suggested): its open field (188 px) ran past a
// ---- narrow pane's edge; in a pane it's the lit magnifier with its count, its text on the hint line as the pointer is
// ---- on it, f or a click opening the field; counted in the one drop order; red while refused or too slow ----
if (moving("#96: (merge 5) a kept search in a pane: its lit magnifier and count at …")) {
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
      assert(["top-chip", "top-alerts", "top-close", ...(track ? ["top-track", "top-track-x"] : [])].every(x => ids.includes(x)), `${say}: the chips, the alerts and the ✕ stay (${ids})`);
      const kept = ORDER.filter(x => ids.includes(x));
      assert.deepEqual(kept, ORDER.slice(ORDER.length - kept.length), `${say}: a pane's buttons go in the one order (${ids})`);
      if (kept.length < ORDER.length) assert(!ids.some(x => x === "top-whole" || x.startsWith("top-kind:")), `${say}: the other filters gave way first (${ids})`);
      // ((LM1) With the Look button, ⤢ gives way at 600 px too (^b M stays).)
      if (W === 600 && !track) assert(ORDER.slice(2).every(x => ids.includes(x)), `600 px: a pane's buttons all there but missed's count and ⤢ (${ids})`);
      if (track && W >= 460) assert(text(w.byId("top-track")).startsWith("tracking"), `${say}: the tracking chip keeps its words`);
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
  // ((FTop2) 380 and 460 px where 340 and 420 were: the "…" menu's button takes its room too.)
  for (const [W, end] of [[380, "\u258f"], [460, "o\u258f"], [600, "cargo\u258f"]]) {
    await w.resize(W, 900);
    assert(used() <= W + 1e-6 && text(w.byId("top-find-text")).endsWith(end), `${W} px, typing: nothing past the edge, the text's end (${used()}: ${JSON.stringify(text(w.byId("top-find-text")))})`);
  }
  await w.oldKey("escape");
  assert(!F.typing && !w.byId("top-find-text") && text(w.byId("top-find-count")) === N, "Esc: the magnifier and count again, the search kept");
  await w.oldKey("f", { key_char: "f" });
  assert(F.typing && w.byId("top-find-text"), "f opens the field");
  await w.oldKey("escape");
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
if (moving("#99: (merge 6) RX3's unfinished first pass with the parts: a kept search …")) {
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
    await w.oldKey("i", { key_char: "i" });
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
if (moving("#100: (merge 6, review 5 of RX3) an unfinished pass's ticks run the pass …")) {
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
    await w.oldKey("!", { key_char: "!" });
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
if (moving("#101: (merge 7, review 6 of merge 6) an unfinished tick costs the pass …")) {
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
    await w.oldKey("}", { key_char: "}" });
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
    // ((FI) At the Inspectors' sizes: their text and icons INSP_K of before.)
    const used = 12 * U + depth * Dr.LIST_INDENT + 12 * U + tw(text(name), Dr.INSP_NAME) + tw(time, Dr.INSP_SMALL) + Dr.INSP_ICON + 4 * 8 * U + tw(ft, Dr.INSP_SMALL);
    assert(used <= inner + 1e-6, `${time} at ${iw}, ${depth} deep: the row's parts fit its ${inner.toFixed(1)} px (${used.toFixed(1)})`);
    assert(near(opv(row, "h"), Dr.LIST_ROW, 1e-9) && has(row, "flex_none"), "the row keeps its fixed height");
    U1[`${time}@${iw}`] = ft;
  }
  assert(U1["123:45:06@300"].length < U1["0:21@300"].length, `a longer time: the file's name gives way (${U1["0:21@300"]} / ${U1["123:45:06@300"]})`);
  noErrors(w);
  pass(`(U1) the Inspector's rows: the time on one line as wide as its text ("0:21", "22:22:03", "123:45:06" at 498, 300 and 260 px wide, up to 2 deep), the file's name after it cut with "…" to what's left ("${U1["123:45:06@300"]}" beside "${U1["0:21@300"]}"), the name after it where the room is least, the rows' fixed height kept`);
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
  await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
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

// ---- (CATALYST) the ram layout named CATALYST on screen (the owner, Dec 10 2026: "also inside comet it says RAM when I
// ---- want to go back. The project is called CATALYST right. So it should say that instead"): the back button and its
// ---- hint (re-aimed above), the close button's hint, the keys' mouse words, a closed pane's hints; another layout as
// ---- Herdr names it.
{
  const { words: Wd } = await (await import("./harness.mjs")).loadMod();
  assert(Wd.layoutWord("ram") === "CATALYST" && Wd.layoutWord("traveler") === "traveler" && Wd.layoutWord("main") === "main", "layoutWord: ram is CATALYST, the others as named");
  // ((FK3) KB1: keys.js's mouse words went with its table; the back button says CATALYST, above.)
  const eng = readFileSync(join(MOD, "engine.js"), "utf8");
  assert((eng.match(/\(its \u2715 or CATALYST's comet icon\)/g) ?? []).length === 2 && !/\bRAM\b/.test(eng.replace(/\/\/.*$/gm, "")), "a closed pane's hints name CATALYST's comet icon, and no word on screen says RAM");
  const w = await world({ pics: [FAM], claim: true });
  await w.hover("top-close");
  assert(text(w.byId("hint-text")).includes("\u2190 CATALYST keeps it"), text(w.byId("hint-text")));
  await w.hover("top-close", false);
  noErrors(w);
  const w2 = await world({ pics: [FAM], layouts: ["main", "ram", "comet", "traveler"], shared: { "comet.back": "traveler" } });
  assert.equal(text(w2.byId("top-back")), "traveler", "another layout as Herdr names it");
  noErrors(w2);
  pass("(CATALYST) the ram layout named CATALYST on screen: the back button and its hint, the close button's hint, a closed pane's hints; another layout as Herdr names it");
}

// ---- (U2) every comet in a list that scrolls (the owner, Dec 10 2026: "The comets panel is not showing all processes in
// ---- a scrollable windows instead says 10+ more. why?"): the space's comet list holds every comet in a part that scrolls
// ---- by itself (the wheel or the trackpad over it), only the rows near the view built; the lines from the rows in view;
// ---- the scroll kept while the list changes (the top row stays put), back at the top for another space ----
if (moving("#123: (U2) every comet in a list that scrolls: 300 comets all listed (no …")) {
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

// ---- (X1) moving dots that show: stars over the still grid, each layer's level on a div ----
if (moving("#129: (X1) moving dots that show: no grid path carries a level of its own …")) {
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

// ---- (S1) stars that fade smoothly (a native loop each, no keyed state, no timer), and presets that leave Slide the
// ---- view alone (a comfort setting, as Reduce motion is) ----
if (moving("#131: (S1) stars that fade smoothly: each layer one native loop of its …")) {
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
    const w = await world({ pics: [CAT], whole: false }); // ((GR1) Dead boxes go, as every preset has it.)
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

// ---- (OP1) paths' brightness in their paint: every window.paint_path the monitor draws carries its brightness in its
// ---- Background (Background.solid(color).opacity(o), kept by color and brightness), none on the element ----
if (moving("#134: (OP1) paths' brightness in their paint: every path drawn in the …")) {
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
        // ((G1) With Glow, first each piece's halo: a stroke a layer (its join, if any, after it in the same paint), at GLOW_O
        // of the piece's brightness.)
        if (c.tail.line && L.tries?.glow) c.tail.line.forEach(b => CM.HALO.forEach(() => {
          const h = next("stroke", c.color, Math.min(1, CM.GLOW_O * b.o * f), `${c.id}'s halo`); said.halos = (said.halos ?? 0) + 1;
          if (b.join) assert.equal(paintOf(next("fill", c.color, Math.min(1, CM.GLOW_O * b.o * f), `${c.id}'s halo join`)), paintOf(h), `${what}: a halo's join painted as its halo`);
        }));
        if (c.tail.line) c.tail.line.forEach((b, k) => {
          const s = next("stroke", c.color, Math.min(1, b.o * f), `${c.id}'s piece`); said.pieces++;
          if (b.join) { const j = next("fill", c.color, Math.min(1, b.o * f), `${c.id}'s join`); assert.equal(paintOf(j), paintOf(s), `${what}: a join painted as its piece`); said.joins++; if (k) said.older++; }
        });
        else {
          // ((G1) Each band's two rings first, at GLOW_O of its brightness.)
          if (c.tail.glow) for (const b of c.tail.bands) for (let r = 0; r < 2; r++) { next("fill", c.color, Math.min(1, CM.GLOW_O * b.o * f), `${c.id}'s glow`); said.glows++; }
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
    const w = await world({ pics: [FAM], claim: false, shared: { "comet.try": { glow: true, width: "tapered" } } });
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

// ---- (LM1) the Look menu (the owner, Dec 10 2026 ~19:05: "none of the ui changes actually look like they are doing
// ---- anything"; "I'm good with the suggestions"): a palette button left of the gear opens comet's own menu under it,
// ---- drawn by comet (no overlay, nothing dimmed): ((G1) the Trail width's choice, Glow), Trail style, Trail fade, Moving
// ---- dots, the Try switches, the presets; a click changes it at once and the menu stays; its keys (j k, ⏎ Space, ← →, Esc, T);
// ---- hover words on the hint line; it closes on Esc, a click outside it, the button or T again; one menu at a time;
// ---- in a short pane the rows that fit, the wheel moving them ----
if (moving("#139: (LM1) the Look menu: the palette button left of the gear (its words: …")) {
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
  assert.deepEqual(ids(), M.LOOK.map(x => `look-row:${x.id}`), "every item, in order: trail width, glow, trail style, trail fade, moving dots, arcs, lines, sizes, family, rest, wrappers, +N, presets");
  assert.deepEqual(M.LOOK.slice(0, 4).map(x => x.id), ["width", "glow", "trail-style", "trail-fade"], "(G1) the Trail width first, one item, then Glow");
  assert.equal(opv(menu, "right"), Math.max(8 * U, m.menuAt.look), `under the button: its right edge at the button's (${m.menuAt.look})`);
  assert(opv(w.byId("top-look"), "bg") !== "transparent" && opv(w.byId("top-look"), "bg") === w.mod.look.RAISED, "the button lit while it's open");
  // ((G1) The Trail width: one item, its three choices as chips as Trail style's are (thin lit at first), its label and
  // chips within the menu's width; Glow works with each, so it says nothing of thin trails.)
  const chipOn = id => opv(w.byId(id), "font_weight") === 700, WIDTHS = ["thin", "thick", "tapered"], Lk = w.mod.look;
  assert(!w.byId("look-row:thin") && !w.byId("look-row:thick") && WIDTHS.every(v => text(w.byId(`look-opt:width:${v}`)) === v) && text(w.byId("look-row:width")) === `Trail width${WIDTHS.join("")}`
    && chipOn("look-opt:width:thin") && !chipOn("look-opt:width:thick") && !chipOn("look-opt:width:tapered"), `the Trail width one item, its three choices as chips, thin lit at first (${text(w.byId("look-row:width"))})`);
  const chipsW = WIDTHS.reduce((a, v) => a + Lk.textW(v, 12 * U) + 14 * U + 2, 0) + 2 * 4 * U, rowW = Lk.textW("Trail width", 13 * U) + 8 * U + chipsW + 2 * 10 * U;
  assert(rowW + 2 * 4 * U + 2 <= w.mod.draw.LOOK_W, `its label and chips fit the menu's width (${rowW.toFixed(0)} of ${w.mod.draw.LOOK_W} px)`);
  assert.equal(text(w.byId("look-row:glow")), "Glow", "Glow says nothing of thin trails");
  // A switch: a click changes it at once (the map laid out again in that click), the menu staying; Glow on, then off.
  const L0 = m.L, pillOn = opv(w.byId("look-pill:arcs"), "bg");
  assert(m.L.tries.glow === false && m.L.tries.width === "thin", "(no glow, thin trails at first)");
  w.bubble(w.byId("look-row:glow"), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  w.bubble(w.byId("look-row:glow"), "on_click", { click_count: 1, modifiers: {} });
  assert(w.h.shared.get("comet.try")?.glow === true && m.L !== L0 && m.L.tries.glow === true, "glow on: written, and the map laid out again in the click itself");
  await w.frame();
  assert(w.byId("look-menu") && m.look, "the menu stays open after a click on an item");
  assert.equal(opv(w.byId("look-pill:glow"), "bg"), pillOn, "its pill drawn on (as launch arcs')");
  await w.click("look-row:glow");
  assert(m.L.tries.glow === false && opv(w.byId("look-pill:glow"), "bg") !== pillOn, "(glow off again, its pill off)");
  // A choice: a click on one of its chips sets it, the map laid out again in that click.
  const L1 = m.L;
  w.bubble(w.byId("look-opt:width:thick"), "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  w.bubble(w.byId("look-opt:width:thick"), "on_click", { click_count: 1, modifiers: {} });
  assert(w.h.shared.get("comet.try")?.width === "thick" && m.L !== L1 && m.L.tries.width === "thick", "thick: written, and the map laid out again in the click itself");
  await w.frame();
  assert(m.look && chipOn("look-opt:width:thick") && !chipOn("look-opt:width:thin"), "its chip drawn lit (thin's not), the menu open");
  // Hover words.
  await w.moveTo(["look-row:arcs"]);
  assert(m.H?.text?.startsWith("Launch arcs: ") && m.H?.click === "switch it off", `a row's words on the hint line (${m.H?.text})`);
  await w.moveTo([]);
  // ((FK3) KB1: the menu's keys (j k, ⏎ and Space, ← →) went, and the keyboard's lit row with them: no row lit but by
  // the pointer; a click on a choice's row its next (round to the first), its chips each, the fade's − +.)
  assert(!w.tree().all.some(n => /^look-row:/.test(S.idOf(n) ?? "") && opv(n, "bg") === w.mod.look.RAISED), "no row lit for the keyboard");
  await w.moveTo(["look-row:width"]);
  assert(m.H?.text === `Trail width: ${w.mod.settings.WIDTH_ROW.about}` && m.H?.click === "tapered", `the Trail width's words, a click its next (${m.H?.click})`);
  await w.moveTo([]);
  await w.click("look-row:width");
  assert(w.h.shared.get("comet.try")?.width === "tapered" && m.L.tries.width === "tapered", "a click on the row: the next width, tapered");
  await w.click("look-row:width");
  assert(w.h.shared.get("comet.try")?.width === "thin" && m.L.tries.width === "thin", "again, round to thin");
  await w.click("look-opt:width:thick");
  assert(m.L.tries.width === "thick" && chipOn("look-opt:width:thick"), "thick's chip: thick");
  const tw = () => (w.h.sharedWrites ?? []).filter(x => x[0] === "comet.try").length, tw0 = tw();
  await w.click("look-opt:width:thin"); await w.click("look-opt:width:thin");
  assert(m.L.tries.width === "thin" && tw() === tw0 + 1, `thin's chip: thin, and again nothing (${tw() - tw0} written)`);
  assert.equal(text(w.byId("look-value:trail-fade")), "25%", "25% at first");
  await w.click("look-less:trail-fade");
  assert(w.h.shared.get("comet.fade") === 0.2 && m.L.fade === 0.2 && text(w.byId("look-value:trail-fade")) === "20%", "− less: 20%, laid out at once");
  await w.click("look-more:trail-fade"); await w.click("look-more:trail-fade");
  assert(w.h.shared.get("comet.fade") === 0.3 && m.L.fade === 0.3, "+ more: 30%");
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
  assert(lit("Classic") && !lit("Default") && m.L.tries.width === "tapered" && m.L.tries.arcs === false && m.trailStyle === "dots" && m.filters.settings.grid_motion === false, "Classic: lit, its look drawn (tapered trails)");
  await w.click("look-preset:Default");
  await w.frame(); await w.frame();
  assert(lit("Default") && m.L.tries.width === "thin" && m.trailStyle === "lines" && w.h.shared.get("comet.fade") === 0.25, "Default again");
  // (The Trail fade is a preset's too: another one is custom.)
  await w.click("look-less:trail-fade");
  assert(!lit("Default") && opv(w.byId("look-preset-custom"), "font_weight") === 700, "Default but a 20% fade: custom");
  await w.click("look-more:trail-fade");
  assert(lit("Default"), "(25% again: Default)");
  // ((G1) And the Trail width: Default with thick trails is custom; Default picked then writes its thin back, the width
  // all that differs.)
  await w.click("look-opt:width:thick");
  assert(!lit("Default") && opv(w.byId("look-preset-custom"), "font_weight") === 700, "Default but thick trails: custom");
  await w.click("look-preset:Default");
  await w.frame(); await w.frame();
  assert(lit("Default") && w.h.shared.get("comet.try")?.width === "thin" && m.L.tries.width === "thin", "Default picked with only the width other: its thin written back, Default lit");
  // (A switch written elsewhere, by another copy's menu or the settings window: the open menu shows it.)
  const off = opv(w.byId("look-pill:glow"), "bg");
  S.setShared("comet.try", { ...(w.h.shared.get("comet.try") ?? {}), arcs: false });
  await w.frame(); await w.frame(16);
  assert(m.look && opv(w.byId("look-pill:arcs"), "bg") === off && m.L.tries.arcs === false, "a switch written elsewhere: the open menu shows it off, the map without arcs");
  S.setShared("comet.try", { ...(w.h.shared.get("comet.try") ?? {}), arcs: true });
  await w.frame(); await w.frame(16);
  // Closing: Esc; T opens and closes it; the button again; a click outside it.
  await w.oldKey("escape");
  assert(!m.look && !w.byId("look-menu"), "Esc closes it");
  await w.oldKey("T", { key: "t", key_char: "T", modifiers: { shift: true } });
  assert(m.look, "T opens it");
  await w.oldKey("T", { key: "t", key_char: "T", modifiers: { shift: true } });
  assert(!m.look, "T again closes it");
  await w.click("top-look");
  await w.click("top-look");
  assert(!m.look, "the button again closes it");
  await w.click("top-look");
  await w.press("comet-body");
  assert(!m.look, "a press outside it closes it");
  // One menu at a time: @ closes it; it closes e's menu.
  await w.click("top-look");
  await w.oldKey("@", { key_char: "@" });
  assert(m.menu?.kind === "mark" && !m.look, "@'s list closes it");
  await w.oldKey("escape");
  await w.oldKey("e", { key_char: "e" });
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
  // ((FK3) KB1: no keyboard's row to keep in view; the wheel reaches the last row.)
  for (let i = 0; i < M.LOOK.length && !shownRows().includes("look-row:presets"); i++) { p.fire(p.byId("look-menu"), "on_scroll_wheel", { delta: { x: 0, y: -40 } }); await p.frame(); }
  assert(shownRows().includes("look-row:presets"), "the wheel reaches the last row (the presets)");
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
  pass("(LM1) the Look menu: the palette button left of the gear (its words: The look · the menu) opens comet's own menu under it, no overlay, the button lit; every item in order ((G1) the Trail width one item, its three choices as chips within the menu's width, thin lit; Glow's label its own); a click on a switch or a choice's chip writes it and lays the map out in that click, the menu staying; a row's words on the hint line; ((FK3) no row lit for the keyboard) a click on a choice's row its next, round to the first, its chips each, the fade's − +; trail style and moving dots through comet-core, drawn as it answers, its answer shared; presets lit, custom when none (another fade or width), Classic and Default applied (Default's thin written back when the width is all that differs); Esc, T, the button again and a press outside close it; @'s list and e's menu one at a time with it; a short pane's rows that fit, the wheel moving them to the last");
}

// ---- (LM1) every setting shown at once (the owner: "as soon as I do something in settings, I should instantly see the
// ---- change, even if the things are already drawn on screen. Like if I choose thick lines then all thin lines instantly
// ---- become thick"): with the picture held back (no new one comes), each setting changed in comet's settings window
// ---- or the Look menu changes what's drawn within one frame of the change (comet-core's settings as soon as it takes
// ---- them: comet.settings.at carries its answer, so no copy asks it again); nothing changes by itself meanwhile ----
if (moving("#140: (LM1) every setting shown at once: with the picture held back, 29 …")) {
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
    for (let i = 0; i < 40 && m.filters.count !== 2; i++) await w.oldKey("{", { key_char: "{" });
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
  // Every Try switch and (G1) each Trail width from the window (thick, tapered, thin again, then the glow; family dimming
  // with a comet picked; idle agents rest once kiro has rested).
  {
    const w = await mk(), m = w.monitor(), W = await win(w, "try");
    const kiro = m.L.circles.find(c => c.pr.name === "kiro");
    // (The lines run from the Inspector's comet list: nothing picked.)
    await shows(w, "lines (window)", () => W.click("settings-row-try-lines"));
    S.call(w.root, "event", cx => m.select(`circle:${m.L.circles.find(c => c.pr.name === "cargo").id}`, cx));
    await w.frame(3200);
    assert(kiro && m.L.circles.find(c => c.pr.name === "kiro")?.rest, "(kiro resting)");
    for (const v of ["thick", "tapered", "thin"]) await shows(w, `trail width ${v} (window)`, () => W.click(`settings-try-width-${v}`));
    assert(m.L.tries.width === "thin", "(thin again)");
    for (const k of ["glow", "arcs", "wrappers", "family", "rest", "sizes"]) await shows(w, `${k} (window)`, () => W.click(`settings-row-try-${k}`));
    noErrors(w);
  }
  // The Look menu: (G1) each Trail width (its chips), a switch and Trail fade drawn in the click itself; comet-core's in
  // the frame it answers.
  {
    const w = await mk(), m = w.monitor();
    await w.click("top-look");
    for (const v of ["thick", "tapered", "thin"]) await shows(w, `trail width ${v} (Look menu)`, () => w.click(`look-opt:width:${v}`));
    assert(m.L.tries.width === "thin", "(thin again)");
    for (const id of ["glow", "trail-style", "grid-motion", "arcs", "lines", "sizes"]) await shows(w, `${id} (Look menu)`, () => w.click(`look-row:${id}`));
    await shows(w, "trail fade (Look menu)", () => w.click("look-more:trail-fade"));
    await shows(w, "a preset (Look menu)", () => w.click("look-preset:Classic"));
    noErrors(w);
  }
  pass(`(LM1) every setting shown at once: with the picture held back, ${checked} changes (trail style, trail fade, moving dots, places, which comets win, the ticks, every Try switch and (G1) each Trail width, from the settings window; the Look menu's Trail widths, switches, fade and a preset) each drawn again within one frame, comet-core never asked for its settings again (comet.settings.at carries its answer); nothing changed by itself before`);
}

// ---- (FW1) follow with the comet count: follow only ever follows a comet drawn on the map now, the first of those by
// ---- the rank the count uses, and re-aims at once when the count, the rank, the search or the kinds change which show ----
// The owner (Dec 10 2026, ~19:30): "I think follow does not work properly when I set different comet counts". FAM with
// cargo the busiest, then rustc, nvim, claude, mdworker; the most recently active the other way round (nvim first).
// Each check failed on 9dc9fa7 where it says "(9dc9fa7: ...)". (FW1_SOFT=1: every check run, the failing ones listed.)
if (moving("#141: (FW1) follow with the comet count: the comet followed is always one …")) {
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
  await w.oldKey("F", { key: "f", key_char: "F", modifiers: { shift: true } }); await w.frame(700);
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
  ev(cx => m.filters.setText("", cx)); await w.frame();
  follows("cargo", "the search cleared");
  await push({ busy: { ...BUSY, rustc: 90 } });
  ok(cv.aim === idOf("cargo"), `(rustc busier: cargo kept for now: ${nameOf(cv.aim)})`);
  ev(cx => m.filters.setText("rustc|cargo", cx)); await w.frame();
  follows("rustc", "the search 'rustc|cargo' while rustc leads");
  ev(cx => m.filters.setText("", cx)); await w.frame(); await push(); await refollow();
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
  ev(cx => m.filters.setText("", cx)); await w.frame(); await push();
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

// ---- (G1's open items G29 and G32, at its merge) a preset's Trail width in the settings window: a saved one's read
// ---- from presets.json (one no row offers read as thin), written when it's picked; a preset that differs from the
// ---- values now only in its width, picked, writes it ----
if (moving("#146: (G1 at its merge) a preset's Trail width in the settings window: a …")) {
  const w = await world({ pics: [FAM], claim: true, whole: false }); // ((GR1) Dead boxes go, as every preset has it.)
  const disk = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-home."));
  w.h.disk = disk;
  mkdirSync(join(disk, ".config/comet"), { recursive: true });
  writeFileSync(join(disk, ".config/comet/presets.json"), JSON.stringify({ presets: [{ name: "Wide", try: { width: "thick" } }, { name: "Odd", try: { width: "wide" } }] }));
  try {
    await w.frame();
    const m = w.monitor(), W = await settingsWin(w), amber = w.mod.look.AMBER;
    const lit = () => W.t.all.filter(n => /^settings-preset-(default|classic|calm|space|mine-\d+|custom)$/.test(S.idOf(n) ?? "") && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === amber))).map(n => S.idOf(n)).join();
    const width = () => w.h.shared.get("comet.try")?.width;
    assert.equal(lit(), "settings-preset-default", "(Default's values at first)");
    // A saved one with a width: read with it; picked, it's written and the map drawn thick.
    await W.click("settings-preset-mine-0");
    await w.frame(); await w.frame(16);
    assert(width() === "thick" && m.L.tries.width === "thick" && lit() === "settings-preset-mine-0" && text(W.sid("settings-presets")).includes("Wide: trail width thick."), `a saved preset's width read from presets.json: Wide thick, written when picked (${width()}, ${lit()})`);
    // Default differs from the values now only in its width: picked, its thin written, the map thin again.
    await W.click("settings-preset-default");
    await w.frame(); await w.frame(16);
    assert(width() === "thin" && m.L.tries.width === "thin" && lit() === "settings-preset-default", `Default picked, only its width other: thin written (${width()}, ${lit()})`);
    // A width no row offers reads as thin: Odd has Default's values.
    await W.click("settings-preset-mine-1");
    assert(width() === "thin" && lit() === "settings-preset-mine-1" && text(W.sid("settings-presets")).includes("Odd: the same as Default."), `a width not offered read as thin (${lit()})`);
    await S.closeCopy(W.win);
    noErrors(w);
  } finally { rmSync(disk, { recursive: true, force: true }); }
  pass("(G1 at its merge) a preset's Trail width in the settings window: a saved one's read from presets.json (Wide: thick, written when picked, the map drawn thick), one no row offers read as thin (Odd: the same as Default); Default picked when only its width differs writes thin back");
}

// ---- (TR1) nodes and panels see-through (the owner, Dec 10 2026: "everything should have some kind of transparency
// ---- setting right? If I want to feel like it's in space ... People can have opaque setting if they want tho"; "I
// ---- meant transparency between the panels and nodes drawn on top of the grid"; "yes go ahead with the suggestions"):
// ---- Settings › Map's Nodes see-through and Panels see-through (0% to 80% in 10% steps, 0% at first; shared
// ---- comet.see.nodes and comet.see.panels, a bad value 0) let the fills of the frame, the band, the folders, the boxes,
// ---- the folded fields and the strip's boxes, and of the Inspector, the top bar, the corner controls, the menus and the
// ---- hint line show what's under them; nothing else drawn changes (text, icons, trails, heads, meters, borders); 0%
// ---- draws exactly as today; the rows right after Moving dots and the Look menu's items, one write a change, shown
// ---- within one frame, nothing laid out; Space 40% / 30%, the others solid, custom counts them, Save as preset keeps them ----
if (moving("#147: (TR1) nodes and panels see-through: Settings › Map's two rows right …")) {
  const mk = async (shared = {}, opts = {}) => {
    // ((FS) Tint off: these checks are the see-through's own; tests/mod/fs.mjs checks the wash on top.)
    const w = await world({ pics: [FAM], claim: true, ...opts, shared: { "comet.ticks": { tick_s: null }, "comet.see.tint": false, ...shared } });
    await w.frame(); await w.frame(16);
    return w;
  };
  const skip = (_k, v) => typeof v === "function" ? undefined : v && typeof v === "object" && "ops" in v && "kids" in v ? `[${S.idOf(v) ?? v.kind}]` : v;
  const opsOf = n => { try { return JSON.stringify(n.ops, skip); } catch { return String(n.ops.length); } };
  const sigOf = t => t.all.map(n => `${S.idOf(n) ?? ""}|${n.kind ?? ""}|${opsOf(n)}`).join("\n");
  // The parts drawn differently in T1 than in T0 (the same parts in the same order): each may differ in its fill alone.
  // (The Look menu's rows show the values: left out but for the menu's own box.)
  const outside = t => { const menu = new Set(sub(w.byId("look-menu", t)).slice(1)); return t.all.filter(n => !menu.has(n)); };
  const diff = (t0, t1, what) => {
    const A = outside(t0), B = outside(t1);
    assert.equal(B.length, A.length, `${what}: the same parts drawn (${A.length}, then ${B.length})`);
    const out = [];
    for (let i = 0; i < A.length; i++) {
      const a = A[i], b = B[i];
      if (`${S.idOf(a)}|${opsOf(a)}` === `${S.idOf(b)}|${opsOf(b)}`) continue;
      assert.equal(S.idOf(b), S.idOf(a), `${what}: the same part at ${i}`);
      assert.equal(b.ops.length, a.ops.length, `${what}: ${S.idOf(a) ?? a.kind}: the same ops`);
      for (let k = 0; k < a.ops.length; k++) {
        const s0 = JSON.stringify(a.ops[k], skip), s1 = JSON.stringify(b.ops[k], skip);
        if (s0 !== s1) assert.equal(a.ops[k][0], "bg", `${what}: ${S.idOf(a) ?? a.kind}: only its fill changes (${s0} -> ${s1})`);
      }
      out.push({ id: S.idOf(a) ?? null, n: b, bg0: opv(a, "bg"), bg1: opv(b, "bg") });
    }
    return out;
  };
  const w = await mk(), m = w.monitor(), Lk = w.mod.look, L0 = m.L;
  // What a fill at share S should be, worked out here (not by the mod's see()): its own alpha times 1 - S, as a byte.
  const see = (c, s) => !(s > 0) ? c : c.slice(0, 7) + Math.round((c.length >= 9 ? parseInt(c.slice(7, 9), 16) / 255 : 1) * (1 - s) * 255).toString(16).padStart(2, "0");
  // The share as read: 0 to 0.8 at its nearest step; anything else 0. A fill's own alpha times 1 - s; at 0 the color itself.
  assert.deepEqual([Lk.SEE_NODES, Lk.SEE_PANELS, Lk.SEE_MAX, Lk.SEES], ["comet.see.nodes", "comet.see.panels", 0.8, [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]], "the keys and the steps");
  for (const [v, want] of [[undefined, 0], [null, 0], ["0.4", 0], [-0.1, 0], [0.9, 0], [true, 0], [{}, 0], [0, 0], [0.4, 0.4], [0.34, 0.3], [0.8, 0.8]])
    assert.equal(Lk.seeOf(v), want, `seeOf(${JSON.stringify(v)}) = ${want}`);
  assert.deepEqual([Lk.see("#16241c", 0), Lk.see("#16241c", 0.4), Lk.see("#0c1510f0", 0.3), Lk.see("#00000000", 0.5)], ["#16241c", "#16241c99", "#0c1510a8", "#00000000"], "a fill's alpha times 1 - s");
  // Each result kept by its share and color, a bounded number.
  assert.deepEqual([Lk.see("#16241c", 0.1), Lk.see("#16241c", 0.4), Lk.see("#16241c", 0.8)], ["#16241ce6", "#16241c99", "#16241c33"], "the same color at other shares (kept apart)");
  for (let i = 0; i < 5000; i++) Lk.see(`#${i.toString(16).padStart(6, "0")}`, 0.5);
  assert(Lk.seenKept() <= Lk.SEEN_KEPT && Lk.seenKept() > 0, `kept results bounded (${Lk.seenKept()} of ${Lk.SEEN_KEPT})`);
  assert.equal(Lk.see("#000001", 0.5), "#00000180", "(and right after letting go)");
  // 0% exactly as today: no key, 0 and bad values draw the same tree.
  await w.click("top-look");
  const T0 = w.tree(), sig0 = sigOf(T0);
  for (const [n, p] of [[0, 0], ["0.4", 2], [-1, {}], [null, null]]) {
    S.setShared("comet.see.nodes", n); S.setShared("comet.see.panels", p); await w.frame(); await w.frame(16);
    assert.equal(sigOf(w.tree()), sig0, `nodes ${JSON.stringify(n)}, panels ${JSON.stringify(p)}: drawn exactly as with none (solid)`);
  }
  // Another copy (or the settings window) writes 40% and 30%: within one frame every fill lets it through, nothing else
  // drawn changes, nothing is laid out, the monitor writes nothing.
  const writes0 = w.h.sharedWrites.length, props0 = w.h.setProps.length;
  S.setShared("comet.see.nodes", 0.4); S.setShared("comet.see.panels", 0.3);
  await w.frame(); await w.frame(16);
  const T1 = w.tree(), D1 = diff(T0, T1, "40% / 30%");
  // (Herdr draws only the roots again on a shared write; the stub draws every view that read any shared value, so a
  // part left out would still look drawn here: each part with a fill is handed its props again, as Herdr needs.)
  const handed = new Set(w.h.setProps.slice(props0));
  for (const [what, e] of [["the map", m.map], ["the world", m.mapPart?.world], ["the top bar", m.top], ["the Inspector", m.insp], ["the nest box", m.nest], ["the hint line", m.hint],
    ["the kinds menu", m.kinds], ["the mark's and dock's menus", m.menuPart], ["the Look menu", m.lookPart], ["the strip", m.strip]])
    assert(e && handed.has(e.view), `${what} drawn again on the change`);
  assert(m.L === L0, "nothing laid out: only colours change");
  assert.deepEqual(w.h.sharedWrites.slice(writes0).map(x => x[0]), ["comet.see.nodes", "comet.see.panels"], "the monitor writes nothing itself");
  const L = m.L, nodeIds = new Set(["frame", "band", ...L.cards.map(c => c.id), ...L.boxes.map(b => b.id), ...L.oboxes.map(b => b.id)]);
  const panelIds = new Set(["comet-top", "comet-inspector", "comet-hint", "map-zoom", "comet-nest", "nest-eye", "comet-count", "comet-life", "look-menu"]);
  const fieldAt = n => L.fields.some(f => near(opv(n, "left"), f.x * m.canvas.v.z, 1e-6) && near(opv(n, "top"), f.y * m.canvas.v.z, 1e-6) && has(n, "border"));
  for (const d of D1) {
    const s = nodeIds.has(d.id) || (d.id === null && fieldAt(d.n)) ? 0.4 : panelIds.has(d.id) ? 0.3 : null;
    assert(s !== null, `only the nodes' and panels' fills change (${d.id ?? d.n.kind}: ${d.bg0} -> ${d.bg1})`);
    assert.equal(d.bg1, see(d.bg0, s), `${d.id ?? "a folded field"}: its fill ${d.bg0} at ${s * 100}% see-through (${d.bg1})`);
  }
  // Every node and panel drawn is among them.
  const changed = new Set(D1.map(d => d.id));
  const drawn = id => w.byId(id, T1);
  for (const id of [...nodeIds, ...panelIds]) if (drawn(id) && opv(drawn(id), "bg") && opv(drawn(id), "bg") !== "#00000000") assert(changed.has(id), `${id} drawn: its fill see-through (${opv(drawn(id), "bg")})`);
  for (const id of ["frame", "comet-top", "comet-inspector", "comet-hint", "map-zoom", "comet-nest", "look-menu"]) assert(changed.has(id), `${id}: drawn and see-through`);
  assert(L.cards.some(c => changed.has(c.id)) && L.boxes.some(b => changed.has(b.id)), "(folders and boxes seen)");
  assert.equal(opv(w.byId("frame", T1), "bg"), see(Lk.FRAME_BG, 0.4), "the frame at 40%");
  const sens = [...L.boxes, ...L.oboxes].find(b => b.sensitive);
  assert(sens && opv(w.byId(sens.id, T1), "bg") === see(Lk.SENS_BG, 0.4), "a sensitive file's dark red at 40%");
  assert(L.fields.length && D1.filter(d => d.id === null).length === L.fields.length, "every folded field's fill");
  // Far out (plain tiles, folded fields tinted boxes): each tile's and field's color at 40%, as it was at 0%.
  await setView(w, { x: 0, y: 0, z: 0.25 });
  const tiles = [...L.boxes, ...L.oboxes].filter(b => w.byId(b.id)), fieldEl = f => sub(w.byId("map-content")).find(n => has(n, "border") && near(opv(n, "left"), f.x * 0.25, 1e-6) && near(opv(n, "top"), f.y * 0.25, 1e-6));
  assert(tiles.length && tiles.every(b => opv(w.byId(b.id), "bg") === see(b.tile, 0.4)), "far out: every tile at 40%");
  assert(L.fields.every(f => fieldEl(f) && opv(fieldEl(f), "bg") === see(f.tint, 0.4)), `far out: every folded field's tint at 40% (${L.fields.map(f => opv(fieldEl(f), "bg"))})`);
  S.setShared("comet.see.nodes", 0); await w.frame(); await w.frame(16);
  assert(tiles.every(b => opv(w.byId(b.id), "bg") === b.tile) && L.fields.every(f => opv(fieldEl(f), "bg") === f.tint), "far out at 0%: every tile and field as before");
  S.setShared("comet.see.nodes", 0.4); await w.frame(); await w.frame(16);
  await setView(w, { x: 0, y: 0, z: 1 });
  assert.equal(opv(w.byId("comet-top", T1), "bg"), see(Lk.HEADER_BG, 0.3), "the top bar at 30%");
  // What stays solid: text, icons, trails, heads and meters are the same parts with the same ops (diff()); named here.
  const kinds = new Set(D1.map(d => d.n.kind));
  assert(!kinds.has("path") && !kinds.has("svg") && !kinds.has("text"), `no path (trails, the grid, the stars), icon or text changed (${[...kinds]})`);
  assert(!D1.some(d => /^(core:|meter:|map-meters|map-tails|map-circles|count:|own:|insp-lines)/.test(d.id ?? "")), "heads, meters, pills and lines untouched");
  // The kinds menu, the mark's list, the fold tab and a pick's command box at 30%; back at 0% each as it was.
  const fills = async () => {
    const out = {};
    await w.oldKey("escape"); await w.oldKey("e", { key_char: "e" }); out.kinds = opv(w.byId("kind-menu"), "bg");
    await w.oldKey("escape"); await w.oldKey("@", { key_char: "@" }); out.mark = opv(w.byId("comet-menu-mark"), "bg");
    await w.oldKey("escape");
    // ((IG1) No fold tab: the pin's own fill while it's off, the same as the tab's was.)
    await w.click("insp-pin"); out.tab = opv(w.byId("insp-pin"), "bg"); await w.click("insp-pin");
    const cargo = m.L.circles.find(c => c.pr.name === "cargo");
    S.call(w.root, "event", cx => m.select(`circle:${cargo.id}`, cx)); await w.frame(); await w.frame(16);
    out.command = opv(w.byId("insp-command"), "bg");
    S.call(w.root, "event", cx => m.clear(cx)); await w.frame();
    return out;
  };
  const F3 = await fills();
  S.setShared("comet.see.nodes", 0); S.setShared("comet.see.panels", 0); await w.frame(); await w.frame(16);
  const F0 = await fills();
  assert.deepEqual(F0, { kinds: Lk.HEADER_BG, mark: Lk.HEADER_BG, tab: Lk.alpha(Lk.FRAME_BG, 0.92), command: Lk.TILE_BG }, "solid: the menus, the tab and the command box as before");
  assert.deepEqual(F3, { kinds: see(Lk.HEADER_BG, 0.3), mark: see(Lk.HEADER_BG, 0.3), tab: see(Lk.alpha(Lk.FRAME_BG, 0.92), 0.3), command: see(Lk.TILE_BG, 0.3) }, "at 30%: the kinds menu, the mark's list, the fold tab and the command box");
  // The strip's boxes (drawn at their own size) at the nodes' share; their words, icons and meters as before.
  {
    const base = { x: 0, y: 0, w: 150 * U, h: 40 * U, s: 1, hot: false, kind: "file", name: "a.rs", bar: 0.5, goal: 0.4 };
    const items = [{ ...base, id: "else:a", path: "a", did: "read", by: "#7aa2f7" }, { ...base, id: "else:b", path: "b", x: 200 * U, did: null, by: null, bar: 0 },
      { ...base, id: "else:c", path: "c", x: 400 * U, did: "read", by: "#7aa2f7", sensitive: true }];
    const act = { press() {}, clear() {}, hover() {}, pick() {} }, strip = s => w.mod.draw.stripEl({ items: items.map(x => ({ ...x })), circles: [], h: 76 * U, w: 900 * U, compact: false }, { act, sel: null, space: "s", see: s });
    const kidsOf = el => el.node.kids.map(k => k.node ?? k), a = kidsOf(strip(0)), b = kidsOf(strip(0.4));
    for (const id of ["else:a", "else:b", "else:c"]) {
      const x = a.find(k => S.idOf(k) === id), y = b.find(k => S.idOf(k) === id);
      assert(x && y && opv(y, "bg") === see(opv(x, "bg"), 0.4), `the strip's ${id}: its fill ${opv(x, "bg")} at 40% (${opv(y, "bg")})`);
      assert.equal(JSON.stringify(y.ops.filter(o => o[0] !== "bg"), skip), JSON.stringify(x.ops.filter(o => o[0] !== "bg"), skip), `the strip's ${id}: nothing but its fill`);
    }
    assert.equal(opv(a.find(k => S.idOf(k) === "else:b"), "bg"), Lk.TILE_BG, "(solid at 0: an untouched one's as before)");
  }
  noErrors(w);
  // The settings window: the two rows right after Moving dots; - + one write a change, none past either end; the map
  // drawn again within one frame.
  {
    const W = await settingsWin(w);
    W.lit = () => W.t.all.filter(n => /^settings-preset-(default|classic|calm|space|mine-\d+|custom)$/.test(S.idOf(n) ?? "") && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === Lk.AMBER))).map(n => S.idOf(n));
    await W.click("settings-section-map");
    const rows = W.t.all.map(n => S.idOf(n) ?? "").filter(id => /^settings-row-/.test(id));
    const i = rows.indexOf("settings-row-grid-motion");
    assert.deepEqual(rows.slice(i, i + 3), ["settings-row-grid-motion", "settings-row-see-nodes", "settings-row-see-panels"], `right after Moving dots (${rows})`);
    assert(text(W.sid("settings-row-see-nodes")).includes("Nodes see-through") && text(W.sid("settings-see-nodes-value")) === "0%" && text(W.sid("settings-row-see-nodes")).includes("0% to 80%, 0% (solid) at first"), "Nodes see-through: 0%, its range");
    assert(text(W.sid("settings-row-see-panels")).includes("Panels see-through") && text(W.sid("settings-see-panels-value")) === "0%", "Panels see-through: 0%");
    const seen = k => w.h.sharedWrites.filter(x => x[0] === k).map(x => x[1]);
    let n0 = seen("comet.see.nodes").length;
    await W.click("settings-see-nodes-less");
    assert.equal(seen("comet.see.nodes").length, n0, "at 0% less writes nothing");
    const before = sigOf(w.tree());
    await W.click("settings-see-nodes-more");
    assert.deepEqual(seen("comet.see.nodes").slice(n0), [0.1], "more: one write, 10%");
    await w.frame(); await w.frame(16);
    assert(sigOf(w.tree()) !== before && opv(w.byId("frame"), "bg") === see(Lk.FRAME_BG, 0.1), "the map drawn again within one frame, the frame at 10%");
    assert.equal(text(W.sid("settings-see-nodes-value")), "10%");
    for (let k = 0; k < 9; k++) await W.click("settings-see-nodes-more");
    assert.deepEqual(seen("comet.see.nodes").slice(n0), [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8], "up to 80%, nothing past it");
    // (And the window's own + key on the row at 80% (every list row has it today): nothing.)
    await W.click("settings-row-see-nodes");
    await W.type("+", "+");
    assert.deepEqual(seen("comet.see.nodes").slice(n0), [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8], "+ at 80%: nothing written");
    n0 = seen("comet.see.panels").length;
    const top0 = opv(w.byId("comet-top"), "bg");
    await W.click("settings-see-panels-more");
    await w.frame(); await w.frame(16);
    assert.deepEqual(seen("comet.see.panels").slice(n0), [0.1], "Panels see-through: one write");
    assert(top0 === Lk.HEADER_BG && opv(w.byId("comet-top"), "bg") === see(Lk.HEADER_BG, 0.1) && opv(w.byId("comet-inspector"), "bg") === see(Lk.FRAME_BG, 0.1), "the top bar and the Inspector at 10% within one frame");
    // Presets: Space 40% / 30%, the others solid; custom counts them; picking one writes each only when it changes.
    assert.deepEqual(w.mod.settings.PRESETS.map(p => [p.name, p.see]), [["Default", { nodes: 0, panels: 0 }], ["Classic", { nodes: 0, panels: 0 }], ["Calm", { nodes: 0, panels: 0 }], ["Space", { nodes: 0.4, panels: 0.3 }]], "Space 40% / 30%, the others solid");
    assert(w.mod.settings.PRESETS.find(p => p.name === "Space").about.includes("nodes 40% and panels 30% see-through"), "Space's words say so");
    await W.click("settings-preset-default");
    assert.deepEqual([w.h.shared.get("comet.see.nodes"), w.h.shared.get("comet.see.panels")], [0, 0], "Default: solid");
    assert.deepEqual(W.lit(), ["settings-preset-default"], "Default lit");
    let k0 = w.h.sharedWrites.length;
    await W.click("settings-preset-space");
    await w.frame(); await w.frame(16);
    const sp = w.h.sharedWrites.slice(k0).filter(x => /^comet\.see\./.test(x[0]));
    assert.deepEqual(sp, [["comet.see.nodes", 0.4], ["comet.see.panels", 0.3]], "Space: each written once");
    assert.deepEqual(W.lit(), ["settings-preset-space"], "Space lit");
    // ((CUR) Presets carry Tint, on in Default and Space: picked, the fills are washed too, as the mod's own see() draws them.)
    assert(w.h.shared.get("comet.see.tint") !== false && opv(w.byId("frame"), "bg") === w.mod.look.see(Lk.FRAME_BG, 0.4) && opv(w.byId("comet-hint"), "bg") === w.mod.look.see(Lk.HEADER_BG, 0.3), "shown: the frame at 40%, the hint line at 30%");
    k0 = w.h.sharedWrites.length;
    await W.click("settings-preset-space");
    assert(!w.h.sharedWrites.slice(k0).some(x => /^comet\.see\./.test(x[0])), "Space again: nothing written");
    await W.click("settings-see-panels-less");
    assert.deepEqual(W.lit(), ["settings-preset-custom"], "a see-through changed: custom");
    await W.click("settings-see-panels-more");
    assert.deepEqual(W.lit(), ["settings-preset-space"], "back at 30%: Space again");
    await S.closeCopy(W.win);
  }
  // The Look menu: the two items right after Moving dots, − value +; a click one write, drawn in the click, the menu open.
  {
    const ids = w.mod.main.LOOK.map(x => x.id), i = ids.indexOf("grid-motion");
    assert.deepEqual(ids.slice(i, i + 3), ["grid-motion", "see-nodes", "see-panels"], "the Look menu's items right after Moving dots");
    await w.oldKey("escape");
    if (!w.byId("look-menu")) await w.click("top-look");
    assert(w.byId("look-row:see-nodes") && w.byId("look-row:see-panels"), "both rows drawn");
    assert.equal(text(w.byId("look-value:see-nodes")), "40%", "nodes 40% (Space)");
    // ((MS) Every value Space's, its see-throughs too: Space lit in the Look menu as in the window (CUR: lookCurrent hands
    // sameIn the see-throughs as drawn).)
    const litNow = id => w.byId(id)?.ops.some(o => o[0] === "font_weight" && o[1] === 700);
    assert(litNow("look-preset:Space") && !litNow("look-preset-custom"), "the Look menu: Space lit at Space's values");
    const n0 = w.h.sharedWrites.length;
    await w.click("look-more:see-panels");
    assert.deepEqual(w.h.sharedWrites.slice(n0), [["comet.see.panels", 0.4]], "more: one write");
    // ((CUR) Tint on since the presets above (they carry it): the fills washed, as the mod's own see() draws them.)
    assert(w.byId("look-menu") && opv(w.byId("look-menu"), "bg") === w.mod.look.see(Lk.HEADER_BG, 0.4) && opv(w.byId("comet-top"), "bg") === w.mod.look.see(Lk.HEADER_BG, 0.4), "drawn in the click: the menu (still open) and the top bar at 40%");
    assert.equal(text(w.byId("look-value:see-panels")), "40%");
    const n1 = w.h.sharedWrites.length;
    await w.click("look-less:see-nodes");
    assert.deepEqual(w.h.sharedWrites.slice(n1), [["comet.see.nodes", 0.3]], "less: one write");
    assert.equal(opv(w.byId("frame"), "bg"), w.mod.look.see(Lk.FRAME_BG, 0.3), "the frame at 30% in the click");
    const lit = id => w.byId(id)?.ops.some(o => o[0] === "font_weight" && o[1] === 700);
    assert(lit("look-preset-custom") && !lit("look-preset:Space") && !lit("look-preset:Default"), "custom");
    const n2 = w.h.sharedWrites.length;
    await w.click("look-preset:Default");
    assert.deepEqual(w.h.sharedWrites.slice(n2).filter(x => /^comet\.see\./.test(x[0])), [["comet.see.nodes", 0], ["comet.see.panels", 0]], "Default: solid, each once");
    assert(opv(w.byId("frame"), "bg") === Lk.FRAME_BG && opv(w.byId("look-menu"), "bg") === Lk.HEADER_BG, "solid again in the click");
    const n4 = w.h.sharedWrites.length;
    await w.click("look-preset:Default");
    await w.click("look-row:see-nodes");
    assert(!w.h.sharedWrites.slice(n4).some(x => /^comet\.see\./.test(x[0])), "Default again, or a click on the row: nothing written");
    assert(!w.byId("look-less:see-nodes").handlers.on_click && w.byId("look-more:see-nodes").handlers.on_click, "at 0% the − can't be clicked, the + can");
    // Its words on the hint line: (mouse only, the owner, Dec 10 2026: "remove all the keybinds for comet") no key named.
    for (const [id, words] of [["see-nodes", "Nodes see-through 0%"], ["see-panels", "Panels see-through 0%"]]) {
      await w.hover(`look-row:${id}`);
      const said = text(w.byId("comet-hint"));
      assert(said.includes(words) && !/\u2190|\u2192|\bkey\b/.test(said), `the row's words, no key named (${said})`);
      await w.hover(`look-row:${id}`, false);
    }
    await w.click("look-more:see-panels");
  }
  // The fold tab from the Look menu's click: drawn again in it (the root's own part). ((IG1) No fold: the pin, off.)
  {
    await w.oldKey("escape");
    await w.click("insp-pin");
    await w.click("top-look");
    const n5 = w.h.sharedWrites.length;
    await w.click("look-more:see-panels");
    assert.deepEqual(w.h.sharedWrites.slice(n5), [["comet.see.panels", 0.2]], "(one write)");
    assert.equal(opv(w.byId("insp-pin"), "bg"), w.mod.look.see(Lk.alpha(Lk.FRAME_BG, 0.92), 0.2), "the pin (off) at 20% in the click");
    await w.oldKey("escape");
    await w.click("insp-pin");
  }
  noErrors(w);
  // The strip "elsewhere" (a folder entered): its boxes at the nodes' share within one frame of a change; the strip's own
  // band isn't over the grid (it's under the map): left as it is.
  {
    const w3 = await mk(), m3 = w3.monitor();
    S.call(w3.root, "event", cx => m3.nav.go("src", null, cx));
    await w3.frame(); await w3.frame(16);
    const items = m3.L.strip?.items ?? [];
    assert(items.length && w3.byId("strip"), "(inside src: the strip)");
    const before = items.map(b => opv(w3.byId(b.id), "bg")), band0 = opv(w3.byId("strip"), "bg");
    S.setShared("comet.see.nodes", 0.4); await w3.frame(); await w3.frame(16);
    assert.deepEqual(items.map(b => opv(w3.byId(b.id), "bg")), before.map(c => see(c, 0.4)), "the strip's boxes at 40% within one frame");
    assert.equal(opv(w3.byId("strip"), "bg"), band0, "the strip's own band as it was");
    noErrors(w3);
  }
  // Save as preset keeps them: a preset of one's own with 20% / 10%, read back with them, its words saying so.
  {
    // ((GR1) Dead boxes go, as every preset has it: custom here for the see-throughs alone.)
    const w2 = await world({ pics: [FAM], claim: true, whole: false, shared: { "comet.see.nodes": 0.2, "comet.see.panels": 0.1, "comet.see.tint": false } });
    await w2.frame();
    const disk = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-home."));
    w2.h.disk = disk;
    try {
      const file = join(disk, ".config/comet/presets.json");
      let W = await settingsWin(w2);
      const lit = () => W.t.all.filter(n => /^settings-preset-(default|classic|calm|space|mine-\d+|custom)$/.test(S.idOf(n) ?? "") && (S.idOf(n) === "settings-preset-custom" || n.ops.some(o => o[0] === "bg" && o[1] === Lk.AMBER))).map(n => S.idOf(n));
      W.lit = lit;
      assert.deepEqual(W.lit(), ["settings-preset-custom"], "Default's values but the see-throughs: custom");
      await W.click("settings-preset-save");
      for (const ch of "Glass") await W.type(ch, ch);
      await W.type("enter", "\n");
      const saved = JSON.parse(readFileSync(file, "utf8")).presets[0];
      assert.deepEqual([saved.name, saved.see], ["Glass", { nodes: 0.2, panels: 0.1 }], "saved with its see-throughs");
      assert.deepEqual(W.lit(), ["settings-preset-mine-0"], "lit");
      // ((CUR) This world's Tint is off: a saved preset carries Tint, so its words name it too.)
      assert(text(W.sid("settings-presets")).includes("Glass: nodes see-through 20%, panels see-through 10%, tint off."), "its words say how it differs");
      // Picked from Default: written back.
      await W.click("settings-preset-default");
      assert.deepEqual([w2.h.shared.get("comet.see.nodes"), w2.h.shared.get("comet.see.panels")], [0, 0]);
      await W.click("settings-preset-mine-0");
      assert.deepEqual([w2.h.shared.get("comet.see.nodes"), w2.h.shared.get("comet.see.panels")], [0.2, 0.1], "Glass picked: its see-throughs back");
      // A file entry with a bad one: solid.
      writeFileSync(file, JSON.stringify({ presets: [{ name: "Odd", see: { nodes: "lots", panels: 3 } }] }));
      await S.closeCopy(W.win);
      W = await settingsWin(w2, "ov2");
      const odd = (await w2.mod.settings.readPresets()).list[0];
      assert.deepEqual(odd.see, { nodes: 0, panels: 0 }, "a bad one read as solid");
      await S.closeCopy(W.win);
      noErrors(w2);
    } finally { rmSync(disk, { recursive: true, force: true }); }
  }
  pass("(TR1) nodes and panels see-through: Settings › Map's two rows right after Moving dots and the Look menu's two items (0% to 80% in 10% steps, solid at first; shared comet.see.nodes and comet.see.panels, a bad value solid), one write a change, none past either end; within one frame, nothing laid out, the frame's, the band's, every folder's, box's and folded field's fill (the strip's boxes too) at the nodes' share and the Inspector's, the top bar's, the corner controls', the menus', the fold tab's, the command box's and the hint line's at the panels'; nothing else drawn changes (text, icons, trails, heads, meters, borders); 0% and bad values draw exactly as today; Space 40% / 30%, the others solid, custom counts them, Save as preset keeps them");
}

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed`);
