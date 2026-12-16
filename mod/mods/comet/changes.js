// (MD, round 2: ~/.local/state/comet-dev/changes-protocol.md; E10's exact JSON) Pictures of what changed. Once the copy
// holds a picture (its seq and run), the loop asks `comet-core next --after SEQ --run RUN --changes`: comet-core answers
// kind "changes", every field of a picture whole but `files` and `outside`, which come as {set, gone} against picture SEQ
// (set: each entry whose sent form changed or that's new, whole, in the whole picture's order; gone: the paths picture SEQ
// sent that this one doesn't, one that came and went meanwhile among them), with `v` on every entry (the seq its sent form
// last changed), the whole lists' lengths (files_n, outside_n) and a digest: the XOR over every entry of the whole lists
// of FNV-1a 32 over the UTF-16 code units of `L:path\0v` (L "f" or "o"). A whole picture asked with --changes carries `v`
// too (the digest's start).
// The Book holds the copy's whole picture as of its seq: each list's entries in slots (an entry changed takes its old
// slot, a new one the next slot at the end, one gone leaves a hole), so a slot's number is an entry's place, kept from
// picture to picture (treevis.js orders its change log, and History its looks, by it). A whole picture is placed in the
// same slots by path (the E10 review's finding 5: the order the mod keeps is the same whether a picture came whole or as
// changes; an entry with the same v in the same series keeps the held object). The picture handed on is shaped as a whole
// one (files and outside arrays, the holes left out) plus `delta`: exactly what changed against the picture the Book
// handed before it (deltaOf). Changes that don't check out (the counts, the digest, an answer against another picture,
// another run or other --unfold folders, an entry without a path or v) let the Book go: the loop asks a whole picture.
// ((SHOW-M, changes-protocol.md "Processes as changes", Dec 13 2026) `procs` come as changes too: {set, gone} by id, with
// procs_n and the digest's `p:id\0v` parts. The Book holds the procs by id (Procs): an answer's gone ids go, its set
// entries replace or join, every other held one stays but for its places ([]), skipped (0) and last30 (moved the whole
// seconds between the held picture's `at` and the answer's); then the procs go in the whole picture's order (by
// `started`, then by id as JavaScript's < compares strings). The picture handed on has `procs` as an array, and
// `delta.procs` {set, gone, moved}: the ids set and gone and that move (moved: 0 within a second).
// ((ROWLIFE-2C2, the review's finding D) The rule at a moment, for a touch in flight at a change of Row life (Book.hand).)
import { ruleAt } from "./rowlife.js";
// ((CLOSE-RUNS) The run table each picture handed has (runs.js): made from the procs an answer set and let go.)
import { runsWhole, runsApply, runsMark } from "./runs.js";
// ((RELOAD-2Cb) This build's series tables let go when a newer build takes over, if this one never did (build.js endBefore).)
import { atEnd } from "./build.js";

// FNV-1a 32 over the UTF-16 code units of S (Math.imul keeps it in 32 bits, as the engine's u32 wrapping multiply).
// ((SHOW-M6) A who row's fields past its time (its kinds' newest times, changes-protocol.md "Per-kind times in a file's who
// rows"), each kind's time moved by D ms with the row's own.
export const movedTimes = (w, d) => {
  const o = w[4];
  if (o === null || typeof o !== "object" || Array.isArray(o)) return w.slice(4);
  const m = {};
  for (const k in o) m[k] = Number.isFinite(Number(o[k])) ? Number(o[k]) + d : o[k];
  return [m, ...w.slice(5)];
};
export function fnv(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}
// An entry's part of the digest (L "f" files, "o" outside).
export const partOf = (L, e) => fnv(`${L}:${e.path}\u0000${e.v}`);
// ((SHOW-M) A proc's part: `p:id\0v`.)
export const procPart = e => fnv(`p:${e.id}\u0000${e.v}`);
/** ((SHOW-M) A whole picture's procs order: by `started`, then by id as JavaScript's < compares strings. */
export const procOrder = (a, b) => { const x = Number.isFinite(a?.started) ? a.started : 0, y = Number.isFinite(b?.started) ? b.started : 0; return x - y || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); };
/** ((SHOW-M) last30 L moved K whole seconds on (its first K counts of each list gone, K zeros at its end; K >= 30: zeros). */
export function moved30(l, k) {
  if (!l || typeof l !== "object" || !(k > 0)) return l;
  const on = a => Array.isArray(a) ? (k >= a.length ? a.map(() => 0) : [...a.slice(k), ...new Array(k).fill(0)]) : a;
  return { ...l, read: on(l.read), written: on(l.written) };
}
const lit30 = l => Boolean(l) && [l.read, l.written].some(a => Array.isArray(a) && a.some(x => Number(x) !== 0));
export const hex8 = h => (h >>> 0).toString(16).padStart(8, "0");
// The --unfold folders as the engine keys a picture's series (each trimmed of its trailing "/", sorted, once).
export const unfoldKey = list => JSON.stringify([...new Set((list ?? []).map(p => String(p).replace(/\/+$/, "")))].sort());
// Whether an engine's refusal (bad_args) is of --changes: its words name it, or name no option at all (the newest option is
// the likeliest one an older engine doesn't know; --run and --unfold refusals name theirs).
export const refusesChanges = msg => /--changes/.test(String(msg ?? "")) || !/--(run|unfold|after|wait|space)\b/.test(String(msg ?? ""));

// The pictures a Book handed out: each one's number (IDS), and for one with holes in its lists the slot of each entry
// (PLACES: [files, outside], parallel to the lists; none: each entry's slot is its index). Weak: the pictures go when
// nothing holds them.
const IDS = new WeakMap(), PLACES = new WeakMap(), DELTAS = new WeakMap();
let NEXT_ID = 0;
/** The Book's number for picture PIC (one it handed out), else undefined. */
export const idOf = pic => pic && typeof pic === "object" ? IDS.get(pic) : undefined;
/** Each entry's slot in a Book's picture whose lists have holes ([files, outside]), else null (its index). */
export const placeOf = pic => (pic && typeof pic === "object" ? PLACES.get(pic) : undefined) ?? null;
/** What changed in picture PIC (a Book's) against the picture the Book handed before it: {from, files: {set, at, gone,
 * was}, outside: ...} (at: each set entry's slot; was: each gone path's slot before), else null (a whole picture, or a
 * Book's picture renumbered: every entry its index). The same object as `pic.delta`. */
export const deltaOf = pic => (pic && typeof pic === "object" ? DELTAS.get(pic) : undefined) ?? null;

const HOLE = null;
// ((SHOW-M2) A changes answer applied in slices (Book.applyJob): the entries between two looks at the clock (APPLY_STEP;
// ~1-2 ms of Herdr's engine), and a slice's time at most by default (APPLY_SLICE_MS: the join 5 s after a build's runs
// end sends 769-827 KB, ~66 ms of the Book's work in one turn in Herdr's engine).)
export const APPLY_STEP = 64, APPLY_SLICE_MS = 10;
// ((SHOW-M2, part ENG-LAG; the owner, Dec 13 2026) A touch that arrives late lives its Row life from its arrival, so nothing
// late is skipped: one whose time is new in a picture and LATE_MS or more before the mod first sees it, within what the
// engine says it's behind (behind_ms, plus LATE_MS: an old touch is no late one), is handed on as a copy of its entry with
// `last` its arrival and `real` its own time (hover words and History read real), kept per path while its time is the same.)
export const LATE_MS = 2000;
// ((SHOW-M4, the review of SHOW-M2's finding 3) How late a touch must come to be handed on as a late copy, from Row life
// (LIFE ms): half of it, from 250 ms to LATE_MS. With Row life 0.5-1.5 s a touch 0.5-2 s late was past its life when it
// came, got no copy and no badge (that starts at 2 s): it never showed. LATE_MS stays the widest a touch may be older
// than the engine says it's behind.)
export const LATE_LEAST = 250;
export const lateMsOf = life => Math.min(LATE_MS, Math.max(LATE_LEAST, (Number.isFinite(life) && life > 0 ? life : 10_000) / 2));
// ((SHOW-M4, finding 6) The late copies of one space, kept across its Books (main.js: per space, from Book to Book and
// through a drop): came, path -> {t (its real time), at (its arrival), src, copy, by}; procs, id -> {t, at, by}: a process's newest
// late touch, which its trail's newest names while it's the same.)
// ((MOD-2C3) And what the space's views were handed (Book.hand, the late rule below): seen, each (path, touch time) pair
// handed (seenKey -> the time), for the touches that can still be in a late window; adds, the last hand's new ones
// ([path, t, ...]), put in seen at the next hand's start; newest, the newest touch time handed; known: a picture of the
// space was handed (main.js keeps one store per space for the whole build, every view of the space sharing it).)
// ((MOD-2C3e, REV-MOD-2C3d finding 3) free: for a store no live view holds that keeps more than LEFT_MOST pairs, the
// cut that brings it back (lateQuiet; lateFree); null, none; undefined, not worked out since its last hand.)
// ((MOD-2C3b, REV-MOD-2C3 finding 4) By pairs, not a path's one time: a process's place older than its path's newest
// touch (a read before a write) was handed too. Places' pairs apart (placeKey; addsP, the last hand's): they stop a
// place being late again, never an entry (a touch handed only as a place, its entry cut by the engine's budget then, is
// late when the entry comes).)
export const lateStore = () => ({ came: new Map(), procs: new Map(), seen: new Map(), adds: null, addsP: null, newest: -Infinity, known: false, free: undefined });
// ((MOD-2C3; REV-ROWLIFE2 findings 1 and 4, REV-MOD-2C2 finding 5, MERGE-2M2a §5) THE LATE RULE: whether a touch (path P,
// time T) in a picture being handed (Book.hand) is a late arrival, a copy of its entry handed on timed by its arrival (the
// owner: a touch comet gets late lives its Row life from when comet got it, so nothing late is skipped; changing Row life
// never brings a dead row back, and a dead row stays dead until it's touched again). In this order:
//  1. A late arrival already (the space's store has P's record with time T, came): it is one, at the record's arrival.
//     ((MOD-2C3b, REV-MOD-2C3 finding 2) A record of a newer touch than T is another view's, an answer ahead: kept as it
//     is, and P handed as it is here (it takes that record once this view is at that touch).) ((MOD-2C3c) Another
//     Book's (the record's `by`): one this Book made is its own (the clock stepped back since), and P goes by 2 to 4.)
//  2. Not new to the Book (P's entry not in the slots' fresh set: its path held, its time the same): no.
//  3. Handed before by a view of the space (seen: the pair (P, T) handed): no. A row drawn on time that died stays dead
//     when a Book takes the space again (a space switched back to, a reopened comet or comet's layout shown again, a cut's
//     drop) and when its path leaves the picture and comes back.
//  4. Else (new to every view of the space) late when it's within comet-core's lag (behind_ms) and LATE_MS of now, and
//     either late by today's threshold (the lag and its age lateMsOf(Row life) or more), or at or below Row life's floor
//     while that floor is within the lag and LATE_MS of now (floorOn: it came after the change that set the floor) and it
//     would have shown under the rule at its own time (rowlife.js ruleAt): alive on arrival under that rule, or late by
//     that rule's threshold. Never the floor's way for a space whose store knows nothing (first: no picture of it handed
//     in this build: rows a view of another build saw die may be among them).
// A process's place (P, T) by the same: its path's record, else late when not handed before and new by 4.
// What a view was handed is kept by path and time, not as a time it covered (`at - behind_ms`): behind_ms is the engine's
// reading as it answers, a lone late batch of the watcher's isn't counted in it and eslogger's lines come up to 4 s out of
// order (core/src/merge.rs), so a touch older than `at - behind_ms` can still be new (judged seen, it would be skipped);
// and an answer sent after its picture was built puts that picture's newest touches after it.
// (How long seen keeps a touch: a late window starts at now - behind_ms - LATE_MS, and behind_ms counts from the newest
// event comet-core applied (changes-protocol.md), which is no older than the newest touch it handed (newest): so no later
// window starts before newest - LATE_MS, however the lag reads after a quiet spell. Kept from newest (now, when that's
// earlier: the computer's clock set back) less LATE_MS and SEEN_SLACK_MS (the watcher's lines out of order, a picture's
// clock beside the engine's); SEEN_MOST pairs at most. ((MOD-2C3b, REV-MOD-2C3 finding 8) SEEN_SLACK_MS also covers the
// computer's clock stepped back by up to that much: touch times are its wall clock and behind_ms a clock that can't be
// set back, so a step back of K s moves a late window's start K s earlier. ((MOD-2C3c, REV-MOD-2C3b finding 2) Past it
// (a step of more than 10 s), a late window reaches touches seen let go whatever comet-core's lag, and a new Book of the
// space hands such a touch on late again whenever comet-core reads the late threshold (lateMsOf(Row life)) behind, or Row
// life's floor is in the window (the review's probe r2: a 15 s step, comet-core 3 s behind, lit four rows drawn on time
// that had died).) LIFE_MOST_MS:
// Row life's longest step (chips.js ROWLIFE_STEPS): a late record whose path left the picture is kept this long after its
// arrival, so a late row that leaves and comes back keeps its arrival (by then its copy is dead under any Row life, and
// its own time with it), and a second view of the space an answer behind doesn't drop another's records of paths it
// doesn't hold ((MOD-2C3b) and keeps those of paths it holds at an older touch as they are: the late rule's 1).)
// ((MOD-2C3b, REV-MOD-2C3 finding 1) LEFT_MOST: how many records of paths (and processes) that left the picture are
// kept, each as {t, at} alone ((MOD-2C3c) and by): a picture's worth (the engine's 4,000 touches, TOUCHED) with room.)
// ((MOD-2C3c, REV-MOD-2C3b finding 5) What it lets go, both only in a flood of more than LEFT_MOST late paths that left
// within LIFE_MOST_MS: a view two answers behind another loses part of the middle picture's late rows (the newest
// picture's records are kept first: the review's probe r4, 3,616 of 4,000 shown); and a late row whose record was let
// go is drawn at its real time when it comes back (its pair is in seen: not late again), so it dies before its
// arrival's Row life ends. Four pictures' worth (SEEN_MOST) would keep both, but every hand walks the records three
// times in one job: 20,000 records, about 60,000 steps a hand.)
// ((MOD-2C3b, REV-MOD-2C3 finding 3) SEEN_MOST: four pictures' worth, for seen's 12 s of pictures in a heavy build: one
// that writes up to ~16,000 files in that time keeps them all, a faster one lets its oldest go first. At 4,096 (one
// picture's worth), 10,000 files written in 2 s let 6,000 go while still in the window, and when the engine's budget
// brought 4,000 of them back 10 s on with comet-core behind, 3,500 rows drawn on time and dead were handed on late. Each
// pair is a key (its path, NUL and its time: 60-90 characters) and a number: at 16,384 the node heap holds 5.9 MB
// (377 bytes a pair, a store whose Book has gone); QuickJS about half that (flat strings, numbers inline in its values).
// ((MOD-2C3c) A store no live view holds keeps LEFT_MOST ((MOD-2C3d) or its window's pairs, when more: SEEN_MOST at most,
// a store left in the middle of a flood) (lateQuiet) ((MOD-2C3e) until comet-core has caught up past them: lateFree): the
// build's bound is in main.js lateOf.)
export const SEEN_SLACK_MS = 10_000, SEEN_MOST = 16_384, LIFE_MOST_MS = 10_000, LEFT_MOST = 4096;
// ((MOD-2C3b) A (path, time) pair's key in seen: an entry's touch, or a place's (placeKey; not put when the entry's is in).)
const seenKey = (p, t) => `${p}\u0000${t}`, placeKey = (p, t) => `${p}\u0000${t}\u0000p`;
// (Store L's seen with the last hand's adds put in (again, after a cut: putting one twice changes nothing), then each touch
// older than FROM let go, oldest put in first, and SEEN_MOST kept at most.)
function seenTake(L, from) {
  const M = L.seen, a = L.adds, b = L.addsP;
  if (a) for (let i = 0; i < a.length; i += 2) { const k = seenKey(a[i], a[i + 1]); M.delete(k); M.set(k, a[i + 1]); }
  if (b) for (let i = 0; i < b.length; i += 2) if (!M.has(seenKey(b[i], b[i + 1]))) { const k = placeKey(b[i], b[i + 1]); M.delete(k); M.set(k, b[i + 1]); }
  for (const [k, t] of M) { if (t >= from && M.size <= SEEN_MOST) break; M.delete(k); }
  L.adds = null; L.addsP = null;
}
/** (TEST-ONLY) The touch times store L's seen holds for path P (its places' too when PLACES). */
export const seenOf = (L, p, places = false) => { const out = [], pre = seenKey(p, ""); for (const [k, t] of L.seen) if (k.startsWith(pre) && (places || !k.endsWith("\u0000p"))) out.push(t); return out; };
// (An entry's touch time: its `last`, else (one known only by its delete) its `gone`; null: none.)
const touchOf = e => { const t = typeof e?.last === "number" ? e.last : e?.gone; return typeof t === "number" && t - t === 0 ? t : null; };
// (A store for a space not shown: its copies let go, each path's arrival kept (copies are made again from it).)
// ((MOD-2C3b) A record that holds none (a left path's {t, at}) left as it is.)
export const lateRest = L => { if (L) for (const m of L.came.values()) if (m.src != null || m.copy != null) { m.src = null; m.copy = null; } };
// ((MOD-2C3c, REV-MOD-2C3b finding 4) A store no live view holds (main.js lateOf, close()): its seen with the last hand's
// touches put in, then trimmed to LEFT_MOST pairs. Kept whole, eight spaces after heavy builds held 8 x 16,384 pairs,
// ~47 MB of node heap.) ((MOD-2C3d, REV-MOD-2C3c finding 1) What it keeps, in this order: every pair of its window, the
// touches within LATE_MS of its newest (newest - LATE_MS: no later late window starts before it, see the late rule),
// entries' and places' alike; then the newest other entries' pairs, then the newest other places', while there's room
// in LEFT_MOST. A view of the space back while comet-core is still behind (stuck: its window reaches all of those)
// finds every touch it can hand late handed, so a row drawn on time that died stays dead, and a stopped process's
// place isn't late again (its end would move to now: its row back for KEEP_MS, lateProc's `ended`). Kept by the order
// pairs were put in, places' pairs, put in again at every hand, crowded the last picture's own touches out: 904 of
// 4,000 rows came back with 20 processes of 50 places (the review's probe c2b), 38 at his picture 105 (c3c).) So a store
// keeps LEFT_MOST pairs at most, or its window's when that holds more (a store left in the middle of a flood: more than
// LEFT_MOST touches in its last 2 s), SEEN_MOST at most (seenTake) ((MOD-2C3e) until comet-core has caught up past its
// window: lateFree, below). What it lets go can come back only after the computer's clock stepped back (the slack: a
// late window then reaches past newest - LATE_MS).
// (A new Map, so the table a heavy build grew goes too; set whole, so a cut leaves the store's seen as it was; the pairs
// kept in the order they were put in, so seenTake lets the oldest go first.)
export const lateQuiet = L => {
  if (!L) return;
  seenTake(L, -Infinity);
  const M = L.seen;
  if (M.size <= LEFT_MOST) { L.free = null; return; }
  const from = L.newest - LATE_MS, place = k => k.endsWith("\u0000p");
  let win = 0, oe = 0, op = 0;
  for (const [k, t] of M) { if (t >= from) win++; else if (place(k)) op++; else oe++; }
  const keepE = Math.min(oe, Math.max(0, LEFT_MOST - win)), keepP = Math.min(op, Math.max(0, LEFT_MOST - win - keepE));
  let skipE = oe - keepE, skipP = op - keepP;
  // ((MOD-2C3e, REV-MOD-2C3d finding 4) Nothing to let go (its window holds every pair, or it was rested before and no hand
  // came since): left as it is. Made again, every switch walked each such store twice and built the same Map: 7.6 ms in
  // node for seven stores at SEEN_MOST, about 30 ms in Herdr; now the count's walk alone, 0.5 ms (the review's rv-f1).)
  if (skipE + skipP === 0) { if (L.free === undefined) L.free = freeOf(M); return; }
  const kept = new Map();
  for (const [k, t] of M) {
    if (t < from) { if (place(k)) { if (skipP > 0) { skipP--; continue; } } else if (skipE > 0) { skipE--; continue; } }
    kept.set(k, t);
  }
  L.seen = kept;
  if (L.free === undefined) L.free = freeOf(kept);
};
// ((MOD-2C3e, REV-MOD-2C3d finding 3) A store left in the middle of a flood keeps its window, SEEN_MOST pairs at most
// (16,384, about 3.1 MB in QuickJS terms: eight stores so left held 37.6 MB of node heap, the review's probe rv-f1),
// until comet-core has caught up past it. main.js lateCaught reads the applied point of each answer with a positive
// behind_ms (its `at` less its behind_ms: no later than the event comet-core counted that lag from, the newest it had
// applied, the oldest its merger held or Linux's newest late beat, read a little early since `at` comes no later than
// the answer), which moves every later late window's start to that less LATE_MS at the earliest (behind_ms counts on a
// clock that is never set: the late rule's words; the merger's reordering, up to 4 s, inside the slack), so a pair
// older than that less SEEN_SLACK_MS (the live rule's cover for the computer's clock stepped back) can't be handed late
// again. ((MOD-2C3f, REV-MOD-2C3e finding 1) Never from a behind_ms of 0: comet-core sends 0 whenever nothing it can
// count waits, however old the newest event it applied, so after a quiet spell a later lag can still count from before
// that answer's `at` (the late rule's words: however the lag reads after a quiet spell). Read as caught up, a picture
// built in the quiet let a rested flood store's window go, and a view of its space shown at the next burst handed those
// rows on late again.) Once an answer's CUT (applied - LATE_MS - SEEN_SLACK_MS) is past the store's free (freeOf: the
// cut that leaves it LEFT_MOST pairs at most, worked out once at its rest), every pair older than CUT goes, each by its
// own time, places' too (a place's pair can be newer than newest: entries only count there). newest, known and the late
// records stay as they are (they age by LIFE_MOST_MS at the next hand). A new Map, set whole, as lateQuiet's. Whether
// it cut.
export const lateFree = (L, cut) => {
  if (!L || typeof L.free !== "number" || !(cut > L.free)) return false;
  const kept = new Map();
  for (const [k, t] of L.seen) if (t >= cut) kept.set(k, t);
  L.seen = kept;
  L.free = freeOf(kept);
  return true;
};
// (Seen M's cut for lateFree: past the time of its (M.size - LEFT_MOST)th oldest pair, at least that many go; null when
// it holds LEFT_MOST or fewer. Sorted once, at a rest: a store that keeps more than LEFT_MOST is one left mid-flood.)
function freeOf(M) {
  const n = M.size - LEFT_MOST;
  if (n <= 0) return null;
  const ts = new Float64Array(M.size);
  let i = 0;
  for (const t of M.values()) ts[i++] = t;
  ts.sort();
  return ts[n - 1];
}
const clockMs = () => (typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now());
// ((CRASH4) One copy of what didn't change for every view of a space: each view's Book parsed and kept its own copy of
// every entry (the owner's picture: ~4,150 entries, 1.2-1.5 MB of JSON; the pictures were half of what two views kept).
// The entries a series (space, run, --unfold folders) holds now, by path, in a table every Book of that series shares
// (SHARES, this build's; on globalThis as PARTS is, so a new build's first Monitor lets go of the build before's: main.js
// takeOver, sharesTakeOver. Only the build before's: a Book may join before its view's first render): an
// entry that comes with the same path and v as the table's is that object (the same sent form: v is the seq it last
// changed), so two views of a space hold one copy of it. Nothing writes to an entry. The table goes with the series'
// last Book (leave). TEST-ONLY switch: SHARE_ON.on false keeps a copy each, as before.)
const SHARE = "comet.share", SHARES = new Map();
export const SHARE_ON = { on: true };
/** The series table KEY, joined (its users counted). */
// ((MOD-2C3, REV-MOD-2C2 finding 2) Any other table found with no user let go first: a cut in shareGone (its first call,
// at the table's key) left one in SHARES with its entries, to the build's end unless its own series joined again.)
export function shareJoin(key) {
  const R = SHARES;
  for (const [k, X] of R) if (k !== key && !(X.users > 0)) { R.delete(k); X.f.clear(); X.o.clear(); }
  let T = R.get(key);
  if (!T) R.set(key, (T = { key, f: new Map(), o: new Map(), users: 0 }));
  T.users++;
  return T;
}
/** Series table T left: gone with its last user. */
export function shareLeave(T) {
  if (!T || T.users <= 0) return;
  if (--T.users > 0) return;
  shareGone(T);
}
// (Series table T, with no user left, let go.)
const shareGone = T => { if (SHARES.get(T.key) === T) SHARES.delete(T.key); T.f.clear(); T.o.clear(); };
const forget = R => { for (const T of R.values()) { T.f.clear(); T.o.clear(); T.users = 0; } R.clear(); };
/** (main.js takeOver) The build before's series tables let go (its module stays in the VM after a reload); this
 * build's on globalThis from now. */
// ((RELOAD-2Cb) As sharesTakeOver lets go of the build before's, for a newer build's take-over (build.js endBefore).)
atEnd(() => forget(SHARES));
export function sharesTakeOver() {
  const old = globalThis[SHARE];
  if (old instanceof Map && old !== SHARES) forget(old);
  globalThis[SHARE] = SHARES;
}
/** (TEST-ONLY) Every table of this build let go. */
export const forgetShares = () => forget(SHARES);
/** (TEST-ONLY) The tables now: [key, users, entries]. */
export const sharesNow = () => [...SHARES.values()].map(T => [T.key, T.users, T.f.size + T.o.size]);
// A list's slots: entries in order with holes (HOLE), each path's slot (at), the holes' count, the XOR of its entries'
// digest parts (dig: worked out when first needed; null too while an entry has no v: vOK false), a stamp per slot (mark:
// a whole list's placing).
class Slots {
  constructor(L, list) {
    this.L = L; this.e = list.slice(); this.at = new Map(); this.holes = 0; this.dig = null; this.bad = null; this.mark = []; this.g = 0; this.vOK = true; this.T = null;
    // ((SHOW-M2, part ENG-LAG) The entries of the last apply or placing whose touch time is new (new, or `last` moved).)
    this.fresh = new Set();
    for (let i = 0; i < this.e.length; i++) {
      const x = this.e[i];
      if (!x || typeof x !== "object" || typeof x.path !== "string") { this.bad = "an entry without a path"; return; }
      if (this.at.has(x.path)) { this.bad = `${x.path} twice`; return; }
      if (!Number.isFinite(x.v)) this.vOK = false;
      this.at.set(x.path, i);
    }
  }
  get size() { return this.e.length - this.holes; }
  // ((CRASH4) Entry X as the series holds it: the table's object for its path when its v is X's, else X (the table's from now).)
  own(x) {
    const M = this.T;
    if (M === null || !Number.isFinite(x.v)) return x;
    const t = M.get(x.path);
    if (t !== undefined && t.v === x.v) return t;
    M.set(x.path, x);
    return x;
  }
  // ((CRASH4) Every held entry as series table M holds it (a series joined).)
  share(M) {
    this.T = M;
    if (M === null) return;
    // ((MOD-2C1, REV-MOD-2C finding 4) An entry swapped for the table's object stays fresh as that object: the late look
    // finds fresh entries by identity, so a view changing series (a new run, other --unfold folders) after another view of
    // the space joined it lost its late copies.)
    for (let i = 0; i < this.e.length; i++) { const x = this.e[i]; if (x !== HOLE) { const y = this.own(x); if (y !== x && this.fresh.delete(x)) this.fresh.add(y); this.e[i] = y; } }
  }
  // (Path P's held entry H let go: the table's too, when it's that object.) ((CRASH5, REV-CRASH4 finding 4) Or when the
  // table's is no newer than SEQ, the picture this list now holds, in which P is gone: a view that left the series kept
  // such objects in the table (a path set by it, then gone before the views left set it again), up to the series' end.)
  unshare(p, h, seq = null) {
    if (this.T === null) return;
    const t = this.T.get(p);
    if (t !== undefined && (t === h || (seq !== null && Number.isFinite(t.v) && t.v <= seq))) this.T.delete(p);
  }
  // ((MOD-2C1, REV-CRASH5 Low 4) A whole list of picture SEQ held (placed, or a Book's first): the table's entries for
  // paths it doesn't hold that are no newer than SEQ let go too. They're gone by SEQ: set by a view that left the series,
  // never held here, so no unshare met them, and they stayed to the series' end. A newer one may be another view's, ahead.
  // (Every held entry with v is in the table once placed or shared: a table no bigger than the list has none to let go.)
  sweep(seq) {
    const M = this.T;
    if (M === null || !Number.isFinite(seq) || (this.vOK && M.size <= this.size)) return;
    for (const [p, t] of M) if (!this.at.has(p) && Number.isFinite(t?.v) && t.v <= seq) M.delete(p);
  }
  digest() {
    if (this.dig === null) { let d = 0; for (const x of this.e) if (x !== HOLE) d ^= partOf(this.L, x); this.dig = d >>> 0; this.wi = 0; }
    return this.dig;
  }
  // The digest worked out N slots at a time (a whole picture's is ~8 us an entry in Herdr's engine: 27 ms for 3,500 at
  // once): whether it's whole now. Any change of the slots meanwhile starts it again (wi: where it got to; wd its XOR).
  warm(n) {
    if (this.dig !== null || !this.vOK) return true;
    if (this.wv !== this.g || this.wi === undefined || this.wl !== this.e.length) { this.wi = 0; this.wd = 0; this.wv = this.g; this.wl = this.e.length; }
    const end = Math.min(this.e.length, this.wi + n);
    for (let i = this.wi; i < end; i++) { const x = this.e[i]; if (x !== HOLE) this.wd ^= partOf(this.L, x); }
    this.wi = end;
    if (end === this.e.length) { this.dig = this.wd >>> 0; return true; }
    return false;
  }
  // Changes CH ({set, gone}) applied in place: {set, at, gone, was} (what was really changed), or a string (why not: the
  // slots are then spoilt, the Book lets them go). ((SHOW-M2) As steps (applySteps: a pause every APPLY_STEP entries, the
  // held digest worked out a slice at a time first); apply runs them all.) ((CRASH5, MERGE-2M) SEQ: the answer's seq, for
  // every slice's unshares, never-held gone paths included.)
  apply(ch, seq = null) { const it = this.applySteps(ch, seq); for (;;) { const s = it.next(); if (s.done) return s.value; } }
  *applySteps(ch, seq = null) {
    if (!this.vOK) { this.g++; return "the picture held has entries without v"; }
    if (!ch || typeof ch !== "object" || !Array.isArray(ch.set) || !Array.isArray(ch.gone)) { this.g++; return "its changes aren't {set, gone}"; }
    while (!this.warm(4 * APPLY_STEP)) yield;
    this.g++;
    this.fresh = new Set();
    let d = this.digest();
    const gone = [], was = [], set = [], at = [];
    for (let q = 0; q < ch.gone.length; q++) {
      if (q % APPLY_STEP === APPLY_STEP - 1) yield;
      const p = ch.gone[q];
      if (typeof p !== "string") return "a gone path that isn't text";
      const i = this.at.get(p);
      // (One that came and went since the picture asked after: never held.) ((CRASH5) The table's, if no newer: another
      // view of the series held it and left.)
      if (i === undefined) { this.unshare(p, undefined, seq); continue; }
      d ^= partOf(this.L, this.e[i]);
      this.unshare(p, this.e[i], seq);
      this.e[i] = HOLE; this.at.delete(p); this.holes++;
      gone.push(p); was.push(i);
    }
    const folds = [];
    for (let q = 0; q < ch.set.length; q++) {
      if (q % APPLY_STEP === APPLY_STEP - 1) yield;
      let x = ch.set[q];
      if (!x || typeof x !== "object" || typeof x.path !== "string") return "a set entry without a path";
      if (!Number.isFinite(x.v)) return `${x.path} without v`;
      x = this.own(x);
      let i = this.at.get(x.path);
      // ((MOD-2C3, REV-MOD-2C2 finding 4) Its touch time new: `last`, else (one known only by its delete) `gone`, as
      // files.js lastOf: a delete-only entry deleted again was never new, its late delete never copied.)
      if (i !== undefined) { const h = this.e[i]; d ^= partOf(this.L, h); if (x.folded && !h.folded) folds.push(i); if (touchOf(h) !== touchOf(x)) this.fresh.add(x); }
      else { i = this.e.length; this.e.push(HOLE); this.at.set(x.path, i); if (x.folded) folds.push(i); this.fresh.add(x); }
      this.e[i] = x;
      d ^= partOf(this.L, x);
      set.push(x); at.push(i);
    }
    this.dig = d >>> 0;
    if (folds.length) this.foldsFirst(folds, set, at);
    return { set, at, gone, was };
  }
  // Each folded folder new here (or folded now) before what's in it (the one order a whole picture promises, kept by the
  // slots too): held entries under it in slots before its own move after it, to new slots in their order (named in the
  // delta's set with their new slots: their places changed).
  foldsFirst(folds, set, at) {
    let inSet = null;
    for (const fi of folds) {
      const f = this.e[fi];
      if (f === HOLE || !f.folded) continue;
      const pre = `${f.path}/`, moving = [];
      for (let i = 0; i < fi; i++) { const x = this.e[i]; if (x !== HOLE && x.path.startsWith(pre)) moving.push(i); }
      if (!moving.length) continue;
      inSet ??= new Map(set.map((x, q) => [x.path, q]));
      for (const i of moving) {
        const x = this.e[i], j = this.e.length;
        this.e[i] = HOLE; this.holes++;
        this.e.push(x); this.at.set(x.path, j);
        const q = inSet.get(x.path);
        if (q !== undefined) at[q] = j; else { inSet.set(x.path, set.length); set.push(x); at.push(j); }
      }
    }
  }
  // Whole list LIST placed in these slots by path (each held path keeps its slot, a new one takes the next at the end, a
  // held one it hasn't leaves a hole); SAME: the series is the held one's (an entry with the same v is the held one: the
  // held object kept). {set, at, gone, was} as apply's, or a string (why it can't be: an entry without a path, one twice).
  // ((SHOW-M4, the review of SHOW-M2's finding 11) After an apply let go part way (cut, set by Book.end), the slots hold some
  // of that answer's entries: what's new and what folded are taken against REF (the picture handed last, path -> its
  // entry) instead, so a fold it brought still goes before what's in it and a touch it brought is still fresh.) ((CRASH5)
  // SEQ: the picture's, for the unshares.)
  place(list, same, ref = null, seq = null) {
    const g = ++this.g, set = [], at = [], gone = [], was = [], folds = [], R = this.cut === true ? ref : null;
    this.cut = false;
    this.fresh = new Set();
    let d = this.dig, vOK = true;
    for (let x of list) {
      if (!x || typeof x !== "object" || typeof x.path !== "string") return "an entry without a path";
      const v = Number.isFinite(x.v);
      if (v) x = this.own(x);
      if (!v) vOK = false;
      let i = this.at.get(x.path);
      if (i !== undefined) {
        if (this.mark[i] === g) return `${x.path} twice`;
        this.mark[i] = g;
        const h = this.e[i];
        if (same && v && h.v === x.v) continue;
        if (d !== null) d ^= partOf(this.L, h);
        const r = R === null ? h : R.get(x.path);
        if (x.folded && !r?.folded) folds.push(i);
        // ((MOD-2C3, REV-MOD-2C2 finding 4) By `last`, else `gone`, as apply.)
        if ((R === null ? touchOf(h) : typeof r?.real === "number" ? r.real : touchOf(r)) !== touchOf(x)) this.fresh.add(x);
      } else { i = this.e.length; this.e.push(HOLE); this.mark[i] = g; this.at.set(x.path, i); if (x.folded) folds.push(i); this.fresh.add(x); }
      this.e[i] = x;
      if (d !== null && v) d ^= partOf(this.L, x);
      set.push(x); at.push(i);
    }
    for (const [p, i] of this.at) if (this.mark[i] !== g) {
      if (d !== null) d ^= partOf(this.L, this.e[i]);
      this.unshare(p, this.e[i], seq);
      this.e[i] = HOLE; this.at.delete(p); this.holes++;
      gone.push(p); was.push(i);
    }
    this.vOK = vOK;
    this.dig = vOK && d !== null ? d >>> 0 : null;
    if (folds.length) this.foldsFirst(folds, set, at);
    return { set, at, gone, was };
  }
  // The list as a picture has it (the holes left out) and each entry's slot (null: none left out: its index).
  list() {
    if (!this.holes) return { list: this.e.slice(), place: null };
    const list = new Array(this.size), place = new Array(list.length);
    for (let i = 0, j = 0; i < this.e.length; i++) { const x = this.e[i]; if (x !== HOLE) { list[j] = x; place[j++] = i; } }
    return { list, place };
  }
  // Renumbered: the holes taken out, each entry's slot its index from now on.
  pack() {
    const { list } = this.list();
    this.e = list; this.at = new Map(); this.holes = 0; this.mark = []; this.g++;
    for (let i = 0; i < list.length; i++) this.at.set(list[i].path, i);
  }
}

// ((MEM-2C3) A changes answer's procs whole (LIST: the engine's whole list, none with v) taken into Book B as a whole
// picture's: {whole: true, moved: 0}, or a string (why not: the Book lets go and the loop asks a whole picture).)
function procsWhole(B, list) {
  if (!Array.isArray(list)) return "its procs aren't a whole list (the picture held had them whole)";
  const P = new Procs(list);
  if (P.bad) return P.bad;
  if (P.list.some(x => Number.isFinite(x.v))) return "its procs have v (the picture held had them whole, without)";
  B.P = P;
  return { whole: true, moved: 0 };
}

// ((SHOW-M) The held picture's procs by id (BY), in the whole picture's order (LIST), the XOR of their digest parts (DIG);
// BAD: why a whole list can't be held (a proc without an id, an id twice); vOK: every one has v.)
class Procs {
  constructor(list) {
    this.by = new Map(); this.list = []; this.bad = null; this.vOK = true; this.dig = 0;
    for (const x of Array.isArray(list) ? list : []) {
      if (!x || typeof x !== "object" || typeof x.id !== "string") { this.bad = "a process without an id"; return; }
      if (this.by.has(x.id)) { this.bad = `${x.id} twice`; return; }
      if (!Number.isFinite(x.v)) this.vOK = false; else this.dig ^= procPart(x);
      this.by.set(x.id, x);
    }
    this.dig >>>= 0;
    this.list = Array.isArray(list) ? list.slice() : [];
  }
  get size() { return this.by.size; }
  /** Changes CH ({set, gone}) applied, the held ones moved K whole seconds on: {set (ids), gone (ids), moved}, or a string
   * (why not: the Book lets go). ((SHOW-M2) As steps: applySteps, a pause every APPLY_STEP processes.) */
  apply(ch, k) { const it = this.applySteps(ch, k); for (;;) { const s = it.next(); if (s.done) return s.value; } }
  *applySteps(ch, k) {
    if (!this.vOK) return "the picture held has processes without v";
    if (!ch || typeof ch !== "object" || !Array.isArray(ch.set) || !Array.isArray(ch.gone)) return "its procs aren't {set, gone}";
    let d = this.dig, reorder = false, n = 0;
    const gone = [], set = [], inSet = new Set();
    for (const id of ch.gone) {
      if (++n % APPLY_STEP === 0) yield;
      if (typeof id !== "string") return "a gone process that isn't text";
      const h = this.by.get(id);
      // (One that came and went since the picture asked after: never held.)
      if (h === undefined) continue;
      d ^= procPart(h); this.by.delete(id); gone.push(id); reorder = true;
    }
    for (const x of ch.set) {
      if (++n % APPLY_STEP === 0) yield;
      if (!x || typeof x !== "object" || typeof x.id !== "string") return "a set process without an id";
      if (!Number.isFinite(x.v)) return `${x.id} without v`;
      if (inSet.has(x.id)) return `${x.id} twice`;
      inSet.add(x.id);
      const h = this.by.get(x.id);
      if (h !== undefined) d ^= procPart(h);
      // (A newcomer, or one whose start moved, puts the list in order again; else each keeps its place.)
      if (h === undefined || h.started !== x.started) reorder = true;
      this.by.set(x.id, x); d ^= procPart(x); set.push(x.id);
    }
    // (Every other held one: it did nothing since (else it would be in set): no places, none skipped; its last30 moved on.)
    const m = Math.max(0, Math.floor(Number(k) || 0));
    for (const [id, h] of this.by) if (!inSet.has(id)) {
      if (++n % APPLY_STEP === 0) yield;
      const pl = Array.isArray(h.places) && h.places.length > 0, sk = (Number(h.skipped) || 0) !== 0, mv = m > 0 && lit30(h.last30);
      if (pl || sk || mv) this.by.set(id, { ...h, ...(pl || "places" in h ? { places: [] } : {}), ...(sk || "skipped" in h ? { skipped: 0 } : {}), ...(mv ? { last30: moved30(h.last30, m) } : {}) });
    }
    this.dig = d >>> 0;
    this.list = reorder ? [...this.by.values()].sort(procOrder) : this.list.map(e => this.by.get(e.id));
    return { set, gone, moved: m };
  }
}

// A list renumbered (its holes taken out) once its holes outnumber both PACK_MIN and its entries: the picture made then
// has no delta (each entry's place is its index again: treevis.js looks at every entry once). A whole picture's delta is
// given while what changed is at most DELTA_SHARE of its entries (else every entry is looked at: no delta).
export const PACK_MIN = 256, DELTA_SHARE = 0.5;
// The fields a changes answer has that a picture hasn't (the picture handed on is shaped as a whole one).
const CHANGES_ONLY = ["after", "files_n", "outside_n", "procs_n", "digest"];

// ((SHOW-M4) The picture handed last's entries by path (files and outside), for a whole picture placed after a cut.)
const refOf = pic => {
  const m = new Map();
  for (const l of [pic?.files, pic?.outside]) if (Array.isArray(l)) for (const e of l) if (e && typeof e.path === "string") m.set(e.path, e);
  return m;
};
// ((SHOW-M4) Process copy C's places and trail with its late touches timed by their arrival: CAME (path -> {t, at}), Q its
// newest late place in the picture before ({t, at}), OUT the records kept for the next, LATE(t, path): a place late by the rule.)
// ((SHOW-M5, the review of SHOW-M3/M4's finding 9) Each list scanned first and made anew only when a step moves (a late copy
// can be held for the whole 35-minute window: a new array per process per picture meanwhile). (Finding 4, the lead's
// call) A stopped process whose late steps moved gets its end at their newest arrival at the least (`ended`; its real end
// kept as `real_ended`, which History and the time words read): its row, hue, Inspector row and cable come with its
// arrival as an on-time process's do, for KEEP_MS.)
// ((MOD-2C3b, REV-MOD-2C3 finding 2) Q newer than every place and trail step of C (its view an answer behind another):
// another view's, kept as it is in OUT (neither replaced by C's older one nor dropped); not one after now, nor one
// LIFE_MOST_MS past its arrival, as a path's. ((MOD-2C3c, REV-MOD-2C3b finding 1) Nor one BY (this hand's Book) made:
// its own, after a small step back of the clock, its copy naming none of its steps.) Its records name the Book that
// made the late touch (by).)
// ((MOD-2C3c, REV-MOD-2C3b finding 3) A place of Q's time with no record of its path is Q's (handed late already, its
// pair in seen since): timed by Q's arrival, as its trail step is. Its pair kept another view's late place from being late
// again in a second view of the space, which drew it at its real time, past its ripple.)
function lateProc(c, came, q, out, late, now, by) {
  const at = (p, t) => { const m = came.get(p); return m !== undefined && m.t === t ? m.at : null; }, qAt = t => (q && q.t === t ? q.at : null);
  let mine = -Infinity;
  if (q) { if (Array.isArray(c.places)) for (const x of c.places) if (Array.isArray(x) && x[2] > mine) mine = x[2]; if (Array.isArray(c.trail)) for (const x of c.trail) if (Array.isArray(x) && x[1] > mine) mine = x[1]; }
  const ahead = Boolean(q) && q.t > mine && q.by !== by && q.t <= now && now - q.at < LIFE_MOST_MS;
  let newest = null, lastAt = -Infinity;
  if (Array.isArray(c.places) && c.places.length) {
    let any = false;
    for (const x of c.places) if (Array.isArray(x) && Number.isFinite(x[2]) && (at(x[0], x[2]) !== null || qAt(x[2]) !== null || late(x[2], x[0]))) { any = true; break; }
    if (any) {
      let back = false, prev = -Infinity;
      const pl = c.places.map(x => {
        if (!Array.isArray(x) || !Number.isFinite(x[2])) return x;
        // ((MOD-2C3d, REV-MOD-2C3c finding 2) The record names the Book that made the late touch: its path record's when
        // that timed the place, Q's when Q did, this Book's when it's late now. A second view of the space handing the
        // same answer named it its own, so after a small step back of the clock the first took its own record for
        // another Book's and drew its next late step at its real time (the review's probe c1).)
        const m = at(x[0], x[2]), qa = m === null ? qAt(x[2]) : null, a = m ?? qa ?? (late(x[2], x[0]) ? now : null);
        if (a === null) { if (x[2] < prev) back = true; prev = Math.max(prev, x[2]); return x; }
        if (!newest || x[2] >= newest.t) newest = { t: x[2], at: a, by: m !== null ? came.get(x[0]).by : qa !== null ? q.by : by };
        if (a < prev) back = true;
        prev = Math.max(prev, a);
        if (a > lastAt) lastAt = a;
        return [x[0], x[1], a, ...x.slice(3)];
      });
      c.places = back ? pl.map((x, i) => [x, i]).sort((a, b) => (Number(a[0]?.[2]) || 0) - (Number(b[0]?.[2]) || 0) || a[1] - b[1]).map(y => y[0]) : pl;
    }
  }
  const rec = newest ?? q ?? null;
  if (Array.isArray(c.trail) && c.trail.length) {
    const aOf = x => { if (!Array.isArray(x) || !Number.isFinite(x[1])) return null; const a = at(x[0], x[1]); return a !== null ? a : rec !== null && rec.t === x[1] ? rec.at : null; };
    let any = false, kept = false;
    for (const x of c.trail) if (aOf(x) !== null) { any = true; break; }
    if (any) c.trail = c.trail.map(x => {
      const a = aOf(x);
      if (a === null) return x;
      if (at(x[0], x[1]) === null) kept = true;
      if (a > lastAt) lastAt = a;
      return [x[0], a, ...x.slice(2)];
    });
    if (kept || newest) out.set(c.id, rec);
  } else if (newest) out.set(c.id, rec);
  if (ahead) out.set(c.id, q);
  if (!c.running && Number.isFinite(c.ended) && Number.isFinite(lastAt) && lastAt > c.ended) { c.real_ended = c.ended; c.ended = lastAt; }
}

/** The copy's held picture for one space's asks (main.js's loop): its seq, run, the --unfold folders it was asked with
 * (ask: unfoldKey), its lists' slots; `why`: why it let go last. It holds one for changes (holds) while every entry has v
 * and nothing went wrong since its last whole picture (trust). Letting go keeps the slots' order: the whole picture
 * asked then is placed in it (the order stays the one a series of whole pictures would have had). */
export class Book {
  // ((SHOW-M4) LATE: the space's late copies (lateStore: main.js keeps one per space across its Books; a drop keeps it);
  // LIFE(): Row life in ms (the late threshold's: lateMsOf).) ((CRASH4) SPACE: the space whose pictures it holds (the
  // series tables' key, with the run and the --unfold folders); null: none shared.) ((ROWLIFE-2C2, the review's finding D)
  // RULE(): Row life's rule ({rowlife: s, floor: ms, steps}: rowlife.js's L, the floor as the readers take it).)
  constructor(late = null, life = null, space = null, rule = null) { this.id = ++NEXT_ID; this.n = 0; this.why = null; this.job = null; this.busy = false; this.space = space; this.shared = null; this.late = late ?? lateStore(); this.life = typeof life === "function" ? life : null; this.rule = typeof rule === "function" ? rule : null; this.drop(null); }
  get came() { return this.late.came; }
  // ((CLOSE-RUNS) RUNS: the run table of the picture handed last (RUNSFOR), runs.js's.)
  drop(why) { this.end(); this.leave(); this.seq = null; this.run = null; this.ask = null; this.F = null; this.O = null; this.P = null; this.pWhole = false; this.at = null; this.last = null; this.runs = null; this.runsFor = null; this.trust = false; if (why) this.why = why; }
  // ((CRASH4) Its series' table joined (its held entries as the table holds them), or the one before left for another.)
  join(run, ask) {
    if (!SHARE_ON.on || this.space === null || this.F === null) return;
    const key = `${this.space}\u0000${run ?? ""}\u0000${ask ?? ""}`;
    if (this.shared?.key === key) return;
    this.leave();
    this.shared = shareJoin(key);
    this.F.share(this.shared.f); this.O.share(this.shared.o);
  }
  /** ((CRASH4) Its series' table left (a view closed, another space, the Book let go). */
  // ((MOD-2C2, REV-MOD-2C1 finding 2) Its user taken off the count before `shared` goes, with no call between (Herdr's
  // cut lands at a call): cut at shareLeave's start, `shared` was null and the count still had it, so no later leave took
  // it off and the table stayed to the build's end.) ((MOD-2C3, REV-MOD-2C2 finding 2) Not every order closes it: a cut
  // in shareGone, at its first call, leaves the table in SHARES with no user and its entries; the next join of any series
  // lets it go (shareJoin).)
  leave() {
    const T = this.shared;
    if (T === null) return;
    if (this.F) this.F.T = null;
    if (this.O) this.O.T = null;
    const gone = T.users > 0 && --T.users === 0;
    this.shared = null;
    if (gone) shareGone(T);
  }
  clear(why) { this.end(); this.trust = false; if (why) this.why = why; }
  /** ((CAP-2Cd, MERGE-2M2h's what's left 3) The picture it handed last, PIC, kept by the space's Feed as OLD, the same picture
   * its views drew (main.js feedKeep): OLD is the one handed last from now (the next hand's `from`, the run table's picture),
   * so nothing holds PIC. */
  again(old, pic) { if (this.last === pic) this.last = old; if (this.runsFor === pic) this.runsFor = old; }
  // ((SHOW-M2) An apply in slices (applyJob) let go before it ended: it answers null, and the held lists' digests are
  // worked out afresh (it may have changed some slots, not their digest yet). ((SHOW-M4) The slots marked cut: the next
  // whole picture is placed against the picture handed last.)
  end() { const j = this.job; if (!j) return; this.job = null; j.out = null; this.spoilt(); for (const S of [this.F, this.O]) if (S) S.cut = true; }
  spoilt() { for (const S of [this.F, this.O]) if (S) { S.dig = null; S.g++; } }
  // ((MEM-2C3) Or with procs whole (pWhole): an engine before processes as changes (his engine until round 2c's) sends
  // files and outside with v and every answer's procs whole, none with v; its pictures are held for changes too, as the
  // builds before round 2c held them (the procs taken whole from each answer). Before, every picture of such an engine
  // came whole ("ignored": 5,736 of them in the gate f2c-old-p1's 90 minutes, each ~1.4 MB of text parsed and placed,
  // where the build he ran took 2,922 changes answers in 45).)
  get holds() { return this.job === null && this.F !== null && this.trust && this.F.vOK && this.O.vOK && this.P !== null && (this.P.vOK || this.pWhole) && !this.busy; }
  // ((MOD-2C1, REV-MOD-2C finding 1) A whole picture's placing, a picture's handing and an apply's end change the slots, their
  // digests and the late store in place, each in one job (none sliced). Herdr cuts off a job past its budget and runs no
  // finally, so each marks the Book busy and clears the mark at its end: a Book found busy (whole, applyJob) was cut off
  // there, and is let go (its next picture whole and placed afresh), never placed from half-changed slots (a stale digest:
  // three misfits and 60 s of whole pictures; a short `at` after pack: paths twice until the space changed).)
  // ((MOD-2C2, REV-MOD-2C1 finding 1) A row drawn on time doesn't come back as a late one after the drop: MOD-2C2 kept the
  // picture handed last through it for that; since MOD-2C3 the space's store says what its views were handed (seen), and
  // nothing read the kept picture ((MOD-2C3b, REV-MOD-2C3 finding 8) so it goes with the drop: the next whole picture is
  // the Book's first, with no delta and no picture placed against).) ((Finding 2) The mark cleared once the drop is done:
  // a cut in it (its end or leave) leaves the Book marked, seen and let go again at the next.)
  cutSeen() {
    if (!this.busy) return false;
    this.drop("cut off while it placed or handed a picture");
    this.busy = false;
    return true;
  }
  /** The held lists' digest worked out N more entries (main.js's loop, between two asks): whether it's whole (nothing to
   * do: none held, or done). */
  warm(n) { return !this.holds || (this.F.warm(n) && this.O.warm(n)); }
  // (Picture PIC made from the Book's lists (whole: none of the changes-only fields), numbered; its places when its lists
  // have holes; its delta when given.)
  hand(pic, D, same = false) {
    // (Both lists renumbered together: the picture without a delta has every entry's place its index.)
    const packed = [this.F, this.O].some(S => S.holes > PACK_MIN && S.holes > S.size);
    if (packed) { this.F.pack(); this.O.pack(); }
    const from = idOf(this.last), lf = this.F.list(), lo = this.O.list();
    // ((SHOW-M2, part ENG-LAG) The late touches' entries as copies timed by their arrival (the delta names the copies).)
    // ((SHOW-M4) Late from lateMsOf(Row life) on (finding 3); the copies the space's, kept across Books (finding 6); a late
    // delete's time moved too (finding 7); only the paths that can be late looked at: those held late before and the
    // entries whose time is new (finding 10: the pass went over every entry of every picture while one copy was held).)
    const now = Date.now(), lag = Math.max(0, Number(pic.behind_ms) || 0), lateMs = lateMsOf(this.life?.()), lateOn = lag >= lateMs, LS = this.late;
    // ((MOD-2C1, REV-MOD-2C finding 1) The new maps in locals, the store's only once whole: cut part way, the store keeps
    // the last whole ones (each late row's arrival).)
    const was = LS.came, came = new Map(), sub = new Map();
    // ((MOD-2C3, the late rule above lateStore) What the space's views were handed: the last hand's touches put in, the
    // window's older ones let go. FIRST: the store knows nothing of the space.)
    seenTake(LS, Math.min(LS.newest, now) - LATE_MS - SEEN_SLACK_MS);
    const first = !LS.known, seen = (p, t) => LS.seen.has(seenKey(p, t)), seenPlace = (p, t) => seen(p, t) || LS.seen.has(placeKey(p, t));
    // ((ROWLIFE-2C2, the review's finding D) A touch new in this picture and at or below Row life's floor came after the
    // change that set the floor (the mod hadn't seen it): it's late if it would have shown under the rule at its own time
    // (rowlife.js ruleAt): a quick run of raises grows the threshold past comet-core's lag, and such a touch would never
    // show. ((MOD-2C3, REV-ROWLIFE2 finding 1) Still alive on arrival under that rule, or late by its threshold: Row life
    // lowered below its age and raised again while it was in flight, it was skipped.) Looked for only while the floor is
    // within the lag and LATE_MS of now, and not for a space whose store knows nothing (the late rule's 4).)
    const R = this.rule?.() ?? null, F = R?.floor ?? -Infinity, floorOn = !first && F > now - lag - LATE_MS;
    const lateThen = t => { const r = ruleAt(t, R), m = lateMsOf(r.life); return now - t < r.life || (lag >= m && now - t >= m); };
    const lateNew = t => now - t <= lag + LATE_MS && ((lateOn && now - t >= lateMs) || (floorOn && t <= F && lateThen(t)));
    if (was.size || lateOn || floorOn) for (const [S, li] of [[this.F, lf], [this.O, lo]]) {
      const l = li.list, pl = li.place;
      // (Path P's index in the list handed on: its slot, or with holes the slot's place in PL (a binary search).)
      const indexOf = p => {
        const k = S.at.get(p);
        if (k === undefined || pl === null) return k ?? -1;
        let lo2 = 0, hi = pl.length - 1;
        while (lo2 <= hi) { const mid = (lo2 + hi) >> 1, v = pl[mid]; if (v === k) return mid; if (v < k) lo2 = mid + 1; else hi = mid - 1; }
        return -1;
      };
      const look = p => {
        if (came.has(p)) return;
        const i = indexOf(p);
        if (i < 0) return;
        // ((SHOW-M5, the review's finding 7) An entry known only by its delete (no `last`) by its delete's time.)
        const e = l[i], t = typeof e.last === "number" ? e.last : e.gone;
        if (typeof t !== "number" || !(t - t === 0)) return;
        let m = was.get(p);
        // ((MOD-2C3b, REV-MOD-2C3 finding 2) A record of a newer touch than this view's entry is another view's, an answer
        // ahead (the space's views share the store): kept as it is, and the entry handed as it is (a touch newer to it than
        // it held, too: it takes the record at the next answer). Dropped, the late touch went in both views for good. Not one
        // whose touch is after now (the computer's clock set back since: a touch of the path older than it is new here), nor
        // one LIFE_MOST_MS past its arrival (dead under any Row life).) ((MOD-2C3c, REV-MOD-2C3b finding 1) Nor one this Book
        // made (`by`): after the computer's clock stepped back a few seconds, a second late touch of the path older than its
        // own record's was handed at its real time, dead on arrival, while the record was kept as another view's.)
        if (m !== undefined && m.t !== t) { if (m.t > t && m.by !== this.id && m.t <= now && now - m.at < LIFE_MOST_MS) { came.set(p, m); return; } m = undefined; }
        if (m === undefined) { if (!S.fresh.has(e) || seen(p, t) || !lateNew(t)) return; m = { t, at: now, src: null, copy: null, by: this.id }; }
        // (Its `who` rows' times moved by the same delay, so whatever counts a touch within the row life (the chips, the rows'
        // kinds) counts it; a reader of real times takes the delay off again (history.js realOf).)
        if (m.src !== e) {
          m.src = e;
          const d = m.at - t;
          m.copy = { ...e, ...(typeof e.last === "number" ? { last: m.at } : {}), real: t, ...(typeof e.gone === "number" ? { gone: e.gone + d } : {}), ...(Array.isArray(e.who) ? { who: e.who.map(w => Array.isArray(w) && typeof w[3] === "number" ? [w[0], w[1], w[2], w[3] + d, ...movedTimes(w, d)] : w) } : {}) };
        }
        came.set(p, m); sub.set(e, m.copy); l[i] = m.copy;
      };
      if (lateOn || floorOn) for (const e of S.fresh) look(e.path);
      for (const p of was.keys()) look(p);
    }
    // ((MOD-2C3, the late rule's LIFE_MOST_MS) A record whose path this picture doesn't hold kept from its arrival that long.)
    // ((MOD-2C3b, REV-MOD-2C3 finding 1) As {t, at} alone ((MOD-2C3c) and its Book, by) (its entry and copy are made again if the path comes back: its src
    // isn't that entry), LEFT_MOST at most, the paths that left last first: was holds the picture before's records first,
    // then those kept before it in this order, so the ones that left longest ago go first. Kept whole and with no count, a
    // flood of new files while comet-core was behind kept ten pictures' records: 40,000, the node heap 10 -> 49 MB, each
    // hand's walk over them 3.5 times slower.)
    if (was.size) { let n = 0; for (const [p, m] of was) if (!came.has(p) && !this.F.at.has(p) && !this.O.at.has(p) && now - m.at < LIFE_MOST_MS) { if (++n > LEFT_MOST) break; came.set(p, m.src == null && m.copy == null ? m : { t: m.t, at: m.at, by: m.by }); } }
    // ((MOD-2C3) This hand's touches, for seen: each entry whose time is new here, kept as seen keeps them.)
    let top = LS.newest;
    for (const S of [this.F, this.O]) for (const e of S.fresh) { const t = touchOf(e); if (t !== null && t > top) top = t; }
    const keep = Math.min(top, now) - LATE_MS - SEEN_SLACK_MS, adds = [];
    for (const S of [this.F, this.O]) for (const e of S.fresh) { const t = touchOf(e); if (t !== null && t >= keep) adds.push(e.path, t); }
    if (sub.size && D) for (const x of [D[0], D[1]]) if (x && Array.isArray(x.set)) x.set = x.set.map(e => sub.get(e) ?? e);
    for (const k of CHANGES_ONLY) delete pic[k];
    pic.kind = "picture";
    pic.files = lf.list;
    pic.outside = lo.list;
    // ((SHOW-M) The procs as the Book holds them, in the whole picture's order. ((SHOW-M2, the review's finding 9) Each
    // picture its own objects (shallow copies): staging writes a process's hue on its picture's (hues.js), which must
    // never land on the drawn picture's while a newer one stages, is restarted or dropped.)
    // ((SHOW-M4, the lead's call on the review's 13: late activity shows when it arrives) A late touch's place and its trail
    // step timed by its arrival too, so its cable and its ripple light with its row: by its path's late copy (the same
    // real time), else a place by the late rule (places are new in this picture: they came now), and the trail's newest by
    // the process's newest late place (LS.procs, kept while its trail holds that time). Its `ended` stays real (History
    // reads it).)
    const wasP = LS.procs, procsLate = new Map();
    // ((MOD-2C3) A place by the late rule: its path's record (lateProc), else not handed before and new.)
    const latePlace = (t, p) => !seenPlace(p, t) && lateNew(t);
    pic.procs = this.P.list.map(p => {
      const c = { ...p };
      if (came.size || wasP.size || lateOn || floorOn) lateProc(c, came, wasP.get(c.id), procsLate, latePlace, now, this.id);
      return c;
    });
    // ((CLOSE-RUNS, changes-protocol.md "The review of ENG-2C9": REV-ENG-2C9's finding 2) The run table: the one of the
    // picture handed before, its runs of the circles this answer set and let go (D's procs) dropped and those set added;
    // built from every circle only for a picture that came whole (the Book's first, one after a drop or a misfit).)
    const pd = D?.[2] ?? null;
    this.runs = pd !== null && this.runs !== null && this.last !== null && this.runsFor === this.last ? runsApply(this.runs, this.P.by, pd.set, pd.gone) : runsWhole(this.P.list);
    runsMark(pic.procs, this.runs);
    // ((MOD-2C3) A process this picture doesn't hold: its record kept from its arrival LIFE_MOST_MS, as a path's.)
    // ((MOD-2C3b, REV-MOD-2C3 finding 1) LEFT_MOST at most, as a path's (a build's thousands of short processes).)
    if (wasP.size) { let n = 0; for (const [id, q] of wasP) if (!procsLate.has(id) && !this.P.by.has(id) && q && now - q.at < LIFE_MOST_MS) { if (++n > LEFT_MOST) break; procsLate.set(id, q); } }
    // ((MOD-2C3b, REV-MOD-2C3 finding 4) And its places' (path, time) pairs as they came (the held procs', before any was
    // timed by its arrival): matched against the path's one time, a place older than its newest touch was late again in a
    // new Book, its cable and ripple fired again. After the process copies: a cut in their late look still lands before
    // anything is stored.)
    const addsP = [];
    for (const c of this.P.list) if (Array.isArray(c.places)) for (const x of c.places) if (Array.isArray(x) && typeof x[0] === "string" && typeof x[2] === "number" && x[2] >= keep) addsP.push(x[0], x[2]);
    // ((MOD-2C2, REV-MOD-2C1 finding 3) Both maps stored together, with no call between: cut in the processes' map, the store
    // kept the new arrivals with the processes' records of the hand before.) ((MOD-2C3) This hand's touches with them, and
    // the space known from now.)
    LS.came = came; LS.procs = procsLate; LS.adds = adds.length ? adds : null; LS.addsP = addsP.length ? addsP : null; LS.newest = top; LS.known = true; LS.free = undefined;
    // ((MOD-2C1, REV-MOD-2C finding 5) An answer that changed nothing at the same seq (one for the lag alone: drawn or
    // not, the same picture) keeps the number of the one handed before, so the next picture's delta names the one drawn
    // and the visible set goes by the delta, not its whole pass.)
    const kept = same ? idOf(this.last) : undefined;
    IDS.set(pic, kept !== undefined ? kept : `${this.id}:${++this.n}`);
    if (!packed && (lf.place || lo.place)) PLACES.set(pic, [lf.place, lo.place]);
    if (!packed && D) {
      // ((SHOW-M) procs: {set, gone, moved} for a changes answer; null (look at every one) for a whole picture's.)
      const delta = { from, files: D[0], outside: D[1], procs: D[2] ?? null };
      DELTAS.set(pic, delta);
      Object.defineProperty(pic, "delta", { value: delta, enumerable: false, writable: true, configurable: true });
    }
    this.last = pic;
    this.runsFor = pic;
    return pic;
  }
  /** Whole picture PIC (kind picture) asked with --unfold folders ASK (unfoldKey): placed in the held slots by path (the
   * first one as it comes), so its order is the one the changes keep; held for the next changes while every entry has v
   * (each path once). Returns the picture to take (PIC itself, its lists in the held order; delta: what changed, when
   * that's at most DELTA_SHARE of it). One that can't be placed (an entry without a path, one twice): PIC as it came. */
  whole(pic, ask) {
    // ((MOD-2C1, REV-MOD-2C finding 1) Marked busy while it places and hands (cutSeen).)
    this.cutSeen();
    this.busy = true;
    const out = this.wholeIn(pic, ask);
    this.busy = false;
    return out;
  }
  wholeIn(pic, ask) {
    // ((SHOW-M2) A changes answer being applied in slices lets go: this picture is the one taken.)
    if (this.job) this.clear("a whole picture came while changes were being applied");
    const files = Array.isArray(pic?.files) ? pic.files : [], outside = Array.isArray(pic?.outside) ? pic.outside : [], seq = Number(pic?.seq);
    if (!Number.isFinite(seq)) { this.drop("a picture without a seq"); return pic; }
    const run = pic.run ?? null;
    // ((SHOW-M) Its procs held by id, as it sends them.)
    const P = new Procs(pic.procs);
    if (P.bad) { this.drop(P.bad); return pic; }
    // ((MEM-2C3) Procs whole: some sent, none with v (an engine before processes as changes; holds).)
    const pWhole = !P.vOK && P.list.every(x => !Number.isFinite(x.v));
    if (this.F === null) {
      const F = new Slots("f", files), O = new Slots("o", outside);
      if (F.bad || O.bad) { this.drop(F.bad ?? O.bad); return pic; }
      this.F = F; this.O = O; this.P = P; this.pWhole = pWhole; this.at = Number(pic.at); this.seq = seq; this.run = run; this.ask = ask; this.trust = true; this.why = null;
      this.join(run, ask);
      // ((SHOW-M4, finding 6) Every entry of a Book's first picture is new to it: a late one among them is copied too (comet
      // opened, or the space switched to, while comet-core is behind).) ((MERGE-2M) After join: fresh holds the entries as
      // the slots hold them (the series table's objects), which the late look finds by identity.)
      // ((MOD-2C3, the late rule's 3) Those a view of the space was handed (after a cut let the Book go too, which MOD-2C2's
      // kept picture once covered: REV-MOD-2C1 finding 1) are let be by the store's seen, so rows drawn on time don't come
      // back lit.)
      F.fresh = new Set(F.e); O.fresh = new Set(O.e);
      // ((MOD-2C1, REV-CRASH5 Low 4) What a view that left kept in the table and this picture doesn't hold, let go.)
      F.sweep(seq); O.sweep(seq);
      // ((MERGE-2M2a, MOD-2C3) No `first` here any more: whether the floor's way applies is the store's (the late rule's 4).)
      return this.hand(pic, null);
    }
    // (The held object is kept for an entry with the same v only while the held lists are the series' own picture.)
    if (this.shared !== null && this.shared.key !== `${this.space}\u0000${run ?? ""}\u0000${ask ?? ""}`) this.leave();
    // ((SHOW-M4, finding 11) After an apply let go part way: placed against the picture handed last (REF, made only then).)
    const ref = this.F.cut || this.O.cut ? refOf(this.last) : null;
    const sq = Number.isFinite(Number(seq)) ? Number(seq) : null, same = this.trust && this.ask === ask && this.run === run, f = this.F.place(files, same, ref, sq), o = typeof f === "string" ? null : this.O.place(outside, same, ref, sq);
    if (typeof f === "string" || typeof o === "string") { this.drop(typeof f === "string" ? f : o); return pic; }
    this.P = P; this.pWhole = pWhole; this.at = Number(pic.at);
    this.seq = seq; this.run = run; this.ask = ask; this.trust = true; this.why = null;
    this.join(run, ask);
    // ((MOD-2C1, REV-CRASH5 Low 4) And after a whole place: unshare met only the paths this Book held.)
    this.F.sweep(seq); this.O.sweep(seq);
    const n = f.set.length + f.gone.length + o.set.length + o.gone.length;
    return this.hand(pic, n <= DELTA_SHARE * (this.F.size + this.O.size) ? [f, o] : null);
  }
  /** Changes answer A (kind changes) asked with ASK: applied to the held picture, the whole picture made of it (with
   * `delta`), or null when it can't be (why says why; the Book lets go: the loop asks a whole picture). ((SHOW-M2) All at
   * once: applyJob's slices run to their end.) */
  apply(a, ask) { const j = this.applyJob(a, ask); for (;;) { const r = j.run(Infinity); if (r !== undefined) return r; } }
  /** ((SHOW-M2, for the picture loop) Changes answer A applied in slices: a job whose run(MS) does about MS ms of the work
   * (APPLY_SLICE_MS when not given) and answers undefined while there's more, then what apply answers (the picture made,
   * or null: why says why). Until it ends the Book holds nothing to ask after (holds false; warm does nothing) and the
   * picture it handed last is still the one drawn: nothing is drawn from a half-applied Book. A whole picture taken, a
   * drop, a clear or another answer applied meanwhile lets it go (its run answers null, the held lists' digests worked out
   * afresh). */
  applyJob(a, ask) { return new ApplyJob(this, a, ask); }
  // (The apply's work as steps: a pause between slices of entries.)
  *steps(a, ask) {
    // ((CRASH5) The answer's seq to every unshare.)
    const sq = Number.isFinite(Number(a.seq)) ? Number(a.seq) : null, f = yield* this.F.applySteps(a.files, sq), o = typeof f === "string" ? null : yield* this.O.applySteps(a.outside, sq);
    if (typeof f === "string" || typeof o === "string") { this.job = null; this.spoilt(); this.clear(`files: ${typeof f === "string" ? f : o}`); return null; }
    // ((SHOW-M) The procs: held ones moved on by the whole seconds between the held picture and this one.)
    const sec = t => Math.floor(Number(t) / 1000), k = Number.isFinite(Number(a.at)) && Number.isFinite(this.at) ? sec(a.at) - sec(this.at) : 0;
    // ((MEM-2C3) Procs whole (pWhole): the answer's list taken as a whole picture's (pr.whole: no ids set or gone, none
    // moved on: each is as sent).)
    const pr = this.pWhole ? procsWhole(this, a.procs) : yield* this.P.applySteps(a.procs, k);
    if (typeof pr === "string") { this.job = null; this.clear(`procs: ${pr}`); return null; }
    this.job = null;
    // ((MOD-2C1, REV-MOD-2C finding 1) The apply's end, the slots changed and the picture not handed yet: marked busy.)
    this.busy = true;
    const out = this.stepsEnd(a, ask, f, o, pr);
    this.busy = false;
    return out;
  }
  stepsEnd(a, ask, f, o, pr) {
    // ((MOD-2C1, REV-MOD-2C finding 5) Nothing set, gone or moved at the seq held: the same picture (hand keeps its number).)
    // ((MEM-2C3) Procs whole (pr.whole): the same picture by its files and outside alone (the engine sends a seq's procs
    // the same each time); no procs_n to count and a digest of files and outside alone (that engine's); the delta's procs
    // null (look at every one), as a whole picture's.)
    const W = pr.whole === true;
    const same = Number(a.seq) === this.seq && (a.run ?? null) === this.run && !(f.set.length + f.gone.length + o.set.length + o.gone.length + (W ? 0 : pr.set.length + pr.gone.length)) && !(pr.moved > 0);
    const nF = Number(a.files_n), nO = Number(a.outside_n), nP = W ? this.P.size : Number(a.procs_n);
    if (this.F.size !== nF || this.O.size !== nO || this.P.size !== nP) { this.clear(`the counts: ${this.F.size}/${this.O.size}/${this.P.size} held, ${a.files_n}/${a.outside_n}/${a.procs_n} sent`); return null; }
    const dig = hex8(this.F.digest() ^ this.O.digest() ^ (W ? 0 : this.P.dig));
    if (dig !== String(a.digest)) { this.clear(`the digest: ${dig} held, ${a.digest} sent`); return null; }
    this.seq = Number(a.seq); this.run = a.run ?? null; this.ask = ask; this.why = null;
    if (Number.isFinite(Number(a.at))) this.at = Number(a.at);
    return this.hand(a, W ? [f, o] : [f, o, pr], same);
  }
  // Why answer A can't be applied to the held picture (null: it can).
  misfit(a, ask) {
    if (this.job) return "another changes answer was being applied";
    if (!this.holds) return this.F === null ? "no picture held" : "the picture held has entries without v";
    if (!a || typeof a !== "object") return "no answer";
    if (!Number.isFinite(Number(a.seq)) || Number(a.after) !== this.seq) return `changes after ${a?.after}, the picture held is ${this.seq}`;
    if ((a.run ?? null) !== this.run) return `changes of run ${a.run ?? "none"}, the picture held is of ${this.run ?? "none"}`;
    if (ask !== this.ask) return UNFOLD_MISFIT;
    return null;
  }
}
// ((SHOW-M2) A changes answer being applied in slices (Book.applyJob). run(MS): its steps until MS ms have gone (looked at
// after each slice of APPLY_STEP entries), undefined while there's more, then its answer (kept: run again gives it).)
class ApplyJob {
  constructor(B, a, ask) {
    this.B = B; this.out = undefined; this.it = null; this.slices = 0;
    // ((MOD-2C1, REV-MOD-2C finding 1) A Book cut off mid-way let go first: the answer then misfits, a whole picture asked.)
    B.cutSeen();
    const why = B.misfit(a, ask);
    // (A misfit, or another answer still being applied: the Book lets go (that one too), a whole picture is asked.)
    if (why) { B.clear(why); this.out = null; return; }
    B.job = this;
    this.it = B.steps(a, ask);
  }
  run(ms = APPLY_SLICE_MS) {
    if (this.out !== undefined) return this.out;
    if (this.B.job !== this) return (this.out = null);
    const t0 = clockMs();
    this.slices++;
    for (;;) {
      const s = this.it.next();
      if (s.done) { if (this.B.job === this) this.B.job = null; return (this.out = s.value); }
      if (this.B.job !== this) return (this.out = null);
      if (clockMs() - t0 >= ms) return undefined;
    }
  }
  get done() { return this.out !== undefined; }
}
// ((SPEED-3) The misfit of changes asked with other --unfold folders than the picture held (main.js changesTake: it
// doesn't count toward stopping --changes).)
export const UNFOLD_MISFIT = "asked for other folders (--unfold) than the picture held";
