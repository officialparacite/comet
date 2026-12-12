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
// ((FIX, the 0.24 s hole) A move waits for rows that come in after it was set at most MOVE_MOST from its first ones: a
// ripple's waves let rows in every few tens of ms while it runs (flow.js waits, list.js hidden), and each put the whole
// list's move off another LATER_MS, so the list stood still with the new rows at 0 under their folders until the last
// wave had passed (P4's fine burst at 15.36-15.60 s; tests/mod/fix.mjs section 2: ten waves 40 ms apart held it 528 ms).)
export const MOVE_MOST = 2 * LATER_MS;

export class RowMove {
  constructor() { this.clear(); }
  clear() { this.prev = null; this.enter = new Map(); this.leave = new Map(); this.given = new Map(); this.due = -Infinity; this.dueFrom = -Infinity; this.movedAt = -Infinity; this.ends = new Map(); this.meterDue = -Infinity; }
  /** A new set of places P for ROWS (the rows placed, in order) at NOW. SAME: the same space shown as before (else nothing
   * moves: a first layout, another space). */
  take(rows, P, now, same = true) {
    // (P's own places, kept as they are: no copy a row.)
    const prev = this.prev, at = P.at;
    this.prev = { at, rows };
    // ((P4, checklist 22) A lit row whose end is new (a touch renewed it, or it's new): treedraw's listMeters draws its
    // meter first at the life it has left, and its run-down a render on (meterDue).)
    let renewed = false;
    for (const r of rows) if (r.meter > 0 && Number.isFinite(r.ends) && this.ends.get(r.key) !== r.ends) { this.ends.set(r.key, r.ends); renewed = true; }
    if (this.ends.size > at.size) for (const k of [...this.ends.keys()]) if (!at.has(k)) this.ends.delete(k);
    if (renewed) this.meterDue = now + LATER_MS;
    for (const [k, e] of this.leave) if (at.has(k) || e.until <= now) this.leave.delete(k);
    for (const [k, e] of this.enter) if (!at.has(k) || now >= e.at + LATER_MS + ENTER_MS) this.enter.delete(k);
    if (!same || !prev) { this.enter.clear(); this.leave.clear(); this.given.clear(); this.due = this.dueFrom = -Infinity; return; }
    const was = k => this.given.get(k) ?? prev.at.get(k)?.y;
    // ((M7) A row that stays but takes another place in the order (P2's order: a folder turning gray goes below the live
    // rows) would glide across every row between: it leaves its old place at once and comes in at its new one as a new
    // row does, and anchors no other row's fold. Out of order: the rows kept outside the longest run of them that keeps
    // its order (outOfOrder).)
    const moved = outOfOrder(prev.rows, rows, prev.at, at);
    // (Coming in: placed now, not before; drawn first under the last row above it that was shown, where that was drawn.)
    let fresh = 0, above = null;
    for (const r of rows) {
      const k = r.key;
      if (!at.has(k)) continue;
      if (prev.at.has(k) && !moved.has(k)) { above = k; continue; }
      if (this.enter.has(k)) continue;
      this.enter.set(k, { at: now, start: above == null ? at.get(k).y : was(above), jump: moved.has(k) });
      fresh++;
    }
    // (The layout moves when the new rows can: a render on; ((FIX) a move already set, or due and not drawn yet (movedAt),
    // is put off for later rows at most MOVE_MOST from its first ones: rows too late for it move a render after their own
    // coming, as any.)
    if (fresh) {
      if (!(this.due > now) && !(this.movedAt < this.due)) this.dueFrom = now;
      this.due = Math.min(now + LATER_MS, this.dueFrom + MOVE_MOST);
    }
    // (Leaving: drawn before, placed no more; folding under the last row above it that stays (else the top), from the
    // moment the layout moves.)
    let stays = null;
    for (const r of prev.rows) {
      const k = r.key, p = prev.at.get(k);
      if (!p) continue;
      if (at.has(k)) { if (!moved.has(k)) stays = k; continue; }
      const to = stays == null ? 0 : at.get(stays).y, old = this.leave.get(k), from = Math.max(now, this.due);
      this.leave.set(k, { row: old?.row ?? r, place: old?.place ?? { x: p.x, y: was(k) ?? p.y, w: p.w, h: p.h }, to, from: old?.from ?? from, until: old?.until ?? from + LEAVE_MS });
    }
    if (this.given.size > at.size) for (const k of [...this.given.keys()]) if (!at.has(k) && !this.leave.has(k)) this.given.delete(k);
  }
  /** Row KEY placed at Y (its place now) as drawn at NOW: {y (the top to draw), o (its opacity's share, 0 or 1), tr (its
   * fade: null, or the transition to give it)}; null: drawn as any row (at Y). */
  rowOf(key, y, now) {
    const e = this.enter.get(key);
    // ((M7) A row out of order (e.jump) is drawn there at once: no glide across the rows between, no fade.)
    if (e && now < e.at + LATER_MS) { this.given.set(key, e.start); return e.jump ? { y: e.start, o: 0, tr: null, jump: true } : { y: e.start, o: 0, tr: null }; }
    // (Until the layout moves every row holds the top it was given, those still fading in too: all move at once.)
    const fading = Boolean(e) && now < e.at + LATER_MS + ENTER_MS;
    if (now < this.due && this.given.has(key)) return { y: this.given.get(key), o: 1, tr: fading ? ENTER_FADE : null };
    this.given.set(key, y);
    // ((FIX) The move drawn (a row given its new place at or past the due): take() knows it's done.)
    if (now > this.movedAt) this.movedAt = now;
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
/** ((M7) The keys of the rows placed in both PREV_AT and AT (PREV_ROWS' order then, ROWS' now) that changed their place in
 * the order: all but the longest run of them in the same order in both (a longest increasing subsequence). */
export function outOfOrder(prevRows, rows, prevAt, at) {
  const pos = new Map();
  let n = 0;
  for (const r of rows) if (at.has(r.key) && prevAt.has(r.key)) pos.set(r.key, n++);
  const seq = [];
  for (const r of prevRows) { const i = pos.get(r.key); if (i !== undefined) seq.push([r.key, i]); }
  // (Patience sorting: tails[j] the index into seq of the smallest end of a run j + 1 long; back links rebuild it.)
  const tails = [], back = new Array(seq.length);
  for (let q = 0; q < seq.length; q++) {
    let lo = 0, hi = tails.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (seq[tails[mid]][1] < seq[q][1]) lo = mid + 1; else hi = mid; }
    back[q] = lo > 0 ? tails[lo - 1] : -1;
    tails[lo] = q;
  }
  const keep = new Set();
  for (let q = tails.length ? tails[tails.length - 1] : -1; q >= 0; q = back[q]) keep.add(seq[q][0]);
  const out = new Set();
  for (const [k] of seq) if (!keep.has(k)) out.add(k);
  return out;
}
// A coming row's fade in (the rows' own), a leaving row's fade out (linear, as the reference's alphas).
export const ENTER_FADE = POINT_FADE, LEAVE_FADE = Object.freeze({ duration: LEAVE_MS });
