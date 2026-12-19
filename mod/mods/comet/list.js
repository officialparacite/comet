// The tree mode's screen (part L2, round 2b: comet on any screen; screen.js has the math): the monitor's tree drawn as a
// file list in its own viewport instead of the free map's canvas (no pan, no zoom, no Fit in tree mode: canvas.js stays
// the boxes mode's). One List a monitor (main.js this.list), holding the list's scroll, the strips' slide-outs, the
// hovered row, a busy row's open pocket, and the text size (shared comet.text.<form>); it draws:
// - the map area (MapPart, el()): the dot grid scrolling with the rows, the rows (WorldPart and MetersPart, in a layer
//   whose top glides natively on a spring as the list scrolls), `/` pinned at the top with a shade under it, the flow's
//   layers (fixed: the pillars stay, cables land on `/`), the hover light and pill, the "↓" while follow waits;
// - over it (OverPart, overEl()): each Inspector at monitor.geo's box (a column, or slid out of its strip over the tree:
//   84% opaque with Tint's wash, its left and width gliding), the strips (the process strip's dots and count, the
//   files strip's count and the kind chips), the slots;
// - the bottom controls (NestPart, ctlEl()): the group at the tree's bottom left (the Row life stepper, the 🧹: other
//   parts' elements, monitor.ctlLeft()), the text size control "Aa − 100% +" at its bottom right.
// Nothing draws when still: the only motion is Herdr's own springs (scroll, slide) and the flow's frames.
import { div, svg } from "gpui-kit";
import { shared, setShared, settings as hostSettings } from "herdr";
import { geoOf, geoKey, placeRows, Scroll, rowScreen, rowAt, textOf, textStep, textLabel, TEXT_KEY, TEXT_LEAST, TEXT_MOST, STRIP_W, compact,
  pocketAt, pocketScreen, pocketRowBox, pocketMost, Glide, geoChannels, slotPoint, glided, guideIn, GLIDE_SPRING, GLIDE_FRAME_MS } from "./screen.js";
import { gridBandEls } from "./canvas.js";
import { BG, HEADER_BG, HEADER_LINE, FRAME_STROKE, RAISED, FG, MUTED, DIM, WHITE, U, alpha, textW, see } from "./look.js";
import { procColor } from "./hues.js";
import { listRowEl, listLightEl, KIND_COLOR, pocketEl, listLife, FB2, asBefore, tintOf, tinted } from "./treedraw.js";
import { lifeOf } from "./life.js";
// ((ROWLIFE-2C) Row life's floor: a change never brings dead rows back.)
import { alive, floorFor, lifeMs } from "./rowlife.js";
import { slotEl } from "./panel.js";
import { leftOf, stripCount, heldBackOf, heldEl } from "./files.js";
// ((FIX-2Cy4, item 4) The strip's count: the rows listed, those on a gray tree row not (Dead boxes gray).)
import { stripN } from "./files.js";
import { ICON as ICONS, DID_ICON } from "./look.js";
// ((P4) Rows coming in and leaving, never drawn over each other: rowmove.js.)
import { RowMove } from "./rowmove.js";
import { CTL_BOX_H, CTL_R, CTL_TEXT, TEXT_CTL_W } from "./chrome.js";
// ((SHOW-M5) A row's kinds through the chips' lens.)
import { lensEntry, kindsDone, alarmOf, alertPathsThrough, procEntry, ownKind } from "./lens.js";

// The list's scroll and a strip's slide: native springs on pixel properties (contract: epsilon 0.5).
// ((FIXF-1, item 2) The scroll's response the closest a damping 1 spring comes to layout3's ease (tau 0.16 s): 418 ms,
// within 9.9% of the way at every moment (300 ms was 21.6% ahead).)
export const SCROLL_SPRING = Object.freeze({ response: 418, damping: 1, epsilon: 0.5 });
export const SLIDE_SPRING = Object.freeze({ response: 250, damping: 1, epsilon: 0.5 });
// ((FIX-2Cz, item 5) How long a box on that spring (or a column's on GLIDE_SPRING, the same response) takes from 330 px
// (OVER_PROCS) to within its epsilon: about 334 ms (damping 1: x = d (1 + W t) e^(-W t), W = 2 pi / 250 ms); 500 ms leaves
// room for Herdr's zoom. The process Inspector folded into its strip is drawn until then (List.procsHidden).)
export const SLIDE_SETTLE_MS = 500;
// A slid-out Inspector's fill lets this much of the tree through (84% opaque), Tint's wash over it (6% white).
export const OVERLAY_SEE = 0.16, OVERLAY_WASH = "#ffffff0f";
// How long the pointer may be off a strip and its Inspector before it slides back (a move from one to the other).
export const SLIDE_LET_MS = 160;
// A wheel's line (a mouse wheel's notch, in px).
export const WHEEL_PX = 1;
// The rows built around the view: this many views above and below it (rebuilt when the scroll leaves them).
export const BUILT_VIEWS = 1, BUILT_MOST = 700;
// ((FRAMES-B1, cut 2) The dot grid's reach: how long the scroll's spring takes to rest, at the most (ms: SCROLL_SPRING
// rests from 100,000 px off in under 1.1 s), and the scrolls kept to tell it.)
export const GRID_SETTLE_MS = 1500, GRID_SEEN_MOST = 64;
// ((FRAMES-B2, cut 1) The rows drawn whole: those whose way can meet the view wherever the list's layer can be until the
// rows are drawn again, FULL_SPARE rows more above and below; the rest of what's built drawn as their moving divs only
// (treedraw.js listRows). How long the layer's spring takes to rest at the most (as the grid's reach: SCROLL_SPRING rests
// from 100,000 px off in under 1.1 s), and the scrolls kept to tell where it can be.)
export const FULL_SPARE = 3, ROWS_SETTLE_MS = 1500, ROWS_SEEN_MOST = 64;
// The process strip: one dot per live process, this far apart, under its count (s32 proc_strip_at).
export const DOT_STEP = 24, DOT_TOP = 72, DOT_R = 5.5, HALO_R = 11;

// ((SHOW-M3) The list's layer, gliding on SCROLL_SPRING to each new scroll, cut instead (drawn there at once) when it's
// farther than this from where the layer is: so the rows that can come into view before they're drawn again span at most
// this and a view (a scroll across the busy folders' thousands of rows glided over all of them, each drawn whole).
// Further than any list of comet's folded rows reaches (184 rows: ~6,600 px).
export const GLIDE_MOST = 8000;
// The spring as Herdr runs it (gpui-base motion::spring, damping 1): x(q) = to + (c1 + c2 q) e^(-W q), q in ms since given.
const LAY_W = 2 * Math.PI / SCROLL_SPRING.response, LAY_EPS = SCROLL_SPRING.epsilon ?? 0.5, LAY_LAG = 50;
const layNew = (s, now) => ({ to: s, c1: 0, c2: 0, at: now, still: now, cut: 0 });
// (How long a spring with these constants needs to come within LAY_EPS: (|c1| + |c2| / W)(1 + W q) e^(-W q) bounds it.)
function layRest(d) {
  if (!(d > LAY_EPS)) return 0;
  let q = 0;
  while (q < 6000 && d * (1 + LAY_W * q) * Math.exp(-LAY_W * q) > LAY_EPS) q += 8;
  return q;
}
/** The layer's model M given scroll S at NOW: unchanged for the same scroll; else aimed there from where it is and with the
 * speed it has, or cut (at rest there, M.cut counted) when it's farther than GLIDE_MOST px. */
function layAim(M, s, now) {
  if (s === M.to) return M;
  let x = M.to, v = 0;
  if (now < M.still) { const q = Math.max(0, now - M.at), e = Math.exp(-LAY_W * q); x = M.to + (M.c1 + M.c2 * q) * e; v = (M.c2 - LAY_W * (M.c1 + M.c2 * q)) * e; }
  if (Math.abs(s - x) > GLIDE_MOST) { Object.assign(M, { to: s, c1: 0, c2: 0, at: now, still: now }); M.cut++; return M; }
  const c1 = x - s, c2 = v + LAY_W * c1;
  Object.assign(M, { to: s, c1, c2, at: now, still: now + layRest(Math.abs(c1) + Math.abs(c2) / LAY_W) });
  return M;
}
/** Where M's layer can be from NOW on: [least, most] (rowmove.js reach's rule: where it is, where it goes, the one turn a
 * spring with speed makes between). */
function layReach(M, now) {
  if (now >= M.still) return [M.to, M.to];
  const q = Math.max(0, now - M.at), x = M.to + (M.c1 + M.c2 * q) * Math.exp(-LAY_W * q);
  let lo = Math.min(x, M.to), hi = Math.max(x, M.to);
  if (M.c2 !== 0) { const qe = 1 / LAY_W - M.c1 / M.c2; if (qe > q) { const e = M.to + (M.c2 / LAY_W) * Math.exp(-LAY_W * qe); lo = Math.min(lo, e); hi = Math.max(hi, e); } }
  return [lo, hi];
}

// ((M5) No rows left out (list.js hidden()).)
const NO_HIDDEN = Object.freeze({ set: new Set(), sig: "" });
// ((R2F-b) A busy row's hover list (the video's: 33 at 34 s; checklist 38): the folder's newest files, newest first, flat,
// each a path inside the folder; the busy row stays folded (its count, kinds and meter) while the list is open. ROW: T2's
// busy row (its members: every path folded in it; real: its folder's absolute place); L: its layout (places, now,
// rowlife); PIC: the picture laid out. Each entry: {key, id, path (as the tree writes it), name (inside the folder),
// kind, by, color, did, gone, t, meter, goal}; only live files (touched within the row life), the newest first.)
const NO_ENTRIES = Object.freeze([]);
const ENTRIES = new WeakMap();
// (A picture's entries by path, and its processes by id, made once a picture.)
// ((RENDERCUT-2C, RENDER-PROBE's plan item 3a) Made as the picture is committed (main.js stageCommit: indexPic), so the
// first render after a picture no longer builds it: 6-10 ms of that render on the Cloud Desktop, up to 17, for his
// 4,305 entries (renderprobe-report.md section 6).)
function picIndex(pic) {
  if (!pic || typeof pic !== "object") return null;
  let ix = ENTRIES.get(pic);
  if (ix) return ix;
  const by = new Map(), procs = new Map();
  for (const e of pic.files ?? []) if (e && typeof e.path === "string") by.set(e.path, e);
  for (const e of pic.outside ?? []) if (e && typeof e.path === "string" && !by.has(e.path)) by.set(e.path, e);
  for (const p of pic.procs ?? []) if (p && typeof p.id === "string") procs.set(p.id, p);
  ix = { by, procs };
  ENTRIES.set(pic, ix);
  return ix;
}
export const indexPic = pic => { picIndex(pic); };
// ((FIX-2Cs, item 4; the lead's rule, Dec 17: each part of a row lives its own Row life from its own light) Whether a part of
// path P's row (its kind's newest touch at T) lives at layout L's clock: T past Row life's floor (rowlife.js), its own light
// (LIT: flow.js litOf) within Row life, tabs.js kindEnds' rule for the chips. ((FIX-2Cw, item 2) Its light past the floor, as
// kindEnds reads it now.)
export const partAlive = (L, lit, p) => { const now = Number.isFinite(L?.now) ? L.now : Date.now(), floor = floorFor(L?.floor, now), life = lifeMs(L); return t => { const l = lit ? lit(p, t) : t; return l > floor && l + life > now; }; };
// ((FIX-2Cs, item 4) Whether kinds lists A and B (kindsOf's) say the same, each part by its kind, process, colour and time.)
const sameParts = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x.k === b[i].k && x.id === b[i].id && x.color === b[i].color && x.t === b[i].t));
// ((FIX-2Ce, item 1) Picture PIC's entry at PATH and its process ID, from that index (main.js turnLooks, filesFollow), or null.)
export const picEntry = (pic, path) => picIndex(pic)?.by.get(path) ?? null;
export const picProc = (pic, id) => picIndex(pic)?.procs.get(id) ?? null;
// (TEST-ONLY: whether picture PIC's index is made.)
export const indexed = pic => ENTRIES.has(pic);
const lastOf = e => Number.isFinite(e?.last) ? e.last : typeof e?.gone === "number" ? e.gone : null;
const whoLast = e => { let b = null; for (const w of e?.who ?? []) if (Array.isArray(w) && (!b || (Number(w[3]) || 0) > (Number(b[3]) || 0))) b = w; return b; };
// ((FIX-2Cy3, item 4; REV-FIX-2Cy2's Low 4) LIVE (main.js pocketLive, on a layout drawn on a first frame back): {now: the live
// counts' last take, lives(path): whether they count it as the rows show it}: each entry judged so and its meter from that
// clock, as the busy row's own count (foldNow); the layout's clock is from before the spell (the row said 10 while its open
// list held 60, 14 of the 24 drawn out of life, their meters as before the spell). ((FIX-2Cy4, item 1) Also on a settled
// layout while the row's light waits, with entry(path): a file whose light waits as it was, else undefined.))
// ((FIX-2Cy4, the lead's costs of item 1) POCKET_WORK, TEST-ONLY: the members its walks read (main.js foldWaitsKeep makes the
// open list's outside renders).)
export const POCKET_WORK = { n: 0 };
export function busyEntries(row, L, pic, live = null) {
  const PL = L?.places, base = typeof row?.real === "string" ? row.real : null, ix = picIndex(pic);
  if (!row?.busy || !PL || !base || base === "/" || !ix || !Array.isArray(row.members) || !row.members.length) return NO_ENTRIES;
  POCKET_WORK.n += row.members.length;
  const life = (Number(L.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000, now = live !== null ? live.now : Number(L.now) || 0, out = [], seen = new Set();
  // ((MOD-2C4d, the review's issue 1) Each one's red by lens.js alarmOf, as its tree row's would be.) ((ALERT-2Cc) As the tree
  // draws it: L.alarms, its touch that's more than a details read living.)
  // ((TRACK-2C) A narrowed view's (lens.js narrowLens: the tree's lens): its target's touches and alerts alone.)
  const NV = L.lens?.procs ? L.lens : null;
  const alerted = alertPathsThrough(pic, NV), am = L.alarms instanceof Set ? L.alarms : null;
  for (const path of row.members) {
    if (seen.has(path)) continue;
    seen.add(path);
    // ((FIX-2Cy4, item 1) A file whose light waits as it was (LIVE.entry: its touch, colour and meter before the new one).)
    const held = live?.entry ? live.entry(path) : undefined, e = held !== undefined ? held : NV !== null ? procEntry(ix.by.get(path), NV) : ix.by.get(path), t = lastOf(e);
    // ((MOD-2C4, TRUTH-2C's finding 1) A folder's own entry with a touch is one of the folder's rows, as a file's.)
    if (t === null || !(live !== null ? live.lives(path) : alive(t, now, L))) continue;
    const a = PL.abs(path);
    if (typeof a !== "string" || !a.startsWith(`${base}/`)) continue;
    const dir = Boolean(e.folded) || Boolean(e.folder) || (Number.isFinite(e.count) && e.count > 0), left = Math.min(life, life - (now - t)), w = whoLast(e), pr = w ? ix.procs.get(String(w[0])) : null;
    out.push({ key: `pocket:${path}`, id: `pocket:${path}`, path: PL.show(a), real: a, name: a.slice(base.length + 1) + (dir ? "/" : ""), kind: dir ? "dir" : "file",
      by: pr?.id ?? null, color: pr ? procColor(pr) : null, did: ownKind(e), gone: e.gone ?? null, sens: am !== null ? am.has(path) : alarmOf(e, alerted), t,
      meter: Math.min(1, left / life), goal: Math.max(0, (left - 1000) / life) });
  }
  // (The newest first; two touched at once by path, code unit order: Herdr's engine has no working localeCompare.)
  out.sort((x, y) => y.t - x.t || (x.real < y.real ? -1 : x.real > y.real ? 1 : 0));
  return out;
}
// ((FIXF-2, item 62; video 36 at 11 s, real_view3.py procs_strip: head(cx, y + 16, MUTED, 3.2)) The process strip's header
// as the video's ◎: a comet head (real_view.py head: three soft glows, the core with a white middle, a ring 4.5 px out,
// 2.6 px wide), centred at CX, CY in the strip; no handlers (the strip's own hover takes the pointer).
export const STRIP_HEAD_Y = 16, STRIP_HEAD_R = 3.2;
export function stripHeadEl(cx, cy, color = MUTED, r = STRIP_HEAD_R) {
  const ring = r + 4.5, rw = 2.6, out = ring + rw / 2, S = 2 * Math.max(out, r * 3), kids = [];
  const dot = (rr, c, o) => div().absolute().left(S / 2 - rr).top(S / 2 - rr).size(2 * rr).rounded(rr).bg(alpha(c, o));
  for (const [k, o] of [[3.0, 0.07], [2.1, 0.14], [1.45, 0.28]]) kids.push(dot(r * k, color, o));
  kids.push(dot(r, color, 1), dot(r * 0.45, WHITE, 0.85));
  kids.push(div().absolute().left(S / 2 - out).top(S / 2 - out).size(2 * out).rounded(out).border(rw).border_color(alpha(color, 0.9)));
  return div().id("strip-head").absolute().left(cx - S / 2).top(cy - S / 2).size(S).children(kids);
}
// ((FIXF-2) ms past its time after which a still pointer's re-hit timer that never ran is let go: rehitAt.)
const REHIT_LOST_MS = 250;
// ((RELOAD-2Cb) The rows' entity's set_props as List.watchWorld counts it: RAW (the entity's own) called on W, each ask
// counted in the box ASKS. Made out here, in no method of the List, so it holds the box and never the List (V8 shares one
// context among a scope's closures; QuickJS captures each variable). The entity is the MapPart's (its `world`), and Herdr
// 0.1.21 keeps that part's script object while a kept root snapshot names its view (spec.rs ChildViewSpec: a strong
// Entity<ScriptView>; a release clears the view's snapshots, not its object): a docked pane not drawn while comet's layout
// shows keeps its root's snapshot of the build before across a hot reload, so a count kept on the List held that build's
// List, its Monitor and the whole view (the smoke rl30-2c3 on 8ac49200: the pane's old view kept after the reloads at 415
// and 830 s).)
const worldCounted = (raw, w, asks) => p => { asks.n++; return raw.call(w, p); };
export class List {
  constructor(m) {
    this.m = m;
    this.scroll = new Scroll();
    this.w = 0; this.h = 0;
    this.open = { procs: false, files: false };
    this.kept = { procs: false, files: false };
    this.hovering = { procs: false, files: false };
    this.hot = null;
    this.busyOpen = null; this.busyKept = false; this.pocketS = 0;
    this.pressAt = null;
    this.built = null;
    // ((P4) The rows' motion between layouts: rowmove.js, stepped with each new set of places.)
    this.rowMove = new RowMove();
  }
  // Tree mode (the monitor's: its layout, or the Map choice before a picture): this screen; boxes mode: the canvas.
  on() { return Boolean(this.m.treeOn?.()); }
  form() { return this.m.form === "pane" ? "pane" : "layout"; }
  text() { return textOf(shared(TEXT_KEY + this.form())); }
  // The map area's size (main.js mapSized: the "comet-map" element), else what the window leaves it.
  size() { if (this.w > 0 && this.h > 0) return { w: this.w, h: this.h }; const v = this.m.viewWH?.() ?? { w: 1200, h: 800 }; return { w: v.w, h: v.h }; }
  /** monitor.geo: screen.js geoOf for comet's size now, its text size and the strips' slide-outs; scroll the list's. */
  geo() {
    const { w, h } = this.size(), win = Number.isFinite(this.m.winW) ? this.m.winW : w, t = this.text();
    // ((R2F-b) Whether comet knows its map area's own size yet (this list's element, or main.js mapSized's): until then
    // nothing glides, so the first layout at its real size is drawn at once, not from the window's estimate.)
    const known = (this.w > 0 && this.h > 0) || (this.m.mapW > 0 && this.m.mapH > 0);
    const k = `${w}|${h}|${win}|${t}|${this.open.procs}|${this.open.files}|${known}`;
    if (this.gk !== k) {
      const jump = !this.G?.glides;
      this.gk = k; this.G = geoOf({ w, h, win, text: t, open: this.open });
      this.G.glides = known;
      // ((R2F-b) What the script paints glides to the new geometry (glideNext steps it: changed, slide, el); the first
      // layout at a size comet knows is at once.)
      (this.gl ??= new Glide(GLIDE_SPRING.response)).to(geoChannels(this.G), Date.now(), jump);
    }
    this.G.scroll = this.scroll.s;
    return this.G;
  }
  // The pinned root's key: T2's L.root row (an object), else the row marked pinned, else the first row.
  pinned() {
    const L = this.m.L, R = L?.root;
    if (R && typeof R === "object" && R.key != null) return R.key;
    const rows = L?.rows ?? [];
    return rows.find(r => r?.pinned)?.key ?? rows[0]?.key ?? null;
  }
  /** The rows' places for the layout now (placeRows), worked out once a layout, geo and open pocket; the scroll kept in
   * the list's height. */
  // ((BUSY-2Cb) TAKE false: the places only, the move left to the next call (main.js warmRows: places made before the first
  // render, the move still taken by it, at its clock).)
  /** ((CAP-2Cd, REV-MERGE-2M2h's Low 2) The view left its space (main.js spaceLeft): the places and memos made for its
   * layouts and pictures let go (places, the pocket's entries and the rows' kinds are made again for the next). */
  leave() { this.pL = null; this.P = null; this.pocketMemo = null; this.kindsPic = null; this.kindsMemo = null; }
  places(take = true) {
    const L = this.m.L, G = this.geo(), H = this.hidden(), E = this.pocketList(), k = `${geoKey(G)}|${this.busyOpen}|${E.length}|${H.sig}`;
    if (this.pL !== L || this.pk !== k || !this.P) {
      this.pL = L; this.pk = k;
      const rows = L?.mode === "tree" ? L.rows : [], placed = H.set.size ? rows.filter(r => !H.set.has(r.key)) : rows;
      this.P = placeRows(placed, G, E.length ? { key: this.busyOpen, n: E.length } : null);
      this.scroll.fit(this.P.height, G.tree.h, G.text);
      G.scroll = this.scroll.s;
      this.pocketS = Math.min(Math.max(0, this.pocketS), pocketMost(E.length, G));
      this.P.move = this.rowMove;
      // ((SHOW-M3) The rows placed, in order: treedraw.js draws those near the view by index.)
      this.P.order = placed;
      this.placed = placed; this.moved = false;
      // ((MOTION, item 4) New places under a still pointer: what's under it found again once these are drawn.)
      if (this.ptr) this.rehitWant = true;
    }
    // ((P4) A row that came in or left since the places before: rowmove.js, read by treedraw's listRows and listMeters
    // through P.move; stepped once a set of places, and only once the flow has taken this layout (places made inside the
    // flow's own take, before its waits are set, would show its waiting rows as come and gone); nothing moves for
    // another space or a first layout.)
    if (!take) return this.P;
    if (!this.moved && (L?.mode !== "tree" || !this.m.flow || this.m.flow.took === L)) {
      this.moved = true;
      const sid = L?.mode === "tree" ? L.spaceId ?? null : undefined, same = sid !== undefined && this.moveSpace === sid;
      this.moveSpace = sid;
      // ((MOTION) The rows around what's on screen: a row going out of them goes at once, and nothing waits for it.)
      // ((SHOW-M3) And wherever the list's layer can be on its way there (rowsReach).)
      const s = this.scroll.s, vh = G.tree.h, [lo, hi] = this.rowsReach(s);
      this.rowMove.take(this.placed ?? [], this.P, Date.now(), same, { y0: Math.min(s, lo) - vh, y1: Math.max(s, hi) + 2 * vh });
    }
    return this.P;
  }
  /** ((R2F-b) The open busy row's hover list: busyEntries for the layout and picture now, worked out once each (none
   * when no busy row is open, or the row open is no longer a busy fold: its list closes then).) */
  pocketList() {
    const L = this.m.L, key = this.busyOpen, pic = this.m.pic;
    // ((MOD-2C1, REV-CRASH5 Low 3) No list open: the memo let go. It kept the layout and picture of the pocket's last
    // opening, as hidL did: after a cut's fresh node tree, a second tree until the next opening.)
    if (key == null || L?.mode !== "tree") { this.pocketMemo = null; return NO_ENTRIES; }
    // ((FIX-2Cy3, item 4) On a layout drawn on a first frame back, by the live counts' last take (main.js pocketLive), kept
    // while that take is the same.) ((FIX-2Cy4, item 1) And on a settled layout while the row's light waits; ((FIX-2Cy4, the
    // lead's costs of item 1) with a light waiting, kept while the row's plan counts its files the same (pocketLive's key).)
    const c = this.pocketMemo, B = this.m.pocketLive?.(L, key) ?? null, asOf = B?.key ?? null;
    if (c && c.L === L && c.key === key && c.pic === pic && c.asOf === asOf) return c.list;
    const r = L.row?.get?.(key) ?? null, list = r?.busy ? busyEntries(r, L, pic, B) : NO_ENTRIES;
    // (No longer a busy fold (it opened in place under BUSY_OPEN, or went): its list let go.)
    if (!r?.busy) { this.busyOpen = null; this.busyKept = false; this.pocketS = 0; }
    this.pocketMemo = { L, key, pic, list, asOf };
    return list;
  }
  /** ((R2F-b, the lead from R2F-a's report; video 25 at 23 s) The kinds done to file row R, each in the colour of the
   * process that did it last (its entry's `who` rows): [{k, color, id}] ((FIX-2Ce) ID: that process, for main.js
   * turnLooks) with R's own kind (its last toucher's) first, then
   * the rest in the files Inspector's order; null with one kind or none (the row's own icon then). Kept a picture. */
  kindsOf(r) {
    if (r?.kind !== "file" || r.sens || r.gone || !r.did) return null;
    const pic = this.m.pic, ix = picIndex(pic);
    if (!ix) return null;
    // ((SHOW-M5) Seen through the layout's lens (tree.js L.lens): only the kinds on; kept a picture and a lens.)
    // ((FIX-2Cs, item 4) And a layout: each part lives its own Row life from its own light (flow.js litOf), as of the
    // layout's clock, so a kind whose touch's life is over leaves the row as the chips stop counting it (a read 3 s before a
    // write: the eye goes 10 s after the read's light, the pencil stays); a part's end is a layout (main.js partNext).)
    const L = this.m.L, lens = L?.lens ?? null, lk = lens?.key ?? null;
    if (this.kindsPic !== pic || this.kindsLens !== lk) { this.kindsPic = pic; this.kindsLens = lk; this.kindsMemo = new Map(); }
    const path = Array.isArray(r.members) ? r.members[0] : null, memo = this.kindsMemo;
    if (path == null) return null;
    // ((FIX-2Cs, item 4) Each path's kinds kept a picture and a lens (BY: worked out before the first render back, BUSY-2Cd),
    // its parts still alive worked out again at each layout (AT: its clock; a part's end is a layout, main.js partNext), as
    // the chips count them (LiveCounts, taken again with the layout), the layout itself held by nothing here.)
    let x = memo.get(path);
    if (x === undefined) {
      const e0 = ix.by.get(path), e = lens && e0 ? lensEntry(e0, lens) : e0, by = {};
      // ((SHOW-M7, the review of SHOW-M6, finding 3) Each kind the programs did at its own newest time (lens.js kindsDone),
      // as the files list has them: Kiro's read-then-edited file shows both icons in the tree too.)
      for (const w of Array.isArray(e?.who) ? e.who : []) kindsDone(w, (k, t) => { if ((k === "read" || k === "write" || k === "new") && (!by[k] || t >= by[k].t)) by[k] = { id: String(w[0]), t }; }, false);
      memo.set(path, x = { by, all: Object.keys(by), out: null });
    }
    const by = x.by, all = x.all;
    // (One kind or none: the row's own icon.)
    if (all.length < 2) return null;
    const now = Number.isFinite(L?.now) ? L.now : Date.now(), own = `${r.did}\u0000${r.by}\u0000${L?.rowlife}\u0000${L?.floor}`;
    if (x.at === now && x.own === own) return x.out;
    const lit = this.m.litFn?.() ?? null, live = partAlive(L, lit, path);
    const ks = all.filter(k => live(by[k].t));
    let out = null;
    if (ks.length > 1 || (ks.length === 1 && (ks[0] !== r.did || by[ks[0]].id !== r.by))) {
      const order = ["read", "write", "new"], own = by[r.did] && ks.includes(r.did) ? r.did : null;
      // ((FIX-2Cm, item 4) T: its newest time, for a turn's look that leads with another part (treedraw.js turnLook).)
      // ((FIX-2Cs, item 4) One part left that isn't the row's own (its newest part's life over first, an older part's light
      // the later): that one alone, the row drawn as it (treedraw.js listRows).)
      out = (own ? [own, ...order.filter(k => k !== own)] : [...order].sort((a, b) => (by[b]?.t ?? -Infinity) - (by[a]?.t ?? -Infinity))).filter(k => k && by[k] && ks.includes(k)).map(k => { const pr = ix.procs.get(by[k].id); return { k, color: pr ? procColor(pr) : null, id: by[k].id, t: by[k].t }; });
    }
    // (The same answer, the same list: the rows' memo keeps a row whose kinds are.)
    if (sameParts(x.out, out)) out = x.out;
    x.out = out; x.at = now; x.own = own;
    return out;
  }
  /** ((R2F-b) Entry I's box on screen (the map area's px), or null outside the pocket's window.) */
  entryBox(i) {
    const P = this.places(), G = this.geo(), B = pocketScreen(G, P);
    if (!B || !(i >= 0)) return null;
    const b = pocketRowBox(i, B, G, this.pocketS), T = G.tree, lo = Math.max(B.y, T.y + G.rowH), hi = Math.min(B.y + B.h, T.y + T.h);
    // (Shown: its middle inside the pocket's window, under the pinned root, inside the list's viewport.)
    const mid = b.y + b.h / 2;
    return mid < lo || mid > hi ? null : b;
  }
  /** ((M5, F2's join) The rows F2's flow says aren't shown yet at its now (flow.waits: new rows on a ripple's way until it
   * reaches their parents): left out of the places until then. Never `/` or a space's row. ((MERGE-2M2c2, the lead's
   * call: cable first) A sensitive one as any other: its red row comes with ⚠ and the files Inspector.) Worked out once a
   * flow step: {set, sig}. */
  hidden() {
    const F = this.m.flow, L = this.m.L;
    // ((CRASH5) The worked-out set let go when nothing waits: hidL kept the layout it was worked out for (often minutes
    // old: rows wait only while a ripple runs), and with it that layout's node tree, its entries and its picture. After a
    // cut (CRASH4: a fresh node tree), a search or held rows (their own tree), that was a second tree: in node +3.2 MB on
    // a 3,000-file picture; in the test Herdr comet's live heap rose 23-44 MiB after a cut and stayed until the copy closed.)
    if (!F?.waiting?.size || L?.mode !== "tree") { this.hid = this.hidL = null; return NO_HIDDEN; }
    if (this.hid && this.hidAt === F.now && this.hidL === L && this.hidN === F.waiting.size) return this.hid;
    const set = new Set(), pin = this.pinned();
    for (const [k, t] of F.waiting) { if (!(t > F.now) || k === pin) continue; const r = L.row?.get?.(k); if (r && !r.space && !r.pinned) set.add(k); }
    // (Nor a folder on the way to a row that shows: a row is never shown without its folders.)
    if (set.size) { const up = new Set(); for (const r of L.rows ?? []) if (!set.has(r.key)) for (let p = r.parent; p != null && !up.has(p); p = L.row?.get?.(p)?.parent ?? null) { up.add(p); set.delete(p); } }
    this.hidAt = F.now; this.hidL = L; this.hidN = F.waiting.size;
    return this.hid = set.size ? { set, sig: [...set].sort().join("\n") } : NO_HIDDEN;
  }
  /** monitor.rowBox(key): the row's box on screen (the map area's px), `/` always (pinned), null when scrolled out (or not
   * shown yet: hidden). ((M5, F2's join) Its `guide`: the x its children's guide line hangs at, as treedraw draws it.) */
  rowBox(key) {
    const P = this.places(), G = this.geo(), b = rowScreen(key, G, P, this.pinned());
    if (b) b.guide = b.x + guideIn(G);
    return b;
  }
  /** The row under point P (the map area's px): its key, else null; hit(P): as the free map's canvas.hit, {el: "row:<key>"}. */
  rowAt(p) { return p ? rowAt(p, this.geo(), this.places(), this.pinned()) : null; }
  hit(p) { const k = this.rowAt(p); return k == null ? null : { el: `row:${k}` }; }
  /** monitor.followTo(key): the least scroll that shows the row (a row in a busy row's pocket: that row), at most once
   * every 0.8 s (a later call kept and tried then: one timer), none while the owner's scroll waits. */
  followTo(key, cx) {
    // ((FIXF-1, item 2) A row not placed yet (its ripple came first): its nearest placed folder, as layout3's target_row
    // (the root never: follow keeps away from it).)
    const P = this.places(), p = P.at.get(key) ?? this.placedAbove(key, P);
    if (!p) return false;
    const host = p.pocket != null ? P.at.get(p.pocket) ?? p : p, G = this.geo();
    const moved = this.scroll.follow(host, G.tree.h, G.rowH, Date.now(), key);
    if (moved) this.scrolled(cx);
    else if (this.scroll.pending != null && !this.scroll.waits && cx?.timer && !this.followWait) {
      this.followWait = true;
      cx.timer.after(Math.max(16, this.scroll.followAt + 800 - Date.now()), cx => { this.followWait = false; const k = this.scroll.due(Date.now()); if (k != null && !this.m.closed) this.followTo(k, cx); });
    }
    if (this.scroll.waits !== this.waitDrawn) this.redraw(cx);
    return moved;
  }
  // ((FIXF-1, item 2) Row KEY's nearest folder placed in P (its layout's parents, else its path's), never the root: null.)
  placedAbove(key, P) {
    const R = this.m.L?.row, pin = this.pinned();
    for (let k = R?.get(key)?.parent ?? null, i = 0; k != null && i < 64; k = R?.get(k)?.parent ?? null, i++) if (k !== pin && P.at.has(k)) return P.at.get(k);
    for (let q = String(key), i = 0; i < 64; i++) {
      const j = q.lastIndexOf("/", q.length - 2);
      if (j <= 0) return null;
      q = q.slice(0, j);
      for (const k of [q, `${q}/`]) if (k !== pin && P.at.has(k)) return P.at.get(k);
    }
    return null;
  }
  // The scroll changed: the map area drawn again (the layer's top glides there), the rows rebuilt when the view has left
  // what was built, the flow's layers (drawn at rowBox's places), the light, what's under the pointer.
  scrolled(cx) {
    const G = this.geo(), s = this.scroll.s, B = this.built;
    const out = !B || s < B.y0 || s + G.tree.h > B.y1;
    const part = this.m.mapPart, key = { key: this.m.pk };
    this.m.map?.set_props(key);
    // ((MOTION) The list's move due: the rows drawn with their meters, so both start their springs in one frame.)
    if (out || this.rowMove.dueNow(Date.now())) part?.world?.set_props(key);
    // ((FRAMES-B2, cut 1) The layer can reach past the rows drawn whole (or the owner's own scroll began): the rows drawn
    // again, as they were if nothing else asked for them since (a keep render: shows()).)
    else if (this.pastFull(s)) { this.keepAsk = true; this.worldRaw?.(key); }
    // (The meters' view every time: its layer's top, the pinned `/`'s shade.)
    part?.meters?.set_props(key);
    part?.tails?.set_props(key); part?.circles?.set_props(key); part?.light?.set_props(key);
    this.rehit(cx);
  }
  redraw(_cx) { this.m.map?.set_props({ key: this.m.pk }); }
  /** The rows the world builds now: those whose slot is within BUILT_VIEWS views of the view ({y0, y1} in the list's px),
   * ((MOTION, item 2) at most BUILT_MOST px above and below: a tall narrow pane built 221 rows for its 74 on screen, 9 of
   * its 11 ms in Herdr's engine), kept to tell when the scroll leaves them. */
  window() {
    // ((FRAMES-B2, cut 1) A keep render: what's built stays as it was (listRows draws its kept rows again).)
    if (this.keepAsked()) return this.built;
    const G = this.geo(), s = this.scroll.s, h = G.tree.h, m = Math.min(BUILT_VIEWS * h, BUILT_MOST);
    this.built = { y0: Math.max(0, s - m), y1: s + h + m };
    return this.built;
  }
  // ---------------------------------------------------------------- ((FRAMES-B2, cut 1) the rows drawn whole
  /** The rows' render's band (main.js listWorld: treedraw.js listRows' UI.shows): {band: the list's px the view can reach
   * until the rows are drawn again (the layer's reach, a view tall, FULL_SPARE rows more each way), or null: every row
   * built drawn whole (while the owner's own scroll goes on, or when the rows' asks can't be told); keep: only a scroll
   * past the band asked for this render (nothing else since the rows' last render)}. Read once a render of the rows. */
  shows(now = Date.now()) {
    const keep = this.keepAsked();
    this.watchWorld();
    this.keepAsk = false; this.asksSeen = this.worldAsks;
    const G = this.geo(), [lo, hi] = this.rowsReach(this.scroll.s, now), m = FULL_SPARE * G.rowH;
    const band = FB2.rows && this.worldRaw && !(now - this.scroll.byHand < ROWS_SETTLE_MS) ? { y0: lo - m, y1: hi + G.tree.h + m } : null;
    this.full = band;
    // ((SHOW-M3) REACH: the list's px the view can reach from now on, the band's even while it's null: a row out of what's
    // built is drawn only while its way can meet it (treedraw.js listRows).)
    return { band, keep, reach: { y0: lo - m, y1: hi + G.tree.h + m } };
  }
  /** Whether only a scroll past what's drawn whole asked for the rows' render now. */
  keepAsked() { return Boolean(this.keepAsk && this.built && this.worldRaw) && this.worldAsks === this.asksSeen; }
  /** Whether the layer, gliding to scroll S, can reach past the band drawn whole (or the owner's own scroll began while
   * one was). */
  pastFull(s, now = Date.now()) {
    const F = this.full;
    if (!F || !FB2.rows) return false;
    const [lo, hi] = this.rowsReach(s, now);
    return lo < F.y0 || hi + this.geo().tree.h > F.y1 || now - this.scroll.byHand < ROWS_SETTLE_MS;
  }
  /** Every ask for the rows' render (their view's set_props) counted, so a keep render knows nothing else asked since the
   * last; worldRaw asks without counting. Not counted (an entity that can't be watched): no band, every row whole. */
  watchWorld() {
    const w = this.m.mapPart?.world;
    if (!w || w === this.worldWatched) return;
    const raw = w.set_props;
    if (typeof raw !== "function") return;
    // ((RELOAD-2Cb) The count in a box the counting set_props holds (worldCounted), read through worldAsks: the entity
    // holds nothing of this List.)
    const asks = { n: 0 };
    this.worldWatched = w; this.worldRaw = null; this.worldCount = asks; this.asksSeen = 0;
    try { w.set_props = worldCounted(raw, w, asks); } catch { return; }
    if (w.set_props !== raw) this.worldRaw = p => raw.call(w, p);
  }
  /** Every ask for the rows' render counted since the entity was watched (watchWorld's box). */
  get worldAsks() { return this.worldCount?.n ?? 0; }
  /** Where the list's layer can be from NOW on while it glides to scroll S: [least, most]. ((SHOW-M3) Its spring modelled
   * (layAim: each new scroll aimed from where the layer is, its speed kept, as Herdr does; one farther than GLIDE_MOST px
   * from there cut): where it can be from now on (layReach), no longer every scroll since it last rested: with Settings ›
   * Show › Busy folders open, follow's scrolls across 100,000 px of rows never let it rest, and that spanned ~34,000 px
   * (~1,650 rows drawn a render). */
  rowsReach(s, now = Date.now()) {
    const T = this.rowsSeen ??= [], M = layAim(T.lay ??= layNew(s, now), s, now), [lo, hi] = layReach(M, now), [lo2, hi2] = layReach(M, now - LAY_LAG);
    // (And where it was LAY_LAG ms ago on the same way: Herdr takes a new scroll at its next frame, not when it's given, so
    // the layer can trail the model by a frame or so.)
    return [Math.min(lo, lo2), Math.max(hi, hi2)];
  }
  /** ((SHOW-M3) Whether layer WHICH ("rows", "grid", "meters": each rides the scroll's spring) is drawn cut in its render
   * now: its first render since the scroll was cut (layAim: a scroll farther than GLIDE_MOST px from where the layer is),
   * drawn at the new scroll at once, with no spring that render (Herdr drops a motion's state then; the next render's
   * spring starts there at rest). The grid's reach starts again there. */
  cutNow(which, now = Date.now()) {
    const M = layAim((this.rowsSeen ??= []).lay ??= layNew(this.scroll.s, now), this.scroll.s, now), d = this.cutDrawn ??= {};
    if ((d[which] ?? 0) === M.cut) return false;
    d[which] = M.cut;
    if (which === "grid") this.gridSeen = [];
    return true;
  }

  // ---------------------------------------------------------------- the pointer (no keys: wheel, hover, click)
  local(e) { const wz = Number(hostSettings()?.zoom) || 1, p = e?.local_position; return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: p.x / wz, y: p.y / wz } : null; }
  // The wheel scrolls the list up and down only (a sideways wheel does nothing); the owner's own scroll: follow waits.
  // (Over a slid-out Inspector the wheel is its own.)
  wheel(e, cx) {
    const at = this.local(e);
    if (at && this.covered(at)) return;
    cx.stop_propagation();
    const d = e?.delta ?? {}, wz = Number(hostSettings()?.zoom) || 1, dy = (Number(d.y) || 0) * WHEEL_PX / wz;
    if (!dy) return;
    const P = this.places();
    // ((R2F-b) Over a busy row's hover list the wheel is its own: back through its older entries (the tree stays put).)
    if (at && pocketAt(at, this.geo(), P, this.pocketS) !== null) { this.pocketBy(dy, cx); return; }
    if (this.scroll.by(dy, Date.now())) this.scrolled(cx);
  }
  /** ((R2F-b) The open hover list scrolled by DY px (a wheel's delta: up is positive), kept within its entries; its view
   * drawn again (its rows and bar glide there natively), what's under the pointer found again. True: it moved.) */
  pocketBy(dy, cx) {
    const most = pocketMost(this.pocketList().length, this.geo()), was = this.pocketS;
    this.pocketS = Math.min(most, Math.max(0, was - (Number(dy) || 0)));
    if (this.pocketS === was) return false;
    this.m.mapPart?.meters?.set_props({ key: this.m.pk });
    if (this.rowMove.dueNow(Date.now())) this.m.mapPart?.world?.set_props({ key: this.m.pk });
    this.rehit(cx);
    return true;
  }
  // A press: where a click lands. ((R2F-b) No drag-to-scroll (the lead's answer in l2-report.md: one gesture, one
  // meaning across the owner's panels; a drag on a row drags it out in RAM's Files and Rift): the list scrolls with the
  // wheel and the trackpad only.)
  down(e, cx) {
    this.m.press?.(cx);
    const at = this.local(e);
    this.pressAt = at && !this.covered(at) ? at : null;
  }
  click(e, cx) {
    const p = this.pressAt;
    if (!p) return;
    cx.stop_propagation();
    if (this.downAt(p, cx)) return;
    // ((R2F-b) A click in a busy row's hover list: nothing (no pick, no clear); the list stays as it is.)
    if (pocketAt(p, this.geo(), this.places(), this.pocketS) !== null) return;
    const key = rowAt(p, this.geo(), this.places(), this.pinned()), r = key == null ? null : this.m.L?.row?.get(key);
    if (!r) { this.m.clear?.(cx); return; }
    // (A folded busy row: a click opens its list in place until a second click.)
    if (r.busy) { this.busyClick(r, cx); return; }
    this.m.pick?.(r, cx, e);
  }
  // The "↓" (while follow waits): follow back.
  downAt(p, cx) {
    const b = this.downBox();
    if (!b || p.x < b.x || p.x > b.x + b.w || p.y < b.y || p.y > b.y + b.h) return false;
    this.scroll.resume();
    const k = this.scroll.pending;
    if (k != null) this.followTo(k, cx); else this.redraw(cx);
    return true;
  }
  downBox() { if (!this.scroll.waits) return null; const T = this.geo().tree; return { x: T.x + T.w / 2 - 14, y: T.y + T.h - 30, w: 28, h: 26 }; }
  // What's over the list: a slid-out Inspector, a strip, the bottom controls (they take the pointer there).
  covered(p) {
    const G = this.geo(), inBox = b => Boolean(b) && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
    for (const s of [G.procs, G.files]) if (inBox(s.box) || inBox(s.strip)) return true;
    return p.y > G.tree.y + G.tree.h;
  }
  move(e, cx) { this.ptr = this.local(e); this.rehit(cx); }
  /** Whether the pointer is over the list's rows (main.js inTreeBox: a gap between two rows holds the tree as a row does):
   * inside the tree's viewport, not under a strip, a slid-out Inspector or the bottom controls, above the last row's end. */
  overRows() {
    const p = this.ptr;
    if (!p || !this.on() || this.covered(p)) return false;
    const G = this.geo(), T = G.tree, P = this.places();
    if (!P.at.size || p.x < T.x || p.x > T.x + T.w || p.y < T.y || p.y > T.y + T.h) return false;
    return p.y <= T.y + P.height - (G.scroll ?? 0);
  }
  left(cx) { this.ptr = null; this.rehit(cx); }
  // ((MOTION, item 4) What's under a still pointer found again at T (one timer: the soonest asked).)
  rehitAt(t, cx) {
    if (!cx?.timer || this.m.closed) return;
    const now = Date.now();
    // ((FIXF-2) A timer well past its time that never ran (its view gone) doesn't hold the next one back.)
    if (this.rehitTask && now > this.rehitTime + REHIT_LOST_MS) this.rehitTask = null;
    if (this.rehitTask) { if (t >= this.rehitTime - 1) return; this.rehitTask.cancel?.(); }
    this.rehitTime = t;
    this.rehitTask = cx.timer.after(Math.max(0, Math.ceil(t - now)), cx => { this.rehitTask = null; if (!this.m.closed && this.ptr) this.rehit(cx); });
  }
  // The row under the pointer: its hover told to the monitor (its words on the hint line, pointing), its light and pill.
  // ((R2F-b) An entry of a busy row's hover list: told as its busy row (the tree holds still, the folder's processes
  // light), with the entry's own words on the hint line and its own pill; moving from entry to entry tells only the new
  // one.)
  rehit(cx) {
    const p = this.ptr, ok = Boolean(p) && !this.covered(p), G = this.geo(), P = this.places();
    const pi = ok ? pocketAt(p, G, P, this.pocketS) : null, key = ok && pi === null ? rowAt(p, G, P, this.pinned()) : null;
    const r = key == null ? null : this.m.L?.row?.get(key) ?? null, E = pi != null && pi >= 0 ? this.pocketList()[pi] ?? null : null;
    const hot = r ?? (E ? this.entryHot(E, pi) : null), was = this.hot, hk = hot ? hot.hk ?? hot.key : null;
    const el = it => it.id ?? `row:${it.key}`;
    // ((FIXF-2, item 55) The same row: the monitor told again when its entry went (a layout without it, GPUI's order), so
    // its words and its pointing come back with its pill.)
    // ((POLISH-2C) Told as the tree's own (main.js hover's OWN): this hit test tells their exits itself.)
    if (hk === (was ? was.hk ?? was.key : null)) { this.hot = hot; if (hot && !(this.m.hovers ?? []).some(h => h.el === el(hot))) this.m.hover?.(hot, 1, true, cx, el(hot), true); return; }
    this.hot = hot;
    if (was && (!hot || el(was) !== el(hot))) this.m.hover?.(was, 1, false, cx, el(was), true);
    if (hot) this.m.hover?.(hot, 1, true, cx, el(hot), true);
    this.busyHover(r, pi !== null, cx);
    this.m.mapPart?.light?.set_props({ key: this.m.pk });
  }
  // ((R2F-b) Entry E (slot I) of the open busy row's list as the pointer names it: its busy row's id (the monitor points at
  // the folder), its own path, process and kind for the hint line and the pill.)
  entryHot(E, i) {
    const host = this.m.L?.row?.get(this.busyOpen) ?? null;
    return { ...E, hk: E.key, slot: i, id: host?.id ?? `row:${this.busyOpen}`, parent: this.busyOpen, kind: E.kind === "dir" ? "dir" : "pocket", canOpen: false, gray: false, folded: 0, group: 0 };
  }
  // A folded busy row under the pointer opens its list (its newest files, in a pocket 12 rows tall under it); off it (and
  // off its list: IN_POCKET), it closes unless a click keeps it. ((R2F-b) The busy row stays folded, its count kept: the
  // tree isn't laid out again, only the list's places.)
  busyHover(r, inPocket, cx) {
    const host = r?.busy ? r.key : inPocket ? this.busyOpen : null;
    if (host === this.busyOpen || this.busyKept) return;
    this.busyOpen = host;
    this.pocketS = 0;
    this.pocketMoved(cx);
  }
  busyClick(r, cx) {
    if (this.busyOpen === r.key && this.busyKept) { this.busyKept = false; this.busyOpen = null; }
    else { this.busyOpen = r.key; this.busyKept = true; }
    this.pocketS = 0;
    this.pocketMoved(cx);
  }
  // ((R2F-b) The pocket opened or closed: the rows placed again (those below it glide down or back up on their springs) and
  // the list's parts drawn again with it.)
  pocketMoved(_cx) {
    this.P = null;
    const key = { key: this.m.pk }, part = this.m.mapPart;
    this.m.map?.set_props(key);
    part?.world?.set_props(key); part?.meters?.set_props(key); part?.tails?.set_props(key); part?.circles?.set_props(key); part?.light?.set_props(key);
  }

  // ---------------------------------------------------------------- the strips: hover slides an Inspector out, a click keeps it
  // Over a strip or its slid-out Inspector (WHICH "procs" | "files"): out; off both a moment (SLIDE_LET_MS), back unless
  // a click keeps it.
  stripHover(which, on, cx) {
    this.hovering[which] = on;
    if (on) { this.slide(which, true, cx); return; }
    if (this.kept[which] || !cx?.timer) { if (!this.kept[which]) this.slide(which, false, cx); return; }
    cx.timer.after(SLIDE_LET_MS, cx => { if (!this.hovering[which] && !this.kept[which]) this.slide(which, false, cx); });
  }
  stripClick(which, cx) {
    cx?.stop_propagation?.();
    this.kept[which] = !this.kept[which];
    this.slide(which, this.kept[which] || this.hovering[which], cx);
  }
  slide(which, open, cx) {
    if (this.open[which] === open) return;
    this.open[which] = open;
    // ((R2F-b) The slot on its edge glides with it: the beams follow.)
    this.geo();
    this.glideNext(cx);
    const key = { key: this.m.pk };
    this.m.over?.set_props(key);
    this.m.insp?.set_props(key);
    if (this.m.filesPart) this.m.filesPart.set_props(key);
    this.m.lines?.set_props(key);
    this.m.hint?.set_props?.(key);
    this.rehit(cx);
  }
  // The Inspector's content box (monitor.panelAt / filesAt in tree mode): the column, or where it slides out to (its
  // content keeps that width while it slides: the container clips it).
  boxOf(which) { const S = this.geo()[which]; return S.column ? S.box : S.overlay; }
  // ((FIX-2Cz, item 5) Whether the process Inspector is drawn 0 px wide: folded into its strip, and SLIDE_SETTLE_MS past the
  // render that folded it (sideEl), so its box has narrowed to nothing on its spring.)
  procsHidden(now = Date.now()) { const S = this.geo().procs; return !S.column && !S.open && !(now - (this.procsOff ?? -Infinity) < SLIDE_SETTLE_MS); }
  // The slot on an Inspector's edge facing the tree (monitor.slotOf): a column's or slid-out Inspector's edge, a strip's
  // inner edge while folded.
  // ((R2F-b) Where it stands now: while the layout glides, on its way (the beams follow the Inspector's edge).)
  slotOf(which) {
    const G = this.drawGeo();
    return G.slots?.[which] ?? slotPoint(G, which);
  }
  // ---------------------------------------------------------------- (R2F-b) a resize glides
  // The divs glide on Herdr's springs by themselves (GLIDE_SPRING, always on: a spring added with the new value would
  // jump); what the flow paints from the geometry (pillars, cables, heads, ripples, sparks, the beams) is drawn from a
  // Glide of the same spring, a frame every GLIDE_FRAME_MS while it moves, one timer at most, none once it lands.
  gliding(now = Date.now()) { return Boolean(this.gl?.moving(now)); }
  /** The geometry as the script paints it now: monitor.geo, or while it glides, on its way there (screen.js Glide.geo). */
  drawGeo(now = Date.now()) { const G = this.geo(); return this.gl && this.gliding(now) ? { ...this.gl.geo(G, now), scroll: G.scroll } : G; }
  /** A row's box as the script paints it now: rowBox, or while the layout glides, at the gliding tree's edge and indent
   * (where the row's own div is on its spring). */
  drawBox(key, now = Date.now()) {
    const b = this.rowBox(key);
    if (!b || !this.gl || !this.gliding(now)) return b;
    const D = this.drawGeo(now), p = this.places().at.get(key), d = p?.depth ?? 0, x = D.tree.x + d * D.indent;
    return { ...b, x, w: Math.max(0, D.tree.x + D.tree.w - x), guide: x + guideIn(D) };
  }
  // ((P4) One timer at most: the rows and their meters drawn again when rowmove.js says (a new row given its fade a
  // render after it was first drawn, a leaving row dropped at its end); none when nothing comes or goes.)
  // ((MOTION) Asked for by every view that draws the rows (main.js listWorld, listMetersNow: a set of places taken there
  // sets the list's move); a sooner need than the timer set (a move due before it) takes its place.)
  moveNext(cx) {
    if (!cx?.timer || this.m.closed) return;
    if (this.rehitWant) { this.rehitWant = false; if (this.ptr) this.rehitAt(Date.now(), cx); }
    const now = Date.now(), ms = this.rowMove.next(now);
    if (ms == null) return;
    if (this.moveTask) { if (now + ms >= this.moveAt - 1) return; this.moveTask.cancel?.(); }
    this.moveAt = now + ms;
    this.moveTask = cx.timer.after(ms, cx => {
      this.moveTask = null;
      if (this.m.closed) return;
      // ((MOTION-b) The list's move, when due, made by the renders this asks for: the rows' and the meters' together.)
      this.rowMove.arm(Date.now());
      const key = { key: this.m.pk }, part = this.m.mapPart;
      // (Their renders ask for the next one: none while the rows aren't drawn.)
      part?.world?.set_props(key); part?.meters?.set_props(key);
    });
  }
  glideNext(cx) {
    if (this.glideWait || !cx?.timer || this.m.closed || !this.gliding()) return;
    this.glideWait = true;
    cx.timer.after(GLIDE_FRAME_MS, cx => { this.glideWait = false; if (!this.m.closed) this.glideStep(cx); });
  }
  // One painted frame: the flow placed from the geometry now (its grown heads riding their cables' tips: the flow's own
  // spring for a head would trail them), its parts and the beams drawn again; landed, at the targets once more and no
  // timer after.
  glideStep(cx) {
    const now = Date.now(), still = !this.gliding(now);
    if (still) this.gl?.land();
    const F = this.m.flow, L = this.m.L;
    if (F && L?.mode === "tree" && typeof this.m.flowG === "function") {
      F.geo(this.m.flowG(), F.now);
      for (const c of F.cables ?? []) { const h = c.head; if (c.grown && h && c.to) Object.assign(h, { x: c.to.x, y: c.to.y, ux: 0, uy: 0, landed: true, at: F.now }); }
      for (const k of L.circles ?? []) { const h = F.heads?.get?.(k.id); if (h) { k.x = h.x; k.y = h.y; } }
    }
    const key = { key: this.m.pk }, part = this.m.mapPart;
    part?.tails?.set_props(key); part?.circles?.set_props(key); this.m.lines?.set_props(key);
    // ((POLISH-2Ch, REV-POLISH-2Ce's Nit 6) And the meters while one steps with its row (treedraw.js listMeters: its render
    // marks it), the landing's frame too, where its run-down starts.)
    if (this.metersStep) { this.metersStep = false; part?.meters?.set_props(key); }
    if (!still) this.glideNext(cx);
  }
  // ---------------------------------------------------------------- drawing
  /** The map area in tree mode (MapPart: main.js drawMap): PART's views placed, BODY a notice when there's no tree. */
  el(L, part, body, cx = null) {
    const G = this.geo(), P = this.places(), s = this.scroll.s, W = G.w, H = G.h, pin = this.pinned();
    // ((R2F-b) A size seen first here (the window's, before the map area's own): its glide's frames from this render.)
    if (cx) this.glideNext(cx);
    // ((P4) And the rows' motion's next render (a new row's fade given, a leaving row's end).)
    if (cx) this.moveNext(cx);
    this.waitDrawn = this.scroll.waits;
    let el = div().id("map-scroll").size_full().relative().overflow_hidden()
      .on_size_change((size, cx) => this.sized(size, cx))
      .on_mouse_down("left", (e, cx) => this.down(e, cx))
      .on_click((e, cx) => this.click(e, cx))
      .on_mouse_move((e, cx) => this.move(e, cx))
      // ((POLISH-2C) Told to the monitor as a part with no words (main.js toldPart): entered again after a key, the parts
      // in it the move didn't tell again were left unseen.)
      .on_hover((on, cx) => { this.m.toldPart?.("map-scroll", on, cx); if (!on) this.left(cx); })
      .on_scroll_wheel((e, cx) => this.wheel(e, cx));
    // ((FIXF-1, item 4) No darker edges under the tree (the free map's, verify #30): the videos' background is even, the
    // edges' gradients drew a lighter band across the tree's middle (VR6 N7).)
    if (W > 0 && H > 0) el = el.child(this.gridLayer(G, s));
    if (L?.mode === "tree" && part?.world) {
      const layer = div().id("list-rows").absolute().left(0).top(-s).when(!this.cutNow("rows"), el => el.spring("top", SCROLL_SPRING)).w(W).h(Math.max(P.height, G.tree.h) + G.tree.h)
        .child(part.world);
      el = el.child(div().id("list-view").absolute().left(0).top(G.tree.y).w(W).h(G.tree.h).overflow_hidden().child(layer));
      // (The meters and the pinned `/` are the meters' view's (metersEl): drawn again with the rows and at every scroll.)
      el = el.child(part.meters ?? div()).child(part.tails ?? div()).child(part.light).child(part.circles);
      const d = this.downBox();
      if (d) el = el.child(glided(div().id("list-down").absolute().left(d.x).top(d.y), G.glides, "left").w(d.w).h(d.h).rounded(d.h / 2).bg(RAISED).border(1).border_color(FRAME_STROKE)
        .flex().items_center().justify_center().text_size(14).text_color(FG).child("\u2193"));
    } else if (body) el = el.child(body);
    return el;
  }
  // The dot grid behind the tree, scrolling with it: a band of Matrix's grid three views tall around the view, in a layer
  // gliding with the rows' (its path kept per size by canvas.js gridEl).
  // ((FRAMES-B1, cut 2) The band's rows drawn only where the view can be while the layer glides (gridReach: band px from
  // the reach's top to its bottom plus a view), as canvas.js gridBandEls cuts them: at rest the view's rows alone.)
  gridLayer(G, s) {
    // ((SHOW-M3) Cut with the rows' layer: at the new scroll at once, its reach from there.)
    const cut = this.cutNow("grid"), gap = 26, h = G.h * 3, top = Math.floor((s - G.h) / gap) * gap, [lo, hi] = this.gridReach(s);
    const g = gridBandEls(G.w, h, G.h, lo - top, hi + G.h - top, Boolean(this.m.motion?.()));
    const band = div().id("list-grid-band").absolute().left(0).top(top).w(G.w).h(h);
    return div().id("list-grid").absolute().left(0).top(-s).when(!cut, el => el.spring("top", SCROLL_SPRING)).w(G.w).h(top + h).child(band.children(g));
  }
  /** ((FRAMES-B1, cut 2) Where the grid's layer can be while it glides to scroll S (drawn now): [least, most] of the
   * scrolls drawn since the spring last rested (a scroll it held GRID_SETTLE_MS before the next came: it was there then).
   * Its spring (SCROLL_SPRING) is critically damped, which keeps it between where it rested and every scroll given since
   * (two first-order lags in a row: it never passes them). Once the newest has held that long, the reach is it alone: the
   * next map draw leaves the rows the glide needed. (No timer of its own: a map draw more moves the rows' own timers.)) */
  gridReach(s, now = Date.now()) {
    const T = this.gridSeen ??= [];
    // (Each scroll drawn: {lo, hi, at: when it was drawn}; past GRID_SEEN_MOST the two oldest one entry, its hull, at the
    // newer's time: what's held is told by the newer of the two.)
    if (!T.length || T[T.length - 1].lo !== s || T[T.length - 1].hi !== s) T.push({ lo: s, hi: s, at: now });
    if (T.length > GRID_SEEN_MOST) { const [a, b] = T.splice(0, 2); T.unshift({ lo: Math.min(a.lo, b.lo), hi: Math.max(a.hi, b.hi), at: b.at }); }
    for (let i = T.length - 2; i > 0; i--) if (T[i + 1].at - T[i].at >= GRID_SETTLE_MS) { T.splice(0, i); break; }
    if (now - T[T.length - 1].at >= GRID_SETTLE_MS) T.splice(0, T.length - 1);
    let lo = Infinity, hi = -Infinity;
    for (const t of T) { lo = Math.min(lo, t.lo); hi = Math.max(hi, t.hi); }
    return [lo, hi];
  }
  /** The meters' view in tree mode (MetersPart: main.js listMetersNow): METERS (treedraw listMeters, in the list's px)
   * in a layer riding the rows' scroll (its top on the same spring, clipped to the tree's viewport), and `/` pinned at
   * the tree's top: drawn here, it takes the pointing part's level and its life (UI: fade, life) as every row does (the
   * meters are drawn again with the rows: a pointing change, a life tick, a picture) and stays put while the list
   * glides (this view is drawn again at every scroll: its few elements). */
  metersEl(meters, ui = {}) {
    const G = this.geo(), s = this.scroll.s, T = G.tree, P = this.places(), pin = this.pinned(), R = pin == null ? null : this.m.L?.row?.get(pin);
    // ((R2F-b) A busy row's hover list in the same layer, over the rows: pocketEl.)
    const pocket = P.pocket ? pocketEl(this.pocketList(), P.pocket, G, this.pocketS, this.tintedRow(this.m.L?.row?.get(P.pocket.key))?.color ?? null, { see: this.m.see?.nodes ?? 0 }) : null;
    const layer = div().id("list-meters").absolute().left(0).top(-s).when(!this.cutNow("meters"), el => el.spring("top", SCROLL_SPRING)).w(G.w).h(Math.max(P.height, T.h) + T.h).child(meters ?? div())
      .when(Boolean(pocket), el => el.child(pocket));
    const kids = [div().id("list-meters-view").absolute().left(0).top(T.y).w(G.w).h(T.h).overflow_hidden().child(layer)];
    if (R) kids.push(this.rootEl(R, G, P, s > 1, ui));
    return div().id("list-over-rows").absolute().left(0).top(0).w(G.w).h(G.h).children(kids);
  }
  // `/`, pinned at the tree's top, over a shade while rows scroll under it: its look the tree's (rowEl), its brightness the
  // pointing part's (UI.fade), its life div's level its life's (life.js lifeOf: a folder's end the last of what's under it).
  rootEl(R, G, P, shaded, ui = {}) {
    const b = this.rowBox(R.key);
    if (!b) return div().id("list-root-none").size(0);
    const z = G.text / U, V = { z, names: true, small: true, springs: false, glide: Boolean(G.glides), see: this.m.see?.nodes ?? 0, list: true };
    // ((MOD-2C4d, the review of mod-2c-truth's issue 10) While its light waits for its ripple (UI.waits: a `/` lit by its own
    // touch), drawn as it was last drawn (UI.was), as every row is: it lit at the take, ahead of the folders touched first.)
    const wait = Boolean(ui.waits?.(R.key));
    if (!wait) ui.was?.set(R.key, { color: R.color, did: R.did, gone: R.gone, kinds: R.kinds ?? null, self: R.self === true, sens: R.sens === true, sensIn: R.sensIn === true, by: R.by ?? null });
    const at = { ...(wait ? asBefore(R, ui.was) : R), x: 0, y: 0, w: b.w / z, h: b.h / z, cut: undefined, bold: true };
    // ((P2, item 2) `/` plain and bright: never dimmed by its life (treedraw.js listLife).)
    const row = listRowEl(at, null, V, R.id != null && R.id === this.m.sel, ui.fade ?? null, listLife(R, ui.life ?? null));
    let el = glided(div().id("list-root").absolute().left(b.x).top(b.y).w(b.w).h(b.h), G.glides, "left", "width");
    if (shaded) el = el.child(div().absolute().left(-4).top(-(G.rowH - G.boxH) / 2 - 2).w(b.w + 8).h(G.rowH + 2).bg(alpha(BG, 0.92)));
    return row ? el.child(row) : el;
  }
  sized(size, cx) {
    const wz = Number(hostSettings()?.zoom) || 1, w = Number(size?.width) / wz, h = Number(size?.height) / wz;
    if (!(w > 0 && h > 0) || (Math.abs(w - this.w) < 0.5 && Math.abs(h - this.h) < 0.5)) return;
    this.w = w; this.h = h;
    this.changed(cx);
  }
  // The geo changed (a size, the text size): everything placed again; the parts drawn at the new places.
  changed(cx) {
    const was = this.gkDrawn, G = this.geo(), k = geoKey(G);
    this.places();
    if (was === k) return;
    this.gkDrawn = k;
    // ((R2F-b) What the script paints from the geometry glides there with the divs' springs (geo() set its targets).)
    this.glideNext(cx);
    const key = { key: this.m.pk }, part = this.m.mapPart;
    this.m.map?.set_props(key);
    part?.world?.set_props(key); part?.meters?.set_props(key); part?.tails?.set_props(key); part?.circles?.set_props(key); part?.light?.set_props(key);
    this.m.over?.set_props(key); this.m.insp?.set_props(key); this.m.filesPart?.set_props(key); this.m.nest?.set_props(key); this.m.lines?.set_props(key);
    // (The hint line's ways name the strips below wide.)
    this.m.hint?.set_props?.(key);
    this.rehit(cx);
  }
  setText(d, cx) {
    cx?.stop_propagation?.();
    const t = this.text(), n = textStep(t, d);
    if (n === t) return;
    setShared(TEXT_KEY + this.form(), n);
    this.changed(cx);
    this.m.showHint?.(true);
  }

  /** The hover light and pill (LightPart). */
  // ((FIX-2Cy3, item 5) Its pill names the row as drawn (main.js rowDrawn: a group's ×N as its row says it).)
  lightEl() {
    const h = this.hot, b = !h ? null : h.slot != null ? this.entryBox(h.slot) : this.rowBox(h.key), r = h && h.slot == null ? this.m.rowDrawn?.(h) ?? h : h;
    return listLightEl(r && r.slot == null ? this.tintedRow(r) : r, b, this.geo()) ?? div().id("map-lit-none").absolute().left(0).top(0).size(0);
  }
  /** ((FIX-2Cw5, item 1) Tree row R as its rows draw it now: a folder whose newest light came after its layout in that light's
   * toucher's colour (treedraw.js tintOf), as its hover pill's frame and its hover list's. */
  tintedRow(r) {
    const L = this.m.L, tn = r?.kind === "dir" && L?.mode === "tree" ? tintOf({ now: this.m.now(), tints: this.m.litTints?.(L) ?? null }, r) : null;
    return tn ? tinted({ ...r }, tn) : r;
  }
  /** Over the map (OverPart: main.js drawOver in tree mode): each Inspector at its box (a column; slid out of its strip:
   * its left and width gliding, 84% opaque with Tint's wash), its slot, and the strips. INSP and FILES: the Inspectors'
   * views; LIT(which): a slot's brightness. */
  overEl(insp, files, lit = () => 1, moment = null) {
    const G = this.geo(), kids = [];
    kids.push(this.sideEl("procs", "comet-insp", insp, G, lit));
    // ((M5) H2's moment column at the files Inspector's left edge, under it: it slides out from behind it (momentEdge).)
    if (moment) { const e = this.momentEdge(G); kids.push(glided(div().id("comet-moment-at").absolute().left(e.x).top(e.y), G.glides, "left").w(0).h(e.h).child(moment)); }
    kids.push(this.sideEl("files", "comet-files", files, G, lit));
    for (const which of ["procs", "files"]) if (G[which].strip) kids.push(this.stripEl(which, G));
    for (const which of ["procs", "files"]) if (G[which].strip) kids.push(this.stripSlotEl(which, G, lit));
    return div().id("comet-over").absolute().left(0).top(0).size_full().children(kids);
  }
  /** ((M5) Where H2's moment column comes out: the files Inspector's left edge (its column, or its panel slid out, else its
   * strip) and its top and height; the room it may take: at least halves.js's MOMENT_LEAST_PX (220 px in the list's own px),
   * at most half the tree's width (the lead,
   * h2-report question 3: over the second pillar and the rows' right ends, never moving the tree). */
  momentEdge(G = this.geo()) {
    const S = G.files, b = S.column ? S.box : S.open ? S.overlay : S.strip;
    return { x: b.x, y: b.y, h: b.h, most: Math.max(0, G.tree.w / 2) };
  }
  sideEl(which, id, view, G, lit) {
    const S = G[which], slot = which === "procs" ? "insp-slot" : "files-slot";
    // ((FIX-2Cz, item 5) The render that folds the process Inspector into its strip (slid back, or comet narrowed under 900
    // px): its box narrows on its spring from here, its rows still drawn in it (procsHidden).)
    if (which === "procs") { const on = Boolean(S.column || S.open); if (this.procsOn && !on) this.procsOff = Date.now(); this.procsOn = on; }
    if (S.column) {
      // ((R2F-b) Its place and size glide on a resize (as a strip's slide-out does); its content clipped to it on the way,
      // its slot riding the edge facing the tree.)
      const b = S.box, edge = which === "procs" ? div().absolute().right(0).top(0).w(0).h_full() : div().absolute().left(0).top(0).w(0).h_full();
      return glided(div().id(id).absolute().left(b.x).top(b.y).w(b.w).h(b.h), G.glides, "left", "width", "height")
        .child(div().absolute().left(0).top(0).size_full().overflow_hidden().child(view ?? div())).child(edge.child(slotEl(slot, 0, b.h / 2, lit(which))));
    }
    // (Folded: nothing but its strip; slid out: from the strip's inner edge over the tree, gliding.)
    const o = S.overlay, open = S.open, x = which === "procs" ? o.x : open ? o.x : o.x + o.w, w = open ? o.w : 0;
    const inner = div().absolute().top(0).left(which === "procs" ? 0 : w - o.w).spring("left", SLIDE_SPRING).w(o.w).h(o.h)
      .child(div().absolute().left(0).top(0).size_full().rounded(10 * U).bg(alpha(HEADER_BG, 1 - OVERLAY_SEE)))
      .child(div().absolute().left(0).top(0).size_full().rounded(10 * U).bg(OVERLAY_WASH))
      .child(view ?? div());
    let el = div().id(id).absolute().left(x).top(o.y).w(w).h(o.h).spring("left", SLIDE_SPRING).spring("width", SLIDE_SPRING).overflow_hidden()
      .on_hover((on, cx) => { this.m.toldPart?.(id, on, cx); this.stripHover(which, on, cx); }).child(inner);
    // ((P3) No slot on the slid-out panel: its strip keeps it (stripSlotEl).)
    return el;
  }
  // ((P3) A strip's slot at its inner edge, folded or slid out (videos 35 at 4 and 11 s, 36 at 5.5 s), over the strip and
  // the panel's edge, gliding with the strip on a resize; LIT(which): its brightness.)
  stripSlotEl(which, G, lit) {
    const b = G[which].strip, x = which === "procs" ? b.x + b.w : b.x;
    return glided(div().id(`list-slot:${which}`).absolute().left(x).top(b.y).w(0).h(b.h), G.glides, "left", "height")
      .child(slotEl(which === "procs" ? "insp-slot" : "files-slot", 0, b.h / 2, lit(which)));
  }
  // A strip: the process strip's head icon, its count and one dot per live process in its colour, newest at the top; the
  // files strip's file icon, its count and the kind chips (monitor.stripChips: C2's chips, the top bar's, stacked;
  // a plain stand-in until it's there). Hover slides its Inspector out, a click keeps it out until a second click.
  stripEl(which, G) {
    const b = G[which].strip, open = G[which].open, kept = this.kept[which], cxm = b.w / 2;
    const kids = [];
    if (which === "procs") {
      const live = this.liveProcs();
      kids.push(stripHeadEl(cxm, STRIP_HEAD_Y));
      kids.push(div().absolute().left(0).top(29).w(b.w).flex().justify_center().text_size(13).text_color(MUTED).child(compact(live.length)));
      kids.push(div().absolute().left(8).top(52).w(b.w - 16).h(1).bg(HEADER_LINE));
      live.slice(0, Math.max(0, Math.floor((b.h - DOT_TOP) / DOT_STEP))).forEach((p, i) => {
        const c = procColor(p), y = DOT_TOP + i * DOT_STEP;
        kids.push(div().id(`strip-dot:${p.id}`).absolute().left(cxm - HALO_R).top(y - HALO_R).size(2 * HALO_R).rounded(HALO_R).bg(alpha(c, 0.14))
          .child(div().absolute().left(HALO_R - DOT_R).top(HALO_R - DOT_R).size(2 * DOT_R).rounded(DOT_R).bg(c)));
      });
    } else {
      // ((FIX-2Cy4, item 4; REV-FIX-2Cy3's Medium 8) A row hanging on a gray tree row not counted (files.js stripN), as the
      // chips count: with Dead boxes gray the strip said 60 beside the write chip's 10 once 50 of 60 ran out.)
      const n = stripN(this.m.F);
      // ((MERGE-2M2i) The count drawn, for the monitor's filesShown: the strip told again when the rows' count is another.)
      this.m.stripDrew = n;
      // ((P1) As the videos (35 at 16 s, 36 at 5.5 s; real_view3 files_strip): the file icon 10 px down, the live files'
      // count centred 40 px down, the chips' boxes from 58 px, no line between.)
      kids.push(svg(ICONS.file ?? "mods/comet/icons/file.svg").absolute().left(cxm - 7.5).top(10).size(15).text_color(MUTED));
      // ((R2F-c) With comet-core's budget's badge under it when touched files were left out: files.js stripCount.)
      // ((TRACK-2Cb) Neither the budget's badge nor the held-back mark while the view is narrowed to a target (main.js
      // narrowed): both count the whole space.)
      const whole = !this.m.narrowed?.();
      kids.push(...stripCount(n, whole ? leftOf(this.m.pic) : null, b.w, 32, (it, on, cx) => this.m.hover?.(it, 3, on, cx, it.id)));
      // ((SHOW-M, show-contract.md §5) The held-back mark while something is held back: beside the file icon at the strip's
      // top (the count and the budget's badge under it, and the chips from 58 px, keep their places).)
      if (whole && heldBackOf(this.m.pic)) kids.push(div().absolute().left(cxm + 8.5).top(9).child(heldEl("list-held", 9, (on, cx) => this.m.hover?.({ id: "list-held", kind: "files-held" }, 3, on, cx, "list-held"), cx => this.m.act?.showHeld?.(cx))));
      const chips = typeof this.m.stripChips === "function" ? this.m.stripChips({ stacked: true, w: b.w - 8 }) : this.chipsStandIn(b);
      if (chips) kids.push(div().absolute().left(4).top(58).w(b.w - 8).child(chips));
    }
    return glided(div().id(`list-strip:${which}`).absolute().left(b.x).top(b.y).w(b.w).h(b.h), G.glides, "left", "height").rounded(10 * U).bg(HEADER_BG).border(1.5)
      .border_color(open || kept ? MUTED : FRAME_STROKE)
      // ((POLISH-2C) And told as a part with no words (main.js toldPart), as its slid-out panel.)
      .on_hover((on, cx) => { this.m.toldPart?.(`list-strip:${which}`, on, cx); this.stripHover(which, on, cx); })
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => this.stripClick(which, cx)).children(kids);
  }
  // The process strip's dots: the live processes (running), the newest at the top. ((TRACK-2C) A narrowed view's: its
  // target's alone, the drawn layout's lens's processes (lens.js narrowLens).)
  liveProcs() {
    const P = this.m.L?.lens?.procs instanceof Set ? this.m.L.lens.procs : null;
    const procs = (this.m.pic?.procs ?? []).filter(p => p && p.running && !p.outside && (P === null || P.has(p.id)));
    return procs.sort((a, b) => (Number(b.started) || 0) - (Number(a.started) || 0));
  }
  // Until the top bar's part gives its chips: each kind's icon over its count, in its colour, gray at 0.
  chipsStandIn(b) {
    const c = this.m.counts?.() ?? {}, kinds = [["read", DID_ICON.read], ["write", DID_ICON.write], ["new", DID_ICON.new], ["gone", ICONS.close], ["alert", ICONS.alert]];
    return div().flex().flex_col().gap(8).children(kinds.map(([k, ic]) => {
      const n = Number(c[k === "gone" ? "gone" : k] ?? 0) || 0, col = n ? KIND_COLOR[k] : DIM;
      return div().id(`strip-kind:${k}`).w(b.w - 8).h(34).rounded(8).bg(RAISED).border(1).border_color(n ? alpha(col, 0.6) : FRAME_STROKE)
        .flex().flex_col().items_center().justify_center().child(svg(ic).size(12).text_color(col))
        .child(div().text_size(10).text_color(col).child(compact(n)));
    }));
  }

  /** The bottom controls (NestPart: main.js drawNest in tree mode): the group at the tree's bottom left (LEFT: the other
   * parts' elements, the Row life stepper and the 🧹: monitor.ctlLeft()), the text size control at its bottom right. */
  ctlEl(left = []) {
    const G = this.geo(), C = G.ctl, t = this.text(), act = this.m.act;
    // ((POLISH-2C) Each part one deeper than the part around it: GPUI tells the − or + before the control around it (its
    // hover listeners run child first), and of two entries as deep the later one speaks (main.js topHover), so at the same
    // depth the control's words stood over its buttons'.)
    const hov = (id, it, depth = 2) => (on, cx) => this.m.hover?.(it, depth, on, cx, id);
    // ((P1) As the videos draw it (35 at 1.5 s: "Aa  − 100% +" in a 150 x 28 box, 8 px round, 13 px in MUTED; chrome.js).)
    const btn = (id, label, d, off) => div().id(id).w(22).h(22).rounded(6).flex().items_center().justify_center().text_size(CTL_TEXT)
      .text_color(off ? alpha(DIM, 0.6) : MUTED).hover(st => st.bg(alpha(FG, 0.06))).on_hover(hov(id, { kind: "list-text", part: id, t }, 3))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.setText(d, cx)).child(label);
    // ((R2F-b) At the tree's bottom right, its place gliding on a resize: placed from the left, its width its parts'.)
    const tw = TEXT_CTL_W, th = CTL_BOX_H;
    const text = glided(div().id("list-text").absolute().left(Math.max(0, C.x + C.w - tw)).top(C.y + (C.h - th) / 2), G.glides, "left").w(tw).h(th).px(10).gap(4).flex().items_center().justify_center()
      .rounded(CTL_R).bg(see(HEADER_BG, this.m.see?.panels ?? 0)).border(1.3).border_color(FRAME_STROKE)
      .on_hover(hov("list-text", { kind: "list-text", part: "list-text", t }))
      .children([div().id("list-text-aa").mr(6).text_size(CTL_TEXT).text_color(MUTED).child("Aa"), btn("list-text-less", "\u2212", -1, t <= TEXT_LEAST),
        div().id("list-text-value").w(textW("160%", CTL_TEXT) + 6).flex().justify_center().text_size(CTL_TEXT).text_color(MUTED).child(textLabel(t)), btn("list-text-more", "+", 1, t >= TEXT_MOST)]);
    const group = glided(div().id("list-ctl-left").absolute().left(C.x).top(C.y), G.glides, "left").h(C.h).gap(8).flex().items_center().children(left.filter(Boolean));
    return div().id("list-ctl").absolute().left(0).top(0).size_full().child(group).child(text);
  }
  /** The hint line's words for the list's own parts (main.js hintOf: kinds starting "list-"). */
  hint(it) {
    if (it.kind === "list-text") {
      const at = textLabel(this.text());
      if (it.part === "list-text-less") return { text: `Text size ${at} \u00b7 rows and names smaller (80% at the least)`, click: "smaller" };
      if (it.part === "list-text-more") return { text: `Text size ${at} \u00b7 rows and names bigger (160% at the most)`, click: "bigger" };
      return { text: `Text size ${at}: the tree's rows and names, kept for comet's ${this.form() === "pane" ? "panes" : "own layout"}`, click: null };
    }
    if (it.kind === "list-strip") return it.which === "procs"
      ? { text: `Comets: ${it.n} running \u00b7 hover: the process Inspector slides out over the tree`, click: this.kept.procs ? "let it slide back" : "keep it out" }
      : { text: `Files: ${it.n} on the tree \u00b7 hover: the files Inspector slides out over the tree`, click: this.kept.files ? "let it slide back" : "keep it out" };
    if (it.kind === "list-down") return { text: "Follow waits while you scroll", click: "follow again" };
    return null;
  }
}
