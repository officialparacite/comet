// A strict stand-in for Herdr's modules (gpui-kit, gpui-base, herdr) that
// comet's mod runs in for its checks (verify.mjs). It refuses what Herdr
// refuses, as far as a test can know it:
// - a builder method gpui-kit.d.ts doesn't declare (the runtime has no such
//   name), and arguments of the wrong kind (a color that isn't #hex, a length
//   that isn't a finite number or "N%"/"Npx"/"Nrem", a corner in %, a
//   motion on a property that can't move, an opacity outside 0..1);
// - an element used twice; an entity mounted twice in one description;
// - (OP1) an opacity set on a paint_path element, or a motion of its opacity: Herdr paints a path with its
//   Background's own factor alone, so it never shows (refused(): verify.mjs's next PASS line fails on it);
// - ((FIX-2Cb, REV-CAP-2Cm's Nit 3) a pane.close of a comet pane that Herdr turns into its "Close space?" (h.herdrTabs,
//   on in every host: panesCommand), unless the check expects it (h.closeSpaceOk): refused() and h.errors, so the next
//   PASS line and the world's noErrors fail on it, as RAM's verify fails a PASS line after one;
// - in render: cx.notify(), cx.new(), cx.focus_handle(), a focus(), a
//   set_props(), ScrollHandle.new() (Herdr: "not allowed during render");
// - a cx used after its call ended ("cx is no longer valid");
// - run() of a Herdr command with an argument it doesn't take, an id that
//   isn't a string, or a missing required one (Herdr's validate_args);
// - a call spread over more than 65,535 arguments (Herdr's QuickJS);
// - an exec timeout that isn't a positive number of ms (Herdr's exec_limit);
// and its host calls fail with Herdr's words, its prefix included (v0.1.21 host_modules.rs: "`herdr.exec`: "):
// an exec past its timeout ("<program> took longer than N s and was stopped": the timeout is kept on the
// fake clock, 30 s unless given, 10 min at most), a program that isn't there ("cannot run <program>: No
// such file or directory (os error 2)"), run()'s refusals;
// and it notes what GPUI would do quietly: a hover light or a hover handler
// on an element with no id, two hover handlers on one element (GPUI keeps one).
// Nested views (cx.new) are views of their own: rebuilt when their entity's
// set_props runs or a handler or task of theirs calls cx.notify(). ((RENDERCUT-2Cc,
// REV-RENDERCUT-2C's issue 2) init's cx is ambient, as Herdr's (mod.rs __async_cx,
// ContextBinding::Ambient): its bare notify() redraws the view whose call is running
// (h.curView, as Herdr's scope stack: a handler's, a render's, a task's or timer's
// owner's), not the view it was made for; cx.notify(entity) redraws that entity.) ((RENDERCUT-2Cd,
// REV-RENDERCUT-2Cb's issue 1) cx.notify(entity) and set_props refuse an entity of another copy
// than the call's, as Herdr's copy rule does (COPY_RULE; STUB_PROVENANCE=0 for none).) Timers and
// cx.sleep run on a fake clock the test moves (host.advance).
// Herdr's QuickJS has no Intl, so a number's toLocaleString gives its plain
// digits ((2341).toLocaleString("en-US") is "2341" there): so it is here.
// Everything lives on globalThis.__cometHost (made by newHost()).
import { statSync, readFileSync, writeFileSync, mkdirSync, renameSync } from "node:fs";
import { dirname } from "node:path";
// ((CRASH3, the crash-fix2 review's L6) The copy each task's continuations belong to, as Herdr knows it: an exec made after an
// await is that copy's, so a closed copy's pending exec never settles (Herdr drops it), whichever copy ran last.)
import { AsyncLocalStorage } from "node:async_hooks";
const TASK = new AsyncLocalStorage();
const H = () => globalThis.__cometHost;
// A host call's failure as Herdr words it: "`herdr.FN`: WORDS" (v0.1.21 crates/herdr-shell/src/engine/quickjs/host_modules.rs 148, 157, 358).
export const hostError = (fn, words) => new Error(`\`herdr.${fn}\`: ${words}`);
delete globalThis.Intl;
Object.defineProperty(Number.prototype, "toLocaleString", { value: function () { return String(Number(this)); }, writable: true, configurable: true });

// ---------------------------------------------------------------- elements

const HEX = /^#[0-9a-fA-F]{3,4}$|^#[0-9a-fA-F]{6}$|^#[0-9a-fA-F]{8}$/;
const LEN_STR = /^-?\d+(\.\d+)?(px|rem|%)$/, ABS_STR = /^-?\d+(\.\d+)?(px|rem)$/;
const MOTION = new Set(["opacity", "width", "height", "left", "top"]);
const BUTTONS = new Set(["left", "right", "middle", "back", "forward"]);
const fin = v => typeof v === "number" && Number.isFinite(v);
const COLORS = new Set(["bg", "text_color", "border_color", "text_bg"]);
const LENGTHS = new Set(["w", "h", "size", "left", "top", "right", "bottom", "min_w", "min_h", "max_w", "max_h", "inset", "m", "mt", "mb", "ml", "mr", "mx", "my",
  "max_size", "min_size", "flex_basis"]);
const DEFINITE = new Set(["p", "px", "py", "pl", "pr", "pt", "pb", "gap", "gap_x", "gap_y"]);
const ABSOLUTE = new Set(["rounded", "rounded_t", "rounded_b", "rounded_l", "rounded_r", "rounded_tl", "rounded_tr", "rounded_bl", "rounded_br",
  "border", "border_t", "border_b", "border_l", "border_r", "border_x", "border_y", "text_size"]);
function check(kind, key, args) {
  const bad = why => { throw new TypeError(`${kind}.${key}(${args.map(a => JSON.stringify(a)).join(", ")}): ${why} (Herdr refuses it)`); };
  if (COLORS.has(key) && !(typeof args[0] === "string" && HEX.test(args[0]))) bad("not a #hex color");
  if (LENGTHS.has(key) && !(fin(args[0]) || args[0] === "auto" || (typeof args[0] === "string" && LEN_STR.test(args[0])))) bad("not a length");
  if (DEFINITE.has(key) && !(fin(args[0]) || (typeof args[0] === "string" && LEN_STR.test(args[0])))) bad("not a definite length");
  if (ABSOLUTE.has(key) && !(fin(args[0]) || (typeof args[0] === "string" && ABS_STR.test(args[0])))) bad("not an absolute length");
  if (key === "opacity" && !(fin(args[0]) && args[0] >= 0 && args[0] <= 1)) bad("an opacity is 0 to 1");
  if (key === "font_weight" && !(fin(args[0]) && args[0] >= 100 && args[0] <= 900)) bad("a weight is 100 to 900");
  if (key === "line_height" && !(fin(args[0]) || (typeof args[0] === "string" && LEN_STR.test(args[0])))) bad("not a line height");
  if (key === "flex_grow" || key === "flex_shrink") { if (!fin(args[0])) bad("not a number"); }
  if (key === "id" && !(typeof args[0] === "string" && args[0].length)) bad("an id is a non-empty string");
  if (key === "key_context" && typeof args[0] !== "string") bad("not a context name");
  if ((key === "spring" || key === "transition" || key === "loop") && !MOTION.has(args[0])) bad("that property can't move");
  if (key === "spring" && args[1] !== undefined && (typeof args[1] !== "object" || Object.values(args[1]).some(v => !fin(v)))) bad("a spring's policy is numbers");
  if (key === "transition" && !(fin(args[1]) || (args[1] && fin(args[1].duration)))) bad("a transition needs ms or {duration}");
  if (key === "loop" && !(args[1] && fin(args[1].from) && fin(args[1].to))) bad("a loop needs {from, to}");
  if ((key === "on_mouse_down" || key === "on_mouse_up" || key === "on_window_mouse_up") && !BUTTONS.has(args[0])) bad("no such mouse button");
  if (key.startsWith("on_") && typeof args.at(-1) !== "function") bad("a handler is a function");
}

class Node {
  constructor(kind) {
    const h = H();
    this.kind = kind; this.ops = []; this.kids = []; this.handlers = {}; this.used = false;
    this.owner = h.rendering ?? null;
    (h.made ??= { n: 0 }).n++;
  }
}
const FIELDS = new Set(["kind", "ops", "kids", "handlers", "used", "owner", "node"]);
function element(kind) {
  const o = new Node(kind);
  const p = new Proxy(o, {
    get(t, key) {
      if (key === "node") return t;
      if (typeof key === "symbol" || key === "then" || key === "toJSON" || key === "__entity" || key === "__path") return undefined;
      if (FIELDS.has(key)) return t[key];
      const h = H();
      if (!h.methods.has(key)) throw new TypeError(`${kind}.${key}() isn't a builder method gpui-kit.d.ts declares (Herdr has no such name)`);
      return (...args) => {
        check(kind, key, args);
        // ((OP1) An opacity on a path, or its motion: Herdr never paints it (REFUSED). Kept in the tree as given.)
        if (kind === "path" && (key === "opacity" || PATH_MOTION.has(key) && args[0] === "opacity"))
          REFUSED.push(`path.${key}(${args.map(a => typeof a === "function" ? "fn" : JSON.stringify(a)).join(", ")}): Herdr never paints an opacity set on a paint_path element (v0.1.21 path.rs paints its Background's own factor alone): paint it Background.solid(color).opacity(o)`);
        if (key === "child") adopt(t, args[0]);
        else if (key === "children") { if (args[0] == null || typeof args[0][Symbol.iterator] !== "function") throw new TypeError("children() takes a list"); for (const c of args[0]) adopt(t, c); }
        else if (key === "when") { if (args[0]) { const r = args[1](p); if (r?.node !== t) throw new TypeError("when()'s branch must return the element"); } }
        else if (key === "map") return args[0](p);
        else if (key === "hover" || key === "active" || key === "focus") { t.ops.push([key]); args[0](element("style")); }
        else if (key.startsWith("on_")) {
          const name = key + (typeof args[0] === "string" ? ":" + args[0] : "");
          if (name === "on_hover" && t.handlers[name]) (h.twoHovers ??= []).push(idOf(t) ?? kind);
          t.handlers[name] = { fn: args.at(-1), owner: h.rendering ?? null };
        } else t.ops.push([key, ...args]);
        if (key === "tooltip") (h.tooltips ??= []).push(idOf(t) ?? kind);
        return p;
      };
    },
  });
  return p;
}
function adopt(t, c) {
  if (c === null || c === undefined) throw new TypeError("a child can't be null");
  if (typeof c === "string" || typeof c === "number" || typeof c === "boolean") { t.kids.push(String(c)); return; }
  if (c.__entity) {
    if (c.mounted === H().drawSerial) throw new TypeError("an entity can appear once per parent description (Herdr refuses a second mount)");
    t.kids.push(c);
    return;
  }
  const n = c.node;
  if (!(n instanceof Node)) throw new TypeError("not an element");
  if (n.used) throw new TypeError("an element used twice (it belongs to one place: Herdr throws)");
  n.used = true;
  t.kids.push(n);
}
export const idOf = n => n.ops.find(o => o[0] === "id")?.[1] ?? null;

export class View { constructor(_props) {} }
export const div = () => element("div");
export const h_flex = () => element("h_flex");
export const v_flex = () => element("v_flex");
export const svg = path => { if (typeof path !== "string") throw new TypeError("svg() takes a path"); (H().assets ??= new Set()).add(path); const e = element("svg"); e.node.ops.push(["src", path]); return e; };
export const image = path => { (H().assets ??= new Set()).add(path); const e = element("image"); e.node.ops.push(["src", path]); return e; };

// Paths: every call is a native call in Herdr (counted).
class PathB {
  constructor(kind, w) { this.kind = kind; this.w = w; this.calls = []; }
  op(name, ...v) {
    for (const x of v) if (!(fin(x) || (typeof x === "string" && /^-?\d+(\.\d+)?%$/.test(x)))) throw new TypeError(`PathBuilder.${name}: ${JSON.stringify(x)} isn't a coordinate`);
    H().pathCalls = (H().pathCalls ?? 0) + 1;
    this.calls.push([name, ...v]);
    return this;
  }
  move_to(x, y) { return this.op("move_to", x, y); }
  line_to(x, y) { return this.op("line_to", x, y); }
  curve_to(x, y, cx, cy) { return this.op("curve_to", x, y, cx, cy); }
  cubic_bezier_to(x, y, ax, ay, bx, by) { return this.op("cubic_bezier_to", x, y, ax, ay, bx, by); }
  add_polygon(points, closed) {
    const coord = x => fin(x) || (typeof x === "string" && /^-?\d+(\.\d+)?%$/.test(x));
    if (!Array.isArray(points) || !points.every(pt => Array.isArray(pt) && pt.length === 2 && pt.every(coord))) throw new TypeError("PathBuilder.add_polygon takes [[x, y], ...] coordinates");
    H().pathCalls = (H().pathCalls ?? 0) + 1;
    this.calls.push(["add_polygon", points.map(pt => [...pt]), Boolean(closed)]);
    return this;
  }
  arc_to(rx, ry, rot, large, sweep, x, y) { H().pathCalls++; this.calls.push(["arc_to", rx, ry, rot, large, sweep, x, y]); return this; }
  close() { H().pathCalls++; this.calls.push(["close"]); return this; }
  dash_array(v) {
    if (!Array.isArray(v) || !v.every(x => fin(x) && x >= 0)) throw new TypeError("dash_array takes numbers");
    if (this.kind !== "stroke") throw new TypeError("dashes are for strokes");
    H().pathCalls++; this.dash = v; return this;
  }
  build() { H().pathCalls++; return Object.freeze({ __path: true, kind: this.kind, w: this.w, dash: this.dash ?? null, calls: this.calls }); }
}
export const PathBuilder = { fill: () => new PathB("fill"), stroke: w => { if (!fin(w) || w <= 0) throw new TypeError("stroke width"); return new PathB("stroke", w); } };
// Backgrounds a path can be painted with (gpui-kit.d.ts Background): a color, or a two-stop linear gradient; each with
// its own opacity factor `o` (Background.opacity(f): a new one, f finite and not negative, as Herdr's mod.rs
// finiteNonNegative; 1 at first) and color space, as Herdr's own are (frozen, made anew by each call).
const stopOk = s => (typeof s === "string" && HEX.test(s)) || (s?.__stop && HEX.test(s.color) && fin(s.pct) && s.pct >= 0 && s.pct <= 100);
const paintOf = (fields, o = 1, space = "srgb") => Object.freeze({ __bg: true, ...fields, o, space,
  opacity(f) {
    if (!(fin(f) && f >= 0)) throw new TypeError(`Background.opacity(${JSON.stringify(f)}): background opacity must be a finite non-negative number (Herdr refuses it)`);
    return paintOf(fields, f, space);
  },
  color_space(s) {
    s = String(s).toLowerCase();
    if (s !== "srgb" && s !== "oklab") throw new TypeError("background color_space must be srgb or oklab (Herdr refuses it)");
    return paintOf(fields, o, s);
  },
});
export const Background = {
  solid(color) { if (!(typeof color === "string" && HEX.test(color))) throw new TypeError("Background.solid takes a #hex color"); return paintOf({ kind: "solid", color }); },
  stop(color, pct) { if (!(typeof color === "string" && HEX.test(color)) || !fin(pct)) throw new TypeError("Background.stop(color, percentage)"); return Object.freeze({ __stop: true, color, pct }); },
  linear_gradient(angle, from, to) {
    if (!fin(angle) || !stopOk(from) || !stopOk(to)) throw new TypeError("Background.linear_gradient(angle, from, to): an angle in degrees and two colors or stops");
    return paintOf({ kind: "linear", angle, from, to });
  },
};
// (OP1) What Herdr ignores on a path, refused: an opacity set on a paint_path element, or a motion of its opacity.
// Herdr paints a path with its Background's own factor alone (v0.1.21 path.rs NativePath::paint), and the element's
// style, where .opacity() and an opacity motion land (materialize.rs), only lays it out, so the path shows at full
// brightness whatever it says. Kept for the run (a check may open another world before its PASS line): verify.mjs's
// pass() fails on the first one. A path's brightness goes in its paint: Background.solid(color).opacity(o).
const REFUSED = [];
export const refused = () => REFUSED;
const PATH_MOTION = new Set(["transition", "spring", "loop"]);
globalThis.window = {
  // A path element's op: ["path", PATH, its color (a gradient: its Background), its paint (a Background: a color given
  // is a solid one at full, as Herdr's asBackground makes it)]. (harness.mjs opv(n, "opacity") of a path: its paint's.)
  paint_path(path, color) {
    if (!path?.__path) throw new TypeError("paint_path takes a built Path");
    if (!(typeof color === "string" && HEX.test(color)) && !color?.__bg) throw new TypeError("paint_path's background isn't a color or a Background");
    const paint = typeof color === "string" ? paintOf({ kind: "solid", color }) : color;
    const e = element("path");
    e.node.ops.push(["path", path, paint.kind === "solid" ? paint.color : paint, paint]);
    return e;
  },
};

// ---------------------------------------------------------------- views, contexts, phases

const inRender = what => new Error(`${what} is not allowed during the render phase (Herdr)`);
// A cx for one call of VIEW's (PHASE: "event", "render", "task"); stale after
// it unless LASTING (an AsyncContext: init's, a task's, a timer's). ((RENDERCUT-2Cc)
// AMBIENT (init's): a bare notify() redraws the view running now (h.curView), as
// Herdr's scope::current_view(), none outside every call.)
// ((RENDERCUT-2Cc) COMET_STUB_INIT=bound: init's cx bound to its view as before (to tell a check that leaned on that binding).)
const INIT_AMBIENT = process.env.COMET_STUB_INIT !== "bound";
// ((RENDERCUT-2Cd, REV-RENDERCUT-2Cb's issue 1) Herdr's copy rule: each copy of the mod (the window's, each docked pane's) is
// an application generation of its own (mod.rs:2353, :2371), an entity is its maker's (cx.new: mod.rs:2672-2673), a call
// runs in the generation of its scope (a timer's or task's: the scope that started it, scheduler.rs:934), and
// cx.notify(entity) and set_props refuse an entity of another ("cx.notify(entity) expects a live Entity from the current
// application", mod.rs:2775-2780; set_props "this Entity has been released and can no longer be updated", :2720-2730; the
// test, NestedViewProvenance::is_current, :986-1001). Here a call's copy is h.copy (a handler's, a render's, a timer's or a
// task's view's); outside every call (a continuation after an await, a check's own code) no rule: Herdr's continuation runs
// in the scope that drains it (scheduler.rs:146), which the stub doesn't model. Each refusal is kept (copyRefused()) and
// said on stderr as the process ends, so one that comet's code catches still shows. STUB_PROVENANCE=0: no rule (to tell a
// check that leaned on its absence).)
export const COPY_RULE = process.env.STUB_PROVENANCE !== "0";
// ((SHARE-2C, from REV-RENDERCUT-2Cc's probe rev-rendercut2cc/xsettle) Herdr's settle model, on by default (STUB_SETTLE=0:
// off, as before): a host task's settle (an exec's answer, a sleep's end, an exec's time-out, a copy's close) runs in the
// scope of the task's maker (its copy and view, taken at the call as Herdr's TaskState::new does), and the continuations it
// frees run in that scope till the next macrotask (Herdr's resume drains every queued job inside it: scheduler.rs:822-859,
// "a promise settled by another view resumes the task inside that view's call", mod.rs:9776-9778); a task, a sleep or a
// timer made from such a continuation takes that scope's copy and view (owner_from_options' default,
// current_application_generation). So a continuation one copy's settle frees runs the copy rule (COPY_RULE) as that copy:
// cx.notify(entity) and set_props of another copy's entity are refused there, as Herdr refuses them.)
export const SETTLE = process.env.STUB_SETTLE !== "0";
let scopeTok = 0;
export const settleNow = () => H().settleScope ?? null;
const curScope = view => { const h = H(); if (h.copy) return { copy: h.copy, view: h.curView ?? view }; if (SETTLE && h.settleScope) return h.settleScope; return { copy: TASK.getStore() ?? null, view }; };
function inScope(sc, fn) {
  const h = H();
  if (!SETTLE || !sc?.copy) return fn();
  const tok = ++scopeTok;
  h.settleScope = sc;
  try { return fn(); } finally { setImmediate(() => { if (scopeTok === tok) h.settleScope = null; }); }
}
const COPY_REFUSED = [];
export const copyRefused = () => COPY_REFUSED;
const copyRefuse = (kind, view, cc = null) => {
  const h = H(), name = String(view?.constructor?.name ?? "?");
  COPY_REFUSED.push({ kind, view: name, of: copyOf(view)?.id ?? null, by: (cc ?? h.copy)?.id ?? null, inCall: Boolean(h.copy), stack: String(new Error().stack).split("\n").slice(2, 14).map(l => l.trim().replace(/^at /, "").replace(/ \(.*$/, "")).join(" < ") });
  return new TypeError(kind === "notify" ? "cx.notify(entity) expects a live Entity from the current application" : "this Entity has been released and can no longer be updated");
};
process.on("exit", () => {
  if (!COPY_REFUSED.length) return;
  const f = COPY_REFUSED[0];
  process.stderr.write(`stub: ${COPY_REFUSED.length} call(s) refused by Herdr's copy rule (first: ${f.kind} of a ${f.view} of ${f.of} from ${f.by})\n`);
});
function makeCx(view, phase, lasting = false, ambient = false) {
  const h = H();
  let live = true;
  const ok = () => { if (!live && !lasting) throw new Error("cx is no longer valid: it was captured during an earlier call and used later (Herdr)"); if (view && h.dead?.has(view)) throw new Error("this copy is closed"); };
  const cx = {
    notify(target) {
      ok();
      if (h.phase === "render") throw inRender("cx.notify()");
      if (target) { if (!target.__entity || target.released) throw new TypeError("cx.notify(entity) expects a live Entity");
        // ((RENDERCUT-2Cd) Herdr's copy rule (COPY_RULE): an entity of another copy than the call's is refused.)
        { const cc = h.copy ?? (SETTLE ? h.settleScope?.copy : null); if (COPY_RULE && cc && copyOf(target.view) !== cc) throw copyRefuse("notify", target.view, cc); }
        dirty(target.view); }
      else if (ambient) { if (h.curView) dirty(h.curView); }
      else if (view) dirty(view);
    },
    spawn(fn) { ok(); return spawn(SETTLE && !h.copy && h.settleScope ? h.settleScope.view : view, fn); },
    sleep(ms = 0) { ok(); const sc = curScope(view); return new Promise(r => h.timers.push({ at: h.clock + ms, fn: () => r(), view: SETTLE && !h.copy && h.settleScope ? sc.view : view, sc, sleep: true })); },
    timer: {
      after(ms, fn) { ok(); const t = { at: h.clock + Math.max(0, ms), fn, view: SETTLE && !h.copy && h.settleScope ? h.settleScope.view : view, cancelled: false }; h.timers.push(t); return { cancel() { t.cancelled = true; } }; },
      every(ms, fn) { ok(); const t = { at: h.clock + ms, fn, view, every: ms, cancelled: false }; h.timers.push(t); return { cancel() { t.cancelled = true; } }; },
    },
    stop_propagation() { ok(); h.stopped = true; },
    propagate() { ok(); h.stopped = false; },
    phase() { return h.phase ?? "none"; },
    focus_handle() {
      ok();
      if (h.phase === "render") throw inRender("cx.focus_handle()");
      const fh = { focus() { if (h.phase === "render") throw inRender("FocusHandle.focus()"); h.keyboard = fh; (h.focusLog ??= []).push(view); },
        is_focused: () => h.keyboard === fh, release: () => true };
      return fh;
    },
    new(Class, props) {
      ok();
      if (h.phase === "render") throw inRender("cx.new()");
      return mount(Class, props, view);
    },
    // (Part P2) Kept in h.bindings, as Herdr's keymap keeps them (app-wide; the whole list checked first).
    bind_keys(list) {
      ok(); if (h.phase === "render") throw inRender("cx.bind_keys()");
      if (!Array.isArray(list) || list.some(b => typeof b?.keystroke !== "string" || !b.keystroke || typeof b.action !== "string" || !b.action || (b.context !== undefined && typeof b.context !== "string")))
        throw new TypeError("cx.bind_keys(): each binding is {keystroke, action, context?} strings (Herdr refuses the whole list)");
      (h.bindings ??= []).push(...list.map(b => ({ ...b })));
      return list.length;
    },
    read_from_clipboard: () => h.clipboard, write_to_clipboard: t => { h.clipboard = t; },
    open_url: u => { (h.urls ??= []).push(u); },
  };
  return { cx, end: () => { live = false; } };
}
function dirty(view) { const h = H(); h.dirty.add(view); }
function spawn(view, fn) {
  const h = H(), { cx } = makeCx(view, "task", true);
  const run = () => {
    const was = [h.phase, h.copy];
    h.phase = "task"; h.copy = copyOf(view); const cv0 = h.curView; h.curView = view;
    try { const p = TASK.run(copyOf(view), () => fn(cx)); if (p?.then) p.catch(e => h.errors.push(e)); } catch (e) { h.errors.push(e); }
    finally { [h.phase, h.copy] = was; h.curView = cv0; }
  };
  run();
  return { cancel() {} };
}
// A call into VIEW as Herdr makes it (PHASE), with its own cx.
export function call(view, phase, fn, args = [], lasting = false) {
  const h = H(), { cx, end } = makeCx(view, phase, lasting), was = [h.phase, h.copy];
  h.phase = phase; h.copy = copyOf(view); const cv0 = h.curView; h.curView = view;
  try { return TASK.run(copyOf(view), () => fn(...args, cx)); }
  catch (e) { throw e; }
  finally { [h.phase, h.copy] = was; h.curView = cv0; end(); }
}
const copyOf = view => view ? (H().viewCopy.get(view) ?? null) : null;
function mount(Class, props, parent) {
  const h = H();
  if (typeof Class !== "function") throw new TypeError("cx.new takes a View class");
  const v = new Class(props);
  h.viewCopy.set(v, copyOf(parent));
  h.parents.set(v, parent);
  const ent = { __entity: true, view: v, released: false, mounted: -1,
    set_props(p) {
      if (h.phase === "render") throw inRender("Entity.set_props()");
      if (ent.released) throw new TypeError("this Entity has been released and can no longer be updated");
      // ((RENDERCUT-2Cd) Herdr's copy rule (COPY_RULE): an entity of another copy than the call's is refused.)
      { const cc = h.copy ?? (SETTLE ? h.settleScope?.copy : null); if (COPY_RULE && cc && copyOf(v) !== cc) throw copyRefuse("set_props", v, cc); }
      h.setProps.push(v);
      if (typeof v.update === "function") call(v, "event", pp => v.update(pp), [p]);
      dirty(v);
    },
    release() { ent.released = true; return true; } };
  h.entities.set(v, ent);
  dirty(v);
  const { cx } = makeCx(v, "event", true, INIT_AMBIENT), was = [h.phase, h.copy];
  h.phase = "event"; h.copy = copyOf(v); const cv0 = h.curView; h.curView = v;
  try { v.init?.(props, cx); } finally { [h.phase, h.copy] = was; h.curView = cv0; }
  return ent;
}
// A copy of the mod (a layout block or an overlay): its root view, made and initialized as Herdr does. ((CHECKS-2Cg,
// REV-MERGE-2M2g's issue 3) PANE: the mod pane it's in (Herdr ends it when that pane closes: pane.close below; inPane
// for a copy a world opened).)
export function open(Root, props, pane = null) {
  const h = H(), copy = { id: `copy${++h.copySerial}`, props: props ?? {}, pane: pane ?? null };
  const v = new Root(undefined);
  h.viewCopy.set(v, copy);
  h.copies.set(copy.id, { copy, view: v });
  dirty(v);
  // ((FIX-2Co) Herdr starts a copy only for a shown slot (syncCopies' comment): one whose slot isn't shown now waits, its view
  // made and its init not run, until a sync finds it shown. The layout shown first noted, so a switch after it is one.)
  if (rulesOn(h)) {
    const L = h.shared.get("layout");
    if (typeof L === "string" && L && typeof h.layoutWas !== "string") h.layoutWas = L;
    if (!slotShown(h, copy)) { copy.waiting = { at: h.clock }; (h.waiting ??= []).push({ copy, view: v }); return v; }
  }
  const { cx } = makeCx(v, "event", true, INIT_AMBIENT), was = [h.phase, h.copy];
  h.phase = "event"; h.copy = copy; const cv0 = h.curView; h.curView = v;
  // Herdr gives init no props (read props() there).
  // ((RELOAD-2Cc) An init that throws: Herdr releases the new generation (engine/quickjs/mod.rs instantiate_for_view ->
  // release_application_generation -> cancel_application_tasks), so nothing the init set going runs: its timers, sleeps
  // and pending execs go, as a closed copy's do (closeOnce), with no close().)
  try { v.init?.(undefined, cx); } catch (e) { initFailed(h, copy, v); throw e; } finally { [h.phase, h.copy] = was; h.curView = cv0; }
  return v;
}
function initFailed(h, copy, view) {
  for (const [v, c] of h.viewCopy) if (c === copy) h.dead.add(v);
  h.dead.add(view);
  h.deadCopies.add(copy);
  h.timers = h.timers.filter(t => !h.dead.has(t.view) && !h.deadCopies.has(t.copy));
  for (const w of h.core?.waiting ?? []) if (h.dead.has(w.view) || h.deadCopies.has(w.view)) w.drop = true;
}
// ((CHECKS-2Cg) Copy VIEW is the one in mod pane PANE (a copy a world opened itself: open()'s PANE after the fact).)
export function inPane(view, pane) { const c = H().viewCopy.get(view); if (c) c.pane = pane ?? null; }
// ((FIX-2Co) A pane's copy as Herdr has one that started while he looked at its tab and that went on running after he left it
// (Herdr starts a copy as its slot is first shown and keeps it while its pane lives: syncCopies' comment): ROOT's copy with
// PROPS (in mod pane PANE) opened while its tab is shown (its space the active one, that tab its active tab, no other pane of
// it zoomed, a layout with tabs), its first frame drawn, then Herdr's spaces, panes and layout as they were, no switch made of
// it. For a check whose copy sits where Herdr isn't drawing it now but has run there (open() alone starts it only once its
// tab is shown). A copy whose pane Herdr doesn't list, or with the rule off, opens as open() opens it.)
export function openSeen(Root, props, pane = null) {
  const h = H(), copy = { props: props ?? {}, pane: pane ?? null };
  if (!rulesOn(h)) return open(Root, props, pane);
  const paneForm = (typeof copy.props.dock === "string" && copy.props.dock) || (typeof copy.props.space === "string" && copy.props.space) || copy.pane;
  if (!paneForm) throw new TypeError("openSeen: comet's layout's copy lives only while comet's layout is shown (a switch ends it): open() it in that layout");
  const P = drawPaneOf(h, copy), info = P ? (h.panes ?? []).find(p => p.pane === P) : null;
  const sp = info ? (h.spaces ?? []).find(s => (s.tabs ?? []).some(t => t.id === info.tab)) : null;
  if (!info || !sp) return open(Root, props, pane);
  const keep = { spaces: h.spaces, panes: h.panes, layout: h.shared.has("layout") ? h.shared.get("layout") : undefined, was: h.layoutWas };
  h.spaces = (h.spaces ?? []).map(s => s === sp ? { ...s, active: true, tabs: s.tabs.map(t => ({ ...t, active: t.id === info.tab })) } : { ...s, active: false });
  h.panes = (h.panes ?? []).map(p => p.tab === info.tab && p.pane !== P && p.zoomed === true ? { ...p, zoomed: false } : p);
  if (typeof keep.layout === "string" && NO_TABS.has(keep.layout)) { h.shared.set("layout", "ram"); h.layoutWas = "ram"; }
  let v;
  try { v = open(Root, props, pane); draw(v); }
  finally {
    h.spaces = keep.spaces; h.panes = keep.panes;
    if (keep.layout === undefined) h.shared.delete("layout"); else h.shared.set("layout", keep.layout);
    h.layoutWas = keep.was;
  }
  return v;
}
// ((FIX-2Co) A frame of VIEW's copy as Herdr draws it while he looks at its tab (its space the active one, that tab its active
// tab, no other pane of it zoomed, a layout with tabs), then Herdr's spaces, panes and layout as they were (no switch made of
// it): what a check reads of a copy where he'd see it (Herdr draws no copy in a tab it isn't showing: drawnNow). The list
// draw() returns. A copy with no pane of its own, or one Herdr doesn't list: draw() as it is.)
export function drawAt(view) {
  const h = H(), copy = h.viewCopy.get(view);
  if (!copy || !rulesOn(h)) return draw(view);
  const P = drawPaneOf(h, copy), info = P ? (h.panes ?? []).find(p => p.pane === P) : null;
  const sp = info ? (h.spaces ?? []).find(s => (s.tabs ?? []).some(t => t.id === info.tab)) : null;
  if (!info || !sp) return draw(view);
  const keep = { spaces: h.spaces, panes: h.panes, layout: h.shared.has("layout") ? h.shared.get("layout") : undefined, was: h.layoutWas };
  h.spaces = (h.spaces ?? []).map(s => s === sp ? { ...s, active: true, tabs: s.tabs.map(t => ({ ...t, active: t.id === info.tab })) } : { ...s, active: false });
  h.panes = (h.panes ?? []).map(p => p.tab === info.tab && p.pane !== P && p.zoomed === true ? { ...p, zoomed: false } : p);
  if (typeof keep.layout === "string" && NO_TABS.has(keep.layout)) { h.shared.set("layout", "ram"); h.layoutWas = "ram"; }
  try { return draw(view); }
  finally {
    h.spaces = keep.spaces; h.panes = keep.panes;
    if (keep.layout === undefined) h.shared.delete("layout"); else h.shared.set("layout", keep.layout);
    h.layoutWas = keep.was;
  }
}
// ((CHECKS-2Cg) The copy in mod pane P (Herdr ends it with its pane): the one opened in it (open()'s PANE, inPane), else
// one opened with the pane's own props (a pane the stub made, pane.split or tab.new, or one a check lists with props:
// Herdr hands a mod pane's props to its copy), else none known (the pane goes alone, as before).
function copyIn(h, p) {
  const live = [...h.copies.values()].filter(c => !h.deadCopies.has(c.copy) && !h.dead.has(c.view));
  const mine = live.find(c => c.copy.pane === p.pane);
  if (mine) return mine.view;
  if (!p.mod || p.props == null) return null;
  const key = JSON.stringify(p.props);
  return live.find(c => c.copy.pane == null && JSON.stringify(c.copy.props) === key)?.view ?? null;
}
// Closing a copy (a layout switch drops it): close() with its 250 ms, then nothing of it runs.
// ((MERGE-2M) A copy closes once: a second closeCopy while the first is still going (a check's close not awaited, then
// world() closing the world before) waits on the first. Since crash-fix4's stub a closed copy's execs never settle, so a
// second close() run after the first finished waited for ever on its own exec (show.mjs 1 hung at its world()).)
export function closeCopy(view) {
  const h = H(), going = (h.closing ??= new Map());
  if (going.has(view)) return going.get(view);
  // ((CHECKS-2Cg) Herdr closes a copy once: one closed already (its pane's close ended it, below) runs no close() again.)
  if (h.dead.has(view)) return Promise.resolve();
  // ((FIX-2Co) A copy never started (its slot never shown: open()) is nothing to Herdr: it goes, no close() run.)
  const wc = h.viewCopy.get(view);
  if (wc?.waiting) { wc.waiting = null; h.waiting = (h.waiting ?? []).filter(e => e.view !== view); h.dead.add(view); h.deadCopies.add(wc); return Promise.resolve(); }
  // ((MERGE-2M2i) Closing from here on, its own close() included: Herdr's remove_copy takes the copy out of the copies
  // refresh_mods walks before runtime.close runs it, so no shared change (its close()'s own writes too) draws it again.)
  (h.closingViews ??= new Set()).add(view);
  const q = closeOnce(h, view).finally(() => going.delete(view));
  going.set(view, q);
  return q;
}
// ((FIX-2Cc, REV-MERGE-2M2j's Nit 3) Herdr gives a closing copy CLOSE_MS from its close's start (v0.1.21 window.rs
// remove_copy: runtime.close with a 250 ms deadline), then lets it go whatever its close() still awaits, dropping its
// later completions: here the copy let go at CLOSE_MS of the stub's clock as when its close() settles (closeOnce), and a
// close() still waiting then is an error (h.closeCut names the view): what it would do after its await never runs in
// Herdr, so comet's close() must settle within it (MEM-2C3c: in its own turn). Before, the stub waited for close()
// however long it took, so a close() that awaited past 250 ms passed every suite.)
export const CLOSE_MS = 250;
async function closeOnce(h, view) {
  // ((SHARE-2C, the settle model) Herdr runs close in a Task scope of the closing copy and drains the jobs it frees there
  // (lifecycle.rs:16-22, :56-76).)
  let over = false, cut = null;
  const deadline = new Promise(r => { cut = r; });
  h.timers.push({ at: h.clock + CLOSE_MS, sleep: true, view: null, copy: null, fn: () => {
    if (over) return;
    (h.closeCut ??= []).push(view);
    h.errors.push(new Error(`close() still waiting ${CLOSE_MS} ms after its close began: Herdr lets the copy go then, and what its close() does after its await never runs (window.rs remove_copy)`));
    cut();
  } });
  const p = inScope({ copy: h.viewCopy.get(view) ?? null, view }, () => call(view, "event", cx => view.close?.(cx), [], true));
  await Promise.race([p, deadline]);
  over = true;
  const copy = h.viewCopy.get(view);
  for (const [v, c] of h.viewCopy) if (c === copy) h.dead.add(v);
  h.dead.add(view);
  // (Its pending execs go with it: they never settle, and the programs' answers reach nothing.)
  if (copy) h.deadCopies.add(copy);
  h.timers = h.timers.filter(t => !h.dead.has(t.view) && !h.deadCopies.has(t.copy));
  for (const w of h.core?.waiting ?? []) if (h.dead.has(w.view) || h.deadCopies.has(w.view)) w.drop = true;
}
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Herdr's draw rule (h.herdrDraws): a frame renders only the copies it draws. Herdr
// v0.1.21 draws the layout shown (shared "layout", set at each switch: src/window.rs:1235) from its root; its tabs block
// draws the active space's active tab alone, and of that tab what Tab::shown() gives, the zoomed pane alone while one is
// zoomed (src/window.rs:5146); a mod is drawn only through render_slot from those nodes (:5122), hidden children and a
// stack's other children not at all (:5048, :5077); and a copy's script runs only in ScriptView::render, which GPUI calls
// for the views in the frame's element tree (crates/herdr-shell/src/view.rs:288-298). A refresh of a copy off screen (its
// reads changed: refresh_mods_matching, src/window.rs:2105-2121) only marks its view stale (view.rs:159-162). So a frame
// that doesn't draw a copy renders nothing of it: its views stay stale (their trees as last rendered) until a frame draws
// it. Where each copy is, as Herdr knows it (drawnNow): its mod pane (open()'s PANE or inPane; else the pane Herdr lists
// with the copy's own props, as copyIn finds it; else the pane comet's own record names for its dock token, comet.panes,
// which whoever docked it wrote from Herdr's answer: the check's say of where its copy is), else an overlay (a settings
// window: props.role) or comet's own layout's block. A copy is drawn when the window isn't hidden (comet's own reading,
// main.js seenAgain's: Herdr draws nothing while the window is hidden) and: a pane, when the layout shown has a tabs block
// (comet's own layout has none: mod/layouts/comet.json's one block is comet), its tab is the active space's active tab,
// and no other pane of that tab is zoomed; comet's layout's copy, when that layout is the one shown; an overlay, while
// open. What the check doesn't say (no layout named, a pane Herdr's panes() doesn't list, no pane known) can't be judged:
// drawn, as before. Off: newHost({ stubDraws: why }), world({ stubDraws: why }), its reason in words (stubDrawsWhy).)
const NO_TABS = new Set(["comet"]);
// ((POLISH-2Cg) The rule's default for every host made (newHost), a whole suite's (drawsDefault: harness.mjs herdrDrawsAll),
// or every run's with STUB_HERDR_DRAWS=1.) ((FIX-2Co) On by default since its survey with the copy rules (syncCopies): every
// failure left was a check's own setup. STUB_HERDR_DRAWS=0 turns it off in every host (a comparison run); a world off needs its
// reason in words (stubDraws), a suite off too (herdrDrawsAll(false, why)).)
let DRAWS_DEFAULT = process.env.STUB_HERDR_DRAWS !== "0";
export const drawsDefault = on => { DRAWS_DEFAULT = process.env.STUB_HERDR_DRAWS === "0" ? false : Boolean(on) || process.env.STUB_HERDR_DRAWS === "1"; };
// ((POLISH-2Cg) Frames the rule left undrawn in this run, said on stderr at its end with STUB_HERDR_DRAWS_LOG=1 (which checks
// put a copy off screen).)
const UNDRAWN = { n: 0 };
process.on("exit", () => { if (process.env.STUB_HERDR_DRAWS_LOG === "1") process.stderr.write(`stub: ${UNDRAWN.n} frame(s) left undrawn by Herdr's draw rule\n`); });
export function stubDrawsWhy(why) {
  if (why == null || why === false) return null;
  if (typeof why !== "string" || why.trim().split(/\s+/).length < 3) throw new TypeError(`stubDraws: drawing a copy Herdr doesn't draw needs its reason in words (got ${JSON.stringify(why)})`);
  return why;
}
// (The pane copy COPY is in, as Herdr knows it (above), pinned once found: a copy never changes panes in Herdr.)
function drawPaneOf(h, copy) {
  if (copy.pane) return copy.pane;
  if (copy.drawPane) return copy.drawPane;
  const list = h.panes ?? [], key = JSON.stringify(copy.props ?? {});
  const mine = list.find(p => p.mod && p.props != null && JSON.stringify(p.props) === key);
  if (mine) return (copy.drawPane = mine.pane);
  const tok = copy.props?.dock, rec = typeof tok === "string" && tok ? h.shared.get("comet.panes")?.[tok] : null;
  if (rec && typeof rec.pane === "string" && list.some(p => p.pane === rec.pane)) return (copy.drawPane = rec.pane);
  return null;
}
/** Whether Herdr draws VIEW's copy in a frame now (h.herdrDraws's rule, above); true when the rule is off. ((FIX-2Co) A copy
 *  not started yet (its slot not shown: open()), or closed or closing (closeCopy: a layout switch's, a pane's close), is drawn
 *  in no frame, as Herdr keeps no view of it.) */
export function drawnNow(view, h = H()) {
  if (!h.herdrDraws || h.stubDraws) return true;
  const copy = h.viewCopy.get(view);
  if (!copy) return true;
  if (copy.waiting || h.dead.has(view) || h.deadCopies.has(copy) || h.closingViews?.has(view)) return false;
  if (h.win?.visible === false) return false;
  return slotShown(h, copy);
}
// ((POLISH-2Cg; FIX-2Co) Whether COPY's slot is shown, as Herdr's tree has it, the window aside (drawnNow, above): a pane in
// the shown tab of the active space, no other pane of that tab zoomed, in a layout with a tabs block; comet's layout's
// copy while that layout is the one shown; an overlay while open. What the check doesn't say can't be judged: shown.)
function slotShown(h, copy) {
  const props = copy.props ?? {}, L = h.shared.get("layout"), shownL = typeof L === "string" && L ? L : null;
  if (typeof props.role === "string" && props.role) return true;
  const paneForm = (typeof props.dock === "string" && props.dock) || (typeof props.space === "string" && props.space) || copy.pane;
  if (!paneForm) return shownL === null || shownL === "comet";
  if (shownL !== null && NO_TABS.has(shownL)) return false;
  const P = drawPaneOf(h, copy), list = h.panes ?? [], info = P ? list.find(p => p.pane === P) : null;
  if (!info) return true;
  const sp = (h.spaces ?? []).find(s => s.active), tab = sp?.tabs?.find(t => t.active)?.id ?? null;
  if (info.tab !== tab) return false;
  return !list.some(p => p.tab === info.tab && p.zoomed === true && p.pane !== P);
}
// ((FIX-2Co, REV-POLISH-2Cf's Nit 9) Herdr's copies, as v0.1.21 starts and ends them, with the draw rule (h.herdrDraws, not opted
// out):
// - A copy starts only for a shown slot (window.rs sync: "only shown slots start a copy"; visible() takes the active tab's
//   shown() blocks, the zoomed pane alone while one is zoomed, the layout's own blocks and the overlays, whatever the window:
//   a hidden window starts copies too). So open() of a copy whose slot isn't shown (slotShown) makes its view and runs no init;
//   the copy starts (its init, as open() runs it) at the first sync that finds its slot shown: syncCopies, at every frame, timer
//   and settle (Herdr syncs as its model changes: a tab shown, a zoom ended, a layout switch).
// - A switch to another layout ends every copy of the layout before (window.rs switch_layout -> drop_layout_copies: "Another
//   layout: its mods start fresh"; pane mods and overlays stay): comet's layout's copy closes (closeCopy: its close() with
//   CLOSE_MS) when the layout shown changes from one the check named to another (shared "layout": a check's own write, or
//   comet's layout.switch, which the stub carries out as Herdr does once the check names the layout shown: run(), below).
//   Coming back starts fresh copies: a check opens its new copy itself (it holds the view).
// What the check doesn't say (no layout named) isn't judged: no switch.)
function startCopy(h, copy, v) {
  copy.waiting = null;
  const { cx } = makeCx(v, "event", true, INIT_AMBIENT), was = [h.phase, h.copy];
  h.phase = "event"; h.copy = copy; const cv0 = h.curView; h.curView = v;
  (h.copiesStarted ??= []).push({ copy: copy.id, at: h.clock });
  try { v.init?.(undefined, cx); } catch (e) { initFailed(h, copy, v); throw e; } finally { [h.phase, h.copy] = was; h.curView = cv0; }
}
const rulesOn = h => Boolean(h.herdrDraws && !h.stubDraws);
// (The layout copies Herdr drops at a switch: started, alive, not closing, with no pane and no overlay of their own.)
const layoutCopies = h => [...h.copies.values()].filter(({ copy, view }) => !copy.waiting && !h.dead.has(view) && !h.deadCopies.has(copy) && !h.closingViews?.has(view)
  && !(typeof copy.props?.role === "string" && copy.props.role) && !((typeof copy.props?.dock === "string" && copy.props.dock) || (typeof copy.props?.space === "string" && copy.props.space) || copy.pane));
export function syncCopies(h = H()) {
  if (!h || !rulesOn(h)) return;
  const L = h.shared.get("layout"), named = typeof L === "string" && L ? L : null;
  if (named !== null && typeof h.layoutWas === "string" && named !== h.layoutWas) {
    for (const { view } of layoutCopies(h)) { (h.layoutDropped ??= []).push({ copy: h.viewCopy.get(view)?.id ?? null, from: h.layoutWas, to: named, at: h.clock }); closeCopy(view); }
  }
  if (named !== null) h.layoutWas = named;
  if (!h.waiting?.length) return;
  for (const e of [...h.waiting]) {
    if (h.deadCopies.has(e.copy) || h.dead.has(e.view)) { h.waiting.splice(h.waiting.indexOf(e), 1); continue; }
    if (!slotShown(h, e.copy)) continue;
    h.waiting.splice(h.waiting.indexOf(e), 1);
    startCopy(h, e.copy, e.view);
  }
}
// ((FIX-2Co) comet's layout.switch {name}, carried out as Herdr does (window.rs switch_layout) once the check names the layout
// shown (shared "layout"): a name Herdr has (layouts()) other than the one shown drops the layout's copies first
// (drop_layout_copies), then shows it (load_layout: the shared "layout" written, every copy's root drawn again).)
function layoutSwitch(h, name) {
  const L = h.shared.get("layout"), names = h.layoutNames ?? ["main", "ram", "comet"];
  if (!rulesOn(h) || typeof L !== "string" || !L || typeof name !== "string" || !names.includes(name) || name === L) return;
  for (const { view } of layoutCopies(h)) { (h.layoutDropped ??= []).push({ copy: h.viewCopy.get(view)?.id ?? null, from: L, to: name, at: h.clock }); closeCopy(view); }
  h.layoutWas = name;
  const was = [h.phase];
  h.phase = "event";
  try { setShared("layout", name); } finally { [h.phase] = was; }
  h.events.push(`layout ${name}`);
}
// A frame: every view whose description is stale is rendered again (in the render phase, its own cx). ((POLISH-2Cg) Unless
// Herdr's draw rule says it doesn't draw ROOT's copy now (drawnNow): nothing rendered, its views left stale; the list
// returned says so (drawn false), and h.undrawn counts such frames.) ((FIX-2Co, REV-POLISH-2Cf's Nit 9) And whether the window is
// hidden then (hidden true): GPUI draws no frame of a hidden window at all (vendor/gpui-pre/src/platform.rs: "will not request
// frames for it"), so every element keeps its state from the last frame drawn (Frame::finish runs only in a draw), where a
// frame drawn without this copy (another tab, a layout, a zoomed neighbour) lets its elements' states go: shown.mjs.)
export function draw(root) {
  const h = H();
  h.drawSerial++;
  // ((FIX-2Co) Herdr's sync before the frame: copies started for slots shown now, the layout's dropped at a switch.)
  syncCopies(h);
  const rendered = [];
  if (!drawnNow(root, h)) { h.undrawn = (h.undrawn ?? 0) + 1; UNDRAWN.n++; rendered.drawn = false; rendered.hidden = h.win?.visible === false; return rendered; }
  rendered.drawn = true;
  const render = v => {
    const was = [h.phase, h.copy, h.rendering];
    const { cx, end } = makeCx(v, "render");
    h.phase = "render"; h.copy = copyOf(v); h.rendering = v; const cv0 = h.curView; h.curView = v;
    try {
      const out = v.render(cx);
      h.trees.set(v, typeof out === "string" ? out : out?.__entity ? out : out?.node ?? out);
    } finally { [h.phase, h.copy, h.rendering] = was; h.curView = cv0; end(); }
    h.renders.set(v, (h.renders.get(v) ?? 0) + 1);
    rendered.push(v);
    h.dirty.delete(v);
  };
  const walk = v => {
    if (h.dirty.has(v) || !h.trees.has(v)) render(v);
    const seen = new Set();
    const go = n => {
      if (!n || typeof n === "string") return;
      if (n.__entity) {
        if (seen.has(n)) throw new TypeError("an entity mounted twice in one description");
        seen.add(n);
        n.mounted = h.drawSerial;
        walk(n.view);
        return;
      }
      for (const k of n.kids) go(k);
    };
    go(h.trees.get(v));
  };
  walk(root);
  return rendered;
}
// The whole tree as drawn now, nested views resolved: [node, parent] pairs for lookups.
export function tree(root) {
  const h = H(), out = { root: null, parent: new Map(), all: [] };
  const expand = (n, up) => {
    if (!n || typeof n === "string") return n;
    if (n.__entity) return expand(h.trees.get(n.view), up);
    out.all.push(n);
    if (up) out.parent.set(n, up);
    n.kidsResolved = n.kids.map(k => expand(k, n));
    return n;
  };
  out.root = expand(h.trees.get(root), null);
  return out;
}

// ---------------------------------------------------------------- Herdr's own data and commands

const copyProps = () => H().copy?.props ?? {};
// ((MOD-2C3) A shared value's read names its key (KEY), for checks that count a key's reads.)
const read = (name, v, key) => { const h = H(); (h.reads ??= []).push({ name, phase: h.phase, view: h.rendering ?? null, ...(key === undefined ? {} : { key }) }); return v; };
export const props = () => read("props", copyProps());
export const spaces = () => read("spaces", JSON.parse(JSON.stringify(H().spaces ?? [])));
// A shared value read in a render subscribes that view, for the stub's old rule alone (h.stubShared, below).
export const shared = k => { const h = H(); if (h.rendering) (h.sharedReaders ??= new Set()).add(h.rendering);
  return read("shared", h.shared.has(k) ? JSON.parse(JSON.stringify(h.shared.get(k))) : null, k); };
export const setShared = (k, v) => { const h = H(); if (h.phase === "render") (h.renderWrites ??= []).push(k);
  // (B1) Every write, in order, with the host's events (a check can tell a write from a run or an exec before it).
  (h.sharedWrites ??= []).push([k, JSON.parse(JSON.stringify(v ?? null))]); h.events.push(`shared ${k}`);
  const was = JSON.stringify(h.shared.get(k) ?? null); h.shared.set(k, v);
  // ((LIFE-2C; the default since MERGE-2M2i) Herdr's own rule (v0.1.21 window.rs refresh_mods -> watch.rs refresh: the
  // application's view alone): a change draws each copy's root again and no nested view, whatever read it. A nested part
  // is drawn again only when it's told to (set_props, its own notify). Each copy Herdr has: refresh_mods walks its
  // `copies`, which a closing copy has left before its close() runs (remove_copy, then runtime.close), so a copy whose
  // close() is going (closeCopy: h.closingViews) or done isn't drawn again. The old rule, every view that read the key drawn
  // again (kinder than Herdr's: it hid every part a change never tells, the Row life stepper among them), only for a check
  // that says why: h.stubShared, its reason (newHost({ stubShared }), world({ stubShared })).)
  if (JSON.stringify(v ?? null) !== was) {
    if (h.stubShared) { for (const view of h.sharedReaders ?? []) if (!h.dead.has(view)) dirty(view); }
    else for (const c of h.copies.values()) if (!h.dead.has(c.view) && !h.deadCopies.has(c.copy) && !h.closingViews?.has(c.view)) dirty(c.view);
  }
  return null; };
export const layouts = () => read("layouts", [...(H().layoutNames ?? ["main", "ram", "comet"])]);
// Every pane of every tab (Herdr's PaneInfo: a mod pane has terminal null and its mod's name), and the active
// tab's focused pane (focused().pane: the owner's, wherever the keyboard is). A test sets h.panes, h.focused;
// pane.split, pane.close and pane.focus change them as Herdr would (run() below).
export const panes = () => read("panes", JSON.parse(JSON.stringify((H().panes ?? []).map(({ props, ...p }) => p))));
// ((FW) Every core terminal as Herdr's terminals() describes it (`hc ls --json`'s fields: address, argv, state, parent,
// status, labels, foreground {pid, argv}, program {key, name, shell, agent}): a test sets h.terminals.)
export const terminals = () => read("terminals", JSON.parse(JSON.stringify(H().terminals ?? [])));
export const focused = () => read("focused", H().focused === undefined ? null : JSON.parse(JSON.stringify(H().focused)));
export const settings = () => read("settings", { zoom: H().zoom ?? 1, font_family: "JetBrains Mono" });
export const window_ = () => read("window", H().win === null ? null : { platform: "macos", titlebar: "none", buttons: false, maximized: false, fullscreen: false, active: true, visible: true, ...(H().win ?? {}) });
export { window_ as window };
export const theme = () => read("theme", {});
export const home = () => H().home;
export const appHome = () => `${H().home}/.config/herdr-app`;
export const checking = () => Boolean(H().checking);
export const nextCommand = () => new Promise(r => H().commandWaiters.push({ r, copy: H().copy }));
export const openOverlay = spec => { const h = H(); h.overlays.push(spec); h.events.push(`open ${spec.props?.role ?? spec.mod}`); return `ov${h.overlays.length}`; };
export const closeOverlay = id => { const h = H(); h.closedOverlays.push(id); h.events.push(`close ${id}`); return null; };
export const notify = n => { H().notes.push(n); return "n1"; };
export function run(name, args) {
  const h = H();
  if (args !== undefined && args !== null && (typeof args !== "object" || Array.isArray(args))) throw hostError("run", `${name}: arguments must be an object`);
  const cmd = h.commands.find(c => c.name === name);
  if (cmd) {
    const names = new Set(cmd.args.map(a => a.name));
    for (const k of Object.keys(args ?? {})) if (!names.has(k)) throw hostError("run", `${name} takes no argument ${k} (valid are ${[...names].join(", ")})`);
    for (const a of cmd.args) if (a.required && (args?.[a.name] === undefined || args?.[a.name] === null)) throw hostError("run", `${name} needs ${a.name}`);
    for (const k of ["id", "pane", "space", "terminal", "target"]) if (args?.[k] !== undefined && args[k] !== null && typeof args[k] !== "string") throw hostError("run", `${name}: ${k} must be a string`);
  } else if (!/^[a-z0-9-]+\.[a-z]/.test(name)) throw hostError("run", `unknown command ${name}`);
  // (A test can have Herdr refuse a command's arguments: h.refuseRun[NAME] = its words.)
  if (h.refuseRun?.[name]) throw hostError("run", h.refuseRun[name]);
  h.ran.push({ name, args: args ?? {} });
  h.events.push(`run ${name}`);
  // (Herdr's run() only queues the command: the window does it a moment later, in order, so panes() and focused()
  // show it after the handler that ran it; a failure then is a toast, never a throw from run(). v0.1.21
  // src/mods.rs "run" → request(Request::Run), window.rs requests.recv().) A test can have Herdr take a while over
  // them (busy): h.commandLag ms on the fake clock, still in order.
  if (h.panes) {
    const a = JSON.parse(JSON.stringify(args ?? {}));
    const apply = () => { try { panesCommand(h, name, a); } catch (e) { (h.runFailed ??= []).push({ name, error: e.message }); } };
    if (h.commandLag > 0) h.timers.push({ at: h.clock + h.commandLag, fn: apply, view: null, sleep: true });
    else setImmediate(apply);
  }
  // ((FIX-2Co) A layout switch, carried out a moment later as Herdr does, once the check names the layout shown (layoutSwitch).)
  if (name === "layout.switch" && rulesOn(h)) {
    const to = args?.name ?? null, apply = () => layoutSwitch(h, to);
    if (h.commandLag > 0) h.timers.push({ at: h.clock + h.commandLag, fn: apply, view: null, sleep: true });
    else setImmediate(apply);
  }
  return null;
}
// What pane.split, pane.close and pane.focus do to Herdr's panes (0.1.21 window.rs split_mod, "pane.close",
// model.rs split_with): a split adds a pane after the one split (a mod pane: terminal null, its props kept as
// given, never its own id) and focuses it; pane.close without a pane closes the FOCUSED one; pane.focus moves
// the focus. A pane Herdr doesn't have: refused in Herdr's words. ((CHECKS-2Cg, REV-MERGE-2M2g's issue 3) pane.close ends
// the closed pane's copy (copyIn: close(), then nothing of it runs; h.copiesEnded), and pane.focus shows the pane's tab:
// Herdr's focus_pane selects that tab in its space and that space (model.rs focus_pane, select_tab; nav.js moveTo counts
// on it), as new space and tab objects (a check's own may be shared by its worlds).) ((CAP-2Ce) Herdr's order at a
// close, as the real app showed it (the cap smoke on ad6286a1: a moved pane's record outlived its pane by a prune): the
// closed pane's copy runs its close() while Herdr still lists the pane, and the pane leaves panes() (the focus with it)
// only after that close() has run, or once Herdr's 250 ms for it are up (v0.1.21 window.rs remove_copy: runtime.close
// with a 250 ms deadline). Herdr's own model has let it go at once (model.rs remove_pane): a command naming a pane on its
// way out is refused as one Herdr doesn't have (h.panesGoing). A pane with no copy goes at once, as before.)
// ((CAP-2Cm, REV-CAP-2Ck's probe 49) h.herdrTabs ((FIX-2Cb, REV-CAP-2Cm's Nit 3) on in every host, as RAM's verify stub
// has it: newHost; CAP-2Cm's opt-in let a later change that asks such a close pass every suite but cap2c 41 (h) and 45):
// Herdr's rule for a tab's only pane, as v0.1.21 has it.
// A pane.close of the only pane its tab keeps (none other listed, or each on its way out) is tab.close (window.rs
// "pane.close"), and that tab leaves its space with the pane (h.tabsGoing until then; "tab.close": remove_tab). Of the only
// tab its space keeps (the others going), tab.close is space.close, which for a mod's run (a person's) opens Herdr's
// "Close space?" dialog and returns (:3460-3467, :3404-3413): h.closeSpace records it, `herdr-app status` lists its copy's
// name, "confirm", in h.statusOverlays (:4213-4216, :4503-4506), and the pane stays listed, its copy running. A check answers
// No by taking "confirm" out of h.statusOverlays (the pane stays, as Herdr leaves it). A tab Herdr lists no pane in is kept.)
// ((FIX-2Cf, REV-FIX-2Cb's Nit 3) So does a left click while it's listed: Herdr's dim takes it, reaching no view (harness.mjs
// w.fire).)
// ((FIX-2Cb) Such a question for a comet pane is refused (refused(), h.errors: comet and RAM never ask a close Herdr turns
// into it) unless the check expects it, h.closeSpaceOk naming why (cap2c 41 (h): its tab-mates gone before Herdr ran it).)
// ((FIX-2Cf, REV-FIX-2Cb's Nit 2) For one question: the one it lets be uses it up (null again), so a second in that world is
// refused; and its reason in words, checked as it's set (closeSpaceWhy, newHost), as stubShared's. It let every later
// question in its world be, and took any value.)
const tabKeeps = (h, tab, going, but = null) => h.panes.some(q => q !== but && q.tab === tab && !going.has(q.pane));
let paneSerial = 100;
function panesCommand(h, name, a) {
  const going = h.panesGoing ??= new Set();
  const find = id => going.has(id) ? -1 : h.panes.findIndex(p => p.pane === id);
  if (name === "pane.split") {
    if (h.refuseSplit) throw new Error("pane.split: refused");
    const target = a.pane ?? h.focused?.pane, i = find(target);
    if (i < 0) throw hostError("run", `pane.split: no pane ${JSON.stringify(target ?? null)}`);
    const p = { pane: `p${++paneSerial}`, terminal: a.mod ? null : `t${paneSerial}`, mod: a.mod, tab: h.panes[i].tab, title: a.mod ?? "zsh", name: null,
      focused: true, zoomed: false, props: a.props ?? null };
    for (const x of h.panes) if (x.tab === p.tab) x.focused = false;
    h.panes.splice(i + 1, 0, p);
    if (h.focused && h.focused.tab === p.tab) h.focused = { ...h.focused, pane: p.pane, terminal: p.terminal };
    (h.splits ??= []).push(p);
  } else if (name === "pane.close") {
    const target = a.pane ?? h.focused?.pane, i = find(target);
    if (i < 0) throw hostError("run", `pane.close: no pane ${JSON.stringify(target ?? null)}`);
    // ((CAP-2Cm) h.herdrTabs: its tab's only pane closes the tab, its space's only tab asks "Close space?" (tabKeeps' comment).)
    let tabGoes = null;
    if (h.herdrTabs && !tabKeeps(h, h.panes[i].tab, going, h.panes[i])) {
      const tab = h.panes[i].tab, sp = (h.spaces ?? []).find(s => (s.tabs ?? []).some(t => t.id === tab)), tg = h.tabsGoing ??= new Set();
      const kept = (sp?.tabs ?? []).filter(t => t.id === tab || (!tg.has(t.id) && (tabKeeps(h, t.id, going) || !h.panes.some(q => q.tab === t.id))));
      if (sp && kept.length <= 1) {
        (h.closeSpace ??= []).push({ pane: target, space: sp.id });
        h.statusOverlays = [...(h.statusOverlays ?? []), "confirm"];
        if (h.panes[i].mod === "comet" && h.closeSpaceOk) h.closeSpaceOk = null;
        else if (h.panes[i].mod === "comet") {
          const why = `pane.close of comet pane ${target} (${sp.id}): Herdr asks "Close space?" for it (alone in its space's only tab, v0.1.21 window.rs pane.close → tab.close → space.close), a close comet and RAM never ask (a check expecting it sets h.closeSpaceOk, for one question)`;
          REFUSED.push(why);
          h.errors.push(new Error(why));
        }
        return;
      }
      if (sp) { tg.add(tab); tabGoes = { space: sp.id, tab }; }
    }
    (h.paneClosed ??= []).push({ pane: target, bare: a.pane == null });
    const ends = copyIn(h, h.panes[i]);
    let left = false;
    const leave = () => {
      if (left) return;
      left = true;
      going.delete(target);
      const j = h.panes.findIndex(p => p.pane === target);
      if (j >= 0) h.panes.splice(j, 1);
      if (h.focused?.pane === target) h.focused = { ...h.focused, pane: null, terminal: null };
      if (tabGoes) { h.tabsGoing.delete(tabGoes.tab); h.spaces = (h.spaces ?? []).map(s => s.id === tabGoes.space ? { ...s, tabs: (s.tabs ?? []).filter(t => t.id !== tabGoes.tab) } : s); }
    };
    if (!ends) { leave(); return; }
    going.add(target);
    (h.copiesEnded ??= []).push({ pane: target, copy: copyOf(ends)?.id ?? null });
    h.timers.push({ at: h.clock + 250, fn: leave, view: null, sleep: true });
    closeCopy(ends).then(leave, e => { h.errors.push(e); leave(); });
  } else if (name === "tab.new" && a.mod) {
    // (B1) A mod tab: a new tab at the end of the space (Herdr's tab.new with mod and props), its one pane the mod's.
    const sp = (h.spaces ?? []).find(x => x.id === (a.space ?? h.focused?.space));
    if (!sp) throw hostError("run", `tab.new: no space ${JSON.stringify(a.space ?? null)}`);
    const tab = `tb${++paneSerial}`;
    (sp.tabs ??= []).push({ id: tab, index: sp.tabs.length + 1, name: a.name ?? String(sp.tabs.length + 1), active: false });
    const p = { pane: `p${++paneSerial}`, terminal: null, mod: a.mod, tab, title: a.mod, name: null, focused: true, zoomed: false, props: a.props ?? null };
    h.panes.push(p);
    (h.newTabs ??= []).push({ space: sp.id, tab, pane: p.pane });
    // ((FIX-2Co) Shown at once unless focus is false, as Herdr's tab.new does (v0.1.21 window.rs new_mod_tab -> add_new_tab:
    // the tab selected in its space, that space the active one, model.rs insert_tab), with the draw rule on (h.herdrDraws):
    // a copy starts only for a shown slot (syncCopies), so where the new tab is shown decides when its pane's copy starts.
    // (Herdr puts it after the space's selected tab; the stub keeps it at the end, its name and index as before.))
    if (rulesOn(h) && a.focus !== false) {
      h.spaces = (h.spaces ?? []).map(s => s.id === sp.id ? { ...s, active: true, tabs: s.tabs.map(t => ({ ...t, active: t.id === tab })) } : { ...s, active: false });
      h.focused = { ...(h.focused ?? {}), space: sp.id, tab, pane: p.pane, terminal: null };
    }
  } else if (name === "space.new") {
    // ((DOCK-2C) Herdr's space.new (0.1.21 window.rs new_space): a new space, its one tab a terminal in the home folder,
    // shown at once unless focus is false (add_space: it becomes the active one, its pane the focused one).)
    const focus = a.focus !== false, id = `sp${++paneSerial}`, tab = `tb${++paneSerial}`;
    const p = { pane: `p${++paneSerial}`, terminal: `t${paneSerial}`, tab, title: "zsh", name: null, focused: true, zoomed: false };
    h.spaces ??= [];
    if (focus) for (const s of h.spaces) s.active = false;
    h.spaces.push({ id, index: h.spaces.length + 1, name: a.name ?? "", named: Boolean(a.name), folder: "/Users/owner", machine: null, branch: null, active: focus, status: null,
      tabs: [{ id: tab, index: 1, name: a.tab ?? "1", active: true }] });
    h.panes.push(p);
    if (focus) h.focused = { space: id, tab, pane: p.pane, terminal: p.terminal, shown: null, agent: null, cwd: "/Users/owner" };
    (h.newSpaces ??= []).push({ space: id, tab, pane: p.pane });
  } else if (name === "pane.focus" && a.pane != null) {
    const i = find(a.pane);
    if (i < 0) throw hostError("run", `pane.focus: no pane ${JSON.stringify(a.pane)}`);
    const p = h.panes[i];
    for (const x of h.panes) if (x.tab === p.tab) x.focused = x.pane === p.pane;
    const sp = (h.spaces ?? []).find(s => (s.tabs ?? []).some(t => t.id === p.tab));
    if (sp && !(sp.active && sp.tabs.every(t => Boolean(t.active) === (t.id === p.tab)) && h.spaces.every(s => s === sp || !s.active)))
      h.spaces = h.spaces.map(s => ({ ...s, active: s === sp, ...(s === sp ? { tabs: s.tabs.map(t => ({ ...t, active: t.id === p.tab })) } : {}) }));
    h.focused = { ...(h.focused ?? {}), ...(sp ? { space: sp.id } : {}), tab: p.tab, pane: p.pane, terminal: p.terminal };
  }
}
export const hc = async args => { H().hcs.push(args); return { code: 1, stdout: "", stderr: "hc isn't part of comet's checks" }; };
export function exec(command, args = [], opts = {}) {
  const h = H();
  // Arguments are checked at the call: a refusal is thrown there, not a rejected promise (host_modules.rs 144-149).
  if (typeof command !== "string") throw hostError("exec", "a command is a string");
  if (!Array.isArray(args) || args.some(a => typeof a !== "string")) throw new TypeError("exec's arguments are strings");
  const t = opts?.timeout;
  if (t !== undefined && t !== null && !(typeof t === "number" && Number.isFinite(t) && t > 0)) throw hostError("exec", "timeout must be a positive number of milliseconds");
  const limit = Math.min(t ?? 30000, 600000);
  // ((SHOW-M5) `herdr-app status`: the overlays open (host.statusOverlays, bottom to top by mod name; none by default), as
  // v0.1.21's control answer has them; host.statusFails: no answer (an error); its asks counted (host.statusAsks).)
  if (command === "herdr-app" && args[0] === "status") {
    h.statusAsks = (h.statusAsks ?? 0) + 1;
    if (h.statusFails) return Promise.reject(hostError("exec", "herdr-app took longer than 0.15 s and was stopped"));
    // ((MOD-2C1) host.statusHang: one ask whose job never goes on (as Herdr's cut of the job after its await: no finally).)
    if (h.statusHang) { h.statusHang = false; return new Promise(() => {}); }
    // ((SHOW-M6) host.statusDelay: the answer that many ms on the clock the test moves (the overlays as they are then); one
    // past the call's own limit: its timeout's error then, as Herdr gives it.)
    const d = Number(h.statusDelay) || 0, answer = () => ({ code: 0, stdout: JSON.stringify({ overlays: [...(h.statusOverlays ?? [])] }), stderr: "" });
    if (d > 0) return new Promise((res, rej) => h.timers.push({ at: h.clock + Math.min(d, limit), sleep: true,
      fn: () => d > limit ? rej(hostError("exec", `herdr-app took longer than ${limit / 1000} s and was stopped`)) : res(answer()) }));
    return Promise.resolve(answer());
  }
  // ((CRASH4, SHOW-M8) view: the copy whose task made the call (TASK), h.copy outside any task. show8.mjs and fakecore.mjs
  // read `rec.task ?? rec.view`, so checks that tell two copies' calls apart read this.)
  const sc0 = curScope(h.curView), copy = SETTLE ? (sc0.copy ?? TASK.getStore() ?? h.copy) : (TASK.getStore() ?? h.copy), rec = { command, args, opts, view: copy, task: TASK.getStore() ?? null, sc: sc0, limit, timedOut: false };
  h.execs.push(rec);
  h.events.push(`exec ${args.join(" ")}`);
  if (!(h.core && command === `${h.home}/.local/bin/comet-core`)) {
    // (comet's checks run only comet-core: noErrors() fails on any other.)
    (h.foreign ??= []).push(rec);
    return Promise.reject(hostError("exec", `cannot run ${command}: No such file or directory (os error 2)`));
  }
  // The program runs until it answers, or until its time is up: Herdr stops it then (src/mods.rs run_blocking).
  return new Promise((resolve, reject) => {
    const timer = { at: h.clock + limit, sleep: true, view: null, copy, cancelled: false,
      fn: () => { rec.timedOut = true; reject(hostError("exec", `${command} took longer than ${limit / 1000} s and was stopped`)); } };
    h.timers.push(timer);
    rec.timer = timer;
    // (A closed copy's exec never settles: Herdr drops it, its answer and its time-out with it.)
    const gone = () => h.deadCopies.has(copy);
    // ((MERGE-2M2j) But its limit is the runner thread's (v0.1.21 mods.rs run_blocking, :1139-1145: the child killed past
    // LIMIT whatever became of the copy): a closed copy's command still stops at its time, so a slow comet-core then does
    // nothing more (fakecore.mjs reads rec.timedOut); only the error goes with the copy. A close() that sends its last
    // calls unread (main.js coreEnd) leaves them to this.)
    const runner = { at: h.clock + limit, sleep: true, view: null, copy: null, cancelled: false, fn: () => { if (gone()) rec.timedOut = true; } };
    h.timers.push(runner);
    // ((SHARE-2C, the settle model) Each exec settled in a turn of its own, as Herdr resumes each finished task on its own
    // (scheduler.rs resume): two answers settled in one turn ran the second one's scope for the first one's continuation.)
    const own = f => SETTLE ? setImmediate(() => { if (!rec.timedOut && !gone()) f(); }) : f();
    Promise.resolve().then(() => h.core.exec(args, opts, rec))
      .then(v => { if (!rec.timedOut && !gone()) { timer.cancelled = true; runner.cancelled = true; own(() => inScope({ copy, view: sc0.view }, () => resolve(v))); } }, e => { if (!rec.timedOut && !gone()) { timer.cancelled = true; runner.cancelled = true; own(() => inScope({ copy, view: sc0.view }, () => reject(e))); } });
  });
}
// (Part P) Herdr's text files as v0.1.21 src/mod_files.rs has them, on a folder of the check's own that stands for
// the home (host.disk, made by a check: never the real one). A path under home() is read and written there; any
// other is refused (comet reads and writes ~/.config/comet/presets.json only). read: null for a missing path,
// "Not a regular file" for a folder, at most 1 MiB of UTF-8. write: the file's text must still be `expected` (null:
// none, and it's made new), the parent folders are made, the text replaces the old one whole (a temp file renamed).
// (A check with no host.disk: an empty home, where nothing can be written.)
const onDisk = (fn, path) => {
  const h = H();
  if (typeof path !== "string" || !path.startsWith(`${h.home}/`)) throw hostError(fn, `comet's checks have no file at ${path}`);
  return h.disk ? `${h.disk}/${path.slice(h.home.length + 1)}` : null;
};
const readNow = (fn, p) => {
  let st;
  try { st = statSync(p); } catch (e) { if (e.code === "ENOENT") return null; throw hostError(fn, e.message); }
  if (!st.isFile()) throw hostError(fn, "Not a regular file");
  if (st.size > 1024 * 1024) throw hostError(fn, "Text file exceeds 1 MiB");
  const b = readFileSync(p);
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b); } catch (_) { throw hostError(fn, "stream did not contain valid UTF-8"); }
};
export const readTextFile = async (path, _opts) => {
  const h = H(), p = onDisk("readTextFile", path);
  (h.files ??= []).push(["read", path]);
  return p === null ? null : readNow("readTextFile", p);
};
export const writeTextFile = async (path, text, expected) => {
  const h = H(), p = onDisk("writeTextFile", path);
  if (typeof text !== "string" || (expected !== null && typeof expected !== "string")) throw hostError("writeTextFile", "text and expected are strings (expected null: a new file)");
  (h.files ??= []).push(["write", path, text, expected]);
  if (p === null) throw hostError("writeTextFile", "this check gave comet no home folder to write in");
  if (Buffer.byteLength(text) > 1024 * 1024) throw hostError("writeTextFile", "Text file exceeds 1 MiB");
  // (A check can change the file just before this write looks at it: another window's write in between.)
  if (h.beforeWrite) { const f = h.beforeWrite; h.beforeWrite = null; f(p); }
  if (readNow("writeTextFile", p) !== expected) throw hostError("writeTextFile", "The file changed outside Herdr. Reload before saving; your draft is still here.");
  try { mkdirSync(dirname(p), { recursive: true }); } catch (e) { throw hostError("writeTextFile", e.message); }
  if (expected === null) {
    try { writeFileSync(p, text, { flag: "wx" }); } catch (e) { throw hostError("writeTextFile", e.message); }
    return null;
  }
  const temp = `${dirname(p)}/.herdr-app-write-${h.clock}`;
  writeFileSync(temp, text, { flag: "wx" });
  renameSync(temp, p);
  return null;
};
export const watchFolder = () => { const p = new Promise(() => {}); p.cancel = () => {}; return p; };
export const ScrollHandle = {
  new() {
    const h = H();
    if (h.phase === "render") throw inRender("ScrollHandle.new()");
    const s = { asked: [], scroll_to_item(i) { s.asked.push(i); (h.scrolls ??= []).push(i); }, offset: () => ({ x: 0, y: 0 }),
      content_size: () => ({ width: 0, height: 0 }), viewport_size: () => ({ width: 0, height: 0 }), release: () => true };
    return s;
  },
};

// ---------------------------------------------------------------- the host

// QuickJS's limit on a call's arguments (Herdr's engine refuses more than 65,535).
const LIMIT = 65535;
const push0 = Array.prototype.push, max0 = Math.max, min0 = Math.min;
Array.prototype.push = function (...a) { if (a.length > LIMIT) throw new RangeError("too many arguments (Herdr's QuickJS)"); return push0.apply(this, a); };
Math.max = (...a) => { if (a.length > LIMIT) throw new RangeError("too many arguments (Herdr's QuickJS)"); return max0(...a); };
Math.min = (...a) => { if (a.length > LIMIT) throw new RangeError("too many arguments (Herdr's QuickJS)"); return min0(...a); };

// ((MERGE-2M2i) WHY: the reason a check runs a shared change under the stub's old rule (setShared), at least a few words;
// none, Herdr's rule.)
export function stubSharedWhy(why) {
  if (why == null || why === false) return null;
  if (typeof why !== "string" || why.trim().split(/\s+/).length < 3) throw new TypeError(`stubShared: the stub's old rule for a shared change needs its reason in words (got ${JSON.stringify(why)})`);
  return why;
}
// ((FIX-2Cf, REV-FIX-2Cb's Nit 2) WHY: the reason a check expects Herdr's "Close space?" for a comet pane (h.closeSpaceOk,
// one question: panesCommand), at least a few words, as stubSharedWhy; none (null, false), no question expected.)
export function closeSpaceWhy(why) {
  if (why == null || why === false) return null;
  if (typeof why !== "string" || why.trim().split(/\s+/).length < 3) throw new TypeError(`closeSpaceOk: a "Close space?" a check expects for a comet pane needs its reason in words (got ${JSON.stringify(why)})`);
  return why;
}
// ((POLISH-2Cb, REV-MERGE-2M2i's Nit) Each host's shared writes during a render, for the harness's guard (renderLog()): one
// record per host made here, in order, holding the keys only, never the host (soak.mjs 20 checks that the builds before are
// collected; a list of hosts would keep them). The guard read world()'s host alone: a host a check makes with newHost
// (soak's reload sections' new build; f2, fp, r2fc and verify make their own) was looked at only at exit, and only when it
// was the last.)
const RENDER_LOG = [];
export const renderLog = () => RENDER_LOG;
export function newHost(opts = {}) {
  const h = {
    methods: opts.methods, commands: opts.commands ?? [], home: opts.home ?? "/Users/owner",
    clock: opts.clock ?? 1796731733998, phase: null, copy: null, rendering: null, curView: null, copySerial: 0, drawSerial: 0,
    dirty: new Set(), trees: new Map(), renders: new Map(), viewCopy: new Map(), parents: new Map(), entities: new Map(), copies: new Map(),
    dead: new Set(), deadCopies: new Set(), timers: [], errors: [], setProps: [], shared: new Map(), execs: [], ran: [], events: [], overlays: [], closedOverlays: [],
    notes: [], hcs: [], commandWaiters: [], keyboard: null, spaces: opts.spaces ?? [], layoutNames: opts.layoutNames, zoom: opts.zoom ?? 1,
    win: opts.win, checking: false, core: null, reads: [], pathCalls: 0,
    // ((FIX-2Cb, REV-CAP-2Cm's Nit 3) Herdr's tab and space close in every host (panesCommand), as RAM's verify stub has it.)
    herdrTabs: opts.herdrTabs ?? true,
  };
  // ((MERGE-2M2i) The old rule's opt-out, checked as it's set (stubSharedWhy): newHost({ stubShared }) or h.stubShared = why.)
  let why = stubSharedWhy(opts.stubShared);
  Object.defineProperty(h, "stubShared", { get: () => why, set: v => { why = stubSharedWhy(v); }, enumerable: true });
  // ((FIX-2Cf) h.closeSpaceOk checked as it's set (closeSpaceWhy); the one question it lets be sets it back to null.)
  let spaceOk = null;
  Object.defineProperty(h, "closeSpaceOk", { get: () => spaceOk, set: v => { spaceOk = closeSpaceWhy(v); }, enumerable: true });
  // ((POLISH-2Cg) Herdr's draw rule (drawnNow): on with newHost({ herdrDraws: true }) or STUB_HERDR_DRAWS=1 (every host's);
  // its opt-out checked as it's set (stubDrawsWhy): newHost({ stubDraws }) or h.stubDraws = why.)
  h.herdrDraws = opts.herdrDraws ?? DRAWS_DEFAULT;
  let drawsWhy = stubDrawsWhy(opts.stubDraws);
  Object.defineProperty(h, "stubDraws", { get: () => drawsWhy, set: v => { drawsWhy = stubDrawsWhy(v); }, enumerable: true });
  // ((POLISH-2Cb) Its render writes (setShared's h.renderWrites) are its record's in RENDER_LOG.)
  const rec = { n: RENDER_LOG.length + 1, writes: [] };
  RENDER_LOG.push(rec);
  Object.defineProperty(h, "renderWrites", { get: () => rec.writes, set: v => { rec.writes = Array.isArray(v) ? v : []; } });
  globalThis.__cometHost = h;
  return h;
}
// Move the fake clock by MS, running every timer and sleep due on the way, in time order.
export async function advance(ms) {
  const h = H(), end = h.clock + ms;
  for (let n = 0; ; n++) {
    // Timers that keep coming due at once are a busy loop (Herdr would spin on them too).
    if (n > 20000) throw new Error(`timers keep coming due: a busy loop (over 20,000 in ${ms} ms)`);
    await settle();
    const due = h.timers.filter(t => !t.cancelled && t.at <= end).sort((a, b) => a.at - b.at)[0];
    if (!due) break;
    h.clock = Math.max(h.clock, due.at);
    if (due.every) due.at += due.every; else h.timers.splice(h.timers.indexOf(due), 1);
    if (h.dead.has(due.view) || h.deadCopies.has(due.copy)) continue;
    if (due.sleep) { inScope(due.sc ?? (due.copy ? { copy: due.copy, view: due.view } : { copy: copyOf(due.view), view: due.view }), () => due.fn()); continue; }
    const was = [h.phase, h.copy], { cx } = makeCx(due.view, "task", true);
    h.phase = "task"; h.copy = copyOf(due.view); const cv0 = h.curView; h.curView = due.view;
    try { const p = TASK.run(copyOf(due.view), () => due.fn(cx)); if (p?.then) p.catch(e => h.errors.push(e)); } catch (e) { h.errors.push(e); }
    finally { [h.phase, h.copy] = was; h.curView = cv0; }
  }
  h.clock = end;
  await settle();
}
// Lets promises and their continuations run. ((FIX-2Co) Then Herdr's sync of its copies (syncCopies), as its model changed.)
export async function settle(n = 6) { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); syncCopies(); }
