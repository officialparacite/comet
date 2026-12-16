// ((SHARE-2C, Dec 15 2026) One Book and one picture per space for every comet view of the window (the layout and each
// docked pane). Herdr 0.1.21 runs every copy of the mod in one QuickJS VM (polls.js), so module scope is the copies' to
// share. Until SHARE-2C each view of a space kept its own Book, asked comet-core and parsed its own copy of every answer,
// and handed its own picture: the layout and three docked panes of his load filled most of the window's 256 MiB.
// A space's Feed holds its one Book (changes.js, its late store the space's: main.js LATES), the newest picture that Book
// handed (pic, numbered n) and the asks of comet-core in flight, by their words but --wait and --lag-drawn (key):
//  - a view that hasn't taken the Feed's newest picture takes it at once, asking nothing (main.js loop);
//  - else it joins an ask in flight with the same words, as data (it waits on its own sleep and its own wake), or asks;
//  - the answer is applied to the Book once, in the asking view's own scope, and the picture handed is the Feed's from
//    then on (feedPublish); every other view waiting is woken through its own root's Task cx (main.js Comet.feedWake),
//    whose render starts a timer in that view's copy that wakes its loop (Monitor.feedRun, as cutRun does).
// So no copy settles a promise another copy awaits, and none runs another copy's Herdr calls: Herdr resumes a task in
// the scope of whichever copy's call settled its promise (REV-RENDERCUT-2Cc question 3), and cx.notify(entity) and
// set_props refuse another copy's entity.
// Each view keeps its own: its loop (its pace, its waits off screen, hidden or frameless, --wait, --lag-drawn), its stages
// (the visible set, the tree, History, the files Inspector's rows, the counts: laid out for its own width, form, flow and
// safety step), what it draws and shows. A Feed goes with its last holder (feedLeave: its Book's series table left,
// changes.js SHARES, its picture let go). On globalThis as polls.js's POLLS: a new build's first Monitor lets go of the
// build before's (feedsTakeOver).
// ((SHARE-2Cd, REV-SHARE-2C issues 1 and 3) An apply of the space's Book in slices is its asker's (job.by): only that view
// lets it go. A view that closes mid-apply lets it go in its close() (main.js: the Book's next picture whole, the views
// waiting woken), and one whose close Herdr cut is never waited on (feedFits: the next answer misfits once). A hot
// reload's old views never call close(), but the new build's views hold Feeds and Books of their own (every module of a
// build is its own, and feedsTakeOver lets the build before's go). A view that switches space mid-apply (follow()) lets
// it go at its loop's stand-down, after it left this Feed: the views left then take one whole picture (their next changes
// answer misfits once on the Book let go, and the whole picture is asked), a cost of a rare moment no lone view pays.
// feedLeave doesn't clear the Book: follow() runs it too, and there that cost a second whole picture.
// ((RELOAD-2Cb) This build's Feeds let go when a newer build takes over, if this one never did (build.js endBefore).)
import { atEnd } from "./build.js";
const K = "comet.feeds";
const FEEDS = new Map();
// (TEST-ONLY switch: off, every view keeps a Book of its own, as before SHARE-2C.)
export const FEED_ON = { on: true };
// (A joined wait's margin past the ask's own wait: the engine answers within its wait and 5 s, contract.md.)
export const JOIN_SLACK_MS = 5000;
// (A joined wait looks at the Feed again at least this often, on its own timer: a view Herdr doesn't draw (another tab,
// its render cut) has no render to wake it in.)
export const FEED_POLL_MS = 100;

// (Feed F let go: its Book's series table left, its picture and asks dropped, its holders forgotten.)
function feedEnd(F) {
  F.book?.leave?.();
  F.book = null; F.pic = null; F.meta = null; F.lag = null;
  F.asks.clear();
  F.holders.clear();
}
/** (main.js takeOver) The build before's Feeds let go (its modules stay in the VM after a reload); this build's on
 * globalThis from now. */
export function feedsTakeOver() {
  const old = globalThis[K];
  if (old === FEEDS) return;
  if (old instanceof Map) { for (const F of old.values()) feedEnd(F); old.clear(); }
  globalThis[K] = FEEDS;
}
// ((RELOAD-2Cb) As feedsTakeOver lets go of the build before's, for a newer build's take-over (build.js endBefore).)
atEnd(() => { for (const F of FEEDS.values()) feedEnd(F); FEEDS.clear(); });
/** (For the checks) the Feeds by space. */
export const feedsNow = () => FEEDS;
/** (TEST-ONLY: a check's world starts with none, as a new Herdr does.) */
export function forgetFeeds() { for (const F of FEEDS.values()) feedEnd(F); FEEDS.clear(); }

/** View M among the holders of space ID's Feed: the space's one, made with MAKE() (its Book) when it has none. */
export function feedJoin(id, m, make) {
  let F = FEEDS.get(id);
  if (!F) FEEDS.set(id, F = { id, holders: new Set(), book: make(), pic: null, n: 0, meta: null, lag: null, asks: new Map(), whole: false });
  F.holders.add(m);
  return F;
}
/** M no longer holds Feed F (another space, its copy closed): the asks it made that others joined given up (Herdr drops a
 * closed copy's pending execs: they'd never answer), those views woken to ask themselves; the Feed goes with its last
 * holder. */
export function feedLeave(F, m) {
  if (!F || !F.holders.delete(m)) return;
  for (const [k, a] of [...F.asks]) if (a.by === m) { F.asks.delete(k); a.done = true; for (const w of a.waiters) if (w !== m) w.feedWake?.(); a.waiters.clear(); }
  if (F.holders.size) return;
  if (FEEDS.get(F.id) === F) FEEDS.delete(F.id);
  feedEnd(F);
}
/** The ask in flight on Feed F with words KEY that view M may wait on instead of asking: another live holder's, one that
 * answers no later than M's own would (asked at AT with WAIT s: M's ask now with WAITS s), else null. */
export function feedJoinable(F, key, m, waits, now = Date.now()) {
  const a = F?.asks.get(key);
  if (!a || a.done || a.by === m || a.by?.closed || !F.holders.has(a.by)) return null;
  return a.at + a.wait * 1000 <= now + waits * 1000 + 50 ? a : null;
}
/** M's own ask with words KEY (WAIT s) on Feed F, in flight from now: others may join it (feedJoinable). */
export function feedAsk(F, key, m, wait, now = Date.now()) {
  const a = { key, by: m, wait, at: now, waiters: new Set(), done: false };
  F.asks.set(key, a);
  return a;
}
/** Ask A ended (answered, or given up): no one joins it from now. */
export function feedAskEnd(F, a) {
  if (!a || a.done) return;
  a.done = true;
  if (F?.asks.get(a.key) === a) F.asks.delete(a.key);
}
/** Ask A of view M given up (no picture of it published: an error, a misfit, an answer that no longer fit, M's loop
 * moved on or ended): ended, and the views waiting on it woken, in their own copies, to ask themselves. */
export function feedAskDrop(F, a, m) {
  if (!a) return;
  feedAskEnd(F, a);
  for (const w of a.waiters) if (w !== m) w.feedWake?.();
  a.waiters.clear();
}
/** Picture PIC, handed by Feed F's Book for an answer M asked (META: {unfolds: the --unfold folders' words, read, wall}),
 * the Feed's from now (its number n one more); every other holder waiting on an ask woken in its own copy. ((CAP-2Cd) LAG:
 * {pic: PIC, lag_s, behind_ms, backlog} when PIC is the Feed's picture already, answered again (main.js feedKeep): that
 * answer's lag, which every view taking PIC reads (main.js stageBegin) and which is never written onto PIC; null for a new
 * picture, whose lag is its own.) */
export function feedPublish(F, pic, meta, m, lag = null) {
  F.pic = pic; F.meta = meta; F.lag = lag; F.n++;
  for (const h of F.holders) if (h !== m && h.feedWaits) h.feedWake?.();
  return F.n;
}
