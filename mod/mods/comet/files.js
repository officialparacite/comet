// (FI) The files Inspector (the flow redesign, Dec 11 2026; contract.md "The two Inspectors"): the flow's sink, right of
// the tree in tree mode only. A grid node of the same kind as the process Inspector (IG1: on the grid at its on-screen
// size, its place kept per space and form, the "Stay on top" pin, never hidden, a chip at the view's edge while it's off
// screen; main.js filesAt), with one wide glowing input slot on its left edge (panel.js slotEl). Its rows are the exact
// files the map shows (L.rows' members that are alive, L.rowOf; (R2F-c, E9) an engine's folded folder only when it was
// listed itself, readdir: its touched files are rows of their own), alerts first, then
// the newest touch first; a row: the path cut in the middle to fit, each kind done to it with its count in its last
// toucher's colour (a sensitive file red, with the alert triangle). A windowed list that scrolls by itself (as the comet
// list, U2): only the rows near the view are built. Words go on the hint line (main.js hintOf), the panel shows icons,
// colours and counts. Pure here: main.js places it and draws it (drawFiles), with ACT's handlers.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { U, FG, MUTED, DIM, RED, CYAN, FRAME_BG, FRAME_STROKE, RAISED, ICON, DEAD_NAME, CLEAR, alpha, see, num, textW } from "./look.js";
import { frameGrips } from "./panel.js";
import { shown } from "./words.js";
import { lastBy, procColor } from "./hues.js";
import { KIND_ICON, PIN_S, PIN_IN, INSP_K } from "./draw.js";
import { shortDigits } from "./tree.js";
import { ROW_SPRING } from "./treedraw.js";
import { lifeOf, lifeEl } from "./life.js";
// ((ROWLIFE-2C) Row life's floor: a change never brings dead rows back.)
import { alive as lives } from "./rowlife.js";
import { POINT_FADE } from "./point.js";
import { stripNum } from "./chips.js";
import { filesHead, TREE_HEAD } from "./chrome.js";
// ((H2) The halves: live files above a fixed line, history below it (halves.js).)
import { halfLine, halfList, kindsEls, HIST_NAME, HIST_TIME } from "./halves.js";
// ((SHOW-M) History's caps' count row; a library row's half bright.)
import { lostRow } from "./halves.js";
import { libOf } from "./look.js";
import { agoOf } from "./history.js";
import { compact } from "./screen.js";
// ((SHOW-M5) The chips' lens: the files Inspector lists the tree's files through it, only the kinds on.)
import { lensEntry, timesOf, kindsDone, ownCount, alarmOf, alarmEnd, alertTimes, movedAway, unlistedOf, alertPathsThrough } from "./lens.js";

// Its sizes: the Inspectors' text (INSP_K of what it was before the flow redesign), a row's fixed height (the windowing
// relies on it), the head's, the padding. FILES_TOP: the list's top from the panel's top.
export const FILES_NAME = 13 * U * INSP_K, FILES_SMALL = 12 * U * INSP_K, FILES_TITLE = 20 * U * INSP_K, FILES_KIND = 12 * U * INSP_K;
// ((P3b) A row 28 px below the one before, the videos' pitch (real_view3 file_list `* 28`, a 26 px hover band), in
// their own px as the history rows (halves.js HALF_ROW, HALF_GAP) and the comet list's (draw.js LIST_ROW, LIST_GAP).)
export const FILES_ROW = 26, FILES_GAP = 2, FILES_STEP = FILES_ROW + FILES_GAP, FILES_SPARE = 3;
export const FILES_HEAD = TREE_HEAD, FILES_BORDER = 1.5 * U, FILES_PX = 16 * U, FILES_PY = 12 * U;
export const FILES_TOP = FILES_BORDER + FILES_PY + FILES_HEAD + FILES_GAP;
// ((P3) A px a row's room leaves for Herdr's rounding: a run of glyphs is as wide as its advances' sum rounded up to a
// whole px.)
export const FILES_ROUND = 1;
// ((SHARE-2Cd, for the checks) Files rows made with a change log: from the layout before's (delta), or all made again (full).)
// ((SHARE-2Ce, REV-SHARE-BUSY issue 3) most: the most rows one such call went over by filesRows' own way (past the delta and
// quick ways: each member looked up and its looks worked out, its row made or kept), the long turn the staged files rows'
// warm exists to spread.)
export const FILES_LOGS = { delta: 0, full: 0, most: 0 };
// Its default width (a pane's narrower), its least height (its head and three rows).
export const FILES_W = 380 * U, FILES_W_PANE = 300 * U;
export const FILES_H_LEAST = FILES_TOP + 3 * FILES_STEP + FILES_PY + FILES_BORDER;
// The kinds a row shows, in this order left to right.
export const FILES_KINDS = ["read", "write", "new", "gone"];

// ((M1) FT's tree.js shortDigits, one for both: digit runs of 9 or more read "…", short numbers stay; with Group numbered
// folders on.)
export { shortDigits };
// ((R2F-c, E9) The picture's budget: comet-core sends at most 4,000 touched entries a picture, `files` and `outside`
// together (sensitive and alerted ones always, then crossed-out ones, then the newest up to 30 minutes old), and counts
// those it left out (files_left, outside_left). {n: how many were left out, sent: the touched entries sent}, or null
// when none was (an engine before E9 sends neither number).
export function leftOf(pic) {
  const n = Math.round((Number(pic?.files_left) || 0) + (Number(pic?.outside_left) || 0));
  if (!(n > 0)) return null;
  let sent = 0;
  for (const list of [pic.files, pic.outside]) if (Array.isArray(list)) for (const e of list) if (e && !e.folded && (e.did != null || e.gone != null)) sent++;
  return { n, sent };
}
// ((SHOW-M, show-contract.md §5) What the shown view holds back (its spaces summed: join.js): reads of the system's own
// files (hidden_reads), other accounts' touches of its files (held.others), saves through a backup (held.backups), idle
// terminals (held.idle): {reads, others, backups, idle, libraryOn (Library reads on: the reads are from before)}, or null
// when every one is 0 (no mark). ((MERGE-2M2c1, ENG-2C6's item 4) And the folders opened while Watch › File details is
// off (held.details: counted, not recorded).)
export function heldBackOf(pic) {
  if (!pic || typeof pic !== "object") return null;
  const n = v => { const x = Number(v); return Number.isFinite(x) && x > 0 ? Math.floor(x) : 0; };
  const H = { reads: n(pic.hidden_reads), others: n(pic.held?.others), backups: n(pic.held?.backups), idle: n(pic.held?.idle), devices: n(pic.held?.devices), details: n(pic.held?.details), libraryOn: pic.show?.library === true };
  return H.reads + H.others + H.backups + H.idle + H.devices + H.details > 0 ? H : null;
}
/** The held-back mark's words (H: heldBackOf's; NAME: the view's space or spaces in words). */
export function heldWords(H, name) {
  const parts = [];
  if (H.reads) parts.push(`${num(H.reads)} ${H.reads === 1 ? "read" : "reads"} of the system's own files${H.libraryOn ? " from before Library reads was on" : ""}`);
  if (H.others) parts.push(`${num(H.others)} ${H.others === 1 ? "touch" : "touches"} by other accounts' programs`);
  if (H.backups) parts.push(`${num(H.backups)} backup ${H.backups === 1 ? "file" : "files"} in saves`);
  if (H.idle) parts.push(`${num(H.idle)} idle ${H.idle === 1 ? "terminal" : "terminals"}`);
  // ((MOD-2C4c) Devices' touches while Settings › Show › Devices is off (held.devices).)
  if (H.devices) parts.push(`${num(H.devices)} ${H.devices === 1 ? "touch" : "touches"} of devices such as /dev/null`);
  // ((MERGE-2M2c1, ENG-2C6's item 4) The folders opened while Watch › File details is off, its switch named.)
  if (H.details) parts.push(`${num(H.details)} ${H.details === 1 ? "folder" : "folders"} opened, not recorded while Watch \u203a File details is off`);
  return `Held back in ${name}: ${parts.join(" \u00b7 ")} \u00b7 a click opens Settings \u203a ${heldSection(H) === "watch" ? "Watch" : "Show"}`;
}
/** ((MERGE-2M2d1, the lead's call on MERGE-2M2c1's open point) The section of comet's settings window the held-back mark's
 * click opens (H: heldBackOf's): the one whose switch holds the largest count held back. held.details is Watch's (Watch ›
 * File details); the reads and held's other keys are Show's (Library reads, Other accounts' programs, Backup files in saves,
 * Shells and idle terminals, Devices). A tie, or nothing held back: Show. */
export function heldSection(H) {
  return H && H.details > Math.max(H.reads, H.others, H.backups, H.idle, H.devices) ? "watch" : "show";
}
/** The held-back mark (a small gray eye-off): ID its part's id, SIZE its icon's, HOVER(on, cx) its words, CLICK(cx). */
export function heldEl(id, size, hover, click) {
  return div().id(id).flex_none().size(Math.round(size + 6 * U)).flex().items_center().justify_center().rounded(4 * U).hover(st => st.bg(alpha(MUTED, 0.12)))
    .on_hover((on, cx) => hover(on, cx)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => { cx.stop_propagation(); click(cx); })
    .child(svg(ICON.eyeOff).size(size).text_color(DIM));
}
// Its badge beside a count: "+36k" (screen.js compact), small and gray; ID its part's id, HOVER(on, cx) its words to the
// hint bar (main.js filesHint "files-left").
export function leftEl(id, left, size, hover, pad = 6 * U) {
  const h = Math.round(size + pad);
  return div().id(id).flex_none().h(h).px(5 * U).rounded(h / 2).bg(alpha(MUTED, 0.12)).border(1).border_color(alpha(MUTED, 0.3))
    .flex().items_center().whitespace_nowrap().text_size(size).text_color(DIM).child(`+${compact(left.n)}`)
    .on_hover((on, cx) => hover(on, cx));
}
// The files strip's count (L2's list.js stripEl, 44 px wide, the count at TOP) with the budget's badge under it when
// LEFT (leftOf): the count a little higher then, the badge above the strip's line.
export function stripCount(n, left, w, top, hover) {
  // ((P1) The videos' count: whole with its separators under 10,000 (`1,285`), compact from there (chips.js stripNum);
  // 12 px, 10.5 px when it's 5 letters or more.)
  const words = stripNum(n), count = div().absolute().left(0).w(w).h(16).flex().items_center().justify_center().text_size([...words].length > 4 ? 10.5 : 12).text_color(MUTED).child(words);
  if (!left) return [count.top(top)];
  const it = { id: "list-left", kind: "files-left", n: left.n, sent: left.sent };
  return [count.top(top - 7), div().absolute().left(0).top(top + 9).w(w).flex().justify_center().child(leftEl("list-left", left, 9, (on, cx) => hover(it, on, cx), 4))];
}
// Text cut in its middle to fit W px at SIZE (a path keeps its start and its file's name): "src/a/…/main.rs".
export function midFit(s, size, w) {
  const chars = [...String(s ?? "")], room = Math.floor(w / (size * 0.6));
  if (chars.length <= room) return chars.join("");
  if (room <= 1) return "\u2026";
  const keep = room - 1, head = Math.floor(keep / 2), tail = keep - head;
  return chars.slice(0, head).join("") + "\u2026" + (tail > 0 ? chars.slice(chars.length - tail).join("") : "");
}
// When E was last touched (its delete when it's gone and has no other time), null: never.
export const lastOf = e => Number.isFinite(e?.last) ? e.last : typeof e?.gone === "number" ? e.gone : null;
// ((MOD-2C4, TRUTH-2C's finding 1) A folder's own entry (one with a touch is a row as a file's: tree.js foOf): its row's
// name ends in "/" (as its tree row's pill writes it), and the head counts it apart from the files (dirsOf).)
// ((MOD-2C4d, issue 12) And an "unlisted" one's (lens.js unlistedOf).)
export const dirOf = e => Boolean(e?.folder && (!e.folded || unlistedOf(e)));
const slashOf = (name, dir) => dir && !name.endsWith("/") ? `${name}/` : name;
// (How many of ROWS are folders' rows, once a list.)
const DIRS = new WeakMap();
export function dirsOf(rows) {
  if (!Array.isArray(rows)) return 0;
  let n = DIRS.get(rows);
  if (n === undefined) { n = 0; for (const r of rows) if (r?.dir) n++; DIRS.set(rows, n); }
  return n;
}
/** ((FIX-2Cy4, item 4; REV-FIX-2Cy3's Medium 8) The files strip's count of F (main.js filesDescribe's): the rows listed, less
 * those the live counts don't count (F.gray: with Dead boxes gray, a run-out file's row stays listed, gray). ((FIX-2Cy5, item
 * 7; REV-FIX-2Cy4's Low 7) Its files, as the head counts them: the folders' rows (a process's listing of a folder) left out,
 * and gray's files: the strip said 91 beside the busy row's and the head's 90 when rg listed the busy folder itself.) */
export const stripN = F => (F?.rows?.length ?? 0) - dirsOf(F?.rows) - (F?.gray?.files ?? 0);
// What was done to E and how often ([{k, n}] in FILES_KINDS' order, only kinds done): its `who` rows' counts by kind
// (an older picture without `who`: its own `did` once), deleted once when it's gone.
export function kindsOf(e) {
  // ((SPEED-3) Counted in locals, the list made in order: a busy picture makes hundreds of rows (a filter and a map of
  // FILES_KINDS cost 2.5 us a row in Herdr's engine). The same answer as before.)
  const who = Array.isArray(e?.who) ? e.who : null;
  // ((MOD-2C4e, the review of MOD-2C4d's issue 6) CONTENT: whether any of its reads read more than the details (a content
  // read: a row's own read with no kinds to say otherwise, or a `read` key); none: its reads are details reads, said so.)
  let r = 0, w = 0, nw = 0, content = false;
  if (who) for (let i = 0; i < who.length; i++) {
    const x = who[i];
    if (!Array.isArray(x)) continue;
    const k = x[1], c = ownCount(x);
    // ((SHOW-M6, changes-protocol.md "Per-kind times in a file's who rows") Each other kind the program did, once (its
    // count is the row's): a file Kiro read and then edited says read too. ((SHOW-M7, the review of SHOW-M6, finding 3)
    // The row's own kind only when it's one of its kinds: rm's delete-only row ([rm, "write", 1, T, {gone: T}]) wrote
    // nothing (ownCount).)
    const o = timesOf(x);
    if (k === "read") { r += c; if (c > 0 && (o === null || o.read !== undefined || o.details === undefined)) content = true; } else if (k === "write") w += c; else if (k === "new") nw += c;
    // ((MOD-2C4d, issue 6) A details read a read: counted once, as a read beside the row's own key when it has no read key.)
    if (o !== null) for (const q0 in o) { const q = q0 === "details" ? (o.read === undefined ? "read" : null) : q0; if (q !== null && q !== k && Number.isFinite(Number(o[q0]))) { if (q === "read") { r += 1; if (q0 === "read") content = true; } else if (q === "write") w += 1; else if (q === "new") nw += 1; } }
  }
  if (!who || !who.length) { const d = e?.did; if (d === "read") { r = 1; content = true; } else if (d === "write") w = 1; else if (d === "new") nw = 1; }
  const out = [];
  if (r > 0) out.push(content ? { k: "read", n: r } : { k: "read", n: r, details: true });
  if (w > 0) out.push({ k: "write", n: w });
  if (nw > 0) out.push({ k: "new", n: nw });
  // ((MOD-2C4d, issue 11) A move's old name crossed out by the mover's mark: moved away (its words say so), no delete.)
  if (e?.gone) out.push(movedAway(e) ? { k: "gone", n: 1, moved: true } : { k: "gone", n: 1 });
  return out;
}
// ((R2F-a, round 2: checklist 88 and 100; videos 24 at 17.5 s, 25 at 21-24 s) The colour of each kind done to entry E:
// the colour of the process that did that kind last (its `who` rows by kind, the newest; BY_ID: the picture's processes
// by id), as a history row's kinds have them (history.js fileEntry): {read, write, new} (a kind missing: none known, the
// row's own colour then). Null when E has no `who`. (filesRows asks only for a file with several who rows: with one, its
// kind's colour is the row's own, its last toucher's; a build's 3,600 files cost 4 ms more in Herdr's engine otherwise.)
export function kindColors(e, byId) {
  const by = {};
  // ((SHOW-M7, the review of SHOW-M6, finding 3) Each kind at its own newest time (lens.js kindsDone), not the row's kind
  // at the row's time: Kiro read then edited, a delete-only row wrote nothing.)
  for (const w of Array.isArray(e?.who) ? e.who : []) kindsDone(w, (k, t) => { if ((k === "read" || k === "write" || k === "new") && (!by[k] || t >= by[k].t)) by[k] = { id: w[0], t }; }, false);
  let out = null;
  for (const k in by) { const pr = byId.get(by[k].id); if (pr) (out ??= {})[k] = procColor(pr); }
  return out;
}
// The rows for tree layout L and picture PIC (O.group: Group numbered folders, on unless false; O.byId: the picture's
// processes by id): every alive touched path the map shows once (L.rows' members that L.rowOf knows), each {path, key
// (its tree row), name (as shown), sens, alert, last, kinds, color}; alerts (a sensitive file, or one an alert names)
// first, then the newest touch first, then by path. None outside tree mode.
// ((R2F-d) O.cache (FilesCache, one per copy): the same layout and picture again give the rows made for them (a
// refresh, the warm loop's second); a new one makes again only the rows whose entry, tree row, alert, colour or places
// changed (the rest are the rows made before, unchanged), and puts them in order by merging the new ones, sorted, into
// the order before (the order is total: the same as sorting them all). Without it, every row afresh, as before.)
// ((LAYOUT-2C5, the review of LAYOUT-2C4's issue 1) Busy from the first write of its quick or delta way (quickRows,
// deltaRows: they write its map as they go, its order at their end) until that write ends, as tree.js's node tree is: a
// way Herdr cut off there (a job past its budget runs no finally), whether or not cutMark saw its job, left rows in the map
// its order didn't list (31 or 78 of 90 files listed for good) or let a path go that its order lists (the next quick way
// threw, 30 dead rows listed); filesRows makes a busy cache's rows again from scratch. FILES_BUSY.n: how many times.)
// ((LAYOUT-2C6, the review of LAYOUT-2C5's issue 2) filesWarm's writes too, the third way that writes a cache in place.)
export class FilesCache { constructor() { this.L = null; this.pic = null; this.out = null; this.rows = null; this.pk = null; this.group = undefined; this.busy = false; } }
export const FILES_BUSY = { n: 0 };
export const filesOrder = (a, b) => (Number(b.alert) - Number(a.alert)) || ((b.last ?? -Infinity) - (a.last ?? -Infinity)) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
// ((M6) Whether two kindColors answers (null or {read, write, new}) give the same colours.)
const sameKc = (a, b) => a === b || (a !== null && b !== null && a.read === b.read && a.write === b.write && a.new === b.new);
// (Whether entries A and B say the same for a row: its last touch, kinds and counts, deletion, sensitivity, ((SHOW-M2))
// whether it's a library read.)
function sameEntry(a, b) {
  if (a === b) return true;
  if (a.last !== b.last || a.gone !== b.gone || a.did !== b.did || Boolean(a.sensitive) !== Boolean(b.sensitive) || (a.library === true) !== (b.library === true) || (a.device === true) !== (b.device === true) || dirOf(a) !== dirOf(b)) return false;
  const x = Array.isArray(a.who) ? a.who : null, y = Array.isArray(b.who) ? b.who : null;
  if (x === null || y === null) return x === y;
  if (x.length !== y.length) return false;
  for (let i = 0; i < x.length; i++) {
    const v = x[i], w = y[i];
    if (!Array.isArray(v) || !Array.isArray(w) || v[1] !== w[1] || v[2] !== w[2]) return false;
  }
  return true;
}
// ((SPEED-2b) The processes' colours as the rows read them (hues.js procColor: its hue, gray outside), by id. A row
// whose entry didn't change keeps its colours while every process of the picture before still has its own (one gone or
// recoloured may be its last toucher); with one come, a row whose colour or a kind's colour no process gave (DIM, a kind
// missing) is made again: its toucher may be the one come.)
let RUN = 0;
const huesOf = pic => { const m = new Map(); for (const p of pic.procs ?? []) if (p && typeof p.id === "string") m.set(p.id, procColor(p)); return m; };
const huesKept = (was, now) => { if (was === null || was === undefined) return false; for (const [id, c] of was) if (now.get(id) !== c) return false; return true; };
const alertsKey = pic => (pic.alerts ?? []).map(a => a?.path).filter(p => typeof p === "string").join("\u0000");
// ((ALERT-2Cc) filesAll's AM for one path: drawn as an alert (it alone), or not.)
const NO_PATHS = new Set(), ONE_PATH = p => new Set([p]);
// ((ALERT-2Cc) Whether two of tree.js's L.alarms (null: none known) hold the same paths.)
const sameSet = (a, b) => { if (a === b) return true; if (a === null || b === null || a.size !== b.size) return false; for (const p of a) if (!b.has(p)) return false; return true; };
// ((SPEED-2b) What filesRows and its quick way (quickRows) both ask of entry E at path P (ALERTS: the paths alerts
// name, BY_ID: the picture's processes): whether it's no row, and its looks (sensitive, alert, colour, kinds' colours).)
function noRow(e, p, alerts) {
  // ((LF) Dead boxes gray lays the whole space out: a file never touched is no row here (the touched ones stay, gray
  // once their tree row is).)
  if (!e.did && !e.gone && !e.sensitive && !alerts.has(p) && !(Array.isArray(e.who) && e.who.length)) return true;
  // ((R2F-c, E9) An engine's folded folder is no touched row of its own unless the folder itself was listed (readdir:
  // its own `did`, E9 sends none else): its touched files are rows of their own (the review of E8, finding 2).)
  if (e.folded && !e.did) return true;
  return false;
}
// ((ALERT-2Cc, the lead's rule, Dec 15) AM: the paths the tree draws as alerts (tree.js L.alarms: while a touch that's more
// than a details read lives), so a file that alerted earlier and is only stat'ed since is a details read's row here too.)
function looksOf(e, p, alerts, byId, am = null) {
  // ((MOD-2C4d, the review's issue 1) An alert's row (red, ⚠, first) by lens.js alarmOf, as the tree's: a sensitive file whose
  // details alone were read (a stat) is a details read's row in its toucher's colour.)
  const alert = am !== null ? am.has(p) : alarmOf(e, alerts), sens = alert, color = sens ? RED : lastBy(e, byId) ?? DIM;
  // ((M6) R2F-a's kinds in their processes' colours (only for a file with several who rows) are part of the reuse
  // condition: they follow who's circles and times, which sameEntry doesn't compare, and the processes' hues.)
  const kc = Array.isArray(e.who) && e.who.length > 1 ? kindColors(e, byId) : null;
  // ((SHOW-M2, the review's finding 2) A library read's row is half bright by its own entry, whatever tree row it hangs on
  // (a file in a folded busy folder hangs on the folder's row, never a library one).)
  // ((MOD-2C4c) A device's row (Settings › Show › Devices on: its entry's `device`) dim as a library read's.)
  return { sens, alert, color, kc, lib: !sens && (e.library === true || e.device === true) };
}
/** ((FIX-2Cs, items 1-3) Files row R as entry E has it (E: its touches as they have lit, main.js litMerge, through the
 * layout's lens LENS as filesRows takes it): its kinds, their colours, its colour (its last toucher's; an alert's red stays)
 * and its last touch; null when E has no kind done (not listed yet). BY_ID: the picture's processes by id. */
export function rowAs(r, e0, byId, lens = null) {
  const e = lens && e0 ? lensEntry(e0, lens) : e0, kinds = e ? kindsOf(e) : [];
  if (!kinds.length) return null;
  const kc = e.who?.length > 1 ? kindColors(e, byId) : null;
  return { ...r, last: lastOf(e) ?? r.last, kinds, kc, color: r.sens ? RED : lastBy(e, byId) ?? DIM };
}
export function filesRows(L, pic, o = {}) {
  if (L?.mode !== "tree" || !pic || !Array.isArray(L.rows)) return [];
  const C = o.cache instanceof FilesCache ? o.cache : null, group = o.group === false ? false : true;
  // ((LAYOUT-2C5) A busy cache (its way cut off mid-write): nothing in it read, every row made again (the full way's).)
  if (C && C.busy) { FILES_BUSY.n++; Object.assign(C, { L: null, pic: null, out: null, rows: null, recs: null }); }
  // ((MEM-2C) Rows made for a layout: a warm before them is over (filesWarm's wL let go). It kept the layout the warm
  // began on for the cache's life, every staged picture's copy of the cache carrying it on: after a cut's fresh node tree,
  // a second tree to the copy's end (the owner's-load gate: +18-31 MiB after one cut).)
  if (C !== null) C.wL = null;
  if (C && C.L === L && C.pic === pic && C.group === group && !o.byId) return C.out;
  // ((SHOW-M5) The layout's lens (tree.js L.lens): each row from its entry's lens entry. The quick ways only while the
  // rows kept were made through the same lens (none: both null).)
  const lens = L.lens ?? null, lk = lens?.key ?? null;
  // ((SPEED-3) From what changed alone when it can say (deltaRows), else SPEED-2b's quick way, else every row.)
  const delta = C && !lens && (C.lk ?? null) === null ? deltaRows(L, pic, C, group, o) : null;
  if (o.log) FILES_LOGS[delta !== null ? "delta" : "full"]++;
  if (delta !== null) return delta;
  const quick = C && !lens && (C.lk ?? null) === null ? quickRows(L, pic, C, group, o) : null;
  if (quick !== null) return quick;
  const byPath = new Map(), byId = o.byId ?? new Map((pic.procs ?? []).map(p => [p.id, p]));
  for (const l of [pic.files ?? [], pic.outside ?? []]) for (let i = 0; i < l.length; i++) { const e = l[i]; if (e && typeof e.path === "string") byPath.set(e.path, e); }
  // ((TRACK-2C) A narrowed view's (lens.js narrowLens): the files its target's alerts name alone.)
  const alerts = alertPathsThrough(pic, lens);
  const seen = new Set(), out = [], alive = L.rowOf instanceof Map ? L.rowOf : null;
  const PL = L.places?.abs && L.places?.show ? L.places : null, pk = PL ? `${PL.home}\u0000${PL.tmp}\u0000${PL.F}` : "";
  const was = C && C.rows && C.pk === pk && C.group === group ? C.rows : null, rows = C ? new Map() : null, made = [];
  for (const r of L.rows) for (const p of r?.members ?? []) {
    if (seen.has(p) || (alive && !alive.has(p))) continue;
    seen.add(p);
    const e0 = byPath.get(p), e = lens && e0 ? lensEntry(e0, lens) : e0;
    if (!e) continue;
    if (noRow(e, p, alerts)) continue;
    const key = alive?.get(p) ?? r.key, { sens, alert, color, kc, lib } = looksOf(e, p, alerts, byId, L.alarms ?? null);
    const w = was?.get(p);
    let row;
    if (w !== undefined && w.row.key === key && w.row.alert === alert && w.row.color === color && sameKc(w.row.kc, kc) && sameEntry(w.e, e)) row = w.row;
    else {
      // ((M5, the lead's ruling: checklist 58) Written from where the tree places it: ~/…, $TMPDIR/… or /…, the shown space's
      // own files too (T2's places: L.places.show of its absolute place); `view` for the hint bar.)
      const view = PL ? PL.show(PL.abs(p)) : p, name = shown(view), dir = dirOf(e);
      row = { path: p, view, key, name: slashOf(group ? shortDigits(name) : name, dir), sens, alert, last: lastOf(e), kinds: kindsOf(e), kc, color, lib, dir };
      made.push(row);
    }
    if (rows) rows.set(p, { row, e });
    out.push(row);
  }
  if (o.log && out.length > FILES_LOGS.most) FILES_LOGS.most = out.length;
  let sorted;
  if (C && was && Array.isArray(C.out)) {
    // (The rows kept, in the order before; the new ones sorted and merged in.)
    const kept = C.out.filter(x => rows.get(x.path)?.row === x);
    made.sort(filesOrder);
    sorted = new Array(kept.length + made.length);
    let i = 0, j = 0, k = 0;
    while (i < kept.length && j < made.length) sorted[k++] = filesOrder(kept[i], made[j]) <= 0 ? kept[i++] : made[j++];
    while (i < kept.length) sorted[k++] = kept[i++];
    while (j < made.length) sorted[k++] = made[j++];
  } else sorted = out.sort(filesOrder);
  if (C) Object.assign(C, { L, pic, group, out: sorted, rows, rowsOwner: C, am: L.alarms ?? null, pk, lix: o.log?.ix ?? null, ln: o.log?.n ?? null, hm: huesOf(pic), ak: alertsKey(pic), recs: sorted.map(r => rows.get(r.path)), lid: o.byId ? null : stateOf(L), lk, busy: false });
  return sorted;
}
// ((SPEED-2b) The rows of a layout of T2's index (L.ix: every row's members its live paths, each in one row, rowOf
// theirs) from the visible set's change log of the picture (O.log: the next after the cache's, or the same again):
// a member whose entry the log doesn't name, under the same row, with the processes' hues, the alerts and the places
// as before keeps its row as made (no entry looked up by path, no colour worked out); the others are made as
// filesRows makes them. Null when it can't say (no index, no log, a gap, another index, a path twice): filesRows'
// own way then.)
function quickRows(L, pic, C, group, o) {
  const log = o.log ?? null;
  if (!L.ix || !log || log.dup || o.byId || !C.out || !(C.recs || C.rows instanceof Map) || C.lix !== log.ix || !(log.n === C.ln + 1 || log.n === C.ln) || C.group !== group) return null;
  const PL = L.places?.abs && L.places?.show ? L.places : null, pk = PL ? `${PL.home}\u0000${PL.tmp}\u0000${PL.F}` : "";
  const hm = huesOf(pic);
  // ((ALERT-2Cc) Not when the paths drawn as alerts changed (an alert's look ended while its row lives on): the full way.)
  if (C.pk !== pk || !huesKept(C.hm, hm) || C.ak !== alertsKey(pic) || !sameSet(C.am ?? null, L.alarms ?? null)) return null;
  const came = hm.size > C.hm.size;
  const known = w => w.row.sens || (w.row.color !== DIM && (Array.isArray(w.e.who) && w.e.who.length > 1 ? w.row.kc !== null && w.row.kinds.every(x => x.k === "gone" || w.row.kc[x.k] !== undefined) : true));
  // ((LAYOUT-2C5) Busy from its first write to its end.)
  C.busy = true;
  // ((SPEED-3) After deltaRows (which keeps no records in order): the records in the rows' order again, by path.)
  if (!C.recs) C.recs = C.out.map(r => C.rows.get(r.path));
  // (A copy of the cache (SPEED-2a's stages copy it for a staged layout: the copy shares its Map and records) takes a
  // Map of its own first; a record is never changed but for this run's marks (g: kept, s: made again; RUN: never the
  // same twice), so the cache it was copied from keeps its rows as they were.)
  if (C.rowsOwner !== C) { C.rows = new Map(C.rows); C.rowsOwner = C; }
  const T = log.recs, rows = C.rows, fresh = log.n !== C.ln, gen = ++RUN, made = [];
  let byId = null, alerts = null;
  for (const r of L.rows) for (const p of r?.members ?? []) {
    const w = rows.get(p), t = T.get(p);
    // (A path the index has that the log's records don't: a plain folder, never a row.)
    if (t === undefined || (w !== undefined && (w.g === gen || w.s === gen))) continue;
    if (w !== undefined && w.row.key === r.key && !(fresh && t.lc === log.n) && (!came || known(w))) { w.g = gen; continue; }
    const e = t.e;
    alerts ??= new Set((pic.alerts ?? []).map(a => a?.path).filter(x => typeof x === "string"));
    if (noRow(e, p, alerts)) continue;
    byId ??= new Map((pic.procs ?? []).map(x => [x.id, x]));
    const key = r.key, { sens, alert, color, kc, lib } = looksOf(e, p, alerts, byId, L.alarms ?? null);
    if (w !== undefined && w.row.key === key && w.row.alert === alert && w.row.color === color && sameKc(w.row.kc, kc) && sameEntry(w.e, e)) { w.g = gen; continue; }
    if (w === undefined && rows.get(p)?.g === gen) continue;
    const view = PL ? PL.show(PL.abs(p)) : p, name = shown(view), dir = dirOf(e);
    const row = { path: p, view, key, name: slashOf(group ? shortDigits(name) : name, dir), sens, alert, last: lastOf(e), kinds: kindsOf(e), kc, color, lib, dir };
    if (w !== undefined) w.s = gen;
    const x = { row, e, g: gen };
    rows.set(p, x);
    made.push(x);
  }
  // (The rows kept, in the order before; those gone let go; the new ones sorted and merged in, each with its record.)
  const kept = [];
  for (let i = 0; i < C.out.length; i++) { const w = C.recs[i]; if (w.g === gen && w.s !== gen && w.row === C.out[i]) kept.push(w); else if (w.g !== gen && w.s !== gen && rows.get(C.out[i].path) === w) rows.delete(C.out[i].path); }
  made.sort((a, b) => filesOrder(a.row, b.row));
  const all = new Array(kept.length + made.length);
  let i = 0, j = 0, k = 0;
  while (i < kept.length && j < made.length) all[k++] = filesOrder(kept[i].row, made[j].row) <= 0 ? kept[i++] : made[j++];
  while (i < kept.length) all[k++] = kept[i++];
  while (j < made.length) all[k++] = made[j++];
  const sorted = new Array(all.length);
  for (let q = 0; q < all.length; q++) sorted[q] = all[q].row;
  Object.assign(C, { L, pic, group, out: sorted, pk, ln: log.n, gen, recs: all, hm, lid: stateOf(L), am: L.alarms ?? null, busy: false });
  return sorted;
}
// ((SPEED-3) The rows from what changed alone (a busy picture's 2,500 rows cost 5-16 ms in Herdr's engine each picture
// when every member was looked at): the layout's rowOf (T2's index's) has every alive row's path with its tree row, and
// what changed in it since the layout the cache's rows were made for (L.rowLog: tree.js); the visible set's change log
// names the entries that changed; a row's looks read its entry, the alerts and the colours of the processes its `who`
// rows name (C.dep: by process id, the paths whose rows read it; never fewer, maybe more). Only the paths one of them
// names are looked at again (a row kept when it says the same, as filesRows keeps one), and the order is patched: the
// rows let go taken out, the new ones put in at their places. The same rows as filesRows makes them all; null when it
// can't say (no index, no log, a gap, a held tree's layout, other places or groups): the other ways then.)
// (Patches of up to SPLICE_MAX rows are spliced in and out of a copy of the order (a native copy, a binary search each); more, merged.)
const SPLICE_MAX = 160;
// (What words.js shown and tree.js shortDigits change in a name: a control character, a run of 9 digits, an ellipsis
// (shortDigits joins "…-…"); a name with none of them is its words as it is: one test instead of three replaces.)
const WORDS_ODD = /[\u0000-\u001f\u007f\u2026]|\d{9}/;
// (The layout's rowOf state the rows are made for: none for a held tree's layout (point.js heldTree: its own rowOf).)
const stateOf = L => L && !L.held && (L.rowLog == null || L.rowLog.map === L.rowOf) ? L.lid ?? null : null;
// (Every process id entry E's `who` rows name: lastBy's and kindColors' among them.)
const NO_IDS = Object.freeze([]);
function idsOf(e) {
  const who = Array.isArray(e?.who) ? e.who : null;
  if (!who || !who.length) return NO_IDS;
  const ids = [];
  for (const w of who) if (Array.isArray(w) && !ids.includes(w[0])) ids.push(w[0]);
  return ids;
}
const colorsOf = pic => { const m = new Map(); for (const p of pic?.procs ?? []) m.set(p.id, procColor(p)); return m; };
const alertSet = pic => new Set((pic?.alerts ?? []).map(a => a?.path).filter(p => typeof p === "string"));
// (C.dep for C's rows as they are, with the colours and alerts of the picture they were made for.)
function depMake(C) {
  const dep = new Map();
  for (const [p, x] of C.rows) for (const id of idsOf(x.e)) { const s = dep.get(id); if (s) s.add(p); else dep.set(id, new Set([p])); }
  Object.assign(C, { dep, depN: C.rows.size, depOut: C.out, hc: colorsOf(C.pic), al: alertSet(C.pic) });
}
// (Path P's row now reads entry E: its ids added (the Sets are shared with the cache this one was copied from: one that
// names a path more is harmless there; made afresh once they hold far more than the rows).)
function depAdd(C, p, e) {
  for (const id of idsOf(e)) { const s = C.dep.get(id); if (s) { if (!s.has(p)) { s.add(p); C.depN++; } } else { C.dep.set(id, new Set([p])); C.depN++; } }
}
// (The place of row X in ROWS (filesOrder's): the first not before it.)
function placeIn(rows, x) {
  let lo = 0, hi = rows.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (filesOrder(rows[mid], x) < 0) lo = mid + 1; else hi = mid; }
  return lo;
}
// (ROWS in order with the rows GONE taken out and MADE put in: ROWS itself when neither has any.)
function patchOrder(rows, gone, made) {
  if (!gone.length && !made.length) return rows;
  made.sort(filesOrder);
  if (gone.length + made.length <= SPLICE_MAX) {
    const a = rows.slice();
    for (const r of gone) { let i = placeIn(a, r); if (a[i] !== r) i = a.indexOf(r); if (i >= 0) a.splice(i, 1); }
    for (const r of made) a.splice(placeIn(a, r), 0, r);
    return a;
  }
  const drop = new Set(gone), a = new Array(rows.length + made.length);
  let i = 0, j = 0, k = 0;
  while (i < rows.length) {
    const r = rows[i];
    if (drop.has(r)) { i++; continue; }
    if (j < made.length && filesOrder(made[j], r) < 0) a[k++] = made[j++]; else { a[k++] = r; i++; }
  }
  while (j < made.length) a[k++] = made[j++];
  a.length = k;
  return a;
}
function deltaRows(L, pic, C, group, o) {
  const log = o.log ?? null, R = L.rowLog;
  if (!L.ix || L.held || !R || R.map !== L.rowOf || !log || log.dup || o.byId || !C.out || C.lid == null || C.lid !== R.from || C.lix !== log.ix
    || !(log.n === C.ln + 1 || log.n === C.ln) || C.group !== group || !(C.rows instanceof Map)) return null;
  const PL = L.places?.abs && L.places?.show ? L.places : null, pk = PL ? `${PL.home}\u0000${PL.tmp}\u0000${PL.F}` : "";
  if (C.pk !== pk) return null;
  // ((LAYOUT-2C5) Busy from its first write (the processes' index of its rows, its own Map, the rows) to its end.)
  C.busy = true;
  if (!C.dep || C.depOut !== C.out || C.depN > 4 * C.rows.size + 1000) depMake(C);
  // (Its own Map of the rows (a copy of the cache shares it: SPEED-2a's stages); the records are never changed.)
  if (C.rowsOwner !== C) { C.rows = new Map(C.rows); C.rowsOwner = C; }
  const T = log.recs, rows = C.rows, rowOf = L.rowOf, hc = colorsOf(pic), alerts = alertSet(pic), look = new Set(), todo = [];
  const want = p => { if (!look.has(p)) { look.add(p); todo.push(p); } };
  const by = id => { const s = C.dep.get(id); if (s) for (const p of s) want(p); };
  if (log.n !== C.ln) for (const t of log.changed) want(t.p);
  for (const p of R.paths) want(p);
  for (const [id, c] of hc) if (C.hc.get(id) !== c || !C.hc.has(id)) by(id);
  for (const id of C.hc.keys()) if (!hc.has(id)) by(id);
  for (const p of alerts) if (!C.al.has(p)) want(p);
  for (const p of C.al) if (!alerts.has(p)) want(p);
  // ((ALERT-2Cc) And the paths whose alert's look began or ended (tree.js L.alarms against the rows' own).)
  const am = L.alarms ?? null, am0 = C.am ?? null;
  if (am !== am0) { if (am !== null) for (const p of am) if (am0 === null || !am0.has(p)) want(p); if (am0 !== null) for (const p of am0) if (am === null || !am.has(p)) want(p); }
  const gone = [], made = [];
  let byId = null;
  for (const p of todo) {
    const w = rows.get(p), key = rowOf.get(p), t = key === undefined ? undefined : T.get(p);
    // (Not on the map, or a plain folder (no record), or no row by the rows' rule: none.)
    if (t === undefined || noRow(t.e, p, alerts)) { if (w !== undefined) { rows.delete(p); gone.push(w.row); } continue; }
    const e = t.e;
    byId ??= new Map((pic.procs ?? []).map(x => [x.id, x]));
    const { sens, alert, color, kc, lib } = looksOf(e, p, alerts, byId, am);
    if (w !== undefined && w.row.key === key && w.row.alert === alert && w.row.color === color && sameKc(w.row.kc, kc) && sameEntry(w.e, e)) continue;
    // (A path's words are its place's alone: a row made again keeps them (the same places and grouping: C.pk, C.group).)
    let view, name;
    const dir = dirOf(e);
    if (w !== undefined && Boolean(w.row.dir) === dir) { view = w.row.view; name = w.row.name; }
    else { view = PL ? PL.show(L.absOf?.get(p) ?? PL.abs(p)) : p; name = slashOf(WORDS_ODD.test(view) ? (group ? shortDigits(shown(view)) : shown(view)) : view, dir); }
    const row = { path: p, view, key, name, sens, alert, last: lastOf(e), kinds: kindsOf(e), kc, color, lib, dir };
    rows.set(p, { row, e });
    depAdd(C, p, e);
    if (w !== undefined) gone.push(w.row);
    made.push(row);
  }
  const out = patchOrder(C.out, gone, made);
  Object.assign(C, { L, pic, group, out, pk, ln: log.n, lix: log.ix, lid: stateOf(L), recs: null, hm: huesOf(pic), ak: alertsKey(pic), hc, al: alerts, am, depOut: out, busy: false });
  return out;
}
// ((SPEED-2b, for SPEED-2a's stages) A space's first rows (no layout before: every row made, 37-61 ms in Herdr's engine
// with 3,500 files) over several turns: each filesWarm call makes the rows of the next MAX members of layout L (T2's index's,
// with the visible set's log of PIC), in the order filesRows puts them; filesRows then, from the log, keeps them and makes
// what's left. True when every member has its row. (Not an index's layout, or no log: nothing to warm, filesRows makes all.)
export function filesWarm(L, pic, C, o = {}) {
  const log = o.log ?? null, group = o.group === false ? false : true, max = o.max ?? 600;
  if (L?.mode !== "tree" || !L.ix || !Array.isArray(L.rows) || !log || log.dup || !(C instanceof FilesCache) || C.L === L) return true;
  const PL = L.places?.abs && L.places?.show ? L.places : null, pk = PL ? `${PL.home}\u0000${PL.tmp}\u0000${PL.F}` : "";
  // ((LAYOUT-2C6, the review of LAYOUT-2C5's issue 2) A busy cache started afresh too, its mark let go: a staged picture's
  // copy of a busy drawn cache (stage.js cacheCopy copies the mark) kept it through the warm, so filesRows threw the warmed
  // rows away (every row made again in one turn); a warm cut off mid-write (below) starts again from nothing.)
  if (C.busy || C.wL !== L || C.lix !== log.ix || C.ln !== log.n) Object.assign(C, { L: null, pic: null, rows: new Map(), rowsOwner: C, out: [], recs: [], lix: log.ix, ln: log.n, hm: huesOf(pic), ak: alertsKey(pic), am: L.alarms ?? null, pk, group, gen: 0, wL: L, wr: 0, wm: 0, lid: null, busy: false });
  // ((LAYOUT-2C6) Busy from its first write (its own Map, the rows) to its end, as the quick and delta ways: Herdr cutting it
  // off there left rows in its map its order doesn't list, which filesRows' quick way then never listed.)
  C.busy = true;
  if (C.rowsOwner !== C) { C.rows = new Map(C.rows); C.rowsOwner = C; }
  const T = log.recs, rows = C.rows, made = [], alerts = new Set((pic.alerts ?? []).map(a => a?.path).filter(x => typeof x === "string")), byId = new Map((pic.procs ?? []).map(x => [x.id, x]));
  let ri = C.wr, mi = C.wm;
  for (; ri < L.rows.length && made.length < max; ri++, mi = 0) {
    const r = L.rows[ri], ms = r?.members ?? [];
    for (; mi < ms.length && made.length < max; mi++) {
      const p = ms[mi], t = T.get(p);
      if (t === undefined || rows.has(p)) continue;
      const e = t.e;
      if (noRow(e, p, alerts)) continue;
      const { sens, alert, color, kc, lib } = looksOf(e, p, alerts, byId, L.alarms ?? null), view = PL ? PL.show(PL.abs(p)) : p, name = shown(view), dir = dirOf(e);
      const x = { row: { path: p, view, key: r.key, name: slashOf(group ? shortDigits(name) : name, dir), sens, alert, last: lastOf(e), kinds: kindsOf(e), kc, color, lib, dir }, e, g: 0 };
      rows.set(p, x);
      made.push(x);
    }
    if (mi < ms.length) break;
  }
  C.wr = ri; C.wm = mi;
  // (Merged into the rows made so far, in filesRows' order.)
  made.sort((a, b) => filesOrder(a.row, b.row));
  const was = C.recs, all = new Array(was.length + made.length);
  let i = 0, j = 0, k = 0;
  while (i < was.length && j < made.length) all[k++] = filesOrder(was[i].row, made[j].row) <= 0 ? was[i++] : made[j++];
  while (i < was.length) all[k++] = was[i++];
  while (j < made.length) all[k++] = made[j++];
  C.recs = all; C.out = all.map(x => x.row);
  C.busy = false;
  return ri >= L.rows.length;
}
// ---- (P3) every live file, the programs' own included (round 2: "Nothing is exempt (a process's own files ...)";
// checklist 42: picture 14 of the reel had 620 live files, 244 listed, cargo's own ~/.cargo reads missing). The tree folds a
// program's own files into its comet's +N (tree.js, the `own` Try switch: the visible set's `folded`), so they're no tree
// rows and filesRows (the tree's rows) leaves them out; filesAll adds them. Its rows as filesRows makes them, but no tree
// row (`key` null) and `own` true. (A fill, not a change to filesRows' building: its answer is taken as it is.) A
// program's own file is an outside entry (view.js ownFiles), so only `outside` is read (no index of the picture).
/** ((P3) One per copy: filesAll's rows kept per path while their entry says the same, its last answer.) */
export class FilesOwn { constructor() { this.base = null; this.own = null; this.lit = null; this.pic = null; this.L = null; this.out = null; this.made = new Map(); } }
/** ((P3) ROWS (filesRows' answer for layout L and picture PIC) with the live touched entries of the programs' own files
 * merged in by its order (alerts first, then the newest touch first, then by path): the paths in V.folded (the visible
 * set's own files; V.lit, a search's lit paths: only those while one is on) that the tree doesn't list, each alive (its
 * last touch younger than L's row life). O.group: Group numbered folders, on unless false; O.cache: a FilesOwn. ROWS
 * itself when there's none. */
export function filesAll(L, pic, rows, V, o = {}) {
  const own = V?.folded instanceof Set ? V.folded : null;
  if (!own || !own.size || L?.mode !== "tree" || !pic || !Array.isArray(rows)) return rows;
  const C = o.cache instanceof FilesOwn ? o.cache : null, lit = V.lit instanceof Set ? V.lit : null, group = o.group === false ? false : true;
  if (C && C.base === rows && C.own === own && C.lit === lit && C.pic === pic && C.L === L) return C.out;
  const alive = L.rowOf instanceof Map ? L.rowOf : null, life = (Number(L.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000, now = Number(L.now) || 0;
  const byId = o.byId ?? new Map((pic.procs ?? []).map(p => [p.id, p])), alerts = new Set((pic.alerts ?? []).map(a => a?.path).filter(p => typeof p === "string"));
  const PL = L.places?.abs && L.places?.show ? L.places : null, was = C?.made ?? null, made = new Map(), add = [], list = Array.isArray(pic.outside) ? pic.outside : [];
  for (let q = 0; q < list.length; q++) {
    const e = list[q], p = e?.path;
    if (typeof p !== "string" || !own.has(p) || made.has(p) || (alive && alive.has(p)) || (lit && !lit.has(p))) continue;
    // (As filesRows: a touched file, not a folder's own entry, not an engine's fold unless it was listed itself. ((M7)
    // SPEED-2b's noRow and looksOf: the rows' rules in one place for filesRows, its quick way and this.)
    if ((e.folder && !e.folded && lastOf(e) === null) || noRow(e, p, alerts)) continue;
    const t = lastOf(e);
    if (t === null || !lives(t, now, L)) continue;
    // ((ALERT-2Cc) No tree row: drawn as an alert by the rule itself (lens.js alarmEnd at the layout's clock).)
    const { sens, alert, color, kc, lib } = looksOf(e, p, alerts, byId, alarmEnd(e, alertTimes(pic).get(p), life, L.floor ?? -Infinity) > now ? ONE_PATH(p) : NO_PATHS), w = was?.get(p);
    let row;
    if (w !== undefined && w.row.alert === alert && w.row.color === color && sameKc(w.row.kc, kc) && sameEntry(w.e, e)) row = w.row;
    else { const view = PL ? PL.show(PL.abs(p)) : p, name = shown(view), dir = dirOf(e); row = { path: p, view, key: null, own: true, name: slashOf(group ? shortDigits(name) : name, dir), sens, alert, last: t, kinds: kindsOf(e), kc, color, lib, dir }; }
    made.set(p, { row, e });
    add.push(row);
  }
  let out = rows;
  if (add.length) {
    add.sort(filesOrder);
    out = new Array(rows.length + add.length);
    let i = 0, j = 0, k = 0;
    while (i < rows.length && j < add.length) out[k++] = filesOrder(rows[i], add[j]) <= 0 ? rows[i++] : add[j++];
    while (i < rows.length) out[k++] = rows[i++];
    while (j < add.length) out[k++] = add[j++];
  }
  if (C) Object.assign(C, { base: rows, own, lit, pic, L, out, made });
  return out;
}
// The list's part's height in a panel H tall (a row at the least); its window {h, top, from, to} at scroll TOP (as the
// comet list's, draw.js listWindow): the rows built [from, to), FILES_SPARE beyond the view on each side.
export const filesBoxH = h => Number.isFinite(h) ? Math.max(FILES_ROW, Math.floor(h - FILES_TOP - FILES_PY - FILES_BORDER)) : 12 * FILES_STEP - FILES_GAP;
export const filesTopMost = (n, bh) => Math.max(0, n * FILES_STEP - FILES_GAP - bh);
export function filesWindow(n, bh, top) {
  const t = Math.max(0, Math.min(filesTopMost(n, bh), Number.isFinite(top) ? top : 0));
  return { h: bh, top: t, from: Math.max(0, Math.floor(t / FILES_STEP) - FILES_SPARE), to: Math.min(n, Math.ceil((t + bh) / FILES_STEP) + FILES_SPARE) };
}
// The scroll kept by the row at its top (its path) and how far into it, so new rows above don't move what's in view
// (at the very top the list stays at the top: new rows show).
export function filesAnchor(rows, top, space) {
  const i = Math.min(rows.length - 1, Math.floor(top / FILES_STEP));
  return { space, top, path: i >= 0 ? rows[i].path : null, off: i >= 0 ? top - i * FILES_STEP : 0 };
}
export function filesTopOf(rows, a, space) {
  if (!a || a.space !== space || !(a.top > 0)) return 0;
  const j = a.path === null ? -1 : rows.findIndex(r => r.path === a.path);
  return j >= 0 ? j * FILES_STEP + a.off : a.top;
}
// ((P3) Rows never overlap (video 35 places the files list afresh each frame; LF's rows glide where that's safe): whether
// the rows of a list drawn now, ROWS[FROM, TO) at TOPOF(i), may glide on their springs from PREV (key -> the top each was
// drawn at; KEY(row) its key), H px tall each: only when no row passes another and no row new to the list is placed on
// the way of one that moves (its start, its end or between). Else every row is placed at once this time: a jump never
// draws one row over another, a spring would (a new row at once where an old one starts gliding away from).
export function glideOK(prev, rows, from, to, topOf, h, key = r => r.path) {
  if (!(prev instanceof Map) || !prev.size) return true;
  const ways = [];
  let last = -Infinity;
  for (let i = from; i < to; i++) {
    const a = prev.get(key(rows[i]));
    if (a === undefined) continue;
    if (a <= last) return false;
    last = a;
    const b = topOf(i);
    if (a !== b) ways.push(Math.min(a, b), Math.max(a, b));
  }
  if (ways.length) for (let i = from; i < to; i++) {
    if (prev.has(key(rows[i]))) continue;
    const t = topOf(i);
    for (let q = 0; q < ways.length; q += 2) if (t > ways[q] - h && t < ways[q + 1] + h) return false;
  }
  return true;
}
/** ((P3) The tops ROWS[FROM, TO) are drawn at (key -> top), for the next glideOK. */
export function drawnTops(rows, from, to, topOf, key = r => r.path) {
  const m = new Map();
  for (let i = from; i < to; i++) m.set(key(rows[i]), topOf(i));
  return m;
}
// The ids of its parts with words for the hint line (as filesInspector draws them).
export function filesIds(F) {
  const rows = F?.rows ?? [], W = F?.list ?? filesWindow(rows.length, filesBoxH(NaN), 0);
  const hist = F?.hist ?? [], H = F?.hlist ?? null;
  // ((POLISH-2C, PC-2Cb's open difference 1) The held-back mark too while it's drawn (filesInspector's F.held): left out, a
  // picture's redraw (main.js filesRedraw) dropped its hover while the pointer stayed on it, and GPUI tells no part
  // hovered again while it stays, so the head around it spoke (the owner's PC: "Files: the 2,455 files …" over the mark).)
  return ["files-head", "files-pin", "files-chip", ...(F?.left ? ["files-left"] : []), ...(F?.held ? ["files-held"] : []), ...(rows.length ? ["files-list"] : []), ...rows.slice(W.from, W.to).map(r => `files-row:${r.path}`),
    // ((H2) The history half's parts.)
    ...(F?.half?.line ? ["files-line", "files-hist"] : []), ...(H ? hist.slice(H.from, H.to).map(h => `files-hist:${h.path}`) : [])];
}
const KIND_S = 12 * U * INSP_K;
// How wide a row's kinds are (each icon, its count, the gaps; the alert triangle).
const kindsW = r => r.kinds.reduce((a, x) => a + KIND_S + 3 * U + textW(num(x.n), FILES_KIND) + 7 * U, 0) + (r.sens ? KIND_S + 7 * U : 0);
// A row: the path (middle-cut), its kinds with counts in its colour, the alert triangle on a sensitive file. FADE: its
// brightness (the pointing part's hook; 1 when absent). ((LF) LIFE: its tree row's life (life.js lifeOf's U for this
// layer; ROW: that row, ROW_OF(key)): its parts in a life div of their own (`life:<path>`), dimming and dying with the
// tree row (the same loops), gray once the tree row is.)
function fileRow(r, act, inner, fade, life = null, row = null) {
  const id = `files-row:${r.path}`, it = { id, kind: "files-row", path: r.path, key: r.key, sens: r.sens };
  // ((SHOW-M, show-contract.md §4.1) A library row's half bright as its tree row (look.js LIB_LEVEL toward the panel's fill).)
  // ((SHOW-M2) By its own entry (filesRows' lib), not the tree row it hangs on: a file in a folded busy folder too.)
  const lib = Boolean(r.lib) && !r.sens && !row?.gray, nameW = Math.max(textW("x\u2026", FILES_NAME), inner - 12 * U - kindsW(r)), color = row?.gray && !r.sens ? DEAD_NAME : lib ? libOf(r.color, FRAME_BG) : r.color;
  let el = h_flex().id(id).h(FILES_ROW).flex_none().w_full().rounded(6 * U).hover(st => st.bg(RAISED))
    .on_hover((on, cx) => act.hover(it, 2, on, cx, id)).on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((e, cx) => act.filesPick(r.path, cx, e));
  const parts = [div().id(`files-name:${r.path}`).flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(FILES_NAME).font_weight(r.sens ? 600 : 400).text_color(color)
    .child(midFit(r.name, FILES_NAME, nameW))];
  // ((R2F-a) Each kind in the colour of the process that did it (kindColors), the row's own without one; a sensitive
  // row's all red, a gray one's all gray.)
  for (const x of r.kinds) { const kc = r.sens || row?.gray ? color : lib ? libOf(r.kc?.[x.k] ?? r.color, FRAME_BG) : r.kc?.[x.k] ?? color;
    parts.push(h_flex().id(`files-kind:${r.path}:${x.k}`).flex_none().items_center().gap(3 * U)
      .child(svg(KIND_ICON[x.k]).flex_none().size(KIND_S).text_color(kc)).child(div().text_size(FILES_KIND).text_color(kc).child(num(x.n)))); }
  if (r.sens) parts.push(svg(ICON.alert).id(`files-alert:${r.path}`).flex_none().size(KIND_S).text_color(RED));
  const lv = row ? lifeOf(row, life, r.path) : { level: 1, ms: 0, dying: null };
  el = el.child(lifeEl(r.path, lv, null, null, b => b.flex().flex_row().items_center().gap(7 * U).px(6 * U).children(parts)));
  // ((PT) Given, always drawn with it and its native fade (point.js POINT_FADE): a change of it eases. (M3) The pointing
  // level on the row's own div, LF's life level on its life div inside: the two multiply.)
  if (typeof fade !== "function") return el;
  const a = fade("file", r.path);
  return el.opacity(Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1).transition("opacity", POINT_FADE);
}
// ((H2) A history row: a file whose row's life ran out (history.js), its path and kinds in its last toucher's colour,
// dimmed, how long ago it was last touched at its right end; FADE: the pointing part's hook ("file", its path).)
export function fileHistRow(h, act, inner, now, fade) {
  // ((SHOW-M) A library entry's history row half bright (history.js fileEntry's lib) before it's dimmed as any history row.)
  const id = `files-hist:${h.path}`, it = { id, kind: "files-hist", path: h.path }, c = h.sens ? RED : h.lib && h.color ? libOf(h.color, FRAME_BG) : h.color ?? DIM;
  const when = agoOf(now - h.last), nameW = Math.max(textW("x\u2026", FILES_NAME), inner - 12 * U - kindsW(h) - textW(when, FILES_SMALL) - 8 * U);
  let el = h_flex().id(id).h(FILES_ROW).flex_none().w_full().items_center().gap(7 * U).px(6 * U).rounded(6 * U).hover(st => st.bg(RAISED))
    .on_hover((on, cx) => act.hover(it, 2, on, cx, id)).on_mouse_down("left", (_e, cx) => act.press(cx))
    .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(FILES_NAME).text_color(alpha(c, HIST_NAME)).child(midFit(shortDigits(shown(h.view ?? h.path)) + (h.dir ? "/" : ""), FILES_NAME, nameW)))
    .children(kindsEls(h.kinds, c, HIST_NAME, `files-hkind:${h.path}`))
    .when(h.sens, e => e.child(svg(ICON.alert).flex_none().size(KIND_S).text_color(alpha(RED, HIST_NAME))))
    .child(div().flex_none().whitespace_nowrap().text_size(FILES_SMALL).text_color(alpha(DIM, HIST_TIME)).child(when));
  const a = typeof fade === "function" ? fade("file", h.path) : 1, lv = Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1;
  el = el.opacity(lv).transition("opacity", POINT_FADE);
  return el;
}
// Its pin, Stay on top (ON: pinned), as the process Inspector's (draw.js pinEl), at the title's right end.
const filesPin = (on, act, s) => h_flex().id("files-pin").absolute().right(PIN_IN).top(PIN_IN).size(PIN_S).rounded(6 * U).items_center().justify_center()
  .cursor_pointer().bg(on ? alpha(CYAN, 0.14) : see(alpha(FRAME_BG, 0.92), s)).border(1).border_color(on ? alpha(CYAN, 0.7) : FRAME_STROKE).hover(st => st.border_color(MUTED))
  .child(svg(ICON.pin).size(13 * U).text_color(on ? CYAN : MUTED))
  .on_hover((hov, cx) => act.hover({ id: "files-pin", kind: "files-pin" }, 3, hov, cx))
  .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); act.press(cx); }).on_click((_e, cx) => act.pinFiles(cx));

/** The files Inspector for F {rows, list} (filesRows, filesWindow), W wide; O.pin: Stay on top on; O.dragging: a drag of
 * its frame going on (the window's moves followed); O.see: Panels see-through; O.fade: the pointing part's hook; O.grips:
 * the handlers its frame's grips call (main.js: its own drag); (LF) O.life: the rows' life (life.js lifeOf's U for this
 * layer), O.row(key): a row's tree row. */
export function filesInspector(F, act, w, o = {}) {
  // ((P3) The rows' room: the panel less its padding and its border (names were clipped by the kinds column: `…rcgu.(`),
  // less a px for Herdr's rounding of a run of glyphs up to whole px.)
  const inner = w - 2 * FILES_PX - 2 * FILES_BORDER - FILES_ROUND, rows = F?.rows ?? [], W = F?.list ?? filesWindow(rows.length, filesBoxH(NaN), 0), kids = [];
  // ((P1) The videos' head (real-wide at 11 s): `🗋 N live files` at 14 px over a thin line, no pin (chrome.js filesHead).)
  // ((R2F-c) The touched files comet-core left out of the picture (its budget): a small gray badge, its words in the hint bar.)
  // ((SHOW-M, show-contract.md §5) Beside it the held-back mark while something is held back (F.held: heldBackOf), its words
  // on the hint bar, a click opening Settings › Show ((MERGE-2M2d1) or Watch: heldSection).)
  const badge = F?.left ? leftEl("files-left", F.left, FILES_SMALL, (on, cx) => act.hover({ id: "files-left", kind: "files-left", n: F.left.n, sent: F.left.sent }, 3, on, cx)) : null;
  const mark = F?.held ? heldEl("files-held", FILES_SMALL, (on, cx) => act.hover({ id: "files-held", kind: "files-held" }, 3, on, cx), cx => act.showHeld?.(cx)) : null;
  // ((MOD-2C4) Its count the live files' (the folders' rows counted apart: dirsOf), both in the hint bar's words.)
  // ((FIX-2Cy4, item 4) A row the live counts don't count (F.gray, Dead boxes gray: main.js filesNotLive) apart too.)
  const dirs = dirsOf(rows), gray = F?.gray ?? null;
  kids.push(filesHead(rows.length - dirs - (gray?.files ?? 0), badge && mark ? h_flex().flex_none().gap(4 * U).items_center().child(badge).child(mark) : badge ?? mark,
    (on, cx) => act.hover({ id: "files-head", kind: "files-head", n: rows.length, dirs, gray: gray?.rows ?? 0, grayDirs: gray ? gray.rows - gray.files : 0, out: gray?.out ?? 0 }, 2, on, cx)));
  // ((LF) Each row at its place in the list, gliding there on its top spring when rows come or go above it (the rows
  // below a row that went close up, no jump); the scroll moves the list's items at once. ((P3) Only when F.glide allows
  // it (main.js filesDescribe: glideOK): a new row placed on a moving row's way, or one passing another, and all are
  // placed at once instead, so no row is ever drawn over another.)
  const items = [], rowOf = typeof o.row === "function" ? o.row : () => null, glide = F?.glide !== false;
  for (let i = W.from; i < W.to; i++) {
    const el = fileRow(rows[i], act, inner, o.fade, o.life ?? null, rowOf(rows[i].key)).absolute().left(0).top(i * FILES_STEP);
    items.push(glide ? el.spring("top", ROW_SPRING) : el);
  }
  if (rows.length) kids.push(div().id("files-list").relative().flex_none().w_full().h(W.h).overflow_hidden()
    .on_hover((on, cx) => act.hover({ id: "files-list", kind: "files-list", n: rows.length, dirs }, 1, on, cx)).on_scroll_wheel((e, cx) => act.filesWheel(e, cx))
    .child(div().id("files-items").absolute().left(0).top(-W.top).w_full().h(Math.max(W.h, rows.length * FILES_STEP)).children(items)));
  // ((H2) With History on: the live half above (its room kept while it's empty, so the line never moves), the line with
  // the history's count, the history half growing up from the bottom (F.hist newest first, F.hlist its window).)
  const half = F?.half;
  if (half?.line) {
    if (!rows.length) kids.push(div().id("files-live-empty").h(half.live).flex_none());
    const hist = F.hist ?? [], H = F.hlist, now = Number.isFinite(o.now) ? o.now : 0, built = [];
    // ((SHOW-M) The lost row (halves.js withLost) at its oldest end, gray, not counted.)
    for (let i = H.from; i < H.to; i++) built.push([i, hist[i].lost ? lostRow(hist[i], "files-hlost", inner) : fileHistRow(hist[i], act, inner, now, o.fade)]);
    const hn = hist.length - (hist.length && hist[hist.length - 1].lost ? 1 : 0);
    kids.push(halfLine("files-line", hn));
    kids.push(halfList("files-hist", H, built, (e, cx) => act.histWheel("files", e, cx), (on, cx) => act.hover({ id: "files-hist", kind: "files-hist-list", n: hn }, 1, on, cx), F.hglide !== false));
  }
  // ((P3) O.over: slid out of its strip over the tree, its card clear: the slide-out's 84% fill and Tint's wash (list.js
  // sideEl) let the tree through, as video 32 at 21 s.)
  let el = v_flex().id("comet-files-inspector").relative().size_full().overflow_hidden().rounded(14 * U).bg(o.over ? CLEAR : see(FRAME_BG, o.see)).border(FILES_BORDER).border_color(FRAME_STROKE)
    .on_mouse_down("left", (_e, cx) => act.press(cx))
    .child(v_flex().id("files-scroll").size_full().px(FILES_PX).py(FILES_PY).gap(FILES_GAP).overflow_hidden().children(kids));
  // (Its title moves it, every edge and corner resizes it, as the process Inspector's: panel.js frameGrips, its own drag.)
  // ((P1) No pin: tree mode's (round 2b: nothing is pinned).)
  // ((FIXF-2, N5) O.frame false (tree mode): no grips, as the process Inspector's: nothing is moved or resized.)
  if (o.frame !== false) el = el.children(frameGrips("files", o.grips ?? act));
  if (o.dragging) el = el.on_window_mouse_move((e, cx) => (o.grips ?? act).frameMove(e, cx)).on_window_mouse_up("left", (_e, cx) => (o.grips ?? act).frameUp(cx));
  return el;
}
// (As IG1's chip, panel.js chipEl) The chip pointing to it while it's off screen (C from panel.js chipOf; DX, DY: where
// it's drawn from): a file icon and the arrow toward it; a click brings it into view (act.filesChip).
export function filesChipEl(c, dx, dy, act, s = 0) {
  const arrow = div().text_size(12 * U).font_weight(600).text_color(MUTED).child(c.arrow), icon = svg(ICON.file).flex_none().size(13 * U).text_color(MUTED);
  const before = c.ox < 0 || (c.ox === 0 && c.oy < 0);
  return h_flex().id("files-chip").absolute().left(c.x - dx).top(c.y - dy).w(c.w).h(c.h).rounded(c.h / 2).items_center().justify_center().gap(5 * U)
    .cursor_pointer().bg(see(alpha(FRAME_BG, 0.92), s)).border(1).border_color(FRAME_STROKE).hover(st => st.border_color(MUTED))
    .children(before ? [arrow, icon] : [icon, arrow])
    .on_hover((on, cx) => act.hover({ id: "files-chip", kind: "files-chip", ox: c.ox, oy: c.oy }, 3, on, cx))
    .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); act.press(cx); }).on_click((_e, cx) => act.filesChip(cx));
}
