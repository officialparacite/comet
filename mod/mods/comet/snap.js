// (FS) Snapping (the owner's flow redesign, Dec 11 2026, phase 2: "snapping (both Inspectors' corners and edges to the
// visible dots, Bitwig-style)"; no free mode): a panel on the grid (the Inspector, the files Inspector) moved by its
// title lands its top left corner on the nearest dot the canvas shows; resized, each edge it drags lands on the nearest
// dot column or row, the others staying, within its bounds; a pinned one the same with the dots under it now, kept inside
// the view. The dots are canvas.js gridOf's (gridEl draws them at the map's multiples of its spacing s): zoomed in the
// steps are small on the map, zoomed out big, and on screen always GRID_MIN to GRID_MAX px apart. Pure: rectangles
// {x, y, w, h} in the view's px (the map's area, its top left 0, 0), the view V {x, y, z}.
import { gridOf } from "./canvas.js";

// (To 0.01 px: the kept place's own precision, main.js roundG.)
const q = n => Math.round(n * 100) / 100;
/** The screen coordinate of the dot nearest AT along one axis (O: the view's x or y on the map, Z its zoom, S the dots'
 * spacing on the map), among the dots from A to B (screen px); none there (a span shorter than the spacing): AT kept
 * within A and B. */
export function dotNear(at, a, b, o, z, s) {
  const k = Math.round((o + at / z) / s), lo = Math.ceil((o + a / z) / s - 1e-9), hi = Math.floor((o + b / z) / s + 1e-9);
  if (!(lo <= hi)) return Math.max(a, Math.min(b, at));
  return q((Math.max(lo, Math.min(hi, k)) * s - o) * z);
}
/** Rect R (a drag's place, KIND "move" or an edge or corner as panel.js dragged has them) snapped to view V's dots: on
 * the grid anywhere; PINNED inside the VW x VH view; B its bounds (panel.js boundsOf; none: any size). */
export function snapped(kind, r, v, { pinned = false, vw = Infinity, vh = Infinity, b = null } = {}) {
  if (!r || !v || !(v.z > 0) || ![r.x, r.y, r.w, r.h].every(Number.isFinite)) return r;
  const { s } = gridOf(v), z = v.z, X = (at, a, c) => dotNear(at, a, c, v.x, z, s), Y = (at, a, c) => dotNear(at, a, c, v.y, z, s);
  const x0 = pinned ? 0 : -Infinity, y0 = pinned ? 0 : -Infinity, x9 = pinned ? vw : Infinity, y9 = pinned ? vh : Infinity;
  if (kind === "move") return { ...r, x: X(r.x, x0, x9 - r.w), y: Y(r.y, y0, y9 - r.h) };
  const B = b ?? { wlo: 0, whi: Infinity, hlo: 0, hhi: Infinity }, x1 = r.x + r.w, y1 = r.y + r.h;
  let { x, y, w, h } = r;
  if (kind.includes("l")) { x = X(r.x, Math.max(x0, x1 - B.whi), x1 - B.wlo); w = q(x1 - x); }
  if (kind.includes("r")) w = q(X(x1, r.x + B.wlo, Math.min(x9, r.x + B.whi)) - r.x);
  if (kind.includes("t")) { y = Y(r.y, Math.max(y0, y1 - B.hhi), y1 - B.hlo); h = q(y1 - y); }
  if (kind.includes("b")) h = q(Y(y1, r.y + B.hlo, Math.min(y9, r.y + B.hhi)) - r.y);
  return { x, y, w, h };
}
