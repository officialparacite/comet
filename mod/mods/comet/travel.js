// Travelling comets (part FX of the flow redesign, contract.md "Started early"; the owner, Dec 10 2026: "comets should
// move from inpector to the files/folders like the way it moves from files/folders to another files/folders", "an
// 'auto speed' as default ... A lower speed would move slowly across each place even tho the process happens faster
// ... each thing will be added to an array and as my comets cover each place, the entry will be removed"; "I always
// prefer real time"; the reference: manim/s02_travel.py). Plain logic, no Herdr calls: each comet's queue of places
// in order and when it reaches each; flow.js aims the head (where) and lights a row when its comet gets there (step).
// - take(pic, now): every picture as it comes (held ones too, so a gesture loses nothing): each process's new places
//   (`places`, [path, did, ms] oldest first; one already taken, older or the same ms and path, isn't taken again)
//   join its queue in order. A picture where it touched BURST_AT or more (`places` plus `skipped`) joins as one burst
//   (bursts.js plans it once reached). The engine's `skipped` before a picture's places: a jump into its first.
// - Alerts never wait: an alert's place (the picture's alerts, a sensitive file) is told at once (how "alert") and
//   the comet still goes there in its turn (that arrival `early`).
// - At most QUEUE_MAX queued: past that the comet jumps to the newest at once (how "jump", with how many it skipped:
//   the hint's words, a short dashed line JUMP_MS), the ones between told as passed (how "pass": no flight).
// - Speed (Settings › Map "Travel speed", shared comet.travel): Auto (the default): each place at its real timing,
//   behind real time by the comet's lag (how late its first place came, plus its first flight), faster than real
//   while over EASY_MS behind (the lag eases back to EASY_MS over TAU_MS), never over MOST_MS (older places passed);
//   or 1, 2, 4, 8 places a second, each flight 1/speed s once the place before is reached and this one is known.
// - The head rests where it is and sets off FLY_MS before its arrival in Auto (at once if that's sooner); at a fixed
//   speed its flight takes the whole step ("a lower speed would move slowly across each place").
// - A burst holds the comet: its next place waits until the burst is over (bursts.js burstMs; Auto's clock stops).
// - Behind: how long ago the place it goes to next happened (0 with nothing queued); "−N s" in its Inspector row once
//   over MARK_MS (Auto never is).
import { U, num } from "./look.js";
import { isBurst, burstsOf, burstMs } from "./bursts.js";

// Shared state: Settings › Map's "Travel speed" ("auto" | 1 | 2 | 4 | 8; absent: auto).
export const SPEED_KEY = "comet.travel", SPEEDS = Object.freeze(["auto", 1, 2, 4, 8]);
export const speedOf = v => SPEEDS.includes(v) ? v : "auto";
export const speedWord = v => speedOf(v) === "auto" ? "Auto" : `${v} a second`;
export const QUEUE_MAX = 50;
// ms: Auto's easy lag, its most, how fast it eases back; a flight in Auto; the "−N s" mark; a jump's dashed line.
export const EASY_MS = 1000, MOST_MS = 2000, TAU_MS = 500, FLY_MS = 350, MARK_MS = 2000, JUMP_MS = 600;
// Design px: how far a flight between two rows' inputs bulges left of them (s02 flight_path's reach 150).
export const FLIGHT_REACH = 120 * U;

// Auto's lag at moment A after its anchor (S, L): constant up to EASY_MS, beyond that easing back to EASY_MS.
export const lagAt = (L, s, a) => L <= EASY_MS ? L : EASY_MS + (L - EASY_MS) * Math.exp(-Math.max(0, a - s) / TAU_MS);
// When Auto's replay clock (a - lagAt) reaches T, at FROM or after (it grows at least at real rate).
export function reachAt(L, s, t, from) {
  if (L <= EASY_MS) return Math.max(from, t + L);
  const r = a => a - lagAt(L, s, a);
  if (r(from) >= t) return from;
  let lo = from, hi = from + (t - r(from)) + 1;
  for (let i = 0; i < 48 && hi - lo > 1e-6; i++) { const m = (lo + hi) / 2; if (r(m) >= t) hi = m; else lo = m; }
  return hi;
}
// The hint's words for a jump.
export const jumpWords = n => `skipped ${num(n)} ${n === 1 ? "place" : "places"} to catch up`;
// The Inspector row's mark for a comet BEHIND ms behind (null when it isn't over MARK_MS).
export const markOf = behind => behind > MARK_MS ? `\u2212${Math.round(behind / 1000)} s` : null;
// The head's place along a flight from row input A to row input B (leaving and arriving from the left, s02).
export function flightAt(a, b, u) {
  const v = 1 - u, r = FLIGHT_REACH, c1 = { x: a.x - r, y: a.y }, c2 = { x: b.x - r, y: b.y };
  return { x: v * v * v * a.x + 3 * v * v * u * c1.x + 3 * v * u * u * c2.x + u * u * u * b.x, y: v * v * v * a.y + 3 * v * v * u * c1.y + 3 * v * u * u * c2.y + u * u * u * b.y };
}
// How many places entry E stands for (a burst its places and skipped; a place itself and the engine's skipped before it).
const size = e => e.burst ? e.burst.places.length + e.burst.skipped : 1 + e.skip;
// Where entry E's comet lands: a burst's newest place (fan) or its first (split), else the place.
const landing = (e, mode) => !e.burst ? e.path : mode === "split" ? e.burst.places[0].path : e.burst.places[e.burst.places.length - 1].path;
const placeOf = (e, mode) => ({ path: landing(e, mode), did: e.did, t: e.last ?? e.t });

export class Travel {
  constructor(o = {}) {
    // Each comet's trip by process id: {id, queue, at (the place it was at last: {path, did, t}), free (when it may set
    // off next), s, L (Auto's anchor and lag there), seenT, seenAt (the newest place taken), jump, burst}.
    this.trips = new Map();
    this.speed = speedOf(o.speed);
    this.bursts = burstsOf(o.bursts);
    this.told = [];
    this.now = 0;
  }
  clear() { this.trips.clear(); this.told = []; }
  /** The settings: SPEED (Travel speed) and BURSTS (fan | split), at NOW: Auto anchored again where it is. */
  set({ speed, bursts } = {}, now = this.now) {
    if (bursts !== undefined) this.bursts = burstsOf(bursts);
    if (speed === undefined || speedOf(speed) === this.speed) return;
    this.speed = speedOf(speed);
    for (const trip of this.trips.values()) if (trip.queue.length) this.anchor(trip, Math.max(now, trip.free), trip.queue[0].t);
  }
  // Auto's clock for TRIP from moment S on: the place at T reached FLY_MS after S (or at once when it's older than
  // that), never more than MOST_MS behind.
  anchor(trip, s, t) { trip.s = s; trip.L = Math.min(MOST_MS, Math.max(0, s - (t - FLY_MS))); }
  /** Picture PIC at NOW: each process's new places joined to its queue (alerts told at once, a burst one entry, past
   * QUEUE_MAX a jump to the newest); the trips of processes gone from the picture dropped. */
  take(pic, now) {
    const procs = Array.isArray(pic?.procs) ? pic.procs : [];
    const alerts = new Set((Array.isArray(pic?.alerts) ? pic.alerts : []).filter(a => a && typeof a.path === "string").map(a => `${a.proc}\n${a.path}`));
    const sens = new Set([...(Array.isArray(pic?.files) ? pic.files : []), ...(Array.isArray(pic?.outside) ? pic.outside : [])].filter(f => f?.sensitive && typeof f.path === "string").map(f => f.path));
    const ids = new Set();
    for (const pr of procs) {
      if (!pr || typeof pr.id !== "string" || pr.outside) continue;
      ids.add(pr.id);
      let trip = this.trips.get(pr.id);
      // (Oldest first, as the engine sends them; a stable sort keeps one ms's places in their order.)
      const fresh = (Array.isArray(pr.places) ? pr.places : [])
        .filter(p => Array.isArray(p) && typeof p[0] === "string" && Number.isFinite(p[2]))
        .map(p => ({ path: p[0], did: typeof p[1] === "string" ? p[1] : null, t: p[2] }))
        .sort((a, b) => a.t - b.t)
        .filter(p => !trip || p.t > trip.seenT || (p.t === trip.seenT && !trip.seenAt.has(p.path)));
      if (!fresh.length) continue;
      if (!trip) {
        trip = { id: pr.id, queue: [], at: null, free: -Infinity, s: now, L: 0, seenT: -Infinity, seenAt: new Set(), jump: null, burst: null };
        this.trips.set(pr.id, trip);
      }
      for (const p of fresh) { if (p.t > trip.seenT) { trip.seenT = p.t; trip.seenAt = new Set(); } trip.seenAt.add(p.path); }
      const skipped = Number.isFinite(pr.skipped) && pr.skipped > 0 ? pr.skipped : 0;
      const alarm = p => alerts.has(`${pr.id}\n${p.path}`) || sens.has(p.path);
      for (const p of fresh) if (alarm(p)) this.told.push({ id: pr.id, path: p.path, did: p.did, t: p.t, at: now, how: "alert", early: false, burst: null, skipped: 0 });
      const entries = isBurst(fresh, skipped)
        ? [{ path: fresh[0].path, did: fresh[fresh.length - 1].did, t: fresh[0].t, last: fresh[fresh.length - 1].t, known: now, skip: 0, early: fresh.some(alarm), now: false,
          burst: { id: pr.id, places: fresh, skipped } }]
        : fresh.map((p, i) => ({ ...p, known: now, skip: i === 0 ? skipped : 0, early: alarm(p), now: false, burst: null }));
      const idle = trip.queue.length === 0;
      trip.queue.push(...entries);
      if (idle) this.anchor(trip, Math.max(now, trip.free), trip.queue[0].t);
      if (trip.queue.length > QUEUE_MAX) {
        const newest = trip.queue[trip.queue.length - 1], passed = trip.queue.slice(0, -1);
        for (const e of passed) for (const p of e.burst ? e.burst.places : [e]) this.told.push({ id: pr.id, path: p.path, did: p.did, t: p.t, at: now, how: "pass", early: false, burst: null, skipped: 0 });
        newest.skip += passed.reduce((n, e) => n + size(e), 0);
        newest.now = true;
        trip.queue = [newest];
      }
    }
    for (const id of [...this.trips.keys()]) if (!ids.has(id)) this.trips.delete(id);
  }
  // When TRIP reaches entry E: a jump at once (once free), Auto when its clock reaches the place, else a step after it
  // sets off (once the place before is reached and this one known).
  arrival(trip, e) {
    const go = Math.max(trip.free, e.known);
    if (e.now) return go;
    if (this.speed === "auto") return Math.max(go, reachAt(trip.L, trip.s, e.t, trip.s));
    return go + 1000 / this.speed;
  }
  // When TRIP sets off for entry E arriving at A.
  departure(trip, e, a) {
    if (e.now) return a;
    if (this.speed === "auto") return Math.max(trip.free, e.known, a - FLY_MS);
    return Math.max(trip.free, e.known);
  }
  /** The comets at NOW: each one's places reached since the last step, in order, with the alerts and passes told since:
   * [{id, path, did, t, at (when), how ("fly" | "pass" | "jump" | "alert"), early, burst ({id, places, skipped} or
   * null: bursts.js plan()), skipped}]. */
  step(now) {
    const out = this.told;
    this.told = [];
    for (const trip of this.trips.values()) {
      for (let e = trip.queue[0]; e; e = trip.queue[0]) {
        const a = this.arrival(trip, e);
        if (a > now) break;
        const d = this.departure(trip, e, a);
        trip.queue.shift();
        const skipped = e.skip, from = trip.at;
        trip.at = placeOf(e, this.bursts);
        trip.free = Math.max(trip.free, a);
        const how = skipped > 0 || e.now ? "jump" : a - d <= 0 ? "pass" : "fly";
        if (how === "jump") trip.jump = { from: from?.path ?? null, to: trip.at.path, skipped, at: a, until: a + JUMP_MS };
        if (e.burst) {
          const ms = burstMs(this.bursts);
          trip.burst = { mode: this.bursts, at: a, until: a + ms, from: from ?? null, entry: e };
          trip.free = a + ms;
        }
        out.push({ id: trip.id, path: trip.at.path, did: e.did, t: e.last ?? e.t, at: a, how, early: e.early, burst: e.burst, skipped });
        // (Auto: after a jump the clock goes on from the newest place; a burst stops it while it plays.)
        if (this.speed === "auto" && (how === "jump" || e.burst)) {
          const lag = lagAt(trip.L, trip.s, a);
          if (how === "jump") { trip.s = a; trip.L = Math.min(MOST_MS, Math.max(0, a - Math.max(a - lag, e.last ?? e.t))); }
          else { trip.s = trip.free; trip.L = Math.min(MOST_MS, lag + (trip.free - a)); }
        }
      }
      if (trip.jump && now >= trip.jump.until) trip.jump = null;
      if (trip.burst && now >= trip.burst.until) trip.burst = null;
    }
    this.now = now;
    return out;
  }
  /** Where comet ID's head is at NOW: null with no trip; else {from, to ({path, did, t} or null: from its exit), u (0 to
   * 1 along the flight), d, a (its flight's start and end, null at rest), how ("rest" | "fly" | "burst"), jump}. */
  where(id, now = this.now) {
    const trip = this.trips.get(id);
    if (!trip) return null;
    const jump = trip.jump && now < trip.jump.until ? trip.jump : null;
    const b = trip.burst;
    if (b && now < b.until && b.mode === "fan") return { from: b.from, to: trip.at, d: b.at, a: b.until, u: Math.max(0, Math.min(1, (now - b.at) / (b.until - b.at))), how: "burst", jump };
    const e = trip.queue[0];
    if (!e) return { from: null, to: trip.at, d: null, a: null, u: 1, how: "rest", jump };
    const a = this.arrival(trip, e), d = this.departure(trip, e, a);
    if (now < d || a <= d) return { from: null, to: trip.at, d: null, a: null, u: 1, how: "rest", jump };
    return { from: trip.at, to: placeOf(e, this.bursts), d, a, u: Math.max(0, Math.min(1, (now - d) / (a - d))), how: "fly", jump };
  }
  /** How far behind comet ID is at NOW (ms): how long ago its next queued place happened, 0 with none. */
  behind(id, now = this.now) {
    const e = this.trips.get(id)?.queue[0];
    return e ? Math.max(0, now - e.t) : 0;
  }
  mark(id, now = this.now) { return markOf(this.behind(id, now)); }
  /** Whether a frame is needed at NOW: a head flying, a burst playing, a jump's line showing. */
  moving(now = this.now) {
    for (const trip of this.trips.values()) {
      if ((trip.jump && now < trip.jump.until) || (trip.burst && now < trip.burst.until)) return true;
      const e = trip.queue[0];
      if (!e) continue;
      const a = this.arrival(trip, e), d = this.departure(trip, e, a);
      if (now >= d && now < a) return true;
    }
    return false;
  }
  /** The next moment after NOW something changes (a head sets off or arrives, a burst or a jump's line ends), or null:
   * the monitor's one timer when nothing moves. */
  due(now = this.now) {
    let best = null;
    const see = t => { if (t > now && (best === null || t < best)) best = t; };
    for (const trip of this.trips.values()) {
      if (trip.jump) see(trip.jump.until);
      if (trip.burst) see(trip.burst.until);
      const e = trip.queue[0];
      if (!e) continue;
      const a = this.arrival(trip, e), d = this.departure(trip, e, a);
      if (a <= now) return now;
      see(d); see(a);
    }
    return best;
  }
}
