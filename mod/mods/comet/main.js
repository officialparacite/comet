// Comet's monitor (DESIGN.md §8): the one block of the layout `comet`, for
// the space shown when it opened. A task asks comet-core for the space's
// picture again and again (`next --space ID --after SEQ`), keeps the newest,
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
// a click on the map's empty space clears the selection.
import { View, div } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { props, spaces, shared, run, layouts, nextCommand, checking, home, window as hostWindow, settings as hostSettings } from "herdr";
import { layout } from "./layout.js";
import { hintFor, inspectProc, inspectBox, inspectSpace, shown, who, procsById } from "./words.js";
import { mapContent, probeFor, notice, topBar, hintLine, inspector } from "./draw.js";
import { core, trouble } from "./engine.js";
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
export const EDIT = 'p=$1; case $p in "~"/*) p=$HOME/${p#"~/"};; "\\$TMPDIR"/*) p=${TMPDIR%/}/${p#"\\$TMPDIR/"};; esac; '
  + 'eval "exec ${VISUAL:-${EDITOR:-vi}} \\"\\$p\\""';
// The keys the hint line lists while the pointer is on nothing.
export const KEYS = [["j k", "box"], ["[ ]", "circle"], ["l h", "unfold/fold"], ["\u23ce", "open"], ["w", "watch"], ["o", "settings"],
  ["a", "alert"], ["esc", "clear"], ["^b M", "back"]];
export const NOTE_MS = 6000;

class Part extends View {
  init(p) { this.key = p?.key; }
  render(cx) { return PARTS.get(this.key)?.[this.constructor.draw]?.(cx, this) ?? div(); }
}
class TopPart extends Part { static draw = "drawTop"; }
class InspPart extends Part { static draw = "drawInsp"; }
class HintPart extends Part { static draw = "drawHint"; }
class MapPart extends Part {
  static draw = "drawMap";
  init(p) {
    super.init(p);
    this.scroll = ScrollHandle.new();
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
    this.pic = null;
    this.got = 0;
    this.seq = null;
    this.L = null;
    this.sel = null;
    this.hovers = [];
    this.H = null;
    this.note = null;
    this.folded = new Set();
    this.mapW = 1200;
    this.winW = 1600;
    this.zoom = 1;
    this.always = null;
    this.closed = false;
    this.fading = null;
    this.kb = cx.focus_handle();
    this.act = {
      hover: (it, depth, on, cx) => this.hover(it, depth, on, cx), press: cx => this.press(cx), pick: (it, cx, e) => this.pick(it, cx, e),
      alerts: cx => this.alerts(cx), mark: cx => this.mark(cx), settings: cx => this.settings(cx), back: cx => this.back(cx),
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

  // The time on the picture's clock (the engine's), now.
  now() { return this.pic ? this.pic.at + (Date.now() - this.got) : Date.now(); }

  async loop(cx) {
    for (;;) {
      if (this.closed) return;
      // While the window isn't on screen the space stays open (the engine
      // counts it open while it's asked within 25 s), asked slowly.
      if (this.pic && hostWindow()?.visible === false) await cx.sleep(2000);
      const args = ["next", "--space", this.space.id];
      if (this.seq !== null) args.push("--after", String(this.seq));
      const a = await core(args, 35000);
      if (this.closed) return;
      if (a.ok && a.answer.kind === "picture") { this.take(a.answer, cx); continue; }
      this.fail(a.ok ? { code: "garbled", message: `comet-core answered ${a.answer.kind}` } : a, cx);
      await cx.sleep(a.code === "missing" ? 10000 : 3000);
    }
  }
  // The engine's picture: always the newest it has (an engine started again
  // counts from 1: its pictures are taken all the same, and asked after).
  take(pic, cx) {
    for (const k of ["files", "outside", "procs", "alerts"]) if (!Array.isArray(pic[k])) pic[k] = [];
    const before = this.pic;
    this.pic = pic;
    this.got = Date.now();
    this.seq = Number(pic.seq) || 0;
    this.state = "ok";
    this.problem = null;
    if (pic.space && typeof pic.space.always === "boolean") this.always = pic.space.always;
    this.relayout();
    this.refresh({ top: !before || topKey(before) !== topKey(pic), map: true, insp: true, hint: true }, cx);
  }
  fail(a, cx) {
    const had = this.state;
    this.state = a.code;
    this.problem = a;
    if (this.pic && (a.code === "timeout" || a.code === "garbled")) { this.state = "ok"; return; }
    if (this.pic) { this.pic = null; this.L = null; this.seq = null; }
    if (had !== this.state) this.refresh({ top: true, map: true, insp: true, hint: true }, cx);
  }
  relayout() {
    if (!this.pic) { this.L = null; return; }
    this.L = layout(this.pic, { width: this.mapW, folded: this.folded, now: this.now() });
    if (this.sel && !this.find(this.sel)) this.sel = null;
  }
  // Rebuilds the parts named (each a nested view) and keeps the fades going.
  refresh(what, cx) {
    if (what.top) this.top.set_props({ key: this.pk });
    if (what.map) this.map.set_props({ key: this.pk });
    if (what.insp) this.insp.set_props({ key: this.pk });
    if (what.hint) this.showHint(true);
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
  onKey(e, cx) {
    const m = e.modifiers ?? {};
    if (m.control || m.platform || m.alt || m.function) return;
    const k = e.keystroke;
    const did = {
      j: () => this.step(1, cx), down: () => this.step(1, cx), k: () => this.step(-1, cx), up: () => this.step(-1, cx),
      "]": () => this.circleStep(1, cx), "[": () => this.circleStep(-1, cx),
      l: () => this.unfold(cx), right: () => this.unfold(cx), h: () => this.fold(cx), left: () => this.fold(cx),
      enter: () => this.edit(cx), w: () => this.mark(cx), o: () => this.settings(cx), a: () => this.alerts(cx), escape: () => this.clear(cx),
    }[k];
    if (!did) return;
    did();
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
    this.refresh({ map: true, insp: true }, cx);
    if (reveal) this.mapPart?.scroll?.scroll_to_item(1);
  }
  pick(it, cx, e) {
    cx.stop_propagation();
    this.claim(cx);
    if (!it || !this.L) return;
    const id = it.kind === "circle" ? `circle:${it.pid ?? it.pr?.id ?? String(it.id).replace(/^circle:/, "")}` : it.id;
    const found = this.find(id);
    if (!found) return;
    // A folded folder the owner folded opens again on a click (as l).
    if (found.kind === "folded" && this.folded.has(found.path)) { this.toggleFold(found.path, false, cx); return; }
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
    if (!f) { this.say(this.sel ? "This file is in the project's own folder: nothing to fold" : "Pick a folder first (j k)", cx); return; }
    if (f.kind === "folded") { this.select(f.id, cx); return; }
    this.toggleFold(f.path, true, cx);
  }
  unfold(cx) {
    const f = this.folderOf(this.find(this.sel));
    if (!f || f.kind !== "folded") { if (!f) this.say("Pick a folded folder first (j k)", cx); return; }
    if (this.folded.has(f.path)) { this.toggleFold(f.path, false, cx); return; }
    this.say(`${shown(f.path)}/ is folded by comet-core (git ignores it, or it's big or deep): its files aren't in the picture`, cx);
  }
  toggleFold(path, fold, cx) {
    if (fold) this.folded.add(path); else this.folded.delete(path);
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
    } catch (err) { this.say(`Couldn't open ${shown(it.path)}: ${err?.message ?? err}`, cx); }
    // The new tab's terminal takes the keyboard, out of sight: take it back.
    cx.timer.after(120, cx => this.claim(cx));
  }
  // w and the mark: watched all the time, on or off (comet-core always ID on|off).
  mark(cx) {
    if (!this.space || this.state === "remote") { this.say("comet watches this machine's spaces only", cx); return; }
    const on = !(this.always ?? this.pic?.space?.always ?? false);
    cx.spawn(async cx => {
      const a = await core(["always", this.space.id, on ? "on" : "off"]);
      if (this.closed) return;
      if (a.ok && a.answer.kind === "always") {
        this.always = (a.answer.spaces ?? []).includes(this.space.id);
        this.say(this.always ? `${shown(this.space.name)} is watched all the time now` : `${shown(this.space.name)} is watched only while this monitor is open`, cx);
      } else this.say(trouble(a.code ?? "garbled", a).hint, cx);
      this.refresh({ top: true }, cx);
    });
  }
  settings(cx) {
    try { openSettings(); } catch (err) { this.say(`Couldn't open comet's settings: ${err?.message ?? err}`, cx); }
  }
  // ← RAM (and ^b M, the prefix mod's): back to the layout the monitor came from.
  backTo() {
    const names = layouts() ?? [], b = shared("comet.back");
    if (typeof b === "string" && b && b !== "comet" && names.includes(b)) return b;
    return names.includes("ram") || !names.length ? "ram" : names.includes("main") ? "main" : names[0];
  }
  back(cx) {
    try { run("layout.switch", { name: this.backTo() }); } catch (err) { this.say(`Couldn't go back: ${err?.message ?? err}`, cx); }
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

  say(text, cx) {
    this.note = { text, until: Date.now() + NOTE_MS };
    this.showHint(true);
    cx?.timer?.after(NOTE_MS + 50, () => this.showHint(true));
  }
  hover(it, depth, on, _cx) {
    const rest = this.hovers.filter(h => h.it.id !== it.id);
    this.hovers = on ? [...rest.filter(h => h.depth < depth), { it, depth }] : rest;
    this.showHint(false);
  }
  showHint(force) {
    const top = this.hovers.reduce((a, h) => !a || h.depth >= a.depth ? h : a, null);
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
        const on = this.always ?? pic?.space?.always ?? false;
        return on ? { text: `Watched all the time: on · comet keeps ${space}'s record even while this monitor is closed`, click: "turn it off", key: "w" }
          : { text: `Watched all the time: off · ${space} is watched only while this monitor is open`, click: "turn it on", key: "w" };
      }
      case "gear": return { text: "comet's settings: which events are watched, and the trail's length", click: "open", key: "o" };
      case "back": return { text: `Back to ${this.backTo() === "ram" ? "RAM" : this.backTo()}`, click: "go back", key: "^b M" };
      case "band": return { text: `Outside ${space}: files outside the project · ${num(pic?.hidden_reads ?? 0)} reads of the system's own files aren't drawn` };
      case "command": return { text: it.text };
      default: {
        if (!pic) return null;
        const found = it.kind === "circle" ? this.find(`circle:${it.pid ?? it.pr?.id ?? String(it.id).replace(/^circle:/, "")}`) : this.find(it.id) ?? it;
        const h = hintFor(found ?? it, pic, now);
        if (!h) return null;
        if (found?.kind === "file") h.double = "open in $EDITOR";
        if (found?.kind === "card") h.double = "fold";
        if (found?.kind === "folded" && this.folded.has(found.path)) h.click = "unfold";
        return h;
      }
    }
  }

  // ---------------------------------------------------------------- the parts

  drawTop(_cx) {
    const pic = this.pic, s = this.space;
    const name = s ? `${shown(pic?.space?.name ?? s.name)}${s.machine ? ` @${s.machine}` : ""}` : "comet";
    return topBar({ left: Math.ceil(100 / (this.zoom || 1)), name, unseen: pic?.unseen ?? 0, missed: pic?.missed ?? 0,
      always: Boolean(this.always ?? pic?.space?.always), backName: this.backTo() }, this.act);
  }
  drawMap(_cx, part) {
    const L = this.L;
    let body;
    if (!L) { const t = trouble(this.state, this.state === "remote" ? this.space : this.problem ?? {}); body = notice(t.line, t.sub); }
    else body = mapContent(L, { act: this.act, sel: this.sel, home: p => tilde(p, this.home) });
    let el = div().id("map-scroll").size_full().overflow_scroll()
      .on_mouse_down("left", (_e, cx) => this.press(cx))
      .on_click((_e, cx) => this.clear(cx))
      .child(body).child(probeFor(L, this.sel));
    if (part?.scroll) el = el.track_scroll(part.scroll);
    return el;
  }
  drawInsp(_cx) {
    const pic = this.pic, now = this.now(), w = this.inspW();
    let D = null;
    if (pic) {
      const it = this.find(this.sel);
      D = !it ? inspectSpace(pic, now) : it.kind === "circle" ? inspectProc(it.pr, pic, this.L, now) : inspectBox(it, pic, now);
    }
    return inspector(D, this.act, w);
  }
  drawHint(_cx) {
    const H = this.H;
    if (H) {
      const click = [H.click ? H.click : null, H.double ? `double-click  ${H.double}` : null].filter(Boolean).join("  \u00b7  ");
      return hintLine({ text: H.text, click: click ? `${click}${H.key ? `  ${H.key}` : ""}` : H.key ? H.key : null, plain: !H.click }, KEYS, this.winW);
    }
    if (this.note && Date.now() < this.note.until) return hintLine({ text: this.note.text, click: null }, KEYS, this.winW);
    if (this.state !== "ok") return hintLine({ text: trouble(this.state, this.state === "remote" ? this.space : this.problem ?? {}).hint, click: null }, KEYS, this.winW);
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
      .child(h_flex().id("comet-body").flex_1().min_h(0).w_full().gap(GAP).px(EDGE).py(GAP)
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
  async close(cx) { if (this.monitor) await this.monitor.close(cx); }
}
export { PARTS };
