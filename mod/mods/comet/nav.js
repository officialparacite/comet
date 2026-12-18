// Comet's monitor, folders and life (the redesign's part M2; contract.md, "Added by the lead (Dec 9 2026,
// ~17:05)" and "~17:20"; DESIGN.md §3, §8, §9): where the monitor is and how long it lives.
// - The folder shown: a click, l or Enter on a folder enters it (the map lays out that folder alone, nested from
//   there: layout.js's root); h goes up one, g s back to the space's folder, a part of the path in the top bar
//   goes there. Every folder on the way to the one shown is named with `next --unfold PATH` on every call
//   (comet-core keeps nothing between calls and ignores a PATH it doesn't fold), and so are the folders it folds
//   inside it that the nesting shows as boxes (see wantDeep), a level at a time.
// - The nesting: < and > (and the corner control), from 1 up to as deep as the deepest file below the folder
//   shown (the picture's space.depth, counted from the space's folder), 3 by default; at a home or / space
//   (space.depth null) from 1, a level more at a time while a level brings more folders.
// - Its life: comet-core open --space ID when the layout's copy starts showing a space (it stays open until it's
//   closed, whether or not anything asks for pictures), close on Q or the ✕; every answer written to shared
//   comet.open (RAM's icon). Leaving the layout (^b M, ← RAM) closes nothing. ((DOCK-2C) A pane opens the space picked
//   in its @ list as its loop starts; one showing nothing opens nothing.)
// - The eye (`.`, beside the nesting control; contract.md ~20:20): off (the default), the nesting goes up to
//   space.depth and opens a fold only when every reason in its `why` is `deep`; on, up to space.depth_all, and
//   `ignored` and `git` folds may open too. `big`, `guarded`, `unreadable` and `unlisted` never open with the
//   nesting; at a home or / space, where every fold says `home`, the nesting opens a level at a time as before. The
//   40-file rule holds either way; a picture without `why` (an older comet-core) keeps the rule before it.
// - The place per space: shared comet.place.<space id> {folder, sel, nest, all (only while the eye is on)}, written
//   as it changes and as the copy ends, read as a copy starts (a folder gone: the space's folder); closing forgets
//   all but the nesting and the eye. ((TRACK-2Cb) Tree mode's place is what narrows the view, the pick, the search, the
//   kind chips and the comet count: every close forgets it, calmPlace.)
// - The pane form (props {dock}): a mod pane beside a terminal. Herdr never tells a mod pane its own pane, so whoever
//   docks records it in shared comet.panes {TOKEN: {pane, beside, point?}} under the props' dock token; a pane closes
//   itself (pane.close {pane}, never a bare pane.close: that closes the focused pane, which can be the owner's
//   terminal) only by its own ✕ (DOCK-2C: whatever closes a space's monitor elsewhere leaves the panes, showing nothing).
// - (PS, contract.md Dec 10 ~16:15; DOCK-2C, Dec 13) Which space: the layout shows the marked space (shared
//   comet.mark); a pane the one picked in its @ list (its record's point), else nothing: nothing picks it by itself (not
//   the space it sits in, not the mark, not its props; the owner: "I should explicitly choose what space I want to
//   see"). A space no view shows any more is closed in the engine by the copy that stopped showing it (comet-core keeps
//   an opened space open until close: its 25 s rule closes only a space asked by next alone).
// No element is built here: draw.js draws, main.js wires the parts.
import { shared, setShared, run, spaces, panes, focused, props, window as hostWindow } from "herdr";
import { core, coreEnd, hostWords, trouble } from "./engine.js";
import { shown } from "./words.js";
// ((B2-X) A path helper kept from layout.js, deleted with boxes mode; (B2-Xb) depthOf and under went with the nesting.)
// A path's folders from the top, itself last: "src/net" gives ["src", "src/net"] ("" none).
export const prefixes = p => { const parts = String(p ?? "").split("/").filter(Boolean); return parts.map((_, i) => parts.slice(0, i + 1).join("/")); };
import { BOX_BUDGET, FOLDER_BUDGET, parentOf, baseName, tilde } from "./look.js";
import { MAC, MAC_NAME, MAC_SPACE, isMac, trackArgs, trackList, noMac } from "./tabs.js";

export const OPEN = "comet.open", MARK = "comet.mark", PANES = "comet.panes", BACK = "comet.back";
// ((CAP-2C) Shared comet.note {pane, text, at}: what the one-pane cap closed at a dock (Nav capTo), for the new pane
// PANE's hint line (the layout's copy ends at its switch back, so it can't say it); that pane's copy says it once and
// clears it (Nav takeNote).)
export const PANE_NOTE = "comet.note";
// (B1) The mark (contract.md, Dec 10 ~03:45): shared comet.mark {space, at} or null, the one space comet shows, in its
// layout and in every pane; whoever moves it closes the old space (unless it's watched all the time), opens the new
// one, then writes it. Its space's id, or null.
// (A2b) Shared comet.track (contract.md, Dec 10 ~05:45): {space, terminal, label, at}, the terminal comet tracks (RAM's
// drag of a HEAP row onto its comet button); a space and a terminal, else none (the label, else the terminal), as RAM
// reads it.
export const TRACK = "comet.track";
export const trackOf = (v = shared(TRACK)) => v && typeof v === "object" && typeof v.space === "string" && v.space && typeof v.terminal === "string" && v.terminal
  ? { space: v.space, terminal: v.terminal, label: typeof v.label === "string" && v.label ? v.label : v.terminal, at: Number.isFinite(Number(v.at)) ? Number(v.at) : 0 } : null;
export const markOf = () => { const v = shared(MARK); return v && typeof v === "object" && typeof v.space === "string" && v.space ? v.space : null; };
// ((FIX-2Cr, item 4) When comet.track V was last let go: its `at`, or a later `again` (the same terminal let go on a pane again:
// main.js heapUp keeps its `at`).)
export const trackSince = (v = shared(TRACK)) => Math.max(Number(v?.at) || 0, Number(v?.again) || 0);
// (PS) The space pane PANE sits in (its tab's, by Herdr's panes() and spaces()), or null while Herdr doesn't list it.
// ((DOCK-2C) Only a cue now: the @ list's words name it; what a pane shows is paneShows().)
export const sitsIn = pane => {
  const info = pane ? (panes() ?? []).find(p => p.pane === pane) : null;
  return info ? (spaces() ?? []).find(s => (s.tabs ?? []).some(t => t.id === info.tab))?.id ?? null : null;
};
// ((PS, DOCK-2C) The space a pane with record R shows: the one picked in its @ list (R.point), else none. A pane docked
// shows nothing until a space is picked there; an older record's `space` (where it was docked) is no pick.) ((DOCK-2C2,
// the review's finding 3) Nor is the point of an older record left `closed` (its ✕, Q, Clear or Close every comet before
// DOCK-2C kept the point beside it): that pane shows nothing until a space is picked in it again.)
export function paneShows(r) {
  return r && typeof r === "object" && r.closed !== true && typeof r.point === "string" && r.point ? r.point : null;
}
// ((DOCK-2C) Record R showing nothing: its point dropped.)
export const unpointed = r => { const n = { ...r }; delete n.point; return n; };
// A space's monitor closed while the mark still names it is opened again this much later: a move of the mark closes
// the old space before it writes the new mark, and the copy follows the mark instead.
export const REOPEN_WAIT = 1500;

// ---------------------------------------------------------------- (TRACK-2C) closing ends what a view watched
// (The owner, Dec 16 2026: "closing init does not forget the last terminal I was monitoring so it opens automatically the
// last tab I was watching on init even after closing and reopening it", Init being comet's Whole Mac (tabs.js MAC_NAME);
// then "also I close a tab and open it again, it does not resume from whichever process I was previously watching. That's
// just bad design. That kinda of behavior is not there anywhere. Why would anyone assume it does that." The lead read the
// two together as: resuming is the bad design.) Any close of a comet view forgets what it watched: the tracked terminal it
// showed (comet.track), the layout's marked space (comet.mark) and ((TRACK-2Cc) for Init the terminals comet-core records
// there (macForget, below)), so the next view opens showing no space and tracking nothing until he picks.
// How each close is told, as Herdr v0.1.21 runs them (window.rs switch_layout -> drop_layout_copies -> runtime.close before
// load_layout; close_mods_now at a quit; watch.rs reload swaps the object with no close()):
// - the layout's ✕ or Q, a pane's ✕ or Q: comet's own (Nav close, closePane): forgets there;
// - Close every comet: RAM's (it clears both already);
// - Herdr closing a pane, its tab or its space, a cap's close: that pane's copy's close() (main.js close: forgetShown), a
//   pane's copy never ends at a layout switch; comet's own move of a pane (Dock where?) isn't a close (MOVING);
// - quitting Herdr: every copy's close(), which can't tell it from a switch (the layout's) or from its pane's close (a
//   pane's); the next start is told instead: the first comet copy in a window's new VM finds no FRESH_KEY on globalThis
//   (one VM a window, kept through a hot reload, new at each start) and forgets every value written before the VM began
//   (VM_KEY: the first of comet's or RAM's modules to load stamps it), freshForget; RAM's first copy forgets the mark and
//   the track by the same rule under its own key (RAM's comet.js cometFresh);
// - going back to RAM (q, ←, the back command) and coming back, or any layout switch: the layout's copy ends as at a
//   quit, and SWITCH_KEEPS says what that end does.
// SWITCH_KEEPS: the layout's copy ending at a layout switch keeps the mark and the track (the lead's suggested answer to
// him, Dec 16 ~04:36, not answered yet: a switch, not a close). The one place to change it: false forgets them there too
// ((TRACK-2Cc, REV-TRACK-2C's Low 9) and ends it as a close does: comet-core asked to stop recording the space by the rule
// a pane's end uses (Nav mayLetGo: not watched all the time, no other view showing it), and on Init its terminals stopped).
// ((TRACK-2Cb; the lead's call on TRACK-2C's choices, Dec 16 2026: "a close or a fresh start also clears what narrows the
// view, the search, the pick and the kind chips (everything that narrows goes with what comet watched)"; the place stays)
// Every close above (and RAM's Clear and Close every comet, which RAM's comet.js calmPlaces does the same for) also
// forgets what narrows the view of its space, kept in the space's place (comet.place.<id>, NARROWS: the pick, the search,
// the kind chips, the comet count): calmPlace, the rest of the place as it was; a fresh start forgets it for every space.
// A view whose space is closed under it (moved to no space: main.js follow) writes none of it back; the layout's copy
// ending at a switch writes its own as it was drawn (main.js close), whatever another view's close forgot meanwhile, and
// ((FIX-2Cx5, item 1) so does its follow to another space while no comet pane shows it, unless RAM's Clear calmed the place under
// it: Nav clearedUnder; ((FIX-2Cx6, item 1) forced only on a bare place, as a pane's end leaves it: placeBare). ((FIX-2Cx6, item 2)
// Its end at a switch writes nothing over such a Clear either (main.js close: clearedUnder).)
export const SWITCH_KEEPS = true;
// (TEST-ONLY: SWITCH_KEEPS taken as V for a check of a switch that forgets (track2c.mjs 13: flipping it is safe); null:
// SWITCH_KEEPS. A new world (forgetSeen) sets it back.)
let switchFor = null;
export const switchKeeps = () => switchFor ?? SWITCH_KEEPS;
export const keepSwitch = v => { switchFor = typeof v === "boolean" ? v : null; };
export const VM_KEY = "comet.vm", FRESH_KEY = "comet.fresh";
globalThis[VM_KEY] ??= { at: Date.now() };
/** When this window's VM began for comet (VM_KEY's stamp, ms). */
export const vmAt = () => { const v = globalThis[VM_KEY]; return v && Number.isFinite(Number(v.at)) ? Number(v.at) : (globalThis[VM_KEY] = { at: Date.now() }).at; };
/** Whether shared value V ({at, ...}) was written before this VM began: no `at`, or an older one. */
export const leftOver = v => Boolean(v) && typeof v === "object" && !(Number(v.at) >= vmAt());
/** ((TRACK-2Cb) What of a space's place narrows its view (nav.js place's `sel`, filter.js place's `find`, `kinds`, `count`). */
export const NARROWS = Object.freeze(["sel", "find", "kinds", "count"]);
/** Place P without what narrows (its pick null), the rest as it was; P itself when nothing of it narrows. */
export function calmed(p) {
  if (!p || typeof p !== "object" || Array.isArray(p) || !NARROWS.some(k => p[k] !== undefined && p[k] !== null)) return p ?? null;
  const c = { ...p };
  for (const k of NARROWS) delete c[k];
  c.sel = null;
  return c;
}
/** ((TRACK-2Cb) Space ID's place, what narrows its view forgotten (calmed): written only when it holds some of it. */
export function calmPlace(id) {
  if (typeof id !== "string" || !id) return;
  const k = placeKey(id), p = shared(k), c = calmed(p);
  if (c !== (p ?? null)) setShared(k, c);
}
// ((FIX-2Cx4, item 2; the lead's call: make it consistent, the layout back as he left it; REV-FIX-2Cx3's Low 2) RAM's Clear and Close
// every comet stamp each place they calm (RAM's comet.js calmPlaces: CALMED, the time), whatever it held; a view's own write of its
// place (Nav save) drops the stamp. His own clear in a pane (the search, the kind chips, the pick and the comet count cleared by hand)
// leaves a place as plain as a Clear's, so the voids below took it for one: the layout back drew his narrowing as he left it when that
// pane alone took the place, and plain once a second copy had (another pane, or the pane back from its @ list: the review's probe
// 38x). comet's own closes calm only places no kept narrowing names (the layout shows that space, or a pane's end found none:
// calmEnded), so they stamp nothing.
export const CALMED = "calmed";
// ((FIX-2Cx5, item 1) Place P's CALMED stamp, else null.)
const calmOf = p => p && typeof p === "object" && !Array.isArray(p) && p[CALMED] ? p[CALMED] : null;
// ((FIX-2Cx6, item 5; REV-FIX-2Cx4's Nit 6, its probe w2d) The last Clear's stamp, which a view's own write carries on (LAST_CLEAR:
// Nav save). A view's write drops CALMED (the voids, calmEnded and placeBare read a place no view wrote since the Clear), and with it
// went the only trace of the Clear that a layout copy hidden through it could read: window A searched "sleep" after RAM's Clear of
// rift, window B's late follow then found no stamp and kept its old track for rift, and the layout back tracked "&3 sleep 10" again.
// Only Nav restore and clearedUnder read it (clearOf: CALMED, else LAST_CLEAR).
export const LAST_CLEAR = "lastClear";
const clearOf = p => calmOf(p) ?? (p && typeof p === "object" && !Array.isArray(p) && p[LAST_CLEAR] ? p[LAST_CLEAR] : null);
// ((FIX-2Cx7, item 2; REV-FIX-2Cx6's Low 2, its trial vw2e) A pane's end marks the place it calms (ENDED, the time: calmEnded), and a
// view's own write drops the mark (Nav save writes the place afresh), so placeBare tells a place a pane's end left bare, the case the
// layout's forced save is for, from one his own clear left bare in another of his layout's windows: forced there too, window B's
// older "sleep" went over his clear in window A at RAM's next move, and A came back with B's search (the review's probe w2e). Not over a
// Clear's stamp (CALMED): the force never goes over a Clear.
export const ENDED = "ended";
function endMark(id) {
  const k = placeKey(id), p = shared(k);
  if (calmOf(p)) return;
  setShared(k, { ...(p && typeof p === "object" && !Array.isArray(p) ? p : { sel: null }), [ENDED]: Date.now() });
}
/** ((FIX-2Cx6, item 1; REV-FIX-2Cx4's Lows 1 and 2) Whether space ID's place is bare, as a pane's end leaves it: nothing in it narrows
 * the view and no Clear's stamp (main.js follow forces the layout's save only then). ((FIX-2Cx7, item 2) And a pane's end marked it
 * (ENDED): his own clear leaves a place as bare, unmarked. */
export const placeBare = id => { const p = shared(placeKey(id)); return calmed(p) === (p ?? null) && !calmOf(p) && Boolean(p?.[ENDED]); };
// ((FIX-2Cq, REV-FIX-2Cl's Low 2; the lead's call, Dec 17 2026: the same rule as Init's terminals) A pane's end (Herdr closing
// it, its tab or its space, a cap's close; its ✕ or Q) forgot the tracked terminal and calmed its space's place whatever else
// showed the space, so in R6's steps on rift (the layout tracking T1, ← RAM, his docked pane on rift closed) the layout came
// back without its tracking chip and its narrowing (the review's probe Q3). Now a view's end forgets comet.track only when no
// live view and no layout kept by a switch shows that space with that track, as Init's round spares what a live or kept view
// of Init records. The layout's view of the marked space: shared comet.layout {space, mark, track, narrows?, at}, written by
// the layout's copy as it draws the marked space (main.js render: layoutDrew; TRACK: {terminal, at} of the comet.track it
// shows, or null) and again as it ends at a switch, with what narrowed it as its end writes its place (main.js close:
// layoutLeft; NARROWS). It counts while comet.mark names SPACE with the stamp MARK (FIX-2Cl's stamp rule): the mark moved, or
// cleared (the layout's Q, a tab's ✕, RAM's Clear, Close every comet, which clear it first), or moved onto the space after
// the layout's copy ended (RAM's mark, no layout copy drawing the space under it), and it's no view of the layout's. A view's
// end then keeps the track when the layout's view shows that same track (Nav forgetEnded), and puts the kept layout's own
// narrowing back into the place instead of calming it (calmEnded; a live layout keeps its own in memory and writes it as it
// switches away, so its place is calmed as before). His untrack (the chip's ✕, RAM's untrack) still ends it everywhere, and a
// track begun after the layout's copy ended (a drop on the pane, on RAM's icon) is the pane's: it goes with the pane.
// ((FIX-2Cx4, item 4; REV-FIX-2Cx3's Nit 5) The mark's stamp no longer counts (FXQ-13): the view counts while comet.mark names its
// space. Since FIX-2Cx's item 5 the narrowing was read by the space alone (layoutKept) and RAM's moves clear comet.track as the mark
// leaves its space, so the stamp decided only a pane's end between two of comet's own moves (to Init and back, comet.track kept)
// made with no frame of the layout's between: there it forgot the layout's track, while the same moves with a frame between kept it
// (the review's probe 38q). The track's own stamp (trackIs) still has to match.)
export const LAYOUT_VIEW = "comet.layout";
const trackIs = (r, t) => Boolean(r && t) && typeof r.terminal === "string" && r.terminal === t.terminal && Number(r.at) === Number(t.at);
/** ((FIX-2Cq) The layout's view of space ID (the marked space, by default) as comet.layout keeps it, while comet.mark names ID
 * ((FIX-2Cx4, item 4) under any stamp); else null. */
export function layoutView(id = markOf()) {
  const v = shared(LAYOUT_VIEW);
  if (!v || typeof v !== "object" || Array.isArray(v) || typeof id !== "string" || !id || v.space !== id || markOf() !== id) return null;
  return v;
}
/** ((FIX-2Cq) Whether the layout's view of space ID, live or kept through a switch, shows the tracked terminal T. */
export const layoutShows = (id, t) => { const r = layoutView(id); return Boolean(r && t && t.space === id && trackIs(r.track, t)); };
/** ((FIX-2Cq) The record of the layout's view that copy M draws now: {space, mark, track}, or null when it shows no marked space. */
export function layoutNow(m) {
  const s = m?.space, id = markOf();
  if (m?.form === "pane" || !s || s.missing || !id || s.id !== id) return null;
  const t = trackOf();
  return { space: id, mark: Number(shared(MARK)?.at) || 0, track: t && t.space === id ? { terminal: t.terminal, at: t.at } : null };
}
const sameView = (a, b) => Boolean(a && b) && a.space === b.space && Number(a.mark) === Number(b.mark) && JSON.stringify(a.track ?? null) === JSON.stringify(b.track ?? null);
/** ((FIX-2Cq) The layout's copy M drew REC (layoutNow, from its render): comet.layout written when it differs, without narrows (a
 * live view keeps its own). */
export function layoutDrew(m, rec) {
  if (!rec || m?.closed || !sameView(layoutNow(m), rec)) return;
  const v = shared(LAYOUT_VIEW);
  if (sameView(v, rec) && !v.narrows) return;
  setShared(LAYOUT_VIEW, { ...rec, at: Date.now() });
}
/** ((FIX-2Cq) The layout's copy M ending at a switch (SWITCH_KEEPS): its view kept, comet.layout as it last drew it with what
 * narrowed it, PLACE as its end writes it (Nav place). Nothing when it never drew the marked space under this mark. */
export function layoutLeft(m, rec, place) {
  if (!rec || !sameView(layoutNow(m), rec)) return;
  const p = place && typeof place === "object" ? place : {}, narrows = { sel: typeof p.sel === "string" && p.sel ? p.sel : null };
  for (const k of NARROWS) if (k !== "sel" && p[k] !== undefined && p[k] !== null) narrows[k] = p[k];
  setShared(LAYOUT_VIEW, { ...rec, narrows, at: Date.now() });
}
// ((FIX-2Cx, item 5 (b); the review's trial try-kp.diff; the lead's call, as DESIGN.md:417 and RAM's Show tip, "as you left it")
// The layout's kept narrowing goes back at a pane's end across RAM's moves of the mark too, not across RAM's Clear. RAM's moves
// keep a place (only a clear calms it), so with no pane the layout back drew its narrowing as he left it, while a pane docked on
// the space and closed meanwhile calmed the place, comet.layout no longer counting under the mark's new stamp (FXQ-13's
// asymmetry: the review's B1 and B1n). The stamp can't tell a move from a clear, and RAM's Clear (comet.js calmPlaces) leaves
// comet.layout as it is: so a pane's end reads the record by its space alone (layoutKept), and a copy taking a space's place drops
// the record's narrows when the place no longer holds them, which a Clear or a close calmed (layoutVoid).)
/** ((FIX-2Cx, item 5 (b)) The layout's kept narrowing of space ID (comet.layout with narrows, for ID), whatever the mark's stamp. */
export function layoutKept(id) {
  const v = shared(LAYOUT_VIEW);
  return v && typeof v === "object" && !Array.isArray(v) && v.space === id && v.narrows && typeof v.narrows === "object" ? v : null;
}
/** ((FIX-2Cx, item 5 (b)) A copy taking space ID's place (its start, its follow): the layout's kept narrowing of ID dropped from
 * comet.layout when ID's place no longer holds it (RAM's Clear, a close: they calm the place, and comet.layout is theirs to leave).
 * ((FIX-2Cx3, item 3; the lead's call: the layout comes back as he left it; REV-FIX-2Cx's issue 3) Only when the place is calmed
 * (it holds no narrowing): a pane's own search there, taken by a second copy (another pane, or the pane back from its @ list), made
 * a place that differs too, and the layout back drew plain (the review's probe 91). ((FIX-2Cx4, item 2) And calmed by RAM's Clear or
 * Close every comet (its CALMED stamp), not by his own clear in a view. */
export function layoutVoid(id) {
  const v = layoutKept(id);
  if (!v) return;
  const p = shared(placeKey(id)) ?? {};
  if (calmed(p) !== p || !p[CALMED] || NARROWS.every(k => JSON.stringify(p?.[k] ?? null) === JSON.stringify(v.narrows[k] ?? null))) return;
  const n = { ...v };
  delete n.narrows;
  setShared(LAYOUT_VIEW, n);
}
/** ((FIX-2Cq) A pane's view of space ID ended: what narrowed it forgotten (calmPlace), but while the layout's view of ID is kept
 * through a switch (comet.layout with its narrows) its own narrowing put back, so the layout back shows it as he left it; ((FIX-2Cx,
 * item 5 (b)) the record read by its space alone (layoutKept), across RAM's moves of the mark; ((c)) or the layout's kept
 * narrowing of a space it followed the mark away from (comet.left: leftOf). ((FIX-2Cx4, item 4) By the space alone, the layout's
 * view not read first: under any stamp, a record of the space with no narrowing (the layout drew it live, followed the mark away
 * and ended before it drew the new space) hid the narrowing comet.left kept for it, and the layout back drew plain (38q3).)
 * ((FIX-2Cx6, item 3 (a); the lead's call: while a comet pane is open on a space every view of it shows the one shared narrowing,
 * the pane's, and nothing a view does as it leaves changes what an open pane shows) Nothing at all while another comet pane than
 * TOKEN's shows ID (panesOn): the place keeps the narrowing the views share. The living layout on rift narrowed, P and Q docked
 * there drawing it, Herdr closed Q: Q's end calmed the place while P went on drawing rg, and the layout back after RAM's move away
 * and back drew plain (the review's probe a2m). */
export function calmEnded(id, token = null) {
  if (panesOn(id, token)) return;
  const r = layoutKept(id) ?? leftOf(id);
  // ((FIX-2Cx5, item 3; the lead's rule: RAM's Clear leaves the space plain) Nothing put back into a place RAM's Clear or Close every
  // comet stamped: the layout keeps a narrowing only while no Clear came under it (its end at a switch writes the place, dropping a
  // stamp; its follow keeps nothing over a Clear it never drew: main.js), so a stamp beside a kept narrowing is a Clear's after it.
  // Herdr closing a pane within a frame of RAM's Clear of its space (the pane not drawn since, so it still showed the space) wrote
  // the layout's kept narrowing back over the Clear, and the layout back drew rg (FIX-2Cx4's probe c).)
  if (!r?.narrows || typeof r.narrows !== "object" || calmOf(shared(placeKey(id)))) { calmPlace(id); endMark(id); return; }
  // ((FIX-2Cx7, item 2) A pane's end's mark (ENDED) goes with the narrowing put back: the place isn't bare any more.)
  const k = placeKey(id), p = shared(k), next = p && typeof p === "object" && !Array.isArray(p) ? { ...p } : {};
  for (const n of NARROWS) delete next[n];
  delete next[ENDED];
  Object.assign(next, r.narrows);
  if (JSON.stringify(next) !== JSON.stringify(p ?? null)) setShared(k, next);
}
// ((FIX-2Cx, item 5 (c); the lead's call, as DESIGN.md:417 and RAM's Show tip, "as you left it"; Q5 put to him) The layout's
// narrowing of each space it followed the mark away from, kept per space beside that space's shared place: shared comet.left {at,
// spaces: {<id>: {narrows: {sel, find, kinds, count}, track: the comet.track it drew there, or null, at}}}. comet.layout is one
// record, the marked space's: once the living layout drew another space it was that space's, so a pane closing on the space left
// behind calmed that place (calmEnded), and the layout back drew it plain (the review's probe 90 "live"). Written as the layout's
// copy follows the mark off a space (main.js follow: layoutWent); read at a pane's end there (calmEnded), as comet.layout is for
// a layout kept through a switch, so the place keeps it; taken as the layout's copy comes to that space (its start, its follow:
// leftBack), its narrowing the place's then, and its track put into comet.track when the living layout follows the mark back,
// nothing is tracked and no pane holds that space's place (a pane open there shares one narrowing with the layout until round 3's
// per-tab presets; the track lives with the layout's copy: after ← RAM only its narrowing comes back, as RAM's moves leave a
// place). A record goes when the place no longer holds its narrowing as a copy takes that place (leftVoid: RAM's Clear and Close
// every comet calm it), with Herdr's close of its space (only spaces Herdr lists are kept, and Init), and at a quit
// (freshForget); its track goes with his untrack on a comet copy (the chip's ✕: leftUntrack) and when the living layout follows
// the mark to no space (the layout's Q or ✕, RAM's Clear: leftClosed). The track is FIX-2Cq's rule (the layout's track kept
// through a switch) taken across the mark's moves, because Q5 names "tracking": what changes back if he says "start fresh".
export const LEFT = "comet.left";
const leftSpaces = (v = shared(LEFT)) => v && typeof v === "object" && !Array.isArray(v) && v.spaces && typeof v.spaces === "object" && !Array.isArray(v.spaces) ? v.spaces : {};
const leftListed = id => isMac(id) || (spaces() ?? []).some(x => x?.id === id);
// (comet.left as ALL leaves it: only records of spaces Herdr lists (and Init), none at all as null.)
function leftWrite(all) {
  const kept = Object.fromEntries(Object.entries(all).filter(([id, r]) => r && typeof r === "object" && leftListed(id)));
  const next = Object.keys(kept).length ? { at: Date.now(), spaces: kept } : null;
  if (JSON.stringify(leftSpaces()) !== JSON.stringify(kept) || (next === null) !== (shared(LEFT) == null)) setShared(LEFT, next);
}
/** ((FIX-2Cx, item 5 (c)) The layout's kept narrowing of space ID, a space it followed the mark away from (comet.left), or null. */
export function leftOf(id) {
  const r = typeof id === "string" && id ? leftSpaces()[id] : null;
  return r && typeof r === "object" && r.narrows && typeof r.narrows === "object" && leftListed(id) ? r : null;
}
/** ((FIX-2Cx, item 5 (c)) The layout's copy following the mark off space ID: what narrowed its view there (PLACE, Nav place) and
 * the comet.track it drew there (TRACK, or null) kept for ID. */
export function layoutWent(id, place, track) {
  if (typeof id !== "string" || !id) return;
  const p = place && typeof place === "object" ? place : {}, narrows = { sel: typeof p.sel === "string" && p.sel ? p.sel : null };
  for (const k of NARROWS.filter(x => x !== "sel")) if (p[k] !== undefined && p[k] !== null) narrows[k] = p[k];
  const t = track && typeof track === "object" && track.space === id && typeof track.terminal === "string" && track.terminal ? { ...track } : null;
  leftWrite({ ...leftSpaces(), [id]: { narrows, track: t, at: Date.now() } });
}
/** ((FIX-2Cx, item 5 (c)) A copy taking space ID's place (its start, its follow): the layout's kept narrowing of ID dropped when ID's
 * place no longer holds it (RAM's Clear, Close every comet: they calm the place and leave comet.left as it is), or ID is gone.
 * ((FIX-2Cx3, item 3) Only a calmed place, as layoutVoid; ((FIX-2Cx4, item 2) one RAM's Clear or Close every comet stamped. */
export function leftVoid(id) {
  const all = leftSpaces();
  if (typeof id !== "string" || !id || all[id] === undefined) return;
  const r = leftOf(id), p = shared(placeKey(id)) ?? {};
  if (r && (calmed(p) !== p || !p[CALMED] || NARROWS.every(k => JSON.stringify(p?.[k] ?? null) === JSON.stringify(r.narrows[k] ?? null)))) return;
  const n = { ...all };
  delete n[id];
  leftWrite(n);
}
/** ((FIX-2Cx, item 5 (c)) The layout's copy coming to space ID, after leftVoid: its kept record of ID taken (its narrowing is the
 * place's then, or leftVoid dropped it), and with TRACKED (the living layout following the mark back) its track put into
 * comet.track when nothing is tracked and no comet pane other than TOKEN's holds ID's place (one narrowing while a pane is open). */
export function leftBack(id, { tracked = false, token = null } = {}) {
  const all = leftSpaces(), r = leftOf(id);
  if (all[id] === undefined) return;
  const n = { ...all };
  delete n[id];
  leftWrite(n);
  if (!r || panesOn(id, token)) return;
  if (tracked && r.track && !trackOf()) setShared(TRACK, r.track);
}
/** ((FIX-2Cx, item 5 (c)) His untrack of track T (the chip's ✕ on a comet copy): the layout's kept track of T's space goes too.
 * ((FIX-2Cx3, item 1; REV-FIX-2Cx's issue 1) Whatever terminal it names: a pane there may have tracked another since, and his
 * untrack of that one left the layout's own, which the layout following the mark back tracked again (the review's probe 90). */
export function leftUntrack(t) {
  const r = t ? leftOf(t.space) : null;
  if (!r?.track) return;
  leftWrite({ ...leftSpaces(), [t.space]: { ...r, track: null } });
}
/** ((FIX-2Cx, item 5 (c)) The living layout following the mark to no space (its Q or ✕, RAM's Clear or Close every comet): every
 * kept track goes (a close ends what the view watched); the narrowing stays as each space's place keeps it. */
export function leftClosed() {
  const all = leftSpaces();
  if (!Object.values(all).some(r => r?.track)) return;
  leftWrite(Object.fromEntries(Object.entries(all).map(([id, r]) => [id, { ...r, track: null }])));
}
// ((FIX-2Cx7, item 1; REV-FIX-2Cx6's Low 1, its trial vend) The comet panes whose copy's close() has begun as a pane's end (main.js
// close: not its own move), pane id: when, in module scope, which every copy of the mod in a window shares (as FIRST_SEEN). Herdr
// lists a closing pane until its copy's close() has run, and its sync ends every copy whose slot went in one pass before it
// publishes its new list (v0.1.21 window.rs sync: remove_copy for each gone slot, publish_model after), so two comet panes on one
// space ended in one pass (their tab or window closed with both) each found the other still listed: neither calmed the place, a
// pane docked there next opened with their search on (the review's probe tc), and the layout back after RAM's moves drew theirs
// instead of his kept narrowing (tcl); on Init neither turned off the terminals Init records nor closed Init in comet-core (tci).
// Such a pane shows no space to panesOn, macPanes and othersShow for ENDING_MS (Herdr gives a close() 250 ms); forgetSeen clears it
// for a new world.) ((FIX-2Cx8, item 2) Nor until then once a copy has started in it (Nav which()).)
const ENDING = new Map();
export const ENDING_MS = 1000;
/** ((FIX-2Cx7, item 1) Pane PANE's copy began its close() as the pane's end (main.js close). */
export function paneEnding(pane) {
  if (typeof pane !== "string" || !pane) return;
  const now = Date.now();
  for (const [p, at] of ENDING) if (!(Math.abs(now - at) < ENDING_MS)) ENDING.delete(p);
  ENDING.set(pane, now);
}
const endingNow = pane => ENDING.has(pane) && Math.abs(Date.now() - ENDING.get(pane)) < ENDING_MS;
/** ((FIX-2Cx, item 5 (c)) Whether a comet pane other than TOKEN's shows space ID (comet.panes points it there, Herdr lists it).
 * ((FIX-2Cx7, item 1) Not one whose copy's close() has begun (ENDING). */
export function panesOn(id, token = null) {
  if (typeof id !== "string" || !id) return false;
  const all = new Set((panes() ?? []).map(p => p?.pane));
  return Object.entries(record()).some(([t, r]) => t !== token && r && typeof r === "object" && all.has(r.pane) && !endingNow(r.pane) && paneShows(r) === id);
}
// ((TRACK-2Cc, REV-TRACK-2C's High) Closing Init forgets the terminals it records. Init (Whole Mac) records the terminals
// dropped on it in comet-core (track --space mac --terminal T on), not in comet.track: serve keeps them in track.json, and
// closing the space (close --space mac) or restarting serve leaves them, so Init opened again recorded the last terminal at
// once. Every close of a view showing Init (the layout's ✕ or Q and Init's tab ✕: Nav close, stopSpace; a pane's ✕ or Q:
// closePane; Herdr or the cap closing a pane on it: main.js close; RAM's Close every comet and its Clear of the mark on it:
// RAM's comet.js initForget; a quit, told at the next start: closeLeft; the mark moved off it with no other view showing
// it: markSpace; ((TRACK-2Ce) a docked pane on it picked onto another space (its @ list, its tab) with no other view
// showing it: main.js follow;) the layout's end at a switch when SWITCH_KEEPS is false) has comet-core stop recording each terminal Init
// records, whatever else shows Init (one list, as one comet.track), so Init opens again recording nothing until a terminal
// is dropped on it. comet-core's track has no "all off": each terminal is turned off as Init's list names it.
// ((TRACK-2Ce) And each of them that leaves no view on Init closes it in comet-core too (Herdr closing a pane on it as well:
// main.js close), so Init opened again is empty: its drop outline.) ((TRACK-2Cf) Every one of them but for an Init watched
// all the time, which keeps its terminals (MAC_KEPT, below).)
// Shared comet.mac {at}: what Init records changed at AT (macForget; a view's drop or row click recording a terminal there,
// or its ✕ stopping one: main.js macTrack, macStop); every other view showing Init asks comet-core again which it records
// (main.js render), so a terminal stopped elsewhere shows ended there too, and one recorded elsewhere isn't shown ended.
export const MAC_CHANGED = "comet.mac";
// ((FIX-2Cc) comet.mac {at, terms}: TERMS the terminals Init records as comet last knew them (comet-core's last list to any
// view: main.js macAsk, macTrack, macStop; a terminal asked on added as it's asked; none once a close asked them all off:
// macOff), so a view of Init ending knows every one without asking comet-core first (main.js close). Only AT is a change
// the other views ask again on.)
/** ((FIX-2Cc) The terminals comet.mac lists (none: []). */
export const macTermsShared = () => { const t = shared(MAC_CHANGED)?.terms; return Array.isArray(t) ? t.filter(x => typeof x === "string" && x) : []; };
/** ((FIX-2Cc) comet.mac's terminals written as LIST, its stamp new when STAMP (a change: the other views ask again), else
 * as it was (and nothing written when they're the same). Its stamp. ((FIX-2Ch) Its other fields (FORGET) kept.) */
export function macShare(list, stamp = false) {
  const v = shared(MAC_CHANGED), terms = [...new Set((Array.isArray(list) ? list : []).filter(t => typeof t === "string" && t))];
  const at = stamp ? macStamp(v) : Number(v?.at) || 0;
  if (stamp || JSON.stringify(Array.isArray(v?.terms) ? v.terms : null) !== JSON.stringify(terms)) setShared(MAC_CHANGED, { ...macRest(v), at, terms });
  return at;
}
// (comet.mac V's fields but AT and TERMS, as they are.)
const macRest = v => { if (!v || typeof v !== "object" || Array.isArray(v)) return {}; const o = { ...v }; delete o.at; delete o.terms; return o; };
// ((FIX-2Cl, REV-FIX-2Cj's issue 3) A new stamp for a write of comet.mac V (its `at`, a new mark's `at`): the clock, but strictly
// after every stamp V carries (its own, its mark's), so no two writes' stamps are read as one. The views compare `at` for
// equality (main.js render: macSeenAt), so a view that wrote or saw the first of two writes in one millisecond never asked
// again and kept a stopped terminal's program drawn at work; a round tells its mark by its `at` (forgetPatch, forgetDone,
// main.js macGated), and a mark written in the same millisecond as the one before it was taken for it.)
const macStamp = (v = shared(MAC_CHANGED)) => Math.max(Date.now(), (Number(v?.at) || 0) + 1, (Number(forgetIn(v)?.at) || 0) + 1);
/** ((FIX-2Cc, the lead's call) A view of Init ending (main.js close): comet-core asked to stop recording each terminal Init
 * records, those KNOWN (the list this view holds) and those comet.mac lists, every call sent unread (engine.js coreEnd)
 * and nothing awaited, then comet.mac stamped with none listed (the other views on Init ask again). The terminals asked
 * off. (macForget's list round, awaited in close(), ran past Herdr's 250 ms with a slow comet-core: cut, it left the
 * terminals only Init's list named recorded, and comet.mac unstamped.) ((FIX-2Ch) And comet.mac marked for Init's round
 * (FORGET, below), whatever this view knew: one that knew none (a pane never drawn, comet.mac without a list after a hot
 * reload over c50b7a8d) asked nothing off, and Init opened again showed the terminal still recorded.) ((FIX-2Cn) Each
 * but those OTHERS (macOthers: what the other views of Init record) names, comet.mac then listing those it spared.) */
export function macOff(known = null, others = new Set()) {
  // ((FIX-2Cn) Only what no other view of Init records (macOthers): another pane on Init records every terminal, so nothing
  // ends, and no mark is left (nothing for a round to do).)
  if (others === ALL) return [];
  const all = [...new Set([...(Array.isArray(known) ? known : []), ...macTermsShared()].filter(t => typeof t === "string" && t))];
  const spared = others instanceof Set ? others : new Set(), off = all.filter(t => !spared.has(t));
  for (const t of off) { const a = trackArgs(t, false); if (a) coreEnd(a); }
  const now = macStamp();
  setShared(MAC_CHANGED, { ...macRest(shared(MAC_CHANGED)), at: now, terms: all.filter(t => spared.has(t)), forget: { at: now, keep: [], ...macMarkKept() } });
  return off;
}
// ((FIX-2Cl, REV-FIX-2Cj's issue 1) The mark's stamp as a mark of Init's round is written (macOff, macForget): {mark: its
// `at`} while the mark names Init then (0 for a mark without one), else nothing. A layout switch (← RAM, q) ends the
// layout's copy and keeps the mark (SWITCH_KEEPS), so a mark that still names Init with that stamp when the round runs is the
// layout's view of Init kept through that end, which the round counts as a view of Init (Nav macUnshown); one written after
// the end (the mark moved onto Init since) is Init's next view, as is any mark at a new VM's start (freshForget: no stamp).)
const markNow = () => isMac(markOf()) ? Number(shared(MARK)?.at) || 0 : null;
function macMarkKept() { const s = markNow(); return s === null ? {} : { mark: s }; }
/** ((FIX-2Cl) Whether comet.mac's mark F was written while the mark named Init with the stamp it has now (macMarkKept). */
export const markKept = f => Boolean(f) && f.mark !== undefined && f.mark !== null && Number.isFinite(Number(f.mark)) && markNow() === Number(f.mark);
// ((FIX-2Cn; the lead, Dec 17 2026: "Of Init's terminals, the round turns off only those no live or kept view of Init
// records") What each view of Init records. A pane on Init (comet.panes points it at Init, Herdr lists it) shows Init's whole
// record (every view on Init asks again at comet.mac's stamp), so it records every terminal Init records (ALL). The layout's
// view records the terminals its list named as its copy last took it from comet-core on Init (comet.mac's `layout`: {mark,
// terms}, written as it changes: layoutHeld), kept through its end at a switch (SWITCH_KEEPS: the layout's view kept whole,
// comet-core going on recording what it records) while comet.mark still names Init with the stamp it had then (layoutTerms).
// A view of Init ending (macOff; a pane's ✕ and its pick of another space: macForget) turns off only the terminals no other
// view records (macOthers), and Init's round only those neither the layout's view records nor were asked on since the end.
// So in REV-FIX-2Cj's R6 (the layout on Init recording T4, ← RAM, T5 dropped on his docked pane P on Init, P closed) T4 goes
// on recording (npm's reads while he's on RAM drawn when he's back) and T5 stops; before, P's end turned T4 off too. A close
// that ends every view of Init (the layout's Q or its end when SWITCH_KEEPS is false, the mark cleared first; Init's tab ✕;
// the mark moved off Init with no pane on it: markSpace; RAM's Clear and Close every comet) spares nothing. (The rule is the
// lead's, not the owner's words; that a pane on Init records every terminal and that a view's end follows the rule too, not
// only the round, is this part's reading of it.)
// A mark on Init no layout copy drew Init under (RAM marked it while he was elsewhere) has no record: no layout view of Init,
// whatever its stamp (FIX-2Cl's markKept counted it); the layout coming is Init's next view.)
export const ALL = true;
/** ((FIX-2Cn) The terminals the layout's view of Init records (comet.mac V's `layout`), while comet.mark names Init with the
 * stamp its record has; else null (no layout view of Init under this mark: it moved onto Init since, a new VM's, none). */
export function layoutTerms(v = shared(MAC_CHANGED)) {
  const L = v && typeof v === "object" && !Array.isArray(v) ? v.layout : null, s = markNow();
  return s !== null && L && typeof L === "object" && Number(L.mark) === s && Array.isArray(L.terms) ? L.terms.filter(t => typeof t === "string" && t) : null;
}
/** ((FIX-2Cn) The layout's copy on Init took LIST from comet-core (main.js macHold): the layout's view's record under the
 * mark's stamp, written when it changed (unstamped: no other view needs to ask again). */
export function layoutHeld(list) {
  const s = markNow();
  if (s === null || !Array.isArray(list)) return;
  const v = shared(MAC_CHANGED), L = v && typeof v === "object" ? v.layout : null, terms = [...new Set(list.filter(t => typeof t === "string" && t))];
  if (L && Number(L.mark) === s && JSON.stringify(L.terms) === JSON.stringify(terms)) return;
  setShared(MAC_CHANGED, { ...(v && typeof v === "object" && !Array.isArray(v) ? v : {}), layout: { mark: s, terms } });
}
/** ((FIX-2Cn) The layout's copy on Init asked comet-core to record terminal T (main.js macTrack): in its record as it's asked,
 * as comet.mac lists it then (macShare), so a pane's end before the answer spares it. */
export function layoutAsked(t) {
  const s = markNow();
  if (s === null || typeof t !== "string" || !t) return;
  const had = layoutTerms();
  if (had?.includes(t)) return;
  const v = shared(MAC_CHANGED);
  setShared(MAC_CHANGED, { ...(v && typeof v === "object" && !Array.isArray(v) ? v : {}), layout: { mark: s, terms: [...(had ?? []), t] } });
}
/** ((FIX-2Cn) Terminal T stopped in Init by a view's ✕ (main.js macStop): stopped for every view of Init, the layout's kept
 * view too (out of its record), so a later drop of T on a pane records it for that pane alone. */
export function layoutDrop(t) {
  const v = shared(MAC_CHANGED), L = v && typeof v === "object" ? v.layout : null;
  if (!L || !Array.isArray(L.terms) || !L.terms.includes(t)) return;
  setShared(MAC_CHANGED, { ...v, layout: { ...L, terms: L.terms.filter(x => x !== t) } });
}
/** ((FIX-2Cn) The tokens of the comet panes on Init (comet.panes points them at Init, Herdr lists their pane) but TOKEN's.
 * ((FIX-2Cx7, item 1; REV-FIX-2Cx6's issue 8) Not one whose copy's close() has begun (ENDING). */
export function macPanes(token = null) {
  const all = new Set((panes() ?? []).map(p => p?.pane));
  return Object.entries(record()).filter(([t, r]) => t !== token && r && typeof r === "object" && all.has(r.pane) && !endingNow(r.pane) && isMac(paneShows(r))).map(([t]) => t);
}
/** ((FIX-2Cn) What the views of Init other than the pane of TOKEN record now: ALL with another pane on Init, else the
 * layout's view's terminals (none without one). */
export const macOthers = (token = null) => macPanes(token).length ? ALL : new Set(layoutTerms() ?? []);
/** ((FIX-2Cn) Whether a view of Init other than the pane of TOKEN holds its record now (Init closed in comet-core only when
 * none does): a pane on Init, or the layout's view (a record under the mark's stamp). */
export const macHeld = (token = null) => macPanes(token).length > 0 || layoutTerms() !== null;
/** ((FIX-2Cn, the lead's item 2) Whether the layout's view of Init was kept through the end comet.mac's mark F marks: the
 * mark named Init with the stamp it has now when F was written (markKept), and the layout has a record under it. A mark
 * moved onto Init after F (or one no layout copy drew Init under) is Init's next view: counted by no copy's round. */
export const keptView = f => markKept(f) && layoutTerms() !== null;
/** ((FIX-2Cn, item 2) Whether a view other than the round's own holds Init's record for the end mark F marks: the layout's
 * view kept through it (keptView), or a view that opened Init since (F's `opened`, read as comet.mac has it now: macOpened).
 * A view that came to Init after F's end (a pane docked or picked there, the layout on a mark moved onto Init since) is
 * Init's next view: it runs the round before it opens anything, and counts once it has opened Init. (A pane on Init at F's
 * end leaves no mark: it records every terminal, macOthers.) */
export function macShown(f) {
  const cur = forgetIn(shared(MAC_CHANGED)), g = f && cur && Number(cur.at) === Number(f.at) ? cur : f;
  return keptView(g) || Boolean(g?.opened);
}
/** ((FIX-2Cn, item 2) A view opened Init (Nav open): comet.mac's last end mark, done or not, says so (`opened`), so a round
 * of it still on its way in another copy, or a close a view owes (main.js loop), doesn't close Init under that view. */
export function macOpened() {
  const v = shared(MAC_CHANGED), f = forgetIn(v);
  if (f && !f.opened) setShared(MAC_CHANGED, { ...v, forget: { ...f, opened: Date.now() } });
}
// ((FIX-2Ch, REV-FIX-2Cc's issues 1 and 2; the lead's call: no comet-core change, its "all off" is for the Rust rewrite)
// Init's round. A view of Init that ends sends its offs unread (macOff) and can't wait for comet-core, so it can't ask
// Init's list: a terminal no view knew stayed recorded (the review's probe 1: a hot reload over c50b7a8d left comet.mac
// with no list, and Init opened again lit the terminal Herdr's close of a hidden pane on Init had left), and the other
// views on Init, asking at its stamp, could ask before the unread offs landed and go on showing the terminal recorded (its
// probe 2: an off 20 ms behind the layout's ask). So the end marks comet.mac {at, terms, forget: {at, keep}}: Init's
// terminals are to be forgotten as of AT, those in KEEP spared (each one asked on since: main.js macTrack, macKeep, as
// every close puts KEEP back to none). The round (macRound): Init's list asked, each terminal on it but those KEEP names
// turned off and waited for (one asked on meanwhile asked on again after its off), then comet.mac stamped, so every other
// view on Init asks after the offs, and the mark done (DONE: kept with its KEEP for a round of it still on its way).
// It's run (a) by a copy that lives on, about OPEN_ASK_MS after the end (Nav macLive, from its loop check), one copy for
// all (the mark's claim, BY and SINCE, held up to ROUND_STALE_MS), and (b) by a view that comes to Init while the mark is
// there (no copy lived on: Init's next view; or before (a)'s time), before it opens or asks anything of Init or draws a
// terminal as recorded (main.js macGated: its loop, its list's ask, a drop's on after it). A new VM's first copy marks
// it too (freshForget: a quit or a mods restart closed every view). Never for an Init watched all the time (macAlwaysNow:
// his setting wins): the mark goes, nothing turned off. No engine (serve down): the mark stays, FAILED stamped, and
// it's run again ROUND_AGAIN_MS on (serve back may still record what track.json kept).
const forgetIn = v => { const f = v && typeof v === "object" ? v.forget : null; return f && typeof f === "object" && Number.isFinite(Number(f.at)) ? f : null; };
/** ((FIX-2Ch) comet.mac's mark for Init's round ({at, keep, by?, since?, failed?}), or null when there's none (or its
 * round is done: DONE, kept with its KEEP until the next view's end, for a round still on its way). */
export const macPending = () => { const f = forgetIn(shared(MAC_CHANGED)); return f && f.done !== true ? f : null; };
/** ((FIX-2Cx, item 2) The stamp of comet.mac's last mark for Init's round, done or not (0: none): one marked since a view's ask
 * changed it. */
export const macRoundAt = () => Number(forgetIn(shared(MAC_CHANGED))?.at) || 0;
// ((FIX-2Cx, item 2; REV-FIX-2Cr's issue 4) An answer of comet-core's to a view of Init can come behind later ones (answers out of
// order): made before a round's offs and handed back after the round, it lists what the round turned off, and taken whole (a click's,
// a stop's, the view's own list) it lit npm for good, since its view stamped comet.mac as its own and never asked again. A view's ask
// notes the round as it's sent (macAskNote); its answer is stale (macStale) when no round is to run now but one was at the ask, or
// one was marked since: then only the ask's own change is taken and Init's list asked again (main.js macAsk, macTrack, macStop).
// ((FIX-2Cx3, item 2; REV-FIX-2Cx's issue 2) Or a round ended since: two views of Init each run the round of one mark, and the first
// to end marks it done with the same stamp, so an answer asked then and handed back after the second's end looked fresh and lit,
// for good, what the second turned off (the review's probe 97). roundsDone counts the rounds' ends in this VM (forgetDone).)
let roundsDone = 0;
/** ((FIX-2Cx, item 2) What a view's ask to comet-core notes of Init's round as it's sent: P, a round to run; R, macRoundAt;
 * ((FIX-2Cx3, item 2) D, the rounds ended so far. */
export const macAskNote = () => ({ p: Boolean(macPending()), r: macRoundAt(), d: roundsDone });
/** ((FIX-2Cx, item 2) Whether the answer to the ask that noted N may come from before a round's offs: no round to run now, but
 * one was at the ask or was marked since, ((FIX-2Cx3, item 2) or one ended since. */
export const macStale = n => Boolean(n) && !macPending() && (n.p || macRoundAt() !== n.r || n.d !== roundsDone);
const keepOf = f => new Set((Array.isArray(f?.keep) ? f.keep : []).filter(t => typeof t === "string" && t));
// (comet.mac's mark F, while it's still that one (its AT), with PATCH: whether it was.)
function forgetPatch(f, patch) {
  const v = shared(MAC_CHANGED), cur = forgetIn(v);
  if (!cur || Number(cur.at) !== Number(f.at)) return false;
  setShared(MAC_CHANGED, { ...v, forget: { ...cur, ...patch } });
  return true;
}
/** ((FIX-2Ch) Terminal T asked on in Init (main.js macTrack) since the last view's end: spared by its round, one still on
 * its way after another's ended it too (two views on Init each run their own). */
export function macKeep(t) {
  const v = shared(MAC_CHANGED), f = forgetIn(v);
  if (!f || typeof t !== "string" || !t || keepOf(f).has(t)) return;
  setShared(MAC_CHANGED, { ...v, forget: { ...f, keep: [...keepOf(f), t] } });
}
/** ((FIX-2Cr, item 1) Whether comet.mac's mark for Init's round (done or not) spares terminal T (its KEEP). */
export const macKeeps = t => keepOf(forgetIn(shared(MAC_CHANGED))).has(t);
// ((FIX-2Cx, item 1; REV-FIX-2Cr's issue 1) Each terminal's ons asked by any copy in this VM (main.js macTrack), by a serial: the
// ons whose answers overlap (a second click on a row whose dot hasn't lit yet) are one run, which keeps what comet.mac's list,
// the round's KEEP and the layout's record named before its first (BEFORE: {had, kept, held}; LAYOUT: the layout's copy asked
// in it, which writes the record). A failed answer takes the terminal back out of them only when it's the run's last answer
// and none of the run's was recorded: taken back by its own ask's notes, the first on's failure answered after a later on that
// recorded took back what that on had recorded, and the terminal, recorded in comet-core, went dark by itself (at the round's
// retry, or at the next pane's end on Init). An ask unanswered past OPEN_TIMEOUT (and a second) holds no run open: Herdr
// drops an ended copy's answer.) ((FIX-2Cx3, item 5; REV-FIX-2Cx's Nit 5) Nor an ask whose copy has ended: its answer never comes
// (macTrack returns on its copy's end), so for the next 11 s a failed on of the same terminal joined its run, found it still open,
// and said nothing and took nothing back (the review's probe 98: comet.mac and the layout's record named rg, unrecorded).)
const onRuns = new Map();
let onAsks = 0;
/** ((FIX-2Cx, item 1) An on of terminal T asked, BEFORE what the three named then: its serial. ((FIX-2Cx3, item 5) BY the copy
 * that asks it ((FIX-2Cx4, item 1; REV-FIX-2Cx3's Low 1) as its token, {closed} (main.js Monitor.alive): this table is module
 * scope, and holding the copy itself kept an ended copy's Monitor until the same terminal was asked on again). */
export function macOnAsked(t, before, by = null) {
  const r = onRuns.get(t), now = Date.now(), n = ++onAsks;
  const open = new Map([...(r?.open ?? [])].filter(([, a]) => now - a.at <= OPEN_TIMEOUT + 1000 && !a.by?.closed)), run = open.size ? r : { before, ok: false, layout: false };
  open.set(n, { at: now, by });
  onRuns.set(t, { ...run, open, layout: run.layout || Boolean(before?.layout) });
  return n;
}
/** ((FIX-2Cx, item 1) On N of terminal T answered, OK when comet-core records T: for a failure, what to take T back out of
 * ({had, kept, held, layout}: the run's), null when nothing (another on of the run still unanswered, or one recorded). */
export function macOnAnswered(t, n, ok) {
  const r = onRuns.get(t);
  if (!r?.open.has(n)) return null;
  r.open.delete(n);
  // ((FIX-2Cx3, item 5) Those of the run whose copies ended since are answered by no one.)
  for (const [k, a] of r.open) if (a.by?.closed) r.open.delete(k);
  if (ok) r.ok = true;
  if (r.open.size) return null;
  onRuns.delete(t);
  return r.ok ? null : { ...r.before, layout: r.layout };
}
/** ((FIX-2Cr, item 1; REV-FIX-2Cq's issue 1) Terminal T's on failed (main.js macTrack): out of the mark's KEEP again, so the
 * round neither spares it nor lists it in comet.mac as it ends (forgetDone's TERMS), where the kept layout back drew it lit. */
export function macUnkeep(t) {
  const v = shared(MAC_CHANGED), f = forgetIn(v);
  if (!f || !keepOf(f).has(t)) return;
  setShared(MAC_CHANGED, { ...v, forget: { ...f, keep: [...keepOf(f)].filter(x => x !== t) } });
}
// (The round's end for mark F: comet.mac stamped, listing TERMS (as they are when null), the mark done when it's still F
// (its KEEP kept: another view's round of it may still be on its way); a newer one (a view's end during the round) stays
// as it is, for its own round.)
function forgetDone(f, terms = null) {
  // ((FIX-2Cx3, item 2) One more round ended: an answer asked before it is stale (macStale).)
  roundsDone++;
  const v = shared(MAC_CHANGED), cur = forgetIn(v), next = { ...macRest(v), at: macStamp(v), terms: terms ? [...new Set(terms)] : macTermsShared() };
  // ((FIX-2Cl) Its mark's stamp kept too (macMarkKept), for a view's close of Init owed after the mark is done: main.js loop.)
  // ((FIX-2Cn) And when a view opened Init since (macOpened), for the same.)
  if (cur && Number(cur.at) === Number(f.at)) next.forget = { at: cur.at, keep: [...keepOf(cur)], done: true, ...("mark" in cur ? { mark: cur.mark } : {}), ...(cur.opened ? { opened: cur.opened } : {}) };
  setShared(MAC_CHANGED, next);
}
let rounds = 0;
/** ((FIX-2Ch) Init's round for comet.mac's mark, M the view asking when it shows Init (its pin's word), else null. BUSY: a
 * round another copy holds (its claim younger than ROUND_STALE_MS) is left to it. {how: "none" (no mark, or no Whole Mac in
 * this comet-core), "kept" (Init watched all the time), "busy", "failed" (no list: no engine, a time-out; the mark stays)
 * or "done", A: the list's answer, TERMS: those Init records after it (comet.mac's, stamped with them), when done;
 * ((FIX-2Cj) KNOWN: those of them comet-core said it records, for the view to draw)}. */
export async function macRound(m = null, { busy = false, nav = null } = {}) {
  const f = macPending();
  if (!f) return { how: "none" };
  if (busy && f.by && Date.now() - (Number(f.since) || 0) < ROUND_STALE_MS) return { how: "busy" };
  forgetPatch(f, { by: `${Date.now().toString(36)}.${(++rounds).toString(36)}`, since: Date.now() });
  if (await macAlwaysNow(m)) {
    forgetDone(f);
    // ((FIX-2Cn) Asked by a view of Init (main.js macGated): Init's list too, for it to draw at once (nothing turned off).)
    const a = m && isMac(m.space?.id) ? await core(trackArgs(), OPEN_TIMEOUT) : null;
    return { how: "kept", ...(a ? { a, known: trackList(a) } : {}) };
  }
  const a = await core(trackArgs(), OPEN_TIMEOUT), list = trackList(a);
  if (list === null) {
    // (A comet-core with no Whole Mac (one before track, or Init standing aside for Herdr's own space mac): nothing records.)
    if (noMac(a, "track")) { forgetDone(f, []); return { how: "none", a }; }
    forgetPatch(f, { by: null, since: null, failed: Date.now() });
    return { how: "failed", a };
  }
  // ((FIX-2Cn; the lead: "the round turns off only those no live or kept view of Init records") Those the layout's view
  // records spared too (layoutTerms: its record under the mark's stamp, kept through a switch or written since), besides
  // those asked on since the end (KEEP). A pane on Init at the end left no mark (macOff: it records them all); one on Init now
  // came after the end, Init's next view, and records nothing from before it.)
  const held = new Set(layoutTerms() ?? []);
  const kept = () => keepOf(forgetIn(shared(MAC_CHANGED)) ?? f), todo = list.filter(t => !kept().has(t) && !held.has(t));
  if (todo.length) await Promise.all(todo.map(t => core(trackArgs(t, false), OPEN_TIMEOUT)));
  // (One asked on meanwhile that this round had already turned off: asked on again, after its off.)
  const again = todo.filter(t => kept().has(t));
  const back = again.length ? await Promise.all(again.map(t => core(trackArgs(t, true), OPEN_TIMEOUT))) : [];
  const terms = [...new Set([...list.filter(t => !todo.includes(t)), ...again, ...kept()])];
  // ((FIX-2Cj, REV-FIX-2Ch's issue 1) KNOWN, what the view that ran the round draws as recorded: only what comet-core said
  // it records, the list's terminals the round left on and each it asked on again whose answer lists it. TERMS (comet.mac's)
  // also names every terminal asked on since the view's end, answered or not, so a view ending before that answer still
  // asks it off; drawn, a HEAP row let go on Init during the round was lit before its own on was answered, and stayed lit
  // when that on failed. (A terminal the list named that the round turned off and that was asked on after its `again` was
  // reckoned is in neither: its own on, answered, lights it.))
  const known = [...list.filter(t => !todo.includes(t)), ...again.filter((t, i) => trackList(back[i])?.includes(t))];
  // ((FIX-2Cj, REV-FIX-2Ch's issue 2; the lead's call: take the fix) Init closed in comet-core too, once the offs are done,
  // when no view shows Init's record (NAV's macUnshown, asked just before the close: a view that opened Init meanwhile keeps
  // it): serve down as a view of Init ended lost that end's `close --space mac` with its offs, and serve, back, kept Init
  // open (open.json) recording what its terminals ran, so Init's next view showed work recorded after his close and
  // comet-core's own list (`open`, RAM's poll) named Init again. Every round, not only one after a failed try: with serve
  // back before the round's first try (OPEN_ASK_MS on) the round got its list and closed nothing, and Init's next view drew
  // the work recorded since (fix2ch 13g); with that end's close landed, Init is closed already and serve's close changes
  // nothing. comet.open from the answer (Nav share). comet-core's close drops the record of a space not watched all the
  // time and leaves its terminals tracked (core serve.rs close_space, engine.rs close), so only after the offs; an Init
  // watched all the time never gets here (the pin, above). A close that fails leaves the round to be run again (FAILED).)
  // ((FIX-2Cl, REV-FIX-2Cj's issue 1) Asked of the end F marks: a layout's view kept through it counts (macUnshown).)
  if (nav?.macUnshown?.(f)) {
    const c = await core(["close", "--space", MAC], OPEN_TIMEOUT);
    if (!c.ok) { forgetPatch(f, { by: null, since: null, failed: Date.now() }); return { how: "failed", a: c }; }
    if (c.answer?.kind === "open") nav.share(c.answer);
  }
  forgetDone(f, terms);
  return { how: "done", a, terms, known };
}
/** ((TRACK-2Cc) comet-core stops recording every terminal Init records: those KNOWN (the list a view showing Init holds,
 * or null) each turned off at once (track --space mac --terminal T off), every call sent before anything is awaited (a
 * copy that ends meanwhile has sent them: Herdr drops only their answers), then Init's list asked (track --space mac) and
 * each terminal still on it turned off, at most ROUNDS times, each one at most once; comet.mac stamped when any was
 * turned off. The list left, or null when comet-core has no Whole Mac, no engine, or didn't answer. ((FIX-2Cn) Those OTHERS
 * names (macOthers: what the views of Init left showing it record) spared: a pane's ✕ or its pick of another space; ALL, nothing
 * done. Every other caller ends every view of Init: none spared.) */
export async function macForget(known = null, timeout = OPEN_TIMEOUT, rounds = 2, others = new Set()) {
  if (others === ALL) return null;
  const spared = others instanceof Set ? others : new Set(), sent = new Set();
  const off = ts => Promise.all(ts.filter(t => typeof t === "string" && t && !sent.has(t) && !spared.has(t)).map(t => { sent.add(t); return core(trackArgs(t, false), timeout); }));
  // ((FIX-2Cc) With those comet.mac lists (macTermsShared), as macOff.)
  const first = [...new Set([...(Array.isArray(known) ? known : []), ...macTermsShared()])];
  if (first.length) await off(first);
  let list = null;
  for (let i = 0; ; i++) {
    list = trackList(await core(trackArgs(), timeout));
    if (list === null) break;
    const todo = list.filter(t => !sent.has(t) && !spared.has(t));
    if (!todo.length || i >= rounds) break;
    await off(todo);
  }
  // ((FIX-2Cc) comet.mac listing what's left: Init's last list less those turned off since.)
  if (sent.size) macShare((list ?? []).filter(t => !sent.has(t)), true);
  // ((FIX-2Ch) Init's list not had (serve down: the offs lost too; a garbled answer): Init's round marked, as at a view's
  // end (macOff), so a copy that lives on or Init's next view asks again (macRound, tried again while serve is down), and
  // serve back doesn't go on recording what its track.json kept.) ((FIX-2Cl) With the mark's stamp (macMarkKept): his ✕ on a
  // pane on Init that stays (alone in its tab) while the layout's mark is kept on Init leaves no other mark.)
  if (list === null) { const v = shared(MAC_CHANGED); setShared(MAC_CHANGED, { ...(v && typeof v === "object" && !Array.isArray(v) ? v : {}), forget: { at: macStamp(v), keep: [], ...macMarkKept() } }); }
  return list;
}
// ((TRACK-2Cf; the lead's call on TRACK-2Cc's choice 1, Dec 16 2026: an Init set to be watched all the time is spared at a
// close, as every other space watched all the time already is; his explicit setting wins) Init watched all the time (comet's
// pin: "Watched all the time" in the "…" menu of a view showing Init, main.js mark) keeps the terminals it records through
// every close above and a fresh start: comet-core goes on recording them (no macForget), as it goes on recording any space
// watched all the time (serve's close_space keeps such a space's record). The rest of a close goes as ever (the mark, the
// track, what narrowed the view); where the close is said (its ✕'s and Q's words, the hint line after it, a tab's ✕),
// MAC_KEPT says Init goes on recording. ((TRACK-2Ch, REV-TRACK-2Cc's Medium) And names the one thing that stops it, the
// pin, by its menu path: RAM's Settings › Monitor lists Herdr's spaces alone (Init isn't one), and the pin turns off only
// the space its view shows (after a Q or a lone pane's ✕ the view shows nothing).) ((FIX-2Ce, item 7; REV-TRACK-2Ci's
// issue 1) The route first, right after "Init is watched all the time", the rest shorter after it: the hint line cuts its
// words from the end (look.js fit), and the route that ended them was cut in a 900 px pane and in the layout below about
// 1,880 px. macKept(HERE): from a view showing Init (HERE), whose "…" holds the pin's row, the route alone; ((item 8, the
// lead's call) from any other, a view showing another space or none (whose "…" has no pin's row for Init: another
// space's, or none), the step that works first: show Init. MAC_KEPT: the latter, for the notes after a close (the view
// saying it shows Init no more).)
export const macKept = (here = false) => `${MAC_NAME} is watched all the time (${here ? "" : `show ${MAC_NAME}, then `}\u2026 \u203a Watched all the time stops that): it goes on recording its terminals`;
export const MAC_KEPT = macKept(false);
// ((FIX-2Ci, item 3; REV-FIX-2Ce's issue 3) A docked pane's ✕ on Init watched all the time: RAM docks comet's pane about
// 565 px wide on the Mac and 754 px on the PC, where "Close this pane · " and Init's words before the route left it cut
// ("Close this pane · Init is watched all the time (…" at 565 px). Init's words alone (the line's right end, "click  close
// it", says what the click does), the shortest that stay true: the pane shows Init, and its "…" holds the pin's row. The
// hint line keeps (width - textW(that right end) - 64) / 7.8 characters, 49 at 565 px. ((FIX-2Cm, item 6; REV-FIX-2Ci's
// issue 7) These are 45: whole at 540 px (46), 4 to spare at 565 (FIX-2Ci's 49 filled it, "stops i…" at 563 px). The
// reason, not the step: the "…" menu's row reads "Watched all the time" with its "on", so "is on" names what to turn off.)
export const MAC_KEPT_PANE = "Stays watched: \u2026 \u203a Watched all the time is on";
/** ((TRACK-2Cf) Whether Init is watched all the time: view M's word when it shows Init and knows it (its picture's
 * space.always, the pin's answer), else comet.open's as comet-core last listed it ({id: "mac", always: true}). */
export function macAlways(m = null) {
  if (m && isMac(m.space?.id)) { const a = m.always ?? m.pic?.space?.always; if (typeof a === "boolean") return a; }
  const open = shared(OPEN)?.spaces;
  return Array.isArray(open) && open.some(x => x && isMac(x.id) && x.always === true);
}
/** ((TRACK-2Cf) The same where no view of Init has a picture yet (a fresh start): comet-core asked (its `always` list),
 * else comet.open's word. (comet.open is from before the VM then, and can lack the word: RAM writes it as RAM's comet.js
 * openSpaces keeps it, id and name alone.) */
export async function macAlwaysNow(m = null, timeout = OPEN_TIMEOUT) {
  if (m && isMac(m.space?.id) && typeof (m.always ?? m.pic?.space?.always) === "boolean") return macAlways(m);
  const a = await core(["always"], timeout);
  if (a.ok && a.answer?.kind === "always" && Array.isArray(a.answer.spaces)) return a.answer.spaces.includes(MAC);
  return macAlways(null);
}
// (main.js JOINED: the spaces added to each view, which the views keep in memory.)
const JOINED_KEY = "comet.joined";
/** ((TRACK-2C) A comet copy starting: when it's the first of this VM (no FRESH_KEY yet: a new Herdr start, after a quit),
 * what comet watched before the VM began is forgotten: the mark and the track written before it, every pane's pick
 * recorded before it (its pane, which Herdr brings back at its start with its id and props, shows nothing until a space is
 * picked in it), the spaces added to views, and ((TRACK-2Cb) what narrows each space's view (calmPlace: every space
 * Herdr lists, Whole Mac's and those the values above name; no comet copy of this VM has written a place yet). RAM's
 * first copy forgets the mark and the track by the same rule on its own (RAM's comet.js cometFresh, its own key), so
 * whichever comes first, the other finds them gone or new. Returns the spaces comet-core may still record for them that
 * no view of this VM shows (for Nav closeLeft), or null when it isn't the first copy. */
export function freshForget() {
  if (globalThis[FRESH_KEY]) return null;
  globalThis[FRESH_KEY] = { at: Date.now(), by: "comet" };
  const left = new Set(), mark = shared(MARK), track = shared(TRACK);
  // ((TRACK-2Cb) The spaces whose places may hold what narrowed a view before.)
  const places = new Set([MAC, ...(spaces() ?? []).map(s => s?.id)]);
  if (leftOver(mark)) { if (typeof mark.space === "string" && mark.space) left.add(mark.space); setShared(MARK, null); }
  if (leftOver(track)) setShared(TRACK, null);
  // ((FIX-2Cr, item 6; the lead's call) And the layout's view of a space (comet.layout): every view of the VM before ended, and its
  // narrows (his last search, chips, pick) stayed in Herdr's saved values after a quit (the next mark's new stamp kept it from
  // counting).)
  if (leftOver(shared(LAYOUT_VIEW))) { const lv = shared(LAYOUT_VIEW); if (typeof lv.space === "string" && lv.space) places.add(lv.space); setShared(LAYOUT_VIEW, null); }
  // ((FIX-2Cx, item 5 (c)) And the layout's kept narrowing of the spaces it followed the mark away from (comet.left).)
  if (leftOver(shared(LEFT))) { for (const id of Object.keys(leftSpaces())) places.add(id); setShared(LEFT, null); }
  for (const v of [mark, track]) if (v && typeof v.space === "string") places.add(v.space);
  const rec = record(), next = {};
  let changed = false;
  for (const [t, r] of Object.entries(rec)) {
    const s = paneShows(r);
    if (s) places.add(s);
    if (s && leftOver(r)) { left.add(s); next[t] = unpointed(r); changed = true; } else next[t] = r;
  }
  if (changed) setShared(PANES, next);
  const j = shared(JOINED_KEY);
  if (j && typeof j === "object" && !Array.isArray(j) && Object.keys(j).length) { for (const l of Object.values(j)) if (Array.isArray(l)) for (const id of l) if (typeof id === "string") { left.add(id); places.add(id); } setShared(JOINED_KEY, null); }
  // (And every space comet-core was last said to record: none of this VM's views shows it yet but the mark and picks above.)
  const open = shared(OPEN)?.spaces;
  if (Array.isArray(open)) for (const s of open) if (s && typeof s.id === "string") { places.add(s.id); if (s.always !== true) left.add(s.id); }
  for (const id of places) calmPlace(id);
  // ((FIX-2Ch) And Init's round marked (comet.mac's forget): every view of the VM before ended, so Init's terminals are all
  // from before it; a view coming to Init runs the round before it shows any (main.js macGated), closeLeft's runs it at
  // once. An Init watched all the time keeps them (the round asks: comet.open is from before the VM).)
  const mv = shared(MAC_CHANGED);
  // ((FIX-2Cn) The layout's record of Init goes too: every view of the VM before ended (layoutTerms).)
  const rest = macRest(mv);
  delete rest.layout;
  setShared(MAC_CHANGED, { ...rest, at: Number(mv?.at) || 0, terms: macTermsShared(), forget: { at: macStamp(mv), keep: [] } });
  const kept = new Set([markOf(), ...Object.values(record()).map(paneShows)].filter(Boolean));
  return [...left].filter(id => !kept.has(id) && !(Array.isArray(open) && open.some(s => s?.id === id && s.always === true)));
}
export const placeKey = id => `comet.place.${id}`;
// The view's own keys (part M1's: its zoom and where the canvas is), removed when the monitor closes.
export const viewKeys = id => [`comet.view.${id}.layout`, `comet.view.${id}.pane`];
// Docking: Herdr's run() only queues the split, so the new pane shows in panes() a moment later: looked for every
// DOCK_STEP ms, DOCK_TRIES times.
export const DOCK_STEP = 50, DOCK_TRIES = 40;
// ((CAP-2Cc; the lead's call on CAP-2Cb's open item 1) The dock's own pane (docked(), by the same rule) looked for up to
// DOCK_PANE_TRIES times (10 s): Herdr busy can make it after a 2 s wait, and such a pane had no record, showed nothing and,
// first seen last, was the one the cap's watch kept, closing the working pane. A late one is the dock's: recorded, then
// the old pane closes; none in 10 s: nothing closes, the hint says the dock didn't happen. A new space's terminal (its
// first step) is looked for DOCK_TRIES times, as before.)
export const DOCK_PANE_TRIES = 200;
// ((CAP-2Cc, REV-CAP-2C's issue 2) A dock asked and not recorded yet, in shared comet.pending {token: {tab, beside, before
// (the pane ids Herdr listed), at, tabs? ((CAP-2Cd) a new tab's: the tab ids Herdr listed, tabsNow), point?, spare?}}:
// written as the split (or tab.new) is asked (run() only queues it, so
// the entry is there before Herdr makes the pane), and RAM's Dock writes the same. Any comet copy records the pane Herdr
// makes for it, by docked()'s rule, for PENDING_MS from the ask (Nav adoptPending): the docking copy at each look, and every
// copy as it starts and at its watch, the new pane's own copy among them. So a dock whose copy ended before its record (a
// reload, the window or the layout closing) still ends recorded, and the old pane closes then; none in PENDING_MS: the
// entry goes and nothing closes. While one may still come, no watch acts.)
export const PENDING = "comet.pending";
export const PENDING_MS = DOCK_PANE_TRIES * DOCK_STEP;
// ((MERGE-2M2h, REV-CAP-2Cb's issue 1) An entry this young is its docking copy's (it records its pane a DOCK_STEP after Herdr
// lists it): adoptPending leaves it, and a copy that starts runs one more adoption at its first loop check, about 1 s on
// (main.js loopCheck). Adopted by the new pane's own copy as it started, a pane that moved itself to a new tab joined the
// old pane's Feed before that pane closed and kept its own copy of the picture beside the Feed's (share2c 22c), and RAM's
// note landed on the new pane's hint line instead of RAM's hint bar.)
export const ADOPT_WAIT_MS = 20 * DOCK_STEP;
export const pendingOf = () => { const v = shared(PENDING); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
const pendLive = (e, now = Date.now()) => Boolean(e && typeof e === "object" && now - (Number(e.at) || 0) < PENDING_MS);
export function pend(token, e) {
  const now = Date.now(), live = Object.fromEntries(Object.entries(pendingOf()).filter(([, x]) => pendLive(x, now)));
  setShared(PENDING, { ...live, [token]: { tab: e.tab ?? null, beside: e.beside ?? null, before: [...(e.before ?? [])], at: now, ...(Array.isArray(e.tabs) ? { tabs: [...e.tabs] } : {}), ...(e.point ? { point: e.point } : {}), ...(e.spare ? { spare: e.spare } : {}) } });
}
export function unpend(token) { const v = pendingOf(); if (Object.prototype.hasOwnProperty.call(v, token)) { const n = { ...v }; delete n[token]; setShared(PENDING, n); } }
// ((CAP-2Cd, REV-CAP-2Cb's Low 2) The tab ids Herdr lists now (its spaces' tabs, and the tab of each pane of ALL: panes()),
// kept by a new tab's dock as it's asked (its entry's `tabs`, the docking copy's): its pane is in a tab not among them. With
// two docks in flight at once, a new tab's entry claimed the other dock's pane, and the watch then closed the working pane
// and kept the one no record named.)
export const tabsNow = (all = panes() ?? []) => [...new Set([...(spaces() ?? []).flatMap(s => (s?.tabs ?? []).map(t => t?.id)), ...(Array.isArray(all) ? all : []).map(p => p?.tab)].filter(t => typeof t === "string" && t))];
// ((CAP-2Cd) Whether pane P sits where dock E's pane comes: E's tab, or for a new tab (none) a tab E's `tabs` didn't list.)
const pendTab = (e, p) => e?.tab ? p.tab === e.tab : !(e?.tabs instanceof Set ? e.tabs : new Set(Array.isArray(e?.tabs) ? e.tabs : [])).has(p.tab);
// The comet pane Herdr made for pending dock E (ALL: panes()): one it didn't list before, in E's tab ((CAP-2Cd) for a new
// tab, in a tab it didn't list then), that no record names.
function pendPane(e, all, rec = record()) {
  const before = new Set(Array.isArray(e?.before) ? e.before : []), named = new Set(Object.values(rec).map(r => r?.pane));
  return cometPanes(all).find(p => !before.has(p.pane) && pendTab(e, p) && !named.has(p.pane)) ?? null;
}
// After a failed open (a code next would say too), it's tried again this much later, the pictures asked meanwhile.
export const OPEN_AGAIN = 10000;
// open and close answer at once (a file and a socket): Herdr stops them after this.
export const OPEN_TIMEOUT = 10000;
// ((FIX-2Cc) How long after comet.open's `ask` mark a copy that lives on asks comet-core's own list (Nav askOpenLive).)
export const OPEN_ASK_MS = 1000;
// ((FIX-2Ch) How long a copy's claim on Init's round (macRound: its pin, its list, its offs, any asked on again, each at
// most OPEN_TIMEOUT) holds off another copy that lives on (Nav macLive): a copy closed or reloaded mid-round leaves it.)
// ((FIX-2Cl, REV-FIX-2Cj's Nit 5) Five calls since FIX-2Cj's close of Init (the pin, the list, the offs, the asking on again,
// the close): sized for four, a round whose every call took nearly OPEN_TIMEOUT had another copy start a second one while it
// waited on its close (calls twice, nothing drawn wrong).)
export const ROUND_STALE_MS = 5 * OPEN_TIMEOUT + 1000;
// ((FIX-2Ch) A round that got no list (serve down: every view's ask fails then, and is tried again 3 s on) is tried again
// this much later by a copy that lives on, so serve back stops recording what track.json kept within a few seconds.)
export const ROUND_AGAIN_MS = 3000;
// ((MOD-2C1, REV-MOD-2C finding 10) A mark's stamp older than both its calls' timeouts is free (the job that would have
// cleared it was cut off).)
export const MARK_STALE_MS = 2 * OPEN_TIMEOUT + 1000;
// (F3) How long a docked pane stays off screen before comet-core stops recording its space for it (offScreen).
export const OFF_CLOSE_MS = 25000;
// The codes a failed open can't go past (next would fail the same way): asked again after this long.
const STOPS = { no_engine: 3000, missing: 10000, unrunnable: 10000, timeout: 3000, exec: 3000, garbled: 3000 };
// ((FIX-2Cl) How long a view on Init waits after a round of its own or the close it owes failed with answer A: as a failed
// open with that code would (STOPS), else ROUND_AGAIN_MS (main.js loop).)
export const stopWait = a => STOPS[a?.code] ?? ROUND_AGAIN_MS;
// macOS asks the owner before a program reads these, so comet-core never reads them unless the space's folder is
// inside one (part L): the nesting never opens them (entering one does).
const GUARDED = ["Desktop", "Documents", "Downloads", "Pictures", "Movies", "Music", "Library", ".Trash"];
let tokens = 0;

// A folder the picture says comet-core folds (its files aren't in the picture).
export const byEngine = it => (it?.kind === "folded" && Boolean(it.entry?.folded) && !it.entry?.mine) || (it?.kind === "else" && it.folded);
export const isFolder = it => it?.kind === "card" || it?.kind === "folded" || (it?.kind === "else" && it.folder);
export const isFile = it => it?.kind === "file" || it?.kind === "out" || (it?.kind === "else" && !it.folder);
// The folder on the way from F down to G (G under F): its child folder there.
// Shared comet.panes as an object (each entry {pane, beside, point?}; ((CAP-2Cb) at?: the dock's time) ((CAP-2Ci) back?: its
// pane came back, cameBack)).
export const record = () => { const v = shared(PANES); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
// ((SHARE-2C, share2c-items.md item 2; HARNESS-6D's closes left records) What lets a pane's record go: its pane's ✕ (close:
// closeMine drops it), and its pane gone from Herdr however it went (its tab or its space closed: Herdr drops the pane and
// closes its copy, in either order), at the next prune: every copy's start and end (main.js), every copy's loop watch at
// most once a PANES_PRUNE_MS (main.js loopCheck), and every dock (as before). So the table holds the comet panes Herdr
// has, and those gone in the last PANES_PRUNE_MS while a comet copy ran: one dock adds one record, each prune drops every
// record whose pane Herdr no longer lists. An empty list from Herdr (never while a pane of comet's is up) lets nothing go.
// ((CAP-2Ce) A pane comet itself closes goes at once, every record naming it: its ✕ or Q and a pane's own move (shutDone),
// a cap's close (comet's capTo, RAM's cometCap) and RAM's Close every comet. The prune is for the rest: Herdr lists a
// closing pane until its copy's close() has run, so that copy can't tell its pane going from a quit or a reload.)
// How many went.
export const PANES_PRUNE_MS = 30_000;
// ((CAP-2C; the owner, Dec 15 ~11:11: "yes go ahead with your suggestions") At most this many comet panes (panes running
// mod comet; comet's own layout isn't one) in Herdr at a time, in every tab, space and window it lists: SHARE-2C's bar
// failed with three docked panes (the VM over 171 MiB), and two showing at once in one tab fell 7.8 s behind at p95. A
// dock where a comet pane is elsewhere moves it: the new pane is made where he asked and recorded, and only then the old
// one closes (Nav capTo, from docked()). The limit goes when comet's work moves into the Rust engine. RAM's comet.js
// COMET_PANE_CAP holds the same number (tests/mod/cap2c.mjs checks that the two agree).
export const PANE_CAP = 1;
// ((CAP-2Cb, rule 4; the lead's call 1) The cap's watch for comet panes that come another way (Herdr's own pane commands, a
// session restore, a test mod): run as a copy starts and at most once a CAP_WATCH_MS (main.js loopCheck; Nav capWatch).
// When each comet pane Herdr lists was first seen by a comet copy, in module scope (every copy of the mod shares it, so it
// writes nothing shared): the age of a pane whose records carry no `at` (a dock's time: no record, or one from before the
// stamp).)
export const CAP_WATCH_MS = 5000;
const FIRST_SEEN = new Map();
// (TEST-ONLY: a world of a later round, the cap raised to N (b2.mjs's worlds of several panes, written before the cap,
// check how such panes behave); null: PANE_CAP. A check's world is a new Herdr, whose comet copies have seen no pane yet
// and keep PANE_CAP: forgetSeen.)
let capFor = null;
const capNow = () => capFor ?? PANE_CAP;
export const raiseCap = n => { capFor = Number.isInteger(n) && n > PANE_CAP ? n : null; };
// ((CAP-2Cb, the review's finding 3) The comet panes a cap asked Herdr to close (pane id: when), shared by every copy: run()
// only queues the close, and Herdr may still list such a pane a moment; it counts as gone ((CAP-2Cc, REV-CAP-2C's issue 1)
// until Herdr no longer lists it: a mark that ran out after 10 s let a pane Herdr closed late, or never (a "Close space?"
// declined), come back first seen now, the newest, and the watch closed the kept pane).) ((CAP-2Cg, REV-CAP-2Ce's Nit 2)
// comet.closing counts comet's own closes too for CLOSING_MS; past it, a pane whose close Herdr never carried out stays
// uncounted by this mark alone (cap2c 37).)
const CLOSING = new Map();
// ((CAP-2Cf; CAP-2Ce's open item 2, the lead's call) The comet panes either mod asked Herdr to close, in shared comet.closing
// {pane: at}: comet's capTo and shutDone (with CLOSING) and RAM's cometCap and Close every comet each write a pane as they
// ask its close. CLOSING is this module's alone, so a pane RAM closed and Herdr still listed counted again at the next watch:
// aged by its first sighting, newest when no comet copy had seen it before (its tab not shown since Herdr started), and the
// watch closed the new pane instead. An entry counts as closing (closingNow, capPlan's `going`) while Herdr lists its pane,
// for CLOSING_MS from the ask, no longer: Herdr keeps shared values (shared.json) across a reload and a restart, and brings
// panes back at its next start. Its writers (closingAdd; RAM's cometClosing) and the watch drop the
// entries past it or whose pane Herdr no longer lists. RAM's comet.js COMET_CLOSING and COMET_CLOSING_MS hold the same
// (cap2c 9).) ((CAP-2Cg) RAM reads it too (its cometClosingNow: a second pane.close of a pane Herdr took out shows
// Herdr's red toast), and a pane whose own entry is there draws nothing (paneClosing, main.js shutting).)
export const CLOSINGS = "comet.closing";
export const CLOSING_MS = 60_000;
// ((CAP-2Ch, REV-CAP-2Cg's Nit 3) How long a pane copy waits, once it sees its own pane's close asked, before it takes a
// close Herdr still hasn't carried out for one it never carries out (Herdr refused it as it ran it, with its own red toast,
// or he said no to "Close space?"): Herdr takes a closed pane out at once and lists it only until its copy has closed
// (250 ms at most), so a copy still running with its pane listed this long after has a pane that stays (main.js unshut,
// Nav keptOpen). ((CAP-2Ci, the lead's call 2: 10 s, not CAP-2Ch's 5) A Herdr that's only late must never be told as a
// refusal ("Herdr didn't close this pane" would be untrue), and the gate rig's memory probe alone freezes the test Herdr
// for 1 to 5.7 s (median 3.1 s).)
export const SHUT_WAIT_MS = 10_000;
// ((CAP-2Ci, the lead's call 1) A pane that came back (Nav keptOpen: Herdr didn't carry out its close) carries `back` in its
// record (when its copy took the close for one Herdr never carries out), and the caps leave it alone until he acts on it:
// the watch doesn't count it, and no cap closes it, empties it or names it in a dock's words (capPlan; RAM's cometCapPlan
// the same), whatever docks elsewhere. So a Herdr that keeps refusing isn't asked again and again, each time with its red
// toast and a blank pane. It shows no space meanwhile, so it costs nothing. His acts on it end it: a space picked in it
// (point drops the mark), its own move, its ✕ or Q (its records go as its close is asked; one that comes back again is
// marked again), RAM's Close every comet. ((CAP-2Cj, the lead's call 2 on CAP-2Ci) A space picked in it makes it the one
// kept: the pick stamps it as the newest (its record's `at`, as a dock's new pane is) and the cap closes the other comet
// panes at once (capTo, this pane kept), as a move does, never this one; the hint line says what closed in a move's words
// (point; the pick's words before it, pickLead). RAM's cap then counts it as any comet pane, and leaves the closing one.)
// RAM's comet.js cameBack reads the mark the same ((CAP-2Ck, REV-CAP-2Ch's Nit 3) cap2c 9 checks it, on the records keptOpen
// and point write).
const cameBack = r => Boolean(r && typeof r === "object" && Number(r.back) > 0);
const backPanes = (rec = record()) => new Set(Object.values(rec).filter(cameBack).map(r => r.pane));
const closingsOf = () => { const v = shared(CLOSINGS); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
const closingLive = (at, now = Date.now()) => Math.abs(now - Number(at)) < CLOSING_MS;
// (The live entries whose pane ALL (panes()) lists; with WRITE, written back when that dropped any.)
function closingsKept(all = panes() ?? [], write = false) {
  const v = closingsOf(), listed = new Set((Array.isArray(all) ? all : []).map(p => p?.pane)), now = Date.now();
  const kept = Object.fromEntries(Object.entries(v).filter(([pane, at]) => listed.has(pane) && closingLive(at, now)));
  if (write && Object.keys(kept).length !== Object.keys(v).length) setShared(CLOSINGS, kept);
  return kept;
}
function closingAdd(ids, now = Date.now()) {
  if (!ids.length) return;
  setShared(CLOSINGS, { ...closingsKept(), ...Object.fromEntries(ids.map(id => [id, now])) });
}
const closingSet = () => new Set([...CLOSING.keys(), ...Object.keys(closingsKept())]);
const closingNow = (pane, live = null) => CLOSING.has(pane) || Object.prototype.hasOwnProperty.call(live ?? closingsKept(), pane);
// ((CAP-2Cg; REV-CAP-2Ce's probe P2) Whether pane PANE, a copy's own, counts as closing for its drawing: a close this module
// asked (CLOSING), or one either mod wrote in comet.closing under CLOSING_MS ago. Read every render, so no panes() read:
// the copy drawing is in the pane, which Herdr lists until it ends that copy.)
// ((MERGE-2M2j) When pane PANE's close was asked (CLOSING, or a live comet.closing entry), or null: a pane's end then
// forgets only the tracking from before it (Nav forgetShown).)
export const closingAsked = pane => {
  if (typeof pane !== "string" || !pane) return null;
  if (CLOSING.has(pane)) return CLOSING.get(pane);
  const v = closingsOf();
  return Object.prototype.hasOwnProperty.call(v, pane) && closingLive(v[pane]) ? Number(v[pane]) : null;
};
export const paneClosing = pane => {
  if (typeof pane !== "string" || !pane) return false;
  if (CLOSING.has(pane)) return true;
  const v = closingsOf();
  return Object.prototype.hasOwnProperty.call(v, pane) && closingLive(v[pane]);
};
// ((CAP-2Ce, the cap smoke on ad6286a1) Comet pane PANE, which this copy just asked Herdr to close (pane.close {pane}: its
// ✕ or Q, or the old pane of its own move), goes from comet.panes at once, every record naming it, as capTo drops a closed
// pane's records: Herdr still lists a closing pane while its copy's close() runs, so that copy's ended() found it listed
// and kept its record, and comet.panes held the moved pane's record beside the new one's until the next prune (30 s; the
// smoke saw two records 20 s after a move). And it counts as closing (CLOSING) until Herdr no longer lists it, as a cap's
// close does, so a watch meanwhile neither ages it by its first sighting (its record, with the dock's time, is gone) nor
// asks its close again. A record whose pane went some other way (Herdr's own close, its tab's or its space's) still goes
// at the next prune (prunePanes).)
function shutDone(pane) {
  if (typeof pane !== "string" || !pane) return;
  CLOSING.set(pane, Date.now());
  closingAdd([pane]);
  const rec = record(), next = {};
  for (const [t, r] of Object.entries(rec)) if (!(r && typeof r === "object" && r.pane === pane)) next[t] = r;
  if (Object.keys(next).length !== Object.keys(rec).length) setShared(PANES, next);
}
// ((CAP-2Cc, REV-CAP-2C's issue 4) The spaces the comet panes a cap closed or emptied showed, in shared comet.letgo {pane:
// {space, at}} (capTo, RAM's cometCap the same): the pane's own copy lets its space go as it ends or follows to no space
// (the one place, the lead's call 2) and drops its entry; one whose copy never ran (its tab not shown since Herdr started)
// leaves it, and any copy's watch, once Herdr hasn't listed that pane for a CAP_WATCH_MS, lets the space go by the same
// rule (Nav leftOver) and drops the entry. LETGO_SEEN: when a watch first found each entry's pane gone, in module scope.)
export const LETGO = "comet.letgo";
export const letGoOf = () => { const v = shared(LETGO); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
export function letGoDone(pane) { const v = letGoOf(); if (typeof pane === "string" && Object.prototype.hasOwnProperty.call(v, pane)) { const n = { ...v }; delete n[pane]; setShared(LETGO, n); } }
const LETGO_SEEN = new Map();
// (TEST-ONLY: the panes LETGO_SEEN holds a first sighting of.)
export const letGoSeenNow = () => [...LETGO_SEEN.keys()];
export const forgetSeen = () => { FIRST_SEEN.clear(); CLOSING.clear(); LETGO_SEEN.clear(); ENDING.clear(); capFor = null; switchFor = null; };
// ((CAP-2C) The comet panes Herdr lists (ALL: panes()), in its order.)
export const cometPanes = (all = panes() ?? []) => (Array.isArray(all) ? all : []).filter(p => p && typeof p === "object" && p.mod === "comet" && typeof p.pane === "string" && p.pane);
// ((CAP-2C) Where pane INFO (one of panes()) sits, by Herdr's names: "SPACE › TAB" (as Dock where? names them).)
export function placeWord(info) {
  const sp = (spaces() ?? []).find(s => (s.tabs ?? []).some(t => t.id === info?.tab)), t = sp?.tabs?.find(x => x.id === info?.tab);
  return sp && t ? `${shown(String(sp.name ?? sp.id))} \u203a ${shown(String(t.name ?? t.index ?? t.id))}` : "another tab";
}
// ((FIX-2Co, REV-POLISH-2Cf's Low) What a dock did to the other comet panes, for comet pane PANE's hint line (shared comet.note:
// its copy says it once, Nav takeNote), with a note already there for it (a dock's cap note: docked()).) ((FIX-2Cz, item 3;
// REV-FIX-2Co's issue 2) PARTS {note: the cap's own words (capTo), closed: the places of the panes it closed, stays: [place,
// Herdr's words] of each close Herdr refused}, kept with the note so a later part (a move's own close refused: moved())
// composes the words again (dockNote). ((FIX-2Cz3, item 4) And emptied: the places of the panes it emptied (each alone in its
// space, staying and showing nothing).)
export function paneNote(pane, parts) {
  if (typeof pane !== "string" || !pane || !parts) return;
  const was = shared(PANE_NOTE), w = was?.pane === pane && was.parts && typeof was.parts === "object" ? was.parts : null;
  const all = { note: parts.note ?? w?.note ?? null, closed: [...(w?.closed ?? []), ...(parts.closed ?? [])], stays: [...(w?.stays ?? []), ...(parts.stays ?? [])],
    emptied: [...(w?.emptied ?? []), ...(parts.emptied ?? [])] };
  const text = dockNote(all);
  if (text) setShared(PANE_NOTE, { pane, text, parts: all, at: Date.now() });
}
// ((FIX-2Cz, item 3; REV-FIX-2Co's issue 2) A dock's note on its new pane (paneNote's PARTS): the hint line is cut from its end
// (about 63 characters fit at his Mac's 565 px pane, 60 at 540), so what closed and what stayed come first, the reason
// after. A close Herdr refused (STAYS) leads: "The comet pane in rift › 1 stays: Herdr didn't close it (pane.close: refused)";
// with the cap's closes, "Comet panes: rift › 1 stays, rift › 2 closed. Herdr didn't close the one in rift › 1 (…); comet
// keeps one pane for now". The cap's note came first: at 565 px he read "The comet pane in rift › 2 closed: comet keeps one
// pane for now" while another comet pane stayed, and nothing about it.)
// ((FIX-2Cz3, item 4; REV-FIX-2Cz's issue 6) With a pane the cap emptied (EMPTIED), it's named among those that stay, first:
// "Comet panes: rift › 1 and solo › 1 stay, rift › 2 closed. Herdr didn't close the one in rift › 1 (…); solo › 1 shows nothing
// (alone in its space); comet keeps one pane for now". The combined words dropped the cap's own note, where it was named, so
// a dock that closed one pane, emptied a lone one and had a close refused never named the emptied one, which stayed; and
// with no pane closed, it came after Herdr's reason, cut at his narrow panes.)
export function dockNote(parts) {
  const note = typeof parts?.note === "string" && parts.note ? parts.note : null, closed = parts?.closed ?? [], stays = (parts?.stays ?? []).filter(x => Array.isArray(x) && x[0]);
  const emptied = (parts?.emptied ?? []).filter(x => typeof x === "string" && x);
  if (!stays.length) return note;
  const and = xs => xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
  const S = and(stays.map(x => x[0])), why = [...new Set(stays.map(x => x[1]).filter(Boolean))].join("; "), one = stays.length === 1;
  if (emptied.length) return `Comet panes: ${and([...stays.map(x => x[0]), ...emptied])} stay${closed.length ? `, ${and(closed)} closed` : ""}. Herdr didn't close the ${one ? "one" : "ones"} in ${S}${why ? ` (${why})` : ""}; ${and(emptied)} ${emptied.length === 1 ? "shows nothing (alone in its space)" : "show nothing (each alone in its space)"}; comet keeps one pane for now`;
  if (!closed.length) return `${one ? `The comet pane in ${S} stays` : `The comet panes in ${S} stay`}: Herdr didn't close ${one ? "it" : "them"}${why ? ` (${why})` : ""}${note ? `; ${note}` : ""}`;
  return `Comet panes: ${S} ${one ? "stays" : "stay"}, ${and(closed)} closed. Herdr didn't close the ${one ? "one" : "ones"} in ${S}${why ? ` (${why})` : ""}; comet keeps one pane for now`;
}
export function prunePanes() {
  const all = panes() ?? [];
  if (!Array.isArray(all) || !all.length) return 0;
  const now = new Set(all.map(p => p?.pane)), rec = record(), keep = {};
  let n = 0;
  for (const [t, r] of Object.entries(rec)) { if (r && typeof r === "object" && now.has(r.pane)) keep[t] = r; else n++; }
  if (n) setShared(PANES, keep);
  return n;
}
// ((CAP-2Cg; REV-CAP-2Ce's Nit 3) The records whose pane Herdr lists (ALL: panes()), for a write of a new record onto the
// table, as dock() and moveTo() prune it first (docked(), adoptPending): a record a pane Herdr closed itself left (the
// owner's close key, its tab's or space's close) waits for the next prune, and a new record written beside it made
// comet.panes name two panes while Herdr listed one. An empty list from Herdr lets nothing go, as prunePanes.)
function liveRecords(all = panes() ?? []) {
  const rec = record();
  if (!Array.isArray(all) || !all.length) return rec;
  const now = new Set(all.map(p => p?.pane));
  return Object.fromEntries(Object.entries(rec).filter(([, r]) => r && typeof r === "object" && now.has(r.pane)));
}

export class Nav {
  constructor(m) {
    this.m = m;
    this.form = "layout";
    this.token = null;
    this.folder = "";
    // (B2-Xb) The folders comet-core folds at Whole Mac's first level (a home or / space: wantDeep), asked for with their
    // files (--unfold). The space's folder is the folder shown (entering went with boxes mode): FOLDER stays "".
    this.deep = new Set();
    // Each fold's reasons as the picture gave them while it was folded (once opened, it's listed without them).
    this.whys = new Map();
    this.noUnfold = false;
    // (B1) A mark being written (the @ list's Enter: close, open, then comet.mark).
    this.marking = false;
    this.opened = false;
    this.noOpen = false;
    this.openAt = 0;
    this.done = false;
    this.closing = false;
    // ((TRACK-2Cc) The spaces this copy's Q or tab's ✕ closes while comet-core hasn't answered yet: their panes are emptied
    // as it answers, or as this copy ends first (main.js close). Not let go by reset(): the copy moves to no space meanwhile.)
    this.ending = new Set();
    this.openAgain = 0;
    this.docking = null;
    this.checking = false;
    this.away = false;
    this.saved = null;
    // ((FIX-2Cx5, item 1) The CALMED stamp its space's place carried as this copy took it (restore), else null: a stamp other than
    // that one is a Clear that came under the copy (clearedUnder). ((FIX-2Cx6, item 5) The last Clear's, CALMED or LAST_CLEAR: clearOf.))
    this.calmSeen = null;
  }

  // ---------------------------------------------------------------- which space, and where in it

  // The space this copy shows (want()); the form: a pane is told by its props' dock token ((DOCK-2C) an older pane's
  // props' space alone makes it a pane too, one that shows nothing: no record to hold a pick).
  which() {
    const p = props() ?? {};
    if ((typeof p.dock === "string" && p.dock) || (typeof p.space === "string" && p.space)) {
      this.form = "pane";
      this.token = typeof p.dock === "string" && p.dock ? p.dock : null;
    }
    // ((FIX-2Cx8, item 2; REV-FIX-2Cx7's Nit 2, its trial vstart) A copy starting in a pane takes that pane off the ending list
    // (ENDING): it shows its space from its start, whatever ended the copy before it there. A pane whose copy's close() began and in
    // which a new copy then started in the same VM counted as gone for up to ENDING_MS, and another pane's end inside that second
    // forgot the track the new copy shows, calmed the place under it, turned off Init's terminals it records and closed its space in
    // comet-core (the review's probes hr and hri, the stub's model of a copy restarted in its own pane). No reload of Herdr's does
    // that: its hot reload swaps each view's object without calling close() (main.js takeOver's words), and a mods restart starts the
    // new copies on a new VM, whose ENDING is empty; Herdr's sync drops a copy and loads the next in its slot in one pass, the drop's
    // close() run first (v0.1.21 window.rs sync, lifecycle.rs start_close), only for a slot whose props changed, which a docked
    // comet pane's never do. Closed here whatever the trigger.
    if (this.form === "pane") { const mine = this.myPane(); if (mine) ENDING.delete(mine); }
    return this.spaceOf(this.want());
  }
  // (PS, DOCK-2C) The space this copy should show: the layout the marked one (shared comet.mark; none without a mark); a
  // pane the one picked in its @ list (paneShows: its record's point), else none, whatever is marked.
  want() {
    if (this.form !== "pane") return markOf();
    const r = this.token ? record()[this.token] : null;
    // ((CAP-2Cb, the lead's call 2) Its own pane kept as soon as its record is read (which() at the start, every render
    // after): a cap drops a closed pane's record before Herdr closes it, and its copy still knows it was its own as it ends
    // (main.js close).) ((CAP-2Ch, REV-CAP-2Cg's Nit 3) And the record as last read (ownRec), for a close Herdr never carries
    // out: keptOpen writes it back.)
    if (r && typeof r === "object" && typeof r.pane === "string") { this.ownPane = r.pane; this.ownRec = r; }
    return paneShows(r);
  }
  // (PS) Whether a view other than this copy shows space ID: the marked space (the layout and RAM's icon; MARK false:
  // not counted), or a pane comet.panes names that Herdr still has.
  // ((F3) SEEN: only panes on screen count.) ((FIX-2Cx7, item 1) Not a pane whose copy's close() has begun (ENDING): two panes on
  // a space ended in one pass each found the other, and neither let the space go in comet-core (mayLetGo).)
  othersShow(id, mark = true, seen = false) {
    if (!id) return false;
    if (mark && markOf() === id) return true;
    const list = panes() ?? [], all = new Set(list.map(p => p.pane)), tab = seen ? shownTab() : null;
    const shownNow = pane => !seen || (shared("layout") !== "comet" && hostWindow()?.visible !== false && Boolean(tab) && list.find(p => p.pane === pane)?.tab === tab);
    return Object.entries(record()).some(([t, r]) => t !== this.token && r && typeof r === "object" && all.has(r.pane) && !endingNow(r.pane) && paneShows(r) === id && shownNow(r.pane));
  }
  // (F3, the owner's "I'm okay with your suggestions") A pane off screen for OFF_CLOSE_MS: comet-core stops recording its
  // space (close), unless it's watched all the time (ALWAYS) or another view on screen shows it (the mark counts: the
  // layout and RAM's icon show it); back on screen the copy opens it again (mayOpen) and the map starts from then
  // (backOnScreen). Whether it closed it now.
  offScreen(always, cx) {
    const s = this.m.space, now = Date.now();
    // ((POLISH-2Ce, the lead's call on REV-POLISH-2Cc's issue 3: a zoom is how one watches an agent's terminal up close)
    // Behind a zoomed neighbour alone (zoomAlone) the space stays recorded: never closed for it, the rule's clock started
    // again from the next spell that isn't one (a tab not shown, comet's own layout, the window hidden keep the rule).)
    if (this.zoomAlone()) { this.offSince = null; return false; }
    this.offSince ??= now;
    if (!s || s.missing || s.machine || this.offClosed || !this.opened || this.noOpen || now - this.offSince < OFF_CLOSE_MS) return false;
    if (always || this.othersShow(s.id, true, true)) return false;
    this.offClosed = now;
    this.opened = false;
    cx.spawn(async () => { const a = await core(["close", "--space", s.id], OPEN_TIMEOUT); if (a.ok && a.answer?.kind === "open") this.share(a.answer); });
    return true;
  }
  // (F3) Back on screen: whether comet-core stopped recording the space meanwhile (offScreen).
  backOnScreen() { const c = this.offClosed ?? null; this.offSince = null; this.offClosed = null; return c; }
  // (PS) This copy no longer shows space S (ALWAYS: watched all the time): comet-core close for it when no other view
  // shows it, the answer into comet.open. Once a space.
  letGo(s, always, cx) {
    if (!this.mayLetGo(s, always)) return false;
    this.letGone = s.id;
    cx.spawn(async () => { const a = await core(["close", "--space", s.id], OPEN_TIMEOUT); if (a.ok && a.answer?.kind === "open") this.share(a.answer); });
    return true;
  }
  // ((CAP-2Cb, the lead's call 2) The one rule for letting space S go as this copy stops showing it (letGo, and main.js close
  // for a pane Herdr or a cap closed): not a remote or missing space, not watched all the time (ALWAYS, its picture's word,
  // or comet.open as comet-core last listed it), no other view showing it, not let go already.)
  mayLetGo(s, always) {
    if (!s || s.missing || s.machine || always || this.noOpen || this.letGone === s.id) return false;
    const open = shared(OPEN)?.spaces;
    if (Array.isArray(open) && open.some(x => x?.id === s.id && x.always === true)) return false;
    // ((CAP-2Cb, the review's finding 5) Nor while it's added to a view (M5: an added space stays recorded, as markSpace keeps it).)
    if (this.m.addedAnywhere?.(s.id)) return false;
    // ((FIX-2Cn) Init: a view of it holding its record (macHeld: a pane on it, or the layout's view, live or kept through a
    // switch); a mark on it no layout copy drew Init under is none.)
    if (isMac(s.id)) return !macHeld(this.token);
    return !this.othersShow(s.id);
  }
  // ((DOCK-2C2) Space ID in words: Herdr's name for it (Init for Whole Mac), "no space" for none.) ((DOCK-2C3, the review
  // of DOCK-2C2's issue 8) One Herdr no longer has: comet-core's last name for it, said closed, else "a closed space"
  // (never its raw id).)
  spaceWord(id) {
    if (!id) return "no space";
    const s = this.spaceOf(id), gone = s.missing ? this.goneName(id) : null;
    return !s.missing ? shown(String(s.name ?? id)) : gone ? `${gone} (closed)` : "a closed space";
  }
  // ((DOCK-2C2) The name comet-core last gave space ID (comet.open), once Herdr no longer has it, or null.)
  goneName(id) { const v = shared(OPEN), s = id && Array.isArray(v?.spaces) ? v.spaces.find(x => x && x.id === id) : null; return s && s.name ? shown(String(s.name)) : null; }
  // Space ID as spaces() has it (one Herdr no longer has: missing), or null.
  spaceOf(id) {
    if (!id) return null;
    // ((FTop) Whole Mac: comet-core's space `mac`, which Herdr doesn't list.)
    if (id === MAC) return { ...MAC_SPACE };
    return (spaces() ?? []).find(s => s.id === id) ?? { id, name: id, machine: null, folder: "", missing: true };
  }
  // The mark moved: what this copy kept for the space before is let go (its place was written first).
  reset() {
    this.folder = "";
    this.deep = new Set();
    this.whys = new Map();
    this.opened = false;
    this.openAt = 0;
    this.done = false;
    this.closing = false;
    this.openAgain = 0;
    this.reopened = undefined;
    this.saved = null;
    this.letGone = null;
    // ((FIX-2Cl) Init's close owed by this view (main.js loop) goes with the space it was owed for.)
    this.macOwe = false;
  }
  // The place kept for the space (comet.place.<id>): the selection and the filters' own ((B2-Xb) an old place's folder,
  // nesting and eye are boxes mode's: not read).
  restore() {
    const p = this.m.space ? shared(placeKey(this.m.space.id)) : null;
    if (p && typeof p === "object") {
      if (typeof p.sel === "string" && p.sel) this.m.sel = p.sel;
    }
    this.saved = JSON.stringify(this.place());
    this.calmSeen = clearOf(p);
  }
  // ((FIX-2Cx5, item 1) Whether RAM's Clear or Close every comet calmed this copy's space's place since the copy took it: the place
  // stamped (CALMED) other than as the copy found it. A view's own write drops the stamp, so one the copy found is an older Clear's,
  // from before it came (its voids ran as it took the place).)
  // ((FIX-2Cx6, item 5) Or the last Clear's stamp a view's write carried on (LAST_CLEAR): a Clear under the copy that another view's
  // write since would hide.)
  clearedUnder() {
    const s = this.m.space, c = s ? clearOf(shared(placeKey(s.id))) : null;
    return c !== null && c !== this.calmSeen;
  }
  // The place as kept.
  place(sel = this.m.sel ?? null) { return { sel, ...(this.m.filters?.place() ?? {}) }; }
  // Written as the filters change (each write of shared state redraws every mod: the selection
  // alone goes with them, and as the copy ends, not at each j or k), and as the copy ends.
  save() {
    const m = this.m;
    if (!m.space || m.space.missing || this.done) return;
    const v = this.place(), s = JSON.stringify(v);
    if (s === this.saved) return;
    this.saved = s;
    // ((FIX-2Cx6, item 5) The last Clear's stamp carried on (LAST_CLEAR), for the copies that took the place before it: clearedUnder.)
    const k = placeKey(m.space.id), c = clearOf(shared(k));
    setShared(k, c ? { ...v, [LAST_CLEAR]: c } : v);
  }

  // What layout() needs of the place.
  opts() { return { root: this.folder, stripW: this.m.mapW, strip: this.m.stripRoom?.() ?? true, compact: this.form === "pane" }; }
  // The folders to name with --unfold on a next call ((B2-Xb) the space's folder is the one shown: only DEEP, wantDeep's).
  unfolds() {
    if (this.noUnfold) return [];
    const out = prefixes(this.folder);
    for (const p of [...this.deep].sort()) if (!out.includes(p)) out.push(p);
    return out;
  }
  // A picture came (laid out as L): the folders to ask for now.
  took(L, cx) {
    if (this.wantDeep()) this.m.askNow();
  }

  // ---------------------------------------------------------------- the path
  // The path in the top bar, after the mark chip (which names the space): the space's folder by its own name, then
  // each folder down to the one shown.
  parts() {
    const s = this.m.space, folder = baseName(String(this.m.pic?.space?.folder ?? "").replace(/\/+$/, ""));
    const name = s ? `${folder ? shown(folder) : shown(this.m.pic?.space?.name ?? s.name)}${s.machine ? ` @${s.machine}` : ""}` : "comet";
    return [{ path: "", label: name }, ...prefixes(this.folder).map(p => ({ path: p, label: shown(baseName(p)) }))];
  }
  // A part's words on the hint line.
  partHint(path) {
    const s = this.m.space, here = path === this.folder, name = shown(this.m.pic?.space?.name ?? s?.name ?? "");
    // ((DOCK-2C4, the review of DOCK-2C3's issue 1) A gone space: no folder, nothing shown now.)
    if (path === "" && s?.missing) return { text: `${name} isn't in Herdr any more: nothing of it is shown` };
    if (path === "") {
      const where = `${name} · ${shown(tilde(s?.folder ?? "", this.m.home))}${s?.machine ? ` on ${s.machine}` : ""}`;
      return here ? { text: `${where} · the space's folder, shown now` } : { text: `${where} · the space's folder`, click: "go there" };
    }
    if (here) return { text: `${shown(path)}/ · the folder shown · a click on the part before it goes up one, on the first back to ${name}'s folder` };
    return { text: `${shown(path)}/ · a folder above the one shown`, click: "go there" };
  }

  // ---------------------------------------------------------------- the first level's folds

  // Whether comet-core knows how deep the space's files go: not at a home or / space (space.depth null).
  depthKnown() { const d = this.m.pic?.space?.depth; return d === undefined || (d !== null && Number.isFinite(Number(d))); }
  // ((B2-Xb) The tree has no nesting: live paths unfold to their file. What's still asked for with --unfold is Whole
  // Mac's first level (the E9 review's finding 6: nothing past it): at a home or / space, where comet-core lists one
  // level and counts nothing (space.depth null), the folders it folds right below the space's folder, whose reasons
  // are all `home` or `deep`, not one macOS guards (it would ask the owner) nor a deleted one, as one level, whole or not
  // at all, within BOX_BUDGET files and FOLDER_BUDGET folders. Anywhere else nothing. True when the set changed.)
  wantDeep() {
    const pic = this.m.pic, want = new Set();
    if (pic && !this.noUnfold && !this.depthKnown()) {
      const here = new Set(), level = [];
      for (const f of pic.files ?? []) {
        if (!f?.folder || !f.path || f.path.includes("/")) continue;
        here.add(f.path);
        if (!f.folded || f.gone) continue;
        const why = Array.isArray(f.why) ? f.why : null;
        if (why) this.whys.set(f.path, why);
        if (why ? !this.opens(why) : /(^|\/)\.git(\/|$)/.test(f.path)) continue;
        if (this.guarded(f.path)) continue;
        const counted = Number.isFinite(f.count) && !f.more;
        if (!(counted || f.count == null)) continue;
        level.push({ path: f.path, files: counted ? f.count : 0 });
      }
      // (Those asked for before that the picture lists open now stay asked for, or they'd fold again.)
      let files = 0, dirs = 0;
      for (const p of this.deep) if (here.has(p) && (!this.whys.has(p) || this.opens(this.whys.get(p)))) { want.add(p); dirs++; }
      if (want.size) for (const f of pic.files) if (f && !f.folder && prefixes(parentOf(f.path)).some(q => want.has(q))) files++;
      // (One with more files than the map draws can't open in place; the rest of the level opens whole or not at all.)
      const fit = level.filter(x => x.files <= BOX_BUDGET), add = fit.reduce((a, x) => a + x.files, 0);
      if (fit.length && files + add <= BOX_BUDGET && dirs + fit.length <= FOLDER_BUDGET) for (const x of fit) want.add(x.path);
    }
    const same = want.size === this.deep.size && [...want].every(p => this.deep.has(p));
    this.deep = want;
    return !same;
  }
  // Whether a fold whose reasons are WHY opens at a home or / space's first level: each of them `home` (the reason every
  // fold there gives) or `deep`. Never `big`, `guarded`, `unreadable`, `unlisted`, `ignored` nor `git`.
  opens(why) {
    const may = r => r === "deep" || r === "home";
    return why.length > 0 && why.every(may);
  }
  // A folder macOS guards (part L's list): the home's Desktop, Documents and the like, other volumes, other
  // people's homes; only where the space's folder holds them.
  guarded(path) {
    const s = this.m.space, base = String(s?.folder ?? "").replace(/\/+$/, ""), full = `${base}/${path}`, home = String(this.m.home ?? "").replace(/\/+$/, "");
    if (home && GUARDED.some(g => full === `${home}/${g}` || full.startsWith(`${home}/${g}/`))) return true;
    if (/^\/Volumes\/[^/]+/.test(full)) return true;
    return /^\/Users\/[^/]+/.test(full) && home && !(full === home || full.startsWith(`${home}/`)) && full !== "/Users/Shared" && !full.startsWith("/Users/Shared/");
  }

  // ---------------------------------------------------------------- opening and closing

  // comet-core open --space ID: the marked space's monitor is open from now until it's closed (Q, the ✕), whether or
  // not anything asks for its pictures. Its answer (every open space) goes into shared comet.open for RAM's icon.
  // A comet-core before open (bad_args) leaves the monitor as before: open while next is asked. (B1) A pane opens
  // the marked space as the layout does: the mark says what's watched.
  async open(cx) {
    const m = this.m, a = await core(["open", "--space", m.space.id], OPEN_TIMEOUT);
    if (m.closed) return { a, wait: 0 };
    if (a.ok && a.answer.kind === "open") {
      this.share(a.answer);
      this.opened = true;
      this.openAt = Date.now();
      // ((FIX-2Cn, item 2) Init: said in comet.mac's end mark (macOpened), so no other copy's round closes it under this view.)
      if (isMac(m.space?.id)) macOpened();
      return { a, wait: 0 };
    }
    if (!a.ok && a.code === "bad_args") { this.noOpen = true; return { a, wait: 0 }; }
    if (!a.ok && STOPS[a.code]) return { a, wait: STOPS[a.code] };
    // (Anything else, no_space or running say: next says it too, and is asked as before; open again a while later.)
    if (!a.ok) this.openAgain = Date.now() + OPEN_AGAIN;
    return { a, wait: 0 };
  }
  // ((ALERT-2C) comet.open as its readers take it, {at, spaces: [{id, name, always?}]}: the tabs and RAM's icon no longer
  // read a space's alerts not seen yet (no sign for them), so `unseen` isn't kept.)
  share(answer) {
    const list = (Array.isArray(answer?.spaces) ? answer.spaces : []).filter(s => s && typeof s.id === "string")
      .map(s => ({ id: s.id, name: String(s.name ?? ""), ...(s.always === true ? { always: true } : {}) }));
    setShared(OPEN, { at: Date.now(), spaces: list });
  }
  // ((TRACK-2Cf, REV-TRACK-2Cb's Low 3) Spaces IDS dropped from comet.open: their close is on its way as this copy ends,
  // its answer coming to no one (main.js close). And comet.open marked so the next copy asks comet-core's own list
  // (`ask`: askOpen), should comet-core have refused one, or its close have stopped at its timeout: no copy reads the
  // close's answer (MEM-2C3c's engine.js coreEnd), so every close marks it so. ((FIX-2Ce, item 5) openAsk, which marked it
  // alone on a close's timeout, went: its one call went with the read of the close's answer at the merge cd9f2bb0.)
  // ((TRACK-2Ch, REV-TRACK-2Cc's Nit) But for a space watched all the time: a close leaves it recorded, and comet-core's
  // answer lists it (serve's open_list), so it stays, its tab in the other views with it until RAM's next poll.)
  openWithout(ids) {
    const v = shared(OPEN), list = Array.isArray(v?.spaces) ? v.spaces : [];
    setShared(OPEN, { at: Date.now(), spaces: list.filter(s => !ids.includes(s?.id) || s?.always === true), ask: true });
  }
  // ((TRACK-2Cf) A copy starting with comet.open so marked: comet-core's own list (open, no space) asked once, written as
  // every answer is (share: unmarked).)
  askOpen(cx) {
    if (this.askedOpen || this.noOpen || shared(OPEN)?.ask !== true) return;
    this.askedOpen = true;
    this.openAskAt = shared(OPEN)?.at;
    cx.spawn(async () => { const a = await core(["open"], OPEN_TIMEOUT); if (this.m.closed) return; if (a.ok && a.answer?.kind === "open") this.share(a.answer); });
  }
  // ((FIX-2Cc, REV-MERGE-2M2j's Nit 4) And a copy that lives on, from its loop check (main.js loopCheck, each LOOP_CHECK_MS):
  // once a mark, OPEN_ASK_MS after it, so RAM's icon and the tabs list again a space comet-core still records (it refused
  // that close) before the next copy starts; its answer written only if comet.open is still that mark (a newer write,
  // another close's, wins). (By then the close on its way has said its line to serve, which comet-core does within
  // milliseconds of starting, and serve's engine answers in turn, so the list comes after that close: engine.js
  // CORE_END_MS.)
  askOpenLive(cx) {
    const v = shared(OPEN);
    if (v?.ask !== true || this.noOpen || this.openAskAt === v.at || Date.now() - (Number(v.at) || 0) < OPEN_ASK_MS) return;
    this.openAskAt = v.at;
    cx.spawn(async () => { const a = await core(["open"], OPEN_TIMEOUT); if (this.m.closed || shared(OPEN)?.at !== v.at) return; if (a.ok && a.answer?.kind === "open") this.share(a.answer); });
  }
  // ((FIX-2Ch, REV-FIX-2Cc's issues 1 and 2; the lead's call) A copy that lives on, from its loop check (main.js loopCheck):
  // Init's round (macRound) for comet.mac's mark about OPEN_ASK_MS after the view of Init that left it ended (a timer armed
  // for that moment), one copy for them all (BUSY: another's claim holds it), ROUND_AGAIN_MS after a round that got no list;
  // at most one of this copy's at a time (MAC_RUN: a stamp, as a cut-off round never ends).
  macLive(cx) {
    const f = macPending(), m = this.m;
    if (!f || m.closed) return;
    const now = Date.now(), due = Math.max(Number(f.at) + OPEN_ASK_MS, f.failed ? Number(f.failed) + ROUND_AGAIN_MS : 0);
    if (now < due) { if (this.macDue !== due) { this.macDue = due; cx.timer.after(due - now, cx => this.macLive(cx)); } return; }
    if (now - (this.macRun ?? -Infinity) < ROUND_STALE_MS) return;
    this.macRun = now;
    cx.spawn(async () => { await macRound(isMac(m.space?.id) ? m : null, { busy: true, nav: this }); this.macRun = null; });
  }
  // ((FIX-2Cj, REV-FIX-2Ch's issue 2) Whether no view shows Init's record now, for Init's round to close Init in comet-core
  // (macRound): this copy's own view not on Init with Init opened (Init's next view, before its open, closes it
  // under itself and opens a fresh one), no other view showing Init (the mark counting, but for the layout's own copy on
  // Init, whose view it is; any pane comet.panes names that Herdr still has, on screen or not): mayLetGo's rule, asked as
  // the round would close. (Init is never added to a view: join.js joinMark; every comet-core with Init's track has open
  // and close.)
  // ((FIX-2Cl, REV-FIX-2Cj's issue 1) For the layout's own copy on Init the mark counts too when it's the one kept through
  // the end F marks (markKept: its stamp unchanged since F was written): ← RAM ends the layout's copy and keeps the mark,
  // and the copy made when he comes back, on Init but not opened yet, took itself for Init's next view and closed Init
  // under itself when no other comet copy had lived on, so its record (files, processes) was gone. A mark moved onto Init
  // after F (and any at a new VM's start) is Init's next view still: not counted, Init closed before its open. F: comet.mac's
  // mark, done or not (a close owed after another copy's round ended it: main.js loop).)
  // ((FIX-2Cn, the lead's item 2) For every copy the same rule (macShown): the layout's view counts only when it was kept
  // through F's end (the mark named Init with its stamp then, and its record: keptView), and a pane on Init only once it has
  // opened Init since (F's `opened`). Every other copy counted the mark whenever it named Init, so with a mark moved onto Init
  // after the end (serve down at his close, Init marked on RAM, serve back, a pane on rift running the round before the
  // layout's copy reached Init) the round closed nothing and the layout, Init's next view, opened the record from before his
  // close; and it counted a pane that had come to Init after the end and not opened it (FIX-2Cl's race, its third view).)
  macUnshown(f = forgetIn(shared(MAC_CHANGED))) {
    if (isMac(this.m.space?.id) && this.opened) return false;
    return !macShown(f);
  }
  // Whether the copy may open the space (not once the owner closed it here, nor while it's closing it).
  mayOpen() { return !this.opened && !this.noOpen && !this.done && !this.closing && Date.now() >= this.openAgain; }
  // Q and the ✕: the marked space's monitor closed (comet-core close --space ID, comet.open from its answer), the mark
  // cleared (every copy then shows the plain grid), ((DOCK-2C) the panes showing it left showing nothing: emptyPanes),
  // the space's place forgotten but the nesting, its view removed. The layout stays, showing the plain grid; q goes back
  // and keeps the mark.
  // ((TRACK-2Cc, REV-TRACK-2C's Low 7; the lead: "forget at once on the ask, then close in the engine") What the view
  // watched is forgotten as Q is pressed (the mark, the track, what narrowed it, its view; for Init its terminals), the
  // engine asked after: a copy that ended before comet-core answered (← RAM a moment after Q) forgot nothing before, and
  // its end at the switch kept it all. The panes showing it are emptied once comet-core has answered (comet.open from the
  // answer first, so they don't close the space again: main.js follow), or as this copy ends meanwhile (ENDING, main.js
  // close). A close comet-core refuses leaves the space recorded (its tab stays, its ✕ asks again), and says why.
  close(cx) {
    const m = this.m, s = m.space;
    if (this.closing) return;
    // (While a dock waits for its pane: closing now would leave that pane unrecorded, so it couldn't be closed.)
    if (this.docking) { m.say("Putting the monitor beside your terminal: its \u2715 closes it once its pane is there", cx, () => Boolean(this.docking)); return; }
    // ((PS) In a pane: that pane alone.)
    if (this.form === "pane") { this.closePane(cx); return; }
    // ((ALERT-2Cc, HANDTEST-2C's finding) What really lists them in tree mode's bar: "…" › Marked space.)
    if (!s) { m.say(`No space is marked: ${m.treeOn() ? "\u2026 \u203a Marked space" : "the chip at the top left"} lists the spaces to mark one`, cx, () => !markOf()); return; }
    if (s.missing || m.state === "remote") { this.unmark(s.id); this.emptyPanes(s.id); this.forgetShown(s.id); calmPlace(s.id); return; }
    this.closing = true;
    this.done = true;
    // ((TRACK-2Cb) Its place: what narrowed the view forgotten, the rest as it was (calmPlace).)
    calmPlace(s.id);
    // (The view kept for the space forgotten, the layout's and a pane's; the canvas writes it no more.)
    m.canvas?.forget();
    for (const k of viewKeys(s.id)) setShared(k, null);
    this.unmark(s.id);
    // ((TRACK-2C) And the terminal it tracked there; (TRACK-2Cc) Init's terminals, those it knows sent at once; ((TRACK-2Cf)
    // not for an Init watched all the time: spared (macAlways), and said.)
    this.forgetShown(s.id);
    if (isMac(s.id)) { if (macAlways(m)) m.say(MAC_KEPT, cx, () => macAlways(m)); else macForget(m.macTerms ?? null); }
    this.ending.add(s.id);
    cx.spawn(async cx => {
      const a = this.noOpen ? { ok: true, answer: null } : await core(["close", "--space", s.id], OPEN_TIMEOUT);
      this.closing = false;
      if (m.closed) return;
      this.ending.delete(s.id);
      // (No engine: nothing is watched; a comet-core before close: the monitor closes as it did, when next stops.)
      if (!(a.ok || a.code === "no_engine" || a.code === "bad_args")) {
        const why = a.code === "timeout" ? `comet-core took longer than ${a.secs} s to answer and was stopped` : trouble(a.code ?? "garbled", a, m.platform).hint;
        m.say(`comet still records ${shown(s.name)}: ${why}`, cx);
        return;
      }
      if (a.ok && a.answer?.kind === "open") this.share(a.answer);
      this.emptyPanes(s.id);
    });
  }
  // (PS) Q and the ✕ in a pane: this pane alone closes, by its id (one alone in its space's only tab stays and says so,
  // (DOCK-2C) its point dropped so it shows nothing more); its space closes in the engine only when no other view shows it (the
  // mark, another pane) and it isn't watched all the time, its place then forgotten but the nesting (as the layout's Q
  // forgets it). The mark stays.
  closePane(cx) {
    const m = this.m, s = m.space, always = Boolean(m.always ?? m.pic?.space?.always);
    // ((FIX-2Cn) On Init, by mayLetGo's rule for it (macHeld).)
    const last = Boolean(s && !s.missing && m.state !== "remote" && !always && !(isMac(s.id) ? macHeld(this.token) : this.othersShow(s.id)));
    // ((TRACK-2Cf) Init watched all the time: spared (macAlways), said when the pane stays.)
    const keepMac = isMac(s?.id) && macAlways(m);
    this.closing = true;
    cx.spawn(async cx => {
      const a = !last || this.noOpen ? { ok: true, answer: null } : await core(["close", "--space", s.id], OPEN_TIMEOUT);
      this.closing = false;
      if (m.closed) return;
      if (!(a.ok || a.code === "no_engine" || a.code === "bad_args")) {
        const why = a.code === "timeout" ? `comet-core took longer than ${a.secs} s to answer and was stopped` : trouble(a.code ?? "garbled", a, m.platform).hint;
        m.say(`The monitor stays open: ${why}`, cx);
        return;
      }
      if (a.ok && a.answer?.kind === "open") this.share(a.answer);
      if (last) this.letGone = s.id;
      this.done = true;
      // ((TRACK-2C) The terminal it tracked goes with it, whatever else shows its space (the mark stays: the layout's).)
      // ((TRACK-2Cb) And what narrowed it, its space's place calmed whatever else shows the space (another view's own stays
      // in that view: main.js close writes the layout's back as it switches away).)
      // ((TRACK-2Cc) And on Init the terminals it records, whatever else shows Init (macForget).) ((TRACK-2Cf) But not on an
      // Init watched all the time (keepMac, above).) ((FIX-2Cn) Those another view of Init records spared (macOthers): every
      // one while another pane shows Init, else the layout's view's, live or kept through a switch.)
      // ((FIX-2Cq) But not while the layout's view of its space, live or kept through a switch, shows that track (forgetEnded),
      // and the kept layout's own narrowing put back (calmEnded).) ((FIX-2Cx6, item 3 (a)) Nor while another comet pane shows its space:
      // the place keeps the narrowing the views share (calmEnded's TOKEN, this pane's own record not counted).)
      this.forgetEnded(s?.id);
      calmEnded(s?.id, this.token);
      if (isMac(s?.id) && !keepMac) macForget(m.macTerms ?? null, OPEN_TIMEOUT, 2, macOthers(this.token));
      if (last) {
        m.canvas?.forget();
        for (const k of viewKeys(s.id)) setShared(k, null);
      }
      // (Closed: its record goes ((CAP-2Ce) every record naming its pane, at once: shutDone); left standing: kept, (DOCK-2C)
      // showing nothing.) ((CAP-2Cg) Closed, it draws nothing from now: main.js shutting.)
      const t = this.token, r = t ? record()[t] : null;
      if (this.closeMine(cx)) { if (r) shutDone(r.pane); }
      else { if (r && typeof r === "object") setShared(PANES, { ...record(), [t]: unpointed(r) }); if (keepMac) m.say(MAC_KEPT, cx, () => macAlways(m)); }
    });
  }
  // (B1) The @ list's Enter: space ID (named NAME) marked. comet-core close for the space marked before (unless
  // it's watched all the time: its record goes on), comet-core open for ID, then comet.mark written: every copy moves
  // to ID at once (main.js follow()). A failed open still marks it: the copies show why and open it again.
  markSpace(id, name, cx, then = null) {
    const m = this.m, old = markOf();
    if (old === id) { m.say(`${name} is the marked space already`, cx, () => markOf() === id); return; }
    // ((MOD-2C1, REV-MOD-2C finding 10) A stamp, not a flag: a mark cut off after one of its awaits (no finally runs) left it
    // set, and every mark after it did nothing for the view's life. Past MARK_STALE_MS it's free.)
    if (this.marking && Date.now() - this.marking < MARK_STALE_MS) return;
    this.marking = Date.now();
    cx.spawn(async cx => {
      try {
        // ((PS) Nor while a pane shows it: each pane shows its own space.)
        // ((M5, the lead's answer to C2) Nor while it's added to a view: an added space stays recorded (main.js addedAnywhere).)
        const keepOld = Boolean(old && ((old === m.space?.id && (m.always ?? m.pic?.space?.always)) || this.othersShow(old, false) || m.addedAnywhere?.(old)));
        if (old && !keepOld && !this.noOpen) { const a = await core(["close", "--space", old], OPEN_TIMEOUT); if (a.ok && a.answer?.kind === "open") this.share(a.answer); }
        // ((TRACK-2Cc) Init so left, no other view showing it: the terminals it records stop too (macForget), as the
        // track of a space no view shows goes (main.js render). ((TRACK-2Cf) Not when it's watched all the time: KEEP_OLD
        // holds that for the Init shown here, macAlways (comet.open just written from the close's answer) otherwise.)
        if (old && !keepOld && isMac(old) && !macAlways(m)) await macForget(isMac(m.space?.id) ? m.macTerms ?? null : null);
        if (!this.noOpen) { const a = await core(["open", "--space", id], OPEN_TIMEOUT); if (a.ok && a.answer?.kind === "open") this.share(a.answer); }
        if (m.closed) return;
        setShared(MARK, { space: id, at: Date.now() });
        m.say(`${name} is marked: comet shows it`, cx, () => markOf() === id);
        then?.(cx);
      } finally { this.marking = false; }
    });
  }
  // (FTop) A tab's ✕ for space ID (NAME), not the layout's own: comet-core stops recording it (close, its answer into
  // comet.open), the mark cleared when it names it, ((DOCK-2C) every pane showing it left showing nothing: emptyPanes,
  // this one too when it does).
  stopSpace(id, name, cx) {
    const m = this.m;
    // ((TRACK-2Cc) What its views watched forgotten at once, as Nav close does it (the lead: "forget at once on the ask, then
    // close in the engine"): the mark when it names it, the terminal tracked there, ((TRACK-2Cb) what narrowed its views
    // (calmPlace; a view showing it, moved to no space, writes none of it back: main.js follow)), for Init its terminals
    // (macForget); the panes showing it emptied once comet-core answers, or as this copy ends first (ENDING).
    // ((TRACK-2Cf) Not the terminals of an Init watched all the time (its tab has no ✕ then, tabs.js tabsOf, unless comet.open
    // lacks the word: KEPT, macAlways), and said.)
    this.unmark(id);
    this.forgetShown(id);
    calmPlace(id);
    const kept = isMac(id) && macAlways(isMac(m.space?.id) ? m : null);
    if (isMac(id) && !kept) macForget(isMac(m.space?.id) ? m.macTerms ?? null : null);
    this.ending.add(id);
    cx.spawn(async cx => {
      const a = this.noOpen ? { ok: true, answer: null } : await core(["close", "--space", id], OPEN_TIMEOUT);
      if (m.closed) return;
      this.ending.delete(id);
      if (!(a.ok || a.code === "no_engine" || a.code === "bad_args" || a.code === "no_space")) {
        const why = a.code === "timeout" ? `comet-core took longer than ${a.secs} s to answer and was stopped` : trouble(a.code ?? "garbled", a, m.platform).hint;
        m.say(`comet still records ${name}: ${why}`, cx);
        return;
      }
      if (a.ok && a.answer?.kind === "open") this.share(a.answer);
      this.emptyPanes(id);
      m.say(kept ? MAC_KEPT : `comet stopped recording ${name}`, cx, kept ? () => macAlways(m) : null);
    });
  }
  // The mark cleared, when it still names space ID (another copy may have moved it meanwhile).
  unmark(id) { if (markOf() === id) setShared(MARK, null); }
  // ((TRACK-2C) A view of space ID closing: the terminal it tracked there forgotten (comet.track names its space).)
  // ((MERGE-2M2j, joining CAP-2Cj and TRACK-2C) But not one tracked since SINCE (a pane's end: when its close was asked,
  // closingAsked): another view's, which goes on. A pick in a pane that came back closes the other comet panes at once
  // (capTo) and a HEAP row let go on it tracks its terminal in the same turn (main.js heapUp), so the closed pane's end,
  // on the space just picked, forgot the tracking the pick had just begun.)
  forgetShown(id, since = null) { const t = trackOf(); if (id && t && t.space === id && !(since !== null && trackSince() >= since)) setShared(TRACK, null); }
  // ((FIX-2Cq; the lead's call: the same rule as Init's terminals) A pane's view of space ID ended (main.js close, closePane):
  // the terminal tracked there forgotten as forgetShown does, but not while the layout's view of ID, live or kept through a
  // switch (comet.layout under the mark's stamp), shows that same track (layoutShows).
  // ((FIX-2Cx7, item 1; REV-FIX-2Cx6's issue 4; the lead's rule: closing a view forgets a track only when no live view and no kept
  // layout shows that space with that track) Nor while another comet pane shows ID (panesOn, this pane's own record not counted;
  // one whose copy's close() has begun isn't one): it draws the track on ID. P and Q docked on rift, T3 let go on either, Herdr
  // closed Q: P's tracking chip went and comet.track was none (the review's probes qt, qt2).)
  forgetEnded(id, since = null) { const t = trackOf(); if (t && t.space === id && (layoutShows(id, t) || panesOn(id, this.token))) return; this.forgetShown(id, since); }
  // ((TRACK-2C) The spaces IDS (freshForget's) comet-core stops recording, each answer into comet.open; one it no longer
  // has (no_space), or no engine, is nothing to close.) ((TRACK-2Cc) And with MAC (that start: freshForget answered, the
  // first copy of the VM) the terminals Init records: each is from before the VM (a quit closed every view, and only comet
  // records terminals in Init), so all stop (macForget; (FIX-2Ch) Init's round now).) ((TRACK-2Cf) But not when Init is
  // watched all the time: a fresh start spares it, as it spares every space watched all the time (freshForget); comet-core
  // asked, since comet.open is from before the VM (macAlwaysNow).)
  closeLeft(ids, cx, mac = false) {
    // ((FIX-2Ch) Init's round (macRound: freshForget marked it), which asks the pin first.)
    if (mac) cx.spawn(async () => { await macRound(null); });
    if (!Array.isArray(ids) || !ids.length || this.noOpen) return;
    cx.spawn(async () => { for (const id of ids) { const a = await core(["close", "--space", id], OPEN_TIMEOUT); if (this.m.closed) return; if (a.ok && a.answer?.kind === "open") this.share(a.answer); } });
  }
  // ((DOCK-2C) A docked pane closes only by its own ✕.) Space ID's monitor closed elsewhere (the layout's Q, a tab's ✕):
  // every pane comet.panes names that Herdr still has and that shows ID left standing, its point dropped, so it shows
  // nothing until a space is picked in its @ list; the others as they are; the records of panes Herdr no longer has
  // dropped.
  emptyPanes(id) {
    const all = new Set((panes() ?? []).map(p => p.pane)), rec = record(), next = {};
    for (const [t, r] of Object.entries(rec)) if (r && typeof r === "object" && all.has(r.pane)) next[t] = paneShows(r) === id ? unpointed(r) : r;
    if (JSON.stringify(next) !== JSON.stringify(rec)) setShared(PANES, next);
  }
  // pane.close {pane}, but not for a pane alone in its space's only tab: Herdr would close the space with it,
  // asking the owner first ("Close space?"). Such a pane stays, saying its monitor is closed. True when closed.
  shut(pane, cx) {
    const all = panes() ?? [], info = all.find(p => p.pane === pane);
    if (!info || this.lone(pane)) return false;
    // ((FIX-2Co) Herdr's words for a refusal kept (shutWhy) for a move's note on its new pane (moved()).)
    try { run("pane.close", { pane }); return true; } catch (err) { this.shutWhy = hostWords(err); this.m.say(`Couldn't close a pane of this monitor: ${hostWords(err)}`, cx); return false; }
  }
  // Whether PANE is alone in its space's only tab (closing it would close the space). ((CAP-2Cb, the review's finding 4)
  // GOING: panes a close was asked for and Herdr may still list, gone already.) ((CAP-2Cl) GROWS: a space a dock not made
  // yet adds a tab to (a New tab row's), counted with that tab: a pane alone in its only tab now isn't alone after it.)
  // ((CAP-2Cm, REV-CAP-2Ck's Low 1 and probe 49) A tab whose every pane Herdr lists is going is gone too: Herdr closes a tab
  // with its only pane (v0.1.21 window.rs pane.close → tab.close), so of two comet panes each alone in a tab of a two-tab
  // space one cap run closed both, and once Herdr took the first, the second's close was Herdr's "Close space?". (A tab Herdr
  // lists no pane in counts as there.) GOING defaults to the closes either mod asked (closingSet()), for every closer that
  // asks lone(): its ✕ or Q, a move's old pane, the caps.)
  lone(pane, going = closingSet(), grows = null) {
    const all = panes() ?? [], info = all.find(p => p.pane === pane);
    if (!info) return false;
    const stays = p => p.pane !== pane && !going?.has(p.pane);
    if (all.some(p => p.tab === info.tab && stays(p))) return false;
    const space = (spaces() ?? []).find(s => (s.tabs ?? []).some(t => t.id === info.tab));
    const tabs = space ? (space.tabs ?? []).filter(t => t.id === info.tab || !all.some(p => p.tab === t.id) || all.some(p => p.tab === t.id && stays(p))).length : 1;
    return tabs + (grows !== null && space?.id === grows ? 1 : 0) <= 1;
  }
  closeMine(cx, mine = this.myPane()) {
    if (!mine || !this.shut(mine, cx)) {
      // (No record of its own pane: it can't close itself; or it's its space's only pane, which comet leaves, as
      // closing it would close the space: each says so, and Herdr's own pane close takes it away.) ((DOCK-2C) It shows
      // no space from now (its point is dropped), so a space picked in its @ list, the same one too, shows again.)
      const m = this.m;
      m.state = mine && this.lone(mine) ? "lone" : "closed";
      // ((FIX-2Co, its survey of the stub's rules) And the space it showed let go here as follow() leaves one: its loop's
      // generation ended (woken: an ask on its way is given up), its place among the space's Feed holders and its logs let go.
      // Its answer on its way (comet-core's next waits up to 20 s) was taken after this: the pane he had just closed drew that
      // space's picture again, "ok" with no space, and stayed so; a check saw it once he pressed the ✕ where Herdr draws it.)
      m.gen++; m.looping = false; m.wake?.();
      m.logsLeave(); m.bookLeave(); m.book = m.newBook(null);
      m.space = null;
      m.pic = null;
      m.L = null;
      // ((FIX-2Cz, item 4; REV-FIX-2Co's issue 4) And the rest follow() lets go of with the space before (main.js follow: its
      // seq and run, the tree a held layout stood for, the flow's layout, picture and lights; after the memos, spaceLeft: the
      // raw picture, the files Inspector's caches, the live counts, the rows' life records and the list's places): kept, the
      // pane held its old space's raw picture (about 1.5 MiB on his reel) and the rest for as long as it stayed.)
      m.seq = null; m.run = null; m.treeReal = null; m.flow?.letGo();
      // ((DOCK-2C2, the review of MOD-2C2's finding 3) The ⚠ memo lets the picture go with it, at once.)
      m.alertsMoved();
      m.spaceLeft();
      // ((FIX-2Cz3, item 3; REV-FIX-2Cz's issue 4) And the filters, as follow() resets them: their visible set, the picture it
      // was made from, the set drawn and the Health (its picture, its index, its boxes). Kept, rift's last picture stayed
      // reachable through them for as long as the pane stayed.)
      m.filters.reset();
      m.sel = null;
      m.refresh({ top: true, map: true, insp: true, hint: true }, cx);
      return false;
    }
    return true;
  }
  // A picture's space.open: false while the space's monitor isn't open (closed elsewhere: RAM's icon menu). The copy
  // still showing it REOPEN_WAIT later ((PS) the layout: the mark names it; a pane: it's still the pane's), it opens
  // it again; a move of the mark closes the old space before it writes the new mark, and the copy has followed by then.
  checkOpen(pic, cx) {
    if (pic?.space?.open !== false || !this.opened || this.done || this.closing) return;
    // (At most once in 10 s: a comet-core that kept saying false would have it asked again and again.)
    if (Date.now() - (this.reopened ?? -Infinity) < 10000) return;
    this.reopened = Date.now();
    const id = this.m.space?.id;
    cx.timer.after(REOPEN_WAIT, () => {
      if (this.m.closed || this.done || this.closing || this.m.space?.id !== id || this.want() !== id) return;
      this.opened = false;
      this.m.askNow();
    });
  }

  // ---------------------------------------------------------------- the pane form

  // This pane copy's own pane: comet.panes under its props' dock token (the record can come a moment after the
  // copy starts: the copy reads it again as shared state changes). Whoever acts on it checks panes() (shut()).
  myPane() {
    if (this.form !== "pane" || !this.token) return null;
    const r = record()[this.token];
    return r && typeof r.pane === "string" ? r.pane : null;
  }
  // The pane it was docked beside, while it's there.
  beside() {
    const r = this.token ? record()[this.token] : null;
    return r && typeof r.beside === "string" && (panes() ?? []).some(p => p.pane === r.beside) ? r.beside : null;
  }
  // The pane on screen: its tab the one shown, in a layout that shows tabs (not the monitor's own), the window
  // not hidden. A pane's copy outlives a layout switch (Herdr keeps a tab's mod panes), so it stops asking while
  // it's off screen.
  // ((POLISH-2Cd, REV-POLISH-2Cb's issue 1) Nor while another pane of its tab is zoomed: Herdr draws only the zoomed pane
  // of a tab then (herdr-app model.rs Tab::shown; panes() says which, `zoomed`), so this one isn't drawn, as in a tab not
  // shown.)
  onScreen() {
    if (this.form !== "pane") return true;
    if (shared("layout") === "comet" || hostWindow()?.visible === false) return false;
    const list = panes() ?? [], p = this.myPane(), info = p ? list.find(x => x.pane === p) : null, tab = shownTab();
    if (info && list.some(x => x.tab === info.tab && x.zoomed === true && x.pane !== p)) return false;
    return !info || !tab || info.tab === tab;
  }
  // ((POLISH-2Ce, the lead's call on REV-POLISH-2Cc's issue 3) Off screen only because another pane of its own tab is zoomed:
  // its tab shown, in a layout that shows tabs, the window shown. Not drawn, so it draws and asks nothing as off screen
  // (onScreen), but its space stays recorded as if it were shown (offScreen's 25 s rule, the loop's opening).)
  zoomAlone() {
    if (this.form !== "pane" || shared("layout") === "comet" || hostWindow()?.visible === false) return false;
    const list = panes() ?? [], p = this.myPane(), info = p ? list.find(x => x.pane === p) : null, tab = shownTab();
    return Boolean(info && tab && info.tab === tab && list.some(x => x.tab === info.tab && x.zoomed === true && x.pane !== p));
  }
  // Whether a popup closing over this copy (shared comet.kb) gives it the keyboard: the layout's always; a pane's
  // only while it's the focused pane (the owner was in it).
  mayTakeKeys() { const p = this.myPane(); return this.form !== "pane" || (p != null && focused()?.pane === p); }
  // ⤢ in a pane's top bar: the monitor in its own layout (as ^b M; it shows the mark too), and back from there to this layout.
  // ((F3, the owner's "I'm okay with your suggestions") The pane's space marked first, so the layout shows the same space.)
  toLayout(cx) {
    const m = this.m, s = m.space;
    if (!s || s.missing) return;
    const here = shared("layout");
    const go = cx => {
      try {
        if (typeof here === "string" && here && here !== "comet") setShared(BACK, here);
        run("layout.switch", { name: "comet" });
      } catch (err) { m.say(`Couldn't open the monitor's layout: ${hostWords(err)}`, cx); }
    };
    if (markOf() !== s.id) this.markSpace(s.id, s.name, cx, go); else go(cx);
  }
  // The copy ends: its place written; a pane's entry in comet.panes dropped once its pane is gone. ((SHARE-2C) And every
  // record whose pane Herdr no longer has (prunePanes).)
  ended() {
    this.save();
    prunePanes();
    if (this.form !== "pane" || !this.token) return;
    const rec = record(), r = rec[this.token];
    if (r && !(panes() ?? []).some(p => p.pane === r.pane)) { const next = { ...rec }; delete next[this.token]; setShared(PANES, next); }
  }
  // ((CAP-2Ch, REV-CAP-2Cg's Nit 3; the lead's call) This pane copy's own pane (ownPane), whose close was asked SHUT_WAIT_MS
  // ago or more, while Herdr still lists it (ALL: panes()): a close Herdr never carries out (main.js unshut). Nothing counts
  // it as closing from now: its CLOSING mark and its comet.closing entry go (RAM's reader and every copy's watch see a comet
  // pane again), and its record comes back as this copy last read it (ownRec), its point dropped, so it shows nothing and
  // its ✕ and @ list work again; its `at` keeps its age in the cap's watch (no `at`: its first sighting, kept while Herdr
  // lists it, capWatch). ((CAP-2Ci, the lead's call 1) Marked as come back (`back`, cameBack): the caps leave it alone until
  // he acts on it. A record that names the pane already (one written meanwhile) gets the mark too.)
  // ((CAP-2Ck, REV-CAP-2Ch's Nit 1) Its own record (under its own token) is written back whenever it has none, beside such a
  // record too: with another token's record alone, this copy didn't know its pane (myPane), so its ✕ asked no close while
  // its hint line said "its ✕ closes it", and a pick said it didn't know its own pane. And every record it marks loses its
  // point, as its own does: the pane shows no space, as its hint line says, and nothing reads it as showing one.)
  // ((CAP-2Cm, REV-CAP-2Ck's Low 1; the lead's call) One alone in its space's only tab too: its close may have been Herdr's
  // "Close space?", and its copy calls this only once Herdr shows that question no more (main.js unshut), so it never draws
  // blank for good after his No. (CAP-2Ck's rule, nothing while Herdr lists it so, kept such a pane blank, its ✕ and @ list
  // gone, until a pane or tab joined its space.))
  // An empty list from Herdr tells nothing: not now. Whether it still listed the pane.
  keptOpen(all = panes() ?? []) {
    const pane = this.ownPane;
    if (typeof pane !== "string" || !pane || !Array.isArray(all) || !all.some(p => p?.pane === pane)) return false;
    CLOSING.delete(pane);
    const v = closingsOf();
    if (Object.prototype.hasOwnProperty.call(v, pane)) { const n = { ...v }; delete n[pane]; setShared(CLOSINGS, n); }
    const t = this.token, r = this.ownRec, rec = record(), now = Date.now();
    const named = Object.keys(rec).filter(k => rec[k] && typeof rec[k] === "object" && rec[k].pane === pane);
    const own = t && r && typeof r === "object" && r.pane === pane && !rec[t] ? { [t]: { ...unpointed(r), back: now } } : null;
    // (A new record goes onto the records whose pane Herdr lists, as a dock's does: liveRecords.)
    if (named.length || own) setShared(PANES, { ...(own ? liveRecords(all) : rec), ...Object.fromEntries(named.map(k => [k, { ...unpointed(rec[k]), back: now }])), ...own });
    return true;
  }

  // ---------------------------------------------------------------- docking

  // Dock where?'s "Beside the terminal you came from" (the layout's): this monitor as a pane beside the pane the owner
  // was in (pane.split right, mod comet, props {dock: a new token}), the keyboard back to that pane (pane.focus), then
  // back to comet.back's layout. ((DOCK-2C) In every state, nothing marked, the space not open yet, a remote or missing
  // one, comet-core not answering: the new pane opens empty, showing nothing until a space is picked in its @ list, so
  // nothing of the layout's is its business. No focused pane: dockNowhere.) Herdr's run() only queues commands, so the
  // new pane (the comet pane panes() didn't list before, in that tab) is looked for as Herdr makes it, recorded in
  // comet.panes {token: {pane, beside}}, and only then the layout switch (it ends this copy). One pane a tab: where that
  // tab has one, that pane gets the keyboard instead (it takes it as it becomes the focused pane: main.js render()).
  dock(cx) {
    const m = this.m;
    if (this.form === "pane") { m.say("This monitor is already beside a terminal: Dock where? moves it to another tab (Herdr's dots at the top of its pane move it in its tab)", cx); return; }
    if (this.docking) return;
    const f = focused(), beside = f?.pane ?? null, before = panes() ?? [];
    if (!beside) { this.dockNowhere(f, before, cx); return; }
    const tab = before.find(p => p.pane === beside)?.tab ?? f.tab, now = new Set(before.map(p => p.pane));
    const rec = record(), keep = {};
    for (const [t, r] of Object.entries(rec)) if (r && typeof r === "object" && now.has(r.pane)) keep[t] = r;
    if (JSON.stringify(keep) !== JSON.stringify(rec)) setShared(PANES, keep);
    // ((Fix 2) Any comet pane in that tab, whatever it shows, as moveTo() has it.)
    const there = Object.values(keep).find(r => before.find(p => p.pane === r.pane)?.tab === tab);
    try {
      if (there) {
        run("pane.focus", { pane: there.pane });
        run("layout.switch", { name: m.backTo() });
        return;
      }
      // ((DOCK-2C) Its props name no space: it shows none until one is picked.)
      const token = newToken();
      run("pane.split", { direction: "right", pane: beside, mod: "comet", props: { dock: token } });
      pend(token, { tab, beside, before: now });
      run("pane.focus", { pane: beside });
      this.docking = { token, beside, tab, now, tries: 0 };
      cx.timer.after(DOCK_STEP, cx => this.docked(cx));
    } catch (err) { m.say(`Couldn't put it beside your terminal: ${hostWords(err)}`, cx); }
  }
  // (DOCK-2C) Docking with no focused pane (Herdr v0.1.21 reports none while it has no space at all, or while a layout's
  // own terminal block has the keyboard): a new tab of the monitor in the space shown (Dock where?'s New tab: tab.new
  // with the comet mod), else, with no space at all, a new space (space.new: Herdr starts one so for a new tab asked with
  // no space open) and the monitor beside its terminal once that's there (docked()), the keyboard back to it.
  dockNowhere(f, before, cx) {
    const m = this.m, now = new Set(before.map(p => p.pane)), P = this.dockPlace(f), sp = P.sp ?? null;
    try {
      // ((DOCK-2C2, the review's finding 7) A space with a comet pane already: that pane gets the keyboard, as a tab's
      // does (dock()), and the layout goes back; no second comet tab at each press.)
      if (P.kind === "there") {
        run("pane.focus", { pane: P.there.pane });
        run("layout.switch", { name: m.backTo() });
        return;
      }
      if (sp) {
        const token = newToken(), tabs = tabsNow(before);
        run("tab.new", { space: sp.id, mod: "comet", props: { dock: token } });
        pend(token, { before: now, tabs });
        this.docking = { token, beside: null, tab: null, tabs: new Set(tabs), now, tries: 0 };
      } else {
        run("space.new", {});
        this.docking = { fresh: true, now, tries: 0 };
      }
      cx.timer.after(DOCK_STEP, cx => this.docked(cx));
    } catch (err) { m.say(`Couldn't dock the monitor: ${hostWords(err)}`, cx); }
  }
  // ((DOCK-2C2) Where the layout's dock goes now, as dock() and dockNowhere() choose it (F: focused()): {kind: "beside"}
  // beside the focused pane; {kind: "there", there} the comet pane already in its tab (or, with no pane focused, in the
  // space shown), which gets the keyboard; {kind: "tab", sp} a new tab in space SP; {kind: "space"} a new space.)
  // ((DOCK-2C3, the review of DOCK-2C2's issue 7) With no pane focused, the comet pane in the tab on screen first (F's
  // tab, else the space's selected one), then any other of the space's: pane.focus shows the pane's tab.)
  dockPlace(f = focused()) {
    const before = panes() ?? [], tabOf = id => before.find(p => p.pane === id)?.tab;
    const recs = Object.values(record()).filter(r => r && typeof r === "object" && before.some(p => p.pane === r.pane));
    if (f?.pane) {
      const tab = tabOf(f.pane) ?? f.tab, there = recs.find(r => tabOf(r.pane) === tab);
      return there ? { kind: "there", there } : { kind: "beside" };
    }
    const list = spaces() ?? [], sp = list.find(s => s.id === f?.space) ?? list.find(s => s.active) ?? list[0] ?? null;
    if (!sp) return { kind: "space" };
    const tabs = new Set((sp.tabs ?? []).map(t => t.id)), onScreen = f?.tab && tabs.has(f.tab) ? f.tab : (sp.tabs ?? []).find(t => t.active)?.id ?? null;
    const there = recs.find(r => onScreen && tabOf(r.pane) === onScreen) ?? recs.find(r => tabs.has(tabOf(r.pane)));
    return there ? { kind: "there", there, sp } : { kind: "tab", sp };
  }
  // ((DOCK-2C2, the review's finding 4) Dock where?'s first row in the layout, by where it docks now (dockPlace()): its
  // label and its words on the hint line.)
  besideRow(P = this.dockPlace()) {
    const name = P.sp ? shown(String(P.sp.name ?? P.sp.id)) : null;
    // ((CAP-2C) A comet pane elsewhere: the dock moves comet (PANE_CAP), the label says so and the hint names it.)
    const moves = this.movesWords(P);
    if (moves && P.kind === "beside") return { label: "Move comet beside the terminal you came from", hint: { text: `Move comet beside the terminal you came from, as a pane: it opens empty${moves}`, click: "move it there" } };
    if (moves && P.kind === "tab") return { label: `Move comet to a new tab in ${name}`, hint: { text: `No pane is focused: move comet to a new tab in ${name}: it opens empty${moves}`, click: "move it there" } };
    if (P.kind === "beside") return { label: "Beside the terminal you came from", hint: { text: "Dock an empty comet beside the terminal you came from, as a pane (Herdr's dots at its top move it in its tab)", click: "dock it there" } };
    // ((DOCK-2C3, the review of DOCK-2C2's issue 6) The focused pane's tab has a comet: the click gives it the keyboard.)
    if (P.kind === "there") return { label: name ? `In ${name}'s comet` : "In this tab's comet",
      hint: { text: `${name ? `${name} has` : "This tab has"} a comet already, showing ${this.spaceWord(paneShows(P.there))} (one comet a tab): the keyboard goes to it`, click: "go there" } };
    if (P.kind === "tab") return { label: `In a new tab in ${name}`, hint: { text: `No pane is focused: dock an empty comet in a new tab in ${name}`, click: "dock it there" } };
    return { label: "In a new space", hint: { text: "Herdr has no space: dock an empty comet in a new space, beside its terminal", click: "dock it there" } };
  }
  // ((CAP-2C) The end of a dock's words while comet panes sit elsewhere (a dock to place P, a dockPlace() or a tab row's
  // {kind: "tab"}; "there" moves nothing): "; the comet pane in SPACE › TAB closes (comet keeps one pane for now)", else "".)
  // ((CAP-2Cb) As capTo leaves them: one alone in its space's only tab stays, showing nothing; one that shows nothing
  // already isn't named at all: the dock changes nothing of it.) ((CAP-2Cl) A dock into a new tab of a space (P.grows, a New
  // tab row's) gives that space a second tab, so one alone in its only tab closes as the cap runs (docked(), the new tab
  // made): these words said it stayed, showing nothing.)
  movesWords(P) {
    if (P?.kind === "there") return "";
    // ((CAP-2Cc, REV-CAP-2C's issues 5 and 6) As the cap will do it (capPlan): two alone together in a space's only tab, one
    // closes and one is emptied; with a cap over 1, the panes it keeps aren't named.)
    const { shut, empty: kept } = this.capPlan(null, this.myPane(), null, P?.grows ?? null);
    const one = "comet keeps one pane for now", at = list => list.map(placeWord).join(", ");
    if (shut.length && !kept.length) return `; the comet pane in ${at(shut)} closes (${one})`;
    if (kept.length && !shut.length) return `; the comet pane in ${at(kept)} stays, showing nothing: it's alone in its space (${one})`;
    return shut.length ? `; the comet pane in ${at(shut)} closes, the one in ${at(kept)} stays, showing nothing (alone in its space): ${one}` : "";
  }
  // ((CAP-2Cm, REV-CAP-2Ck's Low 2) WHAT (a row's or a part's own words) with what the cap does to the other comet panes, as
  // PLAN (capPlan's) has it: the verb first and the reason last, "Closes the comet pane in … · WHAT · comet keeps one pane
  // for now"; WHAT alone when it does nothing. The hint line cuts its words to the pane's width (draw.js hintLine), and a
  // docked pane is often 480 px wide or less: "The comet pane in api › server c…" lost the close there (REV-CAP-2Ck's probe 45),
  // and the reason took 30 characters before the row's own words. ((CAP-2Cb) One alone in its space's only tab that shows a
  // space is emptied, "Empties …", and stays; one that shows nothing isn't named: capPlan.)
  capLead(what, { shut = [], empty = [] } = {}) {
    if (!shut.length && !empty.length) return what;
    const at = list => list.map(placeWord).join(", "), stays = "alone in its space, it stays";
    const lead = !empty.length ? `Closes the comet pane in ${at(shut)}` : !shut.length ? `Empties the comet pane in ${at(empty)} (${stays})`
      : `Closes the comet pane in ${at(shut)} and empties the one in ${at(empty)} (${stays})`;
    return `${lead} \u00b7 ${what} \u00b7 comet keeps one pane for now`;
  }
  // ((CAP-2Cm) What a move from this pane does to the other comet panes, as docked()'s cap will do it (capPlan: this pane
  // spared, moved()'s to close; GROWS: a New tab row's space, which the move gives a second tab).)
  movePlan(grows = null) { return this.capPlan(null, this.myPane(), null, grows); }
  // ((CAP-2Cm, REV-CAP-2Ck's Low 3) WHAT, a move's words (Dock where?'s tab and New tab rows), in every pane: a pane's own move
  // is a dock, and docked()'s cap runs for every pane (this pane spared), so its rows say what it will close or empty, as the
  // layout's rows do (movesWords). In a pane that didn't come back they said only "Move this pane to a new tab in solo" while
  // the move closed the comet pane alone in solo's only tab (the review's probe 47), and nothing of a second comet pane it
  // closed. GROWS: a New tab row's space (CAP-2Cl).)
  moveLead(what, grows = null) { return this.capLead(what, this.movePlan(grows)); }
  // ((CAP-2Cm, REV-CAP-2Ck's Nit 1) WHAT, a pane's dock button's words, in every pane: the button opens Dock where?, whose rows
  // move this pane to a tab (one plan: movePlan()) or to a new tab of a space (each its own: GROWS), so it names only what
  // every one of them does, the panes each plan closes and those each empties. It said a comet pane alone in its space's only
  // tab "stays, showing nothing" while the New tab row into that space closes it (the review's probe 46). Rows that move
  // nothing (this pane's own tab, a tab with a comet already) are counted too: it may name less, never what a move won't do.)
  dockLead(what) {
    const plans = [this.movePlan(), ...(spaces() ?? []).map(s => this.movePlan(s.id))];
    const every = key => plans[0][key].filter(p => plans.every(q => q[key].some(x => x.pane === p.pane)));
    return this.capLead(what, { shut: every("shut"), empty: every("empty") });
  }
  // ((CAP-2Cj, the lead's call 2 on CAP-2Ci) WHAT, a pick's words (the @ list's rows, a tab's, a HEAP row held over the pane),
  // in a pane that came back (cameBack): a pick there makes it the one kept (point), so they say what the cap will close or
  // empty, as a move's words do (capLead, this pane spared); WHAT alone in any other pane, whose pick changes nothing else.)
  pickLead(what, grows = null) { const mine = this.myPane(); return mine && backPanes().has(mine) ? this.capLead(what, this.movePlan(grows)) : what; }
  docked(cx) {
    const d = this.docking, m = this.m;
    if (!d || m.closed) return;
    // ((DOCK-2C) A new space first (dockNowhere): its terminal, then the monitor beside it, as dock() puts it.)
    if (d.fresh) {
      const term = (panes() ?? []).find(p => p.terminal && !d.now.has(p.pane));
      if (!term && ++d.tries < DOCK_TRIES) { cx.timer.after(DOCK_STEP, cx => this.docked(cx)); return; }
      this.docking = null;
      if (!term) { m.say("The new space didn't come: Herdr says why when it can't make one", cx); return; }
      try {
        const token = newToken(), now = new Set((panes() ?? []).map(p => p.pane));
        run("pane.split", { direction: "right", pane: term.pane, mod: "comet", props: { dock: token } });
        pend(token, { tab: term.tab, beside: term.pane, before: now });
        run("pane.focus", { pane: term.pane });
        this.docking = { token, beside: term.pane, tab: term.tab, now, tries: 0 };
        cx.timer.after(DOCK_STEP, cx => this.docked(cx));
      } catch (err) { m.say(`Couldn't put it beside the new space's terminal: ${hostWords(err)}`, cx); }
      return;
    }
    // ((CAP-2Cc, REV-CAP-2C's issue 2) Recorded by another copy meanwhile (adoptPending, the cap and the note with it): only
    // the rest is this copy's.)
    const done = record()[d.token]?.pane ? { pane: record()[d.token].pane } : null;
    // ((CAP-2Cd, REV-CAP-2Cb's Low 2) A new tab's pane in a tab Herdr didn't list at the ask (pendTab), as its entry's claim.)
    const made = done ?? (panes() ?? []).find(p => p.mod === "comet" && !d.now.has(p.pane) && pendTab(d, p));
    if (!made && ++d.tries < DOCK_PANE_TRIES) { cx.timer.after(DOCK_STEP, cx => this.docked(cx)); return; }
    this.docking = null;
    if (!made) unpend(d.token);
    if (done) {
      if (d.move) this.moved(made.pane, d.beside, cx);
      else try { run("layout.switch", { name: m.backTo() }); } catch (err) { m.say(`Couldn't go back: ${hostWords(err)}`, cx); }
      return;
    }
    if (!made) { m.say(`The dock didn't happen: comet's new pane didn't come in ${DOCK_PANE_TRIES * DOCK_STEP / 1000} s (Herdr says why when it can't make a pane)`, cx); return; }
    // ((CAP-2C) Recorded, and only then the comet panes over PANE_CAP close (capTo); the hint for the new pane's hint line
    // in shared comet.note.)
    // ((CAP-2Cb, rule 4) Stamped with the dock's time: the newest comet pane is the one that stays.) ((CAP-2Cg, REV-CAP-2Ce's
    // Nit 3) Onto the records whose pane Herdr lists: liveRecords.)
    setShared(PANES, { ...liveRecords(), [d.token]: { pane: made.pane, beside: d.beside, ...(d.point ? { point: d.point } : {}), at: Date.now() } });
    unpend(d.token);
    // ((CAP-2Cb, the review's finding 1) A pane's own move spares that pane for moved() only when it can close: one alone in
    // its space's only tab is the cap's, emptied now with the note, as any other.)
    const mine = d.move ? this.myPane() : null, note = this.capTo(made.pane, cx, mine && !this.lone(mine) ? mine : null);
    // ((FIX-2Co, REV-POLISH-2Cf's Low) A close Herdr refused said there too (capRefused): this copy's own hint line is one Herdr
    // stops drawing now (a move's old pane, its tab no longer shown; the layout going back).) ((FIX-2Cz, item 3) What stayed and
    // what closed first: paneNote's parts, dockNote's words.)
    paneNote(made.pane, { note, closed: this.capGone ?? [], stays: this.capRefused ?? [], emptied: this.capStayed ?? [] });
    if (d.move) { this.moved(made.pane, d.beside, cx); return; }
    try { run("layout.switch", { name: m.backTo() }); } catch (err) { m.say(`Couldn't go back: ${hostWords(err)}`, cx); }
  }

  // ---------------------------------------------------------------- (B1) "Dock where?"

  // The menu the dock button opens (main.js menu()): first, in the layout, beside the terminal you came from (it docks
  // as before; (DOCK-2C) a pane is beside one already, and has no terminal it came from: its own press took the
  // keyboard); then each space with its tabs, by the names Herdr gives them, and "New tab" in each.
  dockItems() {
    const out = this.form === "pane" ? [] : [{ kind: "beside", label: this.besideRow().label }];
    for (const sp of spaces() ?? []) {
      out.push({ kind: "head", label: shown(String(sp.name ?? sp.id)), space: sp.id });
      for (const t of sp.tabs ?? []) out.push({ kind: "tab", label: shown(String(t.name ?? t.index ?? t.id)), space: sp.id, spaceName: shown(String(sp.name ?? sp.id)), tab: t.id });
      out.push({ kind: "new", label: "New tab", space: sp.id, spaceName: shown(String(sp.name ?? sp.id)) });
    }
    return out;
  }
  // An item picked: beside the terminal (dock()), or the monitor moved to a tab or a new tab (moveTo()).
  dockTo(it, cx) {
    if (it?.kind === "beside") this.dock(cx);
    else if (it?.kind === "tab" || it?.kind === "new") this.moveTo(it, cx);
  }
  // A new comet pane in tab IT.tab (pane.split right of one of its panes, a terminal preferred) or in a new tab of
  // IT.space (tab.new with the comet mod), recorded as dock() records; then (moved()) the old pane closed by its id
  // in the pane form (that is the move), the layout's copy back to comet.back's layout, and the keyboard to the pane
  // beside the new one (pane.focus also shows that tab). Where the monitor has a pane in that tab already, that pane
  // gets the keyboard instead (and keeps what it shows); ((DOCK-2C2) a pane's move there is refused, the hint line saying
  // what that pane shows). ((DOCK-2C) In every state, as dock().)
  moveTo(it, cx) {
    const m = this.m;
    if (this.docking) return;
    const before = panes() ?? [], now = new Set(before.map(p => p.pane)), mine = this.myPane(), tabOf = id => before.find(p => p.pane === id)?.tab;
    // ((FIX-2Cv8, item 4; REV-FIX-2Cv7's Nit 4) Words about where the monitor is end when it's no longer there (moved by Herdr's
    // dots or another copy), as "X is the marked space already" ends with the mark.)
    if (it.kind === "tab" && mine && tabOf(mine) === it.tab) { m.say(`The monitor is in ${it.spaceName} › ${it.label} already`, cx, () => { const p = this.myPane(); return Boolean(p) && (panes() ?? []).find(x => x.pane === p)?.tab === it.tab; }); return; }
    const rec = record(), keep = {};
    for (const [t, r] of Object.entries(rec)) if (r && typeof r === "object" && now.has(r.pane)) keep[t] = r;
    if (JSON.stringify(keep) !== JSON.stringify(rec)) setShared(PANES, keep);
    // ((PS, DOCK-2C) A pane's pick goes with it (none: the new pane shows nothing, as this one); from the layout it's a
    // dock: the new pane opens empty.)
    const point = this.form === "pane" && this.token ? paneShows(record()[this.token]) : null;
    try {
      if (it.kind === "new") {
        const token = newToken(), tabs = tabsNow(before);
        run("tab.new", { space: it.space, mod: "comet", props: { dock: token } });
        pend(token, { before: now, tabs, point, spare: mine });
        this.docking = { token, beside: null, tab: null, tabs: new Set(tabs), now, tries: 0, move: true, point };
      } else {
        const there = Object.values(keep).find(r => r.pane !== mine && tabOf(r.pane) === it.tab);
        // ((DOCK-2C2, the lead's call on the review's finding 1) A pane's move onto a tab with a comet pane already is
        // refused: neither pane's pick is dropped (one comet a tab until round 3's tabs), this one stays where it is.)
        // ((FIX-2Cv8, item 4) Ended when that tab's comet goes or shows another space.)
        if (there && this.form === "pane") { const sh = paneShows(there); m.say(`${it.spaceName} \u203a ${it.label} has a comet already, showing ${this.spaceWord(sh)}: this pane stays here (one comet a tab)`, cx, () => (panes() ?? []).some(p => p.pane === there.pane && p.tab === it.tab) && Object.values(record()).some(r => r && typeof r === "object" && r.pane === there.pane && paneShows(r) === sh)); return; }
        if (there) { this.moved(there.pane, null, cx, true); return; }
        const list = before.filter(p => p.tab === it.tab && p.pane !== mine);
        const at = list.find(p => p.terminal && p.focused) ?? list.find(p => p.terminal) ?? list[0];
        if (!at) { m.say(`${it.spaceName} › ${it.label} has no pane to put the monitor beside`, cx); return; }
        const token = newToken();
        run("pane.split", { direction: "right", pane: at.pane, mod: "comet", props: { dock: token } });
        pend(token, { tab: it.tab, beside: at.pane, before: now, point, spare: mine });
        this.docking = { token, beside: at.pane, tab: it.tab, now, tries: 0, move: true, point };
      }
      cx.timer.after(DOCK_STEP, cx => this.docked(cx));
    } catch (err) { m.say(`Couldn't move the monitor there: ${hostWords(err)}`, cx); }
  }
  // The new pane MADE is there (BESIDE the pane it was split from; none in a new tab; THERE: the monitor's pane
  // already in that tab): the layout's copy goes back, the keyboard goes to BESIDE (else to the monitor's pane), and
  // a pane's old copy closes by its id, unless it's alone in its space's only tab (closing it would close the space):
  // it stays and says why.
  moved(made, beside, cx, there = false) {
    const m = this.m, mine = this.myPane();
    try {
      if (this.form !== "pane") run("layout.switch", { name: m.backTo() });
      run("pane.focus", { pane: beside ?? made });
    } catch (err) { m.say(`Couldn't show where the monitor went: ${hostWords(err)}`, cx); return; }
    if (this.form !== "pane") return;
    // ((FIX-2Co, REV-POLISH-2Cf's Low; cap2c §35) pane.focus shows the new pane's tab, so Herdr draws this pane no more: a
    // refused close is said on the new pane too, where he looks now (shared comet.note: paneNote), as well as here. (A pane
    // that doesn't know its own pane is the cap's to close, docked()'s capTo, whose note says what became of it.))
    if (!mine) { m.say(`The monitor is ${there ? "there already" : "there now"}: this pane stays (it doesn't know its own pane, so it can't close itself: Herdr's close takes it away)`, cx); return; }
    if (this.lone(mine)) { m.say(`The monitor is ${there ? "there already" : "there now"}: this pane stays, as it's alone in its space's only tab and closing it would close the space`, cx); return; }
    // ((PS) The space it showed closed in the engine when no view shows it now.) ((CAP-2Ce) Its record goes with it now,
    // after the new pane's (written before this), whatever Herdr lists yet: shutDone.) ((CAP-2Cg) Closed, it draws nothing
    // from now, until Herdr ends its copy ((CAP-2Ch) or SHUT_WAIT_MS on, a close Herdr never carries out): main.js shutting.)
    // ((TRACK-2C) A move, not a close: this copy's end keeps the track (main.js close; MOVING, for as long as a close may take).)
    this.moving = Date.now();
    const place = placeWord((panes() ?? []).find(p => p.pane === mine));
    this.shutWhy = null;
    if (this.shut(mine, cx)) { shutDone(mine); this.letGo(m.space, Boolean(m.always ?? m.pic?.space?.always), cx); }
    else { this.moving = 0; if (this.shutWhy) paneNote(made, { stays: [[place, this.shutWhy]] }); }
  }
  // ((TRACK-2C) Whether this copy is ending as its own move's old pane (moved(): within CLOSING_MS of asking its close).)
  movingNow() { return Boolean(this.moving) && Date.now() - this.moving < CLOSING_MS; }
  // ((CAP-2C) Pane KEEP just recorded (docked()), or ((CAP-2Cb, rule 4) the newest comet pane, capWatch() with ORDER, the
  // others newest first): the comet panes Herdr lists over PANE_CAP close, KEEP kept (SPARE, a pane's own old pane on its
  // move, is moved()'s to close; with a PANE_CAP over 1 the first others in ORDER, else Herdr's, stay). Each closes by its
  // id (pane.close {pane}: a comet pane, never anything else) and every record naming it goes. ((CAP-2Cb, the lead's call
  // 2) The space it showed is let go by that pane's own copy as it ends (main.js close), as for any pane Herdr closes, the
  // same for RAM's cap: not here.) (CALL, cap2c-notes.md) One alone in its space's only tab can't close (Herdr would close
  // the space with it): it stays, showing nothing (its point dropped: its copy lets the space go as it follows, main.js
  // follow); one that shows nothing already is left as it is. The hint's words for what changed, or null when nothing did.
  // ((CAP-2Cc, REV-CAP-2C's issues 5 and 6) What the cap does to the comet panes Herdr lists, worked out without doing it,
  // for capTo and for the move's words alike: KEEP kept (none: a dock not made yet, as the words ask), SPARE left (a move's
  // own old pane, moved()'s to close), the panes a cap asked to close counted as gone, and of the others (ORDER, else
  // Herdr's) the first capNow() - 1 kept; each of the rest {shut} closes, or, alone in its space's only tab once the ones
  // before it are gone, is {empty}ed when it shows a space (one showing nothing is left as it is).) ((CAP-2Ci, the lead's call
  // 1) One that came back (cameBack) is left alone: neither closed, emptied nor named, whatever docks elsewhere.) ((CAP-2Cl)
  // GROWS (lone's): for the words of a dock into a new tab of that space, not made yet: one alone in its only tab closes.)
  capPlan(keep = null, spare = null, order = null, grows = null) {
    const rec = record(), going = closingSet(), back = backPanes(rec), shut = [], empty = [];
    const shows = pane => Object.values(rec).some(r => r && typeof r === "object" && r.pane === pane && paneShows(r));
    for (const p of (order ?? cometPanes()).filter(p => p.pane !== keep && p.pane !== spare && !going.has(p.pane) && !back.has(p.pane)).slice(Math.max(0, capNow() - 1))) {
      if (!this.lone(p.pane, going, grows)) { going.add(p.pane); shut.push(p); }
      else if (shows(p.pane)) empty.push(p);
    }
    return { shut, empty };
  }
  capTo(keep, cx, spare = null, order = null) {
    const rec = record(), next = { ...rec }, gone = [], stayed = [], refused = [], now = Date.now(), plan = this.capPlan(keep, spare, order);
    // (Every record naming a pane: an older one may name it too.)
    const tokensOf = pane => Object.keys(rec).filter(t => rec[t] && typeof rec[t] === "object" && rec[t].pane === pane);
    for (const p of plan.empty) { for (const t of tokensOf(p.pane)) next[t] = unpointed(next[t]); stayed.push(p); }
    for (const p of plan.shut) {
      try { run("pane.close", { pane: p.pane }); CLOSING.set(p.pane, now); gone.push(p); for (const t of tokensOf(p.pane)) delete next[t]; }
      // ((FIX-2Co) And kept (capRefused) for a dock's note on its new pane: docked(), adoptPending().)
      catch (err) { this.m.say(`Couldn't close the comet pane in ${placeWord(p)}: ${hostWords(err)}`, cx); refused.push([placeWord(p), hostWords(err)]); }
    }
    // ((FIX-2Cz, item 3) [place, Herdr's words] of each refusal, and the places of the panes it closed: dockNote's parts.)
    // ((FIX-2Cz3, item 4) And of those it emptied.)
    this.capRefused = refused;
    this.capGone = gone.map(placeWord);
    this.capStayed = stayed.map(placeWord);
    // ((CAP-2Cf) And in shared comet.closing, for every comet copy's count, a reloaded one's too (CLOSINGS' comment).)
    closingAdd(gone.map(p => p.pane), now);
    // ((CAP-2Cc, REV-CAP-2C's issue 4) The spaces the closed and emptied ones showed, for comet.letgo (LETGO's comment).)
    const left = [...gone, ...stayed].map(p => [p.pane, tokensOf(p.pane).map(t => paneShows(rec[t])).find(Boolean)]).filter(([, space]) => space);
    if (left.length) setShared(LETGO, { ...letGoOf(), ...Object.fromEntries(left.map(([pane, space]) => [pane, { space, at: now }])) });
    if (JSON.stringify(next) !== JSON.stringify(rec)) setShared(PANES, next);
    const one = "comet keeps one pane for now";
    if (gone.length && !stayed.length) return `The comet pane in ${gone.map(placeWord).join(", ")} closed: ${one}`;
    if (stayed.length && !gone.length) return `The comet pane in ${stayed.map(placeWord).join(", ")} stays, showing nothing: it's alone in its space, and closing it would close the space (${one})`;
    return gone.length ? `The comet pane in ${gone.map(placeWord).join(", ")} closed; the one in ${stayed.map(placeWord).join(", ")} stays, showing nothing (alone in its space): ${one}` : null;
  }
  // ((CAP-2Cb, rule 4; the lead's call 1) The watch (PANE_CAP's comment above): each comet pane Herdr lists gets its age,
  // the largest `at` of the records naming it (a dock's time), else when a comet copy first saw it (FIRST_SEEN). Over
  // PANE_CAP (one alone in its space's only tab that shows nothing doesn't count: it costs nothing and can't close), once
  // the same panes were over it at two runs in a row (ACT false: the first sighting only, as a copy starts; a dock in
  // flight records its pane, up to 10 s late, a DOCK_STEP after Herdr lists it and closes its own old pane then; this copy's
  // own dock is let be): the newest stays (a
  // tie: the one in the tab shown, then Herdr's later one), every older one closes (capTo), and one hint says it:
  // comet.note for the pane kept, which its copy says (takeNote), or, when no record names it (its copy can't know it's
  // the one), this copy's hint line. Whether anything closed or was emptied.
  capWatch(cx, act = true) {
    const all = panes() ?? [];
    if (!Array.isArray(all) || !all.length) return false;
    // ((CAP-2Cc, REV-CAP-2C's issue 2) Pending docks first (PENDING's comment): a pane one may claim is recorded before the
    // watch ages it.) ((CAP-2Cc, issue 4) Then the spaces of closed panes whose copy never let them go (LETGO).) ((CAP-2Cf)
    // The panes either mod asked Herdr to close (CLOSINGS, as CLOSING) count as gone; their entries past CLOSING_MS or whose
    // pane Herdr no longer lists go.)
    this.adoptPending(cx, all);
    this.letGoLeft(cx, all);
    // ((CAP-2Ch, REV-CAP-2Cg's Nit 3) A first sighting stays while Herdr lists the pane, closing or not (IDS: every comet pane
    // it lists): one whose close Herdr never carried out keeps its age when it counts again (Nav keptOpen; (CAP-2Ci) unmarked,
    // as when its copy had no record of its own to mark; (CAP-2Cj) a space picked in it stamps it the newest instead, point)
    // and goes before the pane kept, not after it as one first seen now.)
    const now = Date.now(), going = closingsKept(all, true), list = cometPanes(all).filter(p => !closingNow(p.pane, going)), rec = record(), ids = new Set(cometPanes(all).map(p => p.pane));
    for (const id of [...FIRST_SEEN.keys()]) if (!ids.has(id)) FIRST_SEEN.delete(id);
    for (const id of [...CLOSING.keys()]) if (!all.some(p => p?.pane === id)) CLOSING.delete(id);
    for (const p of list) if (!FIRST_SEEN.has(p.pane)) FIRST_SEEN.set(p.pane, now);
    const recsOf = pane => Object.values(rec).filter(r => r && typeof r === "object" && r.pane === pane);
    // ((CAP-2Ci, the lead's call 1) One that came back (cameBack) doesn't count: it's left alone until he acts on it.)
    const back = backPanes(rec), live = list.filter(p => !back.has(p.pane) && !(this.lone(p.pane) && !recsOf(p.pane).some(r => paneShows(r))));
    if (live.length <= capNow() || this.docking) { this.capSeen = null; return false; }
    const key = live.map(p => p.pane).sort().join(" ");
    if (!act || this.capSeen !== key) { this.capSeen = key; return false; }
    this.capSeen = null;
    const age = p => { const at = recsOf(p.pane).map(r => Number(r.at)).filter(Number.isFinite); return at.length ? Math.max(...at) : FIRST_SEEN.get(p.pane) ?? now; };
    const tab = shownTab(), order = live.map((p, i) => ({ p, i, at: age(p), shown: p.tab === tab ? 1 : 0 }))
      .sort((a, b) => b.at - a.at || b.shown - a.shown || b.i - a.i).map(x => x.p);
    // ((CAP-2Cb, the review's finding 2) A copy whose own pane would close lets the others act (the kept pane's copy, the
    // layout's): its own words would go with it.)
    const keep = order[0].pane, mine = this.myPane();
    if (mine && mine !== keep && order.some(p => p.pane === mine)) return false;
    const words = this.capTo(keep, cx, null, order.slice(1));
    if (!words) return false;
    if (recsOf(keep).length) setShared(PANE_NOTE, { pane: keep, text: words, at: now });
    else if (!this.m.closed) this.m.say(words, cx);
    return true;
  }
  // ((CAP-2Cc, REV-CAP-2C's issue 2) Every pending dock (PENDING): one whose pane Herdr lists, under PENDING_MS old, is
  // recorded as docked() records it (stamped; its point, for a pane's move), its entry dropped, then the comet panes over
  // the cap close (capTo, a move's own old pane spared for its copy's moved() when it can close), the note for the new
  // pane; one recorded already or older than PENDING_MS goes (nothing closes). ALL: panes(). How many it recorded.)
  adoptPending(cx, all = panes() ?? []) {
    let n = 0;
    const now = Date.now(), list = Object.entries(pendingOf());
    // ((CAP-2Cd, REV-CAP-2Cb's Low 2) Entries with a tab first, each kind in the order written: a new tab's claims a pane in
    // any tab made since its ask, a new space's split among them.)
    for (const [token, e] of [...list.filter(([, x]) => x?.tab), ...list.filter(([, x]) => !x?.tab)]) {
      if (record()[token]?.pane || !pendLive(e, now)) { unpend(token); continue; }
      if (now - (Number(e.at) || 0) < ADOPT_WAIT_MS) continue;
      const made = pendPane(e, all);
      if (!made) continue;
      n++;
      // ((CAP-2Cg, REV-CAP-2Ce's Nit 3) Onto the records whose pane Herdr lists: liveRecords.)
      setShared(PANES, { ...liveRecords(all), [token]: { pane: made.pane, beside: e.beside ?? null, ...(e.point ? { point: e.point } : {}), at: now } });
      unpend(token);
      const spare = typeof e.spare === "string" && e.spare && !this.lone(e.spare) ? e.spare : null, note = this.capTo(made.pane, cx, spare);
      // ((FIX-2Co) With a close Herdr refused (capRefused), as docked() says it.) ((FIX-2Cz, item 3) Its words: dockNote's.)
      paneNote(made.pane, { note, closed: this.capGone ?? [], stays: this.capRefused ?? [], emptied: this.capStayed ?? [] });
    }
    return n;
  }
  // ((CAP-2Cc, REV-CAP-2C's issue 4) LETGO's entries whose pane Herdr hasn't listed (ALL: panes()) for a CAP_WATCH_MS (the
  // pane's own copy, ending with it, drops its entry first): each dropped, its space let go when nothing keeps it.)
  letGoLeft(cx, all = panes() ?? []) {
    const listed = new Set(all.map(p => p?.pane)), now = Date.now(), v = letGoOf();
    // ((CAP-2Cd, REV-CAP-2Cb's Nit 5) A first sighting whose entry went another way (the pane's own copy ended after a watch
    // saw the pane gone: Herdr drops the pane and ends its copy, in either order) let go: kept, one a cap-closed pane, to the
    // build's end.)
    for (const k of [...LETGO_SEEN.keys()]) if (!Object.prototype.hasOwnProperty.call(v, k)) LETGO_SEEN.delete(k);
    for (const [pane, e] of Object.entries(v)) {
      if (listed.has(pane)) { LETGO_SEEN.delete(pane); continue; }
      if (!LETGO_SEEN.has(pane)) { LETGO_SEEN.set(pane, now); continue; }
      if (now - LETGO_SEEN.get(pane) < CAP_WATCH_MS) continue;
      LETGO_SEEN.delete(pane);
      letGoDone(pane);
      const id = typeof e?.space === "string" && e.space ? e.space : null;
      if (id && this.leftOver(id)) cx.spawn(async () => { const a = await core(["close", "--space", id], OPEN_TIMEOUT); if (a.ok && a.answer?.kind === "open") this.share(a.answer); });
    }
  }
  // ((CAP-2Cd, REV-CAP-2Cb's Low 3) This pane copy's own cap entry (LETGO), as it stops showing space WAS (ENDING: its pane
  // gone, main.js close(); else it follows to another space or none, main.js follow()). An entry of WAS is done with: the copy
  // decides WAS itself. One of another space (a lone pane emptied while its copy never ran: its copy starts showing nothing)
  // is the copy's to decide as it follows, by the watch's rule (leftOver), then dropped; as it ends, left to a watch
  // (letGoLeft, once Herdr no longer lists the pane). Dropped undecided as the copy followed or ended, that space stayed
  // recorded for good.)
  letGoOwn(was, cx, ending = false) {
    const pane = this.ownPane ?? this.myPane(), e = typeof pane === "string" ? letGoOf()[pane] : undefined;
    if (!e) return;
    const id = typeof e.space === "string" && e.space ? e.space : null;
    if (id && id !== (was?.id ?? null)) {
      if (ending) return;
      if (this.leftOver(id)) cx.spawn(async () => { const a = await core(["close", "--space", id], OPEN_TIMEOUT); if (a.ok && a.answer?.kind === "open") this.share(a.answer); });
    }
    letGoDone(pane);
  }
  // ((CAP-2Cc, REV-CAP-2C's issue 4) Whether space ID, left by a closed pane whose copy never ran, may be let go: a space
  // Herdr has, here, comet-core still recording it as comet.open last said (no comet.open yet: as follow() has it, it may
  // be), not watched all the time, not the mark, not added to a view, and no pane comet.panes records still showing it.)
  leftOver(id) {
    const s = this.spaceOf(id), open = shared(OPEN)?.spaces;
    if (!s || s.missing || s.machine || markOf() === id || this.m.addedAnywhere?.(id)) return false;
    if (Array.isArray(open) && (!open.some(x => x?.id === id) || open.some(x => x?.id === id && x.always === true))) return false;
    const all = new Set((panes() ?? []).map(p => p.pane));
    return !Object.values(record()).some(r => r && typeof r === "object" && all.has(r.pane) && paneShows(r) === id);
  }
  // ((CAP-2C) The note a dock left for this pane (shared comet.note, docked(): what the one-pane cap closed): said on its
  // hint line once, when under a minute old, and cleared.)
  takeNote(cx) {
    const n = shared(PANE_NOTE), mine = this.myPane();
    if (!mine || !n || typeof n !== "object" || n.pane !== mine) return false;
    setShared(PANE_NOTE, null);
    if (typeof n.text === "string" && n.text && Date.now() - (Number(n.at) || 0) < 60_000) { this.m.say(n.text, cx); return true; }
    return false;
  }

  // ---------------------------------------------------------------- (PS) @ in a pane

  // ((DOCK-2C) The @ list's Enter in a pane: this pane alone shows space ID (named NAME) from now, kept as its record's
  // point, whatever it is, the space it sits in too; the mark untouched. A pane its ✕ left standing shows ID again. The
  // copy follows (main.js render, follow(): the space it showed closed in the engine when no view shows it now; ID opened
  // as its loop starts).) ((CAP-2Cj) The hint's words for what the cap closed or emptied, else null.)
  point(id, name, cx) {
    const m = this.m, t = this.token, rec = record(), r = t ? rec[t] : null;
    if (!r || typeof r !== "object") { m.say("This pane doesn't know its own pane yet, so it can't show a space: dock the monitor again (Dock where?)", cx); return null; }
    if (paneShows(r) === id && m.space?.id === id) { m.say(`${name} is the space this pane shows already`, cx, () => paneShows(record()[t] ?? null) === id); return null; }
    // ((DOCK-2C2) An older record's `closed` goes with the pick, or it would still show nothing.) ((CAP-2Ci, the lead's call
    // 1) So does the mark of a pane that came back (cameBack): picking a space in it is acting on it, so the caps count it
    // again.) ((CAP-2Cj, the lead's call 2 on CAP-2Ci) And it becomes the one kept: stamped as the newest (`at`, as docked()
    // stamps a dock's new pane), its mark gone from every record naming it, and only then the other comet panes close (capTo,
    // this pane kept), as after a move; the hint line says it in a move's words. CAP-2Ci's pick left its old `at`, so the
    // watch closed the pane he had just picked a space in, as the older one, and kept the other.)
    const now = Date.now(), back = backPanes(rec).has(r.pane), next = { ...r, point: id, ...(back ? { at: now } : {}) }, out = { ...rec };
    delete next.closed;
    delete next.back;
    if (back) for (const [k, x] of Object.entries(rec)) if (k !== t && cameBack(x) && x.pane === r.pane) { const { back: _, ...rest } = x; out[k] = rest; }
    setShared(PANES, { ...out, [t]: next });
    // (capTo's own words stay when it said why a close couldn't be asked and closed nothing.)
    const was = m.note, note = back ? this.capTo(r.pane, cx) : null;
    if (note || m.note === was) m.say(note ?? `${name} shows in this pane (the mark and the other panes stay as they are)`, cx, note ? null : () => paneShows(record()[t] ?? null) === id);
    return note;
  }
}

// A dock token: names the pane's record in comet.panes (its props carry it).
const newToken = () => `d${Date.now().toString(36)}${(++tokens).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

// The tab on screen: the shown space's selected tab.
function shownTab() {
  const s = (spaces() ?? []).find(x => x.active);
  return s?.tabs?.find(t => t.active)?.id ?? null;
}
