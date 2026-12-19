// The tree map's drawing (part FT, contract.md Dec 11 2026 "the flow redesign"): the rows of tree.js's layout as the
// canvas's world (a frame with a faint fill in its toucher's colour, the chevron on a folder, its folder or file icon,
// the name cut to its row, the kind icon at the right end, the +N badge, root names bold, the guides), and the rows'
// meters as their own content (as draw.js metersContent: a view of its own, their widths gliding natively). Each row
// is one box at its place with its parts inside it, so a row glides to a new place on a native `top` spring keyed by
// its stable id (its key); its meter rides the same spring. Matrix's dot grid stays the canvas's. Only building here:
// every place and size was worked out with the layout (tree.js), and only the rows in the view's region are built.
import { keep } from "./build.js";
import { div, svg, PathBuilder, Background } from "gpui-kit";
import {
  CARD_BG, CARD_STROKE, TILE_BG, FG, MUTED, DIM, RED, SENS_BG, SENS_TEXT, DID_ICON, ICON as ICONS, U, fit, mix, textW, see,
  DEAD_CARD, DEAD_CARD_LINE, DEAD_NAME, DEAD_LINE, alpha, POPOVER, num, WHITE, DEAD_FILL, RAISED, FRAME_STROKE,
} from "./look.js";
// ((SHOW-M) A library row's half-bright name, icons and meter.)
import { libOf, SHOW_BUSY, showOn } from "./look.js";
import { shared } from "herdr";
import { shown } from "./words.js";
import { AT_100, METER_H, METER_LEAST, METER_SPRING, PX_EPSILON } from "./draw.js";
import { ROW_PAD, CHEV_W, ICON, ICON_GAP, NAME_SIZE, KIND_W, BADGE_W, GUIDE_IN } from "./tree.js";
// ((L2) The list's names cut in the middle or at their end.) ((R2F-b) A busy row's hover list: its places.)
import { cutName, cutMiddle, POCKET_ROWS, POCKET_PAD, POCKET_ROW_IN, POCKET_BAR_ROOM, POCKET_SPRING, pocketBar, GLIDE_SPRING, GLIDE_FRAME_MS, glided, guideIn } from "./screen.js";
import { lifeOf, lifeEl, LATER_MS, overOf } from "./life.js";
import { POINT_FADE } from "./point.js";

// The rows' own icons (24-unit SVGs, tinted with the text colour).
// ((P2, item 3) A folded busy row's: a stack of two folders, the back one dimmer (the videos' fold icon).)
export const TREE_ICON = { folder: "mods/comet/icons/folder.svg", file: "mods/comet/icons/file.svg", folders: "mods/comet/icons/folders.svg" };
// How a row moves to a new place: a native spring on its top (no overshoot), as quick as the reference's glide, settling
// at half a pixel ((M1) draw.js PX_EPSILON).
// ((MOTION-b) Its response the closest a damping 1 spring comes to layout3's exponential ease, tau 0.12 s: 313 ms, within
// 10% of the way at every moment (a spring starts from rest; the ease starts at its fastest).)
export const ROW_SPRING = Object.freeze({ response: 313, damping: 1, epsilon: PX_EPSILON });
// The guides: thin, straight, dim (no dots, never ports).
export const GUIDE_W = 1.2, GUIDE_COLOR = DEAD_LINE;
// A row's frame and fill: its toucher's colour at these strengths (a faint fill, a clear frame).
export const FILL_MIX = 0.1, FRAME_MIX = 0.75;
// A meter's middle, above the row's bottom edge.
export const ROW_METER = 4 * U;
// ((FIXF-1, item 1) A dying row's floor: its frame's and icons' least strength (real_view3 draw_row: the frame 0.25 +
// 0.65 lit, the icons 0.4 + 0.6 lit, lit flick()'s 0.12 at a dark blink).)
export const DYING_FRAME = 0.25, DYING_ICON = 0.4;
const line = (w, V) => Math.max(1, w * V.z);
const inR = (V, x, y, w, h) => { const r = V.region; return !r || (x + w >= r.x0 && x <= r.x1 && y + h >= r.y0 && y <= r.y1); };
// The fewest letters a name shows in its row: fewer, it shows only in the hover pill.
const LEAST = 3;
// ((FRAMES-B2) TEST-ONLY switches, both on in the app: ROWS (cut 1: rows that can't show drawn bare, list.js's keep
// renders), MEMO (cut 3: each row's work kept between renders; HITS counts the rows it gave). fb2.mjs draws with each off
// to compare: off is 778b545's way. ((BUSY-2Cb) IDX counts the rows' indexes made, rowsIndex.))
export const FB2 = { rows: true, memo: true, hits: 0, idx: 0, near: 0 };

/** A row's colours: its frame, fill, name, icons. Gray rows in Dead boxes' gray, sensitive ones red, untouched or
 * plain ones the cards' own. */
export function rowColors(r) {
  if (r.sens) return { frame: RED, fill: SENS_BG, name: SENS_TEXT, icon: RED };
  if (r.gray) return { frame: DEAD_CARD_LINE, fill: DEAD_CARD, name: DEAD_NAME, icon: DEAD_NAME };
  if (!r.color) return { frame: CARD_STROKE, fill: CARD_BG, name: MUTED, icon: DIM };
  const fill = mix(TILE_BG, r.color, FILL_MIX);
  // ((SHOW-M, show-contract.md §4.1) A library row: its name, kind icon and meter in its process's hue mixed LIB_LEVEL
  // toward its own fill; its card and frame as a live row's.)
  if (r.lib) { const half = libOf(r.color, fill); return { frame: mix(CARD_STROKE, r.color, FRAME_MIX), fill, name: half, icon: half, lib: true }; }
  return { frame: mix(CARD_STROKE, r.color, FRAME_MIX), fill, name: FG, icon: r.color };
}
// ((P2, item 1) The list's rows as the 2b videos draw them (manim real_view3 draw_row; real-wide at 4 s, 24 at 17 s): a
// lit row's fill the cards' with a touch of its process's hue (#1e2329 for violet), its border the hue, its name light
// (FG, never dimmed by its life: only its frame, fill, icons and meter dim and flicker), its meter along the box's bottom
// under the letters, clear of them. Border widths in px at 100% text.)
export const LIST_FILL_MIX = 0.08, LIST_FOLD_MIX = 0.12, LIST_FRAME_A = 0.9, LIST_FRAME_W = 1.6, LIST_PLAIN_W = 1.2, LIST_GRAY_W = 1.3;
export const LIST_GRAY_ICON = mix(DEAD_FILL, DEAD_NAME, 0.8);
/** A list row's colours (its frame, fill, name, icons, border width): sensitive red, gray (kept by fold back) the dead
 * grays, untouched the cards' own with a light name, lit as above. */
export function listColors(r) {
  if (plainRow(r)) return { frame: LIST_PLAIN_FRAME, fill: CARD_BG, name: FG, icon: MUTED, w: LIST_ROOT_W, plain: true };
  if (r.sens) return { frame: RED, fill: SENS_BG, name: SENS_TEXT, icon: RED, w: LIST_FRAME_W };
  // ((P2, item 4; real-wide at 26 s, 36 at 26 s) A gray row the videos' plain gray: #1d201f, its line #3a3f3d, its
  // name gray, its icon and chevron a little dimmer.)
  if (r.gray) return { frame: DEAD_LINE, fill: DEAD_FILL, name: DEAD_NAME, icon: LIST_GRAY_ICON, chev: DEAD_NAME, w: LIST_GRAY_W };
  if (!r.color) return { frame: CARD_STROKE, fill: CARD_BG, name: FG, icon: MUTED, w: LIST_PLAIN_W };
  const fill = mix(CARD_BG, r.color, r.busy ? LIST_FOLD_MIX : LIST_FILL_MIX);
  // ((SHOW-M, show-contract.md §4.1) A library row half bright: its name, kind icon (and listMeters' meter) in its hue mixed
  // LIB_LEVEL toward its fill; its card and frame as a live row's.)
  if (r.lib) { const half = libOf(r.color, fill); return { frame: alpha(r.color, LIST_FRAME_A), fill, name: half, icon: half, w: LIST_FRAME_W, lib: true }; }
  return { frame: alpha(r.color, LIST_FRAME_A), fill, name: FG, icon: r.color, w: LIST_FRAME_W };
}
// ((P2, item 2; real-wide at 1.5 and 4 s) `/` always plain: never a process's hue, never red (the lead's red parents
// start below it), no kind icon, no meter; and the space's row at rest (nothing lit in it): both drawn as the videos'
// plain rows, bright, never dimmed like gray ones: the cards' fill, a light gray border (white at 0.42, 1.8 px), the muted
// icon, a light bold name, their chevrons kept (the lead, ~02:05: checklist 10, videos 21-28 and 33).)
export const LIST_PLAIN_FRAME = alpha(WHITE, 0.42), LIST_ROOT_W = 1.8;
// ((P2) A space's row plain while lit too, as every 2b video draws it (real-wide at 15 s, 35 at 15 s: `Repos/rift/` with
// the light gray border over its lit rows; real_view3 row_look gives `/` and the space no colour), red only above a
// sensitive file (the lead's red parents).)
// ((MOD-2C4) Either lit by its own folder's entry (tree.js `self`: `ls` in the project, V7's footage) is drawn lit, as any
// folder's row: its toucher's frame, fill and kind icon, its meter.)
export const plainRow = r => !r?.self && (Boolean(r?.pinned) || (r?.space != null && !r.gray && !r.sens && !r.sensIn));
/** A list row's life (life.js lifeOf for layer U), full for a plain row: `/` and a resting space row never dim or die
 * ((MOD-2C4) nor one lit by its own touch: it stays, its meter running down, and goes plain at its end). */
export const listLife = (r, u) => plainRow(r) || r?.self ? FULL_LIFE : lifeOf(r, u);
/** ((FIX-2Cw5, item 1; REV-FIX-2Cw4's Low) Folder row R's look by its newest light come by U.now, when the flow took that one
 * after R's layout (U.tints: main.js litTints, the latest first): {color, by, did}, or null when there's none or it's R's
 * own. Not a red row, a gray one, one lit by its own touch, nor one no process lights. A light at the take came after the
 * layout that coloured the rows above its file: the space row's meter, and a folder's colour, kept the process that touched
 * before until the next layout. */
export const tintOf = (u, r) => {
  const x = r?.color == null ? null : overOf(u, r);
  return x === null || (x.by === r.by && x.did === r.did && (x.lib && x.key === r.key) === Boolean(r.lib)) ? null : x;
};
/** ((FIX-2Cw5, item 1) Row copy AT drawn by light TN (tintOf): its toucher's colour and kind, a library's or a device's own
 * folder entry half bright (tree.js lib). AT, changed. */
export const tinted = (at, tn) => { at.color = tn.color; at.by = tn.by; at.did = tn.did; at.lib = tn.lib && tn.key === at.key; return at; };
// ((P2, item 1) The meter: LIST_METER_H px tall at 100% text, its bottom LIST_METER_IN px above the box's bottom edge
// (inside its border): 17.8-20.4 px in a 22 px box, the video's (its text 7-16, the meter 18-20.6).)
export const LIST_METER_H = 2.6, LIST_METER_IN = 1.6, LIST_METER_LEAST = 2;
/** The list meter's height and its top in its row's box (px) at text size T, the box H px tall. */
export const listMeterAt = (h, t) => { const hh = Math.max(LIST_METER_LEAST, LIST_METER_H * t); return { hh, top: h - LIST_METER_IN * t - hh }; };
// The kind icon at a row's right end: the alert triangle on a sensitive file, a cross for deleted, else what was done.
export const kindIcon = r => r.sens ? ICONS.alert : r.gone ? ICONS.close : r.did ? DID_ICON[r.did] ?? null : null;
// A folder's name written as the reference renders show it, with its slash (rift/, target/, rift-many-…/ ×18).
export const slashed = r => r.kind === "dir" && !String(r.name).endsWith("/") ? `${r.name}/` : String(r.name);
// The name a row shows (layout px wide ROOM at most), cut with "…"; null when not 3 letters fit (the pill shows it).
// ((TP) A name that fits whole shows whatever its length: the home root's "~/", the root "/", a file "a"; only a cut
// one under 3 letters hides. Before, "~/" was dropped as too short: its row showed its chevron and folder, no name.)
export function rowName(r) {
  if (r.cut !== undefined) return r.cut;
  const x = ROW_PAD + CHEV_W + ICON + ICON_GAP, room = r.w - x - ROW_PAD - KIND_W - (r.folded > 0 ? BADGE_W : 0);
  const text = shown(slashed(r)) + (r.group ? ` \u00d7${num(r.group)}` : "");
  r.cut = room < textW("abc", NAME_SIZE) ? null : fit(text, NAME_SIZE, room);
  if (r.cut !== null && r.cut !== text && [...r.cut].length < LEAST) r.cut = null;
  return r.cut;
}
// ((R2F-b) Kind icons side by side at a row's right end, this far apart (layout px).)
export const KIND_STEP = 18 * U;
// Where a row's name starts in it (layout px from its left).
export const NAME_X = ROW_PAD + CHEV_W + ICON + ICON_GAP;

// A row's guide: from its folder's guide line down to its own middle (from the row above it in that folder, or its
// folder's bottom), then across to its left edge. In the row's own px (it moves with the row).
function guideEls(r, prevMid, V) {
  const z = V.z, w = line(GUIDE_W, V), gx = (r.guideX - r.x) * z, top = (prevMid - r.y) * z, mid = r.h / 2 * z;
  return [
    div().absolute().left(gx - w / 2).top(top).w(w).h(Math.max(w, mid - top)).bg(GUIDE_COLOR),
    div().absolute().left(gx).top(mid - w / 2).w(Math.max(w, -gx)).h(w).bg(GUIDE_COLOR),
  ];
}

// ((M1) A row whose light waits for its pulse (UI.waits(key): FF's ripple to it hasn't arrived, flow.arrives): drawn as
// it was last drawn (UI.was: key -> {color, did, gone, kinds}), plain when it wasn't; its colour and kind icon come with the
// pulse (contract: "the row flashes and lights ... when the pulse arrives"). ((MERGE-2M2c2, the lead's call: cable first) A
// sensitive row too, its red with its light: drawn red at the take, it came a second before ⚠ and the files Inspector
// counted it (they follow the light). Its red as it was drawn (`sens`, and `sensIn` for a folder above one), so a row red
// before stays red while its next light waits.) ((SHOW-M4, BASH-T's
// bug 3) Its kinds as drawn too: a row with several showed its own kind's icon alone while its next ripple was in flight.)
// ((MOD-2C4d, the review of mod-2c-truth's issue 10) Its own light (`self`, a space's row or `/` lit by its own touch) as it was
// too: plain while the light it waits for is its own first (it showed rg's colour for 400 ms before eza's light landed).)
export const asBefore = (r, was) => { const b = was?.get(r.key); return { ...r, color: b?.color ?? null, did: b?.did ?? null, gone: b?.gone ?? null, kinds: b?.kinds ?? null, self: b?.self === true, sens: b?.sens === true, sensIn: b?.sensIn === true }; };
/** ((FIX-2Ce, item 1) The parts a row or its record X draws: its kinds ([{k, color, id}]) when it has several, else its own
 * kind by its own process (`by`); none when no process lit it. ((FIX-2Ci, item 2) main.js lists and counts a row held at a
 * turn by them.) ((FIX-2Cw, item 1) The own one's touch `t` too: a record's (listRows keeps it), else a drawn row's own part's
 * (livingOwn's PT) or its newest touch's (LAST); list.js kindsOf's parts carry theirs.) */
export const partsOf = x => Array.isArray(x?.kinds) && x.kinds.length > 1 ? x.kinds : x?.by != null ? [{ k: x.did ?? null, color: x.color ?? null, id: x.by, t: x.t ?? x.pt ?? x.last ?? null }] : [];
/** ((FIX-2Cw, item 1; REV-FIX-2Cs's Medium; the lead's call, Dec 17: a row whose only part dies during the wait goes dark until
 * the new touch lights, nothing holds a dead part) Row ROW drawn as its last-drawn record REC while its light waits (asBefore),
 * with each of REC's parts (partsOf: its kind, process, colour and touch) whose life is over by ALIVE(t) (list.js partAlive at
 * the layout's clock: its own light and Row life) left out, as list.js kindsOf leaves it out of a lit row (livingOwn): drawn as
 * its newest part still alive, its icon alone when that's the only one, and with none left dark (no colour, no icon) until
 * the new touch's light comes. So a re-touch's ripple on its way no longer keeps the eye of a read whose life has ended while
 * 👁 and the files Inspector drop it (scene 401w: 5 frames). A part whose touch isn't known stays.)
 * ((MERGE-SU: FIX-2Cz5's item 1 on FIX-2Cw's rule, the eight steps of FIX-2Cz5's report) OFF(id), a process's colour now or null,
 * given when the record's red has gone while the row waits (listRows' redGone: its alert's look ended): the red flags cleared
 * and each part in its own process's colour (a single-part red record's part carried the red as its colour), so a part still
 * alive (an earlier read of the file living past the alert's end) is drawn as itself, and the row is dark when none lives or
 * nothing is known of its parts. */
function livingWas(row, rec, alive, off = null) {
  if (off !== null) row = { ...row, sens: false, sensIn: false };
  if (!rec || row.sens || row.gone || typeof alive !== "function") return off !== null ? { ...row, color: null, did: null, kinds: null, by: null } : row;
  const parts0 = partsOf(rec), parts = off !== null ? parts0.map(x => ({ ...x, color: off(x.id) ?? null })) : parts0, dead = x => Number.isFinite(x.t) && !alive(x.t);
  if (!parts.some(dead) && off === null) return row;
  const ok = parts.filter(x => !dead(x));
  if (!ok.length) return { ...row, color: null, did: null, kinds: null, by: null };
  let m = ok.find(x => x.k === rec.did && x.id === rec.by) ?? null;
  if (m === null) { m = ok[0]; for (const x of ok) if (x.t > m.t) m = x; }
  return { ...row, did: m.k, by: m.id, color: m.color ?? (off !== null ? null : row.color), kinds: ok.length > 1 ? [m, ...ok.filter(x => x !== m)] : null };
}
/** ((FIX-2Ce, item 1; the lead's rules, Dec 16 18:31) Row R's record at a turn of the flow (main.js turnLooks), drawn by
 * asBefore while a staying process's light still holds the row: R's look as the turn's layout has it (its parts: KINDS,
 * list.js kindsOf's [{k, color, id}] for a file with several kinds, else its own kind by its own process: `by`), each part of
 * a process in PEND (its light still to come: flow.js pendingBy) put back as REC (the row's last-drawn record) drew it, or
 * left out when REC drew none of it (a file's by kind and process, a folder's by process). So a leaving process's look goes
 * (the turn's layout has none of it), a fresh one's shows at once, and a staying one's lights when its own light comes;
 * its red too (`sens`, `sensIn`: kept only as drawn while its own toucher's light waits). COLOR_OF(id): a process's colour
 * now, or undefined. */
// ((FIX-2Cm, items 3 and 4) ALT(k): when REC drew no part of a pending one's kind, that kind as a process drawn as it stands did
// it ({k, color, id, t}: main.js ownPart, its own touch), or null; the parts then led by the newest touch among them, as the
// row's own kind leads (list.js kindsOf). ANY: a part of that kind REC drew stands for a pending one whoever's it was (no
// process left the view: main.js partLooks); at a turn only that process's own (a leaving one's look goes).)
export function turnLook(r, rec, pend, kinds, colorOf, alt = null, any = false) {
  const file = r.kind === "file";
  const cur = file && Array.isArray(kinds) && kinds.length > 1 ? kinds : partsOf(r), drawn = partsOf(rec), parts = [];
  let fell = false;
  for (const p of cur) {
    if (!pend.has(p.id)) { parts.push(p); continue; }
    let q = drawn.find(x => (any || x.id === p.id) && (!file || x.k === p.k)) ?? null;
    if (!q && file && alt && !parts.some(x => x.k === p.k)) { q = alt(p.k); if (q) fell = true; }
    if (q && !parts.some(x => x.k === q.k && x.id === q.id)) parts.push(q);
  }
  if (fell && parts.length > 1) { let i = 0; for (let j = 1; j < parts.length; j++) if (Number.isFinite(parts[j].t) && !(parts[i].t >= parts[j].t)) i = j; if (i > 0) parts.unshift(...parts.splice(i, 1)); }
  const main = parts[0] ?? null, held = r.by != null && pend.has(r.by);
  const sens = Boolean(r.sens) && (rec?.sens === true || !held), sensIn = Boolean(r.sensIn) && (rec?.sensIn === true || !held);
  const tint = p => colorOf(p.id) ?? p.color ?? null;
  return { color: sens || sensIn ? RED : main ? tint(main) : null, did: main?.k ?? null, gone: held ? rec?.gone ?? null : r.gone ?? null,
    kinds: parts.length > 1 ? parts.map(p => ({ k: p.k, color: tint(p), id: p.id, t: p.t })) : null, self: Boolean(r.self) && (rec?.self === true || !held),
    sens, sensIn, by: main?.id ?? null, t: main?.t ?? null };
}
/** ((CRASH, Dec 12 2026) Memory: the last-drawn records WAS (main.js rowsWas, metersWas: a row's key or id, a meter's
 * `run:` id, and the "@" entries) kept only for layout L's rows once they're more than twice its rows: one record per row
 * key ever drawn stayed for the copy's life before (a pane's copy lives for days).) */
export function pruneWas(was, L) {
  const rows = L?.rows;
  if (!(was instanceof Map) || !Array.isArray(rows) || was.size <= 2 * rows.length + 64) return;
  const keep = new Set();
  for (const r of rows) { keep.add(r.key); keep.add(r.id); keep.add(`run:${r.id}`); }
  for (const k of [...was.keys()]) if (!(typeof k === "string" && k.startsWith("@")) && !keep.has(k)) was.delete(k);
}
/** ((MEM-2C2, the review of MEM-2C's finding 1) The records WAS keeps for one layout (listRows' "@rows" and "@memo") let
 * go once the drawn layout L is another (main.js alertsMoved, wherever the drawn layout moves on). They move on only when
 * the rows draw, and comet's layout view in a hidden window takes pictures and draws nothing: after a cut in that spell
 * they kept the layout drawn before it, a second node tree, until the window was shown again. Neither is read for another
 * layout (a keep render asks `last.L === L`, memoOf makes a new memo), so nothing drawn changes.) */
export function wasMoved(was, L) {
  if (!(was instanceof Map)) return;
  for (const k of [ROWS_KEPT, MEMO_KEPT]) { const x = was.get(k); if (x && x.L !== L) was.delete(k); }
}
/** The tree's rows (the canvas's world in tree mode) at view UI.view (default AT_100: everything). UI: {sel: the
 * picked part's id, fade: the pointing part's hook (kind "row", the row's key) or null, waits: key -> whether its pulse
 * hasn't arrived, was: the rows' last drawn lights, life: (LF) the rows' life for this render (life.js lifeOf's U; each
 * row's brightness from its ticks without it)}. */
export function treeContent(L, ui = {}) {
  // ((M2) Nodes see-through, ui.see, carried by the view to the rows' fills (as draw.js mapContent), Tint washing them.)
  const V0 = ui.view ?? AT_100, V = ui.see > 0 ? { ...V0, see: ui.see } : V0, z = V.z, kids = [], sel = ui.sel ?? null, lu = ui.life ? { ...ui.life, waits: ui.waits } : null;
  // (Far out, a row under FAR_PX tall on screen: the rows as bands, one a FAR_PX strip of the screen.)
  if (L.rows.length && L.rows[0].h * z < FAR_PX) return farEl(L, V, ui.fade);
  // (Each row's guide starts at the middle of the row above it in its folder, or at its folder's bottom.)
  const prev = new Map();
  for (const r of L.rows) {
    const p = r.parent === null ? null : L.row.get(r.parent);
    const above = p ? prev.get(p.key) ?? p.y + p.h : null;
    if (p) prev.set(p.key, r.y + r.h / 2);
    // (The guide's piece runs from ABOVE: a row whose span reaches the region is built.)
    const top = above ?? r.y;
    if (!inR(V, r.x - 40 * U, top, r.w + 40 * U, r.y + r.h - top)) continue;
    const wait = Boolean(ui.waits?.(r.key));
    if (!wait) ui.was?.set(r.key, { color: r.color, did: r.did, gone: r.gone, kinds: r.kinds ?? null, sens: r.sens === true, sensIn: r.sensIn === true });
    kids.push(rowEl(wait ? asBefore(r, ui.was) : r, above, V, r.id === sel, ui.fade, lifeOf(r, lu)));
  }
  return div().id("tree-rows").absolute().left(0).top(0).w(L.w * z).h(L.h * z).children(kids);
}
// Far out (the probe: 2,103 rows fitted, each one element, took 15-19 ms to build in Herdr's engine; a row then is a
// third of a pixel tall): each FAR_PX strip of the screen one band from the leftmost row in it to the tree's edge, in
// the colour of the most telling row in it (a sensitive file's red, else a toucher's, else the cards' line).
export const FAR_PX = 2;
// ((PT) FADE (the pointing part's hook): a band as bright as its brightest row, fading natively.)
function farEl(L, V, fade = null) {
  const z = V.z, bands = new Map(), f = typeof fade === "function" ? fade : null;
  for (const r of L.rows) {
    if (!inR(V, r.x, r.y, r.w, r.h)) continue;
    const k = Math.floor(r.y * z / FAR_PX), rank = r.sens ? 3 : r.color ? 2 : 1, c = r.sens ? RED : r.color ?? (r.gray ? DEAD_CARD_LINE : CARD_STROKE), b = bands.get(k);
    const a = f ? f("row", r.key) : 1;
    if (!b) bands.set(k, { x0: r.x, x1: r.x + r.w, c, rank, a });
    else { b.x0 = Math.min(b.x0, r.x); b.a = Math.max(b.a, a); if (rank > b.rank) { b.c = c; b.rank = rank; } }
  }
  const kids = [];
  for (const [k, b] of bands) {
    const el = div().absolute().left(b.x0 * z).top(k * FAR_PX).w(Math.max(1, (b.x1 - b.x0) * z)).h(FAR_PX).bg(b.c);
    kids.push(f ? el.id(`tree-band:${k}`).opacity(Math.max(0, Math.min(1, b.a))).transition("opacity", POINT_FADE) : el);
  }
  return div().id("tree-rows").absolute().left(0).top(0).w(L.w * z).h(L.h * z).children(kids);
}
// One row, its parts inside it, at its place (gliding there on its top spring while the view isn't zooming). (LF) The
// row's own div is its place (and the pointing part's level); its guides hang from it; its frame, fill and parts are in
// its life div (life.js lifeEl: `life:<key>`, its brightness by its ticks, the dying bulb's loops), so the two levels
// multiply. LIFE: lifeOf's {level, ms, dying}.
function rowEl(r, above, V, picked, fade = null, life = { level: 1, ms: 0, dying: null }, bare = false) {
  const z = V.z, c = V.list ? colorsOf(r) : rowColors(r), h = r.h * z, w = r.w * z;
  let el = div().id(r.id).absolute().left(r.x * z).top(r.y * z).w(w).h(h);
  // ((M1) The pointing part's hook: the row's brightness (a div's opacity; 1 when absent).) ((PT) Given, always drawn with
  // it and its native fade (point.js POINT_FADE), 1 while nothing's pointed at: a change of it eases (Herdr fades only a
  // div that had its opacity and fade in the draw before).) ((M3) On the row's own div; LF's life level on its life div
  // inside it: the two multiply.)
  // ((P4) A row coming in or leaving (rowmove.js, R.move {o, tr}): its share of that level, and its own fade.)
  // ((FRAMES-B2) FADE also the hook's level for this row, worked out by listRows (a number).)
  const mo = r.move ?? null, hooked = typeof fade === "function" || typeof fade === "number";
  // ((MOTION-b) In the list always (its opacity and a fade on it at every draw, also at 1): Herdr fades only a div whose
  // fade was on it in the draw before, so a row going fades out from the first render it goes in.)
  if (hooked || mo || V.list) el = el.opacity(Math.max(0, Math.min(1, (typeof fade === "function" ? fade("row", r.key) : typeof fade === "number" ? fade : 1) * (mo ? mo.o : 1)))).transition("opacity", mo?.tr ?? POINT_FADE);
  // ((MOTION-b) A row coming in whose element was still drawn elsewhere goes to its start unseen first (mo.jump).)
  if (V.springs && !mo?.jump) el = el.spring("top", ROW_SPRING);
  // ((R2F-b) The list's rows (V.glide): their left edge and width glide on a resize (indents shrink, the tree narrows), the
  // parts at the right end placed from it and the frame filling the row, so all of it rides the springs.)
  if (V.glide) el = el.spring("left", GLIDE_SPRING).spring("width", GLIDE_SPRING);
  // ((FRAMES-B2, cut 1) BARE: a row that can't show before the rows are drawn again: its own div and its life div only,
  // as above (the same ids, places, springs, opacity and fades; its frame and fill), none of its parts.)
  const bw = V.list ? Math.max(1, (picked ? 1.8 : c.w) * z * U) : line(r.sens ? 1.6 : picked ? 1.8 : 1.2, V);
  const dress = (box, parts) => { const b = box.rounded(6 * U * z).bg(see(c.fill, V.see)).border(bw).border_color(picked ? FG : c.frame); return parts.length ? b.children(parts) : b; };
  if (bare) return el.child(V.glide ? lifeEl(r.key, life, null, null, box => dress(box, NO_PARTS)) : lifeEl(r.key, life, w, h, box => dress(box, NO_PARTS)));
  const guides = above !== null && V.small ? guideEls(r, above, V) : [], parts = [], words = [];
  let floor = null;
  if (V.names) {
    const s = ICON * z, mid = h / 2;
    // ((CUR) A group row's too once tree.js lets it open (its canOpen): its folders listed under it.)
    // ((FIXF-1, item 1) The chevron and icon, and the kind icons below, in colours CC: the row's own, or a dying row's floor's.)
    const chevOf = cc => cc.chev ?? (cc.icon === RED ? RED : MUTED);
    const heads = (cc, out) => {
      if (r.kind === "dir" && r.canOpen !== false && !r.engine)
        out.push(svg(r.open ? ICONS.down : ICONS.chevron).absolute().left(ROW_PAD * z).top(mid - 6 * U * z).size(12 * U * z).text_color(chevOf(cc)));
      out.push(svg(fold ? TREE_ICON.folders : r.kind === "dir" ? TREE_ICON.folder : TREE_ICON.file).absolute().left((ROW_PAD + CHEV_W) * z).top(mid - s / 2).size(s).text_color(cc.icon));
    };
    // ((P2, item 3) A folded busy row in the list: the stacked folders.)
    const fold = V.list && Boolean(r.busy);
    heads(c, parts);
    const name = rowName(r);
    if (name !== null) {
      // ((P2, item 1) In the list the name's line is the box's height, so its letters sit in the box's middle (baseline
      // 15.7 px in 22, the video's), clear of the meter under them; outside the life div: light whatever its life.)
      // ((MOTION) In the list clipped to the row's box: nothing of a row is ever drawn outside it.)
      let t = V.list ? div().absolute().left(NAME_X * z).right(0).top(0).h(h).overflow_hidden().line_height(`${h}px`) : div().absolute().left(NAME_X * z).top(mid - NAME_SIZE * z * 0.65);
      // ((FIX, item 3) A deleted file's or folder's name plain, as the videos draw it (real-wide at 4.0 s `4913`, 27 at 17-19 s
      // `old.js`): its ✕ kind icon at the right end says it (kindIcon).)
      t = t.whitespace_nowrap().text_size(NAME_SIZE * z).font_weight(r.bold ? 700 : 500).text_color(c.name).child(name);
      (V.list ? words : parts).push(t);
    }
    // ((R2F-b, video 25 at 23 s) Several kinds done to a file (the list's rows, R.kinds: [{k, color}], its own kind
    // first): each kind's icon in the colour of the process that did it last, its own at the right end, the rest to its left.)
    const many = V.glide && !c.plain && !fold && Array.isArray(r.kinds) && r.kinds.length > 1 && !r.sens && !r.gone;
    // ((P2, item 3) A fold's kinds are its own, left of its count (busyEl): no kind icon at its right end.)
    const k = many || c.plain || fold ? null : kindIcon(r);
    const kindEls = (cc, out, tint = x => x) => {
      if (many) r.kinds.forEach((x, i) => { const ic = DID_ICON[x.k]; if (ic) out.push(svg(ic).absolute().right((ROW_PAD + KIND_W / 2 - 7 * U + i * KIND_STEP) * z).top(mid - 7 * U * z).size(14 * U * z).text_color(tint(x.color ?? cc.icon))); });
      if (k) out.push((V.glide ? svg(k).absolute().right((ROW_PAD + KIND_W / 2 - 7 * U) * z) : svg(k).absolute().left(w - (ROW_PAD + KIND_W / 2 + 7 * U) * z)).top(mid - 7 * U * z).size(14 * U * z).text_color(cc.icon));
    };
    kindEls(c, parts);
    // ((FIXF-1, item 1) A dying row (life.dying: its life div's bulb going down to DIE_FRAC of its level, deep loops in
    // it) over a floor: its frame and icons at the videos' least (real_view3 draw_row under flick(): the frame (0.25 + 0.65
    // lit), the icons (0.4 + 0.6 lit)) under its life div, whose bulb adds the rest: its box and icons never leave its
    // light name bare (VR6 N1: build/'s rows opening in their last second, drawn as names alone).)
    if (life?.dying) {
      const fc = { chev: alpha(chevOf(c), DYING_ICON), icon: alpha(c.icon, DYING_ICON) }, fl = [];
      heads(fc, fl); kindEls(fc, fl, x => alpha(x, DYING_ICON));
      const box = div().absolute().left(0).top(0).rounded(6 * U * z).border(bw).border_color(alpha(picked ? FG : c.frame, DYING_FRAME)).children(fl);
      floor = V.glide ? box.size_full() : box.w(w).h(h);
    }
    // ((P2, item 3) A folded busy row says its count once (busyEl), no +N pill under its meter.)
    // ((FINAL, FIXF-2's item 18) A gray row in the list draws its name alone, as the videos do then (video 35 at 25 s;
    // real_view3.py draws no +N): the pill stays for a live folder closed by hand and a closed group; r.folded is kept.)
    if (r.folded > 0 && V.small && !fold && !(V.list && r.gray)) {
      // ((P2, item 4; video 24 at 5 and 26 s: s06_tree badge) In the list a +N pill as the videos draw it: raised green-dark,
      // the frames' line, a muted count with its thousands separators, at the right end of a row with no kind icon there.)
      // ((P1) Counts with their separators (look.js num): "+3,103".)
      const label = `+${num(r.folded)}`, bw = textW(label, 11 * U) + 10 * U, end = V.list && !k ? ROW_PAD : ROW_PAD + KIND_W + 4 * U;
      parts.push((V.glide ? div().absolute().right(end * z) : div().absolute().left(w - (end + bw) * z)).top(mid - 8 * U * z).w(bw * z).h(16 * U * z).rounded(8 * U * z)
        .bg(see(V.list ? RAISED : r.gray ? DEAD_CARD : CARD_BG, V.see)).border(V.list ? Math.max(1, z * U) : line(1, V)).border_color(V.list ? FRAME_STROKE : c.frame).flex().items_center().justify_center()
        .text_size(11 * U * z).text_color(V.list ? MUTED : r.gray ? DEAD_NAME : MUTED).child(label));
    }
  }
  const look = box => dress(box, parts), lit = V.glide ? lifeEl(r.key, life, null, null, look) : lifeEl(r.key, life, w, h, look);
  return el.children(floor ? [...guides, floor, lit, ...words] : [...guides, lit, ...words]);
}
const NO_PARTS = Object.freeze([]);

/** The rows' meters (their own content over the rows: main.js MetersPart) at view UI.view: each touched row's along
 * its bottom, by its goal (the ticks it will have a second on), gliding natively; it rides its row's top spring. (LF) Its
 * colour in a life div of its own (UI.life: lifeOf's U for this layer), dimming and dying with its row. */
export function treeMetersContent(L, ui = {}) {
  const V = ui.view ?? AT_100, z = V.z, kids = [], lu = ui.life ? { ...ui.life, waits: ui.waits } : null;
  if (V.meters) for (const r of L.rows) {
    if (!(r.meter > 0) || r.gray || !inR(V, r.x, r.y, r.w, r.h)) continue;
    // ((M1) Fed when its pulse arrives: while it waits, as it was last drawn (UI.was: id -> {goal, color}), none before.)
    const wait = Boolean(ui.waits?.(r.key)), b = wait ? ui.was?.get(r.id) : null, goal = wait ? b?.goal ?? 0 : r.goal ?? r.meter;
    if (!wait) ui.was?.set(r.id, { goal, color: r.color, sens: r.sens === true });
    if (!(goal > 0) && wait) continue;
    const color = (wait ? b?.sens : r.sens) ? RED : (wait ? b?.color : r.color) ?? MUTED, x = r.x + ROW_PAD, mw = r.w - 2 * ROW_PAD, hh = Math.max(METER_LEAST, METER_H * 0.7 * z);
    const a = typeof ui.fade === "function" ? ui.fade("row", r.key) : 1;
    let el = div().id(`meter:${r.id}~${Math.round(mw * 10)}`).absolute().left(x * z).top((r.y + r.h - ROW_METER) * z - hh / 2).h(hh)
      .w(Math.max(hh, mw * goal * z)).rounded(hh / 2).opacity(0.85 * Math.max(0, Math.min(1, a)));
    if (V.springs) el = el.spring("width", METER_SPRING).spring("top", ROW_SPRING);
    // ((PT) Fading with its row.)
    if (typeof ui.fade === "function") el = el.transition("opacity", POINT_FADE);
    kids.push(el.child(lifeEl(r.key, lifeOf(r, lu), null, null, bar => bar.rounded(hh / 2).bg(color))));
  }
  return div().id("tree-meters").absolute().left(0).top(0).w(L.w * z).h(L.h * z).children(kids);
}

// The pill's least text size (Herdr's px): as draw.js PILL_MIN.
const PILL_LEAST = 12, PILL_PAD = 6 * U;
// A row's full name (the pill's): its own name, digits and all; a group's with its count.
export const fullName = r => r.group ? `${slashed(r)} \u00d7${num(r.group)}` : r.depth === 0 ? slashed(r) : shown(String(r.path ?? r.name).split("/").pop()) + (r.kind === "dir" ? "/" : "");
/** The hover light in tree mode (the canvas's LightPart): the row under the pointer outlined and, above the lines, a pill
 * with its full name where its name is (else the picked row's, in white), kept inside EDGE (the canvas's left and right
 * in the layer's px). Null: nothing to light. */
export function treeLightEl(it, V, pick = null, edge = null) {
  const z = V.z, kids = [], isRow = r => Boolean(r) && String(r.id ?? "").startsWith("row:") && Number.isFinite(r.w);
  if (isRow(it)) kids.push(div().id("map-light").absolute().left(it.x * z).top(it.y * z).w(it.w * z).h(it.h * z).rounded(6 * U * z)
    .border(line(1.8, V)).border_color(it.sens ? RED : FG));
  const p = isRow(it) ? it : isRow(pick) ? pick : null;
  if (p) {
    const c = rowColors(p), ts = Math.max(NAME_SIZE * z, PILL_LEAST), h = ts * 1.25 + 6 * U, text = fullName(p);
    let wd = textW(text, ts) + 2 * PILL_PAD, x = (p.x + NAME_X) * z - PILL_PAD, t = text;
    if (edge) {
      const room = Math.max(4 * PILL_PAD, edge.x1 - edge.x0 - 8);
      if (wd > room) { t = fit(text, ts, room - 2 * PILL_PAD); wd = room; }
      x = Math.max(edge.x0 + 4, Math.min(x, edge.x1 - 4 - wd));
    }
    kids.push(div().id("map-name").absolute().left(x).top((p.y + p.h / 2) * z - h / 2).w(wd).h(h).px(PILL_PAD).flex().items_center().rounded(h / 2)
      .bg(c.fill).border(1).border_color(isRow(it) ? (p.sens ? SENS_TEXT : MUTED) : FG)
      .child(div().whitespace_nowrap().overflow_hidden().text_size(ts).font_weight(p.bold ? 700 : 600).text_color(c.name).child(t)));
  }
  return kids.length ? div().id("map-lit").absolute().left(0).top(0).size_full().children(kids) : null;
}

// ---------------------------------------------------------------- (L2) the tree as a file list (list.js, screen.js)
// Round 2b (comet on any screen): the rows at screen.js placeRows' places (the map area's px, y in the list's own px:
// its layer scrolls), sized by the text size: each row drawn by rowEl above at the zoom that gives 13 px names at 100%
// (z = text / U: NAME_SIZE 13U), so its look (frame, fill, chevron, icons, kind icon, life div, pointing level) is the
// tree's own; the name cut in the middle keeping its start and its end with the extension (a chain row keeping its
// end: screen.js cutName); a folded busy row's count, kinds and meter at its right end.
// The kinds' colours (the kind chips': read sky, write amber, new green, deleted rose, alert red) for a busy row's meter.
export const KIND_COLOR = { read: "#6ec1ff", write: "#ffb547", new: "#7ee2a0", gone: "#f0849a", alert: "#ff6b6b" };
const KIND_ORDER = ["new", "write", "read", "gone"];
// A busy row's right end (layout px at 100%, as the row's other parts): its meter, the count, two kind icons.
export const BUSY_METER_H = 6;
export const BUSY_METER = 56, BUSY_ROOM = BUSY_METER + 10 + 52 + 40;
/** A busy row's kinds as counts ({read, write, new, gone}): T2's busy.kinds as counts or as a list of kinds. */
export function busyKinds(b) {
  const k = b?.kinds, out = {};
  if (Array.isArray(k)) { for (const x of k) if (typeof x === "string") out[x] = (out[x] ?? 0) + 1; }
  else if (k && typeof k === "object") for (const [x, n] of Object.entries(k)) if (Number(n) > 0) out[x] = Number(n);
  return out;
}
/** The rows of L at places P (geo G) in the list's own px: those whose slot is within BUILT ({y0, y1}) of the scroll, the
 * pinned root left out (list.js draws it fixed). UI as treeContent's (sel, fade, waits, was, see, life).
 * ((FRAMES-B2, cut 1) UI.shows (list.js shows()): {band: the list's px the view can reach before the rows are drawn
 * again, or null (all of what's built can), keep: a render only a scroll asked for}. A row whose way (where it is drawn,
 * where its spring takes it, its guide's reach) can't meet the band is drawn bare (rowEl: its own div and life div, the
 * same ids and motion). Each render's rows are kept (UI.was "@rows": what each was drawn with), so a keep render draws
 * them again exactly so, a row coming within the band dressed: nothing of the rows' motion, life or bookkeeping is asked
 * again, and every element with a motion is what it was.) */
// ((FIX-2Cs, item 4; the lead's rule, Dec 17: each part of a row lives its own Row life from its own light, the row as long as
// its longest part) Row record AT drawn as the newest of its parts still alive (KINDS: list.js kindsOf, the dead left out) when
// its own part's life is over first (its newest touch's light came before an older one's, a touch a ripple carried till its
// cable landed): that part's kind, process and colour; its icon alone when it's the only one left.)
function livingOwn(at, kinds) {
  if (!Array.isArray(kinds) || !kinds.length || at.sens || at.gone || kinds.some(x => x.k === at.did && x.id === at.by)) return;
  const m = kinds[0];
  // ((FIX-2Cw, item 1) PT: that part's touch, kept in the row's record (listRows) for while it waits.)
  at.did = m.k; at.by = m.id; at.pt = m.t;
  if (m.color) at.color = m.color;
  if (kinds.length === 1) at.kinds = null;
}
export function listRows(L, G, P, ui = {}) {
  const z = G.text / U, S = ui.shows ?? null, band = S?.band ?? null, was = ui.was ?? null;
  const last = was?.get(ROWS_KEPT) ?? null;
  // ((FRAMES-B2) A keep render: the rows as last drawn, dressed by the band now.)
  if (S?.keep && last && last.L === L && last.P === P && last.G === G && last.z === z) {
    const lp = ui.life?.put, lw = ui.life?.was;
    if (lp && lw) for (const [k, v] of lw) lp.set(k, v);
    return rowsEl(G, P, last, band);
  }
  const V = { z, names: true, small: true, meters: true, springs: ui.springs !== false, glide: ui.springs !== false && Boolean(G.glides), region: null, see: ui.see ?? 0, list: true };
  const kids = [], sel = ui.sel ?? null, lu = ui.life ? { ...ui.life, waits: ui.waits } : null, B = ui.built ?? null, pin = ui.pinned ?? null;
  // ((P4, MOTION-b) rowmove.js: the rows going (into their folder, fading out) drawn over the kept rows, and the rows coming
  // in (out of their folder, fading in) over both, as layout3 draws its rows (oldest first); a row on its way drawn while
  // its way crosses what's built.)
  const mv = P.move ?? null, now = Date.now(), going = [], coming = [];
  const near = (a, b) => !B || (Math.max(a, b) + G.rowH >= B.y0 && Math.min(a, b) <= B.y1);
  // ((SHOW-M3) A row drawn last render, out of what's built, is drawn on (its element keeping its fade and spring) only
  // while its way can still meet where the view can reach (list.js shows(): S.reach); then it goes, and placed again later
  // it's drawn where it is then. While rows moved at every picture (Settings › Show › Busy folders open's thousands), each
  // row ever drawn was drawn again in every render.)
  const R = S?.reach ?? null, seen = (k, a, b) => mv.shownBefore.has(k) && (!R || (Math.max(a, b) + G.rowH >= R.y0 && Math.min(a, b) <= R.y1));
  // ((FRAMES-B2) The hook's level, once a row (as rowEl asked it), kept with what it was drawn with.)
  const fadeOf = typeof ui.fade === "function" ? k => ui.fade("row", k) : null;
  // ((FRAMES-B2) Row KEY drawn at Y (the list's px), its guide from ABOVE (or null): [least, most] of what it can cover
  // from now on (its spring's way as rowmove.js models it); every row whole without a band or a model of its way.)
  const wayOf = (key, y, above) => {
    if (!band || !mv) return null;
    const r = mv.reach(key, now), lo = r ? Math.min(r[0], y) : y, hi = r ? Math.max(r[1], y) : y;
    return [lo - (above === null ? 0 : Math.max(0, y - above)), hi + Math.max(G.rowH, above === null ? 0 : above - y + G.rowH)];
  };
  const keep = { L, P, G, z, V, sel, kept: [], going: [], coming: [] }, memo = FB2.memo && was ? memoOf(was, L, P, G, z) : null;
  const draw = (list, out, row, above, picked, life, way) => {
    const fv = fadeOf ? fadeOf(row.key) : null, bare = bareIn(way, band);
    list.push({ row, above, picked, fv, life, way });
    out.push(listRowEl(row, above, V, picked, fv, life, bare));
  };
  if (mv) mv.drawing(now, "row");
  // ((SHOW-M3) The rows that can be drawn, in their order: those whose place or guide meets what's built, and while rows
  // move, those coming in or drawn the last two renders (rowsNear); the rest can't pass the checks below. Without the
  // places' own list of rows (P.order), every row as before.)
  const RI = rowsIndex(P, G);
  let nearIx = RI ? rowsNear(RI, B, G, mv, now) : null;
  // ((BUSY-2C) A move that would draw more than ONCE.rows rows on their way out of what's built is taken at once (wayCount,
  // rowmove.js atOnce): its rows drawn at their places now, those built only.)
  if (mv && RI && B) {
    mv.reachNow = R;
    const most = onceRows(), n = wayCount(mv, RI, nearIx, P, B, G, now, near, seen, pin, most);
    if (n > most) { mv.atOnce(now, "row", n); nearIx = rowsNear(RI, B, G, mv, now); }
  }
  // ((FIX-2Cy3, item 1; REV-FIX-2Cy2's Medium 1) The fold numbers each row was drawn with (UI.fold's, by key: FOLDS_KEPT), so a
  // row leaving is drawn with those its last frames showed: rowmove.js keeps the old layout's row, whose numbers are from
  // before a spell (a group dissolving drew `×1 +10` on the first frame back, then `×6 +60` while it faded; his reel's busy
  // row 36, 9 at the return, then 37 for ten frames).)
  const folds0 = was?.get(FOLDS_KEPT) ?? null, folds = folds0 !== null || ui.fold ? new Map() : null, drawnK = folds0 !== null ? new Set() : null;
  if (mv) for (const x of mv.leaving(now)) {
    const q = x.place, fo = folds0?.get(x.key) ?? null;
    // ((FIX-2Cy4, item 3; REV-FIX-2Cy3's Low 3) On a layout drawn on a first frame back (UI.back), a folded row leaving goes at
    // once: a layout made while away dropped it, so nobody saw it leave, and drawn it showed its numbers from before the spell
    // at full strength (a dissolved group's `×6 +60` beside the write chip's 11), fading out over 250 ms with them.)
    // ((FIX-2Cy5, item 4; REV-FIX-2Cy4's Low 4) With numbers kept for it too (FOLDS_KEPT: a row whose light waited as the pane
    // went was drawn with the chips' numbers): those were true when his eyes last saw them, not after the spell; it faded out
    // as `×6 +60` for 336 ms beside the write chip's 11.)
    if (ui.back && (x.row.busy || x.row.closed || (x.row.group > 0 && !x.row.open2))) { mv.drop(x.key); continue; }
    if (fo) folds.set(x.key, fo);
    // (Drawn last render: drawn on, so its element keeps its fade and spring.)
    if (!near(mv.posAt(x.key, now) ?? x.y, x.way ?? x.y) && !seen(x.key, mv.posAt(x.key, now) ?? x.y, x.way ?? x.y)) continue;
    mv.mark(x.key, now);
    // ((FIX-2Cz4, item 2) Drawn plain if it was last drawn so (its red gone at its alert's end in a hold: its record's PLAINOF,
    // that very row): from its layout's row, it went red again as it faded out at the death's layout after the hold.)
    const rec = ui.was?.get(x.key), pl = rec?.plainOf === x.row ? rec : null;
    // ((MERGE-SU) Its place PQ: FIX-2Cy3 named it `pl` too, FIX-2Cz4's plain record's name above.)
    const pq = { x: q.x, y: x.y, w: q.w, h: q.h, top: x.y };
    let at = { ...x.row, ...listGeo(x.row, pq, null, G, z), kinds: null, move: { o: x.o, tr: x.tr }, ...(pl ? { sens: false, sensIn: false, color: pl.color } : null) };
    if (fo) at = foldedAs(at, fo, x.row, pq, null, G, z);
    // ((FIX-2Cz4, item 1) A row going whose end is still ahead (a living row a filter or a folder's close took away): drawn again
    // at its end while it's still drawn (life.js lifeOf draws it dead from there: UNTIL).)
    const lf = lifeOf(x.row, lu), drop = mv.leave.get(x.key)?.until ?? Infinity;
    if (Number.isFinite(lf.until) && Number.isFinite(lu?.now) && now + (lf.until - lu.now) < drop) mv.soon(now + Math.max(1, Math.ceil(lf.until - lu.now)));
    draw(keep.going, going, at, null, false, lf, wayOf(x.key, x.y, null));
  }
  const prev = RI ? null : new Map();
  for (const i of RI ? nearIx : (L?.rows ?? []).keys()) {
    const r = RI ? RI.list[i] : L.rows[i], p = P.at.get(r.key);
    if (!p) continue;
    const pp = r.parent == null ? null : P.at.get(r.parent);
    let above;
    if (RI) { const a = RI.above[i]; above = a === a ? a : null; }
    else { above = pp ? prev.get(r.parent) ?? pp.y + pp.h : null; if (pp) prev.set(r.parent, p.y + p.h / 2); }
    if (r.key === pin) continue;
    if (B && (p.top + G.rowH < B.y0 || (above ?? p.top) > B.y1)) {
      // ((MOTION-b) A row on its way across what's built while the rows move (coming out of its folder, or a kept row
      // from out of it): drawn, first where it is (a render before the list moves).)
      if (!mv?.active(now)) continue;
      const e = mv.enter.get(r.key);
      if (e && !e.back) { mv.rowOf(r.key, p.y, now, "way"); if (!near(e.start ?? p.y, p.y) && !seen(r.key, e.start ?? p.y, p.y)) continue; }
      else { const y0 = mv.posAt(r.key, now) ?? p.y; if (!near(y0, p.y) && !seen(r.key, y0, p.y)) continue; }
    }
    // ((R2F-b) A busy row's hover list holds no rows of the tree: its entries are drawn by pocketEl.)
    // ((M6, R2F-b's answer 4; video 33 at 33-34.5 s) A busy row draws its chevron as the video does: right while its hover
    // list is closed, down while it's open (its pocket placed under it); the row stays folded, with its count, kinds and
    // meter, and its click stays the list's (list.js busyClick).)
    const busy = r.busy ? { canOpen: true, open: P.pocket?.key === r.key } : null, kinds = ui.kinds?.(r) ?? null;
    // ((FRAMES-B2, cut 3) The row's place, its name's cut and its flags (and with them its colours: rowEl) kept while its
    // layout (tree.js patches a row in place only for a new one), places, geometry, zoom and kinds are the same.)
    // ((FIX-2Cw5, item 1) A folder whose newest light came after its layout drawn in that light's toucher's colour and kind
    // (tintOf), kept by it too.)
    const kept = memo?.rows.get(r.key), tn = r.kind === "dir" ? tintOf(lu, r) : null;
    let at = kept && kept.kinds === kinds && kept.tn === tn ? kept.at : null;
    if (at) FB2.hits++;
    else { at = { ...r, ...listGeo(r, p, pp, G, z), kinds, ...busy }; livingOwn(at, kinds); if (tn) tinted(at, tn); memo?.rows.set(r.key, { kinds, tn, at }); }
    const wait = Boolean(ui.waits?.(r.key));
    if (!wait) ui.was?.set(r.key, { color: at.color, did: at.did, gone: r.gone, kinds: at.kinds ?? null, self: r.self === true, sens: r.sens === true, sensIn: r.sensIn === true, by: at.by ?? null });
    // ((FIX-2Cw, item 1) And its own part's touch (partsOf's T), so a part whose life ends while the row waits leaves it then.)
    if (!wait && ui.was) ui.was.get(r.key).t = at.pt ?? at.last ?? null;
    let row = wait ? asBefore(at, ui.was) : at;
    // ((FIX-2Cz4, item 2) On a layout read as of now, a red row whose alert's look has ended while it lives on (LU.redOff: main.js
    // redOffAt) drawn plain, its life as a living row's, and kept so as drawn (its record: a later wait draws it as it was).)
    // ((FIX-2Cz5, item 1; REV-FIX-2Cz3's issues 1 and 2; the lead's calls: a waiting row whose part's life ended goes dark until
    // the new touch lights, and an alert's look ends at its end, in a hold too) Not while the row waits for its light: drawn red
    // from its record (asBefore) once its alert's look has ended (the layout's row red no more, or LU.redOff's plain look), that
    // red was the alert's part, dead now. Drawn dark (no colour, no icon) until its new light lands, never in the waiting
    // toucher's colour, and nothing written into its record meanwhile. Drawn red, .env and cfg/ stayed bright red 0.7 s past the
    // alert's end with no hold, while ⚠ and 👁 read 0; in a hold, .env took ls's colour with cat's eye before ls's ripple landed.)
    // ((MERGE-SU: FIX-2Cz5's report, "Where item 1's tree half goes on the merged head", steps 1-3) Worked out here, before the
    // waiting row's parts are judged: a file row's red gone goes through livingWas with the processes' colours now (UI.colorOf),
    // so a part of it still alive is drawn as itself; a folder row's is drawn dark (livingWas is for file rows only).)
    const plain0 = lu?.redOff?.(r) ?? null, redGone = wait && (row.sens || row.sensIn) && (plain0 !== null || !(r.sens || r.sensIn));
    // ((FIX-2Cw, item 1) A file row waiting for its light: its record's parts still alive (livingWas; UI.partLive(r): list.js
    // partAlive for its path, from main.js).)
    if (wait && r.kind === "file" && ui.partLive) row = livingWas(row, ui.was?.get(r.key), ui.partLive(r), redGone ? ui.colorOf ?? (() => null) : null);
    else if (redGone) row = { ...row, sens: false, sensIn: false, color: null, did: null, kinds: null, by: null };
    // ((FIX-2Cy2, item 2; REV-FIX-2Cy's Medium 2) On a layout drawn on a first frame back, a folded row's own numbers as of now
    // (UI.fold: main.js foldNow), on a copy: the kept row's are the layout's, from before the spell.)
    // ((FIX-2Cy4, item 2; REV-FIX-2Cy3's Medium 1) A held row gone from the layout (point.js heldTree's OUT: the only rows with
    // dead: true) with the numbers its last frames showed (FOLDS_KEPT), as a leaving row: the hold keeps its other fields from
    // the hold's layout, so a group dissolved under the resting pointer turned from `×1 +10` into a dimmed `run…/ ×6 +60` 16 ms
    // after the return, beside the write chip's 10, for as long as the pointer stayed.)
    const fo = r.dead === true ? folds0?.get(r.key) ?? null : ui.fold ? ui.fold(r) : null;
    if (fo) row = foldedAs(row === at ? { ...at } : row, fo, r, p, pp, G, z);
    if (fo) folds.set(r.key, fo);
    drawnK?.add(r.key);
    const mo = mv ? mv.rowOf(r.key, p.y, now) : null;
    // ((FRAMES-B2) A kept row's place is never changed: a row on its way drawn from a copy.)
    if (mo) { if (row === at && memo) row = { ...at }; row.move = mo; row.y = mo.y / z; }
    const y = mo ? mo.y : p.y;
    const plain = wait ? null : plain0, pr = plain ? { ...row, sens: false, sensIn: false, color: plain.color } : row;
    if (plain) { const rec = ui.was?.get(r.key); if (rec) { rec.color = plain.color; rec.sens = false; rec.sensIn = false; rec.plainOf = r; } }
    draw(mo?.tr ? keep.coming : keep.kept, mo?.tr ? coming : kids, pr, above === null ? null : above / z, r.id === sel, listLife(plain ? pr : r, lu), wayOf(r.key, y, above));
  }
  was?.set(ROWS_KEPT, keep);
  // ((FIX-2Cy3, item 1) A row of this layout not drawn now keeps its record (its last frames' numbers); one drawn now with its
  // layout's numbers, or gone from the layout and not leaving, has none.)
  if (folds0 !== null) for (const [k, fo] of folds0) if (!folds.has(k) && !drawnK.has(k) && L?.row?.has?.(k)) folds.set(k, fo);
  if (folds?.size) was?.set(FOLDS_KEPT, folds); else if (folds0 !== null) was?.delete(FOLDS_KEPT);
  return div().id("tree-rows").absolute().left(0).top(0).w(G.w).h(Math.max(P.height, G.tree.h)).children(going.length || coming.length ? [...kids, ...going, ...coming] : kids);
}
// ((FRAMES-B2) Where a render's rows are kept in UI.was, and the rows of KEEP drawn again with BAND.)
const ROWS_KEPT = "@rows";
// ((FIX-2Cy3, item 1) Where the fold numbers each row was last drawn with are kept (key -> UI.fold's numbers): only rows drawn
// with numbers other than their layout's (a layout drawn on a first frame back), or leaving with them.)
export const FOLDS_KEPT = "@folds";
// ((FIX-2Cy2, item 2) Copy ROW of layout row R (at place P, its folder's PP) drawn with FO's numbers (main.js foldNow: COUNT
// and KINDS a busy row's, FOLDED its +N, GROUP a group's ×N), its name cut again when ×N or the +N pill's room changed
// (listGeo).)
function foldedAs(row, fo, r, p, pp, G, z) {
  if (row.busy && fo.count !== undefined) row.busy = { ...row.busy, count: fo.count, kinds: fo.kinds ?? row.busy.kinds };
  if (fo.folded !== undefined) row.folded = fo.folded;
  if (fo.group !== undefined) row.group = fo.group;
  if (row.group !== r.group || (row.folded > 0) !== (r.folded > 0)) row.cut = listGeo({ ...r, group: row.group, folded: row.folded }, p, pp, G, z).cut;
  return row;
}
// ((SHOW-M3) Places P's rows by index, made once a set of places (P.order: the rows placed, in order; list.js places):
// each one's top, its guide's start as listRows works it out (its sibling before's middle, else its folder's bottom; NaN:
// none), its index by key, and the rows whose guide starts more than a pitch above them (a sibling after its sibling's
// rows). With Settings › Show › Busy folders open the list holds thousands of rows, and the rows' and meters' renders
// went through all of them every time.)
const RIDX = new WeakMap();
/** ((BUSY-2Cb) Places P's index (rowsIndex) made now, outside a render: main.js warmRows, in the turn that made the layout.
 * True when P has one. */
export function rowsWarm(P, G) { return Boolean(P && G) && rowsIndex(P, G) !== null; }
/** ((BUSY-2Cd) The rows a rows' render at rest draws with B built (rowsIndex, then rowsNear without motion), for main.js
 * unseenKinds, outside a render. */
export function rowsAt(P, G, B) { const I = P && G ? rowsIndex(P, G) : null; return I ? rowsNear(I, B, G, null, 0).map(i => I.list[i]) : []; }
function rowsIndex(P, G) {
  if (!P || !Array.isArray(P.order)) return null;
  let I = RIDX.get(P);
  if (I) return I;
  const rows = P.order, n = rows.length, tops = new Float64Array(n), above = new Float64Array(n), keyed = new Map(), long = [], list = [], prev = new Map();
  for (const r of rows) {
    const p = r?.key == null ? null : P.at.get(r.key);
    if (!p) continue;
    const pp = r.parent == null ? null : P.at.get(r.parent), a = pp ? prev.get(r.parent) ?? pp.y + pp.h : NaN, m = list.length;
    if (pp) prev.set(r.parent, p.y + p.h / 2);
    list.push(r); tops[m] = p.top; above[m] = a; keyed.set(r.key, m);
    if (a < p.top - G.rowH) long.push(m);
  }
  RIDX.set(P, I = { list, tops: tops.subarray(0, list.length), above: above.subarray(0, list.length), keyed, long });
  // ((BUSY-2Cb) Counted, for the checks: made in a render or before it (warmRows).)
  FB2.idx++;
  return I;
}
/** ((SHOW-M3) The indices (in I.list's order) of the rows a render may draw with B built: those whose place meets it (or
 * is a pitch below it), those further below whose guide starts in it or above, and while the rows move (MV at NOW), those coming in and those drawn the
 * last two renders (rowmove.js shown, shownBefore): only these can pass listRows' and listMeters' checks. Every row
 * without B. */
export function rowsNear(I, B, G, mv, now) {
  const n = I.list.length, T = I.tops;
  if (!B) return Array.from({ length: n }, (_, i) => i);
  let lo = 0, hi = n;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (T[mid] + G.rowH < B.y0) lo = mid + 1; else hi = mid; }
  const i0 = lo;
  hi = n;
  // (To a pitch below it: a row there can have its guide start in it; one further down only from far above (I.long).)
  while (lo < hi) { const mid = (lo + hi) >> 1; if (T[mid] <= B.y1 + G.rowH) lo = mid + 1; else hi = mid; }
  // ((BUSY-2Cb) The rows besides [i0, i1) (every one is outside it) marked a byte a row (rowMarks), then read in order: a Set
  // and a sort with a comparator of every row coming in took 20-46 ms a render on the Cloud Desktop with 2,700 rows coming
  // in (Herdr calls the comparator ~n log n times), and the renders that never got past it were cut, one after the other.)
  const i1 = lo, more = rowMarks(n);
  for (const j of I.long) if (j >= i1 && I.above[j] <= B.y1) more.add(j);
  if (mv?.active(now)) {
    for (const ks of [mv.enter.keys(), mv.shown, mv.shownBefore]) for (const k of ks) { const j = I.keyed.get(k); if (j !== undefined && (j < i0 || j >= i1)) more.add(j); }
    // ((SHOW-M5, the review of SHOW-M3/M4's finding 6) And a row on a spring whose way as modelled (rowmove.js reach) meets
    // what's built: a kept row crossing the whole band (placed above it, going below, not drawn lately) was left out on its
    // way, a one-frame blank in a big move.)
    if (mv.spr instanceof Map) for (const [k, sp] of mv.spr) {
      if (!(now < sp.still)) continue;
      const j = I.keyed.get(k);
      if (j === undefined || (j >= i0 && j < i1) || more.has(j)) continue;
      const r = mv.reach(k, now);
      if (r && r[1] + G.rowH >= B.y0 && r[0] <= B.y1) more.add(j);
    }
  }
  const out = [];
  if (!more.size) { for (let i = i0; i < i1; i++) out.push(i); return out; }
  // ((MERGE-2M2h, REV-BUSY-2Cb's Low 1) The marked rows sorted natively (Int32Array's own sort, no comparator) and merged
  // around [i0, i1): walking every row's byte cost 0.225-0.25 ms a call in Herdr's engine at 6,227 rows with one row marked,
  // as at rest (a long guide reaching what's built), twice a frame; this way 0-0.075 ms up to 300 marks, 0.6 at 2,700, the
  // same rows in the same order. FB2.near counts the marked rows read, for the checks.)
  const S = Int32Array.from(more.list).sort();
  FB2.near += S.length;
  let k = 0;
  while (k < S.length && S[k] < i0) out.push(S[k++]);
  for (let i = i0; i < i1; i++) out.push(i);
  while (k < S.length) out.push(S[k++]);
  return out;
}
// ((BUSY-2Cb) rowsNear's rows besides what's built, of N rows: each added once (a byte a row, made at the first), SIZE of
// them. ((MERGE-2M2h) Kept in LIST as they come, the bytes deduping: rowsNear sorts that list.)
const rowMarks = n => ({ m: null, size: 0, list: null,
  add(j) { if (this.m === null) { this.m = new Uint8Array(n); this.list = []; } if (this.m[j] === 0) { this.m[j] = 1; this.size++; this.list.push(j); } },
  has(j) { return this.m !== null && this.m[j] === 1; } });
// ((BUSY-2C) The most rows a move draws on their way out of what's built (listRows: going from out of it, coming in or kept
// and placed out of it, drawn while their way meets it or the view's reach); a move that would draw more is taken at once
// (rowmove.js atOnce): every row at its new place in that render, nothing glides, as a picture seconds late lights all its
// rows at once. With Settings › Show › Busy folders open a big change moved thousands of rows across what's built at once,
// each drawn on its way (SHOW-M3/M5's rule): 1,151-3,091 row elements a render for the ~60 built, up to 63 ms in node and
// past Herdr's 50 ms in its engine (the random runs' cut renders, WorldPart's and MetersPart's, ten with one docked pane
// alone); bounding the rows drawn instead left rows crossing the view undrawn for the whole glide (Herdr glides what the
// move's render drew). Moves up to this many glide as before ((BUSY-2Cb) past the slots of what's built the move leaves
// empty: wayCount). Measured (Dec 15 2026, busy2c-report.md): on the owner's
// reel (480 pictures, one pane, Busy folders open and Dead boxes gray) the worst rows' render in node went 63.1 -> 8.8 ms (meters
// 21.1 -> 3.4), none over 12; in Herdr's engine (herdr-app check, show5 §8's scene) a move of 197 rows on their way, the
// most that glides, renders its rows in 14.1-15.3 ms and its meters in 5.2-5.8, a move of 367 taken at once in 6.6 and 1.3
// (24.5 and 9.6 gliding). With Busy folders open off his lists held at most 224 rows: their moves glide.
export const AT_ONCE_ROWS = 200;
// ((MERGE-2M2h, the lead's call on REV-BUSY-2Cb's "cost left") While Settings › Show › Busy folders open is on, a move draws
// at most this many rows on their way (the rest taken at once); off, AT_ONCE_ROWS as before, so its glides of 100-200 rows
// keep gliding. The glides left under Busy folders open (bz2cb-m3, traced: 96-191 rows on their way, 25-44 ms a render on
// the Cloud Desktop, the rows' elements ~0.1 ms a row) came near Herdr's 50 ms; f2c-allon runs with it on.)
export const AT_ONCE_ROWS_BUSY = 100;
// ((BUSY-2Cb) The most rows coming in or going a move glides with (rowmove.js take): one with more is taken at once at its
// take, before any render (rowmove.js takenAtOnce). AT_ONCE_ROWS bounds what a render draws; this bounds what every render of
// a glide goes through to find it: with Settings › Show › Busy folders open a move had 2,700 rows coming in, whose candidates
// alone took 20-46 ms a render on the Cloud Desktop, and those renders were cut before they could count. With Busy folders
// open off his lists held at most 224 rows, so no move of theirs comes near it.
export const AT_ONCE_MOVING = 450;
// (For the checks: the bounds in force.)
export const ONCE = { rows: AT_ONCE_ROWS, busy: AT_ONCE_ROWS_BUSY, moving: AT_ONCE_MOVING };
// ((MERGE-2M2h) The bound a render's move draws by: Busy folders open's, while that switch is on.)
const onceRows = () => (showOn(shared(SHOW_BUSY)) ? Math.min(ONCE.rows, ONCE.busy) : ONCE.rows);
/** ((BUSY-2C) How many rows the render at NOW would draw on their way out of what's built B (I's rows at indices IX, the
 * rows going), by listRows' own checks (NEAR, SEEN), writing nothing; it stops counting past MOST. Every row going that's
 * drawn counts (many go into one folder: Busy folders open's folds closed in view drew 1,154 of them at its place); a row
 * placed where what's built meets doesn't: what's built holds one a slot. 0 while nothing moves.
 * ((BUSY-2Cb, REV-SHARE-BUSY's Medium 1 and its trial p10) The slots of what's built that no row placed there fills (its rows
 * gone) are free for rows on their way: the count is the rows on their way past those slots, so a render still draws at
 * most MOST rows more than what's built holds. With Busy folders open off, a chip click that left 4 of 211 rows passed 200
 * on its 207 rows going and they vanished at once, where SHOW-M5's toggle fades them into their folders; under Busy folders
 * open what's built is full, nothing is free and nothing changes.) */
function wayCount(mv, I, ix, P, B, G, now, near, seen, pin, most) {
  if (!mv.active(now) || ix.length + mv.leave.size <= most) return 0;
  let inB = 0;
  for (const i of ix) { const r = I.list[i], p = P.at.get(r.key); if (!p || r.key === pin) continue; const a = I.above[i], above = a === a ? a : null; if (!(p.top + G.rowH < B.y0 || (above ?? p.top) > B.y1)) inB++; }
  const free = Math.max(0, Math.floor((B.y1 - B.y0) / G.rowH) - inB), lim = most + free;
  let n = 0;
  for (const x of mv.leaving(now)) {
    const y0 = mv.posAt(x.key, now) ?? x.y, y1 = x.way ?? x.y;
    if ((near(y0, y1) || seen(x.key, y0, y1)) && ++n > lim) return n - free;
  }
  for (const i of ix) {
    const r = I.list[i], p = P.at.get(r.key);
    if (!p || r.key === pin) continue;
    const a = I.above[i], above = a === a ? a : null;
    if (!(p.top + G.rowH < B.y0 || (above ?? p.top) > B.y1)) continue;
    const e = mv.enter.get(r.key);
    if (e && !e.back) { const s0 = e.start ?? mv.startSeen(r.key, now); if ((near(s0, p.y) || seen(r.key, s0, p.y)) && ++n > lim) return n - free; }
    else { const y0 = mv.posAt(r.key, now) ?? p.y; if ((near(y0, p.y) || seen(r.key, y0, p.y)) && ++n > lim) return n - free; }
  }
  return n - free;
}
// ((FRAMES-B2, cut 3) Each row's work for layout L at places P, geometry G and zoom Z, kept in UI.was (made afresh when
// any of them is another); a row's colours by the row drawn (the kept ones' objects never change).)
const MEMO_KEPT = "@memo", COLORS = new WeakMap();
function memoOf(was, L, P, G, z) {
  let m = was.get(MEMO_KEPT);
  if (!m || m.L !== L || m.P !== P || m.G !== G || m.z !== z) was.set(MEMO_KEPT, m = { L, P, G, z, rows: new Map() });
  return m;
}
const colorsOf = r => { if (!FB2.memo) return listColors(r); let c = COLORS.get(r); if (!c) COLORS.set(r, c = listColors(r)); return c; };
// (A row whose way WAY ([least, most], the list's px; null: not known) can't meet BAND: drawn bare.)
const bareIn = (way, band) => Boolean(way && band) && !(way[1] >= band.y0 && way[0] <= band.y1);
function rowsEl(G, P, keep, band) {
  const { V } = keep, dress = x => listRowEl(x.row, x.above, V, x.picked, x.fv, x.life, bareIn(x.way, band));
  const kids = keep.kept.map(dress), more = keep.going.length || keep.coming.length;
  return div().id("tree-rows").absolute().left(0).top(0).w(G.w).h(Math.max(P.height, G.tree.h)).children(more ? [...kids, ...keep.going.map(dress), ...keep.coming.map(dress)] : kids);
}
// A row's place in rowEl's terms (layout px at zoom Z: the list's px / Z), its guide's x, its name's cut.
// ((MOTION, item 2) A name's cut for its room, kept: the same name in the same room is cut once, not at every render
// (shown's and keepsEnd's patterns and the cut's character arrays were ~1.1 ms of a narrow list's 221 rows in Herdr's
// engine). Pure, so shared by every copy; let go whole past CUTS_MOST.)
const CUTS = keep(new Map()), CUTS_MOST = 4000;
let cutsMade = 0;
/** (For the checks) How many names were cut so far. */
export const cutsDone = () => cutsMade;
function listGeo(r, p, pp, G, z) {
  const y = p.y;
  const room = p.w / z - NAME_X - ROW_PAD - KIND_W - (r.busy ? BUSY_ROOM * U : r.folded > 0 ? BADGE_W : 0);
  const ck = `${r.kind}|${r.chain ? 1 : 0}|${r.group ?? ""}|${Math.round(room * 64)}|${r.name}`;
  let cut = CUTS.get(ck);
  if (cut === undefined) {
    const text = shown(slashed(r)) + (r.group ? ` \u00d7${num(r.group)}` : "");
    cut = room < textW("abc", NAME_SIZE) ? null : cutName(r, text, NAME_SIZE, room);
    cutsMade++;
    if (CUTS.size >= CUTS_MOST) CUTS.clear();
    CUTS.set(ck, cut);
  }
  // ((P2, item 3) A folded busy row's name bold, as the videos'.)
  return { x: p.x / z, y: y / z, w: p.w / z, h: p.h / z, guideX: pp ? (pp.x + guideIn(G)) / z : p.x / z, cut, bold: r.bold || r.pinned || r.space || r.depth === 0 || Boolean(r.busy) };
}
/** One row of the list (rowEl's look; a busy row's count, kinds and meter added at its right end). ((FRAMES-B2) BARE: its
 * moving divs only, rowEl's.) */
export function listRowEl(r, above, V, picked, fade, life, bare = false) {
  const el = rowEl(r, above, V, picked, fade, life, bare);
  return r.busy && !bare ? el.child(busyEl(r, V)) : el;
}
// A folded busy row's right end: its live count (bold, its colour), its two commonest kinds' icons, a meter split by kind.
function busyEl(r, V) {
  const z = V.z, w = r.w * z, h = r.h * z, K = busyKinds(r.busy), tot = Object.values(K).reduce((a, b) => a + b, 0) || 1;
  // ((P2, item 3) One meter, 6 px tall at 100% text on a faint white track, split by kind (the videos' 56 x 6).)
  const mw = BUSY_METER * U * z, mx = w - (ROW_PAD + 2 * U) * z - mw, mh = Math.max(2, BUSY_METER_H * U * z), c = r.color ?? MUTED;
  const segs = [];
  let u = 0;
  for (const k of KIND_ORDER) if (K[k]) { const sw = mw * K[k] / tot; segs.push(div().absolute().left(u).top(0).w(Math.max(1, sw)).h(mh).bg(KIND_COLOR[k])); u += sw; }
  // ((R2F-b) "1,060" as the video writes it, by hand: Herdr's engine has no Intl (toLocaleString gives "1060" there).)
  const label = num(r.busy?.count ?? 0), ts = NAME_SIZE * z, lw = textW(label, ts);
  // ((R2F-b) In the list (V.glide) its parts are placed from the row's right end, so they ride its width's spring.)
  const at = (el, x, ww) => V.glide ? el.absolute().right(w - x - ww) : el.absolute().left(x);
  const kids = [at(div().id(`busy-meter:${r.key}`), mx, mw).top(h / 2 - mh / 2).w(mw).h(mh).rounded(mh / 2).overflow_hidden().bg(alpha(WHITE, 0.08)).children(segs),
    at(div(), mx - 8 * U * z - lw, lw).top(h / 2 - ts * 0.65).whitespace_nowrap().text_size(ts).font_weight(700).text_color(c).child(label)];
  let ix = mx - 8 * U * z - lw - 6 * U * z;
  for (const k of Object.keys(K).filter(k => DID_ICON[k] || k === "gone").sort((a, b) => K[b] - K[a]).slice(0, 2)) {
    const s = 12 * U * z;
    ix -= s;
    kids.push(at(svg(k === "gone" ? ICONS.close : DID_ICON[k]), ix, s).top(h / 2 - s / 2).size(s).text_color(KIND_COLOR[k]));
    ix -= 4 * U * z;
  }
  const box = div().id(`busy:${r.key}`).absolute().left(0).top(0);
  return (V.glide ? box.size_full() : box.w(w).h(h)).children(kids);
}
/** (L2) The list's meters (MetersPart): each live row's along its box's bottom (its life left: r.meter, or T2's goal),
 * in its colour, its width gliding natively, riding its row's top spring; in its own life div (LF). */
const NO_IDS = new Set();
export function listMeters(L, G, P, ui = {}) {
  const z = G.text / U, kids = [], lu = ui.life ? { ...ui.life, waits: ui.waits } : null, B = ui.built ?? null, pin = ui.pinned ?? null;
  // ((P4, MOTION-b) rowmove.js: a coming row's meter comes out of its folder with it; a going row's goes into it and fades
  // with it (the same element: a meter drawn last render keeps its id), while its row's way crosses what's built.)
  const mv = P.move ?? null, now = Date.now(), rows = L?.rows ?? [];
  let gone = mv ? mv.leaving(now) : [];
  const drew = ui.was?.get("@ids") ?? NO_IDS, ids = new Set();
  const near = (a, b) => !B || (Math.max(a, b) + G.rowH >= B.y0 && Math.min(a, b) <= B.y1);
  if (mv) mv.drawing(now, "meter");
  // ((SHOW-M3) As listRows: the rows going, then those that can be drawn (rowsNear), in their order.)
  const RI = rowsIndex(P, G);
  let near2 = RI ? rowsNear(RI, B, G, mv, now) : null;
  // ((BUSY-2C) As listRows, whichever of the two draws first: a move that would draw more than ONCE.rows rows on their way
  // is taken at once (the rows' checks, their reach as the rows' render last saw it).)
  if (mv && RI && B) {
    const R = mv.reachNow ?? null, seen = (k, a, b) => mv.shownBefore.has(k) && (R === null || (Math.max(a, b) + G.rowH >= R.y0 && Math.min(a, b) <= R.y1));
    const most = onceRows(), n = wayCount(mv, RI, near2, P, B, G, now, near, seen, pin, most);
    if (n > most) { mv.atOnce(now, "meter", n); near2 = rowsNear(RI, B, G, mv, now); gone = mv.leaving(now); }
  }
  const nG = gone.length, nR = near2 ? near2.length : rows.length;
  for (let i = 0; i < nG + nR; i++) {
    const lv = i < nG ? gone[i] : null, r0 = lv ? lv.row : near2 ? RI.list[near2[i - nG]] : rows[i - nG], p0 = lv ? { ...lv.place, y: lv.y } : null, m0 = lv ? { o: lv.o, tr: lv.tr } : null;
    // ((FIX-2Cz4, item 2) A red row drawn plain (listRows' LU.redOff): its meter in its look's colour too; one going drawn as it
    // was last (its record's PLAINOF, that very row), as listRows' going rows.)
    const bw = lv ? ui.was?.get(r0.id) : null, plain = lv ? (bw?.plainOf === r0 ? bw : null) : lu?.redOff ? lu.redOff(r0) : null, r = plain ? { ...r0, sens: false, sensIn: false, color: plain.color } : r0;
    let p = p0 ?? P.at.get(r.key);
    // ((MOTION, item 2) The rows with no meter, or out of what's built, left before their motion is asked: as listRows.)
    if (!p || r.key === pin || r.busy || !(r.meter > 0) || r.gray) continue;
    if (p0 && !near(mv.posAt(lv.key, now) ?? lv.y, lv.way ?? lv.y) && !mv.shown.has(lv.key) && !mv.shownBefore.has(lv.key)) continue;
    if (B && !p0 && (p.top + G.rowH < B.y0 || p.top > B.y1)) {
      if (!mv?.active(now)) continue;
      const e = mv.enter.get(r.key);
      if (e && !e.back) { mv.rowOf(r.key, p.y, now, "way"); if (!near(e.start ?? p.y, p.y)) continue; }
      else if (!near(mv.posAt(r.key, now) ?? p.y, p.y)) continue;
    }
    const mo = m0 ?? (mv ? mv.rowOf(r.key, p.y, now, "meter") : null);
    if (mo && !p0) p = { ...p, y: mo.y };
    // ((MOD-2C6c) Or held for its level alone (UI.goalOnly: main.js lookMeter, a red folder whose new meter waits for a plain
    // row's light; (MOD-2C6d) any folder's whose touch's row waits): as last drawn, in its colour now, so its red comes with
    // its alert's.)
    const asWas = Boolean(ui.waits?.(r.key)), only = !asWas && Boolean(ui.goalOnly?.(r.key));
    const wait = asWas || only, b = wait ? ui.was?.get(r.id) : null;
    let goal = wait ? b?.goal ?? 0 : r.goal ?? r.meter;
    // ((FIX-2Cw5, item 1) A folder whose newest light came after its layout (overOf): its meter in that light's toucher's
    // colour (tintOf), a still bar's (the space row's: its end no time) at the goal a layout made when that light came gives
    // it (a second on from then), as its row's level (life.js lifeOf).)
    const ov = !asWas && !p0 ? overOf(lu, r) : null, tn = ov === null ? null : tintOf(lu, r), lifeMs = (Number(L?.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000;
    if (ov !== null && !wait && !Number.isFinite(Number(r.ends)) && Number.isFinite(Number(L?.now))) goal = Math.max(goal, Math.max(0, (ov.at + lifeMs - Math.max(Number(L.now), ov.at) - 1000) / lifeMs));
    if (!wait) ui.was?.set(r.id, { goal, color: tn ? tn.color : r.color, sens: r.sens === true });
    if (!(goal > 0)) continue;
    // ((SHOW-M) A library row's meter half bright, as its name.)
    const lib = tn ? tn.lib && tn.key === r.key : r.lib, rc = tn ? tn.color : r.color;
    const color = (asWas ? b?.sens : r.sens) ? RED : lib && !wait && rc ? libOf(rc, mix(CARD_BG, rc, LIST_FILL_MIX)) : (asWas ? b?.color : rc) ?? MUTED, y = p.y;
    // ((FIX-2Cz4, item 2) Drawn plain: kept so with that very row (PLAINOF) for its going.)
    if (plain && !wait) { const rc = ui.was?.get(r.id); if (rc) rc.plainOf = r0; }
    // ((P2, item 1) Along the box's bottom, under the letters and clear of them: listMeterAt.)
    const x = p.x + ROW_PAD * z, mw = p.w - 2 * ROW_PAD * z, { hh, top: mt } = listMeterAt(p.h, G.text);
    const a = (typeof ui.fade === "function" ? ui.fade("row", r.key) : 1) * (mo ? mo.o : 1);
    // ((P4, checklist 22) A lit row's meter runs down to its row's end natively, never in steps between pictures: drawn
    // first at the life it has left now, then (a render on: rowmove.js meterDue) given its end's width on a linear transition
    // lasting until then. Its id carries that end, so a touch that renews it draws a new meter at once (the rise, a
    // flash); one id whatever its width ((R2F-b): a resize glides its left with its row).)
    // ((FIX-2Ck, REV-POLISH-2Cf's issue 3) Its end its row's as drawn when that's later than its layout's: a row lit by its
    // pulse after its layout was laid out lives its Row life from that light (POLISH-2Ch's item 7, as its row is drawn), and
    // its meter ran 23.5% short from the light until the next layout, then jumped to it. Its light-aware end (main.js
    // lifeEnds), or, past now plus Row life (lifeEnds counts the lights still on their way: a child's pulse travelling under
    // a folder), the end by the lights landed (UI.drawnEnd, main.js litEndsLanded): a folder by the rows under it as drawn.
    // Never one later than now plus Row life, and only one later by more than a millisecond: a row lit before its layout has
    // the same end worked out two ways, a hair apart on his reel's fractional times, and the meter's new id (its rounded end)
    // made Herdr draw it anew for nothing (same2cd's reel scene: 18 of the 22 meter-frames this moved, none drawn wider).)
    // ((FIX-2Cw4, item 3; REV-FIX-2Cw2's Nit, its trial v2) A row whose light came after its layout (its end by the lights,
    // U.ends, later than the layout's own, U.ends0), once that light has come (the end no more than Row life on): its meter by
    // that end, as lifeOf draws its level (POLISH-2Cg, item 7). A touch lit at once at a take (flow.js AT_ONCE) lives its Row
    // life from that take, which comes after the layout that draws its row lit: by the layout's end its meter ran down from the
    // touch and jumped up 19 px at the next layout (p4 5). A light still to come (a folder's end from a child's light on its
    // way) waits for it: taken, the folder's meter ran down from full, its end more than Row life away (polish2c).)
    // ((FIX-2Cw5, item 1) And at least to the end of its newest light come after its layout (overOf): a folder above a space's
    // row (its end by the lights no time: life.js endsOf) ran to its layout's end, and one whose latest light is still to come
    // too, while a light later than its layout's had come.)
    // ((MERGE-SU: FIX-2Ck's end with FIX-2Cw5's, REV-FIX-2Cw5's note 11) The two rules as one: FIX-2Ck's end (the lit end, by
    // the lights landed when it's more than Row life on, only when later than the row's by more than a millisecond), then
    // FIX-2Cw5's newest light come after its layout. FIX-2Cw4's own test (U.ends later than U.ends0) is replaced by FIX-2Ck's:
    // alone it moved the meter at a relayout (fix2ck meter) and failed fix2cv memo.)
    const le0 = lu?.ends?.get?.(r.key);
    const le = Number.isFinite(le0) && Number.isFinite(lu?.now) && le0 > lu.now + lifeMs && typeof ui.drawnEnd === "function" ? ui.drawnEnd(r.key) : le0;
    let end = Number.isFinite(le) && le > Number(r.ends) + 1 && Number.isFinite(lu?.now) && le <= lu.now + lifeMs ? le : Number(r.ends);
    if (ov !== null && !wait && Number.isFinite(end) && ov.at + lifeMs > end) end = ov.at + lifeMs;
    const runs = ui.springs !== false && !wait && !p0 && Number.isFinite(end) && Number.isFinite(lu?.now) && end > lu.now;
    // ((MOTION-b) A row going keeps the meter drawn for it last render, running down as it was.) ((MOD-2C6d) So does a meter
    // held (WAIT): a still bar at its last goal (its layout's, a second on from it) moved it, up where no layout came for
    // seconds (an alert alone: no box loses ticks); the still bar is for one not running last render.) ((MOD-2C6e,
    // REV-MOD-2C6d's issue 1) So does one held before its run-down render, LATER_MS after its first draw: the still bar
    // dropped it 70 px until its row lit. Its run-down starts now, to the end its id carries (`end` is the new layout's).)
    const rk = `run:${r.id}`, rec = ui.was?.get(rk), held = p0 || wait ? rec : null;
    // ((POLISH-2Cc, REV-POLISH-2C's issue 2) A record marked BACK (main.js seenAgain, the first render back after a spell):
    // Herdr dropped its element's motion while the pane wasn't drawn, so it's drawn again from its true age: at the life it
    // has left by its end now (a running meter's its row's, one held its own run's), its run-down a render on.)
    const keep = Boolean(held && (held.dur != null || held.back != null || wait) && drew.has(held.id)), asRun = runs || keep;
    const run = runs ? rec : keep ? held : null;
    let id = runs ? `meter:${r.id}~list~${Math.round(end)}` : keep ? held.id : `meter:${r.id}~list`;
    // ((MOTION) A meter new now while its row glides would take the row's new place at once, off its row (VR-PC1: lines
    // through the names of the rows it crossed): it waits for its row to rest (rowmove.js holdMeter: a render then); a
    // renewed one's old meter, running down, rides the row meanwhile.)
    if (mv && !p0 && !drew.has(id) && mv.moving(r.key, now)) {
      mv.holdMeter(r.key);
      if (!(run && run.dur != null && drew.has(run.id))) continue;
      id = run.id;
    }
    ids.add(id);
    if (mv && !drew.has(id)) mv.markNew(now);
    // ((MOTION, MOTION-b) A meter new now while its row fades in would show at once (a new element takes its first value at
    // once): drawn at 0 first with its fade on it, it's given its level LATER_MS on, so the fade runs.)
    const late = Boolean(mv && !p0 && !drew.has(id) && mo?.tr && mo.o > 0);
    if (late) mv.soon(now + LATER_MS);
    // ((POLISH-2Cd, REV-POLISH-2Cb's issue 3) Drawn again from its true age (AGAIN) too when its record names it but it wasn't
    // drawn last render (not in @ids): its row left the tree a while (a folder closed and opened again, the tree scrolled
    // past what's built and back), so it's a new element in Herdr: given its run-down's end there, its dot, it took it at
    // once (the review's probes: 6 of 6 meters back from a folder, 22 of 22 from a scroll).) ((POLISH-2Cf, REV-POLISH-2Cd's
    // issue 2) And when its bar's full width changed since its run-down began (MW, kept with the run: the pane or the window
    // resized, the rows wider or narrower): its run-down is one width target on one linear transition, set when it began, so
    // Herdr kept sliding it from the old width to the old end (-25% to +34% of the bar for the rest of its row's life). Only its
    // own run's meter (its id the row's end now): a renewed row's old meter riding its row (holdMeter) drawn again at the new
    // end's life would jump +40%.)
    // ((POLISH-2Ch, REV-POLISH-2Ce's Nit 6) While the rows glide to a new width (a resize: list.js gliding), its own run's meter
    // whose bar is on its way too (UI.boxAt: its row's box as list.js's Glide has it, Herdr's own spring solved) is STEPPED:
    // drawn again at each of the glide's frames (list.js glideStep asks the meters while one steps) at the life it has left on
    // its bar as the glide has it now, or a frame on when that's narrower (so it's never past its row, which moves on
    // natively between frames), at once; landed, its run-down from there. Its width keeps its transition throughout: Herdr
    // keeps a property's transition and its spring as two states, drops the one a frame doesn't use and starts a new one at
    // its target, so a spring given at the resize would jump to the new width, and the transition after it to the dot. Given
    // its new width at once while its row glided, a widening one stuck out past its row for about 100 ms.)
    const b0 = runs && run && run.id === id && !run.back && drew.has(id) && G.glides && ui.springs !== false && !mo?.jump && id === `meter:${r.id}~list~${Math.round(end)}` && typeof ui.boxAt === "function" ? ui.boxAt(r.key, now) : null;
    const b1 = b0 ? ui.boxAt(r.key, now + GLIDE_FRAME_MS) : null, bar = b0 && b1 ? Math.min(b0.w, b1.w) - 2 * ROW_PAD * z : NaN;
    const steps = Number.isFinite(bar) && (Math.abs(b0.w - p.w) > 0.5 || Math.abs(b1.w - p.w) > 0.5);
    const again = !steps && (Boolean(run?.back) || Boolean(runs && run && run.id === id && (!drew.has(id) || (id === `meter:${r.id}~list~${Math.round(end)}` && Number.isFinite(run.mw) && Math.abs(run.mw - mw) > 0.5))));
    const down = Boolean(run && run.id === id && !again && !steps);
    // ((MOD-2C6d) Its run-down a render on, asked here: rowmove.js meterDue is asked at the layout, and a meter first drawn
    // after it (its row's light waited) stayed at its first width until a layout came, up to its flicker with an alert alone.)
    if (runs && !down) { ui.was?.set(rk, { id, dur: null, mw }); if (steps) ui.stepped?.(); else mv?.soon(now + LATER_MS); }
    // ((POLISH-2Cc) Marked back (AGAIN): at the life it has left by its end now (the layout's level is as old as the layout,
    // the spell's length on); one held at its own run's (to its id's end), BACK false keeping it held to its run-down a render
    // on.) ((POLISH-2Ce, REV-POLISH-2Cc's issue 2) And a running meter drawn for the first time (its run-down not begun: RUNS,
    // not DOWN) by its end too, as one drawn again is: its layout's level (r.meter) is as old as the layout, and a meter is
    // first drawn after it (its row lit by its cable's travel, first scrolled into view, renewed after a spell with a picture
    // taken while away), so it began too long and ran down from there for its row's whole life (+6.5% of the bar in a scene's
    // build-up, +9.5% with 120 files, +7.5% scrolled back into view, +30.6% renewed after such a spell).)
    const backAt = again ? (keep ? Number(held.id.slice(held.id.lastIndexOf("~") + 1)) : end) : runs && !down ? end : NaN;
    if (keep && again) { held.back = false; mv?.soon(now + LATER_MS); }
    if (down && run.dur == null) run.dur = Math.max(1, Math.round((runs ? end : Number(run.id.slice(run.id.lastIndexOf("~") + 1))) - lu.now));
    // ((POLISH-2Cf, REV-POLISH-2Cd's issue 3) A still bar whose row's end has passed at its dot, the width a run-down ends at:
    // after a spell longer than its life the layout drawn back is from before the spell, so the rows that died meanwhile drew
    // bars at that layout's goal (70-85% of the bar) until the death's layout, and left with them (a leaving row keeps the
    // meter drawn last render).)
    const level = Number.isFinite(backAt) ? Math.max(0, (backAt - (lu?.now ?? now)) / ((Number(L?.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000)) : runs ? r.meter : Number.isFinite(end) && end <= (lu?.now ?? now) ? 0 : goal;
    let el = div().id(id).absolute().left(x).top(y + mt).h(hh)
      .w(down ? hh : Math.max(hh, (steps ? Math.max(0, bar) : mw) * Math.min(1, level))).rounded(hh / 2).opacity(late ? 0 : 0.85 * Math.max(0, Math.min(1, a)));
    if (ui.springs !== false && !mo?.jump) el = asRun ? glided(el.spring("top", ROW_SPRING), Boolean(G.glides), "left") : glided(el.spring("width", METER_SPRING).spring("top", ROW_SPRING), Boolean(G.glides), "left");
    if (typeof ui.fade === "function" || mo) el = el.transition("opacity", mo?.tr ?? POINT_FADE);
    if (asRun) el = el.transition("width", { duration: down ? run.dur : 1, easing: "linear" });
    kids.push(el.child(lifeEl(r.key, lifeOf(r, lu), null, null, bar => bar.rounded(hh / 2).bg(color))));
  }
  ui.was?.set("@ids", ids);
  return div().id("tree-meters").absolute().left(0).top(0).w(G.w).h(Math.max(P.height, G.tree.h)).children(kids);
}
/** (L2) The hover light on the list (LightPart, in the map area's px): the row under the pointer outlined at its box B,
 * and its full name in a pill just above it (below it when there's no room above), kept inside the map area (W wide). */
export function listLightEl(r, b, G) {
  if (!r || !b) return null;
  const c = rowColors(r), ts = Math.max(G.name, PILL_LEAST), h = Math.round(ts * 1.25 + 8), text = pillName(r);
  let wd = textW(text, ts) + 2 * PILL_PAD, t = text;
  const room = Math.max(4 * PILL_PAD, G.w - 8);
  if (wd > room) { t = fit(text, ts, room - 2 * PILL_PAD); wd = room; }
  const z = G.text / U, x = Math.max(4, Math.min(b.x + NAME_X * z - PILL_PAD, G.w - 4 - wd));
  const y = b.y - h - 2 >= 0 ? b.y - h - 2 : b.y + b.h + 2;
  return div().id("map-lit").absolute().left(0).top(0).size_full().children([
    div().id("map-light").absolute().left(b.x).top(b.y).w(b.w).h(b.h).rounded(6 * U * z).border(1.6).border_color(r.sens ? RED : FG),
    div().id("map-name").absolute().left(x).top(y).w(wd).h(h).px(PILL_PAD).flex().items_center().rounded(h / 2)
      .bg(c.fill).border(1).border_color(r.sens ? SENS_TEXT : r.color ?? MUTED)
      .child(div().whitespace_nowrap().overflow_hidden().text_size(ts).font_weight(600).text_color(c.name === MUTED ? FG : c.name).child(t)),
  ]);
}
/** A row's whole name for its pill and the hint bar: its display path (T2's r.path: "~/…", "$TMPDIR/…", "/…"), a
 * folder's with its slash; a group's with its count. */
export const pillName = r => {
  if (r.group) return `${slashed(r)} \u00d7${num(r.group)}`;
  const p = shown(String(r.path ?? r.name ?? ""));
  return r.kind === "dir" && !p.endsWith("/") ? `${p}/` : p;
};

// ---------------------------------------------------------------- (R2F-b) a folded busy row's hover list
// The video's (33 at 34-37 s; manim/s33_rows.py draw_list): a box inside the tree under the busy row (POPOVER at 97%, its
// frame the busy row's colour at half, rounded), its entries the folder's newest files (list.js busyEntries: newest
// first, each a path inside the folder) drawn as the tree's file rows (rowEl: icon, the name cut in the middle, the kind
// icon at the right end, all in its process's colour) with their life left as a meter along the bottom; in a window
// POCKET_ROWS rows tall that scrolls on a native spring (S: its scroll, px), the bar at its right gliding with it.
// K: the pocket's place (screen.js placeRows' P.pocket: {x, top, w, h, n}, the list's px); COLOR the busy row's colour.
const FULL_LIFE = Object.freeze({ level: 1, ms: 0, dying: null });
// ((FIX, item 5; video 33 at 34-37 s, s33_rows.py draw_list: an entry's alpha falls over 10 px at the list's top and
// bottom) The entries fade into the box over its top and bottom POCKET_FADE px while rows lie past that edge (scrolled
// away above it, or more below): a strip in the box's own colour over them, opaque at the edge and clear POCKET_FADE in
// (Herdr paints a gradient on a path: canvas.js's edges too); none at rest at the top, so the first entry stays crisp.
// (The strips' paths kept by size, as the edges'.)
export const POCKET_FADE = 10;
const FADES = keep(new Map());
const fadeStrip = (id, y, w, h, angle) => {
  const k = `${Math.round(w * 2)}|${Math.round(h * 2)}`;
  let p = FADES.get(k);
  if (!p) { if (FADES.size > 32) FADES.clear(); p = PathBuilder.fill().add_polygon([[0, 0], [w, 0], [w, h], [0, h]], true).build(); FADES.set(k, p); }
  return window.paint_path(p, Background.linear_gradient(angle, Background.stop(alpha(POPOVER, 0.97), 0), Background.stop(alpha(POPOVER, 0), 100)))
    .id(id).absolute().left(0).top(y).w(w).h(h);
};
export function pocketEl(entries, K, G, s = 0, color = null, ui = {}) {
  const t = G.text, z = t / U, V = { z, names: true, small: true, springs: false, glide: Boolean(G.glides), see: ui.see ?? 0, list: true };
  const pad = (G.rowH - G.boxH) / 2, rx = POCKET_ROW_IN * t, rw = Math.max(0, K.w - (POCKET_ROW_IN + POCKET_BAR_ROOM) * t), n = entries.length;
  const room = rw / z - NAME_X - ROW_PAD - KIND_W, fits = room >= textW("abc", NAME_SIZE);
  // (The rows around the window, a window's worth above and below it: the spring may glide through them.)
  const first = Math.max(0, Math.floor(s / G.rowH) - POCKET_ROWS), last = Math.min(n, Math.ceil(s / G.rowH) + 2 * POCKET_ROWS);
  const rows = [];
  for (let i = first; i < last; i++) {
    const e = entries[i], y = POCKET_PAD * t / 2 + i * G.rowH + pad;
    const at = { ...e, x: rx / z, y: y / z, w: rw / z, h: G.boxH / z, cut: fits ? cutMiddle(e.name, NAME_SIZE, room) : null, canOpen: false, bold: false, folded: 0 };
    rows.push(rowEl(at, null, V, false, null, FULL_LIFE));
    if (e.goal > 0) {
      const { hh, top: mt } = listMeterAt(G.boxH, t), mw = Math.max(0, rw - 2 * ROW_PAD * z);
      rows.push(div().id(`pocket-meter:${e.key}`).absolute().left(rx + ROW_PAD * z).top(y + mt).h(hh).w(Math.max(hh, mw * Math.min(1, e.goal)))
        .rounded(hh / 2).opacity(0.85).bg(e.sens ? RED : e.color ?? MUTED));
    }
  }
  const inner = div().id("list-pocket-rows").absolute().left(0).top(-s).spring("top", POCKET_SPRING).w(K.w).h(n * G.rowH + POCKET_PAD * t).children(rows);
  const kids = [inner], B = pocketBar({ x: 0, y: 0, w: K.w, h: K.h }, n, G, s), F = POCKET_FADE * t, most = Math.max(0, n * G.rowH + POCKET_PAD * t - K.h);
  if (s > 0.5) kids.push(fadeStrip("list-pocket-fade-top", 0, K.w, F, 180));
  if (s < most - 0.5) kids.push(fadeStrip("list-pocket-fade-bottom", K.h - F, K.w, F, 0));
  if (B) kids.push(div().id("list-pocket-bar").absolute().left(B.x).top(B.y).spring("top", POCKET_SPRING).w(B.w).h(B.h).rounded(B.w / 2).bg(alpha(MUTED, 0.75)));
  return glided(div().id("list-pocket").absolute().left(K.x).top(K.top).w(K.w).h(K.h), Boolean(G.glides), "left", "width").rounded(6 * t).bg(alpha(POPOVER, 0.97))
    .border(1.3).border_color(alpha(color ?? MUTED, 0.5)).overflow_hidden().children(kids);
}
