// (P4, round 2) Rows in and out of the list without ever being drawn over each other (contract round 2b, "smoothness is
// part of the spec"; checklist 2, 17, 132; VR5's fine burst: new rows drawn at their places at once while the kept rows
// glided 900 px through them, rows that left gone at once, the tree "collapsing" until the long glides landed). The rule
// is the reference's layout3 (manim/real_view3.py): a row that comes in starts tucked under the row above it (the last
// row that stays, where it was drawn) and unfolds out from under it while it fades in; a row that goes folds back under
// the row above it that stays while it fades out; every other row glides to its new place at the same time, on the same
// spring (treedraw.js ROW_SPRING), so the list moves as one (no row crosses another's way, no gap opens), and the rows
// coming and going are drawn behind every other row.
// Herdr animates only a value given after the element was drawn (a new element takes its first value at once), so when
// rows come in the layout moves a render later (LATER_MS): first the new rows are drawn at their folder at 0 and every
// other row where it was, then everything is given its new place at once.
// Pure: no Herdr calls (list.js keeps one RowMove, treedraw.js draws by it, tests/mod/p4.mjs checks it).
import { LATER_MS } from "./life.js";
import { POINT_FADE, POINT_MS } from "./point.js";

// A leaving row's fold and fade; a coming row's fade in is the rows' own (point.js POINT_FADE), so once in it draws as
// any row, nothing left to change.
export const LEAVE_MS = 300, ENTER_MS = POINT_MS;

export class RowMove {
  constructor() { this.clear(); }
  clear() { this.prev = null; this.enter = new Map(); this.leave = new Map(); this.given = new Map(); this.due = -Infinity; this.ends = new Map(); this.meterDue = -Infinity; }
  /** A new set of places P for ROWS (the rows placed, in order) at NOW. SAME: the same space shown as before (else nothing
   * moves: a first layout, another space). */
  take(rows, P, now, same = true) {
    const prev = this.prev, at = new Map(), byKey = new Map(), order = [];
    for (const r of rows) { const p = P.at.get(r.key); if (p) { at.set(r.key, { x: p.x, y: p.y, w: p.w, h: p.h }); byKey.set(r.key, r); order.push(r.key); } }
    this.prev = { at, rows: byKey, order };
    // ((P4, checklist 22) A lit row whose end is new (a touch renewed it, or it's new): treedraw's listMeters draws its
    // meter first at the life it has left, and its run-down a render on (meterDue).)
    let renewed = false;
    for (const [k, r] of byKey) if (r.meter > 0 && Number.isFinite(r.ends) && this.ends.get(k) !== r.ends) { this.ends.set(k, r.ends); renewed = true; }
    for (const k of [...this.ends.keys()]) if (!at.has(k)) this.ends.delete(k);
    if (renewed) this.meterDue = now + LATER_MS;
    for (const [k, e] of this.leave) if (at.has(k) || e.until <= now) this.leave.delete(k);
    for (const [k, e] of this.enter) if (!at.has(k) || now >= e.at + LATER_MS + ENTER_MS) this.enter.delete(k);
    if (!same || !prev) { this.enter.clear(); this.leave.clear(); this.given.clear(); this.due = -Infinity; return; }
    const was = k => this.given.get(k) ?? prev.at.get(k)?.y;
    // (Coming in: placed now, not before; drawn first under the last row above it that was shown, where that was drawn.)
    let fresh = 0, above = null;
    for (const k of order) {
      if (prev.at.has(k)) { above = k; continue; }
      if (this.enter.has(k)) continue;
      this.enter.set(k, { at: now, start: above == null ? at.get(k).y : was(above) });
      fresh++;
    }
    // (The layout moves when the new rows can: at once, or a render on.)
    if (fresh) this.due = now + LATER_MS;
    // (Leaving: drawn before, placed no more; folding under the last row above it that stays (else the top), from the
    // moment the layout moves.)
    let stays = null;
    for (const k of prev.order) {
      if (at.has(k)) { stays = k; continue; }
      const p = prev.at.get(k), r = prev.rows.get(k);
      const to = stays == null ? 0 : at.get(stays).y, old = this.leave.get(k), from = Math.max(now, this.due);
      this.leave.set(k, { row: old?.row ?? r, place: old?.place ?? { ...p, y: was(k) ?? p.y }, to, from: old?.from ?? from, until: old?.until ?? from + LEAVE_MS });
    }
    for (const k of [...this.given.keys()]) if (!at.has(k) && !this.leave.has(k)) this.given.delete(k);
  }
  /** Row KEY placed at Y (its place now) as drawn at NOW: {y (the top to draw), o (its opacity's share, 0 or 1), tr (its
   * fade: null, or the transition to give it)}; null: drawn as any row (at Y). */
  rowOf(key, y, now) {
    const e = this.enter.get(key);
    if (e && now < e.at + LATER_MS) { this.given.set(key, e.start); return { y: e.start, o: 0, tr: null }; }
    // (Until the layout moves every row holds the top it was given, those still fading in too: all move at once.)
    const fading = Boolean(e) && now < e.at + LATER_MS + ENTER_MS;
    if (now < this.due && this.given.has(key)) return { y: this.given.get(key), o: 1, tr: fading ? ENTER_FADE : null };
    this.given.set(key, y);
    return fading ? { y, o: 1, tr: ENTER_FADE } : null;
  }
  /** The rows still leaving at NOW: [{key, row, y (the top to draw), place (its last place: x, w, h), o, tr}], drawn behind
   * the placed rows. */
  leaving(now) {
    const out = [];
    for (const [key, e] of this.leave) {
      if (e.until <= now) continue;
      const go = now >= e.from;
      out.push({ key, row: e.row, place: e.place, y: go ? e.to : e.place.y, o: go ? 0 : 1, tr: go ? LEAVE_FADE : null });
    }
    return out;
  }
  /** The ms from NOW to the next render this motion needs (the layout's move, a leaving row's start or end), or null. */
  next(now) {
    let t = Infinity;
    if (this.due > now) t = this.due;
    if (this.meterDue > now) t = Math.min(t, this.meterDue);
    for (const e of this.enter.values()) { const a = e.at + LATER_MS; if (a > now) t = Math.min(t, a); }
    for (const e of this.leave.values()) { if (e.from > now) t = Math.min(t, e.from); else if (e.until > now) t = Math.min(t, e.until); }
    return Number.isFinite(t) ? Math.max(1, Math.ceil(t - now)) : null;
  }
}
// A coming row's fade in (the rows' own), a leaving row's fade out (linear, as the reference's alphas).
export const ENTER_FADE = POINT_FADE, LEAVE_FADE = Object.freeze({ duration: LEAVE_MS });
