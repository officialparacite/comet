// (R2F-a, round 2's hovering: contract.md "Dec 11 2026, round 2" Hovering and round 2b's "Pointing in the new look";
// spec-checklist item 95; video 25 at 10.5-15 s) While a process entry (live or history) is pointed at, the tree's guide
// lines from `/` down each path to its lit files are drawn in the process's colour; the folders on the way stay plain
// (their boxes are the pointing part's: point.js lights the files and dims the rest). Leaving puts the guides back.
// A row's guide (treedraw.js guideEls) runs down its folder's guide line from the row above it in that folder (or the
// folder's bottom) to its own middle, then across to its left edge. On a path, a folder's line is traced down to its
// last child on a path (so a row between two traced ones keeps the line unbroken) and each row on a path gets its
// stub. The traced pieces are drawn over the rows in a layer of their own at full strength (the rows they pass fade
// to 22% with everything else), each row's pieces in a box on its row's top spring, so they glide with it; the layer
// fades in and out with the pointing part's own fade. Pure builders; main.js says what's pointed at and its colour.
import { div } from "gpui-kit";
import { U } from "./look.js";
// ((M6) Where a folder's guide line runs: R2F-b's guideIn, as treedraw.js listGeo draws the guides.)
import { guideIn } from "./screen.js";
import { GUIDE_W, ROW_SPRING } from "./treedraw.js";
import { POINT_FADE, POINT_MS } from "./point.js";

export { POINT_MS as TRACE_MS };

/** The rows on a lit path of layout L: LIT {rows, ups} (point.js linked: the lit rows and their folders not lit). {on:
 * the row keys on a path, last: a folder's key -> the index (in L.rows) of its last child on a path}. Null: none. */
export function traceOf(L, lit) {
  const rows = L?.rows ?? [], row = L?.row instanceof Map ? L.row : null, on = new Set(), last = new Map();
  if (!lit || !row || !rows.length) return null;
  for (const k of lit.rows ?? []) if (row.has(k)) on.add(k);
  for (const k of lit.ups ?? []) if (row.has(k)) on.add(k);
  if (!on.size) return null;
  rows.forEach((r, i) => { if (on.has(r.key) && r.parent != null) last.set(r.parent, i); });
  return last.size ? { on, last } : null;
}

/** The traced pieces for T (traceOf) on the list's places P (screen.js placeRows) with geo G, in colour COLOR, as
 * treedraw.js listRows draws the guides (the list's px); UI: built ({y0, y1}: the rows the world builds), pinned (the
 * pinned root's key: its children's line hangs from its place as every row's does), springs (false: none). [] when
 * nothing's traced. */
export function traceEls(L, G, P, T, color, ui = {}) {
  const out = [];
  if (!T || !L?.rows || !P?.at || !color) return out;
  const z = G.text / U, w = Math.max(1, GUIDE_W * z), B = ui.built ?? null, prev = new Map();
  L.rows.forEach((r, i) => {
    const p = P.at.get(r.key);
    if (!p) return;
    const pp = r.parent == null ? null : P.at.get(r.parent);
    const above = pp ? prev.get(r.parent) ?? pp.y + pp.h : null;
    if (pp) prev.set(r.parent, p.y + p.h / 2);
    if (above === null || p.pocket != null || r.key === ui.pinned) return;
    const down = (T.last.get(r.parent) ?? -1) >= i, stub = T.on.has(r.key);
    if (!down && !stub) return;
    if (B && (p.top + G.rowH < B.y0 || above > B.y1)) return;
    const gx = pp.x + guideIn(G), mid = p.y + p.h / 2, kids = [];
    if (down) kids.push(div().absolute().left(gx - p.x - w / 2).top(above - p.y).w(w).h(Math.max(w, mid - above)).bg(color));
    if (stub) kids.push(div().absolute().left(gx - p.x).top(mid - p.y - w / 2).w(Math.max(w, p.x - gx)).h(w).bg(color));
    let el = div().id(`trace:${r.id ?? r.key}`).absolute().left(p.x).top(p.y).w(p.w).h(p.h);
    if (ui.springs !== false) el = el.spring("top", ROW_SPRING);
    out.push(el.children(kids));
  });
  return out;
}

/** The layer over the rows (main.js: appended to the world's rows): ELS (traceEls) at strength ON (1 while traced, 0
 * as it fades out), fading natively (point.js POINT_FADE); drawn always, empty at 0 while nothing's traced, so a trace
 * fades in from the layer as it was drawn before. W, H: the rows' layer's size. */
export const traceLayer = (els, on, w, h) => div().id("tree-trace").absolute().left(0).top(0).w(w).h(h)
  .opacity(on ? 1 : 0).transition("opacity", POINT_FADE).children(els);
