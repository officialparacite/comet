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
// The rows' top spring's response (treedraw.js ROW_SPRING's, which imports this file's): where a row is drawn mid-glide,
// as Herdr's spring has it (damping 1; screen.js Glide's formula), so a row coming in starts where its anchor is drawn.
export const MOVE_RESPONSE = 360;
const W = 2 * Math.PI * 1000 / MOVE_RESPONSE;
const valueAt = (c, t) => { const s = Math.max(0, t - c.at) / 1000; return c.to + (c.c1 + c.c2 * s) * Math.exp(-W * s); };
const speedAt = (c, t) => { const s = Math.max(0, t - c.at) / 1000; return (c.c2 - W * (c.c1 + c.c2 * s)) * Math.exp(-W * s); };

export class RowMove {
  constructor() { this.clear(); }
  clear() { this.prev = null; this.before = null; this.L = null; this.enter = new Map(); this.leave = new Map(); this.given = new Map(); this.spring = new Map(); this.due = -Infinity; }
  // Row KEY given top Y at NOW (its spring from where it's drawn then; FIRST: a new element, there at once).
  give(key, y, now, first = false) {
    this.given.set(key, y);
    const c = this.spring.get(key);
    if (!c || first) { this.spring.set(key, { to: y, c1: 0, c2: 0, at: now }); return; }
    if (c.to === y) return;
    const x = valueAt(c, now), v = speedAt(c, now), c1 = x - y;
    this.spring.set(key, { to: y, c1, c2: v + W * c1, at: now });
  }
  /** Where row KEY is drawn at T (its spring's place), else its last given top. */
  drawnAt(key, t) { const c = this.spring.get(key); return c ? valueAt(c, t) : this.given.get(key); }
  /** A new set of places P for ROWS (the rows placed, in order) of layout L at NOW. SAME: the same space shown as before
   * (else nothing moves: a first layout, another space). (BEFORE: the last places of the layout before L, the rows shown
   * then: list.js hidden() never holds one of them back again.) */
  take(rows, P, now, same = true, L = null) {
    if (L !== this.L) { this.before = same ? this.prev : null; this.L = L; }
    const prev = this.prev, at = new Map(), byKey = new Map(), order = [];
    for (const r of rows) { const p = P.at.get(r.key); if (p) { at.set(r.key, { x: p.x, y: p.y, w: p.w, h: p.h }); byKey.set(r.key, r); order.push(r.key); } }
    this.prev = { at, rows: byKey, order };
    for (const [k, e] of this.leave) if (at.has(k) || e.until <= now) this.leave.delete(k);
    for (const [k, e] of this.enter) if (!at.has(k) || now >= e.at + LATER_MS + ENTER_MS) this.enter.delete(k);
    if (!same || !prev) { this.enter.clear(); this.leave.clear(); this.given.clear(); this.due = -Infinity; return; }
    const was = k => this.given.get(k) ?? prev.at.get(k)?.y;
    // (Coming in: placed now, not before; drawn first under the last row above it that was shown, where that was drawn.)
    let fresh = 0, above = null;
    for (const k of order) {
      if (prev.at.has(k)) { above = k; continue; }
      if (this.enter.has(k)) continue;
      // (Where its anchor will be drawn when it starts out from under it, a render on.)
      const a = above == null ? undefined : this.drawnAt(above, now + LATER_MS) ?? was(above);
      this.enter.set(k, { at: now, start: a ?? at.get(k).y });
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
    for (const k of [...this.given.keys()]) if (!at.has(k) && !this.leave.has(k)) { this.given.delete(k); this.spring.delete(k); }
  }
  /** Row KEY placed at Y (its place now) as drawn at NOW: {y (the top to draw), o (its opacity's share, 0 or 1), tr (its
   * fade: null, or the transition to give it)}; null: drawn as any row (at Y). */
  rowOf(key, y, now) {
    const e = this.enter.get(key);
    if (e && now < e.at + LATER_MS) { if (this.given.get(key) !== e.start) this.give(key, e.start, now, true); return { y: e.start, o: 0, tr: null }; }
    // (Until the layout moves every row holds the top it was given, those still fading in too: all move at once.)
    const fading = Boolean(e) && now < e.at + LATER_MS + ENTER_MS;
    if (now < this.due && this.given.has(key)) return { y: this.given.get(key), o: 1, tr: fading ? ENTER_FADE : null };
    this.give(key, y, now, !this.spring.has(key));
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
    for (const e of this.enter.values()) { const a = e.at + LATER_MS; if (a > now) t = Math.min(t, a); }
    for (const e of this.leave.values()) { if (e.from > now) t = Math.min(t, e.from); else if (e.until > now) t = Math.min(t, e.until); }
    return Number.isFinite(t) ? Math.max(1, Math.ceil(t - now)) : null;
  }
}
// A coming row's fade in (the rows' own), a leaving row's fade out (linear, as the reference's alphas).
export const ENTER_FADE = POINT_FADE, LEAVE_FADE = Object.freeze({ duration: LEAVE_MS });
