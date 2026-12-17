// The checks' world: comet's mod loaded over the strict stub (stub.mjs),
// a fake comet-core (fakecore.mjs), saved pictures, and helpers that act as
// Herdr and GPUI would: draw a frame, hover, press, click (bubbling from the
// part up, stopped where a handler stops it), keys to the focused view.
//   COMET_MOD=<a mod folder>  the mod to check (the mutation runner's copy);
//                             default: this repo's mod/mods/comet
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, mkdirSync, rmSync, realpathSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import * as S from "./stub.mjs";
import { fakeCore } from "./fakecore.mjs";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO = join(HERE, "..", "..");
export const MOD = process.env.COMET_MOD ?? join(REPO, "mod", "mods", "comet");

// The builder methods Herdr's runtime has: every name gpui-kit.d.ts declares
// on an element (herdr-app check writes the file into the mod's folder).
export function builderMethods() {
  let dts = join(MOD, "gpui-kit.d.ts");
  if (!existsSync(dts)) {
    const mine = join(REPO, "mod", "mods", "comet", "gpui-kit.d.ts");
    if (!existsSync(mine)) spawnSync("herdr-app", ["check", join(REPO, "mod", "mods", "comet")], { encoding: "utf8" });
    dts = mine;
  }
  if (!existsSync(dts)) throw new Error("gpui-kit.d.ts is missing: run `herdr-app check mod/mods/comet` once (it writes the file)");
  const names = new Set();
  for (const m of readFileSync(dts, "utf8").matchAll(/^\s+([a-z_][a-z0-9_]*)<Self extends Element>/gm)) names.add(m[1]);
  if (names.size < 1000) throw new Error(`gpui-kit.d.ts has only ${names.size} builder methods: is it Herdr's?`);
  return names;
}
export const COMMANDS = JSON.parse(readFileSync(join(HERE, "herdr-commands.json"), "utf8"));

// The mod's files in a folder of this run's own, each import of Herdr's
// modules pointed at the stub (relative ones stay: the files sit together).
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-verify."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
const STUB = pathToFileURL(join(HERE, "stub.mjs")).href;
let loaded = null;
export async function loadMod() {
  if (loaded) return loaded;
  const out = join(RUN, "comet");
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(MOD).filter(f => f.endsWith(".js"))) {
    const src = readFileSync(join(MOD, f), "utf8").replaceAll('"gpui-kit"', JSON.stringify(STUB)).replaceAll('"gpui-base"', JSON.stringify(STUB))
      .replaceAll('"herdr"', JSON.stringify(STUB));
    if (/from "(gpui-kit|gpui-base|herdr)"/.test(src)) throw new Error(`an import left unswapped in ${f}`);
    writeFileSync(join(out, f.replace(/\.js$/, ".mjs")), src.replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"'));
  }
  loaded = {
    main: await import(pathToFileURL(join(out, "main.mjs")).href),
    words: await import(pathToFileURL(join(out, "words.mjs")).href),
    look: await import(pathToFileURL(join(out, "look.mjs")).href),
    // ((IG1) The floating panel's rectangles and the Inspector's chip.)
    panel: await import(pathToFileURL(join(out, "panel.mjs")).href),
    // ((FS) Snapping: a panel dragged lands on the dots.)
    snap: await import(pathToFileURL(join(out, "snap.mjs")).href),
    nav: await import(pathToFileURL(join(out, "nav.mjs")).href),
    canvas: await import(pathToFileURL(join(out, "canvas.mjs")).href),
    draw: await import(pathToFileURL(join(out, "draw.mjs")).href),
    hues: await import(pathToFileURL(join(out, "hues.mjs")).href),
    comets: await import(pathToFileURL(join(out, "comets.mjs")).href),
    view: await import(pathToFileURL(join(out, "view.mjs")).href),
    rx: await import(pathToFileURL(join(out, "rx.mjs")).href),
    filter: await import(pathToFileURL(join(out, "filter.mjs")).href),
    // ((T1) The shipped presets' Try switches, read by verify's thin trails section.)
    settings: await import(pathToFileURL(join(out, "settings.mjs")).href),
    // ((PT) Pointing: what's linked to what the pointer rests on, the holds (pt.mjs).)
    point: await import(pathToFileURL(join(out, "point.mjs")).href),
    // ((FI) The files Inspector: its rows, its sizes, its window.)
    files: await import(pathToFileURL(join(out, "files.mjs")).href),
    // ((M1) The tree and the flow (merge-f1.mjs: one shortDigits, the flow's slots).)
    tree: await import(pathToFileURL(join(out, "tree.mjs")).href),
    flow: await import(pathToFileURL(join(out, "flow.mjs")).href),
    // ((H2) The view's history and the Inspectors' halves (h2.mjs).)
    history: await import(pathToFileURL(join(out, "history.mjs")).href),
    halves: await import(pathToFileURL(join(out, "halves.mjs")).href),
  };
  // ((LAYOUT-2C2) tree.js builds L.byPath (each path's row) only for the checks, which read it: off in the app.)
  if (loaded.tree.BYPATH) loaded.tree.BYPATH.on = true;
  return loaded;
}

// ((C2) Any of the mod's files as loadMod() made it (its imports pointed at the stub): its URL, for a suite to import.)
export const modFile = name => pathToFileURL(join(RUN, "comet", `${name}.mjs`)).href;
export const PICTURES = join(HERE, "pictures");
export const picture = name => JSON.parse(readFileSync(join(PICTURES, `${name}.json`), "utf8"));
export const RIFT = "sp3f1c9a7e5b2d4f6081a3c5e7d9b1f2a4";
export const riftSpace = (more = {}) => ({ id: RIFT, index: 1, name: "rift", named: false, folder: "/private/var/folders/00/owner/T/comet-scene.km0A2o/rift",
  machine: null, branch: "main", active: true, status: "working", tabs: [{ id: "tb1", index: 1, name: "1", active: true }], ...more });

const METHODS = builderMethods();
// The world before this one: its monitor is closed when the next opens (as a layout switch ends a copy),
// so a loop of its own can't go on calling the next world's comet-core.
let current = null;

// A world: Herdr (the stub) with SPACES, a comet-core that knows them, the
// monitor's copy open. PICS: pictures comet-core has from the start.
// PROPS: the copy's props (a pane's: {space, dock}); PANES, FOCUSED: Herdr's panes() and focused() (nav.js).
// SLOT: the pane a pane copy is in: Herdr's wrapper around a mod pane makes it the focused pane on a press that
// reaches it (0.1.21 window.rs render_slot, on_any_mouse_down: bubble, after the mod's own handlers).
// OPENED: the spaces comet-core has open as the copy starts (a pane's, by default: whoever docked it opened it).
// ((LIFE-2C; MERGE-2M2i) A shared change draws each copy's root again and no nested view, as Herdr does (stub.mjs
// setShared), in every world. STUBSHARED: the reason a check runs the stub's old rule instead (every view that read the key
// drawn again), in words (stub.mjs stubSharedWhy); none, Herdr's rule.)
// ((B2) Tree is the only map (round 2: boxes mode deleted), and nothing is arranged (round 2b): no comet.map, comet.dead,
// comet.insp / comet.files pins or comet.view kept. A check passing the old options (map, whole, pin, first, view) is
// harmless: they're ignored.)
// ((MERGE-2M2i, REV-RLLIFE-2C's nit) A shared value written during a render fails the world (at its next draw, as the next
// world starts, or as the run ends): Herdr draws every copy's root again for it (a render writing what a render reads
// loops), and the stub's draw clears a view's mark after its render where Herdr clears it before (view.rs), so the stub
// alone would never show it. comet writes none in a render.)
// ((POLISH-2Cb, REV-MERGE-2M2i's Nit) Every host's: stub.mjs renderLog() keeps a record of each host made (world()'s and the
// ones a check makes with S.newHost: soak's reload sections' new build, f2, fp, r2fc, verify), not only world()'s own.)
function renderWritten() {
  const log = S.renderLog();
  for (const rec of log) {
    if (!rec.writes?.length) continue;
    const keys = [...new Set(rec.writes)].join(", ");
    rec.writes = [];
    throw new Error(`a shared value written during a render (${keys}; host ${rec.n} of ${log.length}): Herdr draws every copy's root again for it (stub.mjs setShared's h.renderWrites)`);
  }
}
process.on("exit", () => {
  const bad = S.renderLog().filter(rec => rec.writes?.length);
  if (!bad.length) return;
  process.stderr.write(`harness: a shared value written during a render (${bad.map(rec => `host ${rec.n}: ${[...new Set(rec.writes)].join(", ")}`).join("; ")})\n`);
  process.exitCode = 1;
});
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) HERDRDRAWS: Herdr's draw rule (stub.mjs drawnNow): a frame renders only the copies
// Herdr draws then (the layout shown, the shown tab of the active space, the zoomed pane alone, the window not hidden), so a
// copy off screen renders nothing until it's back. ((FIX-2Co) With it, Herdr's copies (stub.mjs syncCopies): a copy starts
// only once its slot is shown (open() of a pane's copy in a tab not shown runs no init until then: stub.mjs openSeen for one
// he looked at before, drawAt to read one where he'd see it), and a switch to another layout, once a check names the layout
// shown, ends comet's layout's copy. On in every world by default since FIX-2Co's survey (herdrDrawsAll() in a suite says so
// again); STUB_HERDR_DRAWS=0 turns it off in every world. STUBDRAWS: the reason, in words, a world draws copies Herdr doesn't
// (stub.mjs stubDrawsWhy); a suite off, herdrDrawsAll(false, why), its reason the same way.)
let DRAWS = process.env.STUB_HERDR_DRAWS !== "0";
export const herdrDrawsAll = (on = true, why = null) => {
  if (!on && !S.stubDrawsWhy(why)) throw new TypeError("herdrDrawsAll(false) needs its reason in words");
  DRAWS = process.env.STUB_HERDR_DRAWS === "0" ? false : Boolean(on) || process.env.STUB_HERDR_DRAWS === "1";
  S.drawsDefault(DRAWS);
};
export async function world({ spaces = [riftSpace()], pics = [], mode = "ok", always = [], layouts, zoom = 1, size = [1800, 1100], start = true, win, claim = true, shared = {}, props = {}, panes, focused, slot, opened = props.space ? [props.space] : [], history = "off", stubShared = null, fresh = false, clock, herdrDraws = DRAWS, stubDraws = null } = {}) {
  const mod = await loadMod();
  renderWritten();
  if (current?.root && !current.h.dead.has(current.root)) await S.closeCopy(current.root);
  // ((SHOW-M5) A world is a new Herdr window: a new VM, so no settings window an earlier world left open is counted
  // (comet's settings.js keeps them on globalThis; the stub never closes a world's overlay copies).)
  delete globalThis.__cometSettingsOpen;
  // ((CRASH2) The background polls are the window's, shared by its views (polls.js): a world starts with none, as a new
  // Herdr does, so no copy of a world before (one a check opened and left) shares an ask with this one's.)
  mod.main.forgetPolls?.();
  // ((MOD-2C3) And the spaces' late stores (main.js LATES, the window's): a world starts with none, as a new Herdr does.)
  mod.main.forgetLates?.();
  // ((SHARE-2C) And the spaces' Feeds (feed.js: each space's one Book and picture, the window's): none, as a new Herdr.)
  mod.main.forgetFeeds?.();
  // ((CAP-2Cb) And the one-pane cap's first sightings (nav.js FIRST_SEEN, module scope): none, as a new Herdr.)
  mod.main.forgetSeen?.();
  // ((TRACK-2C) Herdr's start as nav.js tells it (freshForget: the first comet or RAM copy of a window's new VM forgets what
  // comet watched before it): a world goes on in a Herdr that has run comet already (FRESH_KEY set, every shared value
  // this VM's), unless FRESH: a new start after a quit, the VM begun now and nothing of it run yet, so the shared values a
  // check sets are from before it (the harness's own mark too).)
  if (fresh) { delete globalThis["comet.fresh"]; globalThis["comet.vm"] = { at: null }; }
  else { globalThis["comet.fresh"] = { at: 0, by: "harness" }; globalThis["comet.vm"] = { at: 0 }; }
  // ((TRACK-2C) CLOCK: the new Herdr's clock (a start after a quit comes later than the world before).)
  const h = S.newHost({ methods: METHODS, commands: COMMANDS, spaces, layoutNames: layouts, zoom, win, stubShared, herdrDraws, stubDraws, ...(clock !== undefined ? { clock } : {}) });
  Date.now = () => globalThis.__cometHost.clock;
  if (fresh) globalThis["comet.vm"] = { at: h.clock };
  if (panes) h.panes = JSON.parse(JSON.stringify(panes));
  if (focused !== undefined) h.focused = JSON.parse(JSON.stringify(focused));
  const core = fakeCore(h, { spaces: spaces.filter(s => !s.machine).map(s => s.id), always, names: Object.fromEntries(spaces.map(s => [s.id, s.name])) });
  core.mode = mode;
  for (const p of pics) core.pictures.push(p);
  for (const id of opened) core.open.set(id, h.clock);
  // Shared values set before the monitor opens (comet.back: the prefix mod sets it before it switches).
  for (const [k, v] of Object.entries(shared)) h.shared.set(k, v);
  // (B1) The mark: every copy shows the marked space. Unless a check says otherwise (shared "comet.mark", null for
  // none), the space a check names (a pane's props.space, else the space on screen) is the one marked.
  if (!Object.prototype.hasOwnProperty.call(shared, "comet.mark")) { const id = props.space ?? spaces.find(s => s.active)?.id; if (id) h.shared.set("comet.mark", { space: id, at: 1 }); }
  // ((H2) The checks written before round 2's history look at the Inspectors' lists as they were (one list each, an ended
  // process listed until it leaves the map): History off (shared comet.history), unless a check gives its own (history:
  // a value, or null to leave comet.history absent: off, the default since MERGE-2M2c1).)
  if (history !== null && !h.shared.has("comet.history")) h.shared.set("comet.history", history);
  // ((M6b) The safety limit (shared comet.safety, on unless false) off, unless a check gives its own (comet.safety in
  // SHARED: true, or null for on as at first): since R2F-d its clock counts a picture's reading and take() as a whole, so
  // on a loaded computer it stepped in mid-check and held a picture or put its words on the hint line. t2.mjs, r2fd.mjs
  // and c2.mjs check the limit itself and turn it on.)
  if (!Object.prototype.hasOwnProperty.call(shared, "comet.safety")) h.shared.set("comet.safety", false);
  const w = { h, core, mod, root: null };
  current = w;
  w.open = () => { w.root = S.open(mod.main.default, props); return w.root; };
  w.draw = () => { const out = S.draw(w.root); renderWritten(); return out; };
  w.tree = () => S.tree(w.root);
  // ((POLISH-2Cg) A copy that starts where Herdr doesn't draw it (a tab not shown: stub.mjs drawnNow) gets its first frame and
  // size (SIZELATER, from the start below) at the first frame that draws it, as Herdr tells a size at an element's first layout.)
  w.frame = async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); w.rendered = w.draw(); if (w.sizeLater && w.rendered?.drawn !== false) { const s = w.sizeLater; w.sizeLater = null; await w.resize(...s); } return w.tree(); };
  w.monitor = () => w.root.monitor;
  // ((MOD-2C4e) Time on (50 ms frames, MOST ms at most) until no row's light waits in the monitor's flow (a new cable
  // growing to `/`, a ripple on its way, a row not shown yet): the tree's rows, the files Inspector's and the chips' counts
  // then show every touch the pictures brought (they follow the rows).)
  w.lights = async (most = 4000) => { const m = w.monitor(), F = () => m?.flow; let t = 0; for (; t < most && F() && (F().lightWaits(F().now).size || F().waiting.size); t += 50) await w.frame(50); if (process.env.LIGHTS_DBG) console.log(`LIGHTS ${t} ms, left ${F() ? [...F().lightWaits(F().now)].map(([k, x]) => `${k}@${Math.round(x - F().now)}`).slice(0, 4) : "-"}`); return w.frame(); };
  // Finds by id (exact) in what's drawn now.
  w.byId = (id, t = w.tree()) => t.all.find(n => S.idOf(n) === id) ?? null;
  w.ids = (pred, t = w.tree()) => t.all.map(n => S.idOf(n)).filter(x => x && pred(x));
  w.ancestors = (n, t = w.tree()) => { const out = []; for (let u = t.parent.get(n); u; u = t.parent.get(u)) out.push(u); return out; };
  // A handler as Herdr calls it: its view's own cx, the event phase.
  // ((FIX-2Cf, REV-FIX-2Cb's Nit 3) Herdr's dim: while its "Close space?" is open (h.statusOverlays lists "confirm"), a click
  // reaches no view. v0.1.21 draws a Dialog overlay as a dim over the whole window, above every pane (window.rs:5459-5469:
  // absolute, inset_0, occlude; the window's root :6297-6298), and a left mouse down on the dim closes the dialog: his No
  // (confirm() asks for no modal). So a left mouse down takes the last "confirm" out (w.dimmed counts them), and neither it
  // nor the rest of its click (what a check fires for that click before it next waits: a press's other parts, w.click's
  // on_click) reaches a view. (The dim takes every button's press, and only a left one closes it; comet has no other's.)
  w.dimmed = 0;
  let dimHeld = false;
  const dim = name => {
    if (dimHeld) return name.startsWith("on_mouse_down") || name === "on_click";
    if (name !== "on_mouse_down:left" || !(h.statusOverlays ?? []).includes("confirm")) return false;
    const i = h.statusOverlays.lastIndexOf("confirm");
    h.statusOverlays = h.statusOverlays.filter((_, j) => j !== i);
    w.dimmed++;
    dimHeld = true;
    queueMicrotask(() => { dimHeld = false; });
    return true;
  };
  const fire = (n, name, ev) => { const hd = n.handlers[name]; if (!hd) return false; S.call(hd.owner, "event", hd.fn, [ev]); return true; };
  w.fire = (n, name, ev) => !dim(name) && fire(n, name, ev);
  // GPUI's bubble: the part, then each element around it, until one stops it.
  w.bubble = (n, name, ev, t = w.tree()) => {
    if (dim(name)) return [];
    h.stopped = false;
    const path = [n, ...w.ancestors(n, t)], hit = [];
    let stopped = false;
    for (const x of path) { if (fire(x, name, ev)) hit.push(x); if (h.stopped) { stopped = true; break; } }
    h.stopped = false;
    // (Past the mod's root: Herdr's pane wrapper, for a mod pane.)
    if (!stopped && slot && name.startsWith("on_mouse_down") && h.panes) {
      w.slotHits = (w.slotHits ?? 0) + 1;
      for (const p of h.panes) if (p.tab === h.panes.find(x => x.pane === slot)?.tab) p.focused = p.pane === slot;
      h.focused = { ...(h.focused ?? {}), pane: slot, terminal: null };
    }
    return hit;
  };
  // The pointer onto part ID, or off it: an element's own hover, or on the canvas a move to a spot on it (off: off the canvas).
  // ((POLISH-2C) Its own handler alone, not the parts around it: GPUI tells those too, the part first (w.point), so a check
  // of which words the hint bar shows points with w.point.)
  w.hover = async (id, on = true) => {
    const t = w.tree(), n = w.byId(id, t);
    if (!n) throw new Error(`nothing drawn with id ${id}`);
    if (!n.handlers.on_hover && w.onCanvas(n, t)) return on ? w.pointAt(w.spot(id, t)) : w.leaveCanvas();
    w.fire(n, "on_hover", on);
    return w.frame();
  };
  // The pointer as GPUI's hover listeners see it (Herdr v0.1.21's vendored GPUI, div.rs 3257-3300): an element
  // with an on_hover tells a change of its own state, hovered or not, when the pointer moves and at a paint
  // where it's drawn (window.rs 4283: the new frame's hit test); one that isn't drawn any more tells nothing,
  // ever (its listener and state went with it). w.pointer: the parts GPUI last told "hovered". w.moveTo(IDS):
  // the pointer (moved, or still while the picture changed under it) is now over the parts IDS (the part and
  // those around it with a hover handler): an exit for each part it left that's still drawn, then an entry for
  // each new one. A key in between: GPUI reads nothing as hovered at the next paint (input modality); ((POLISH-2C) Herdr drops
  // the exits that brings while the pointer stays inside each part: w.keyed()).
  // ((POLISH-2C) In GPUI's real order, whatever order IDS come in: one move's listeners run in the reverse of their paint
  // order (window.rs dispatch_mouse_event; a part registers its hover listener before its children paint), so a part is
  // told before the parts around it and a later-painted part before an earlier one, exits and entries alike (the
  // memory herdr-mod-runtime-rules: confirmed in the real app on the Linux PC). O.paint: a paint's order instead (a part
  // that came under a still pointer: the part around it first). moveTo([]): the pointer moved off every part (each told its
  // exit); a key pressed is w.keyed(), which tells nothing.)
  w.pointer = new Set();
  // (NS in the order GPUI tells them: a move's, or (PAINT) a paint's.)
  w.gpuiOrder = (ns, t = w.tree(), paint = false) => { const ix = new Map(t.all.map((n, i) => [n, i])); return [...ns].sort((a, b) => paint ? ix.get(a[0]) - ix.get(b[0]) : ix.get(b[0]) - ix.get(a[0])); };
  // Map parts in IDS are the canvas's: the canvas is what GPUI tells, and the pointer moves to a spot on the first.
  w.moveTo = async (ids = [], o = {}) => {
    // ((POLISH-2C) A move comes after the timers due before it (a 0 ms timer runs as soon as the move before it is done).)
    await S.advance(0);
    const t = w.tree(), mapIds = ids.filter(id => { const n = w.byId(id, t); return n && !n.handlers.on_hover && w.onCanvas(n, t); });
    const want = [...ids.filter(id => !mapIds.includes(id)), ...(mapIds.length ? ["map-scroll"] : [])];
    const on = new Set(want), drawn = id => { const n = w.byId(id, t); return n && n.handlers.on_hover ? n : null; }, tells = [];
    for (const id of [...w.pointer]) if (!on.has(id)) { w.pointer.delete(id); const n = drawn(id); if (n) tells.push([n, false]); }
    for (const id of want) if (!w.pointer.has(id)) { const n = drawn(id); if (!n) throw new Error(`nothing drawn with id ${id} and a hover handler`); w.pointer.add(id); tells.push([n, true]); }
    for (const [n, hov] of w.gpuiOrder(tells, t, o.paint)) w.fire(n, "on_hover", hov);
    if (mapIds.length) w.fire(w.canvasNode(t), "on_mouse_move", w.canvasEvent(w.spot(mapIds[0], t)));
    return w.frame();
  };
  // ((POLISH-2C) Part ID and every element around it with a hover handler, the part first: what GPUI tells hovered when the
  // pointer is on the part and on no other part drawn over it.)
  w.chain = (id, t = w.tree()) => {
    const n = w.byId(id, t);
    if (!n) throw new Error(`nothing drawn with id ${id}`);
    const up = w.ancestors(n, t).filter(x => x.handlers.on_hover);
    for (const x of up) if (!S.idOf(x)) throw new Error(`a hover handler with no id around ${id}`);
    return [id, ...up.map(x => S.idOf(x))];
  };
  // ((POLISH-2C) The pointer moved onto part ID (null: off every part): w.moveTo of its chain in GPUI's order, then the
  // move itself bubbling from the part (GPUI calls the root's on_mouse_move in the same pass: comet's hintMoved).)
  w.point = async (id, o = {}) => {
    const ids = id == null ? [] : w.chain(id), t = w.tree(), n = id == null ? null : w.byId(id, t);
    const out = await w.moveTo(ids, o);
    // (A map part's move is the canvas's own, which moveTo sends.)
    if (n?.handlers.on_hover && w.byId(id)) { w.bubble(w.byId(id), "on_mouse_move", { position: { x: 10, y: 10 }, pressed_button: null, modifiers: {} }); return w.frame(); }
    return out;
  };
  // ((POLISH-2C) A key pressed: GPUI counts nothing as hovered from its next paint while Herdr drops each part's "left" as
  // long as the pointer stays inside it (materialize.rs), so no part is told anything, and the next move tells every part
  // the pointer is in as entered again, the part first.)
  w.keyed = () => { w.pointer = new Set(); };
  // ((POLISH-2Cc) The pointer moved off comet (onto another pane or Herdr's own parts, still in the window): GPUI runs every
  // window observer first (window.rs dispatch_mouse_event: after the capture phase, before the bubble phase), each with the
  // pointer outside its element's box (Herdr's local_position), then tells each part it still counts hovered its exit, in
  // its order; the timers after that move. OUT: how far left of and above comet's box, in Herdr's px.)
  w.leave = async (out = 40) => {
    await S.advance(0);
    const t = w.tree(), z = w.h.zoom ?? 1, ev = { position: { x: 100 - out * z, y: 100 - out * z }, local_position: { x: -out * z, y: -out * z }, bounds: { x: 100, y: 100, width: 1000 * z, height: 700 * z }, modifiers: {} };
    for (const n of t.all.filter(n => n.handlers.on_window_mouse_move)) w.fire(n, "on_window_mouse_move", ev);
    const tells = [];
    for (const id of [...w.pointer]) { w.pointer.delete(id); const n = w.byId(id, t); if (n?.handlers.on_hover) tells.push([n, false]); }
    for (const [n, hov] of w.gpuiOrder(tells, t)) w.fire(n, "on_hover", hov);
    await S.advance(0);
    return w.frame();
  };
  // ((POLISH-2Cc) A pointer move over comet as its window observers see it (the pointer inside its box, AT in Herdr's px from
  // its top left), then the timers after that move. The parts' own listeners aren't told: w.moveTo does that.)
  w.within = async (at = { x: 50, y: 50 }) => {
    const t = w.tree(), z = w.h.zoom ?? 1, ev = { position: { x: 100 + at.x * z, y: 100 + at.y * z }, local_position: { x: at.x * z, y: at.y * z }, bounds: { x: 100, y: 100, width: 1000 * z, height: 700 * z }, modifiers: {} };
    for (const n of t.all.filter(n => n.handlers.on_window_mouse_move)) w.fire(n, "on_window_mouse_move", ev);
    await S.advance(0);
    return w.frame();
  };
  // The map's canvas (canvas.js) finds what's under the pointer itself: the map's parts have no handlers. To
  // point at one, the checks find a spot (Herdr's px in the canvas) where it's the topmost part drawn, from
  // what's drawn (each part's box summed up from the canvas, in paint order: GPUI's rule for hitboxes, the
  // last painted on top), and send the canvas's own events there in screen points (Herdr's px times its zoom).
  const MAP_PART = /^(file|dir|out|more|core|tag):|^band$/, ORIGIN = { x: 100, y: 100 };
  w.canvasNode = (t = w.tree()) => w.byId("map-scroll", t);
  w.onCanvas = (n, t = w.tree()) => { const c = w.canvasNode(t); return Boolean(c && n && n !== c) && w.ancestors(n, t).includes(c); };
  // Every map part drawn (its id, its box in the canvas), in paint order.
  w.parts = (t = w.tree()) => {
    const c = w.canvasNode(t), out = [];
    const walk = (n, ox, oy) => {
      if (!n || typeof n === "string") return;
      const abs = has(n, "absolute"), x = ox + (abs ? opv(n, "left") ?? 0 : 0), y = oy + (abs ? opv(n, "top") ?? 0 : 0), id = S.idOf(n) ?? "";
      if (MAP_PART.test(id)) out.push({ id, x, y, w: opv(n, "w") ?? opv(n, "size") ?? 0, h: opv(n, "h") ?? opv(n, "size") ?? 0 });
      for (const k of n.kidsResolved ?? []) walk(k, x, y);
    };
    if (c) walk(c, 0, 0);
    return out;
  };
  // The topmost map part at P (null: the empty canvas), and a spot on part ID where it's the topmost one, in
  // the canvas and away from the zoom control's corner.
  w.topAt = (p, parts = w.parts()) => { for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; if (p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h) return q.id; } return null; };
  w.spot = (id, t = w.tree()) => {
    const parts = w.parts(t), me = parts.find(q => q.id === id), cv = w.monitor().canvas;
    if (!me) throw new Error(`${id} isn't drawn on the canvas`);
    const free = (x, y) => x > 1 && y > 1 && x < cv.w - 1 && y < cv.h - 1 && !(x > cv.w - 260 && y > cv.h - 75);
    const tries = [[0.5, 0.5]];
    for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) tries.push([j / 16, i / 16]);
    // ((U1b) The first such spot where the canvas's own hit finds it too: a comet's head is hit a little past its drawn
    // core (canvas.js hit), so on a small map a click at a box's middle can land on a head over it. Else, as before.)
    let first = null;
    for (const [fx, fy] of tries) {
      const p = { x: me.x + me.w * fx, y: me.y + me.h * fy };
      if (!free(p.x, p.y) || w.topAt(p, parts) !== id) continue;
      if (!cv.hit || cv.hit(p)?.el === id) return p;
      first ??= p;
    }
    if (first) return first;
    throw new Error(`${id}: no spot in view where it's the topmost part`);
  };
  // A pointer event of the canvas's at P (Herdr's px in the canvas).
  w.canvasEvent = (p, more = {}) => { const z = h.zoom ?? 1, cv = w.monitor().canvas;
    return { position: { x: ORIGIN.x + p.x * z, y: ORIGIN.y + p.y * z }, local_position: { x: p.x * z, y: p.y * z },
      bounds: { x: ORIGIN.x, y: ORIGIN.y, width: cv.w * z, height: cv.h * z }, modifiers: {}, ...more }; };
  // The pointer moved to P on the canvas (entering it first when it wasn't on it), or off it.
  w.pointAt = async p => {
    const c = w.canvasNode();
    if (!w.pointer.has("map-scroll")) { w.pointer.add("map-scroll"); w.fire(c, "on_hover", true); }
    w.fire(c, "on_mouse_move", w.canvasEvent(p));
    return w.frame();
  };
  w.leaveCanvas = async () => { w.pointer.delete("map-scroll"); const c = w.canvasNode(); if (c) w.fire(c, "on_hover", false); return w.frame(); };
  const pressOf = (n, t, count, modifiers) => ({ button: "left", click_count: count, position: { x: 0, y: 0 }, modifiers,
    ...(!n.handlers["on_mouse_down:left"] && !n.handlers.on_click && w.onCanvas(n, t) ? w.canvasEvent(w.spot(S.idOf(n), t), { modifiers }) : {}) });
  w.press = async id => { const t = w.tree(), n = w.byId(id, t); if (!n) throw new Error(`nothing drawn with id ${id}`); w.bubble(n, "on_mouse_down:left", pressOf(n, t, 1, {}), t); return w.frame(); };
  // A click as GPUI makes one: the press, then (the button let go where it was) the click; on a map part, at a
  // spot where it's the topmost part. (A fast click: the canvas's window observers, drawn after the press, see
  // no release.)
  w.click = async (id, count = 1, modifiers = {}) => {
    const t = w.tree(), n = w.byId(id, t);
    if (!n) throw new Error(`nothing drawn with id ${id}`);
    w.bubble(n, "on_mouse_down:left", pressOf(n, t, count, modifiers), t);
    w.bubble(n, "on_click", { click_count: count, modifiers }, t);
    const t1 = await w.frame();
    // ((SHOW-M7, job 2) A chip's click comes in two turns (main.js chipClick): its second, asked for by the frame that drew
    // its dims, a turn on, as Herdr runs it.)
    if (w.root?.monitor?.clickRest?.armed) {
      await S.advance(0);
      const t2 = await w.frame();
      // ((LAYOUT-2C3, option 1) And its third, the files Inspector's rows, asked for by the frame that drew the tree's rows.)
      if (w.root?.monitor?.filesRest?.armed) { await S.advance(0); return w.frame(); }
      return t2;
    }
    return t1;
  };
  // A key as GPUI delivers one to the focused element's handler (the root tracks the handle).
  w.key = async (keystroke, { key, key_char, modifiers = {} } = {}) => {
    const t = w.tree(), r = t.root, fh = r.ops.find(o => o[0] === "track_focus")?.[1];
    const m = { shift: false, control: false, alt: false, platform: false, function: false, ...modifiers };
    h.stopped = false;
    const ev = { key: key ?? keystroke.split("-").pop(), keystroke, key_char, modifiers: m };
    const handled = h.keyboard === fh && w.fire(r, "on_key_down", ev);
    const stopped = h.stopped;
    h.stopped = false;
    await w.frame();
    return { handled, stopped, focused: h.keyboard === fh };
  };
  // ((FK2) TEST-ONLY.) A key the monitor had before KB1 (comet's keys gone, the owner Dec 10 2026): the key as GPUI
  // delivers it first (w.key: the search bar's typing and Esc closing a menu are still the mod's), and when the mod
  // doesn't take it, the action that key ran (OLD_KEYS: the same method calls keys.js's table made through main.js's
  // `does`), as a click on its button would, so the older checks still check what the action does. Not the mod's
  // path: keys-gone.mjs proves w.key does nothing for these keys.
  w.oldKey = async (keystroke, { key, key_char, modifiers = {} } = {}) => {
    const t = w.tree(), r = t.root, fh = r.ops.find(o => o[0] === "track_focus")?.[1];
    const m = { shift: false, control: false, alt: false, platform: false, function: false, ...modifiers };
    h.stopped = false;
    const ev = { key: key ?? keystroke.split("-").pop(), keystroke, key_char, modifiers: m };
    const focused = h.keyboard === fh, handled = focused && w.fire(r, "on_key_down", ev);
    let stopped = h.stopped;
    h.stopped = false;
    if (focused && !stopped && !(m.control || m.platform || m.alt || m.function)) {
      const mon = w.monitor(), k = typedOf(ev), was = w.chord;
      w.chord = null;
      // ((B2-Xb) g s, back to the space's folder, went with entering: the chord takes its second key and does nothing.)
      const act = was ? null : k === "g" ? "chord" : oldKeyOf(k, mon.form);
      if (act === "chord") { w.chord = "g"; stopped = true; }
      else if (act) { S.call(w.root, "event", cx => act(mon, cx, mod)); stopped = true; }
      else if (was) stopped = true;
    }
    await w.frame();
    return { handled, stopped, focused, old: true };
  };
  w.chord = null;
  // The window's size (screen points): the root's, the map's room's and the canvas's own (the room under the
  // top bar and over the hint line, past the edges and the Inspector).
  w.resize = async (width, height) => {
    const t = w.tree(), r = t.root;
    w.fire(r, "on_size_change", { width, height });
    await w.frame();
    const m = w.monitor(), z = h.zoom ?? 1, L = mod.look, pane = m.form === "pane";
    // ((P1) The bar's, the hint line's and the margins' sizes as the monitor draws them (main.js chrome(): tree mode's are
    // the videos'), else look.js's.)
    const ch = typeof m.chrome === "function" ? m.chrome() : pane ? { top: L.PANE_TOP_H, hint: L.PANE_HINT_H, x: L.PANE_EDGE, y: L.PANE_EDGE } : { top: L.TOP_H, hint: L.HINT_H, x: L.EDGE, y: L.GAP };
    // ((FP1) The Inspector floats over the map in every form: the map takes the whole width.)
    const mapW = width / z - 2 * ch.x;
    // (The map's area: under the top bar, over the hint line, inside the margins, and over the strip "elsewhere"
    // while it shows.)
    const strip = m.L?.strip ? L.STRIP_H + L.STRIP_MT : 0;
    const mapH = height / z - ch.top - ch.hint - 2 * ch.y - strip;
    w.fire(w.byId("comet-map"), "on_size_change", { width: mapW * z, height: mapH * z });
    await w.frame();
    const cv = w.canvasNode();
    if (cv) w.fire(cv, "on_size_change", { width: mapW * z, height: mapH * z });
    return w.frame();
  };
  // ((P1) Tree mode's bar keeps one "…" menu for the controls the videos' bar doesn't draw (the Look, the gear, the pin,
  // follow, dock, the whole space, the spaces' chip, ⤢): ID where it's drawn, else the "…" menu opened and its row's id
  // (menu-I). For a check that clicks or hovers one of them in either mode.)
  w.viaMore = async id => {
    if (w.byId(id)) return id;
    const key = { "top-whole": "whole", "top-chip": "spaces" }[id] ?? id;
    if (!w.byId("comet-menu-overflow") && w.byId("top-overflow")) await w.click("top-overflow");
    const i = (w.monitor().menu?.kind === "overflow" ? w.monitor().menu.items : []).findIndex(x => x.id === key);
    if (i < 0) throw new Error(`nothing drawn with id ${id}, nor in the "\u2026" menu`);
    return `menu-${i}`;
  };
  // The newest command loop of the monitor's copy gets COMMAND (as Herdr's nextCommand).
  w.command = async c => { const list = h.commandWaiters.splice(0); for (const x of list) x.r(c); return w.frame(); };
  if (start) {
    w.open();
    if (S.drawnNow(w.root)) { await w.frame(); await w.resize(...size); } else w.sizeLater = size;
    // A moment on: the monitor has taken the keyboard (its claim timers).
    if (claim) await S.advance(200);
    await w.frame();
  }
  return w;
}

// ((FK2) TEST-ONLY, w.oldKey's table.) Each key of keys.js before KB1 (spelled as its typed() spelled it: a letter by its
// key and ⇧, else the character it types, else the key's name) and the action it ran, as main.js's `does` called it.
// Keys whose action went with them (j k the next or previous box, [ ] the next or previous running circle, Esc's one
// thing at a time, the menus' own j k ⏎) aren't here: the checks of those were the key's own, re-aimed at the mouse
// way or removed (fk2-notes.md). A key here does what it did in the form keys.js gave it ("both" unless said).
export const OLD_KEYS = {
  // ((B2-Xb) into, up, top (g s), fewer, more and the eye went with entering and the nesting.)
  open: (m, cx) => m.edit(cx),
  markList: (m, cx) => m.openMenu("mark", cx), dockMenu: (m, cx) => m.openMenu("dock", cx),
  back: (m, cx) => m.back(cx), close: (m, cx) => m.nav.close(cx),
  watch: (m, cx) => m.mark(cx), settings: (m, cx) => m.settings(cx), alert: (m, cx) => m.alerts(cx),
  zoomIn: (m, cx) => m.canvas.zoomBy(1, cx), zoomOut: (m, cx) => m.canvas.zoomBy(-1, cx), fit: (m, cx) => m.canvas.fit(cx), follow: (m, cx) => m.toggleFollow(cx),
  search: (m, cx) => m.filters.focus(cx), kinds: (m, cx) => { m.closeLook(cx); m.filters.openMenu(cx); }, look: (m, cx) => m.toggleLook(cx),
  fewerComets: (m, cx) => m.filters.fewer(cx), moreComets: (m, cx) => m.filters.more(cx), slower: (m, cx) => m.filters.slower(cx), faster: (m, cx) => m.filters.faster(cx),
};
const OLD_TABLE = [[["f"], "search"], [["e"], "kinds"],
  [["{"], "fewerComets"], [["}"], "moreComets"], [["("], "slower"], [[")"], "faster"], [["+", "="], "zoomIn"], [["-"], "zoomOut"], [["0"], "fit"], [["F"], "follow"],
  [["T"], "look"], [["enter", "o"], "open"], [["|"], "dockMenu"], [["@"], "markList"], [["q"], "back", "layout"], [["Q"], "close"],
  [["W"], "watch"], [[","], "settings"], [["!"], "alert"]];
const oldKeyOf = (k, form) => { const x = OLD_TABLE.find(([ks, , f]) => ks.includes(k) && (!f || f === form)); return x ? OLD_KEYS[x[1]] : null; };
// keys.js's typed(): a letter by its key and ⇧ (Caps Lock's Q is q), else the character it types, else the key's name.
const typedOf = e => {
  const k = e?.key, m = e?.modifiers ?? {};
  if (typeof k === "string" && /^[a-z]$/.test(k)) return m.shift ? k.toUpperCase() : k;
  const ch = e?.key_char;
  return typeof ch === "string" && ch.length === 1 && ch !== " " && !/[\x00-\x1f\x7f]/.test(ch) ? ch : String(e?.keystroke ?? e?.key ?? "");
};

// The text an element shows (its strings, its children's too).
export const text = n => !n ? "" : typeof n === "string" ? n : (n.kidsResolved ?? n.kids).map(text).join("");
export const op = (n, name) => n?.ops.find(o => o[0] === name) ?? null;
// A part's value of NAME. (OP1) A path's "opacity" is its paint's (its Background's own factor): Herdr paints that alone,
// never an opacity on the element (the stub refuses one), so a check reads a path's brightness as Herdr draws it.
export const opv = (n, name) => name === "opacity" && n?.kind === "path" ? op(n, "path")?.[3]?.o : op(n, name)?.[1];
// (OP1) A path's paint as Herdr paints it: its Background (kind, color, o: its opacity factor).
export const paintOf = n => n?.kind === "path" ? op(n, "path")?.[3] ?? null : null;
export const has = (n, name) => Boolean(op(n, name));
export { S };

// ((M5) A row of the merged monitor's list made reachable for a check that points at it or clicks it: F2's ripples' kept
// rows shown (their waits run out: list.js hidden), the list scrolled to it (the least, as follow does) when it's out of
// the list's view (E8's scenes are taller than it); its box (monitor.rowBox), or null when it isn't a row.)
export function showRow(m, k) {
  if (m.flow?.waiting?.size) m.flow.waiting.clear();
  let b = m.rowBox(k);
  const L = m.list, p = L?.places?.().at.get(k);
  if (!b && L && p) {
    const G = L.geo(), host = p.pocket != null ? L.places().at.get(p.pocket) ?? p : p;
    L.scroll.waits = false;
    L.scroll.s = Math.max(0, Math.min(L.scroll.max, host.top - Math.max(0, G.tree.h / 2 - G.rowH)));
    L.scroll.followAt = Date.now();
    b = m.rowBox(k);
  }
  return b;
}
