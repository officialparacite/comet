// Comet's elements, drawn from a layout (layout.js) and the Inspector's words
// (words.js): the map, the top bar, the Inspector and the hint line. Only
// building here: every place and size was worked out when the picture came.
// The map is drawn through a view (canvas.js): every place and size times its
// zoom, and only the detail that zoom can show.
import { div, svg, PathBuilder } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  BG, HEADER_BG, HEADER_LINE, FRAME_BG, FRAME_STROKE, BAND_BG, CARD_BG, CARD_STROKE, TILE_BG, TILE_STROKE, RAISED,
  FG, MUTED, DIM, AMBER, CYAN, RED, WHITE, SENS_BG, SENS_TEXT, CLEAR, KIND, U, TW, PAD, TITLE, FRAME_IN, FRAME_TITLE, BAND_TITLE, DOT,
  TOP_H, HINT_H, ICON, textW, fit, mix, alpha, num,
} from "./look.js";
import { shown } from "./words.js";

export const NAME = 13 * U;
// A part's hover and click (ACT: the monitor's): its hint, and the Inspector. On the canvas (ACT null) a part
// has no handlers of its own: the canvas finds what's under the pointer itself and draws its light
// (canvas.js), and the part keeps only its id (what the checks find it by).
function live(el, it, depth, act, elId = it.id) {
  if (!act) return el.id(elId);
  return el.id(elId)
    .on_hover((on, cx) => act.hover(it, depth, on, cx, elId))
    .on_mouse_down("left", (_e, cx) => act.press(cx))
    .on_click((e, cx) => act.pick(it, cx, e));
}

// The view a part of the map is drawn at (canvas.js detail()): z, Herdr's px a layout px (places and sizes
// alike); k, the circles' own scale (an 8 px core at the least); what that zoom draws (names, tags, small:
// counts and badges, bubble: a circle's count, meters, glows, dots: a folded field's, label(size, strip): the
// size a folder's name is drawn at, kept at 9 px while its title strip holds it, or null); region: the part
// of the map built (layout px; null: all of it); springs: whether circles glide (not while the view zooms).
// AT_100: the map at 100%, everything drawn and built (what a part drawn at its own size uses).
export const AT_100 = Object.freeze({ z: 1, k: 1, region: null, springs: true, names: true, tags: true, small: true, bubble: true,
  meters: true, glows: true, dots: true, label: size => size });
// A line the zoom thins, never under a pixel.
const line = (w, V) => Math.max(1, w * V.z);
// Whether a part (layout px) is in the region view V builds.
const inR = (V, x, y, w, h) => { const r = V.region; return !r || (x + w >= r.x0 && x <= r.x1 && y + h >= r.y0 && y <= r.y1); };

// Every box's colors, worked out once a layout (not in each draw): its fill and line close in, and its tile far
// out (a plain colored box as bright as the touch is recent); a folded field's tint far out. The same colors
// recur (untouched files, files at rest), so each mix is kept.
const MIXES = new Map();
const mixed = (a, b, t) => { const k = `${a}${b}${t}`; let c = MIXES.get(k);
  if (c === undefined) { if (MIXES.size > 4096) MIXES.clear(); c = mix(a, b, t); MIXES.set(k, c); } return c; };
export function paint(L) {
  if (!L || L.painted) return L;
  for (const list of [L.boxes, L.oboxes]) for (const b of list) {
    const c = b.did ? KIND[b.did] : null;
    b.fill = b.sensitive ? SENS_BG : c ? mixed(TILE_BG, c, 0.05 + 0.17 * b.s) : TILE_BG;
    b.line = b.sensitive ? RED : c ? mixed(TILE_BG, c, 0.22 + 0.78 * b.s) : TILE_STROKE;
    b.tile = b.sensitive ? mixed(SENS_BG, RED, 0.45) : c ? mixed(TILE_BG, c, 0.22 + 0.6 * b.s) : TILE_STROKE;
  }
  for (const f of L.fields) f.tint = mixed(TILE_BG, f.color, 0.06 + 0.24 * (f.s ?? 0));
  L.painted = true;
  return L;
}

// A meter: the busiest in its area spans the whole width.
const meter = (x, y, w, frac, color, V = AT_100) => div().absolute().left(x * V.z).top(y * V.z).h(3 * U * V.z).w(Math.max(6 * U, w * frac) * V.z)
  .rounded(1.5 * U * V.z).bg(color).opacity(0.85);
// A name drawn at size S (Herdr's px) in a title strip from Y to Y + STRIP (layout px): where the map's
// own size puts it, or, kept at 9 px far out, in the strip's middle.
const nameTop = (y, at, strip, s, V) => s <= NAME * V.z + 1e-9 ? (y + at) * V.z : y * V.z + Math.max(0, (strip * V.z - s * 1.25) / 2);

// ---------------------------------------------------------------- the map's layers

function frameEl(L, V = AT_100) {
  const f = L.frame, z = V.z;
  return div().id("frame").absolute().left(f.x * z).top(f.y * z).w(f.w * z).h(f.h * z).rounded(14 * U * z).bg(FRAME_BG).border(line(1.5 * U, V))
    .border_color(FRAME_STROKE);
}
// The project's folder over the frame, while its title strip holds it readable (null: not drawn).
function frameTitle(L, home, V = AT_100) {
  const f = L.frame, s = V.label(NAME, FRAME_TITLE), z = V.z, room = (f.w - 2 * FRAME_IN) * z;
  if (!s || !inR(V, f.x, f.y, f.w, FRAME_TITLE) || room < 3 * s * 0.6) return null;
  return div().absolute().left((f.x + FRAME_IN) * z).top(nameTop(f.y, 14 * U, FRAME_TITLE, s, V)).w(room).whitespace_nowrap().overflow_hidden()
    .text_size(s).font_weight(700).text_color(MUTED).child(fit(shown(home(f.title)), s, room));
}

function bandEl(L, act, V = AT_100) {
  const b = L.band, z = V.z;
  if (!inR(V, b.x, b.y, b.w, b.h)) return null;
  let el = div().absolute().left(b.x * z).top(b.y * z).w(b.w * z).h(b.h * z).rounded(14 * U * z).bg(BAND_BG).border(line(1.2 * U, V))
    .border_dashed().border_color(FRAME_STROKE);
  el = act ? el.id("band").on_hover((on, cx) => act.hover({ id: "band", kind: "band" }, 1, on, cx)) : el.id("band");
  const s = V.label(NAME, BAND_TITLE);
  if (s) el = el.child(h_flex().absolute().left(FRAME_IN * z).top(nameTop(0, 10 * U, BAND_TITLE, s, V)).h(V.names ? 24 * U * z : s * 1.5).gap(10 * U * z).items_center()
    .child(div().text_size(s).font_weight(700).text_color(DIM).child("outside"))
    .when(V.small, r => r.child(svg(ICON.eyeOff).size(16 * U * z).text_color(DIM)).child(div().text_size(12 * U * z).text_color(DIM).child(num(b.hidden)))));
  return el;
}

function cardEl(c, act, sel, V = AT_100) {
  const z = V.z;
  let el = div().absolute().left(c.x * z).top(c.y * z).w(c.w * z).h(c.h * z).rounded(10 * U * z).bg(CARD_BG).border(1)
    .border_color(sel ? WHITE : CARD_STROKE);
  if (act) el = el.hover(st => st.border_color(MUTED));
  return live(el, c, c.depth, act);
}
// A folder's name (crossed out once deleted), its often-bar and (folded) its count badge: above the
// trails. The count as comet-core gives it: "100,000+" when it stopped counting, none when it didn't count.
// Far out the name stays at 9 px while the folder's title strip holds it; the rest comes with closer zooms.
function cardTop(c, V = AT_100) {
  const out = [], folded = c.kind === "folded", color = c.did ? KIND[c.did] : DIM, z = V.z;
  const badge = folded && c.count != null && V.small ? `${num(c.count)}${c.more ? "+" : ""}` : null, bw = badge ? textW(badge, 11 * U) + 14 * U : 0;
  const s = V.label(NAME, TITLE), chev = folded && V.names;
  const tx = (c.x + PAD + (chev ? 16 * U : 0)) * z, room = (c.w - 2 * PAD - (chev ? 16 * U : 0) - (bw ? bw + 8 * U : 0)) * z;
  if (chev) out.push(svg(ICON.chevron).absolute().left((c.x + 14 * U) * z).top((c.y + 15 * U) * z).size(12 * U * z).text_color(MUTED));
  if (s && room >= 3 * s * 0.6) {
    const name = div().absolute().left(tx).top(nameTop(c.y, 12 * U, TITLE, s, V)).w(room).whitespace_nowrap().overflow_hidden()
      .text_size(s).font_weight(700).text_color(MUTED).child(fit(shown(c.name), s, room));
    out.push(c.gone ? name.line_through().opacity(0.6) : name);
  }
  if (c.bar > 0 && V.meters) out.push(meter(c.x + PAD, c.y + 33 * U, c.w - 2 * PAD, c.bar, MUTED, V));
  if (badge) out.push(div().absolute().left((c.x + c.w - PAD - bw) * z).top((c.y + 12 * U) * z).w(bw * z).h(20 * U * z).rounded(10 * U * z)
    .bg(alpha(color, 0.12)).border(1).border_color(alpha(color, 0.5)).flex().items_center().justify_center()
    .text_size(11 * U * z).font_weight(600).text_color(color).child(badge));
  return out;
}

// A folded folder's field: the dots as dashed rows in one path, the lit ones as small boxes (far out, where
// the dots would be under 2 px, the field is a box tinted by how recently its files were touched).
function fieldEls(f, V = AT_100) {
  const z = V.z;
  const box = div().absolute().left(f.x * z).top(f.y * z).w(f.w * z).h(f.h * z).rounded(8 * U * z).border(line(1.2 * U, V))
    .border_color(alpha(f.color, 0.2 + 0.35 * (f.s ?? 0)));
  if (!V.dots) return [box.bg(f.tint ?? mix(TILE_BG, f.color, 0.06 + 0.24 * (f.s ?? 0)))];
  const out = [box.bg(TILE_BG)], d = DOT * z;
  if (f.runs.length) {
    let p = PathBuilder.stroke(d).dash_array([d, (f.pitch - DOT) * z]);
    for (const r of f.runs) p = p.move_to(r.x * z - d / 2, r.y * z).line_to((r.x + (r.n - 1) * f.pitch) * z + d / 2, r.y * z);
    out.push(window.paint_path(p.build(), f.color).absolute().left(0).top(0).w("100%").h("100%").opacity(0.12));
  }
  for (const c of f.lit) out.push(div().absolute().left((c.x - DOT / 2) * z).top((c.y - DOT / 2) * z).size(d).rounded(1.5 * U * z).bg(f.color)
    .opacity(Math.min(0.95, 0.15 + 0.8 * c.v)));
  return out;
}

// A soft glow around a box touched in the last second: two fainter boxes around it.
const glow = (b, color, r, V = AT_100) => {
  const z = V.z;
  return [
    div().absolute().left((b.x - 5 * U) * z).top((b.y - 5 * U) * z).w((b.w + 10 * U) * z).h((b.h + 10 * U) * z).rounded((r + 5 * U) * z).bg(alpha(color, 0.08)),
    div().absolute().left((b.x - 2 * U) * z).top((b.y - 2 * U) * z).w((b.w + 4 * U) * z).h((b.h + 4 * U) * z).rounded((r + 2 * U) * z).bg(alpha(color, 0.18)),
  ];
};

function boxEl(b, act, sel, V = AT_100) {
  const z = V.z, r = (b.kind === "out" ? 10 : 8) * U * z, at = () => div().absolute().left(b.x * z).top(b.y * z).w(b.w * z).h(b.h * z).rounded(r);
  const c = b.did ? KIND[b.did] : null;
  // Far out (names too small to read): a plain tile of the box's color, as bright as the touch is recent.
  if (!V.names) {
    let el = at().bg(b.tile ?? (b.sensitive ? mix(SENS_BG, RED, 0.45) : c ? mix(TILE_BG, c, 0.22 + 0.6 * b.s) : TILE_STROKE));
    if (sel) el = el.border(line(1.5 * U, V)).border_color(WHITE);
    return live(b.gone ? el.opacity(0.45) : el, b, b.depth, act);
  }
  if (b.sensitive) {
    let el = at().bg(SENS_BG).border(line(1.8 * U, V)).border_color(sel ? WHITE : RED);
    if (act) el = el.hover(st => st.border_color(SENS_TEXT));
    return live(el, b, b.depth, act);
  }
  // Touched: its color, as bright as the touch is recent (the mockup's fill 0.05 + 0.17 s, line 0.22 + 0.78 s).
  let el = at().bg(b.fill ?? (c ? mix(TILE_BG, c, 0.05 + 0.17 * b.s) : TILE_BG)).border(c ? line(1.5 * U, V) : 1)
    .border_color(sel ? WHITE : b.line ?? (c ? mix(TILE_BG, c, 0.22 + 0.78 * b.s) : TILE_STROKE));
  if (act) el = el.hover(st => st.border_color(MUTED));
  return live(el, b, b.depth, act);
}
// A box's name, meter and count: above the trails, with the box's own color behind the letters so no trail
// strikes a name through. Names where they're readable; the meter once it's a pixel tall; the count where
// its figures are readable.
function boxTop(b, V = AT_100) {
  const out = [], c = b.sensitive ? RED : b.did ? KIND[b.did] : null, z = V.z;
  if (V.names) {
    const fill = b.fill ?? (c && !b.sensitive ? mix(TILE_BG, c, 0.05 + 0.17 * b.s) : b.sensitive ? SENS_BG : TILE_BG);
    const room = b.w - 28 * U, name = fit(shown(b.name), NAME, room);
    let t = div().absolute().left((b.x + 14 * U) * z).top((b.y + 14 * U) * z).w(room * z).whitespace_nowrap().overflow_hidden().text_size(NAME * z)
      .text_bg(fill).child(name);
    t = b.sensitive ? t.font_weight(600).text_color(SENS_TEXT) : c ? t.font_weight(500).text_color(FG).opacity(0.5 + 0.5 * b.s) : t.text_color(DIM);
    if (b.gone) t = t.line_through().opacity(0.6);
    out.push(t);
  }
  if (c && b.bar > 0 && V.meters) out.push(meter(b.x + 12 * U, b.y + b.h - 9 * U, b.w - 24 * U, b.bar, c, V));
  if (b.count && V.small) {
    const k = num(b.count), bw = textW(k, 11 * U) + 14 * U, col = c ?? DIM;
    out.push(div().absolute().left((b.x + 14 * U) * z).top((b.y + b.h - 31 * U) * z).w(bw * z).h(19 * U * z).rounded(9.5 * U * z).bg(alpha(col, 0.12))
      .border(1).border_color(alpha(col, 0.35 + 0.4 * b.s)).flex().items_center().justify_center()
      .text_size(11 * U * z).font_weight(600).text_color(col).opacity(0.6 + 0.4 * b.s).child(k));
  }
  return out;
}

// A trail: a dashed path per step (square dots, growing and brightening toward the circle), a round dot on
// each file it passed. Its dots scale with the zoom (as many on a step at any zoom), never under 1.2 px, and
// only the steps in the region are built.
export const dashOf = (d, gap, V) => { const dd = Math.max(1.2, d * V.z); return [dd, Math.max(0.5, (d + gap) * V.z - dd)]; };
const stepIn = (V, x0, y0, cx, cy, x1, y1) => inR(V, Math.min(x0, cx, x1), Math.min(y0, cy, y1), Math.max(x0, cx, x1) - Math.min(x0, cx, x1),
  Math.max(y0, cy, y1) - Math.min(y0, cy, y1));
function trailEls(t, L, V = AT_100) {
  const out = [], z = V.z;
  if (t.older && t.older.segs.some(s => stepIn(V, ...s))) {
    // (Its steps join end to end: one move, then a curve a step.)
    const [d, gap] = dashOf(t.older.d, t.older.gap, V);
    let p = PathBuilder.stroke(d).dash_array([d, gap]), ex = NaN, ey = NaN;
    for (const [x0, y0, cx, cy, x1, y1] of t.older.segs) {
      if (x0 !== ex || y0 !== ey) p = p.move_to(x0 * z, y0 * z);
      p = p.curve_to(x1 * z, y1 * z, cx * z, cy * z);
      ex = x1; ey = y1;
    }
    out.push(window.paint_path(p.build(), t.older.color).absolute().left(0).top(0).w(L.w * z).h(L.h * z).opacity(t.older.o));
  }
  for (const s of t.steps) {
    if (!stepIn(V, s.x0, s.y0, s.cx, s.cy, s.x1, s.y1)) continue;
    const [d, gap] = dashOf(s.d, s.gap, V);
    const p = PathBuilder.stroke(d).dash_array([d, gap]).move_to(s.x0 * z, s.y0 * z).curve_to(s.x1 * z, s.y1 * z, s.cx * z, s.cy * z).build();
    out.push(window.paint_path(p, s.color).absolute().left(0).top(0).w(L.w * z).h(L.h * z).opacity(s.o));
  }
  return out;
}
const crumbEls = (t, V = AT_100) => {
  const d = Math.max(3, 8 * U * V.z), out = [];
  for (const c of t.crumbs) if (inR(V, c.x - 4 * U, c.y - 4 * U, 8 * U, 8 * U))
    out.push(div().absolute().left(c.x * V.z - d / 2).top(c.y * V.z - d / 2).size(d).rounded_full().bg(c.color).opacity(c.o));
  return out;
};

// A circle's name tag (layout px): above it, or below it for every other circle on one box (so neighbours'
// tags don't cover each other); the picked one's a little further off. What the canvas's pointer finds too.
export function tagRect(c, sel) {
  const pw = c.tagW ?? Math.min(textW(shown(c.pr.name), 12 * U) + 16 * U, 160 * U);
  const top = c.below ? (sel ? 26 : 18) * U : -(sel ? 36 : 30) * U - 13 * U;
  return { x: c.x - pw / 2 + (c.tagDx ?? 0), y: c.y + top, w: pw, h: 19 * U };
}
// A circle: glows while it runs, dim when it has ended, its name on a tag above, a bubble with how many it
// stands for. It moves by itself (springs, keyed by its id; none while the view zooms: V.springs); the few
// round dots just behind it move with it. Its core keeps 8 px at the least (V.k), its glow, tag and bubble
// only where the zoom shows them.
const R = 40 * U;
function circleEl(c, act, sel, V = AT_100) {
  const z = V.z, q = V.k, Rq = R * q, color = c.color, run = c.running;
  const k = (x, y, d) => div().absolute().left(Rq + (x - d / 2) * q).top(Rq + (y - d / 2) * q).size(d * q).rounded_full();
  const kids = [], outsider = Boolean(c.pr.outside);
  if (run && !outsider && V.glows) kids.push(k(0, 0, 76 * U).bg(alpha(color, 0.07)), k(0, 0, 48 * U).bg(alpha(color, 0.1)), k(0, 0, 28 * U).bg(alpha(color, 0.16)),
    k(0, 0, 36 * U).border(Math.max(1, 1.5 * U * q)).border_color(alpha(color, 0.45)));
  if (V.glows) for (const h of c.head) kids.push(div().absolute().left(Rq + h.dx * z - h.r * q).top(Rq + h.dy * z - h.r * q).size(2 * h.r * q).rounded_full()
    .bg(h.color ?? color).opacity(h.o));
  if (c.alert) kids.push(k(0, 0, 34 * U).border(Math.max(1, 2 * U * q)).border_color(RED));
  const me = { ...c, id: `circle:${c.id}`, kind: "circle" };
  // From outside the space (§13.4): a hollow gray ring, no glow, no trail.
  kids.push(live(outsider ? k(0, 0, 22 * U).bg(BG).border(Math.max(1, 3 * U * q)).border_color(color).opacity(run ? 1 : 0.4)
    : k(0, 0, 22 * U).bg(color).opacity(run ? 1 : 0.4), me, 10, act, `core:${c.id}`));
  if (!outsider) kids.push(k(0, 0, 8 * U).bg(BG));
  if (sel) kids.push(k(0, 0, 46 * U).border(Math.max(1, 2 * U * q)).border_color(WHITE));
  if (c.count > 1 && V.bubble) kids.push(k(14 * U, -12 * U, 18 * U).bg(color).border(Math.max(1, 2 * U * q)).border_color(BG).flex().items_center()
    .justify_center().text_size(10 * U * q).font_weight(700).text_color(BG).child(num(c.count)));
  if ((c.tag !== false || sel) && V.tags) {
    const t = tagRect(c, sel);
    kids.push(live(div().absolute().left(Rq + (t.x - c.x) * z).top(Rq + (t.y - c.y) * z).w(t.w * z).h(t.h * z).rounded(9.5 * U * z)
      .bg(alpha(BG, 0.92)).border(1).border_color(alpha(color, run ? 0.55 : 0.25)).flex().items_center().justify_center().whitespace_nowrap()
      .overflow_hidden().text_size(12 * U * z).font_weight(600).text_color(color).opacity(run ? 1 : 0.55).child(fit(shown(c.pr.name), 12 * U, t.w - 10 * U)),
    me, 10, act, `tag:${c.id}`));
  }
  let el = div().id(c.id).absolute().left(c.x * z - Rq).top(c.y * z - Rq).size(2 * Rq);
  if (V.springs) el = el.spring("left", { response: 200, damping: 1 }).spring("top", { response: 200, damping: 1 });
  return el.children(kids);
}
// Whether circle C (with its glow and tag) is in the region view V builds.
const circleIn = (c, V) => inR(V, c.x - 2 * R, c.y - 2 * R, 4 * R, 4 * R);

/** The map's parts (the canvas's world) drawn at view UI.view (default AT_100: 100%, all of it), but the
 * circles: they're circlesContent's, above the canvas's hover light. UI: {act (null on the canvas: no
 * handlers), sel, home}. Only the parts in the view's region are built. */
export function mapContent(L, ui) {
  const { act = null, sel, home } = ui, V = ui.view ?? AT_100, z = V.z;
  paint(L);
  const kids = [frameEl(L, V), frameTitle(L, home, V), bandEl(L, act, V)].filter(Boolean);
  const cards = L.cards.filter(c => inR(V, c.x, c.y, c.w, c.h)), boxes = L.boxes.filter(b => inR(V, b.x, b.y, b.w, b.h));
  const oboxes = L.oboxes.filter(b => inR(V, b.x, b.y, b.w, b.h));
  for (const c of cards) kids.push(cardEl(c, act, c.id === sel, V));
  if (V.glows) {
    for (const list of [boxes, oboxes]) for (const b of list) if (b.hot && !b.gone) kids.push(...glow(b, b.sensitive ? RED : KIND[b.did] ?? DIM, (b.kind === "out" ? 10 : 8) * U, V));
    // A sensitive file always glows red, inside the project or out.
    for (const list of [boxes, oboxes]) for (const b of list) if (b.sensitive && !b.hot) kids.push(...glow(b, RED, (b.kind === "out" ? 10 : 8) * U, V).slice(0, 1));
  }
  for (const b of boxes) kids.push(boxEl(b, act, b.id === sel, V));
  for (const b of oboxes) kids.push(boxEl(b, act, b.id === sel, V));
  for (const f of L.fields) if (inR(V, f.x, f.y, f.w, f.h)) kids.push(...fieldEls(f, V));
  // What the box budget left out: one box saying how many more.
  for (const x of L.more) {
    if (!inR(V, x.x, x.y, x.w, x.h)) continue;
    let el = div().absolute().left(x.x * z).top(x.y * z).w(x.w * z).h(x.h * z).rounded(8 * U * z).border(1).border_dashed()
      .border_color(TILE_STROKE).flex().items_center().justify_center().text_size(NAME * z).text_color(DIM).child(V.names ? `+${num(x.count)} more` : "");
    kids.push(act ? el.id(x.id).on_hover((on, cx) => act.hover(x, 2, on, cx)) : el.id(x.id));
  }
  for (const t of L.trails) kids.push(...trailEls(t, L, V));
  for (const c of cards) kids.push(...cardTop(c, V));
  for (const b of boxes) kids.push(...boxTop(b, V));
  for (const b of oboxes) kids.push(...boxTop(b, V));
  for (const t of L.trails) kids.push(...crumbEls(t, V));
  // (Drawn at its own size, as the map was before the canvas: the circles too.)
  if (!ui.view) kids.push(circlesContent(L, ui));
  return div().id("map-content").absolute().left(0).top(0).w(L.w * z).h(L.h * z).children(kids);
}
/** The map's circles at view UI.view, the picked one last (on top): the canvas's layer above its hover light. */
export function circlesContent(L, ui) {
  const { act = null } = ui, V = ui.view ?? AT_100, z = V.z, kids = [];
  const picked = ui.sel?.startsWith?.("circle:") ? ui.sel.slice(7) : null;
  for (const c of L.circles) if (c.id !== picked && circleIn(c, V)) kids.push(circleEl(c, act, false, V));
  for (const c of L.circles) if (c.id === picked && circleIn(c, V)) kids.push(circleEl(c, act, true, V));
  return div().id("map-circles").absolute().left(0).top(0).w(L.w * z).h(L.h * z).children(kids);
}
/** The canvas's hover light on part IT at view V (as the parts' own hover borders were): a box's or a
 * folder's outline lit, in the layer's coordinates; null for a part that has none (a circle, the band). */
export function lightEl(it, V) {
  if (!it || !Number.isFinite(it.w) || !["file", "out", "card", "folded"].includes(it.kind)) return null;
  const z = V.z, box = it.kind === "file" || it.kind === "out";
  const r = (it.kind === "out" ? 10 : box ? 8 : 10) * U * z, bw = !box || !V.names ? 1 : it.sensitive ? line(1.8 * U, V) : it.did ? line(1.5 * U, V) : 1;
  return div().id("map-light").absolute().left(it.x * z).top(it.y * z).w(it.w * z).h(it.h * z).rounded(r).border(bw)
    .border_color(box && it.sensitive ? SENS_TEXT : MUTED);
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
