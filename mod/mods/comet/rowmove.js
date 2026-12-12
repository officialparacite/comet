// (P4, round 2; MOTION, round 2) Rows in and out of the list as the videos draw them, never one over another (contract
// round 2b, "smoothness is part of the spec"; checklist 2, 17, 132). The owner's PC (VR-PC1, a real GPU) showed P4's rule
// (a coming row unfolding out from under the row above, a leaving one folding back under it) stacking the rows on their
// way a few px apart with their names over each other, at every fold and open. The rule now:
// - a row going fades out in place (LEAVE_MS); only then do the rows below glide up;
// - a row coming in is drawn at its own place at 0, the rows below glide down to make room, and it fades in (ENTER_MS)
//   once the rows around it have left its box: its fade's delay comes from a model of Herdr's spring (aim, track);
// - a row that changes its place in the order (M7's outOfOrder: a folder turning gray goes below the live rows) fades
//   out where it was, goes to its new place unseen when the list moves, and fades in there as a coming row;
// - every other row glides to its new place on the same spring at the same moment (treedraw.js ROW_SPRING), so kept
//   rows never cross each other; rows on their way are drawn behind the rest; a row's height never changes.
// Herdr animates only a value given after the element was drawn (a new element takes its first value at once), so new
// rows are drawn at 0 a render before the list moves (LATER_MS), and the move is one moment for every row.
// Pure: no Herdr calls (list.js keeps one RowMove, treedraw.js draws by it, tests/mod/p4.mjs and motion.mjs check it).
import { LATER_MS } from "./life.js";
import { ROW_SPRING } from "./treedraw.js";

// A leaving row's fade out (P4's 300 ms, the videos' fold), a coming row's fade in (real_view3.py layout3: 0.15 s).
export const LEAVE_MS = 300, ENTER_MS = 150;
// ((FIX, the 0.24 s hole) A move waits for rows that come in after it was set at most MOVE_MOST from its first ones: a
// ripple's waves let rows in every few tens of ms (flow.js waits, list.js hidden), and each put the whole list's move off
// another LATER_MS (tests/mod/fix.mjs section 2: ten waves 40 ms apart held it 528 ms).)
export const MOVE_MOST = 2 * LATER_MS;
// The spring as Herdr runs it (gpui-base motion::spring, damping 1): x(s) = to + (c1 + c2 s) e^(-W s), s in ms; at rest
// within EPS px. A coming row's box is looked at every STEP ms of its neighbours' way, at most HORIZON ms.
const W = 2 * Math.PI / ROW_SPRING.response, EPS = ROW_SPRING.epsilon ?? 0.5, STEP = 8, HORIZON = 1200, TOL = 0.5, FADE_TAIL = 12;
// (1 + W t) e^(-W t) every STEP ms: how far a spring from rest still has to go, as a share of its way.
const LEFT = Array.from({ length: Math.ceil(HORIZON / STEP) + 2 }, (_, i) => (1 + W * i * STEP) * Math.exp(-W * i * STEP));
/** The ms a spring D px (or D's bound: |c1| + |c2| / W) from its target needs to come within EPS of it. */
export function restMs(d) {
  if (!(d > EPS)) return 0;
  const q = EPS / d;
  let lo = 0, hi = LEFT.length - 1;
  if (LEFT[hi] > q) return hi * STEP;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (LEFT[mid] <= q) hi = mid; else lo = mid + 1; }
  return lo * STEP;
}

export class RowMove {
  constructor() { this.clear(); }
  clear() {
    this.prev = null; this.enter = new Map(); this.leave = new Map(); this.given = new Map(); this.spr = new Map();
    this.due = -Infinity; this.dueFrom = -Infinity; this.movedAt = -Infinity; this.settle = -Infinity; this.heldUntil = -Infinity;
    this.ends = new Map(); this.meterDue = -Infinity; this.soonAt = -Infinity;
  }
  /** A new set of places P for ROWS (the rows placed, in order) at NOW. SAME: the same space shown as before (else nothing
   * moves: a first layout, another space). VIEW: {y0, y1}, the list's px around what's on screen (a row going out of it
   * goes at once, and nothing waits for it). */
  take(rows, P, now, same = true, view = null) {
    const prev = this.prev, at = P.at;
    this.prev = { at, rows };
    // ((P4, checklist 22) A lit row whose end is new (a touch renewed it, or it's new): treedraw's listMeters draws its
    // meter first at the life it has left, and its run-down a render on (meterDue).)
    let renewed = false;
    for (const r of rows) if (r.meter > 0 && Number.isFinite(r.ends) && this.ends.get(r.key) !== r.ends) { this.ends.set(r.key, r.ends); renewed = true; }
    if (this.ends.size > at.size) for (const k of [...this.ends.keys()]) if (!at.has(k)) this.ends.delete(k);
    if (renewed) this.meterDue = now + LATER_MS;
    if (!same || !prev) {
      this.enter.clear(); this.leave.clear(); this.given.clear(); this.spr.clear();
      this.due = this.dueFrom = this.movedAt = this.settle = this.heldUntil = -Infinity;
      return;
    }
    const seen = (y, h) => !view || (y + h >= view.y0 && y <= view.y1);
    // (Leaving: drawn before, placed no more: it fades out where it is drawn (its last top given), unless it isn't seen
    // (out of view, or a coming row that never began its fade in).)
    let fadeEnd = -Infinity;
    for (const [k, e] of this.leave) if (at.has(k) || e.until <= now) this.leave.delete(k);
    for (const r of prev.rows) {
      const k = r.key, p = prev.at.get(k);
      if (!p || at.has(k) || this.leave.has(k)) continue;
      const y = this.given.get(k) ?? p.y, e = this.enter.get(k), shown = !e || e.fading || (e.start != null && e.start < now);
      if (!shown || !seen(y, p.h)) continue;
      this.leave.set(k, { row: r, place: { x: p.x, y, w: p.w, h: p.h }, from: now, until: now + LEAVE_MS });
      fadeEnd = Math.max(fadeEnd, now + LEAVE_MS);
    }
    for (const [k, e] of this.enter) if (!at.has(k) || (e.start != null && now >= e.start + ENTER_MS)) this.enter.delete(k);
    for (const k of [...this.given.keys()]) if (!at.has(k) && !this.leave.has(k)) { this.given.delete(k); this.spr.delete(k); }
    // ((M7) A row that stays but takes another place in the order would glide across every row between: it fades out
    // where it is and comes in at its new place as a new row does.)
    const moved = outOfOrder(prev.rows, rows, prev.at, at);
    // (Coming in: placed now, not before: drawn at its place at 0 until the list has moved and its box is clear. A row
    // still waiting for its box to clear waits for this move's room instead, unseen.)
    let fresh = 0;
    for (const [k, e] of this.enter) if (e.start != null && e.start > now && at.get(k)?.y !== e.y) { e.start = null; e.jump = true; e.fading = false; fresh++; }
    for (const r of rows) {
      const k = r.key, p = at.get(k);
      if (!p) continue;
      const jump = moved.has(k), e = this.enter.get(k);
      if (prev.at.has(k) && !jump) continue;
      if (e && !(jump && e.start != null)) continue;
      this.enter.set(k, { at: now, start: null, jump, fading: jump });
      if (jump && seen(this.given.get(k) ?? prev.at.get(k).y, p.h)) fadeEnd = Math.max(fadeEnd, now + LEAVE_MS);
      fresh++;
    }
    // (The list moves when the new rows are drawn at 0 (a render on) and every row going has faded out; ((FIX) a move set
    // and not drawn yet is put off for later rows at most MOVE_MOST from its first ones.)
    if (fresh || fadeEnd > -Infinity) {
      const pending = this.movedAt < this.due;
      if (!pending) this.dueFrom = now;
      // (The rows going are under 5% for their fade's last FADE_TAIL ms: the list may set off then.)
      const d = Math.max(fresh ? Math.min(now + LATER_MS, this.dueFrom + MOVE_MOST) : now, fadeEnd - FADE_TAIL);
      this.due = pending ? Math.max(this.due, d) : d;
    }
  }
  /** Row KEY placed at Y (its place now) as drawn at NOW: {y (the top to draw), o (its opacity's share, 0 or 1), tr (its
   * fade: null, or the transition to give it), jump (no spring on its top: it goes there unseen)}; null: drawn as any row
   * (at Y, on its spring). */
  rowOf(key, y, now) {
    if (this.movedAt < this.due && now >= this.due) this.move(now);
    const e = this.enter.get(key);
    if (e) {
      // (Before the list moves: a row out of order fading out where it was, on its spring; a new row (or one waiting for
      // room) at its place at 0, going there at once when the place changes.)
      if (e.start == null) return e.fading ? { y: this.given.get(key) ?? y, o: 0, tr: LEAVE_FADE } : { y, o: 0, tr: null, jump: true };
      // (Then its fade in, from the moment its box is clear (the delay, from this render on); until then it goes to its
      // place unseen (no spring); once shown, a later move takes it along with the rest.)
      if (now < e.start + ENTER_MS) {
        const shown = now >= e.start, tr = { duration: ENTER_MS, delay: Math.max(0, Math.round(e.start - now)), easing: "linear" };
        if (shown && this.movedAt < this.due) { const g = this.given.get(key); if (g !== undefined && g !== y) return { y: g, o: 1, tr }; }
        if (!shown) { this.given.set(key, y); this.spr.delete(key); } else this.aim(key, y, now);
        return { y, o: 1, tr, jump: !shown };
      }
      this.enter.delete(key);
    }
    // (A kept row holds the top it was given until the list moves: every row moves at once.)
    if (this.movedAt < this.due) { const g = this.given.get(key); if (g !== undefined && g !== y) return { y: g, o: 1, tr: null }; }
    this.aim(key, y, now);
    return null;
  }
  /** The rows still leaving at NOW: [{key, row, y (the top to draw), place (its last place: x, w, h), o, tr}], drawn behind
   * the placed rows, fading out where they are. */
  leaving(now) {
    const out = [];
    for (const [key, e] of this.leave) if (e.until > now) out.push({ key, row: e.row, place: e.place, y: e.place.y, o: 0, tr: LEAVE_FADE });
    return out;
  }
  /** The list moves (the first row drawn once it's due): every kept row given its new top on its spring from where it is
   * drawn, each run of coming rows (between kept rows A and B in the new order) given the moment A and B have left its
   * rows' boxes for its fade in (kept rows keep their order on one spring, so A and B are the only ones to wait for). */
  move(now) {
    this.movedAt = now;
    const P = this.prev;
    if (!P) return;
    let A = null, block = [];
    for (const r of P.rows) {
      const k = r.key, p = P.at.get(k);
      if (!p) continue;
      const e = this.enter.get(k);
      if (e && e.start == null) { block.push(k); this.given.set(k, p.y); this.spr.delete(k); continue; }
      this.aim(k, p.y, now);
      if (block.length) { this.clearBlock(block, A, k, now); block = []; }
      A = k;
    }
    if (block.length) this.clearBlock(block, A, null, now);
  }
  clearBlock(keys, A, B, now) {
    const at = this.prev.at, ta = A == null ? null : this.track(A, now), tb = B == null ? null : this.track(B, now);
    for (const k of keys) {
      const p = at.get(k), top = p.y + TOL, bot = p.y + p.h - TOL;
      let last = -1;
      for (const T of [ta, tb]) if (T) for (let i = T.y.length - 1; i > last; i--) if (T.y[i] < bot && T.y[i] + T.h > top) { last = i; break; }
      // (A row drawn elsewhere before (out of order, or waiting for an earlier move's room) goes to its place unseen first:
      // its fade begins no sooner than a render after the move, so every view that draws it has drawn the jump.)
      const e = this.enter.get(k);
      e.start = Math.max(now + (last + 1) * STEP, e.jump ? now + LATER_MS : now);
      e.y = p.y;
    }
  }
  /** Row K's top every STEP ms from NOW until its spring rests (one sample: at rest), and its height. */
  track(k, now) {
    const p = this.prev.at.get(k), h = p?.h ?? 0, s = this.spr.get(k);
    if (!s || now >= s.still) return { y: [this.given.get(k) ?? p?.y ?? 0], h };
    const n = Math.min(Math.ceil(HORIZON / STEP), Math.ceil((s.still - now) / STEP)) + 1, y = new Array(n), de = Math.exp(-W * STEP);
    let q = Math.max(0, now - s.at), e = Math.exp(-W * q);
    for (let i = 0; i < n; i++, q += STEP, e *= de) y[i] = s.to + (s.c1 + s.c2 * q) * e;
    return { y, h };
  }
  /** Row K given top Y at NOW: on its spring from where it is drawn (keeping its speed, as Herdr does), modelled. */
  aim(k, y, now) {
    const g = this.given.get(k);
    if (g === y) return;
    this.given.set(k, y);
    if (g === undefined) { this.spr.delete(k); return; }
    const s = this.spr.get(k);
    let x = g, v = 0;
    if (s && now < s.still) { const q = Math.max(0, now - s.at), e = Math.exp(-W * q); x = s.to + (s.c1 + s.c2 * q) * e; v = (s.c2 - W * (s.c1 + s.c2 * q)) * e; }
    const c1 = x - y, c2 = v + W * c1, still = now + restMs(Math.abs(c1) + Math.abs(c2) / W);
    this.spr.set(k, { to: y, c1, c2, at: now, still });
    if (still > this.settle) this.settle = still;
  }
  /** Whether the list's move is due at NOW and not drawn yet (whatever draws the meters then draws the rows too). */
  dueNow(now) { return this.movedAt < this.due && now >= this.due; }
  /** (treedraw's listMeters) A render at T (a meter drawn at 0 first joins its row's fade then). */
  soon(t) { if (!(this.soonAt > Date.now()) || t < this.soonAt) this.soonAt = t; }
  /** Whether row KEY is on its way to its top at NOW (its spring not at rest). */
  moving(key, now) { const s = this.spr.get(key); return Boolean(s) && now < s.still; }
  /** (treedraw's listMeters) A meter waits for row KEY to rest: a render then. */
  holdMeter(key) { const s = this.spr.get(key); if (s && s.still > this.heldUntil) this.heldUntil = s.still; }
  /** The ms from NOW to the next render this motion needs (the list's move, a meter's run-down, the end of every fade and
   * of a meter's wait: one render for them all), or null. */
  next(now) {
    let t = Infinity, end = -Infinity;
    if (this.movedAt < this.due) t = Math.max(now, this.due);
    if (this.meterDue > now) t = Math.min(t, this.meterDue);
    if (this.soonAt > now) t = Math.min(t, this.soonAt);
    for (const e of this.leave.values()) if (e.until > end) end = e.until;
    for (const e of this.enter.values()) if (e.start != null && e.start + ENTER_MS > end) end = e.start + ENTER_MS;
    if (this.heldUntil > end) end = this.heldUntil;
    if (end > now) t = Math.min(t, end);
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
// A coming row's fade in (its delay set per row: rowOf), a leaving row's fade out (linear, as the reference's alphas).
export const ENTER_FADE = Object.freeze({ duration: ENTER_MS, easing: "linear" }), LEAVE_FADE = Object.freeze({ duration: LEAVE_MS });
