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
// ((CAP-2Cb, rule 4) A dock's record carries its time (`at`): checked to be a time, then left out of the exact checks.)
const noAt = r => { if (!r || typeof r !== "object") return r; assert(Number.isFinite(r.at), `the record is stamped with its dock's time (${JSON.stringify(r)})`); const { at: _, ...rest } = r; return rest; };
import { readFileSync, existsSync, readdirSync, mkdtempSync, mkdirSync, realpathSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { world, picture, text, op, opv, has, paintOf, S, MOD, REPO, RIFT, riftSpace, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();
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
// ((M6b) The sections B2-Y moved whole into b2.mjs are gone from here. Four were moved in part (b2y-notes.md "Moved":
// #84, #89, #129, #131): they stay, their tree parts in b2.mjs 44, 45 and 55, the rest boxes mode's or the free map's
// (its deletion is next round's), so they don't run, and say so.)
const partly = what => { console.log(`SKIP (moved to b2.mjs in part; the rest is boxes mode's or the free map's): ${what}`); return false; };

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

function newerOf(p) { return { ...p, seq: p.seq + 1000 }; }
// Every picture monitor M takes from now on, as it laid it out (an answer may be followed at once by another).
function takes(m) { const seen = [], take = m.take.bind(m); m.take = (pic, cx) => { take(pic, cx); seen.push(m.L); }; return seen; }
function nextsOf(w) { return w.core.calls.filter(c => c[0] === "next"); }

// ---- comet-core slow, not ready, or elsewhere: Herdr's words and the engine's ----------
// Herdr's exec fails in its own words, prefixed with the call ("`herdr.exec`: ", v0.1.21 host_modules.rs
// 148/157/358): past its timeout "<program> took longer than N s and was stopped", a program it can't start
// "cannot run <program>: <the system's reason>" (src/mods.rs run_blocking 1100-1150). The stub's exec says
// what Herdr says, at its timeout on the fake clock; the fake comet-core answers next's errors in the
// engine's words (fakecore.mjs ENGINE_WORDS).
const plainHint = w => { const s = text(w.byId("comet-hint")) + text(w.byId("map-notice")); assert(!/herdr\.[a-z]/i.test(s), `Herdr's prefix shown: ${s}`); return s; };

// ---- the pane form and docking (part M2, contract.md ~17:05 and ~17:20) ----------------------------------
// Herdr's panes() as the stub has them: the owner's tab tb1 (pane p1, a terminal) and another tab tb2 (p9);
// pane.split puts a mod pane after the one split and focuses it, pane.close without a pane closes the focused one.
const PANES = () => [
  { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false },
  { pane: "p9", terminal: "t9", tab: "tb2", title: "zsh", name: null, focused: true, zoomed: false },
];
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "p1t", shown: null, agent: null, cwd: "/" };

// ---- (B1) the mark, "Dock where?" and the Inspector toggle (contract.md, Dec 10 ~03:45) ----------------------
const B1P50 = () => [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
const B1TOK = () => ({ "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } });
const API = () => riftSpace({ id: "sp2", name: "api", active: false, folder: "/Users/owner/api", tabs: [{ id: "tb7", index: 1, name: "server", active: true }] });

const P50 = () => [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
const TOK = () => ({ "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } });

// ---- the fix pass (the review of the merged monitor, Dec 9 ~23:05: mon-review-notes.md) -------------------------
// Every string drawn anywhere in tree T (each element's own text children).
const drawnText = t => t.all.flatMap(n => (n.kidsResolved ?? n.kids ?? []).filter(k => typeof k === "string"));
const CONTROL = /[\x00-\x1f\x7f]/;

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
  // ((B2-X) The visible set alone: the boxes' layout (layout.js) went with boxes mode, and its checks with it.)
  const { view: V } = await (await import("./harness.mjs")).loadMod();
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
    // By its agent's name too (a node that runs for kiro), and never a sensitive file (it stays a box, alert or not).
    const p = pic();
    p.procs.push({ id: "N", name: "node", argv: ["node", "x.js"], agent: "kiro", parent: "A", running: true, started: T - 1000, at: null, files: [["~/.kiro/cache", 1, T - 900]] });
    p.outside.push({ path: "~/.kiro/cache", did: "read", last: T - 900, score: 1, who: [["N", "read", 1, T - 900]] },
      { path: "~/.node/known", did: "read", last: T - 900, score: 1, sensitive: true, who: [["N", "read", 1, T - 900]] });
    const n = V.visibleSet(p, { whole: true });
    assert.deepEqual([n.own.get("N")?.paths, n.boxes.has("~/.node/known")], [["~/.kiro/cache"], true], "node for kiro: kiro's file is its own; a sensitive one stays a box");
  }
  // The search bar: name or command line, smart case; where they came from dim; an alert always shows.
  {
    const v = V.visibleSet(pic(), { whole: true, find: "cargo" });
    assert.deepEqual([ids(v.procs), ids(v.dim), v.matches], [["B", "C", "E"], ["A"], 2], "cargo (by name) and bash -c cargo (by its command line); cat for its alert; kiro dim");
    assert.deepEqual(ids(V.visibleSet(pic(), { whole: true, find: "git" }).procs), ["D", "E"], "no capital: Git matches git");
    assert.deepEqual(ids(V.visibleSet(pic(), { whole: true, find: "Git status" }).procs), ["E"], "a capital: exactly (Git's command line is git status)");
    assert.deepEqual(ids(V.visibleSet(pic(), { whole: true, find: "Git" }).procs), ["D", "E"], "a capital matches its name");
    assert(v.lit.has("target") && v.lit.has("src/b.rs") && !v.lit.has("src/a.rs") && v.lit.has("~/.ssh/id"), "lit: what the shown comets touched, and the alerted file");
  }
  // The kind chips: reads only lights where something was read, trails only through those, hides who read nothing.
  {
    const v = V.visibleSet(pic(), { whole: true, kinds: ["read"] });
    assert.deepEqual(ids(v.procs), ["A", "C", "E"], "kiro, cargo and cat read; git made a new file only");
    assert.deepEqual([...v.lit].sort(), ["/private/etc/ssl/openssl.cnf", "src/b.rs", "~/.ssh/id"], "only the reads lit");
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
  }
  pass("the visible set (view.js): smart-case search over names and command lines; the kind chips (reads only, deleted); the comet count (busiest, most recent, the picked one, after the search bar, running first); alerts always; the touched view's life on a stepped clock; programs' own files folded into the comet's count");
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
  const w = await world({ pics: [P] });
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

// ---- (merge 2) the parts together: a preset picked in the settings window (part P) reaches the monitor's moving
// ---- dots (A2a, settings' grid_motion) and the lines from the Inspector's comet list (A2b, comet.try.lines) ----
if (partly("#84: (merge 2) the parts together: Space picked in the settings window …")) {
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
if (partly("#89: (fix 2) a preset's Try switches are written only once all its …")) {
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
  // Finding 7: Q keeps the records of the panes it leaves. ((DOCK-2C) A docked pane closes only by its own ✕: from the
  // layout, Q closes none, p50 (beside p1) and p60 (alone in api's only tab) both stay, their records kept, showing nothing.)
  const panes = [...PANES(), { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false },
    { pane: "p60", terminal: null, mod: "comet", tab: "tb9", title: "comet", name: null, focused: false, zoomed: false }];
  const rec = { tok1: { pane: "p50", beside: "p1", point: RIFT }, tok2: { pane: "p60", beside: "p8", point: RIFT } };
  for (const refused of [false, true]) {
    const w = await world({ spaces: [riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }] }), API2()], pics: [FAM], panes, focused: FOCUS, claim: true, shared: { "comet.panes": rec } });
    await w.frame(600);
    // (Herdr refusing pane.close: that pane stays, and keeps its record too.)
    if (refused) w.h.refuseRun = { "pane.close": "pane.close: refused" };
    w.h.ran.length = 0;
    const pw = (w.h.sharedWrites ?? []).filter(([k]) => k === "comet.panes").length;
    await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } });
    await w.frame(10); await w.frame();
    // ((DOCK-2C) Herdr refusing pane.close changes nothing: none is asked.)
    assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane), [], "(DOCK-2C) no pane closed: p50 and p60 stay");
    assert.deepEqual(w.h.shared.get("comet.panes"), { tok1: { pane: "p50", beside: "p1" }, tok2: { pane: "p60", beside: "p8" } }, "(DOCK-2C) both records kept, their points dropped: they show nothing");
    assert.equal((w.h.sharedWrites ?? []).filter(([k]) => k === "comet.panes").length, pw + 1, "comet.panes written once");
    noErrors(w);
  }
}
{
  // The lone pane's own Q: it stays, its record with it ((DOCK-2C) its point dropped); (PS) @ pointing it at a space, it's a monitor
  // that knows its own pane again, and a second Q says again that it stays (not that it can't close itself).
  const panes = [{ pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false }];
  const rec = { tok1: { pane: "p50", beside: "p1", point: RIFT } };
  const w = await world({ spaces: [riftSpace(), API2()], pics: [FAM], props: { dock: "tok1" }, panes, focused: { ...FOCUS, pane: "p50" }, claim: false, shared: { "comet.panes": rec } });
  const Q = async () => { w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} }); await w.oldKey("shift-q", { key: "q", key_char: "Q", modifiers: { shift: true } }); await w.frame(10); await w.frame(); };
  await Q();
  const m = w.monitor();
  assert.equal(m.state, "lone", "it stays: its space's only pane");
  assert.deepEqual(w.h.shared.get("comet.panes"), { tok1: { pane: "p50", beside: "p1" } }, "its record kept, (DOCK-2C) its point dropped: it shows nothing");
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

// ---- (U1) the Inspector's rows (the owner: "if some process has a large time in inpector like 22:19:20 the last 20 is
// ---- coming below instead of pushing the folder name to the right"): a row's time on one line, as wide as its text;
// ---- the file's name after it gives way with "…"; the rows keep their fixed height (the lines count on it) ----
const U1 = {};

// ---- (PS) a docked pane shows its own space (contract.md, Dec 10 ~16:15): the layout the marked space, a pane ((DOCK-2C)
// ---- the one picked in its @ list, else none); | moves; off screen nothing asked; Q per form; tracking per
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
    shared: { "comet.mark": mark ? { space: mark, at: 1 } : null, "comet.panes": rec ?? { tA: { pane: "pA", beside: "pA1", point: "spA" }, tB: { pane: "pB", beside: "pB1", point: "spB" } },
      ...Object.fromEntries(Object.entries(places).map(([id, pl]) => [`comet.place.${id}`, pl])) } });
  // ((CAP-2Cb) Several comet panes, each showing its own space: a world of a later round, the one-pane cap raised (the
  // cap's own checks are cap2c.mjs's).)
  w.mod.main.raiseCap(3);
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
  // ((FIX-2Co) Pane B sits in beta, which Herdr isn't showing: its copy isn't started until beta is shown (Herdr starts a copy
  // only as its slot is first shown: stub.mjs syncCopies), so its own space, place and filters are read once it is.)
  const L = w.monitor(), A = pa.monitor;
  let B = pb.monitor;
  assert.deepEqual([L.form, L.space?.id, A.form, A.space?.id], ["layout", "spC", "pane", "spA"], "the layout shows the marked space, pane A the space picked in it");
  assert(A.pic?.space?.id === "spA" && A.pic.files.some(f => f.path === "only-spA.txt") && w.core.open.has("spA"), "pane A: alpha opened, alpha's own picture");
  assert(nextsFor(w, "spC") > 0 && L.pic && !L.pic.files.some(f => f.path === "only-spA.txt"), "the layout: gamma's picture meanwhile");
  // ((B2-Xb) An old place's folder isn't read: entering went with boxes mode, the space's folder is the one shown.)
  assert.deepEqual([A.nav.folder, A.filters.good], ["", "cargo"], "pane A: its own space's place and filters (no folder entered)");
  assert(B === undefined && !w.core.calls.some(c => c.includes("spB")), "pane B, beta not on screen: its copy not started, nothing asked, not even open");
  for (const x of w.h.spaces) x.active = x.id === "spB";
  const nA = nextsFor(w, "spA");
  await w.all(2100); await w.all(10);
  B = pb.monitor;
  assert.deepEqual([B?.form, B?.space?.id, B?.nav.folder, B?.filters.good], ["pane", "spB", "", "kiro"], "beta shown: pane B's copy started, showing beta, with beta's own place and filters");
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
  assert.deepEqual(A.menu.items.map(x => [x.label, x.marked, Boolean(x.own)]), [["alpha", true, true], ["beta", false, false], ["gamma", false, false]], "@ in a pane: the space it shows carries comet's icon; the one it sits in named as a cue (own)");
  S.call(pa, "event", cx => A.menuPick(1, cx));
  await w.all(10); await w.all(10);
  assert.deepEqual([A.space?.id, w.h.shared.get("comet.panes").tA.point, w.h.shared.get("comet.mark")?.space, L.space?.id, B.space?.id], ["spB", "spB", "spC", "spC", "spB"], "@ beta: this pane alone shows beta; the mark and the other views stay");
  assert(w.core.calls.slice(n0).some(c => c.join(" ") === "close --space spA") && !w.core.open.has("spA"), "alpha, shown nowhere now: closed in the engine");
  assert.deepEqual([A.nav.folder, A.filters.good], ["", "kiro"], "beta's own place and filters in it");
  S.call(pa, "event", cx => A.openMenu("mark", cx));
  S.call(pa, "event", cx => A.menuPick(0, cx));
  await w.all(10); await w.all(600);
  assert.deepEqual([A.space?.id, w.h.shared.get("comet.panes").tA.point], ["spA", "spA"], "(DOCK-2C) @ alpha, the space it sits in: shown, kept as its point (Enter always sets it)");
  assert(!w.core.calls.slice(n0).some(c => c.join(" ") === "close --space spB") && w.core.open.has("spB") && w.core.open.has("spA"), "beta, still shown by pane B, kept open; alpha opened again");
  assert.deepEqual([A.nav.folder, A.filters.good], ["", "cargo"], "alpha's place and filters back");
  // Tracking alpha's terminal: every view of alpha, the others left alone; a pane's own move clears nothing; (F3, the
  // owner's "I'm okay with your suggestions") the mark moving to another space keeps it while a view shows alpha, and
  // moves the layout alone.
  S.setShared("comet.track", { space: "spA", terminal: "tpA1", label: "&1 cargo test", at: 5 });
  await w.all(10);
  assert(A.tracked()?.terminal === "tpA1" && B.tracked() === null && L.tracked() === null, "tracking in alpha: pane A tracks, pane B and the layout are left alone");
  // ((POLISH-2Cg) Pointed from its own @ list, so the owner is in beta, where pane B is: Herdr draws it there alone (stub.mjs
  // drawnNow).)
  for (const x of w.h.spaces) x.active = x.id === "spB";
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
  // | moves pane A to gamma's tab: ((DOCK-2C) the new pane sits in gamma and shows alpha still, its point gone with it);
  // the old pane closes by its id, and alpha, shown by the new one, stays open. Pointed at beta (@), then moved to
  // alpha's tab, it keeps showing beta.
  const w = await psWorld({ mark: "spB" });
  const pa = w.pane({ dock: "tA", space: "spA" });
  await w.all(10); await w.all(10);
  const A = pa.monitor;
  assert(A.space?.id === "spA" && A.nav.opened, "(pane A shows alpha, open)");
  const n0 = w.core.calls.length;
  S.call(pa, "event", cx => A.nav.moveTo({ kind: "tab", tab: "tbC", space: "spC", spaceName: "gamma", label: "1" }, cx));
  await w.all(60); await w.all(10);
  const made = w.h.splits.at(-1), split = w.h.ran.find(x => x.name === "pane.split"), tok = split.args.props.dock;
  assert.deepEqual([made.tab, split.args.props, noAt(w.h.shared.get("comet.panes")[tok])], ["tbC", { dock: tok }, { pane: made.pane, beside: "pC1", point: "spA" }], "(DOCK-2C) split in gamma's tab, its props the token alone, its record with the point it had (alpha)");
  const pc = w.pane({ dock: tok });
  await w.all(10); await w.all(10);
  assert.equal(pc.monitor.space?.id, "spA", "(DOCK-2C) the moved pane shows alpha still, not gamma where it sits");
  assert(w.h.paneClosed?.some(x => x.pane === "pA") && !w.core.calls.slice(n0).some(c => c.join(" ") === "close --space spA") && w.core.open.has("spA"), "the old pane closed by its id; alpha, shown by the moved pane, kept open");
  // (The owner is in gamma now, where the moved pane is.)
  for (const x of w.h.spaces) x.active = x.id === "spC";
  S.call(pc, "event", cx => pc.monitor.nav.point("spB", "beta", cx));
  await w.all(10); await w.all(2100);
  assert(pc.monitor.space?.id === "spB" && pc.monitor.nav.opened, "(@ beta)");
  const n1 = w.core.calls.length;
  S.call(pc, "event", cx => pc.monitor.nav.moveTo({ kind: "tab", tab: "tbA", space: "spA", spaceName: "alpha", label: "1" }, cx));
  await w.all(60); await w.all(10);
  const split2 = w.h.ran.filter(x => x.name === "pane.split").at(-1), made2 = w.h.splits.at(-1);
  assert.deepEqual(noAt(w.h.shared.get("comet.panes")[split2.args.props.dock]), { pane: made2.pane, beside: "pA1", point: "spB" }, "its point goes with it");
  const pd = w.pane({ dock: split2.args.props.dock });
  await w.all(10);
  assert.equal(pd.monitor.space?.id, "spB", "moved to alpha's tab, it shows beta still");
  assert(!w.core.calls.slice(n1).some(c => c[0] === "close"), "beta, marked, never closed by the move");
  noErrors(w);
}
{
  // Q in the layout: the marked space closed, the mark cleared, ((DOCK-2C) no pane closed: the panes showing it stay,
  // showing nothing); alpha's pane still shows alpha. Before that, the layout's @ moving the mark away from beta while beta's panes
  // show it: beta stays open.
  // (tX: the record of a pane Herdr no longer has, once in gamma: it shows nothing. pD: alone in delta's only tab,
  // pointed at beta.)
  const panes = [psTerm("pA1", "tbA"), psPane("pA", "tbA"), psTerm("pB1", "tbB"), psPane("pB", "tbB"), psPane("pB2", "tbB"), psTerm("pC1", "tbC"), psPane("pD", "tbD")];
  const rec = { tA: { pane: "pA", beside: "pA1", point: "spA" }, tB: { pane: "pB", beside: "pB1", point: "spB" }, tB2: { pane: "pB2", beside: "pB1", point: "spB" },
    tX: { pane: "p999", beside: "pC1", point: "spC" }, tD: { pane: "pD", beside: null, point: "spB" } };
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
  assert.deepEqual(w.h.ran.filter(x => x.name === "pane.close").map(x => x.args.pane), [], "(DOCK-2C) no pane closed: beta's, alpha's and delta's lone one all stay");
  assert.deepEqual([w.h.shared.get("comet.panes"), w.h.shared.get("comet.mark")], [{ tA: rec.tA, tB: { pane: "pB", beside: "pB1" }, tB2: { pane: "pB2", beside: "pB1" }, tD: { pane: "pD", beside: null } }, null],
    "(DOCK-2C) alpha's pane's record as it was, beta's panes' kept with their points dropped (the gone pane's dropped); the mark cleared");
  assert.equal(pa.monitor.space?.id, "spA", "alpha's pane still shows alpha");
  w.core.push({ ...FAM, seq: FAM.seq + 5 });
  await w.all(10); await w.all(2100); await w.all(10);
  assert(pd.monitor.space === null && pd.monitor.state === "none" && !w.core.open.has("spB"), `the panes left standing show nothing, and beta isn't opened again (${pd.monitor.state})`);
  noErrors(w);
}
{
  // The layout's | beside the terminal you came from, in gamma while beta is marked: ((DOCK-2C) the pane sits in gamma,
  // its props and record name no space, and it shows nothing, asking comet-core nothing, until a space is picked.)
  const w = await psWorld({ mark: "spB", rec: {} });
  w.h.focused = { space: "spC", tab: "tbC", pane: "pC1", terminal: "tpC1", shown: null, agent: null, cwd: "/" };
  await w.all(600);
  w.h.ran.length = 0;
  S.call(w.root, "event", cx => w.monitor().nav.dock(cx));
  await w.all(60); await w.all(10);
  const split = w.h.ran.find(x => x.name === "pane.split"), made = w.h.splits.at(-1);
  assert.deepEqual([split?.args.pane, split?.args.props, noAt(w.h.shared.get("comet.panes")[split?.args.props.dock])], ["pC1", { dock: split?.args.props.dock }, { pane: made.pane, beside: "pC1" }], "(DOCK-2C) docked beside gamma's terminal: props and record name no space");
  const n0 = w.core.calls.length;
  const pc = w.pane({ dock: split.args.props.dock });
  await w.all(10); await w.all(600);
  assert.deepEqual([pc.monitor.space?.id ?? null, pc.monitor.state, w.monitor().space?.id], [null, "none", "spB"], "(DOCK-2C) the pane shows nothing (not gamma, where it sits, nor beta, the mark); the layout beta, the mark");
  assert.deepEqual(w.core.calls.slice(n0).filter(c => !c.includes("spB")), [], "(DOCK-2C) and asks comet-core nothing for it, no open (the layout's calls are beta's)");
  noErrors(w);
}

// ---- (X1) moving dots that show: stars over the still grid, each layer's level on a div ----
if (partly("#129: (X1) moving dots that show: no grid path carries a level of its own …")) {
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
if (partly("#131: (S1) stars that fade smoothly: each layer one native loop of its …")) {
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
    const w = await world({ pics: [CAT] }); // ((GR1) Dead boxes go, as every preset has it.)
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

if (S.refused().length) assert.fail(`${S.refused()[0]} (after the last section)`);
console.log(`\n${passed} sections passed`);
