// Comet's elements, drawn from a layout (layout.js) and the Inspector's words
// (words.js): the map, the top bar, the Inspector and the hint line. Only
// building here: every place and size was worked out when the picture came.
import { div, svg, PathBuilder } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  BG, HEADER_BG, HEADER_LINE, FRAME_BG, FRAME_STROKE, BAND_BG, CARD_BG, CARD_STROKE, TILE_BG, TILE_STROKE, RAISED,
  FG, MUTED, DIM, AMBER, CYAN, RED, WHITE, SENS_BG, SENS_TEXT, CLEAR, KIND, U, TW, PAD, TITLE, FRAME_IN, BAND_TITLE, DOT,
  TOP_H, HINT_H, ICON, textW, fit, mix, alpha, num,
} from "./look.js";
import { shown } from "./words.js";

const NAME = 13 * U;
// A part's hover and click (ACT: the monitor's): its hint, and the Inspector.
function live(el, it, depth, act, elId = it.id) {
  return el.id(elId)
    .on_hover((on, cx) => act.hover(it, depth, on, cx, elId))
    .on_mouse_down("left", (_e, cx) => act.press(cx))
    .on_click((e, cx) => act.pick(it, cx, e));
}

// A meter: the busiest in its area spans the whole width.
const meter = (x, y, w, frac, color) => div().absolute().left(x).top(y).h(3 * U).w(Math.max(6 * U, w * frac)).rounded(1.5 * U)
  .bg(color).opacity(0.85);

// ---------------------------------------------------------------- the map's layers

function frameEl(L) {
  const f = L.frame;
  return div().id("frame").absolute().left(f.x).top(f.y).w(f.w).h(f.h).rounded(14 * U).bg(FRAME_BG).border(1.5 * U).border_color(FRAME_STROKE);
}
const frameTitle = (L, home) => div().absolute().left(FRAME_IN).top(14 * U).w(L.frame.w - 2 * FRAME_IN).whitespace_nowrap().overflow_hidden()
  .text_size(NAME).font_weight(700).text_color(MUTED).child(fit(shown(home(L.frame.title)), NAME, L.frame.w - 2 * FRAME_IN));

function bandEl(L, act) {
  const b = L.band;
  return div().id("band").absolute().left(b.x).top(b.y).w(b.w).h(b.h).rounded(14 * U).bg(BAND_BG).border(1.2 * U).border_dashed()
    .border_color(FRAME_STROKE)
    .on_hover((on, cx) => act.hover({ id: "band", kind: "band" }, 1, on, cx))
    .child(h_flex().absolute().left(FRAME_IN).top(10 * U).h(24 * U).gap(10 * U).items_center()
      .child(div().text_size(NAME).font_weight(700).text_color(DIM).child("outside"))
      .child(svg(ICON.eyeOff).size(16 * U).text_color(DIM))
      .child(div().text_size(12 * U).text_color(DIM).child(num(b.hidden))));
}

function cardEl(c, act, sel) {
  const color = c.did ? KIND[c.did] : MUTED;
  let el = div().absolute().left(c.x).top(c.y).w(c.w).h(c.h).rounded(10 * U).bg(CARD_BG).border(1).border_color(sel ? WHITE : CARD_STROKE)
    .hover(st => st.border_color(MUTED));
  el = live(el, c, c.depth, act);
  return el;
}
// A folder's name (crossed out once deleted), its often-bar and (folded) its count badge: above the
// trails. The count as comet-core gives it: "100,000+" when it stopped counting, none when it didn't count.
function cardTop(c) {
  const out = [], folded = c.kind === "folded", color = c.did ? KIND[c.did] : DIM;
  const badge = folded && c.count != null ? `${num(c.count)}${c.more ? "+" : ""}` : null, bw = badge ? textW(badge, 11 * U) + 14 * U : 0;
  const tx = c.x + PAD + (folded ? 16 * U : 0), room = c.w - 2 * PAD - (folded ? 16 * U : 0) - (bw ? bw + 8 * U : 0);
  if (folded) out.push(svg(ICON.chevron).absolute().left(c.x + 14 * U).top(c.y + 15 * U).size(12 * U).text_color(MUTED));
  const name = div().absolute().left(tx).top(c.y + 12 * U).w(Math.max(10, room)).whitespace_nowrap().overflow_hidden()
    .text_size(NAME).font_weight(700).text_color(MUTED).child(fit(shown(c.name), NAME, Math.max(10, room)));
  out.push(c.gone ? name.line_through().opacity(0.6) : name);
  if (c.bar > 0) out.push(meter(c.x + PAD, c.y + 33 * U, c.w - 2 * PAD, c.bar, MUTED));
  if (badge) out.push(div().absolute().left(c.x + c.w - PAD - bw).top(c.y + 12 * U).w(bw).h(20 * U).rounded(10 * U)
    .bg(alpha(color, 0.12)).border(1).border_color(alpha(color, 0.5)).flex().items_center().justify_center()
    .text_size(11 * U).font_weight(600).text_color(color).child(badge));
  return out;
}

// A folded folder's field: the dots as dashed rows in one path, the lit ones as small boxes.
function fieldEls(f) {
  const out = [div().absolute().left(f.x).top(f.y).w(f.w).h(f.h).rounded(8 * U).bg(TILE_BG).border(1.2 * U)
    .border_color(alpha(f.color, 0.2 + 0.35 * (f.s ?? 0)))];
  if (f.runs.length) {
    let p = PathBuilder.stroke(DOT).dash_array([DOT, f.pitch - DOT]);
    for (const r of f.runs) p = p.move_to(r.x - DOT / 2, r.y).line_to(r.x + (r.n - 1) * f.pitch + DOT / 2, r.y);
    out.push(window.paint_path(p.build(), f.color).absolute().left(0).top(0).w("100%").h("100%").opacity(0.12));
  }
  for (const d of f.lit) out.push(div().absolute().left(d.x - DOT / 2).top(d.y - DOT / 2).size(DOT).rounded(1.5 * U).bg(f.color)
    .opacity(Math.min(0.95, 0.15 + 0.8 * d.v)));
  return out;
}

// A soft glow around a box touched in the last second: two fainter boxes around it.
const glow = (b, color, r) => [
  div().absolute().left(b.x - 5 * U).top(b.y - 5 * U).w(b.w + 10 * U).h(b.h + 10 * U).rounded(r + 5 * U).bg(alpha(color, 0.08)),
  div().absolute().left(b.x - 2 * U).top(b.y - 2 * U).w(b.w + 4 * U).h(b.h + 4 * U).rounded(r + 2 * U).bg(alpha(color, 0.18)),
];

function boxEl(b, act, sel) {
  const r = (b.kind === "out" ? 10 : 8) * U;
  if (b.sensitive) {
    return live(div().absolute().left(b.x).top(b.y).w(b.w).h(b.h).rounded(r).bg(SENS_BG).border(1.8 * U).border_color(sel ? WHITE : RED)
      .hover(st => st.border_color(SENS_TEXT)), b, b.depth, act);
  }
  // Touched: its color, as bright as the touch is recent (the mockup's fill 0.05 + 0.17 s, line 0.22 + 0.78 s).
  const c = b.did ? KIND[b.did] : null;
  const el = div().absolute().left(b.x).top(b.y).w(b.w).h(b.h).rounded(r)
    .bg(c ? mix(TILE_BG, c, 0.05 + 0.17 * b.s) : TILE_BG).border(c ? 1.5 * U : 1)
    .border_color(sel ? WHITE : c ? mix(TILE_BG, c, 0.22 + 0.78 * b.s) : TILE_STROKE)
    .hover(st => st.border_color(MUTED));
  return live(el, b, b.depth, act);
}
// A box's name, meter and count: above the trails, with the box's own color
// behind the letters so no trail strikes a name through.
function boxTop(b) {
  const out = [], c = b.sensitive ? RED : b.did ? KIND[b.did] : null;
  const fill = c && !b.sensitive ? mix(TILE_BG, c, 0.05 + 0.17 * b.s) : b.sensitive ? SENS_BG : TILE_BG;
  const room = b.w - 28 * U, name = fit(shown(b.name), NAME, room);
  let t = div().absolute().left(b.x + 14 * U).top(b.y + 14 * U).w(room).whitespace_nowrap().overflow_hidden().text_size(NAME)
    .text_bg(fill).child(name);
  t = b.sensitive ? t.font_weight(600).text_color(SENS_TEXT) : c ? t.font_weight(500).text_color(FG).opacity(0.5 + 0.5 * b.s) : t.text_color(DIM);
  if (b.gone) t = t.line_through().opacity(0.6);
  out.push(t);
  if (c && b.bar > 0) out.push(meter(b.x + 12 * U, b.y + b.h - 9 * U, b.w - 24 * U, b.bar, c));
  if (b.count) {
    const k = num(b.count), bw = textW(k, 11 * U) + 14 * U, col = c ?? DIM;
    out.push(div().absolute().left(b.x + 14 * U).top(b.y + b.h - 31 * U).w(bw).h(19 * U).rounded(9.5 * U).bg(alpha(col, 0.12))
      .border(1).border_color(alpha(col, 0.35 + 0.4 * b.s)).flex().items_center().justify_center()
      .text_size(11 * U).font_weight(600).text_color(col).opacity(0.6 + 0.4 * b.s).child(k));
  }
  return out;
}

// A trail: a dashed path per step (square dots, growing and brightening
// toward the circle), a round dot on each file it passed.
function trailEls(t, L) {
  const out = [];
  if (t.older) {
    // (Its steps join end to end: one move, then a curve a step.)
    let p = PathBuilder.stroke(t.older.d).dash_array([t.older.d, t.older.gap]), ex = NaN, ey = NaN;
    for (const [x0, y0, cx, cy, x1, y1] of t.older.segs) {
      if (x0 !== ex || y0 !== ey) p = p.move_to(x0, y0);
      p = p.curve_to(x1, y1, cx, cy);
      ex = x1; ey = y1;
    }
    out.push(window.paint_path(p.build(), t.older.color).absolute().left(0).top(0).w(L.w).h(L.h).opacity(t.older.o));
  }
  for (const s of t.steps) {
    const p = PathBuilder.stroke(s.d).dash_array([s.d, s.gap]).move_to(s.x0, s.y0).curve_to(s.x1, s.y1, s.cx, s.cy).build();
    out.push(window.paint_path(p, s.color).absolute().left(0).top(0).w(L.w).h(L.h).opacity(s.o));
  }
  return out;
}
const crumbEls = t => t.crumbs.map(c => div().absolute().left(c.x - 4 * U).top(c.y - 4 * U).size(8 * U).rounded_full().bg(c.color).opacity(c.o));

// A circle: glows while it runs, dim when it has ended, its name on a tag
// above, a bubble with how many it stands for. It moves by itself (springs,
// keyed by its id); the few round dots just behind it move with it.
const R = 40 * U;
function circleEl(c, act, sel) {
  const color = c.color, run = c.running, k = (x, y, d) => div().absolute().left(R + x - d / 2).top(R + y - d / 2).size(d).rounded_full();
  const kids = [], outsider = Boolean(c.pr.outside);
  if (run && !outsider) kids.push(k(0, 0, 76 * U).bg(alpha(color, 0.07)), k(0, 0, 48 * U).bg(alpha(color, 0.1)), k(0, 0, 28 * U).bg(alpha(color, 0.16)),
    k(0, 0, 36 * U).border(1.5 * U).border_color(alpha(color, 0.45)));
  for (const h of c.head) kids.push(div().absolute().left(R + h.dx - h.r).top(R + h.dy - h.r).size(2 * h.r).rounded_full().bg(h.color ?? color).opacity(h.o));
  if (c.alert) kids.push(k(0, 0, 34 * U).border(2 * U).border_color(RED));
  const me = { ...c, id: `circle:${c.id}`, kind: "circle" };
  // From outside the space (§13.4): a hollow gray ring, no glow, no trail.
  kids.push(live(outsider ? k(0, 0, 22 * U).bg(BG).border(3 * U).border_color(color).opacity(run ? 1 : 0.4) : k(0, 0, 22 * U).bg(color).opacity(run ? 1 : 0.4),
    me, 10, act, `core:${c.id}`));
  if (!outsider) kids.push(k(0, 0, 8 * U).bg(BG));
  if (sel) kids.push(k(0, 0, 46 * U).border(2 * U).border_color(WHITE));
  if (c.count > 1) kids.push(k(14 * U, -12 * U, 18 * U).bg(color).border(2 * U).border_color(BG).flex().items_center().justify_center()
    .text_size(10 * U).font_weight(700).text_color(BG).child(num(c.count)));
  // Its name on a tag above it (below it for every other circle on one box, so neighbours' tags don't cover each other).
  const name = shown(c.pr.name), pw = c.tagW ?? Math.min(textW(name, 12 * U) + 16 * U, 160 * U), ly = (sel ? 36 : 30) * U;
  const tagTop = c.below ? R + (sel ? 26 : 18) * U : R - ly - 13 * U;
  if (c.tag !== false || sel) kids.push(live(div().absolute().left(R - pw / 2 + (c.tagDx ?? 0)).top(tagTop).w(pw).h(19 * U).rounded(9.5 * U).bg(alpha(BG, 0.92))
    .border(1).border_color(alpha(color, run ? 0.55 : 0.25)).flex().items_center().justify_center().whitespace_nowrap().overflow_hidden()
    .text_size(12 * U).font_weight(600).text_color(color).opacity(run ? 1 : 0.55).child(fit(name, 12 * U, pw - 10 * U)),
  me, 10, act, `tag:${c.id}`));
  return div().id(c.id).absolute().left(c.x - R).top(c.y - R).size(2 * R)
    .spring("left", { response: 200, damping: 1 }).spring("top", { response: 200, damping: 1 }).children(kids);
}

/** The whole map's content (inside its scroll area). */
export function mapContent(L, ui) {
  const { act, sel, home } = ui, kids = [frameEl(L), frameTitle(L, home), bandEl(L, act)];
  const selItem = sel ? L.order.find(x => x.id === sel) : null;
  for (const c of L.cards) kids.push(cardEl(c, act, c.id === sel));
  for (const b of [...L.boxes, ...L.oboxes]) if (b.hot && !b.gone) kids.push(...glow(b, b.sensitive ? RED : KIND[b.did] ?? DIM, (b.kind === "out" ? 10 : 8) * U));
  // A sensitive file always glows red, inside the project or out.
  for (const b of [...L.boxes, ...L.oboxes]) if (b.sensitive && !b.hot) kids.push(...glow(b, RED, (b.kind === "out" ? 10 : 8) * U).slice(0, 1));
  for (const b of L.boxes) kids.push(boxEl(b, act, b.id === sel));
  for (const b of L.oboxes) kids.push(boxEl(b, act, b.id === sel));
  for (const f of L.fields) kids.push(...fieldEls(f));
  // What the box budget left out: one box saying how many more.
  for (const x of L.more) kids.push(div().id(x.id).absolute().left(x.x).top(x.y).w(x.w).h(x.h).rounded(8 * U).border(1).border_dashed()
    .border_color(TILE_STROKE).flex().items_center().justify_center().text_size(NAME).text_color(DIM).child(`+${num(x.count)} more`)
    .on_hover((on, cx) => act.hover(x, 2, on, cx)));
  for (const t of L.trails) kids.push(...trailEls(t, L));
  for (const c of L.cards) kids.push(...cardTop(c));
  for (const b of L.boxes) kids.push(...boxTop(b));
  for (const b of L.oboxes) kids.push(...boxTop(b));
  for (const t of L.trails) kids.push(...crumbEls(t));
  const selCircle = ui.sel?.startsWith?.("circle:") ? ui.sel.slice(7) : null;
  for (const c of L.circles) if (c.id !== selCircle) kids.push(circleEl(c, act, false));
  for (const c of L.circles) if (c.id === selCircle) kids.push(circleEl(c, act, true));
  return div().id("map-content").relative().w(L.w).h(L.h).children(kids);
}
// Where the picked part is, for the scroll area to bring into view.
export function probeFor(L, sel) {
  const it = sel ? L.order.find(x => x.id === sel) ?? (sel.startsWith("circle:") ? L.circles.find(c => `circle:${c.id}` === sel) : null) : null;
  if (!it) return div().absolute().left(0).top(0).size(1);
  const x = it.w ? it.x : it.x - 30 * U, y = it.w ? it.y : it.y - 40 * U, w = it.w ?? 60 * U, h = it.h ?? 70 * U;
  return div().absolute().left(Math.max(0, x - 12 * U)).top(Math.max(0, y - 12 * U)).w(w + 24 * U).h(h + 24 * U);
}

// One line on the map when there's nothing to draw: the engine isn't running, and so on.
export const notice = (text, sub) => v_flex().id("map-notice").size_full().items_center().justify_center().gap(8 * U)
  .child(div().text_size(15 * U).text_color(FG).child(text))
  .when(Boolean(sub), el => el.child(div().text_size(12 * U).text_color(DIM).child(sub)));

// ---------------------------------------------------------------- the top bar

/** T: { left (room for the window buttons), name, unseen, missed, always, backName, buttons (draw the window's own) } */
export function topBar(T, act) {
  const btn = (id, w) => h_flex().id(id).flex_none().h(30 * U).w(w).rounded(8 * U).items_center().justify_center().gap(8 * U)
    .cursor_pointer().on_mouse_down("left", (_e, cx) => act.press(cx));
  const kids = [div().flex_none().w(T.left),
    div().id("top-name").min_w(0).flex_shrink(1).whitespace_nowrap().overflow_hidden().text_size(17 * U).font_weight(700).text_color(FG)
      .child(T.name).on_hover((on, cx) => act.hover({ id: "top-name", kind: "space" }, 1, on, cx)),
    div().flex_1().min_w(8 * U)];
  if (T.missed > 0) kids.push(h_flex().id("top-missed").flex_none().h(26 * U).px(10 * U).rounded(13 * U).items_center().bg(alpha(AMBER, 0.1))
    .border(1).border_color(alpha(AMBER, 0.45)).text_size(12 * U).text_color(AMBER).child(`missed ${num(T.missed)}`)
    .on_hover((on, cx) => act.hover({ id: "top-missed", kind: "missed" }, 1, on, cx)));
  if (T.unseen > 0) kids.push(btn("top-alerts", Math.max(68 * U, textW(num(T.unseen), 13 * U) + 50 * U)).h(26 * U).rounded(13 * U)
    .bg(alpha(RED, 0.12)).border(1).border_color(alpha(RED, 0.6))
    .child(svg(ICON.alert).size(16 * U).text_color(RED)).child(div().text_size(13 * U).font_weight(700).text_color(RED).child(num(T.unseen)))
    .on_hover((on, cx) => act.hover({ id: "top-alerts", kind: "alerts" }, 1, on, cx)).on_click((_e, cx) => act.alerts(cx)));
  // The always-watched mark: a pin, lit while the space is watched all the time (the crossed-out
  // eye is the outside band's: the reads it doesn't draw).
  kids.push(btn("top-mark", 34 * U).bg(T.always ? alpha(CYAN, 0.14) : CLEAR).border(1).border_color(T.always ? alpha(CYAN, 0.7) : FRAME_STROKE)
    .hover(st => st.border_color(MUTED))
    .child(svg(ICON.pin).size(16 * U).text_color(T.always ? CYAN : DIM))
    .on_hover((on, cx) => act.hover({ id: "top-mark", kind: "mark" }, 1, on, cx)).on_click((_e, cx) => act.mark(cx)));
  kids.push(btn("top-gear", 34 * U).border(1).border_color(FRAME_STROKE).hover(st => st.border_color(MUTED))
    .child(svg(ICON.gear).size(16 * U).text_color(MUTED))
    .on_hover((on, cx) => act.hover({ id: "top-gear", kind: "gear" }, 1, on, cx)).on_click((_e, cx) => act.settings(cx)));
  const backLabel = T.backName === "ram" ? "RAM" : T.backName;
  kids.push(btn("top-back", Math.max(92 * U, textW(backLabel, 13 * U) + 54 * U)).bg(RAISED).border(1).border_color(FRAME_STROKE).hover(st => st.border_color(MUTED))
    .child(svg(ICON.back).size(16 * U).text_color(FG)).child(div().text_size(13 * U).font_weight(600).text_color(FG).whitespace_nowrap().child(fit(backLabel, 13 * U, 120 * U)))
    .on_hover((on, cx) => act.hover({ id: "top-back", kind: "back" }, 1, on, cx)).on_click((_e, cx) => act.back(cx)));
  // Where the system draws no window buttons (Linux), the layout draws them (Herdr: window().buttons).
  if (T.buttons) for (const [id, label, command] of [["min", "_", "window.minimize"], ["max", "\u25a1", "window.maximize"], ["close", "\u00d7", "window.close"]])
    kids.push(btn(`top-win-${id}`, 30 * U).text_size(14 * U).text_color(MUTED).hover(st => st.bg(RAISED)).child(label)
      .on_hover((on, cx) => act.hover({ id: `top-win-${id}`, kind: "win", command }, 1, on, cx)).on_click((_e, cx) => act.win(command, cx)));
  return h_flex().id("comet-top").w_full().h(TOP_H).flex_none().bg(HEADER_BG).border_b(1).border_color(HEADER_LINE).items_center().gap(12 * U)
    .pr(20 * U).children(kids);
}

// ---------------------------------------------------------------- the hint line

/** H: { text, click } or null; KEYS: [[key, what]] shown when it's null. */
export function hintLine(H, keys, width) {
  const row = h_flex().id("comet-hint").w_full().h(HINT_H).flex_none().bg(HEADER_BG).border_t(1).border_color(HEADER_LINE).items_center()
    .px(24 * U).gap(16 * U).on_mouse_down("left", (_e, cx) => cx.stop_propagation());
  if (H?.text) {
    const right = H.click ? `click  ${H.click}` : "", rw = textW(right, NAME);
    return row.child(div().id("hint-text").flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(NAME).text_color(MUTED)
      .child(fit(H.text, NAME, Math.max(40, width - rw - 64 * U))))
      .when(Boolean(right), el => el.child(div().flex_none().whitespace_nowrap().text_size(NAME).text_color(AMBER).child(right)));
  }
  // No part under the pointer: the keys, as many as fit.
  let room = width - 48 * U;
  const parts = [];
  for (const [k, what] of keys) {
    const w = textW(k, NAME) + textW(what, NAME) + 26 * U;
    if (w > room) break;
    room -= w;
    parts.push(h_flex().flex_none().gap(6 * U).items_center()
      .child(div().text_size(NAME).font_weight(600).text_color(AMBER).child(k))
      .child(div().text_size(NAME).text_color(DIM).child(what)));
  }
  return row.children(parts);
}

// ---------------------------------------------------------------- the Inspector

const label = s => div().text_size(12 * U).text_color(DIM).child(s);
function rowOf(k, parts, w) {
  const each = Math.max(30 * U, (w - 108 * U) / Math.max(1, parts.length) - 22 * U);
  const items = [];
  parts.forEach((p, j) => {
    if (j) items.push(svg(ICON.chevron).size(10 * U).flex_none().text_color(DIM));
    items.push(div().flex_none().whitespace_nowrap().text_size(NAME).text_color(FG).child(fit(p, NAME, each)));
  });
  return h_flex().h(28 * U).flex_none().items_center()
    .child(div().w(88 * U).flex_none().text_size(12 * U).text_color(DIM).child(k))
    .child(h_flex().min_w(0).gap(6 * U).items_center().overflow_hidden().children(items));
}
function dotOf(color, running, d = 12 * U) {
  const core = div().size(d).rounded_full().bg(color).opacity(running ? 1 : 0.4);
  return running ? div().relative().flex_none().size(2 * d).flex().items_center().justify_center()
    .child(div().absolute().left(0).top(0).size(2 * d).rounded_full().bg(alpha(color, 0.18))).child(core)
    : div().flex_none().size(2 * d).flex().items_center().justify_center().child(core);
}
function listRow(id, act, it, kids) {
  return h_flex().id(id).h(28 * U).flex_none().w_full().items_center().gap(10 * U).rounded(6 * U).px(6 * U).hover(st => st.bg(RAISED))
    .on_hover((on, cx) => act.hover(it, 2, on, cx, id)).on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((e, cx) => act.pick(it, cx, e))
    .children(kids);
}

function bars(l30, w) {
  const n = Math.max(l30.read.length, l30.written.length, 30), gap = 3 * U, bw = Math.max(2, (w - (n - 1) * gap) / n);
  const top = [...l30.read, ...l30.written].reduce((a, v) => Math.max(a, v), 1), up = 35 * U, down = 27 * U, kids = [];
  for (let i = 0; i < n; i++) {
    const r = l30.read[i] ?? 0, wr = l30.written[i] ?? 0, x = i * (bw + gap);
    if (r > 0) kids.push(div().absolute().left(x).top(up - Math.max(2 * U, up * r / top)).w(bw).h(Math.max(2 * U, up * r / top)).rounded(1.5 * U).bg(CYAN).opacity(0.7));
    if (wr > 0) kids.push(div().absolute().left(x).top(up + 4 * U).w(bw).h(Math.max(2 * U, down * wr / top)).rounded(1.5 * U).bg(AMBER).opacity(0.75));
    if (!r && !wr) kids.push(div().absolute().left(x).top(up + 1 * U).w(bw).h(2 * U).bg(alpha(DIM, 0.35)));
  }
  return div().id("insp-bars").relative().w(w).h(up + down + 6 * U).flex_none().children(kids);
}

// How many rows the Inspector's lists show (then "+N more").
const ROWS = { procs: 18, children: 6, files: 10, who: 12 };
// The ids of the Inspector's parts that have words for the hint line, for D (as inspector() draws them).
export function inspectorIds(D) {
  if (!D || D.kind === "space") return (D?.procs ?? []).slice(0, ROWS.procs).map(p => `insp-proc:${p.id}`);
  if (D.kind === "proc") return ["insp-command", ...D.children.slice(0, ROWS.children).map(c => `insp-child:${c.id}`),
    ...D.files.slice(0, ROWS.files).map(f => `insp-file:${f.path}`)];
  return D.who.slice(0, ROWS.who).map(x => `insp-who:${x.id}`);
}

/** The Inspector for description D (words.js), W wide. */
export function inspector(D, act, w) {
  const inner = w - 40 * U, kids = [];
  const head = (color, running, title, right) => h_flex().h(52 * U).flex_none().items_center().gap(10 * U)
    .child(dotOf(color, running, 18 * U))
    .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(20 * U).font_weight(700).text_color(FG).child(fit(title, 20 * U, inner - 120 * U)))
    .when(Boolean(right), el => el.child(div().flex_none().text_size(13 * U).font_weight(600).text_color(color).child(right)));
  if (!D || D.kind === "space") {
    kids.push(head(MUTED, false, D?.title ?? "", null));
    kids.push(label("processes"));
    const list = D?.procs ?? [];
    for (const p of list.slice(0, ROWS.procs)) kids.push(listRow(`insp-proc:${p.id}`, act, { id: `circle:${p.id}`, kind: "circle", pid: p.id, from: "list" }, [
      dotOf(p.color, p.running, 6 * U),
      div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(NAME).text_color(p.running ? FG : MUTED).child(fit(p.name + (p.count > 1 ? ` \u00d7${num(p.count)}` : ""), NAME, inner - 110 * U)),
      div().flex_none().text_size(12 * U).text_color(p.running ? p.color : DIM).child(p.when)]));
    if (list.length > ROWS.procs) kids.push(label(`+${num(list.length - ROWS.procs)} more`));
  } else if (D.kind === "proc") {
    kids.push(head(D.color, D.running, D.title + (D.count > 1 ? ` \u00d7${num(D.count)}` : ""), D.time));
    kids.push(div().id("insp-command").h(38 * U).flex_none().w_full().px(14 * U).flex().items_center().rounded(8 * U).bg(TILE_BG).border(1).border_color(TILE_STROKE)
      .whitespace_nowrap().overflow_hidden().text_size(14 * U).font_weight(500).text_color(FG).child(fit(D.command, 14 * U, inner - 28 * U))
      .on_hover((on, cx) => act.hover({ id: "insp-command", kind: "command", text: D.command }, 2, on, cx)));
    kids.push(div().h(10 * U).flex_none());
    for (const [k, parts] of D.rows) kids.push(rowOf(k, parts, inner));
    const card = (n, word, out, color, fo) => v_flex().flex_1().min_w(0).h(74 * U).px(14 * U).py(10 * U).rounded(9 * U).bg(alpha(color, fo)).border(1.2 * U).border_color(alpha(color, 0.6))
      .child(div().text_size(20 * U).font_weight(700).text_color(FG).child(num(n)))
      .child(h_flex().items_center().gap(6 * U).child(div().flex_1().text_size(12 * U).text_color(color).child(word))
        .when(out > 0, el => el.child(svg(ICON.out).size(12 * U).text_color(color)).child(div().text_size(12 * U).text_color(color).child(num(out)))));
    kids.push(h_flex().flex_none().gap(12 * U).mt(14 * U).child(card(D.read.n, "read", D.read.out, CYAN, 0.13)).child(card(D.written.n, "written", D.written.out, AMBER, 0.15)));
    kids.push(div().h(14 * U).flex_none(), label("last 30 s"), div().h(8 * U).flex_none(), bars(D.last30, inner));
    if (D.children.length) {
      kids.push(div().h(10 * U).flex_none(), label("children"));
      for (const c of D.children.slice(0, ROWS.children)) kids.push(listRow(`insp-child:${c.id}`, act, { id: `circle:${c.id}`, kind: "circle", pid: c.id, from: "list" }, [
        dotOf(c.color, c.running, 6 * U),
        div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(NAME).text_color(c.running ? FG : MUTED).child(fit(c.name + (c.count > 1 ? ` \u00d7${num(c.count)}` : ""), NAME, inner - 110 * U)),
        div().flex_none().text_size(12 * U).text_color(c.running ? c.color : DIM).child(c.running ? "running" : "done")]));
      if (D.children.length > ROWS.children) kids.push(label(`+${num(D.children.length - ROWS.children)} more`));
    }
    if (D.files.length) {
      kids.push(div().h(10 * U).flex_none(), label("files"));
      for (const f of D.files.slice(0, ROWS.files)) kids.push(listRow(`insp-file:${f.path}`, act, f.it ?? { id: `path:${f.path}`, kind: "gone", path: f.path }, [
        div().flex_none().size(12 * U).rounded(3 * U).bg(f.color),
        div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(NAME).text_color(FG).child(fit(f.name, NAME, inner - 170 * U)),
        div().flex_none().text_size(12 * U).text_color(f.color).child(f.count > 1 ? num(f.count) : ""),
        f.out ? svg(ICON.out).flex_none().size(12 * U).text_color(DIM) : div().flex_none().w(12 * U),
        div().flex_none().w(44 * U).text_right().text_size(12 * U).text_color(DIM).child(f.ago)]));
      if (D.files.length > ROWS.files) kids.push(label(`+${num(D.files.length - ROWS.files)} more`));
    }
  } else {
    kids.push(head(D.color, false, D.title, D.did ? null : ""));
    kids.push(div().id("insp-path").flex_none().w_full().whitespace_nowrap().overflow_hidden().text_size(12 * U).text_color(MUTED).child(fit(D.full, 12 * U, inner)));
    kids.push(div().h(10 * U).flex_none());
    for (const [k, parts] of D.rows) kids.push(rowOf(k, parts, inner));
    if (D.who.length) {
      kids.push(div().h(10 * U).flex_none(), label("who"));
      for (const x of D.who.slice(0, ROWS.who)) kids.push(listRow(`insp-who:${x.id}`, act, { id: `circle:${x.id}`, kind: "circle", pid: x.id, from: "list" }, [
        dotOf(x.color, false, 6 * U),
        div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(NAME).text_color(FG).child(fit(`${x.name}${x.pid ? ` (pid ${x.pid})` : ""}`, NAME, inner - 190 * U)),
        div().flex_none().text_size(12 * U).text_color(KIND[x.did] ?? DIM).child(`${x.word}${x.count > 1 ? ` \u00d7${num(x.count)}` : ""}`),
        div().flex_none().w(44 * U).text_right().text_size(12 * U).text_color(DIM).child(x.ago)]));
    }
  }
  return v_flex().id("comet-inspector").size_full().rounded(14 * U).bg(FRAME_BG).border(1.5 * U).border_color(FRAME_STROKE)
    .on_mouse_down("left", (_e, cx) => act.press(cx))
    .child(v_flex().id("insp-scroll").size_full().overflow_y_scroll().px(20 * U).py(14 * U).gap(2 * U).children(kids));
}
