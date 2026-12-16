// (P4, MOTION, MOTION-b; round 2) Rows in and out of the list as video 35 draws them: real_view3.py layout3, the motion
// the owner approved ("I expect it to function and behave exactly like that"; contract round 2b). Every row moves at one
// moment, on Herdr's native motion:
// - a kept row eases to its new place at once (its top on treedraw.js ROW_SPRING: damping 1, the closest a spring comes to
//   layout3's exponential ease of tau 0.12 s), crossing others if its place in the order changed, as layout3's do;
// - a row coming in starts at its folder's place (where its nearest folder still placed is drawn) at 0 and fades in
//   linearly over ENTER_MS while easing to its own: opening rows come out of their folder;
// - a row going fades out linearly over LEAVE_MS while easing into its folder (its nearest folder still placed), which
//   stays drawn; it's dropped once faded;
// - so rows overlap only while one of them is faint, as in the video's frames.
// Herdr animates only a value given after the element was drawn with its motion (gpui-base motion.rs: the state is
// created at the value first sampled; a motion added with its new value jumps), so a coming row is drawn first at its
// start (0, its fade and top spring on it) and given its target a render later, at least LATER_MS after that first draw:
// the first draw is found by the rows' own render (rowOf), never the take's clock (P4's fades never ran on the PC: its
// take ran inside a picture's handling, and a first render later than LATER_MS drew the rows at full strength at once).
// The move is performed by the first render after list.js's one timer arms it, which draws the rows and the meters
// together, so both start in one frame. Pure: no Herdr calls (list.js keeps one RowMove, treedraw.js draws by it).
import { LATER_MS } from "./life.js";
import { ROW_SPRING, ONCE } from "./treedraw.js";

// A row going fades out over LEAVE_MS, a row coming in over ENTER_MS (layout3: a -= dt / 0.25, a += dt / 0.15).
export const LEAVE_MS = 250, ENTER_MS = 150;
// ((FIX, the 0.24 s hole) A move waits for rows that come in after its first ones were drawn at most MOVE_MOST: a ripple's
// waves let rows in every few tens of ms (flow.js waits, list.js hidden); later ones come in at the next move.)
export const MOVE_MOST = 2 * LATER_MS;
// The spring as Herdr runs it (gpui-base motion::spring, damping 1): x(s) = to + (c1 + c2 s) e^(-W s), s in ms; at rest
// within EPS px. A row's way is sampled every STEP ms, at most HORIZON ms.
const W = 2 * Math.PI / ROW_SPRING.response, EPS = ROW_SPRING.epsilon ?? 0.5, STEP = 8, HORIZON = 1200;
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
// A going row is dropped this long after its modelled fade's end (it's under 1% by then).
const DROP_TAIL = 8;
// ((MOTION-b) layout3 eases a going row toward its folder's place as it is now, so it chases a folder that moves: while it
// does, the row is given where its folder will be CHASE_LEAD ms on, every CHASE_MS (a render then). A spring given one
// target there ends up 44% of the way off layout3's chase at worst, 15% chased so: /tmp numbers in motion-b-notes.md.)
const CHASE_MS = 33, CHASE_LEAD = 30;
// A row gone to its start unseen (no spring for a render) is drawn there with its spring this long after: a frame on.
const JUMP_MS = 17;

export class RowMove {
  constructor() { this.clear(); }
  clear() {
    this.prev = null; this.ends = new Map(); this.meterDue = -Infinity; this.soonAt = -Infinity;
    // ((BUSY-2C) The moves taken at once (atOnce): how many, and the last {at, n (the rows it would have drawn on their
    // way), which (the render that found it)}; comet's readout, nothing on screen.)
    this.onceN = 0; this.onceLast = null;
    // ((BUSY-2Cd) Until when a take is an unseen one (main.js unseenMark, only while Settings › Show › Busy folders open is
    // on): Infinity while the copy draws no frames and through its first frame back; -Infinity otherwise. A reset
    // keeps it.)
    this.unseenTo = -Infinity;
    this.reset();
  }
  reset() {
    // enter: key -> {at (taken), start (its first top), drawn (its first draw), go (its target given), end (its fade's end),
    // back (a row going placed again)}; leave: key -> {row, place {x, w, h}, to (its folder's top), go, until}.
    this.enter = new Map(); this.leave = new Map(); this.given = new Map(); this.spr = new Map(); this.fades = new Map();
    this.pending = false; this.armed = false; this.need = -Infinity; this.rowsAt = -Infinity; this.firstDraw = null;
    this.needM = -Infinity; this.metersAt = -Infinity; this.firstM = null; this.newAt = -Infinity;
    this.shown = new Set(); this.shownBefore = new Set();
    this.movedAt = -Infinity; this.settle = -Infinity; this.heldUntil = -Infinity;
    // ((BUSY-2C) A move taken at once (atOnce): the render of each part ("row", "meter") that draws its rows at their places
    // with no spring (its time once begun: jumpAt; still to come: jumpDue), and whether a render is still to be asked.)
    this.jumpAt = { row: null, meter: null }; this.jumpDue = { row: false, meter: false }; this.jumpAsk = false;
  }
  /** A new set of places P for ROWS (the rows placed, in order) at NOW. SAME: the same space shown as before (else nothing
   * moves: a first layout, another space). VIEW: {y0, y1}, the list's px around what's on screen (a row going whose way
   * stays out of it goes at once). */
  take(rows, P, now, same = true, view = null) {
    // (BY, key -> row, made the first time a folder is looked for: a take that only moves rows never builds it.)
    const prev = this.prev, at = P.at;
    this.prev = { at, rows, by: null };
    this.view = view;
    // ((P4, checklist 22) A lit row whose end is new (a touch renewed it, or it's new): treedraw's listMeters draws its
    // meter first at the life it has left, and its run-down a render on (meterDue).)
    let renewed = false;
    const fresher = [];
    for (const r of rows) if (r.meter > 0 && Number.isFinite(r.ends) && this.ends.get(r.key) !== r.ends) { this.ends.set(r.key, r.ends); renewed = true; fresher.push(r.key); }
    if (this.ends.size > at.size) for (const k of [...this.ends.keys()]) if (!at.has(k)) this.ends.delete(k);
    if (renewed) this.meterDue = now + LATER_MS;
    if (!same || !prev) { this.reset(); return; }
    // ((BUSY-2Cd) A take while the copy draws no frames or in its first moments back (unseenTo, set only while Settings ›
    // Show › Busy folders open is on): at once, its rows going and coming not worked out, as a picture seconds late lights
    // all its rows at once. Nobody saw the places it moves from (a docked pane's, seconds before its spell); with thousands
    // of rows the take alone took 33 ms of a pane's first render back on the Cloud Desktop and the glide after it went
    // through hundreds of rows on their way (bz2cc-t1: two WorldPart renders cut there).)
    if (now <= this.unseenTo) { this.takenAtOnce(now, -1); this.onceLast.which = "unseen"; return; }
    for (const [k, l] of this.leave) if (l.go != null && l.until <= now) this.drop(k);
    for (const [k, e] of this.enter) if (e.go != null && e.end <= now) { this.enter.delete(k); this.fades.delete(k); }
    const seen = (a, b, h) => !view || (Math.max(a, b) + h >= view.y0 && Math.min(a, b) <= view.y1);
    let moves = false, fresh = false, alarm = false;
    // (Back: a row going placed again is kept; once its fade had begun, it turns back at the move.)
    for (const [k, l] of this.leave) if (at.has(k)) {
      this.leave.delete(k);
      if (l.go != null) this.enter.set(k, { at: now, start: null, drawn: now, go: null, end: Infinity, back: true });
      moves = true;
    }
    // (Going: placed before, not now: into its folder, fading out; a row that never showed (still at its start) goes at
    // once, as one whose way stays out of view.)
    for (const r of prev.rows) {
      const k = r.key, p = prev.at.get(k);
      if (!p || at.has(k) || this.leave.has(k)) continue;
      const e = this.enter.get(k);
      if (e && e.go == null && !e.back) { this.drop(k); continue; }
      if (e) this.enter.delete(k);
      // (Its folder: its nearest one placed or going too (layout3 eases it to its own folder's place, going or not).)
      const y = this.posAt(k, now) ?? p.y, f = folderOf(k, byOf(prev), at, this.leave), to = f == null ? y : at.get(f)?.y ?? this.leave.get(f).to;
      if (!seen(y, to, p.h)) { this.drop(k); continue; }
      this.leave.set(k, { row: r, place: { x: p.x, w: p.w, h: p.h }, f, to, go: null, until: Infinity });
      moves = true;
    }
    // (Coming: placed now, not before.)
    for (const r of rows) {
      const k = r.key;
      if (!at.has(k) || prev.at.has(k) || this.enter.has(k)) continue;
      // (Its element still drawn somewhere (a row gone a moment ago, its fade's last ms): it goes to its start unseen first,
      // no spring on it for one render (Herdr drops the spring's state), then drawn there with it.)
      this.enter.set(k, { at: now, start: null, drawn: null, go: null, end: Infinity, back: false, jump: this.shown.has(k), jumpAt: null });
      fresh = true;
      if (r.sens || r.sensIn) alarm = true;
    }
    // (Kept rows given new places.)
    if (!moves && !fresh) for (const [k, p] of at) { const q = prev.at.get(k); if (q && q.y !== p.y) { moves = true; break; } }
    if (!moves && !fresh) return;
    // ((POLISH-2C, PC-2C's open difference 3) A move that brings in an alert's row (its sensitive file's or a folder's above
    // one: drawn red) is taken at once, so the row shows in the frame its alert does: ⚠ and the files Inspector's row change
    // at once, and a row coming in was drawn at 0 at its folder's place, given its own a render at least LATER_MS later and
    // faded in over ENTER_MS (the owner's PC: ⚠ and the list at 7.34 s, the red rows at 7.54). Every row at its new place
    // in that render, the rows going gone, as a picture seconds late: none drawn over another.)
    if (alarm) { this.takenAtOnce(now, this.enter.size + this.leave.size); this.onceLast.which = "alert"; return; }
    // ((BUSY-2Cb) A move with more than treedraw.js ONCE.moving rows coming in or going is taken at once here, before any render
    // of it: every render of its glide went through each of them (rowsNear, wayCount, the rows' and meters' loops, leaving,
    // move's aims), 20-46 ms a render on the Cloud Desktop with 2,700 rows coming in (bz2cb-m1), and a render cut there
    // never reached the count that takes a move at once (treedraw.js wayCount), so the next one was cut too.)
    const moving = this.enter.size + this.leave.size;
    if (moving > ONCE.moving) { this.takenAtOnce(now, moving); return; }
    // ((BUSY-2C) A new move: a part's render still due from a move taken at once draws this one's motion instead.)
    this.jumpDue = { row: false, meter: false }; this.jumpAsk = false; this.jumpAt = { row: null, meter: null };
    if (!this.pending) { this.pending = true; this.firstDraw = null; this.firstM = null; }
    this.armed = false;
    if (fresh) this.need = now;
    // (A meter renewed (a new element: its id carries its end) on a row about to move, or a row coming in (its meter drawn
    // at its start): the move waits LATER_MS after the meters' first render too, so that meter rides its row.)
    if (fresh || fresher.some(k => prev.at.get(k)?.y !== at.get(k)?.y)) this.needM = now;
  }
  /** Row KEY placed at Y (its place now) as drawn at NOW by WHICH ("row": the rows' render, "meter": the meters'): {y (the
   * top to draw), o (its opacity's share), tr (its fade: the transition to give it, or null)}; null: drawn as any row (at Y,
   * on its spring). */
  rowOf(key, y, now, which = "row") {
    if (this.armed && this.pending) this.move(now);
    if (which === "row") this.mark(key, now);
    // ((BUSY-2C) The render of a move taken at once: at its place, whole, with no spring (Herdr drops the spring's state
    // and draws it there at once; the next render gives it its spring at rest).)
    if (this.jumpAt[which === "meter" ? "meter" : "row"] === now) { this.given.set(key, y); this.spr.delete(key); return { y, o: 1, tr: null, jump: true }; }
    const e = this.enter.get(key);
    if (e) {
      if (e.go == null) {
        // (Before the move: a row coming in drawn at its start, at 0, its fade on it; a row turning back as it was going.)
        if (e.back) return { y: this.given.get(key) ?? y, o: 0, tr: LEAVE_FADE };
        if (e.start == null) { e.start = this.startOf(key, now); this.given.set(key, e.start); this.spr.delete(key); this.fades.set(key, still(0, now)); }
        if (e.jump) {
          if (which === "row" && e.jumpAt == null) e.jumpAt = now;
          if (e.jumpAt == null || e.jumpAt === now || (which !== "row" && e.jumpAt === this.rowsAt)) return { y: e.start, o: 0, tr: ENTER_FADE, jump: true };
          if (which === "row") e.jump = false;
        }
        if (which === "row" && e.drawn == null) e.drawn = now;
        return { y: e.start, o: 0, tr: ENTER_FADE };
      }
      if (now < e.end) {
        if (this.pending) { const g = this.given.get(key); if (g !== undefined && g !== y) return { y: g, o: 1, tr: ENTER_FADE }; }
        this.aim(key, y, now);
        return { y, o: 1, tr: ENTER_FADE };
      }
      this.enter.delete(key); this.fades.delete(key);
    }
    // (A kept row holds the top it was given until the list moves: every row moves at once.)
    if (this.pending) { const g = this.given.get(key); if (g !== undefined && g !== y) return { y: g, o: 1, tr: null }; }
    this.aim(key, y, now);
    return null;
  }
  /** (listRows and listMeters once a render, and rowOf) A render of WHICH ("row": the rows', "meter": the meters') at NOW:
   * the list's move made when it's armed. */
  drawing(now, which = "row") {
    if (which === "row") {
      if (now !== this.rowsAt) { this.shownBefore = this.shown; this.shown = new Set(); this.rowsBefore = this.rowsAt; }
      this.rowsAt = now;
      if (this.pending && this.firstDraw == null) this.firstDraw = now;
    }
    if (which === "meter") { this.metersAt = now; if (this.pending && now >= this.needM && (this.firstM == null || this.firstM < this.needM)) this.firstM = now; }
    // ((BUSY-2C) This part's render after a move the other part took at once: its rows at their places with no spring.)
    const part = which === "meter" ? "meter" : "row";
    if (this.jumpDue[part]) { this.jumpDue[part] = false; this.jumpAt[part] = now; }
    if (this.armed && this.pending) this.move(now);
  }
  /** ((BUSY-2C) The move taken at once at NOW by WHICH's render ("row": listRows, "meter": listMeters), which found that
   * it would draw N (more than treedraw.js AT_ONCE_ROWS) rows on their way: nothing comes, goes or glides; every row is at
   * its new place in that render (drawn whole, with no spring: rowOf's jump), the rows going gone, the rows coming there
   * at full strength, and the other part's next render the same; the next layout moves from there. */
  atOnce(now, which = "row", n = 0) {
    this.reset();
    const part = which === "meter" ? "meter" : "row", other = part === "row" ? "meter" : "row";
    this.jumpAt[part] = now; this.jumpDue[other] = true; this.jumpAsk = true;
    this.onceN++; this.onceLast = { at: now, n, which: part };
  }
  /** ((BUSY-2Cb) A move with N rows coming in or going (more than treedraw.js ONCE.moving), taken at once at NOW by the take
   * that found it, before any render of it: both parts' next renders draw every row at its place with no spring (drawing:
   * each one's jump render due), the rows going gone, the rows coming there at full strength; one render asked (next). */
  takenAtOnce(now, n) {
    this.reset();
    this.jumpDue = { row: true, meter: true }; this.jumpAsk = true;
    this.onceN++; this.onceLast = { at: now, n, which: "take" };
  }
  /** ((BUSY-2C) startOf, writing no row's start (treedraw.js counts a move's rows before its render's own rowOf calls,
   * which write them in the rows' order). */
  startSeen(key, now) { return this.startOf(key, now, false); }
  /** (rowOf, listRows) Row KEY drawn by the rows' render at NOW: one not drawn the render before is a new element (it takes
   * its first values at once), so the list's move waits LATER_MS for it. */
  mark(key, now) { this.shown.add(key); if (!this.shownBefore.has(key) && now > this.newAt) this.newAt = now; }
  /** (listMeters) A meter drawn new at NOW: the same wait. */
  markNew(now) { if (now > this.newAt) this.newAt = now; }
  /** Whether anything of the rows' motion is under way or to come at NOW (rows on their way across what's built are drawn
   * only then). */
  active(now) { return this.pending || this.settle > now || this.leave.size > 0 || this.enter.size > 0; }
  /** The rows still going at NOW: [{key, row, y (the top to draw), way (where it goes), place (its last place: x, w, h), o, tr}], drawn over the
   * kept rows (layout3 draws its rows oldest first), easing into their folder as they fade. */
  leaving(now) {
    const out = [];
    for (const [key, l] of this.leave) {
      if (l.go == null) { const f = this.fades.get(key); out.push({ key, row: l.row, place: l.place, y: this.given.get(key) ?? l.to, way: l.to, o: f ? f.to : 1, tr: f ? (f.to > 0 ? ENTER_FADE : LEAVE_FADE) : null }); }
      else if (now < l.until) { if (this.chases(l, now)) { l.to = this.posAt(l.f, now + CHASE_LEAD); this.aim(key, l.to, now); } out.push({ key, row: l.row, place: l.place, y: l.to, way: l.to, o: 0, tr: LEAVE_FADE }); }
      else this.drop(key);
    }
    return out;
  }
  /** The list moves (the first render once armed): every kept row given its new top on its spring from where it is drawn,
   * the rows coming in (drawn at their start LATER_MS before at least) their own top and their fade in, the rows going
   * their folder's top and their fade out; rows coming in drawn too late wait for the next move, rows never drawn (out of
   * what's built) are placed rows from now on. */
  move(now) {
    this.pending = false; this.armed = false; this.movedAt = now; this.firstDraw = null; this.firstM = null; this.needM = -Infinity;
    const P = this.prev;
    if (!P) return;
    let carry = false;
    for (const [k, e] of this.enter) {
      if (e.go != null) continue;
      if (e.back) { e.go = now; this.fadeTo(k, 1, ENTER_MS, now); e.end = this.fadeEnd(k); continue; }
      // (Never drawn: out of what's built, a plain row from now on; taken since the rows' last render: drawn now, next move.)
      if (e.drawn == null) { if (e.at > (this.rowsBefore ?? -Infinity)) carry = true; else { this.enter.delete(k); this.fades.delete(k); } continue; }
      if (e.drawn + LATER_MS > now + 1) { carry = true; continue; }
      e.go = now; this.fadeTo(k, 1, ENTER_MS, now); e.end = this.fadeEnd(k);
    }
    // ((SHOW-M3) A row at rest whose way stays out of where the view can reach (take's VIEW) is placed at once, with no
    // spring of its own (drawn later, it's drawn there): the busy folders' thousands of rows were each given a spring at
    // every move.)
    const V = this.view;
    for (const r of P.rows) {
      const k = r.key, p = P.at.get(k), e = this.enter.get(k);
      if (!p || (e && e.go == null)) continue;
      if (V && !this.moving(k, now)) { const g = this.given.get(k); if (g === undefined || Math.max(g, p.y) + p.h < V.y0 || Math.min(g, p.y) > V.y1) { this.given.set(k, p.y); this.spr.delete(k); continue; } }
      this.aim(k, p.y, now);
    }
    for (const [k, l] of this.leave) if (l.go == null) {
      l.go = now;
      if (this.chases(l, now)) l.to = this.posAt(l.f, now + CHASE_LEAD);
      this.aim(k, l.to, now); this.fadeTo(k, 0, LEAVE_MS, now); l.until = this.fadeEnd(k) + DROP_TAIL;
    }
    if (carry) this.pending = true;
  }
  /** Where row KEY coming in starts: the top its nearest folder placed is drawn at as the list moves (LATER_MS on), or the
   * start of that folder when it's coming in too; its own top when it has none (it fades in in place). ((BUSY-2C) WRITE:
   * a folder coming in keeps the start found for it.) */
  startOf(key, now, write = true) {
    const P = this.prev, by = byOf(P);
    for (let f = by.get(key)?.parent; f != null; f = by.get(f)?.parent) {
      if (!P.at.has(f)) continue;
      const e = this.enter.get(f);
      if (e && e.go == null && !e.back) return e.start ?? (write ? (e.start = this.startOf(f, now)) : this.startOf(f, now, false));
      return this.posAt(f, now + LATER_MS) ?? P.at.get(f).y;
    }
    return P.at.get(key)?.y ?? 0;
  }
  /** Whether going row L chases its folder at NOW (the folder on its way). */
  chases(l, now) { return l.f != null && this.moving(l.f, now); }
  /** Row K's top as drawn at T (its spring as modelled), or null when it was never given one. */
  posAt(k, t) {
    const s = this.spr.get(k);
    if (s && t < s.still) { const q = Math.max(0, t - s.at); return s.to + (s.c1 + s.c2 * q) * Math.exp(-W * q); }
    return this.given.get(k) ?? null;
  }
  /** ((FRAMES-B2, cut 1) Where row K's top can be from T on: [least, most] of its spring's way as modelled (where it is,
   * where it goes, and the one turn a spring with speed can make between: x(q) - to = (c1 + c2 q) e^(-W q) is at its
   * extreme at q = 1/W - c1/c2), its given top at rest; null when it was never given one. */
  reach(k, t) {
    const s = this.spr.get(k);
    if (!s || t >= s.still) { const g = this.given.get(k); return g === undefined ? null : [g, g]; }
    const q = Math.max(0, t - s.at), x = s.to + (s.c1 + s.c2 * q) * Math.exp(-W * q);
    let lo = Math.min(x, s.to), hi = Math.max(x, s.to);
    if (s.c2 !== 0) { const qe = 1 / W - s.c1 / s.c2; if (qe > q) { const e = s.to + (s.c2 / W) * Math.exp(-W * qe); lo = Math.min(lo, e); hi = Math.max(hi, e); } }
    return [lo, hi];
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
  /** Row K's share of its opacity at T (Herdr's linear transition, as modelled; 1 when it has none). */
  shareAt(k, t) { const f = this.fades.get(k); return f ? fadeAt(f, t) : 1; }
  /** Row K's fade sent to TO at T with a transition FULL ms long (gpui-base motion.rs sample_transition: from where it is;
   * a running fade sent back to where it started is a reversal, its time cut by how far it had gone). */
  fadeTo(k, to, full, t) {
    const f = this.fades.get(k) ?? still(1, t);
    if (f.to === to) return;
    const p = f.dur > 0 ? Math.max(0, Math.min(1, (t - f.at) / f.dur)) : 1, from = f.from + (f.to - f.from) * p, back = p < 1 && to === f.ras;
    const k2 = back ? Math.max(0, Math.min(1, Math.abs(p * f.k + (1 - f.k)))) : 1;
    this.fades.set(k, { from, to, at: t, dur: full * k2, ras: back ? f.to : from, k: k2 });
  }
  /** When row K's fade ends. */
  fadeEnd(k) { const f = this.fades.get(k); return f ? f.at + f.dur : -Infinity; }
  drop(k) { this.enter.delete(k); this.leave.delete(k); this.given.delete(k); this.spr.delete(k); this.fades.delete(k); }
  /** When the list's move can be made: LATER_MS after the last first draw of a row coming in (MOVE_MOST after the move's
   * first render at most), else at once; Infinity while a row coming in waits for its first render. */
  dueAt() {
    if (!this.pending) return Infinity;
    let t = -Infinity, waits = false;
    for (const e of this.enter.values()) {
      if (e.go != null || e.back) continue;
      if (e.drawn != null) t = Math.max(t, e.drawn + LATER_MS);
      else if (this.rowsAt < e.at || (e.jump && (e.jumpAt == null || e.jumpAt >= this.rowsAt))) waits = true;
    }
    // (The meters' first render since a meter it waits for was drawn new; none at all a while after the rows': no meters.)
    if (this.needM > -Infinity) {
      if (this.metersAt >= this.needM && this.firstM != null) t = Math.max(t, this.firstM + LATER_MS);
      else if (!(this.rowsAt > this.needM + MOVE_MOST)) waits = true;
    }
    // (MOVE_MOST after the move's first render it's due whatever came since: later rows wait for the next move.)
    const most = this.firstDraw == null ? Infinity : this.firstDraw + MOVE_MOST;
    if (waits) return most;
    if (this.newAt > -Infinity) t = Math.max(t, this.newAt + LATER_MS);
    return t === -Infinity ? -Infinity : Math.min(t, most);
  }
  /** (list.js's timer, before it draws the rows and the meters again) The move made by the next render, when it's due. */
  arm(now) { if (this.pending && now >= this.dueAt() - 1) this.armed = true; }
  /** Whether the list's move is armed and not drawn yet (whatever draws the meters then draws the rows too). */
  dueNow() { return this.pending && this.armed; }
  /** (treedraw's listMeters) A render at T (a meter drawn at 0 first joins its row's fade then). */
  soon(t) { if (!(this.soonAt > Date.now()) || t < this.soonAt) this.soonAt = t; }
  /** Whether row KEY is on its way to its top at NOW (its spring not at rest). */
  moving(key, now) { const s = this.spr.get(key); return Boolean(s) && now < s.still; }
  /** (treedraw's listMeters) A meter waits for row KEY to rest: a render then. */
  holdMeter(key) { const s = this.spr.get(key); if (s && s.still > this.heldUntil) this.heldUntil = s.still; }
  /** The ms from NOW to the next render this motion needs (a first draw of rows coming in, the list's move, a meter's
   * run-down, the end of every fade and of a meter's wait: one render for them all), or null. */
  next(now) {
    let t = Infinity, end = -Infinity;
    // ((BUSY-2C) A move taken at once: both parts drawn again at once (the other part's render draws its rows at their
    // places too), asked once.)
    if (this.jumpAsk) { this.jumpAsk = false; if (this.jumpDue.row || this.jumpDue.meter) t = now; }
    if (this.pending) {
      const d = this.dueAt();
      t = d === Infinity ? now : Math.max(now, d);
      // (A row gone to its start unseen is drawn with its spring a frame on at the soonest.)
      for (const e of this.enter.values()) if (e.jump && e.jumpAt != null && e.go == null) t = Math.max(t, Math.min(e.jumpAt + JUMP_MS, d === Infinity ? Infinity : d));
    }
    if (this.meterDue > now) t = Math.min(t, this.meterDue);
    if (this.soonAt > now) t = Math.min(t, this.soonAt);
    for (const l of this.leave.values()) if (l.go != null && l.until > now) { if (l.until > end) end = l.until; if (this.chases(l, now)) t = Math.min(t, now + CHASE_MS); }
    for (const e of this.enter.values()) if (e.go != null && e.end > end) end = e.end;
    if (this.heldUntil > end) end = this.heldUntil;
    if (end > now) t = Math.min(t, end);
    return Number.isFinite(t) ? Math.max(1, Math.ceil(t - now)) : null;
  }
}
// Places P's rows by key (made once, when first asked).
const byOf = P => { if (!P.by) { P.by = new Map(); for (const r of P.rows) P.by.set(r.key, r); } return P.by; };
// A fade at rest at V since T, and its share at T2.
const still = (v, t) => ({ from: v, to: v, at: t, dur: 0, ras: v, k: 1 });
const fadeAt = (f, t) => f.dur > 0 ? f.from + (f.to - f.from) * Math.max(0, Math.min(1, (t - f.at) / f.dur)) : f.to;
/** The nearest folder of KEY (by the rows BY of the places before) placed in AT or going (in LEAVE), or null. */
function folderOf(key, by, at, leave) {
  for (let f = by.get(key)?.parent; f != null; f = by.get(f)?.parent) if (at.has(f) || leave.has(f)) return f;
  return null;
}
// A row coming in fades in, a row going fades out: linear, as layout3's alphas; always given whole (Herdr cuts a reversal).
export const ENTER_FADE = Object.freeze({ duration: ENTER_MS, easing: "linear" }), LEAVE_FADE = Object.freeze({ duration: LEAVE_MS, easing: "linear" });
