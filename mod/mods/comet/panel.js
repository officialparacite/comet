// (FP1) A panel floating over the map (the owner, Dec 10 2026: "the inspector panel is freely movable and freely
// resizable inside the view. So I could literally place it on left and the lines would still draw"): moved by its
// title, resized from any edge or corner, kept inside the view, its place kept as its distance to its nearest corner
// of the view (so a view that grows or shrinks keeps it there), folded to a tab on the view's edge nearest it. Pure
// functions on rectangles {x, y, w, h} in the view's px (the map's area, its top left 0, 0), and the frame's grips:
// the Inspector uses it now, the files panel (FP2) will too.
import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { U, MUTED, FRAME_BG, FRAME_STROKE, BG, WHITE, alpha, see } from "./look.js";

// The grips: an edge's strip, a corner's square, the title's band (from the panel's top; its right end left of the pin).
export const GRIP = 6 * U, CORNER = 14 * U, TITLE_H = 66 * U, TITLE_RIGHT = 44 * U;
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
// ((FW) MORE: other panels pinned over the view (the files Inspector): the part is cut again beside each one lying in it,
// so with both Inspectors pinned at the view's sides it's the room between them.)
export function freeOf(r, vw, vh, more = []) {
  let f = freeBeside(r, vw, vh);
  for (const m of Array.isArray(more) ? more : []) {
    if (!m || Math.min(f.x + f.w, m.x + m.w) <= Math.max(f.x, m.x) || Math.min(f.y + f.h, m.y + m.h) <= Math.max(f.y, m.y)) continue;
    const g = freeBeside({ x: m.x - f.x, y: m.y - f.y, w: m.w, h: m.h }, f.w, f.h);
    f = { x: f.x + g.x, y: f.y + g.y, w: g.w, h: g.h };
  }
  return f;
}
function freeBeside(r, vw, vh) {
  if (!r) return { x: 0, y: 0, w: Math.max(1, vw), h: Math.max(1, vh) };
  const parts = [{ x: 0, y: 0, w: r.x, h: vh }, { x: r.x + r.w, y: 0, w: vw - r.x - r.w, h: vh }, { x: 0, y: 0, w: vw, h: r.y }, { x: 0, y: r.y + r.h, w: vw, h: vh - r.y - r.h }];
  let best = parts[0];
  for (const p of parts) if (Math.max(0, p.w) * Math.max(0, p.h) > Math.max(0, best.w) * Math.max(0, best.h) + 1e-6) best = p;
  return { x: best.x, y: best.y, w: Math.max(1, best.w), h: Math.max(1, best.h) };
}
// (FP1, (FW) both Inspectors) The part of a W-wide view's bottom row (ROW tall, H the view's height) the corner controls
// share: all of it, or beside each panel in RECTS (nulls left out) that comes down over the row, the bigger part (a
// tie: its left), so no control is ever under a pinned panel (Herdr would hand a click on it to what's on top).
export function spanOf(rects, w, h, row) {
  let x0 = 0, x1 = w;
  for (const r of Array.isArray(rects) ? rects : []) {
    if (!r || r.y + r.h <= h - row || r.x + r.w <= x0 || r.x >= x1) continue;
    if (Math.max(0, r.x - x0) >= Math.max(0, x1 - r.x - r.w)) x1 = Math.max(x0, r.x); else x0 = Math.min(x1, r.x + r.w);
  }
  return { x0, x1 };
}
// (FW) The Inspectors' first places in tree mode, as the reference has them (manim/real_view.py: the process Inspector
// 372 px of 1920 at the left, the files Inspector 536 px at the right, both from under the top bar to above the hint
// bar): pinned, flush with the view's left and right edges, its whole height, FIRST_PROCS and FIRST_FILES of its width
// (a VW-wide view's, within bounds B: their least and most widths).
export const FIRST_PROCS = 0.19, FIRST_FILES = 0.28;
export const firstW = (vw, frac, b) => Math.max(b.wlo, Math.min(b.whi, Math.round(vw * frac)));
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
// (IG1) The Inspector on the grid (the owner, Dec 10 2026: "The inspector should be part of grid, so if screen moves the
// inspector is not shows since it's placed like any other node on the grid. Except if I toggle on the option on the
// inspector itself to always stay on top"): its place G {x, y} in the map's px, its size W x H in the view's px at every
// zoom (its words stay readable); where it is in view V {x, y, z}.
export const onScreen = (g, w, h, v) => ({ x: (g.x - v.x) * v.z, y: (g.y - v.y) * v.z, w, h });
// Its place on the grid for rect R in view V (R's top left).
export const onGrid = (r, v) => ({ x: v.x + r.x / v.z, y: v.y + r.y / v.z });
// How much of it must show for it to count as in view, and its chip's size.
export const SEEN = 24 * U, CHIP_W = 98 * U, CHIP_H = 24 * U, CHIP_IN = 10 * U;
// (IG1) Where the chip that points to it goes while rect R is off the VW x VH view (null: in view): at the view's edge
// nearest it, level with it (inside by CHIP_IN), and its arrow the way to it.
export function chipOf(r, vw, vh) {
  const ox = r.x + r.w < SEEN ? -1 : r.x > vw - SEEN ? 1 : 0, oy = r.y + r.h < SEEN ? -1 : r.y > vh - SEEN ? 1 : 0;
  if (!ox && !oy) return null;
  const x = clamp(r.x + r.w / 2 - CHIP_W / 2, CHIP_IN, Math.max(CHIP_IN, vw - CHIP_W - CHIP_IN)), y = clamp(r.y + r.h / 2 - CHIP_H / 2, CHIP_IN, Math.max(CHIP_IN, vh - CHIP_H - CHIP_IN));
  const arrow = { "-1,-1": "\u2196", "0,-1": "\u2191", "1,-1": "\u2197", "-1,0": "\u2190", "1,0": "\u2192", "-1,1": "\u2199", "0,1": "\u2193", "1,1": "\u2198" }[`${ox},${oy}`];
  return { x: ox < 0 ? CHIP_IN : ox > 0 ? Math.max(CHIP_IN, vw - CHIP_W - CHIP_IN) : x, y: oy < 0 ? CHIP_IN : oy > 0 ? Math.max(CHIP_IN, vh - CHIP_H - CHIP_IN) : y, w: CHIP_W, h: CHIP_H, ox, oy, arrow };
}
// (IG1) The chip itself (C from chipOf; DX, DY: where it's drawn from, the Inspector's top left): "Inspector" and the
// arrow toward it; a click brings it into view (act.inspChip). S: (TR1) Panels see-through (its fill's).
export function chipEl(c, dx, dy, act, s = 0) {
  return h_flex().id("insp-chip").absolute().left(c.x - dx).top(c.y - dy).w(c.w).h(c.h).rounded(c.h / 2).items_center().justify_center().gap(5 * U)
    .cursor_pointer().bg(see(alpha(FRAME_BG, 0.92), s)).border(1).border_color(FRAME_STROKE).hover(st => st.border_color(MUTED))
    .child(div().text_size(12 * U).font_weight(600).text_color(MUTED).child(c.ox < 0 || (c.ox === 0 && c.oy < 0) ? `${c.arrow} Inspector` : `Inspector ${c.arrow}`))
    .on_hover((on, cx) => act.hover({ id: "insp-chip", kind: "insp-chip", ox: c.ox, oy: c.oy }, 3, on, cx))
    .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); act.press(cx); }).on_click((_e, cx) => act.inspChip(cx));
}

// (FI) The flow's slots (the flow redesign, Dec 11 2026, contract.md "The flow"): the process Inspector's one output on
// its right edge and the files Inspector's one input on its left edge, each a wide white glowing bar centred on that
// edge's middle (special nodes' look: three soft glows round a white core edged in the background's colour, as the
// videos draw it); LIT 1 while something flows through it, SLOT_DIM while nothing does. No handlers: it takes no pointer.
export const SLOT_W = 10 * U, SLOT_H = 44 * U, SLOT_DIM = 0.55, SLOT_GLOW = [[12 * U, 0.06], [7 * U, 0.12], [3.5 * U, 0.22]];
// Its element (ID), centred at X, Y in its parent's px.
export function slotEl(id, x, y, lit = 1) {
  const g = SLOT_GLOW[0][0], W = SLOT_W + g, H = SLOT_H + g, kids = [];
  for (const [grow, o] of SLOT_GLOW) kids.push(div().absolute().left((g - grow) / 2).top((g - grow) / 2).w(SLOT_W + grow).h(SLOT_H + grow).rounded((SLOT_W + grow) / 2).bg(alpha(WHITE, o * lit)));
  kids.push(div().id(`${id}-core`).absolute().left(g / 2).top(g / 2).w(SLOT_W).h(SLOT_H).rounded(SLOT_W / 2).bg(alpha(WHITE, 0.95 * lit)).border(1.5 * U).border_color(BG));
  return div().id(id).absolute().left(x - W / 2).top(y - H / 2).w(W).h(H).children(kids);
}
