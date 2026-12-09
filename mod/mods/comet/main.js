// Comet's monitor (DESIGN.md §8): the one block of the layout `comet`, for
// the space shown when it opened. A task asks comet-core for the space's
// picture again and again (`next --space ID --after SEQ`, with `--unfold
// PATH` for each folder comet-core folds that the owner opened), keeps the newest,
// lays it out (layout.js) and redraws only the parts that changed: the top
// bar, the map, the Inspector and the hint line are nested views of their
// own (cx.new), rebuilt by set_props. Showing another layout ends this copy
// (Herdr drops a layout's mod copies), so it stops asking by itself; its
// close() tells the engine the owner has looked (`seen`).
//
// Keys (DESIGN.md §13.1): j k the next or previous box, [ ] the next or
// previous running circle, l h unfold or fold the folder under the
// selection, Enter the file in $EDITOR (a tab of its own, as RAM's Files),
// w watched all the time on or off, o comet's settings, a the newest alert,
// Esc clears the selection. ^b M (the prefix mod's) goes back; ctrl-b is a
// Herdr key, so it never reaches this view. Each has a mouse way: a click on
// a box, a circle, a folded folder (unfolds it), the mark, the gear, the
// alert count, ← RAM; a double-click on a file opens it, on a folder folds it;
// a click on the map's empty space clears the selection. The map zooms and
// moves (canvas.js): + (or =) and - zoom, 0 fits, as the control in its
// corner does; a pinch or ⌘ (Ctrl) with the wheel zooms, the wheel and a drag
// move it. Every key is in one table (keys.js); keyActs says what each does.
import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { props, spaces, shared, setShared, run, layouts, nextCommand, checking, home, window as hostWindow, settings as hostSettings } from "herdr";
import { layout } from "./layout.js";
import { hintFor, inspectProc, inspectBox, inspectSpace, shown, who, procsById, files } from "./words.js";
import { mapContent, circlesContent, notice, topBar, hintLine, inspector, inspectorIds } from "./draw.js";
import { Canvas } from "./canvas.js";
import { KEYS, keyAct } from "./keys.js";
import { core, trouble, hostWords } from "./engine.js";
import { SettingsWindow, openSettings } from "./settings.js";
import { BG, FG, U, GAP, EDGE, INSP_W, MAP_MIN, FADE_MS, tilde, baseName, parentOf, num } from "./look.js";

// Each monitor copy's state, by a key its parts get as their props (module
// scope is shared by every copy of the mod). A part keeps only the key, so a
// set_props never makes Herdr walk the whole model (q-mod.rs update_nested_view).
const PARTS = new Map();
let copies = 0;
// $EDITOR (or $VISUAL) on the file, its words as git reads them, the file one
// argument (RAM's Files' EDIT); a ~ or $TMPDIR path as comet writes it is
// expanded first. Its tab ends when the editor does (exec).
export const EDIT = 'p=$1; case $p in "~"/*) p=$HOME/${p#"~/"};; "\\$TMPDIR"/*) t=${TMPDIR:-/tmp}; p=${t%/}/${p#"\\$TMPDIR/"};; esac; '
  + 'eval "exec ${VISUAL:-${EDITOR:-vi}} \\"\\$p\\""';
// The keys the hint line lists while the pointer is on nothing (keys.js: every key, in one table).
export { KEYS };
export const NOTE_MS = 6000;
// `next` waits up to WAIT s for a newer picture (said on every call, so the timeout can't drift from it) and
// answers within WAIT + 5 s (contract.md): Herdr stops the call after NEXT_TIMEOUT ms, the wait + 15 s.
export const WAIT = 20, NEXT_TIMEOUT = (WAIT + 15) * 1000;
// Shared comet.kb ({at: ms}): a popup over the monitor closed (comet's settings window, the prefix
// mod's ^b bar), so Herdr gave the keyboard to the window: the monitor takes it back on a newer `at`.
export const KB_BACK = "comet.kb";
const kbAt = v => Number.isFinite(Number(v?.at)) ? Number(v.at) : 0;
// A folded folder comet-core folded (its files aren't in the picture), not one the owner or the box budget folded.
const byEngine = it => it?.kind === "folded" && Boolean(it.entry?.folded) && !it.entry?.mine;

class Part extends View {
  init(p) { this.key = p?.key; }
  render(cx) { return PARTS.get(this.key)?.[this.constructor.draw]?.(cx, this) ?? div(); }
}
class TopPart extends Part { static draw = "drawTop"; }
class InspPart extends Part { static draw = "drawInsp"; }
class HintPart extends Part { static draw = "drawHint"; }
// The map's canvas (canvas.js: the dot grid, the zoom control, a layer moved to the view) and, in that
// layer, the map's parts at the view's zoom (the world), the hover light and the circles above them: moving
// the view draws the canvas alone, a hover the light alone.
class WorldPart extends Part { static draw = "drawWorld"; }
class LightPart extends Part { static draw = "drawLight"; }
class CirclesPart extends Part { static draw = "drawCircles"; }
class MapPart extends Part {
  static draw = "drawMap";
  init(p, cx) {
    super.init(p);
    this.world = cx.new(WorldPart, { key: this.key });
    this.light = cx.new(LightPart, { key: this.key });
    this.circles = cx.new(CirclesPart, { key: this.key });
    const m = PARTS.get(this.key);
    if (m) m.mapPart = this;
  }
}

export class Monitor {
  constructor(cx) {
    this.pk = `comet-${++copies}`;
    PARTS.set(this.pk, this);
    this.home = home();
    const s = spaces().find(x => x.active) ?? null;
    this.space = s ? { id: s.id, name: s.name, machine: s.machine ?? null, folder: s.folder } : null;
    this.state = !s ? "none" : s.machine ? "remote" : "starting";
    this.problem = null;
    // What the hint line says, where the keys go, while comet-core is slow or not ready (the map keeps its picture).
    this.lag = null;
    this.pic = null;
    this.base = 0;
    this.got = 0;
    this.seq = null;
    this.L = null;
    this.D = null;
    this.sel = null;
    this.hovers = [];
    this.H = null;
    this.note = null;
    this.folded = new Set();
    this.open = new Set();
    // Folders comet-core folds that the owner opened: `next --unfold PATH` for each, on every call
    // (the engine keeps nothing of them between calls). A change asks for the current picture at
    // once (`asap`), leaving aside the call that waits (`wake`).
    this.unfolded = new Set();
    this.asap = false;
    this.wake = null;
    this.noUnfold = false;
    this.kbAt = kbAt(shared(KB_BACK));
    const win = hostWindow();
    this.platform = win?.platform ?? "macos";
    this.buttons = Boolean(win?.buttons);
    this.marked = null;
    this.mapW = 1200;
    this.winW = 1600;
    this.zoom = 1;
    this.always = null;
    this.closed = false;
    this.fading = null;
    this.kb = cx.focus_handle();
    this.act = {
      hover: (it, depth, on, cx, el) => this.hover(it, depth, on, cx, el), press: cx => this.press(cx), pick: (it, cx, e) => this.pick(it, cx, e),
      alerts: cx => this.alerts(cx), mark: cx => this.mark(cx), settings: cx => this.settings(cx), back: cx => this.back(cx),
      win: (command, cx) => { cx.stop_propagation(); try { run(command); } catch (err) { this.say(hostWords(err), cx); } },
    };
    // The map's view: its zoom and where it's moved to, and the input that changes them (canvas.js).
    this.canvas = new Canvas(this);
    // What each key of keys.js's table does.
    this.keyActs = {
      next: cx => this.step(1, cx), previous: cx => this.step(-1, cx), nextCircle: cx => this.circleStep(1, cx), previousCircle: cx => this.circleStep(-1, cx),
      unfold: cx => this.unfold(cx), fold: cx => this.fold(cx), edit: cx => this.edit(cx), mark: cx => this.mark(cx), settings: cx => this.settings(cx),
      alerts: cx => this.alerts(cx), clear: cx => this.clear(cx),
      zoomIn: cx => this.canvas.zoomBy(1, cx), zoomOut: cx => this.canvas.zoomBy(-1, cx), fit: cx => this.canvas.fit(cx),
    };
    this.top = cx.new(TopPart, { key: this.pk });
    this.map = cx.new(MapPart, { key: this.pk });
    this.insp = cx.new(InspPart, { key: this.pk });
    this.hint = cx.new(HintPart, { key: this.pk });
    // The keyboard: Herdr gives it to the window after a layout switch, so
    // the monitor takes it once things settle (and on a press, a pointer move
    // while it hasn't got it, and when Herdr hands it over: "focus").
    cx.timer.after(0, cx => this.claim(cx));
    cx.timer.after(150, cx => this.claim(cx));
    if (checking()) return;
    cx.spawn(async cx => this.commands(cx));
    if (this.state === "starting") cx.spawn(async cx => this.loop(cx));
  }

  // ---------------------------------------------------------------- the engine

  // Now on the pictures' clock: the newest picture's time (`at`) and the time since it came,
  // never going back (the same picture sent again after the engine's 20 s wait may carry
  // its old `at`). The engine's clock, not this one's, so a replayed day reads as it was.
  now() { return this.pic ? this.base + (Date.now() - this.got) : Date.now(); }

  async loop(cx) {
    for (;;) {
      if (this.closed) return;
      // While the window isn't on screen the space stays open (the engine
      // counts it open while it's asked within 25 s), asked slowly.
      if (this.pic && hostWindow()?.visible === false) await cx.sleep(2000);
      const args = ["next", "--space", this.space.id];
      if (this.seq !== null && !this.asap) args.push("--after", String(this.seq));
      args.push("--wait", String(WAIT));
      this.asap = false;
      for (const p of this.unfolded) args.push("--unfold", p);
      // The call waits up to 20 s for something new; a change of the folders to unfold doesn't wait
      // for it (its answer, made for the folders before, is left aside: undefined here).
      const a = await Promise.race([core(args, NEXT_TIMEOUT), new Promise(r => { this.wake = r; })]);
      this.wake = null;
      if (this.closed) return;
      if (a === undefined) continue;
      if (!a.ok && a.code === "bad_args" && this.unfolded.size) {
        // A comet-core built before `next --unfold`: the folders it folds stay folded.
        this.unfolded.clear();
        this.noUnfold = true;
        this.say("This comet-core can't open the folders it folds (it doesn't know next --unfold): they stay folded", cx);
        continue;
      }
      if (a.ok && a.answer.kind === "picture") {
        try { this.take(a.answer, cx); continue; } catch (err) {
          // A picture comet can't draw: the one it has stays, and the loop asks after the bad one.
          const why = shown(`${err?.message ?? err}`);
          if (Number.isFinite(Number(a.answer.seq))) this.seq = Number(a.answer.seq);
          this.fail({ code: "undrawable", message: why }, cx);
          if (this.pic) this.say(`comet couldn't draw comet-core's newest picture (${why}): this is the one before it`, cx);
          await cx.sleep(3000);
          continue;
        }
      }
      // The engine says the space is on another machine (its watcher can't see it): asked no more.
      if (!a.ok && a.code === "other_machine") { this.fail({ ...a, code: "remote" }, cx); return; }
      this.fail(a.ok ? { code: "garbled", message: `comet-core answered ${a.answer.kind}` } : a, cx);
      // (Not ready yet, the space's folder still being listed: comet-core answers that after its wait, so soon again.)
      await cx.sleep(a.code === "missing" ? 10000 : a.code === "io" ? 1000 : 3000);
    }
  }
  // The engine's picture: always the newest it has (an engine started again
  // counts from 1: its pictures are taken all the same, and asked after).
  // Laid out before anything changes, so one that can't be drawn changes nothing.
  take(pic, cx) {
    for (const k of ["files", "outside", "procs", "alerts"]) if (!Array.isArray(pic[k])) pic[k] = [];
    const at = Number(pic.at), got = Date.now();
    const base = Math.max(Number.isFinite(at) ? at : got, this.pic ? this.now() : -Infinity);
    const L = this.canvas.lay(pic, { width: this.mapW, folded: this.folded, open: this.open, now: base });
    const before = this.pic;
    this.pic = pic;
    this.base = base;
    this.got = got;
    this.L = L;
    this.seq = Number(pic.seq) || 0;
    this.state = "ok";
    this.problem = null;
    this.lag = null;
    // (The mark just changed: a picture made before the engine read it doesn't turn it back.)
    if (pic.space && typeof pic.space.always === "boolean" && !(this.marked && Date.now() - this.marked < 2000)) this.always = pic.space.always;
    // Folders asked for with their files: one gone from the project is asked for no more, nor one
    // the budgets fold all the same (it holds more than the map draws at once: asked for, it would
    // only make every picture bigger).
    const dirs = new Set(pic.files.filter(f => f?.folder).map(f => f.path));
    for (const p of [...this.unfolded]) {
      if (!dirs.has(p)) this.unfolded.delete(p);
      else if (L.auto.has(p)) {
        this.unfolded.delete(p);
        this.open.delete(p);
        // (Asked for again at once without it: comet-core's own fold, and a picture of the usual size.)
        this.asap = true;
        this.say(`${shown(p)}/ holds more than the map draws at once (${files(L.byPath.get(p))}): it stays folded`, cx);
      }
    }
    this.refresh({ top: !before || topKey(before) !== topKey(pic), map: true, insp: true, hint: true }, cx);
  }
  fail(a, cx) {
    // (What the map and the hint line say: the code, and the engine's words, which can change under one code.)
    const said = p => JSON.stringify([p?.message ?? null, p?.help ?? null]), had = this.state, hadWords = said(this.problem);
    this.state = a.code;
    this.problem = a;
    // A slow, garbled or not-ready answer, or a picture that can't be drawn: the picture it has stays. A slow
    // engine or one not ready yet (still listing the space's folder) says so on the hint line meanwhile.
    if (this.pic && ["timeout", "garbled", "undrawable", "io"].includes(a.code)) {
      this.state = "ok";
      const lag = a.code === "timeout" || a.code === "io" ? trouble(a.code, a, this.platform).hint : null;
      if (lag !== this.lag) { this.lag = lag; this.showHint(true); }
      return;
    }
    if (this.pic) { this.pic = null; this.L = null; this.seq = null; }
    if (had !== this.state || hadWords !== said(a)) this.refresh({ top: true, map: true, insp: true, hint: true }, cx);
  }
  relayout() {
    if (!this.pic) { this.L = null; return; }
    this.L = this.canvas.lay(this.pic, { width: this.mapW, folded: this.folded, open: this.open, now: this.now() });
  }
  // Before the map is drawn again (a new layout, a new pick): a pick that went away is dropped, and so is
  // a part under the pointer that isn't drawn any more (GPUI sends no exit for an element that's gone): a
  // box, a circle, a name tag (drawn only for some circles, and for the picked one: draw.js circleEl), the
  // top bar's counts (they change only with a picture, which redraws the map too).
  prune() {
    const L = this.L;
    if (this.sel && !this.find(this.sel)) this.sel = null;
    // (Name tags are drawn only where the zoom makes them readable.)
    const tagged = c => this.canvas.tags() && (c.tag !== false || this.sel === `circle:${c.id}`);
    const here = new Set(L ? [...L.order.map(x => x.id), ...L.circles.flatMap(c => tagged(c) ? [`core:${c.id}`, `tag:${c.id}`] : [`core:${c.id}`]),
      ...L.more.map(x => x.id), "band"] : []);
    if (this.pic?.missed > 0) here.add("top-missed");
    if (this.pic?.unseen > 0) here.add("top-alerts");
    this.hovers = this.hovers.filter(h => !/^((file|dir|out|core|tag|more):|band$|top-(missed|alerts)$)/.test(h.el) || here.has(h.el));
  }
  // Rebuilds the parts named (each a nested view) and keeps the fades going.
  // The Inspector's words are worked out here, not in its render.
  refresh(what, cx) {
    const n = this.hovers.length;
    // (A new layout: the canvas keeps its view on the map, the space's own the first time, and finds what's
    // under the pointer again.)
    if (what.map) this.canvas.placed(this.L, cx);
    if (what.map) this.prune();
    if (what.top) this.top.set_props({ key: this.pk });
    if (what.map) this.canvas.redraw({ canvas: true, world: true }, cx);
    if (what.insp) {
      this.D = this.describe();
      const ids = new Set(inspectorIds(this.D));
      this.hovers = this.hovers.filter(h => !h.el.startsWith("insp-") || ids.has(h.el));
      this.insp.set_props({ key: this.pk });
    }
    // (A part under the pointer gone: the words of what's under it now.)
    if (what.hint) this.showHint(true);
    else if (this.hovers.length !== n) this.showHint(false);
    if (what.map || what.insp) this.keepFading(cx);
  }
  // Brightness fades over 30 s and a running circle's clock ticks: once a
  // second the map is laid out again for the time that passed, only while
  // something on it is still fading, and the window is on screen.
  // Only while something fades does the map draw again (once a second); a
  // running process's clock in the Inspector or on the hint line ticks alone.
  warm() {
    const now = this.now(), pic = this.pic;
    return [...pic.files, ...pic.outside].some(f => f.last && now - f.last < FADE_MS + 1000)
      || pic.procs.some(p => p.ended && !p.running && now - p.ended < 6000);
  }
  ticking() {
    const it = this.find(this.sel), top = this.hovers.reduce((a, h) => !a || h.depth >= a.depth ? h : a, null)?.it;
    return Boolean((it?.kind === "circle" && it.pr?.running) || (top?.kind === "circle" && (top.pr?.running ?? true)) || (!it && this.pic?.procs.some(p => p.running)));
  }
  keepFading(cx) {
    if (this.fading || !this.L || this.closed) return;
    if (!this.warm() && !this.ticking()) return;
    this.fading = true;
    cx.timer.after(1000, cx => {
      this.fading = false;
      if (this.closed || !this.pic) return;
      if (hostWindow()?.visible === false) return;
      if (this.warm()) { this.relayout(); this.refresh({ map: true, insp: true, hint: true }, cx); }
      else { this.refresh({ insp: true, hint: true }, cx); }
    });
  }

  async commands(cx) {
    for (;;) {
      const c = await nextCommand();
      if (this.closed) return;
      if (c === "focus") this.kb.focus();
      else if (c === "back") this.back(cx);
      else if (c === "settings") this.settings(cx);
      else if (c === "watch") this.mark(cx);
    }
  }

  async close(_cx) {
    this.closed = true;
    PARTS.delete(this.pk);
    // The view as it was left (the space's zoom and place), for the next time it opens.
    this.canvas.save();
    // The owner has looked: the alert count starts again from now (close() has 250 ms).
    if (this.space && this.state === "ok") await core(["seen", "--space", this.space.id], 240);
  }

  // ---------------------------------------------------------------- the keyboard and the pointer

  claim(_cx) { if (!this.closed && !this.kb.is_focused()) this.kb.focus(); }
  press(cx) {
    // A press on the monitor's parts never drags the window (its block is window_drag).
    cx.stop_propagation();
    this.claim(cx);
  }
  // A key (chords are Herdr's): what keys.js's table says it does.
  onKey(e, cx) {
    const did = this.keyActs[keyAct(e)];
    if (!did) return;
    did(cx);
    cx.stop_propagation();
  }

  find(id) {
    const L = this.L;
    if (!L || !id) return null;
    if (id.startsWith("circle:")) { const c = L.circles.find(x => x.id === id.slice(7)); if (c) return { ...c, id, kind: "circle" };
      const pr = this.pic.procs.find(p => p.id === id.slice(7)); return pr ? { id, kind: "circle", pr, pid: pr.id } : null; }
    return L.order.find(x => x.id === id) ?? null;
  }
  select(id, cx, { reveal = false } = {}) {
    if (this.sel === id) return;
    this.sel = id;
    // (j k, [ ], a: the view follows the pick only when it would leave the view.)
    if (reveal) this.canvas.follow(this.find(id), cx);
    this.refresh({ map: true, insp: true }, cx);
  }
  pick(it, cx, e) {
    cx.stop_propagation();
    this.claim(cx);
    if (!it || !this.L) return;
    const id = it.kind === "circle" ? `circle:${it.pid ?? it.pr?.id ?? String(it.id).replace(/^circle:/, "")}` : it.id;
    const found = this.find(id);
    if (!found) return;
    // A folded folder opens on a click (as l): one comet-core folds is asked for with its files.
    if (found.kind === "folded" && !(this.noUnfold && byEngine(found))) { this.reopen(found, cx); return; }
    if (e?.click_count === 2 && (found.kind === "file" || found.kind === "out")) { this.select(id, cx); this.edit(cx); return; }
    if (e?.click_count === 2 && found.kind === "card") { this.toggleFold(found.path, true, cx); return; }
    this.select(id, cx);
  }
  clear(cx) {
    this.note = null;
    if (this.sel) this.select(null, cx); else this.showHint(true);
  }
  step(d, cx) {
    const order = this.L?.order ?? [];
    if (!order.length) return;
    const i = order.findIndex(x => x.id === this.sel);
    const j = i < 0 ? (d > 0 ? 0 : order.length - 1) : (i + d + order.length) % order.length;
    this.select(order[j].id, cx, { reveal: true });
  }
  circleStep(d, cx) {
    const list = (this.L?.circles ?? []).filter(c => c.running).sort((a, b) => a.pr.started - b.pr.started || (a.id < b.id ? -1 : 1));
    if (!list.length) { this.say("No circle is running", cx); return; }
    const i = list.findIndex(c => `circle:${c.id}` === this.sel);
    const j = i < 0 ? (d > 0 ? 0 : list.length - 1) : (i + d + list.length) % list.length;
    this.select(`circle:${list[j].id}`, cx, { reveal: true });
  }
  // The folder under the selection: the folder picked, or the one a picked file is in.
  folderOf(it) {
    if (!it || !this.L) return null;
    if (it.kind === "card" || it.kind === "folded") return it;
    if (it.kind !== "file") return null;
    const up = parentOf(it.path);
    return up ? this.L.order.find(x => x.path === up && (x.kind === "card" || x.kind === "folded")) ?? null : null;
  }
  fold(cx) {
    const f = this.folderOf(this.find(this.sel));
    if (!f) {
      const it = this.find(this.sel);
      this.say(!it ? "Pick a folder first (j k)" : it.kind === "file" ? "This file is in the project's own folder: nothing to fold"
        : "h folds a folder: pick one of the project's folders or files (j k)", cx);
      return;
    }
    if (f.kind === "folded") { this.select(f.id, cx); return; }
    this.toggleFold(f.path, true, cx);
  }
  unfold(cx) {
    const f = this.folderOf(this.find(this.sel));
    if (!f || f.kind !== "folded") { if (!f) this.say("Pick a folded folder first (j k)", cx); return; }
    this.reopen(f, cx);
  }
  // Folded folder IT open again. One the owner folded, or the box budget did (kept open from
  // now on: other folders fold first), is laid out at once. One comet-core folds (git ignores
  // it, or it's big or deep) has no files in the picture: it's asked for with them, on every
  // call from now on (`next --unfold PATH`), and the current picture comes at once.
  reopen(it, cx) {
    const path = it.path;
    // (A folder deleted while watched stays a while crossed out: nothing to open.)
    if (it.gone) { this.select(it.id, cx); this.say(`${shown(path)}/ was deleted`, cx); return; }
    if (byEngine(it)) {
      if (this.noUnfold) { this.say(`${shown(path)}/ is folded by comet-core, and this comet-core can't list its files (it doesn't know next --unfold)`, cx); return; }
      this.folded.delete(path);
      this.open.add(path);
      this.unfolded.add(path);
      this.sel = `dir:${path}`;
      this.askNow();
      this.say(`Opening ${shown(path)}/: asking comet-core for its files`, cx);
      this.refresh({ map: true, insp: true }, cx);
      return;
    }
    this.open.add(path);
    this.toggleFold(path, false, cx);
    const now = this.L.byPath.get(path);
    if (now?.kind === "folded") this.say(`${shown(path)}/ holds more than the map draws at once (${files(now)}): it stays folded`, cx);
  }
  // The current picture at once, with the folders to unfold as they are now (the call waiting is left).
  askNow() {
    this.asap = true;
    this.wake?.();
  }
  toggleFold(path, fold, cx) {
    if (fold) { this.folded.add(path); this.open.delete(path); } else this.folded.delete(path);
    // A folder comet-core folds, opened and now folded again: asked for without its files (at once).
    if (fold && this.unfolded.delete(path)) this.askNow();
    this.sel = `dir:${path}`;
    this.relayout();
    this.refresh({ map: true, insp: true, hint: true }, cx);
  }
  // Enter: the picked file in $EDITOR, in a new tab of the space (RAM's Files' way).
  edit(cx) {
    const it = this.find(this.sel);
    if (!it || (it.kind !== "file" && it.kind !== "out")) { this.say("Enter opens a file: pick one first (j k)", cx); return; }
    if (it.kind === "out" && it.count) { this.say(`${shown(it.path)} is ${num(it.count)} files: Enter opens one file`, cx); return; }
    if (it.gone) { this.say(`${shown(it.path)} was deleted`, cx); return; }
    if (it.sensitive) { this.say(`${shown(it.path)} is a sensitive file: comet doesn't open it`, cx); return; }
    const path = it.kind === "file" ? `${this.pic.space.folder}/${it.path}` : it.path;
    const at = path.startsWith("/") ? { folder: parentOf(path) } : {};
    try {
      run("tab.new", { space: this.space.id, name: baseName(path), argv: ["exec", "sh", "-c", EDIT, "sh", path], ...at });
      this.say(`Opened ${shown(it.path)} in your editor: a new tab in ${shown(this.space.name)} (← to see it)`, cx);
    } catch (err) { this.say(`Couldn't open ${shown(it.path)}: ${hostWords(err)}`, cx); }
    // The new tab's terminal takes the keyboard, out of sight: take it back.
    cx.timer.after(120, cx => this.claim(cx));
  }
  // w and the mark: watched all the time, on or off (comet-core always ID on|off).
  mark(cx) {
    if (!this.space || this.state === "remote") { this.say("comet watches this machine's spaces only", cx); return; }
    const on = !(this.always ?? this.pic?.space?.always ?? false);
    this.marked = Date.now();
    this.always = on;
    this.refresh({ top: true }, cx);
    cx.spawn(async cx => {
      const a = await core(["always", this.space.id, on ? "on" : "off"]);
      if (this.closed) return;
      if (a.ok && a.answer.kind === "always") {
        this.always = (a.answer.spaces ?? []).includes(this.space.id);
        this.say(this.always ? `${shown(this.space.name)} is watched all the time now` : `${shown(this.space.name)} is watched only while this monitor is open`, cx);
      } else {
        // Not changed: the mark back as it was, and why (a slow comet-core isn't one that isn't there).
        this.always = !on;
        const why = a.code === "timeout" ? `comet-core took longer than ${a.secs} s to answer and was stopped` : trouble(a.code ?? "garbled", a, this.platform).hint;
        this.say(`Watched all the time stays ${on ? "off" : "on"}: ${why}`, cx);
      }
      this.marked = Date.now();
      this.refresh({ top: true }, cx);
    });
  }
  settings(cx) {
    try { openSettings(); } catch (err) { this.say(`Couldn't open comet's settings: ${hostWords(err)}`, cx); }
  }
  // ← RAM (and ^b M, the prefix mod's): back to the layout the monitor came from (shared comet.back),
  // or, when that's unset, gone or comet itself, to RAM when there's a ram layout, else to main.
  backTo() {
    const names = layouts() ?? [], b = shared("comet.back");
    if (typeof b === "string" && b && b !== "comet" && names.includes(b)) return b;
    return names.includes("ram") ? "ram" : "main";
  }
  back(cx) {
    try { run("layout.switch", { name: this.backTo() }); } catch (err) { this.say(`Couldn't go back: ${hostWords(err)}`, cx); }
  }
  // a and the alert count: the newest alert's file.
  alerts(cx) {
    const list = this.pic?.alerts ?? [];
    if (!list.length) { this.say("No alerts", cx); return; }
    const a = [...list].sort((x, y) => y.at - x.at)[0], it = this.L?.where(a.path);
    if (it) this.select(it.id, cx, { reveal: true });
    else this.select(`circle:${a.proc}`, cx, { reveal: true });
  }

  // ---------------------------------------------------------------- the hint line

  // A message on the hint line (what a key or click just did): it stays 6 s, over the
  // words of the part under the pointer, until the pointer moves onto another part.
  say(text, cx) {
    this.note = { text, until: Date.now() + NOTE_MS, on: this.topHover()?.el ?? null };
    this.showHint(true);
    cx?.timer?.after(NOTE_MS + 50, () => this.showHint(true));
  }
  // The parts under the pointer, each by its element's id (a circle's core and tag are two).
  // GPUI reports each part's entry and exit, top part first: they're kept until their exit
  // (or until the part goes away), and the deepest one speaks.
  hover(it, depth, on, _cx, el = it.id) {
    const rest = this.hovers.filter(h => h.el !== el);
    this.hovers = on ? [...rest, { it, depth, el }] : rest;
    const top = this.topHover(), drop = Boolean(this.note && top && this.note.on !== top.el);
    if (drop) this.note = null;
    this.showHint(drop);
  }
  topHover() { return this.hovers.reduce((a, h) => !a || h.depth >= a.depth ? h : a, null); }
  showHint(force) {
    const top = this.topHover();
    const H = top ? this.hintOf(top.it) : null, key = JSON.stringify(H);
    if (!force && key === this.hintKey) return;
    this.hintKey = key;
    this.H = H;
    this.hint.set_props({ key: this.pk });
  }
  hintOf(it) {
    const pic = this.pic, now = this.now(), space = shown(this.space?.name ?? "");
    switch (it.kind) {
      case "space": return { text: `${space} · ${shown(tilde(this.space?.folder ?? "", this.home))}${this.space?.machine ? ` on ${this.space.machine}` : ""} · the space this monitor watches` };
      case "alerts": {
        const byId = procsById(pic), list = [...(pic?.alerts ?? [])].sort((a, b) => b.at - a.at);
        const n = pic?.unseen ?? 0, a = list[0];
        const what = a ? `: ${who(byId.get(a.proc), pic, byId)} touched ${shown(a.path)}` : "";
        return { text: `${num(n)} ${n === 1 ? "alert" : "alerts"} since you last looked${what}`, click: "show the newest", key: "a" };
      }
      case "missed": return { text: `missed ${num(pic?.missed ?? 0)}: the watcher dropped that many events because comet-core fell behind, so some touches aren't on the map` };
      case "mark": {
        if (this.state === "remote") return { text: `${space} is ${this.space.machine ? `on ${this.space.machine}` : "on another machine"}: comet watches this machine's spaces only` };
        const on = this.always ?? pic?.space?.always ?? false;
        return on ? { text: `Watched all the time: on · comet keeps ${space}'s record even while this monitor is closed`, click: "turn it off", key: "w" }
          : { text: `Watched all the time: off · ${space} is watched only while this monitor is open`, click: "turn it on", key: "w" };
      }
      case "gear": return { text: "comet's settings: which events are watched, and the trail's length", click: "open", key: "o" };
      case "back": return { text: `Back to ${this.backTo() === "ram" ? "RAM" : this.backTo()}`, click: "go back", key: "^b M" };
      case "band": return { text: `Outside ${space}: files outside the project · ${num(pic?.hidden_reads ?? 0)} reads of the system's own files aren't drawn` };
      case "command": return { text: it.text };
      case "more": return { text: `${num(it.count)} more ${it.what} aren't drawn, to keep the map quick` };
      case "canvas": return this.canvas.hint(it);
      case "win": return { text: { "window.minimize": "Minimize the window", "window.maximize": "Maximize the window, or back", "window.close": "Close the window" }[it.command], click: "do it" };
      default: {
        if (!pic) return null;
        const found = it.kind === "circle" ? this.find(`circle:${it.pid ?? it.pr?.id ?? String(it.id).replace(/^circle:/, "")}`) : this.find(it.id) ?? it;
        const h = hintFor(found ?? it, pic, now);
        if (!h) return null;
        // A double-click opens a file (not a sensitive or a deleted one, nor a group of files) and folds a folder.
        if ((found?.kind === "file" || (found?.kind === "out" && !found.count)) && !found.sensitive && !found.gone) h.double = "open in $EDITOR";
        if (found?.kind === "card") h.double = "fold";
        if (found?.kind === "folded" && !found.gone && !(this.noUnfold && byEngine(found))) h.click = "unfold";
        if (found?.kind === "folded" && this.L?.auto?.has(found.path)) h.text = h.text.replace(", folded", ", folded to keep the map quick");
        return h;
      }
    }
  }

  // ---------------------------------------------------------------- the parts

  drawTop(_cx) {
    const pic = this.pic, s = this.space;
    const name = s ? `${shown(pic?.space?.name ?? s.name)}${s.machine ? ` @${s.machine}` : ""}` : "comet";
    // Room for macOS's window buttons (about 100 points whatever the zoom); elsewhere a margin, and
    // the window's own buttons where the system draws none.
    const mac = this.platform === "macos";
    return topBar({ left: mac ? Math.ceil(100 / (this.zoom || 1)) : 16 * U, name, unseen: pic?.unseen ?? 0, missed: pic?.missed ?? 0,
      always: Boolean(this.always ?? pic?.space?.always), backName: this.backTo(), buttons: !mac && Boolean(this.buttons) }, this.act);
  }
  drawMap(_cx, part) {
    const L = this.L;
    let body = null;
    if (!L) { const t = trouble(this.state, this.state === "remote" ? this.space : this.problem ?? {}, this.platform); body = notice(t.line, t.sub); }
    return this.canvas.el(L, part, body);
  }
  // The map's parts at the view's zoom, in its region (the canvas moves them): no handlers of their own, the
  // canvas finds what's under the pointer (canvas.js). Then the hover light, then the circles above them.
  drawWorld(_cx) {
    return this.L ? mapContent(this.L, { act: null, sel: this.sel, home: p => tilde(p, this.home), view: this.canvas.view() }) : div();
  }
  drawLight(_cx) { return this.canvas.lightEl(); }
  drawCircles(_cx) {
    return this.L ? circlesContent(this.L, { act: null, sel: this.sel, view: this.canvas.view() }) : div();
  }
  drawInsp(_cx) {
    return inspector(this.D, this.act, this.inspW());
  }
  // What the Inspector shows: the picked part, or the space when nothing is picked.
  describe() {
    const pic = this.pic, now = this.now();
    if (!pic) return null;
    const it = this.find(this.sel);
    return !it ? inspectSpace(pic, now) : it.kind === "circle" ? inspectProc(it.pr, pic, this.L, now) : inspectBox(it, pic, now);
  }
  drawHint(_cx) {
    const H = this.H;
    if (this.note && Date.now() < this.note.until) return hintLine({ text: this.note.text, click: null }, KEYS, this.winW);
    if (H) {
      const click = [H.click ? H.click : null, H.double ? `double-click  ${H.double}` : null].filter(Boolean).join("  \u00b7  ");
      return hintLine({ text: H.text, click: click ? `${click}${H.key ? `  ${H.key}` : ""}` : H.key ? H.key : null, plain: !H.click }, KEYS, this.winW);
    }
    if (this.state !== "ok") return hintLine({ text: trouble(this.state, this.state === "remote" ? this.space : this.problem ?? {}, this.platform).hint, click: null }, KEYS, this.winW);
    // (A picture on the map, comet-core slow or not ready with the next one: said calmly where the keys go.)
    if (this.lag) return hintLine({ text: this.lag, click: null }, KEYS, this.winW);
    return hintLine(null, KEYS, this.winW);
  }
  inspW() { return Math.max(180 * U, Math.min(INSP_W, this.winW * 0.28, this.winW - MAP_MIN - 3 * EDGE)); }

  sized(size, cx) {
    const z = Number(hostSettings()?.zoom) || 1, w = size.width / z;
    const old = this.winW;
    this.zoom = z;
    this.winW = w;
    if (Math.abs(old - w) > 0.5) { cx.notify(); this.refresh({ top: true, insp: true, hint: true }, cx); }
  }
  mapSized(size, cx) {
    const z = Number(hostSettings()?.zoom) || 1, w = size.width / z;
    if (Math.abs(w - this.mapW) < 1) return;
    this.mapW = w;
    this.relayout();
    this.refresh({ map: true }, cx);
  }

  render(cx) {
    // A popup over the monitor closed (comet's settings, the prefix mod's ^b bar: shared comet.kb's
    // `at` is newer than the last one seen): Herdr gave the keyboard to the window; take it back.
    const kb = kbAt(shared(KB_BACK));
    if (kb > this.kbAt) { this.kbAt = kb; cx.timer.after(0, cx => this.claim(cx)); }
    // Back on screen (the window was hidden or covered): draw the fades as they are now.
    const vis = hostWindow()?.visible !== false;
    if (vis && this.wasVisible === false && this.pic) cx.timer.after(0, cx => { this.relayout(); this.refresh({ map: true, insp: true, hint: true }, cx); });
    this.wasVisible = vis;
    return v_flex().id("comet").size_full().bg(BG).text_color(FG)
      .track_focus(this.kb).key_context("Comet").on_key_down((e, cx) => this.onKey(e, cx))
      .on_mouse_down("left", (_e, cx) => this.claim(cx))
      .on_mouse_move((_e, cx) => this.claim(cx))
      .on_size_change((size, cx) => this.sized(size, cx))
      .child(this.top)
      .child(h_flex().id("comet-body").flex_1().min_h(0).w_full().gap(GAP).px(EDGE).py(GAP).on_mouse_down("left", (_e, cx) => this.press(cx))
        .child(div().id("comet-map").flex_1().min_w(0).h_full().on_size_change((size, cx) => this.mapSized(size, cx)).child(this.map))
        .child(div().id("comet-insp").flex_none().w(this.inspW()).h_full().child(this.insp)))
      .child(this.hint);
  }
}
// What the top bar shows, to tell whether a picture changed it.
const topKey = p => JSON.stringify([p.space?.name, p.space?.always, p.unseen, p.missed]);

export default class Comet extends View {
  init(_p, cx) {
    const p = props() ?? {};
    if (p.role === "settings") this.window = new SettingsWindow(cx, p);
    else this.monitor = new Monitor(cx);
  }
  render(cx) { return this.window ? this.window.render(cx) : this.monitor.render(cx); }
  async close(cx) {
    if (this.monitor) await this.monitor.close(cx);
    else if (this.window) setShared(KB_BACK, { at: Date.now() });
  }
}
export { PARTS };
