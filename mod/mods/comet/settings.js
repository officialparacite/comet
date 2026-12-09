// Comet's settings window (DESIGN.md §9), laid out like RAM's and Herdr's
// own: its sections on the left (Watch, Map), the picked one's settings on
// the right, each a row with what it is, what it costs or does, and its
// control. Watch lists the event kinds `comet-core settings` names, each on
// or off (a kind whose watcher isn't installed says so and stays off); Map
// holds the trail's length, 2 to 50. Every change is a comet-core command
// (contract.md), whose answer is drawn as it comes. Opened by the monitor's
// gear or `,`; Esc (Herdr's) or its ✕ closes it. Keys: ↑↓ or j k move,
// ←→ or h l change section, Enter or Space switch the row, - and + the
// trail's length.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { closeOverlay, openOverlay, props, shared, setShared, checking, window as hostWindow } from "herdr";
import { core, trouble } from "./engine.js";
import { U, FG, MUTED, DIM, AMBER, CYAN, RAISED, HOVER, POPOVER, FRAME_STROKE, CLEAR, ICON, num } from "./look.js";

export const SETTINGS_TOP = "comet.settings.top";
export const TRAIL_MIN = 2, TRAIL_MAX = 50;
const BORDER = FRAME_STROKE, INPUT = "#3f6b52";
// What each kind of event is, in a line (DESIGN.md §6).
const ABOUT = {
  close: "Counts a file opened to write as written only once its close says it really changed.",
  write: "Every write call a program makes, not only its opening of the file.",
  readdir: "Programs listing what's in a folder.",
  stat: "Programs reading files' details (size, dates, kind): a great many events.",
};

export function openSettings() {
  const at = Date.now();
  setShared(SETTINGS_TOP, at);
  openOverlay({ mod: "comet", kind: "dialog", width: 0.64, height: 0.62, props: { role: "settings", at } });
}

const stop = (_e, cx) => cx.stop_propagation();

export class SettingsWindow {
  constructor(cx, p) {
    this.at = p?.at ?? 0;
    this.section = 0;
    this.row = 0;
    this.answer = null;
    this.problem = null;
    this.busy = false;
    this.hover = null;
    this.leaving = false;
    this.platform = hostWindow()?.platform ?? "macos";
    this.handle = cx.focus_handle();
    this.handle.focus();
    if (!checking()) cx.spawn(async cx => this.ask(["settings"], cx));
  }

  // One comet-core settings command; its answer is what the window shows.
  async ask(args, cx) {
    this.busy = true;
    const a = await core(args);
    this.busy = false;
    if (a.ok && a.answer.kind === "settings") { this.answer = a.answer; this.problem = null; }
    else this.problem = a.ok ? { code: "garbled", message: `comet-core answered ${a.answer.kind}` } : a;
    cx.notify();
  }
  change(args, cx) {
    if (this.busy) return;
    cx.spawn(async cx => this.ask(["settings", ...args], cx));
  }

  // The sections, each a list of rows: { id, title, about, kind: "switch"|"steps", on, can, act }.
  sections() {
    const a = this.answer;
    const kinds = (a?.kinds ?? []).map(k => {
      const rate = k.on && Number.isFinite(k.rate) ? `${num(k.rate)} events a second` : null;
      const cost = [k.cost, rate].filter(Boolean).join(" \u00b7 ");
      const can = k.installed || k.on;
      return { id: `kind-${k.kind}`, title: k.name[0].toUpperCase() + k.name.slice(1), about: ABOUT[k.kind] ?? "", cost,
        note: k.installed ? null : "Its watcher isn't installed, so it can't be switched on.", type: "switch", on: Boolean(k.on), can,
        act: cx => this.change(["kind", k.kind, k.on ? "off" : "on"], cx) };
    });
    const trail = a?.trail ?? 8;
    return [
      { id: "watch", name: "Watch", icon: ICON.eye, about: "The kinds of events comet watches besides the default ones. One watcher serves every space, so a kind costs the same whichever space shows it.",
        rows: kinds },
      { id: "map", name: "Map", icon: ICON.gear, about: "How the map draws what happened.",
        rows: [{ id: "trail", title: "Trail length", about: "How many of its last files each circle's trail shows, however long ago: more shows a more detailed trail.",
          cost: `${TRAIL_MIN} to ${TRAIL_MAX}, ${8} at first`, type: "steps", value: trail, can: true,
          less: cx => trail > TRAIL_MIN && this.change(["trail", String(trail - 1)], cx),
          more: cx => trail < TRAIL_MAX && this.change(["trail", String(trail + 1)], cx) }] },
    ];
  }

  close() {
    this.leaving = true;
    const o = props()?.overlay;
    if (o) closeOverlay(o);
  }

  key(e, cx) {
    const list = this.sections(), s = list[this.section], rows = s.rows, k = e.key, ch = e.key_char ?? "";
    let done = true;
    if (k === "down" || k === "j") this.row = Math.min(Math.max(0, rows.length - 1), this.row + 1);
    else if (k === "up" || k === "k") this.row = Math.max(0, this.row - 1);
    else if (k === "right" || k === "l") { this.section = Math.min(list.length - 1, this.section + 1); this.row = 0; }
    else if (k === "left" || k === "h") { this.section = Math.max(0, this.section - 1); this.row = 0; }
    else if (k === "enter" || k === "space") { const r = rows[this.row]; if (r?.type === "switch" && r.can) r.act(cx); }
    else if (ch === "-" || k === "-") { const r = rows[this.row]; if (r?.type === "steps") r.less(cx); else done = false; }
    else if (ch === "+" || ch === "=" || k === "=" || k === "+") { const r = rows[this.row]; if (r?.type === "steps") r.more(cx); else done = false; }
    else done = false;
    if (!done) return;
    cx.stop_propagation();
    cx.notify();
  }

  said(id, text, key = "") {
    return (on, cx) => {
      if (on) this.hover = { id, text, key };
      else if (this.hover?.id === id) this.hover = null;
      cx.notify();
    };
  }

  rowEl(r, cursor, rows) {
    const control = r.type === "switch"
      ? div().id(`settings-${r.id}`).size(18 * U).flex_none().flex().items_center().justify_center().rounded(4)
        .border(1).border_color(r.on ? AMBER : INPUT).when(r.on, e => e.bg(AMBER)).opacity(r.can ? 1 : 0.4)
        .children(r.on ? [svg(ICON.check).size(12 * U).text_color("#0a100d")] : [])
      : h_flex().flex_none().gap(6 * U).items_center()
        .child(this.stepper(`settings-trail-less`, ICON.minus, r.value > TRAIL_MIN, cx => r.less(cx), `Trail length: ${r.value} · Click: one less`))
        .child(div().id("settings-trail-value").w(34 * U).text_center().text_size(13 * U).font_weight(600).text_color(FG).child(String(r.value)))
        .child(this.stepper(`settings-trail-more`, ICON.plus, r.value < TRAIL_MAX, cx => r.more(cx), `Trail length: ${r.value} · Click: one more`));
    const state = r.type === "switch" ? (r.on ? "on" : "off") : String(r.value);
    const verb = r.type === "switch" ? (!r.can ? "its watcher isn't installed" : r.on ? "Click: switch it off" : "Click: switch it on") : "- and + change it";
    const el = h_flex().id(`settings-row-${r.id}`).relative().w_full().gap(14 * U).px(10 * U).py(9 * U).items_center().rounded(3)
      .border_b(1).border_color(BORDER).hover(st => st.bg(HOVER))
      .on_hover(this.said(`settings-row-${r.id}`, `${r.title}: ${state} · ${verb}`, r.type === "switch" ? "enter" : "- +"))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.row = rows.findIndex(x => x.id === r.id); if (r.type === "switch" && r.can) r.act(cx); cx.notify(); })
      .child(v_flex().flex_1().min_w(0).gap(3 * U)
        .child(div().text_size(12 * U).text_color(FG).child(r.title))
        .child(div().text_size(10.5 * U).text_color(DIM).child(r.about))
        .when(Boolean(r.cost), e => e.child(div().text_size(10.5 * U).text_color(MUTED).child(r.cost)))
        .when(Boolean(r.note), e => e.child(div().text_size(10.5 * U).text_color(AMBER).child(r.note))))
      .child(control);
    return r.id === cursor ? el.child(div().absolute().top(0).left(0).right(0).bottom(0).rounded(3).border(1).border_color(CYAN)) : el;
  }
  stepper(id, icon, can, act, text) {
    return div().id(id).size(24 * U).flex_none().flex().items_center().justify_center().rounded(4).border(1).border_color(INPUT)
      .opacity(can ? 1 : 0.35).hover(st => st.bg(RAISED))
      .on_hover(this.said(id, text, id.endsWith("less") ? "-" : "+"))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); if (can) act(cx); cx.notify(); })
      .child(svg(icon).size(12 * U).text_color(FG));
  }

  render(cx) {
    const p = props() ?? {};
    if (p.at && shared(SETTINGS_TOP) !== p.at && !this.leaving) { this.leaving = true; cx.spawn(async () => this.close()); }
    const list = this.sections();
    this.section = Math.max(0, Math.min(this.section, list.length - 1));
    const s = list[this.section], rows = s.rows;
    this.row = Math.max(0, Math.min(this.row, rows.length - 1));
    const cursor = rows[this.row]?.id;
    const tab = (x, k) => {
      const on = k === this.section;
      return h_flex().id(`settings-section-${x.id}`).h(30 * U).flex_none().px(8 * U).gap(8 * U).items_center().rounded(3)
        .bg(on ? RAISED : CLEAR).hover(st => st.bg(RAISED))
        .on_hover(this.said(`settings-section-${x.id}`, `${x.name}${on ? " (shown)" : " · Click: show its settings"}`, "left right"))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); this.section = k; this.row = 0; cx.notify(); })
        .child(svg(x.icon).size(15 * U).flex_none().text_color(on ? AMBER : DIM))
        .child(div().flex_1().min_w(0).text_size(12 * U).text_color(on ? FG : MUTED).child(x.name));
    };
    const nav = v_flex().id("settings-sections").w(176 * U).h_full().flex_none().p(8 * U).gap(2 * U).border_r(1).border_color(BORDER)
      .child(v_flex().flex_none().px(8 * U).pt(4 * U).pb(12 * U).gap(1 * U)
        .child(div().text_size(13 * U).font_semibold().text_color(FG).child("Settings"))
        .child(div().text_size(10.5 * U).text_color(DIM).child("comet")))
      .children(list.map(tab));
    const body = [];
    // A command that failed: what went wrong, above the settings as comet-core last gave them.
    if (this.problem) {
      // (Slow: Herdr stopped comet-core; nothing asks again here, the rows are as it last gave them.)
      const t = this.problem.code === "timeout"
        ? { line: "comet-core is slow to answer", hint: `It took longer than ${this.problem.secs} s and was stopped: the settings below are as it last gave them` }
        : trouble(this.problem.code, this.problem, this.platform);
      body.push(v_flex().id("settings-problem").pt(14 * U).pb(this.answer ? 10 * U : 0).gap(4 * U)
        .child(div().text_size(12 * U).text_color(this.answer ? AMBER : FG).child(t.line))
        .child(div().text_size(11 * U).text_color(DIM).child(t.hint)));
    }
    if (!this.answer) { if (!this.problem) body.push(div().pt(14 * U).text_size(11 * U).text_color(DIM).child("Asking comet-core\u2026")); }
    else if (!rows.length) body.push(div().pt(14 * U).text_size(11 * U).text_color(DIM).child("Nothing to switch here."));
    else for (const r of rows) body.push(this.rowEl(r, cursor, rows));
    const page = v_flex().id("settings-page").w_full().max_w(700 * U).px(24 * U).pt(18 * U).pb(12 * U)
      .child(div().text_size(15 * U).font_semibold().text_color(FG).child(s.name))
      .child(div().pt(4 * U).pb(10 * U).text_size(11 * U).text_color(DIM).child(s.about))
      .children(body);
    const close = div().id("settings-close").absolute().top(10 * U).right(12 * U).size(24 * U).flex().items_center().justify_center()
      .rounded(3).text_color(MUTED).hover(st => st.bg(HOVER).text_color(AMBER))
      .on_hover(this.said("settings-close", "Close comet's settings", "escape"))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.close(); })
      .child(svg(ICON.close).size(14 * U));
    const h = this.hover, keys = [["up down", "move"], ["left right", "section"], ["enter", "switch"], ["- +", "trail"], ["escape", "close"]];
    const line = h_flex().id("settings-hint").h(24 * U).flex_none().gap(10 * U).items_center().overflow_hidden().border_t(1).border_color(BORDER).pt(2 * U)
      .children(h ? [div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(11 * U).text_color(MUTED).child(h.text),
        div().flex_none().text_size(11 * U).font_semibold().text_color(AMBER).child(h.key)]
        : keys.map(([k, w]) => h_flex().flex_none().gap(5 * U).items_center()
          .child(div().text_size(11 * U).font_semibold().text_color(AMBER).child(k))
          .child(div().text_size(11 * U).text_color(DIM).child(w))));
    return v_flex().id("comet-settings").size_full().bg(POPOVER)
      .track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .child(h_flex().flex_1().min_h(0).items_start()
        .child(nav)
        .child(div().id("settings-body").relative().flex_1().min_w(0).h_full()
          .child(div().id("settings-scroll").size_full().overflow_y_scroll().child(page))
          .child(close)))
      .child(div().flex_none().px(12 * U).pb(6 * U).child(line));
  }
}
