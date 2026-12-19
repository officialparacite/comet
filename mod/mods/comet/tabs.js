import { kindTimesOf, kindsDone, lensEntry, lensTouchers, alarmEnd, alertTimes, keptLit, procEntry } from "./lens.js";
// ((ROWLIFE-2C) Row life's floor: a change never brings dead rows back (FLOOR, ms: rowlife.js; none: -Infinity).)
import { floorFor, sinceOf } from "./rowlife.js";
// (FTop, the flow redesign's top bar; contract.md "Started early") The tabs, the Whole Mac tab and the kind chips'
// counts, as pure rules: main.js reads Herdr and shared state once and hands them here; draw.js draws what comes back.
//
// Tabs (TB1, decided Dec 10 2026): one per space comet records (shown by a pane, marked, or watched all the time), in
// the full layout and in panes TABS_MIN px or wider (narrower panes keep the @ chip's menu); a click shows that space
// there; a tab's ✕ stops recording it and closes its panes, none for spaces watched all the time; a tab shows the space's
// name ((ALERT-2C, the owner: "it's ok if there is no sign") and no sign for alerts not seen yet: its red dot went). A
// last tab, Whole Mac (space MAC), shows what comet-core records of the
// terminals dropped on its process Inspector (comet-core track --space mac --terminal T on).

// The Whole Mac space (comet-core's id `mac`, named "Whole Mac", its folder /). Herdr has no such space: nav.js spaceOf
// gives this for it, so a view showing it never reads as a space Herdr lost.
// ((SHOW-M, the owner Dec 13 2026: "on both computers it should be called Init") Its name on screen.)
export const MAC = "mac", MAC_NAME = "Init";
export const MAC_SPACE = Object.freeze({ id: MAC, name: MAC_NAME, machine: null, folder: "/", whole: true });
// ((DOCK-2C4, the review of DOCK-2C3's issue 1) A space Herdr closed whose name nothing kept, wherever comet names it
// (never by its raw id).
export const CLOSED_NAME = "a closed space";
export const isMac = id => id === MAC;
// The top bar shows tabs in the layout and in panes this wide or wider (design px).
export const TABS_MIN = 720;
export const tabsShow = (form, width) => form !== "pane" || (Number.isFinite(width) && width >= TABS_MIN);

// The tabs, left to right: the spaces comet records in Herdr's order of spaces (a space Herdr no longer lists after them,
// by its name), then Whole Mac. O: { open: shared comet.open ({spaces: [{id, name, always}]}), spaces: Herdr's
// spaces(), mark: the marked space's id, panes: the ids the panes show, always: ids watched all the time, here: the space
// this copy shows, hereName: its name as its picture has it }.
// Each { id, name, here, always, close, mac }: CLOSE whether it gets a ✕ (not for always-watched spaces; Whole
// Mac's only while comet-core records it).
export function tabsOf(O = {}) {
  const open = Array.isArray(O.open?.spaces) ? O.open.spaces.filter(s => s && typeof s.id === "string" && s.id) : [];
  const herdr = Array.isArray(O.spaces) ? O.spaces.filter(s => s && typeof s.id === "string") : [];
  const always = new Set([...(O.always ?? []), ...open.filter(s => s.always === true).map(s => s.id)]);
  const want = new Set([...open.map(s => s.id), ...(O.panes ?? []), ...always]);
  if (typeof O.mark === "string" && O.mark) want.add(O.mark);
  if (typeof O.here === "string" && O.here) want.add(O.here);
  const recorded = new Set(open.map(s => s.id));
  // (The shown space by the name its picture gives it, HERE_NAME, as the @ chip had it.)
  const nameOf = id => String(id === O.here && O.hereName ? O.hereName : herdr.find(s => s.id === id)?.name ?? open.find(s => s.id === id)?.name ?? CLOSED_NAME);
  const tab = id => ({ id, name: nameOf(id), here: id === O.here, always: always.has(id), close: !always.has(id), mac: false });
  const out = [];
  for (const s of herdr) if (s.id !== MAC && want.has(s.id)) { out.push(tab(s.id)); want.delete(s.id); }
  want.delete(MAC);
  for (const id of [...want].sort((a, b) => { const x = nameOf(a), y = nameOf(b); return x < y ? -1 : x > y ? 1 : 0; })) out.push(tab(id));
  const mac = tab(MAC);
  out.push({ ...mac, name: MAC_NAME, close: recorded.has(MAC) && !always.has(MAC), mac: true });
  return out;
}

// The tabs that fit ROOM px: each tab's name cut to fit its share (down to MIN_NAME letters), and the tabs past that
// left out (the shown one and Whole Mac kept), their count for a "+N" tab that opens the spaces' list. W(tab, cap):
// that tab's width with its name cut to CAP px; CAPS: the name caps to try, widest first.
// Returns { tabs: [{...tab, cap}], more: N, w }.
export function fitTabs(tabs, room, W, caps, gap, moreW) {
  for (const cap of caps) {
    const w = tabs.reduce((a, t) => a + W(t, cap), 0) + gap * Math.max(0, tabs.length - 1);
    if (w <= room) return { tabs: tabs.map(t => ({ ...t, cap })), more: 0, w };
  }
  // (Too many even at the smallest: the shown tab, Whole Mac and as many others as fit, in order; the rest in "+N".)
  const cap = caps[caps.length - 1], keep = new Set(tabs.filter(t => t.here || t.mac).map(t => t.id));
  let w = moreW + gap + [...keep].reduce((a, id) => a + W(tabs.find(t => t.id === id), cap) + gap, 0);
  for (const t of tabs) { if (keep.has(t.id)) continue; const tw = W(t, cap) + gap; if (w + tw > room) continue; keep.add(t.id); w += tw; }
  const shown = tabs.filter(t => keep.has(t.id)).map(t => ({ ...t, cap })), more = tabs.length - shown.length;
  // (W: the tabs and their gaps; the "+N" with its gap only when some are left out.)
  return { tabs: shown, more, w: w - gap - (more > 0 ? 0 : moreW + gap) };
}

// What a tab's click does here: the layout marks the space (nav.js markSpace), a pane points at it (nav.js point);
// nothing for the tab already shown.
export const tabClick = (form, tab) => !tab || tab.here ? null : form === "pane" ? "point" : "mark";

// comet-core's track command for Whole Mac (contract.md E7): terminal T's process trees recorded (ON) or not; with no T,
// the list as it is. Its answer {kind: "track", space: "mac", terminals: [T...]}: the list, or null. ((FP) A change always
// names both the terminal and on|off (an engine refuses half of one: bad_args): called with anything, a change, or null
// when there's no terminal or no on|off to send (nothing goes, the caller says why); only a call with nothing asks the
// list.)
export const trackArgs = (...a) => !a.length ? ["track", "--space", MAC]
  : ((typeof a[0] === "string" && a[0]) || Number.isFinite(a[0])) && typeof a[1] === "boolean" ? ["track", "--space", MAC, "--terminal", String(a[0]), a[1] ? "on" : "off"] : null;
export function trackList(a) {
  if (!a?.ok || a.answer?.kind !== "track" || a.answer.space !== MAC || !Array.isArray(a.answer.terminals)) return null;
  return a.answer.terminals.filter(t => typeof t === "string" && t);
}
// ((FP) Why Whole Mac records none of the terminals serve kept (a refused track.json, a save that failed): the track
// answer's `why` (status's track_why; an engine before it carries none), else null.)
export const trackWhy = a => a?.ok && a.answer?.kind === "track" && typeof a.answer.why === "string" && a.answer.why.trim() ? a.answer.why.trim() : null;
// ((FP) Whether answer A (of CALL: "track", or "space" for Whole Mac's open and next) says this comet-core has no Whole
// Mac, and why: {old: true} an engine from before Whole Mac (`track` unknown to it: bad_args "no such command"; open or
// next --space mac no_space: it knows no space mac), {old: false} one that has it standing aside (track's no_space: one
// of Herdr's own spaces has the id mac), each with the engine's words; null: it has Whole Mac, or A doesn't say.)
export function noMac(a, call) {
  if (!a || a.ok) return null;
  const words = { message: String(a.message ?? ""), help: String(a.help ?? "") };
  if (call === "track" && a.code === "bad_args" && /^no such command/.test(words.message)) return { old: true, ...words };
  if (call === "track" && a.code === "no_space") return { old: false, ...words };
  if (call === "space" && a.code === "no_space") return { old: true, ...words };
  return null;
}

// ---------------------------------------------------------------- the kind chips' counts
// The kind chips, in the top bar's order (view.js KINDS).
export const COUNT_KINDS = ["read", "write", "new", "gone"];
// The kinds a box shows, any process (view.js kindsAt's rule for every process): what each did there, and deleted when
// it's gone; an older picture's box (no `who`) its own `did`.
function kindsOf(e) {
  const out = new Set(), who = Array.isArray(e.who) ? e.who : null;
  // ((SHOW-M7, changes-protocol.md "Per-kind times in a file's who rows") Each row's kinds from its kinds' times where it has
  // them (lens.js kindsDone: a delete-only row did no write), else its own kind.)
  if (who) for (const w of who) kindsDone(w, k => { if (COUNT_KINDS.includes(k)) out.add(k); }, false);
  if (e.did && (!who || !who.length) && COUNT_KINDS.includes(e.did)) out.add(e.did);
  if (e.gone && (e.did || (who && who.length))) out.add("gone");
  return out;
}
// Rows on the map per kind, whether each chip is on or off (the owner sees what showing a kind would add): every box of
// picture PIC still on the map (its ticks left in the visible set V, else touched at all while V is null), but programs'
// own files folded into their comet's +N (V.folded). A box with several kinds counts once in each. {read, write, new, gone}.
export function kindCounts(pic, V) {
  const n = { read: 0, write: 0, new: 0, gone: 0 };
  if (!pic) return n;
  const ticks = V?.ticks instanceof Map ? V.ticks : null, folded = V?.folded instanceof Set ? V.folded : null;
  const boxes = [];
  for (const e of pic.files ?? []) if (e && typeof e.path === "string" && (!e.folder || e.folded || Number.isFinite(e.last) || typeof e.gone === "number")) boxes.push(e);
  for (const e of pic.outside ?? []) if (e && typeof e.path === "string") boxes.push(e);
  for (const e of boxes) {
    if (folded?.has(e.path)) continue;
    if (ticks ? !(ticks.get(e.path) > 0) : !(e.did || e.gone)) continue;
    for (const k of kindsOf(e)) n[k] += 1;
  }
  return n;
}
// ---------------------------------------------------------------- (SPEED-2b) the chips count live files
// (Round 2, checklist 108; VR5's item 4: the chips counted tree rows, 32 / 4 / 9 / 3 at t 3.0 of the scene where the
// video counts 921 / 17 / 574 / 175.) Each kind's chip counts the live touched files with that kind, as the videos count
// them: a file is live while its last touch is younger than Row life (the tree's own rule: its row shows); it counts
// once in each kind done to it in its row life, the Row life before its last touch (a touch that long before the last
// is an older life's: the videos' rule; `who` keeps each process's newest touch of a kind); a file read and made counts
// in both. Every touched file of the picture counts, programs' own files too (round 2: nothing is exempt); an engine's
// folded folder only when it was listed itself (its touched files are entries of their own); ((MOD-2C4, TRUTH-2C's finding
// 1) a folder's own entry with a touch as a file's (its row is the tree's as a file's: "a chip's count is what that chip
// alone would show"), one with none never (lastIn: no time).
// ((SHOW-M2, the review's finding 2) LIB_BIT: a read that's a library read (its entry's `library`, Library reads on): the
// 👁 chip's words say how many of its reads are, counted where the chip counts (its entries, folded busy folders' too).)
const KIND_BIT = { read: 1, write: 2, new: 4 }, GONE_BIT = 8, LIB_BIT = 16;
// Entry E's kinds in its row life as bits (read 1, write 2, new 4, gone 8; a library read's read 16 too), LAST its last
// touch (lastOf), LIFE ms; 0: none (not a file that counts, or no kind).
export function liveMask(e, last, life) {
  if (last === null || (e.folded && !e.did)) return 0;
  const from = last - life, who = Array.isArray(e.who) ? e.who : null;
  let m = 0;
  if (who !== null && who.length) {
    for (let i = 0; i < who.length; i++) {
      const w = who[i];
      if (!Array.isArray(w)) continue;
      const b = KIND_BIT[w[1]], at = w[3];
      if (b !== undefined && !(typeof at === "number" && at <= from)) m |= b;
    }
  } else if (KIND_BIT[e.did] !== undefined) m |= KIND_BIT[e.did];
  if (e.gone && !(typeof e.gone === "number" && e.gone <= from)) m |= GONE_BIT;
  if ((m & 1) && e.library === true && !e.sensitive) m |= LIB_BIT;
  return m;
}
const lastIn = e => { const L = e.last; return typeof L === "number" && L - L === 0 ? L : typeof e.gone === "number" ? e.gone : null; };
// ((SHOW-M2) lib: how many of the reads are library reads, there only while some are (Library reads on).)
const countsOf = c => c[4] > 0 ? { read: c[0], write: c[1], new: c[2], gone: c[3], lib: c[4] } : { read: c[0], write: c[1], new: c[2], gone: c[3] };
// ((SHOW-M6, the lead's call on the review of SHOW-M5, finding 3: "a chip's count is what that chip alone would show (the
// lens's rule), so the list always matches the tree") Entry E's kinds, each counted while its own newest time is within
// Row life (changes-protocol.md "Per-kind times in a file's who rows": a who row's fifth field, else its own kind at its
// time; a deletion its own kind), as the lens shows a file under that chip alone: into OUT, a 5-slot array of each kind's
// end (read, write, new, gone, and a library read's read again; -Infinity: not counted). Not a file that counts (a
// folder's own entry with no touch, an engine's folded folder not listed itself): every end -Infinity.)
const KT = [0, 0, 0, 0];
// ((MOD-2C6, the lead's call, Dec 14 18:55) LIT(path, t): the time a touch lives its Row life from (its row's light: main.js
// from flow.js litOf), the tree's rule; null: its own time.) ((FIX-2Cw, item 2; the lead's call, Dec 17, from the words Settings
// draws, "a row stays N after it lights") The floor read by that light too (rowlife.js floorAt): a raise of Row life ends
// nothing still alive by its light, a lowering what lit longer ago than the new Row life.)
export function kindEnds(e, life, out, floor = -Infinity, lit = null) {
  out[0] = out[1] = out[2] = out[3] = out[4] = -Infinity;
  if (!e || (e.folded && !e.did) || lastIn(e) === null) return out;
  kindTimesOf(e, KT);
  for (let j = 0; j < 4; j++) { const t = KT[j]; if (!(t > -Infinity)) continue; const l = lit !== null ? lit(e.path, t) : t; if (l > floor) out[j] = l + life; }
  if (out[0] > -Infinity && e.library === true && !e.sensitive) out[4] = out[0];
  return out;
}
const ENDS = [0, 0, 0, 0, 0];
/** The chips' counts of picture PIC at NOW (ms) with Row life LIFE (ms), worked out afresh: {read, write, new, gone}. */
export function liveKindCounts(pic, now, life, floor = -Infinity) {
  const c = [0, 0, 0, 0, 0];
  if (!pic) return countsOf(c);
  // (A path twice: its later entry counts, as the paths' index everywhere takes it.)
  const by = new Map();
  for (const l of [pic.files, pic.outside]) if (Array.isArray(l)) for (const e of l) if (e && typeof e.path === "string") by.set(e.path, e);
  for (const e of by.values()) { kindEnds(e, life, ENDS, floor); for (let j = 0; j < 5; j++) if (ENDS[j] > now) c[j]++; }
  return countsOf(c);
}
// ((SHARE-2Cd, for the checks) The counts taken with a change log: from it (log), or counted afresh (fresh).)
export const COUNTS_LOGS = { log: 0, fresh: 0 };
/** The same counts kept from picture to picture: from the visible set's change log of each picture (treevis.js logOf:
 * the entries changed, the paths gone; the picture before the one the counts took last, or that one again), each live
 * file's kinds and row life's end by path, the ends in a heap (a file leaves its chips when its row life runs out);
 * afresh (liveKindCounts' pass, keeping what it found) when the log can't say: none, another index, a gap, a path twice,
 * another Row life, the clock going back. */
// ((MOD-2C4e) How long a changed path's count before is kept (ms): longer than any row's light waits (a cable's growth, the
// replay, the ripple: flow.js GROW_MS + REPLAY_MS + RIPPLE_MS, 2 s).)
export const PREV_MS = 3000;
// ((FIX-2Cw4, item 1) TEST-ONLY switch, on in the app: a file that left the picture (a log's gone path) held through its row's
// light only when it was counted before it left or is held already (LiveCounts.keepsGone); off: every one, the rule before
// (inv2d 3's comparison).)
export const GONE_HOLDS = { on: true };
export class LiveCounts {
  // ((SHOW-M7, the review of SHOW-M6, finding 8) The heap in parallel arrays (hk: the ends, hx: the records, hj: the kinds),
  // no object a push, and a kind's end pushed only when it changed or wasn't counted: its item already in the heap stays
  // good while the record's end for that kind is the same.)
  // ((MOD-2C4e, the review of MOD-2C4d's issue 4: the chips' counts follow the rows) PREV: each path changed in the last
  // pictures and what it counted before ({at: the take, ends: its kinds' ends then, null: not counted}), so the counts as
  // the rows show them (shown) take a file whose row's light still waits as it was until its row lights.)
  constructor() { this.by = new Map(); this.c = [0, 0, 0, 0, 0]; this.hk = []; this.hx = []; this.hj = []; this.ix = null; this.n = null; this.now = -Infinity; this.life = null; this.pic = null; this.prev = new Map(); this.old = null; }
  /** ((SHOW-M7, job 2: a chip's click dims and fades in its own frame) The processes lens LENS shows bright at NOW with
   * Row life LIFE (ms): tree.js L.bright's rule (the touchers of each live entry seen through the lens, lens.js
   * lensTouchers), from the live files kept here instead of a layout. Every entry live under a lens has a kind live, so
   * it's among them. (No search or tracking: their unlit entries aren't the tree's.) */
  // ((ALERT-2Cd) KEPT: the drawn layout's alert touches and their lights (tree.js L.alarmK, path -> [touch, light]): an alert's
  // touch lives from its light as its red row does (lens.js keptLit), so cat's row dims with that row.)
  brightUnder(lens, now, life, floor = -Infinity, kept = null) {
    // ((MOD-2C6b, REV-MOD-2C6's Medium) Each entry's Row life from its light (LIT), the floor by the touch: the tree's rule.
    // ((FIX-2Cw, item 2) The floor by the light now, the tree's rule still.))
    const out = new Set(), lit0 = this.litFn(), LF = { rowlife: life / 1000, floor }, fl = floorFor(floor, now), K = kept instanceof Map && kept.size ? kept : null;
    for (const x of this.by.values()) {
      const e0 = x.e;
      if (!e0) continue;
      const le = lensEntry(e0, lens);
      if (!le) continue;
      const k = K !== null ? K.get(e0.path) : undefined, lit = k !== undefined && k[0] > -Infinity && k[1] > -Infinity ? keptLit(lit0, k[0], k[1]) : lit0;
      const t0 = Number.isFinite(le.last) ? le.last : typeof le.gone === "number" ? le.gone : null, t = t0 === null || lit === null ? t0 : lit(le.path, t0);
      if (t === null || !(t > fl) || !(life - (now - t) > 0)) continue;
      lensTouchers(le, sinceOf(now, LF), out, e0, lit, fl);
    }
    return out;
  }
  // ((SHOW-M7) Whether path P's row lives at NOW, as of the picture taken last (the ⚠ chip's count, alertFiles): one of its
  // kinds' ends after NOW (its newest touch, of some kind, within Row life: the tree's rule).)
  // ((MOD-2C6) The lights' rule (LIT: set by main.js; kindEnds), or null.)
  litFn() { return typeof this.lit === "function" ? this.lit : null; }
  // ((FIX-2Cs, items 1-3) Whether entry E has a kind counted at NOW (its Row life from its light: kindEnds), by these counts'
  // Row life, floor and lights (the files Inspector's row of a merged entry, main.js filesFollow).)
  livesAs(e, now) { if (!e || this.life === null) return false; kindEnds(e, this.life, ENDS, this.floor, this.litFn()); return ENDS[0] > now || ENDS[1] > now || ENDS[2] > now || ENDS[3] > now; }
  lives(p, now) { const x = this.by.get(p); if (x === undefined) return false; for (let j = 0; j < 4; j++) if (x.end[j] > now) return true; return false; }
  // ((TRACK-2C) NV: a narrowed view's lens (lens.js narrowLens: a tracked terminal, a search), or null: each entry counted
  // as its target touched it (procEntry: its processes' touches alone, every kind: each chip counts its own), so every chip
  // follows the narrowed set; another target (NV's pkey) counts afresh.)
  take(pic, now, life, log = null, floor = -Infinity, relit = null, nv = null) {
    // ((FIX-2Cy6, item 3) A copy's first take (forkFresh's SRC: the drawn counts it was made from), let go of here.)
    const src = this.src ?? null;
    if (src !== null) this.src = null;
    if (!pic) return countsOf([0, 0, 0, 0, 0]);
    const vk = nv?.procs ? nv.pkey : null, view = vk !== null ? e => procEntry(e, nv) : null;
    // ((LAYOUT-2C2) The picture the counts took last, fed to the index again (a relayout of the drawn picture after a staged
    // one's visible stage fed the newer: a log number skipped, as a chip click's second turn does): its records are that
    // picture's already, so only what ran out is taken (580c15a counted every entry afresh: ~20 ms of the click's turn in
    // the PC's real app).)
    const again = pic === this.pic;
    // ((MERGE-SU: FIX-2Cy5's logs with FIX-2Cw's rule; REV-FIX-2Cy5's merge note) OK by logs (STEP with the same Row life and
    // floor: a staged counts stage asks the same test), STEP kept for RULE.)
    const ok = this.logs(pic, now, life, log, floor, nv);
    const step = log !== null && !log.dup && this.ix === log.ix && now >= this.now && (log.n === this.n + 1 || again) && (this.vk ?? null) === vk;
    // ((FIX-2Cw, item 3; REV-FIX-2Cs's Low, scene 402's ✏) Row life or its floor changed, the log in step else: counted afresh by
    // the new Row life, what each changed path counted before its change kept through it while its row's light is known to be
    // still to come (shown's: its merge's next light, else its light as first seen; one never shown settled is let go, as
    // before: m2d3h 4, RVA-1), its ends read again by the new Row life and floor (holdRule), as holdOld keeps them when the
    // view moves. Dropped, ✏ counted a file whose ripple was still on its way at the press, its row still dark and the files
    // Inspector holding it.)
    const rule = !ok && step && this.life !== null;
    if (log !== null) COUNTS_LOGS[ok ? "log" : "fresh"]++;
    if (!ok) {
      // ((FIX-2Ce, item 1) When the view moved (another set of processes shown), what the view before counted and held, kept
      // for the files whose rows' lights still wait (holdOld, once the flow has taken the layout: main.js counts).)
      // ((FIX-2Cy6, item 2; REV-FIX-2Cy5's Medium 3) On any fresh count, not only when the view moved: a staged Row life
      // change's commit, and the first staged picture after a return whose counts were taken as of now meanwhile (the clock
      // gone back), counted every held change at once, ahead of its row's light (the busy label 3,030 beside the strip's 3,000
      // and the read chip 30 for 800 ms; 90 beside 64 for 450 ms). What was held is kept as it was counted, as the files
      // Inspector keeps its held rows as drawn (main.js filesFollow).)
      // ((FIX-2Cy6, item 3) A copy's (a staged counts stage's: forkFresh): what the drawn counts it was made from hold when its
      // commit holds them (holdOld), read then, not as they were at the counts stage: a light that landed while his scroll held
      // the stage was let go there, as the rows and the files Inspector drew it, and kept here it was held again in the commit's
      // frame, whose flow is taken as of the stage's begin (main.js flowTake: its waits again), the read chip 0 and the label
      // 377 beside rg's 40 reads listed.)
      // ((MERGE-SU: FIX-2Cy6's item 2 with FIX-2Cw's item 3; FIX-2Cy6's note for the merge with fixs) Not on the rule path (a
      // change of Row life, the log in step: PREV is kept there and read again by the new Row life, holdRule): kept as OLD
      // too, holdOld would put back the old Row life's ends for a waiting row's unchanged members. Only where PREV is let go.)
      this.old = rule ? null : src !== null ? { by: src.by, prev: src.prev } : { by: this.by, prev: new Map(this.prev) };
      if (rule) {
        // ((FIX-2Cw2, item 2; REV-FIX-2Cw's issue 2) A hold never shown settled (no merge's next light, no due: the flow hasn't
        // taken its layout yet) kept through the change too, marked LOOSE: let go, the fresh count counted the file at once,
        // its light still to come counting as alive, so a press between a picture's count and the flow's take of its layout
        // made ✏ count a file whose row was dark till its ripple landed (1.4 s in the review's check). Its first settled shown
        // or merge clears the mark; while it's on, the file's next change replaces it (was), so it never counts the file as it
        // was two changes back (m2d3h 4, RVA-1).)
        for (const [p, x] of this.prev) { if (x.mAt === undefined && x.due === undefined) { x.loose = true; continue; } if (!(x.mAt !== undefined ? x.mAt > now : x.due > now)) this.prev.delete(p); }
        // ((FIX-2Cw, item 3) A new picture's changes in the same take kept as the log's way keeps them, by the counts before it.)
        if (log.n !== this.n && !again) { for (const p of log.gone) if (this.keepsGone(p)) this.was(p, now); for (const t of log.changed) this.was(t.p, now); }
      }
      this.fresh(pic, now, life, floor, view);
      if (rule) this.holdRule(life, floor); else this.prev.clear();
    }
    else {
      if (log.n !== this.n && !again) {
        // ((MOD-2C4e) What each changed path counted before, kept PREV_MS: no row's light waits longer.)
        if (this.prev.size) for (const [p, x] of this.prev) if (now - x.at > PREV_MS) this.prev.delete(p);
        for (const p of log.gone) { if (this.keepsGone(p)) this.was(p, now); this.set(p, null, now); }
        for (const t of log.changed) { const e = view !== null ? view(t.e) : t.e; this.was(t.p, now); this.set(t.p, e ? kindEnds(e, life, ENDS, floor, this.litFn()) : null, now, e ?? null); }
      }
      // ((FINAL-2C, the smoke m2h-s1's kind chips) RELIT: the paths whose light a take kept since the counts looked last, as
      // this layout's tree took them (main.js treeOpts; tree.js relit): their kinds' ends read again with their lights, as
      // the tree reads their rows'. The counts are worked out before the take keeps its own lights, and expire reads an end
      // again only when it was counted, so a touch dead by its own time at its take (the view's clock past it by over Row
      // life) but alive by the light that take kept was never counted while the tree drew its row lit.)
      if (relit !== null) for (const p of relit) { const r = log.recs?.get(p)?.e, e = r ? (view !== null ? view(r) : r) : this.by.get(p)?.e ?? null; if (e) { this.was(p, now); this.set(p, kindEnds(e, life, ENDS, floor, this.litFn()), now, e); } }
      this.expire(now);
    }
    // ((FIX-2Cs, items 1-3) AFRESH: this take counted afresh (no change kept: main.js filesFollow then can't tell a change's
    // count before from its record).)
    Object.assign(this, { ix: log?.ix ?? null, n: log?.n ?? null, now, life, floor, pic, vk, afresh: !ok });
    return countsOf(this.c);
  }
  /** ((FIX-2Cw, item 3) The changes kept through a fresh count at a change of Row life (take's RULE): each one's ends read again
   * from the entry it counted (its kinds as it counted them: one it left out stays out) by Row life LIFE (ms) and FLOOR, so a
   * raise keeps it alive by its light, a lowering ends what lit longer ago, as the rows and the chips count the rest. */
  holdRule(life, floor) {
    const E = [0, 0, 0, 0, 0], lit = this.litFn();
    for (const w of this.prev.values()) {
      if (w.ends === null || !w.e) continue;
      kindEnds(w.e, life, E, floor, lit);
      const ends = w.ends.slice();
      for (let j = 0; j < 5; j++) if (ends[j] > -Infinity) ends[j] = E[j];
      w.ends = ends;
    }
  }
  /** ((FIX-2Cy5, item 1; REV-FIX-2Cy4's Medium 1) Whether take(PIC, NOW, LIFE, LOG, FLOOR, _, NV) goes on from these counts
   * by LOG (what changed, and what ran out) rather than counting afresh: take's own test, moved here. A staged picture's counts
   * stage leaves such a take to its commit (main.js countsStage), so these stay the drawn layout's until then. */
  logs(pic, now, life, log = null, floor = -Infinity, nv = null) {
    const vk = nv?.procs ? nv.pkey : null, again = pic === this.pic;
    return Boolean(pic) && log !== null && !log.dup && this.ix === log.ix && this.life === life && this.floor === floor && now >= this.now && (log.n === this.n + 1 || again) && (this.vk ?? null) === vk;
  }
  /** ((FIX-2Cy5, item 1) A copy to count afresh in (a staged counts stage's take when logs says no: main.js countsStage)
   * while these stay as they are: its own prev, which take clears; the records, the heap and the rest shared until fresh()
   * makes its own (it writes none of these). Its life unknown, so take counts afresh whatever it's given. */
  // ((FIX-2Cy6, item 3; REV-FIX-2Cy5's issue 5, for the merge with fixs) Each held entry copied too, not only the map: fixs's
  // take writes the entries it keeps in place on its rule path (loose marks; holdRule's ends by the new Row life), which this
  // copy's take reaches (its life NaN), so a staged Row life change's counts stage would have moved the drawn layout's held
  // counts before its commit through entries the two shared.)
  // ((FIX-2Cy6, item 3) And SRC: these counts, whose held changes its take keeps for the commit (take's old).)
  forkFresh() { const prev = new Map(); for (const [p, w] of this.prev) prev.set(p, { ...w }); return Object.assign(Object.create(Object.getPrototypeOf(this)), this, { prev, life: NaN, src: this }); }
  /** ((FIX-2Ce, item 1) After a fresh count for a view that moved ((FIX-2Cy6, item 2) or any other: take), the files HOLD
   * names ([path, how]: main.js countsHold, the paths whose rows' lights still wait) counted as the view before showed them
   * ("old": its count of them, or the count it held while their lights waited), ((FIX-2Ci, item 2) as their rows draw them
   * ({e, kinds})) or not yet ("none") until their rows light (shown); the rest as the new view has them. Once: what the view
   * before counted is let go. */
  holdOld(hold, now) {
    const O = this.old;
    this.old = null;
    if (!O || !hold) return;
    for (const [p, how] of hold) {
      if (how === "old") {
        const pv = O.prev.get(p), x = O.by.get(p);
        this.prev.set(p, pv !== undefined ? { ...pv, at: now } : { at: now, ends: x === undefined || !x.on ? null : x.end.slice(), e: x === undefined || !x.on ? null : x.e });
      } else if (how === "none") this.prev.set(p, { at: now, ends: null, e: null });
      // ((FIX-2Ci, item 2) As its row draws it ({e, kinds}: main.js drawnEntry): the kinds its drawn parts show, from their
      // touches.)
      else if (how && typeof how === "object" && how.e) {
        const ends = kindEnds(how.e, this.life, [0, 0, 0, 0, 0], this.floor, this.litFn());
        for (let j = 0; j < 4; j++) if (!how.kinds.has(COUNT_KINDS[j])) ends[j] = -Infinity;
        if (!how.kinds.has("read")) ends[4] = -Infinity;
        this.prev.set(p, { at: now, ends: ends.some(t => t > -Infinity) ? ends : null, e: how.e });
      }
    }
  }
  /** ((FIX-2Cm, item 3) Path P, whose row's parts light apart (main.js partLooks), counted until its row's last light as that
   * row draws it now (HOW: main.js drawnEntry's {e, kinds}: the kinds its drawn parts show, from their touches; null or no
   * entry: nothing of it), its light as first seen kept (shown's `due`). */
  asDrawn(p, how, now) {
    const w = this.prev.get(p);
    // ((FIX-2Cs, items 1-3) Only a change kept (was, holdOld): one made here before the picture's own count kept its change
    // as drawn and none before it (B), so the order of a staged commit decided how the file was counted (s2a 9).)
    if (w === undefined) return;
    let ends = null, e = null;
    if (how && typeof how === "object" && how.e) {
      ends = kindEnds(how.e, this.life, [0, 0, 0, 0, 0], this.floor, this.litFn());
      for (let j = 0; j < 4; j++) if (!how.kinds.has(COUNT_KINDS[j])) ends[j] = -Infinity;
      if (!how.kinds.has("read")) ends[4] = -Infinity;
      if (!ends.some(t => t > -Infinity)) ends = null;
      e = how.e;
    }
    this.prev.set(p, { ...w, ends, e });
  }
  // ((MOD-2C4e) Path P's count before its change at NOW, kept once (the first while it's kept: the one its row still shows).)
  // ((ALERT-2Cc) And its entry then (e), for the ⚠ count of a held change (alarmShown).) ((FIX-2Cs, items 1-3) B: that entry
  // as counted (null: none), kept whatever else changes the record (asDrawn): the first state of litEntry's merge (shown).)
  // ((FIX-2Cw2, item 2) A LOOSE one (kept through a Row life change before it was ever shown settled: take) replaced by the
  // count now.)
  was(p, now) {
    const w0 = this.prev.get(p);
    if (w0 !== undefined && !w0.loose) return;
    const x = this.by.get(p);
    this.prev.set(p, { at: now, ends: x === undefined || !x.on ? null : x.end.slice(), e: x === undefined || !x.on ? null : x.e, b: x === undefined ? null : x.e });
  }
  // ((FIX-2Cw4, item 1; REV-FIX-2Cw2's Medium) Whether a change that took path P out of the picture is kept (was): only when P
  // was counted before it left, or is held already (a loose hold is then replaced by the count now). A file counted neither
  // before nor after changes no count while its row's light waits (its record is gone, its count before none), yet every
  // count looked for its row by a walk up the tree, once or twice (litMerge, pathWaits): after a jump's commit (his reel's replay of
  // 2496 and 2500) ~3,800 such files a count, 76% of the counts' work: B's commit 19-24 ms in node, 3-5 ms so.)
  keepsGone(p) { return !GONE_HOLDS.on || this.prev.has(p) || Boolean(this.by.get(p)?.on); }
  /** ((MOD-2C4e) The counts as the rows show them at NOW: a path changed in the last pictures whose row's light still waits
   * (WAITS(path): when its row lights, or null) counted as it was before its change; the rest as the picture has them.
   * SETTLED: the waits are the flow's for the layout these counts were taken with (the rows that lit are then let go;
   * else nothing is). `next`: when the first of the held ones lights (Infinity: none). Null when none is held: the counts
   * are take()'s. */
  shown(now, waits, settled, merge = null) {
    this.next = Infinity;
    if (!this.prev.size) return null;
    let c = null;
    for (const [p, w] of this.prev) {
      // ((FIX-2Cs, items 1-3) A change kept with the entry counted before it (B: was) by its touches as each has lit (MERGE(p,
      // before): lens.js litEntry, each process's kinds from its own part of the row, flow.js partsOf; M: the last state so
      // counted, rolled on), not whole at one light: no first-seen cap (each process's own part keeps its re-touch's light,
      // flow.js ripple), so a newer toucher's touch waits for its own part. Null: every touch lit, as it is; undefined: no who
      // rows to go by, the rule below.)
      if (merge !== null && settled && w.b !== undefined) {
        // ((FIX-2Cw2, item 2) Shown settled: no longer LOOSE.)
        if (w.loose) w.loose = false;
        const r = merge(p, w.m !== undefined ? w.m : w.b);
        if (r === null) { this.prev.delete(p); continue; }
        if (r !== undefined) {
          w.m = r.e; w.mAt = r.at;
          if (r.at < this.next) this.next = r.at;
          c ??= this.c.slice();
          const x = this.by.get(p);
          if (x !== undefined) for (let j = 0; j < 5; j++) if (x.on & (1 << j)) c[j]--;
          if (r.e !== null) { kindEnds(r.e, this.life, ENDS, this.floor, this.litFn()); for (let j = 0; j < 5; j++) if (ENDS[j] > this.now) c[j]++; }
          continue;
        }
      }
      let at = waits !== null ? waits(p) : null;
      // (Held no longer than its light as first seen: a row whose light a newer touch puts off counts at the first.)
      if (at !== null && settled) { if (w.loose) w.loose = false; if (w.due === undefined) w.due = at; else if (w.due < at) at = w.due; }
      if (at === null || !(at > now)) { if (settled) this.prev.delete(p); continue; }
      if (at < this.next) this.next = at;
      c ??= this.c.slice();
      const x = this.by.get(p);
      if (x !== undefined) for (let j = 0; j < 5; j++) if (x.on & (1 << j)) c[j]--;
      // ((FIX-2Cy5, item 8; REV-FIX-2Cy4's Low 8) Its old ends by the take's clock (this.now), as its own (x.on) and as the rows,
      // the plan and the files Inspector judge it (livesShown at the counts' take): by the flow's clock the write chip said 57
      // while the strip said 61 and the busy row 60, for 600 ms, as 10 held files' old writes ran out before rg's light.)
      if (w.ends !== null) for (let j = 0; j < 5; j++) if (w.ends[j] > this.now) c[j]++;
    }
    return c === null ? null : countsOf(c);
  }
  /** ((MOD-2C4e) Whether path P's row lives at NOW as the rows show it at WNOW (lives, or as it was while its row's light
   * waits: WAITS as shown's). */
  livesShown(p, now, waits, wnow = now) {
    const w = waits !== null ? this.prev.get(p) : undefined;
    if (w !== undefined) { let at = waits(p); if (at !== null && w.due !== undefined && w.due < at) at = w.due; if (at !== null && at > wnow) { if (w.ends === null) return false; for (let j = 0; j < 4; j++) if (w.ends[j] > now) return true; return false; } }
    return this.lives(p, now);
  }
  /** ((FIX-2Cy4, item 1; REV-FIX-2Cy3's Medium 2) Path P's entry as the rows show it at WNOW (WAITS as livesShown's): as it
   * was while its row's light waits (null: it wasn't counted then), else its own as last taken (null: none). */
  entryShown(p, waits, wnow) {
    const w = waits !== null ? this.prev.get(p) : undefined;
    if (w !== undefined) { let at = waits(p); if (at !== null && w.due !== undefined && w.due < at) at = w.due; if (at !== null && at > wnow) return w.e ?? null; }
    return this.by.get(p)?.e ?? null;
  }
  /** ((ALERT-2Cc, the lead's rule, Dec 15) Whether path P is drawn as an alert at NOW (the layout's clock) as the rows show
   * it at WNOW: while its change's light waits (WAITS as livesShown's), as it was (its row living by its ends then and
   * OLD(its entry then) after NOW: lens.js alarmEnd's, its alert's look's end); else as the layout draws it (ALARMS: tree.js
   * L.alarms, the paths drawn as alerts). So ⚠ counts an alert's file only while its touch that's more than a details read
   * lives, with its red row. */
  alarmShown(p, now, waits, wnow, alarms, old) {
    const w = waits !== null ? this.prev.get(p) : undefined;
    // ((FIX-2Cs, items 1-2) A change counted by its touches as they lit (shown's merge: M, till MAT): as so, the ⚠ chip with
    // 👁 and the others (alert2c 3c: 👁 counted cat's read of .env at its light while ⚠ waited for less's).)
    if (w !== undefined && w.mAt !== undefined) {
      if (!(w.mAt > wnow)) return alarms !== null && alarms.has(p);
      if (!w.m) return false;
      const ends = kindEnds(w.m, this.life, [0, 0, 0, 0, 0], this.floor, this.litFn());
      for (let j = 0; j < 4; j++) if (ends[j] > now) return old(w.m) > now;
      return false;
    }
    if (w !== undefined) {
      let at = waits(p);
      if (at !== null && w.due !== undefined && w.due < at) at = w.due;
      if (at !== null && at > wnow) {
        if (w.ends === null || !w.e) return false;
        for (let j = 0; j < 4; j++) if (w.ends[j] > now) return old(w.e) > now;
        return false;
      }
    }
    return alarms !== null && alarms.has(p);
  }
  /** ((ALERT-2C) When livesShown stops taking path P as it was (WAITS as shown's: its row's light, no later than its light
   * as first seen), null: it isn't held. The ⚠ count is worked out again then: main.js alertCount's next.) */
  heldTo(p, waits) {
    const w = waits !== null ? this.prev.get(p) : undefined;
    if (w === undefined) return null;
    // ((FIX-2Cs) A change counted by its touches as they lit: when the next of them lights.)
    if (w.mAt !== undefined) return w.mAt;
    const at = waits(p);
    return at !== null && w.due !== undefined && w.due < at ? w.due : at;
  }
  // (Path P's kinds' ends (kindEnds; null: gone): its chips follow, each kind counted while its end is after NOW. The heap
  // holds an end and its path's record per kind counted; a record's ends changed meanwhile leave its old ones stale.)
  // ((SHOW-M7, job 2) E: its entry, kept with the record (brightUnder).)
  set(p, ends, now, e = null) {
    let x = this.by.get(p);
    if (x === undefined) {
      if (ends === null || !ends.some(t => t > now)) return;
      this.by.set(p, x = { p, end: [-Infinity, -Infinity, -Infinity, -Infinity, -Infinity], on: 0, e: null });
    }
    if (e !== null) x.e = e;
    const was = x.on;
    for (let j = 0; j < 5; j++) if (was & (1 << j)) this.c[j]--;
    x.on = 0;
    if (ends === null) { this.by.delete(p); return; }
    let any = false;
    for (let j = 0; j < 5; j++) {
      const had = (was & (1 << j)) !== 0 && x.end[j] === ends[j];
      x.end[j] = ends[j];
      if (ends[j] > now) { this.c[j]++; x.on |= 1 << j; if (!had) heapPush(this, ends[j], x, j); any = true; }
    }
    if (!any) this.by.delete(p);
  }
  expire(now) {
    while (this.hk.length && this.hk[0] <= now) {
      const end = this.hk[0], x = this.hx[0], j = this.hj[0];
      heapPop(this);
      if ((x.on & (1 << j)) && x.end[j] === end && end <= now && this.by.get(x.p) === x) {
        // ((MOD-2C6) An end that ran out read again with its row's light: the counts are taken before the flow's take
        // knows it, so a touch whose row lit later counts on to its light's Row life.)
        if (this.litFn() !== null && x.e && kindEnds(x.e, this.life, ENDS, this.floor, this.litFn())[j] > now) { this.set(x.p, ENDS, now, x.e); continue; }
        this.c[j]--; x.on &= ~(1 << j);
        if (!x.on) this.by.delete(x.p);
      }
    }
  }
  // ((TRACK-2C) VIEW: each entry as a narrowed view's target touched it (null: not at all), or null: as it is.)
  fresh(pic, now, life, floor = -Infinity, view = null) {
    this.by = new Map(); this.c = [0, 0, 0, 0, 0]; this.hk = []; this.hx = []; this.hj = [];
    const by = new Map();
    for (const l of [pic.files, pic.outside]) if (Array.isArray(l)) for (const e of l) if (e && typeof e.path === "string") by.set(e.path, e);
    for (const e0 of by.values()) { const e = view !== null ? view(e0) : e0; if (e) this.set(e.path, kindEnds(e, life, ENDS, floor, this.litFn()), now, e); }
  }
}
/** ((SHOW-M7, the lead's call, by the rule "a chip's count is what that chip alone would show") The ⚠ chip's count: the
 * files ⚠ alone shows, each once, not its alerts: each file an alert of picture PIC names while its row lives
 * (LIVES(path): the lens shows an alert's file whole). Two alerts on one file count 1. ((ALERT-2C, the owner, Dec 14:
 * "It behaves like any other") No unseen part: an alert's file counts while its row lives, seen or not, and goes with
 * it, as the other chips' files do.) ((SHOW-M8, the review of SHOW-M7's finding 6) P: PIC's alerted files as alertPaths
 * makes them, kept a picture (main.js alertCount): only the LIVES pass a layout.) */
export function alertFiles(pic, lives, P = alertPaths(pic)) {
  let n = 0;
  for (const p of P.files) if (lives(p)) n++;
  return n;
}
/** ((SHOW-M8, finding 6) Picture PIC's alerted files for alertFiles, sorted out once a picture: files, each file an alert
 * names, once, in the alerts' order. */
export function alertPaths(pic) {
  const all = Array.isArray(pic?.alerts) ? pic.alerts : [], files = [];
  if (!all.length) return { files };
  const had = new Set();
  for (const a of all) {
    const p = a && typeof a === "object" ? a.path : null;
    if (typeof p === "string" && !had.has(p)) { had.add(p); files.push(p); }
  }
  return { files };
}
/** (alertFiles' LIVES without a tree layout's counts: each alert's file's entry in picture PIC (its later one, as the
 * paths' index takes it), its row living at NOW with Row life LIFE (ms).) ((ALERT-2Cc) And drawn as an alert then: its
 * touch that's more than a details read (or the one its alert names) living (lens.js alarmEnd), not a details read since.) */
export function entryLives(pic, now, life, floor = -Infinity) {
  const want = new Set((pic?.alerts ?? []).map(a => a?.path).filter(p => typeof p === "string")), by = new Map(), at = alertTimes(pic);
  if (want.size) for (const l of [pic.files, pic.outside]) if (Array.isArray(l)) for (const e of l) if (e && want.has(e.path)) by.set(e.path, e);
  const E = [0, 0, 0, 0, 0];
  return p => { const e = by.get(p); if (e === undefined) return false; kindEnds(e, life, E, floor); return (E[0] > now || E[1] > now || E[2] > now || E[3] > now) && alarmEnd(e, at.get(p), life, floor) > now; };
}
// (A heap of ends on O, the earliest first: hk the ends, hx their records, hj their kinds (parallel arrays).)
function heapPush(o, k, x, jj) {
  const K = o.hk, X = o.hx, J = o.hj;
  let i = K.length;
  K.push(k); X.push(x); J.push(jj);
  while (i > 0) { const up = (i - 1) >> 1; if (K[up] <= k) break; K[i] = K[up]; X[i] = X[up]; J[i] = J[up]; i = up; }
  K[i] = k; X[i] = x; J[i] = jj;
}
function heapPop(o) {
  const K = o.hk, X = o.hx, J = o.hj, k = K.pop(), x = X.pop(), jj = J.pop(), n = K.length;
  if (n > 0) {
    let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; X[i] = X[c]; J[i] = J[c]; i = c; }
    K[i] = k; X[i] = x; J[i] = jj;
  }
}
