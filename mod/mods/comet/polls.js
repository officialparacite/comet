// ((CRASH2, Dec 13 2026) One background poll per space for every comet view of the window. Herdr 0.1.21 runs every copy
// of every mod in one QuickJS VM, so module scope is the copies' to share: each view still runs its own loop for each
// space it polls (main.js bgLoop: its pace, its pause off screen or hidden, as before), but an ask of comet-core that
// another view of the space is already waiting on with the same words (the same picture after the same one) is that
// view's: one exec, one answer read (its JSON parsed) and one picture object for both, and the space's History index
// (history.js SpaceIndex) is made once from it. Until fd83063 the layout's view and a pane's each asked, parsed and
// indexed every background picture. A space no view polls any more is let go with its index; a closed copy gives up the
// asks others wait on (Herdr drops a closed copy's pending execs: they'd never settle); a new build's first Monitor lets go
// of the build before's (on globalThis, as main.js's HISTORIES: one VM, one global object for every mod).
// ((SHARE-2C; REV-RENDERCUT-2Cc question 3) Shared as data, never as a promise: Herdr resumes a task in the scope of
// whichever copy's call settled its promise, so a docked pane that awaited another pane's ask went on in that pane's copy
// (its merged picture's re-take refused there on every picture: "this Entity has been released ...") and, once that pane
// closed, waited 45 s for an exec Herdr had dropped. Now the view that asks awaits its own exec; one that joins it waits
// on its own sleep and its own wake, and is woken in its own copy when the ask ends (its monitor's feedWake: its root
// drawn through its own Task cx, whose render's timer wakes it, main.js feedRun), then takes the answer kept on the ask.
// An ask given up (its view stopped polling or closed, its reading cut off) wakes them the same way, to ask themselves.)
import { core } from "./engine.js";
// ((RELOAD-2Cb) This build's polls let go when a newer build takes over, if this one never did (build.js endBefore).)
import { atEnd } from "./build.js";
import { JOIN_SLACK_MS, FEED_POLL_MS } from "./feed.js";
import { SpaceIndex } from "./history.js";

const K = "comet.polls";
// ((SHARE-2C) A record waiting on another view's ask, woken in its own copy (its monitor's root, main.js feedWake).)
const wakeIn = b => { if (!b) return; b.woken = true; b.m?.feedWake?.(); };
// (Poll P let go: every view's loop of it ends (woken in its own copy), the asks waited on end with nothing, its index goes.)
function letGo(P) {
  for (const b of P.subs) { b.stop = true; wakeIn(b); }
  P.subs.clear();
  for (const a of [...P.asks.values()]) a.end(undefined);
  P.ix = null;
}
const POLLS = new Map();
/** ((CRASH2, the review's L8) This build takes over from the one before (main.js's first Monitor): the build before's polls
 * let go, not as this module loads (a reload that fails after its modules load keeps the last good build's polls). */
export function pollsTakeOver() {
  const old = globalThis[K];
  if (old === POLLS) return;
  if (old instanceof Map) { for (const P of old.values()) letGo(P); old.clear(); }
  globalThis[K] = POLLS;
}
// ((RELOAD-2Cb) As pollsTakeOver lets go of the build before's, for a newer build's take-over (build.js endBefore).)
atEnd(() => { for (const P of POLLS.values()) letGo(P); POLLS.clear(); });

/** A view's poll of space ID: its own record of it (main.js bgLoop's B: {id, pic, got, seq, run, stop, wake}; M its
 * monitor, which wakes it in its own copy: woken) and the space's poll, shared with every view polling it (B.poll: {subs,
 * asks, ix, n, asked, shared}). */
export function pollJoin(id, m = null) {
  let P = POLLS.get(id);
  if (!P) POLLS.set(id, P = { id, subs: new Set(), asks: new Map(), ix: new SpaceIndex(), n: 0, asked: 0, shared: 0 });
  const b = { id, poll: P, m, pic: null, got: false, seq: null, run: null, stop: false, wake: null, woken: false };
  P.subs.add(b);
  return b;
}
/** B let go (its view stopped polling the space, or its copy CLOSED): its loop ends, and its asks that others wait on
 * are given up either way (they get nothing and ask again at once); the space's poll goes with it when no view polls the
 * space any more. ((CRASH3, the crash-fix2 review's M1) A record bgSync let go kept its ask in the poll until its copy
 * closed, and close() gives up only the records it still holds: Herdr then dropped that exec, so every other view of the
 * space waited on it for good, its heartbeat joining the same dead ask every 45 s.) */
export function pollLeave(b, closed = false) {
  void closed;
  b.stop = true;
  b.wake?.();
  const P = b.poll;
  if (!P) return;
  P.subs.delete(b);
  for (const a of [...P.asks.values()]) if (a.by === b) a.end(undefined);
  if (!P.subs.size) { if (POLLS.get(b.id) === P) POLLS.delete(b.id); letGo(P); }
}
/** B's ask ARGS of comet-core (Herdr stops it after TIMEOUT ms; WAIT its --wait, s): {join: A}, the same ask another view
 * of the space waits on (A.out its answer once A.done; B woken in its own copy then: pollAsk's words above), else {p}, its
 * own: the answer (engine.js core's) with N, its number in the space's poll (History's index is fed once a number), or
 * undefined when it was given up (ask again). */
export function pollAsk(b, args, timeout, wait = 0) {
  // ((CRASH3, M1) A record let go asks nothing: its ask would outlive it in the poll.)
  if (b.stop) return { p: Promise.resolve(undefined) };
  const P = b.poll, key = args.join("\u0001"), was = P.asks.get(key);
  if (was !== undefined && !was.done && was.by !== b) { P.shared++; was.waiters.add(b); return { join: was }; }
  let settle;
  const a = { by: b, done: false, out: undefined, at: Date.now(), wait, waiters: new Set(), p: new Promise(r => { settle = r; }) };
  // (Its own view's promise settled (in its own copy: its exec's answer, its own leave or loop watch); those waiting on it
  // woken in theirs, the answer kept for them.)
  a.end = x => { if (a.done) return; a.done = true; a.out = x; if (P.asks.get(key) === a) P.asks.delete(key); settle(x); for (const w of a.waiters) if (w !== b) wakeIn(w); a.waiters.clear(); };
  P.asks.set(key, a);
  P.asked++;
  // ((CRASH5, REV-CRASH4 finding 2) Its exec's end stamped (core's BACK, before the answer's reading): Herdr's cut-off of
  // that reading (a whole picture's parse, the likeliest long job) leaves the ask unsettled for good, its exec settled;
  // every view's loopCheck ends such an ask LOOP_BACK_MS on (pollsCut), so its views ask again, not BG_STUCK_MS (45 s) on.)
  // ((MEM-2C3c) Not read once B is let go (its copy closed, or it stopped polling the space): this ask ended then, as
  // given up (pollLeave), and Herdr cuts a closing copy's script 250 ms after its close began (engine.js core's LIVE).)
  core(args, timeout, () => { a.settled = Date.now(); }, () => !b.stop).then(x => { if (x && x.ok) x.n = ++P.n; a.end(x); }, e => a.end({ ok: false, code: "exec", message: String(e?.message ?? e) }));
  return { p: a.p };
}
/** ((CRASH5, REV-CRASH4 finding 2) Poll P's asks whose exec settled over MS ago and that never ended (their reading cut
 * off) ended with nothing: their views ask again at once. How many. ((SHARE-2C) BY's alone, when given: each view's loop
 * watch ends its own record's asks, so a view's promise is settled in its own copy.) */
export function pollsCut(P, ms, now = Date.now(), by = null) {
  let n = 0;
  for (const a of [...(P?.asks?.values() ?? [])]) if ((by === null || a.by === by) && !a.done && a.settled != null && now - a.settled >= ms) { a.end(undefined); n++; }
  return n;
}
/** ((SHARE-2C) The answer of ask A that record B waited on as data: A's, once it ended (undefined when given up: ask
 * again); B no longer among its waiters. */
export function pollJoined(b, A) { A?.waiters?.delete(b); return A?.done ? A.out : undefined; }
/** ((SHARE-2C) How long record B waits on another view's ask A at most (its own sleep: woken sooner in its own copy). */
export const pollJoinMs = (A, now = Date.now()) => Math.max(1, Math.min(FEED_POLL_MS, (A?.at ?? now) + (A?.wait ?? 0) * 1000 + JOIN_SLACK_MS - now));
/** (For the checks) the polls by space. */
export const pollsNow = () => POLLS;
/** (TEST-ONLY: a check's world starts with no polls, as a new Herdr does.) */
export function forgetPolls() { for (const P of POLLS.values()) letGo(P); POLLS.clear(); }
