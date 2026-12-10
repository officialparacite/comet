// (FP1) A panel floating over the map (the owner, Dec 10 2026: "the inspector panel is freely movable and freely
// resizable inside the view. So I could literally place it on left and the lines would still draw"): moved by its
// title, resized from any edge or corner, kept inside the view, its place kept as its distance to its nearest corner
// of the view (so a view that grows or shrinks keeps it there), folded to a tab on the view's edge nearest it. Pure
// functions on rectangles {x, y, w, h} in the view's px (the map's area, its top left 0, 0), and the frame's grips:
// the Inspector uses it now, the files panel (FP2) will too.
import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { U, MUTED, FRAME_BG, FRAME_STROKE, ICON, alpha, see } from "./look.js";

// The grips: an edge's strip, a corner's square, the title's band (from the panel's top), the fold tab's size.
export const GRIP = 6 * U, CORNER = 14 * U, TITLE_H = 66 * U, TITLE_RIGHT = 44 * U, TAB_W = 16 * U, TAB_H = 26 * U, TAB_TOP = 27 * U;
// The kinds of a press on the frame: the title (move) and each edge and corner (t, b, l, r and their pairs).
export const EDGES = ["l", "r", "t", "b"], CORNERS = ["tl", "tr", "bl", "br"];
const CORNER_AT = new Set(CORNERS);
const fin = v => typeof v === "number" && Number.isFinite(v);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// The least and most sizes in a VW x VH view: LEAST {w, h}, MOST {w, h} (each no bigger than the view).
export function boundsOf(vw, vh, least, most) {
  const whi = Math.max(1, Math.min(vw, most.w)), hhi = Math.max(1, Math.min(vh, most.h));
  return { wlo: Math.min(least.w, whi), whi, hlo: Math.min(least.h, hhi), hhi };
}
// Where the panel is in a VW x VH view: KEPT {at, x, y, w, h} (at: the corner it's kept from, "tr" and the like; x, y
// its distances from that corner's sides; w, h its size; any missing: the default, DEF {w, h} at the top right),
// within bounds B, inside the view.
export function placeOf(kept, vw, vh, def, b) {
  const k = kept && typeof kept === "object" ? kept : {};
  // (The default size only within the view: a pane's INSP_W may be past INSP_MOST of a narrow window, as before.)
  const w = fin(k.w) && k.w > 0 ? clamp(k.w, b.wlo, b.whi) : clamp(def.w, Math.min(b.wlo, vw), Math.max(1, vw));
  const h = fin(k.h) && k.h > 0 ? clamp(k.h, b.hlo, b.hhi) : clamp(def.h, Math.min(b.hlo, vh), Math.max(1, vh));
  const at = CORNER_AT.has(k.at) ? k.at : "tr", dx = fin(k.x) ? Math.max(0, k.x) : 0, dy = fin(k.y) ? Math.max(0, k.y) : 0;
  const x = at[1] === "l" ? dx : vw - w - dx, y = at[0] === "t" ? dy : vh - h - dy;
  return { x: clamp(x, 0, Math.max(0, vw - w)), y: clamp(y, 0, Math.max(0, vh - h)), w, h };
}
// Rect R as it's kept: its distance to the view's corner nearest it (a tie: the top, the right), its size.
export function keptOf(r, vw, vh) {
  const left = r.x, right = vw - r.x - r.w, top = r.y, bottom = vh - r.y - r.h;
  const at = (top <= bottom ? "t" : "b") + (right <= left ? "r" : "l"), q = v => Math.round(Math.max(0, v));
  return { at, x: q(at[1] === "l" ? left : right), y: q(at[0] === "t" ? top : bottom), w: Math.round(r.w), h: Math.round(r.h) };
}
// A drag of the frame: KIND "move" (the title) or an edge or corner, from START (the rect at the press), the pointer
// DX, DY (view px) from where it was pressed; within bounds B and inside the VW x VH view (the side not dragged stays).
export function dragged(kind, start, dx, dy, vw, vh, b) {
  if (kind === "move") return { ...start, x: clamp(start.x + dx, 0, Math.max(0, vw - start.w)), y: clamp(start.y + dy, 0, Math.max(0, vh - start.h)) };
  let { x, y, w, h } = start;
  const x1 = x + w, y1 = y + h;
  if (kind.includes("l")) { x = clamp(start.x + dx, Math.max(0, x1 - b.whi), x1 - b.wlo); w = x1 - x; }
  if (kind.includes("r")) w = clamp(start.w + dx, b.wlo, Math.max(b.wlo, Math.min(b.whi, vw - x)));
  if (kind.includes("t")) { y = clamp(start.y + dy, Math.max(0, y1 - b.hhi), y1 - b.hlo); h = y1 - y; }
  if (kind.includes("b")) h = clamp(start.h + dy, b.hlo, Math.max(b.hlo, Math.min(b.hhi, vh - y)));
  return { x, y, w, h };
}
// The biggest free part of a VW x VH view beside rect R (left of it, right of it, above or below it; a tie: in that
// order), each the view's whole height or width; the whole view while R is null (the panel folded or hidden).
export function freeOf(r, vw, vh) {
  if (!r) return { x: 0, y: 0, w: Math.max(1, vw), h: Math.max(1, vh) };
  const parts = [{ x: 0, y: 0, w: r.x, h: vh }, { x: r.x + r.w, y: 0, w: vw - r.x - r.w, h: vh }, { x: 0, y: 0, w: vw, h: r.y }, { x: 0, y: r.y + r.h, w: vw, h: vh - r.y - r.h }];
  let best = parts[0];
  for (const p of parts) if (Math.max(0, p.w) * Math.max(0, p.h) > Math.max(0, best.w) * Math.max(0, best.h) + 1e-6) best = p;
  return { x: best.x, y: best.y, w: Math.max(1, best.w), h: Math.max(1, best.h) };
}
// The view's edge nearest rect R (a tie: right, left, top, bottom): where its fold tab goes.
export function nearestEdge(r, vw, vh) {
  const d = [["r", vw - r.x - r.w], ["l", r.x], ["t", r.y], ["b", vh - r.y - r.h]];
  return d.reduce((a, c) => c[1] < a[1] - 1e-6 ? c : a)[0];
}
// Which side of rect R faces point P: its left or its right (a row's line leaves from there).
export const sideFacing = (r, p) => p.x < r.x + r.w / 2 ? "l" : "r";
// Whether point P is under rect R.
export const under = (r, p) => Boolean(r) && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
// Where a line to point P under rect R ends: INSET outside R's edge nearest P, among the edges with room outside them in
// the VW x VH view (null: none, the panel covers the view); the point then shows the way in to P.
export function edgeOut(r, p, vw, vh, inset) {
  const room = 2 * inset, cy = clamp(p.y, r.y + inset, r.y + r.h - inset), cx = clamp(p.x, r.x + inset, r.x + r.w - inset), out = [];
  if (r.x >= room) out.push([p.x - r.x, { x: r.x - inset, y: cy }]);
  if (vw - r.x - r.w >= room) out.push([r.x + r.w - p.x, { x: r.x + r.w + inset, y: cy }]);
  if (r.y >= room) out.push([p.y - r.y, { x: cx, y: r.y - inset }]);
  if (vh - r.y - r.h >= room) out.push([r.y + r.h - p.y, { x: cx, y: r.y + r.h + inset }]);
  return out.length ? out.reduce((a, c) => c[0] < a[0] ? c : a)[1] : null;
}
// The part of the view a line to a head off it ends in (main.js offEdge's room) and the side it never ends on: while
// the panel spans the view's whole height against its left or right side (or its whole width against the top or the
// bottom), the rest of the view beside it, and that side; else the whole view, no side.
export function offRoom(r, vw, vh, inset) {
  const all = { x0: 0, y0: 0, x1: vw, y1: vh };
  if (!r) return { room: all, not: null };
  const tall = r.y <= inset && r.y + r.h >= vh - inset, wide = r.x <= inset && r.x + r.w >= vw - inset;
  if (tall && r.x + r.w >= vw - inset && r.x > 0) return { room: { ...all, x1: r.x }, not: "right" };
  if (tall && r.x <= inset && r.x + r.w < vw) return { room: { ...all, x0: r.x + r.w }, not: "left" };
  if (wide && r.y <= inset && r.y + r.h < vh) return { room: { ...all, y0: r.y + r.h }, not: "top" };
  if (wide && r.y + r.h >= vh - inset && r.y > 0) return { room: { ...all, y1: r.y }, not: "bottom" };
  return { room: all, not: null };
}

// The frame's grips over a panel (ID its hover ids' stem): the title's band (drag: move; a cursor that says it moves),
// then each edge's strip and each corner's square above them (drag: resize), each telling the monitor its kind
// (act.frameDown(e, cx, kind)); their words go on the hint line (act.hover). The corners come last: on top.
export function frameGrips(id, act) {
  const els = [], hover = (k, el, depth) => el.hover(st => st.bg(alpha(MUTED, 0.18)))
    .on_hover((on, cx) => act.hover({ id: `${id}-grip:${k}`, kind: "frame-grip", grip: k, panel: id }, depth, on, cx))
    .on_mouse_down("left", (e, cx) => act.frameDown(e, cx, k)).on_click((_e, cx) => act.frameUp(cx));
  els.push(div().id(`${id}-grip:move`).absolute().left(GRIP).top(GRIP).right(TITLE_RIGHT).h(TITLE_H - GRIP).cursor_move()
    .on_hover((on, cx) => act.hover({ id: `${id}-grip:move`, kind: "frame-grip", grip: "move", panel: id }, 2, on, cx))
    .on_mouse_down("left", (e, cx) => act.frameDown(e, cx, "move")).on_click((_e, cx) => act.frameUp(cx)));
  els.push(hover("l", div().id(`${id}-grip:l`).absolute().left(0).top(CORNER).bottom(CORNER).w(GRIP).cursor_col_resize(), 3));
  els.push(hover("r", div().id(`${id}-grip:r`).absolute().right(0).top(CORNER).bottom(CORNER).w(GRIP).cursor_col_resize(), 3));
  els.push(hover("t", div().id(`${id}-grip:t`).absolute().top(0).left(CORNER).right(CORNER).h(GRIP).cursor_row_resize(), 3));
  els.push(hover("b", div().id(`${id}-grip:b`).absolute().bottom(0).left(CORNER).right(CORNER).h(GRIP).cursor_row_resize(), 3));
  els.push(hover("tl", div().id(`${id}-grip:tl`).absolute().left(0).top(0).size(CORNER).cursor_nwse_resize(), 4));
  els.push(hover("br", div().id(`${id}-grip:br`).absolute().right(0).bottom(0).size(CORNER).cursor_nwse_resize(), 4));
  els.push(hover("tr", div().id(`${id}-grip:tr`).absolute().right(0).top(0).size(CORNER).cursor_nesw_resize(), 4));
  els.push(hover("bl", div().id(`${id}-grip:bl`).absolute().left(0).bottom(0).size(CORNER).cursor_nesw_resize(), 4));
  return els;
}
export const gripIds = id => ["move", ...EDGES, ...CORNERS].map(k => `${id}-grip:${k}`);
// The tab a folded panel leaves on the view's edge SIDE nearest it (by its rect R in a VW x VH view), its chevron
// pointing back in; a click brings it out (act.showInsp). S: (TR1) Panels see-through (its fill's).
export function foldTab(id, side, r, vw, vh, act, onClick, s = 0) {
  const across = side === "l" || side === "r";
  let el = h_flex().id(`${id}-tab`).absolute();
  if (across) {
    const top = clamp(r.y + TAB_TOP, 0, Math.max(0, vh - TAB_H));
    el = (side === "r" ? el.right(0).rounded_l(6 * U) : el.left(0).rounded_r(6 * U)).top(top).w(TAB_W).h(TAB_H);
  } else {
    const left = clamp(r.x + r.w / 2 - TAB_H / 2, 0, Math.max(0, vw - TAB_H));
    el = (side === "t" ? el.top(0).rounded_b(6 * U) : el.bottom(0).rounded_t(6 * U)).left(left).w(TAB_H).h(TAB_W);
  }
  const icon = side === "r" ? ICON.left : side === "l" ? ICON.chevron : ICON.down;
  return el.items_center().justify_center().cursor_pointer().bg(see(alpha(FRAME_BG, 0.92), s)).border(1).border_color(FRAME_STROKE).hover(st => st.border_color(MUTED))
    .child(svg(icon).size(12 * U).text_color(MUTED))
    .on_hover((on, cx) => act.hover({ id: `${id}-tab`, kind: `${id}-tab`, side }, 3, on, cx))
    .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); act.press(cx); }).on_click((_e, cx) => onClick(cx));
}
