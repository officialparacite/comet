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
    layout: await import(pathToFileURL(join(out, "layout.mjs")).href),
    words: await import(pathToFileURL(join(out, "words.mjs")).href),
    look: await import(pathToFileURL(join(out, "look.mjs")).href),
    keys: await import(pathToFileURL(join(out, "keys.mjs")).href),
    nav: await import(pathToFileURL(join(out, "nav.mjs")).href),
  };
  return loaded;
}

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
export async function world({ spaces = [riftSpace()], pics = [], mode = "ok", always = [], layouts, zoom = 1, size = [1800, 1100], start = true, win, claim = true, shared = {},
  props = {}, panes, focused, slot, opened = props.space ? [props.space] : [] } = {}) {
  const mod = await loadMod();
  if (current?.root && !current.h.dead.has(current.root)) await S.closeCopy(current.root);
  const h = S.newHost({ methods: METHODS, commands: COMMANDS, spaces, layoutNames: layouts, zoom, win });
  Date.now = () => globalThis.__cometHost.clock;
  if (panes) h.panes = JSON.parse(JSON.stringify(panes));
  if (focused !== undefined) h.focused = JSON.parse(JSON.stringify(focused));
  const core = fakeCore(h, { spaces: spaces.filter(s => !s.machine).map(s => s.id), always, names: Object.fromEntries(spaces.map(s => [s.id, s.name])) });
  core.mode = mode;
  for (const p of pics) core.pictures.push(p);
  for (const id of opened) core.open.set(id, h.clock);
  // Shared values set before the monitor opens (comet.back: the prefix mod sets it before it switches).
  for (const [k, v] of Object.entries(shared)) h.shared.set(k, v);
  const w = { h, core, mod, root: null };
  current = w;
  w.open = () => { w.root = S.open(mod.main.default, props); return w.root; };
  w.draw = () => S.draw(w.root);
  w.tree = () => S.tree(w.root);
  w.frame = async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); w.rendered = w.draw(); return w.tree(); };
  w.monitor = () => w.root.monitor;
  // Finds by id (exact) in what's drawn now.
  w.byId = (id, t = w.tree()) => t.all.find(n => S.idOf(n) === id) ?? null;
  w.ids = (pred, t = w.tree()) => t.all.map(n => S.idOf(n)).filter(x => x && pred(x));
  w.ancestors = (n, t = w.tree()) => { const out = []; for (let u = t.parent.get(n); u; u = t.parent.get(u)) out.push(u); return out; };
  // A handler as Herdr calls it: its view's own cx, the event phase.
  w.fire = (n, name, ev) => { const hd = n.handlers[name]; if (!hd) return false; S.call(hd.owner, "event", hd.fn, [ev]); return true; };
  // GPUI's bubble: the part, then each element around it, until one stops it.
  w.bubble = (n, name, ev, t = w.tree()) => {
    h.stopped = false;
    const path = [n, ...w.ancestors(n, t)], hit = [];
    let stopped = false;
    for (const x of path) { if (w.fire(x, name, ev)) hit.push(x); if (h.stopped) { stopped = true; break; } }
    h.stopped = false;
    // (Past the mod's root: Herdr's pane wrapper, for a mod pane.)
    if (!stopped && slot && name.startsWith("on_mouse_down") && h.panes) {
      w.slotHits = (w.slotHits ?? 0) + 1;
      for (const p of h.panes) if (p.tab === h.panes.find(x => x.pane === slot)?.tab) p.focused = p.pane === slot;
      h.focused = { ...(h.focused ?? {}), pane: slot, terminal: null };
    }
    return hit;
  };
  w.hover = async (id, on = true) => { const n = w.byId(id); if (!n) throw new Error(`nothing drawn with id ${id}`); w.fire(n, "on_hover", on); return w.frame(); };
  // The pointer as GPUI's hover listeners see it (Herdr v0.1.21's vendored GPUI, div.rs 3257-3300): an element
  // with an on_hover tells a change of its own state, hovered or not, when the pointer moves and at a paint
  // where it's drawn (window.rs 4283: the new frame's hit test); one that isn't drawn any more tells nothing,
  // ever (its listener and state went with it). w.pointer: the parts GPUI last told "hovered". w.moveTo(IDS):
  // the pointer (moved, or still while the picture changed under it) is now over the parts IDS (the part and
  // those around it with a hover handler): an exit for each part it left that's still drawn, then an entry for
  // each new one. A key in between: GPUI reads nothing as hovered at the next paint (input modality), moveTo([]).
  w.pointer = new Set();
  w.moveTo = async (ids = []) => {
    const t = w.tree(), on = new Set(ids), drawn = id => { const n = w.byId(id, t); return n && n.handlers.on_hover ? n : null; };
    for (const id of [...w.pointer]) if (!on.has(id)) { w.pointer.delete(id); const n = drawn(id); if (n) w.fire(n, "on_hover", false); }
    for (const id of ids) if (!w.pointer.has(id)) { const n = drawn(id); if (!n) throw new Error(`nothing drawn with id ${id} and a hover handler`); w.pointer.add(id); w.fire(n, "on_hover", true); }
    return w.frame();
  };
  w.press = async id => { const n = w.byId(id); if (!n) throw new Error(`nothing drawn with id ${id}`); w.bubble(n, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} }); return w.frame(); };
  w.click = async (id, count = 1, modifiers = {}) => {
    const t = w.tree(), n = w.byId(id, t);
    if (!n) throw new Error(`nothing drawn with id ${id}`);
    w.bubble(n, "on_mouse_down:left", { button: "left", click_count: count, position: { x: 0, y: 0 }, modifiers }, t);
    w.bubble(n, "on_click", { click_count: count, modifiers }, t);
    return w.frame();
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
  w.resize = async (width, height) => {
    const t = w.tree(), r = t.root;
    w.fire(r, "on_size_change", { width, height });
    await w.frame();
    const m = w.monitor(), z = h.zoom ?? 1, L = mod.look;
    const mapW = m.form === "pane" ? width / z - 2 * L.PANE_EDGE : width / z - m.inspW() - 2 * L.EDGE - L.GAP;
    w.fire(w.byId("comet-map"), "on_size_change", { width: mapW * z, height });
    return w.frame();
  };
  // The newest command loop of the monitor's copy gets COMMAND (as Herdr's nextCommand).
  w.command = async c => { const list = h.commandWaiters.splice(0); for (const x of list) x.r(c); return w.frame(); };
  if (start) {
    w.open();
    await w.frame();
    await w.resize(...size);
    // A moment on: the monitor has taken the keyboard (its claim timers).
    if (claim) await S.advance(200);
    await w.frame();
  }
  return w;
}

// The text an element shows (its strings, its children's too).
export const text = n => !n ? "" : typeof n === "string" ? n : (n.kidsResolved ?? n.kids).map(text).join("");
export const op = (n, name) => n?.ops.find(o => o[0] === name) ?? null;
export const opv = (n, name) => op(n, name)?.[1];
export const has = (n, name) => Boolean(op(n, name));
export { S };
