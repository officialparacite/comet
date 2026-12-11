// The tree map's drawing (part FT, contract.md Dec 11 2026 "the flow redesign"): the rows of tree.js's layout as the
// canvas's world (a frame with a faint fill in its toucher's colour, the chevron on a folder, its folder or file icon,
// the name cut to its row, the kind icon at the right end, the +N badge, root names bold, the guides), and the rows'
// meters as their own content (as draw.js metersContent: a view of its own, their widths gliding natively). Each row
// is one box at its place with its parts inside it, so a row glides to a new place on a native `top` spring keyed by
// its stable id (its key); its meter rides the same spring. Matrix's dot grid stays the canvas's. Only building here:
// every place and size was worked out with the layout (tree.js), and only the rows in the view's region are built.
import { div, svg } from "gpui-kit";
import {
  CARD_BG, CARD_STROKE, TILE_BG, FG, MUTED, DIM, RED, SENS_BG, SENS_TEXT, DID_ICON, ICON as ICONS, U, fit, mix, textW, see,
  DEAD_CARD, DEAD_CARD_LINE, DEAD_NAME, DEAD_LINE,
} from "./look.js";
import { shown } from "./words.js";
import { AT_100, METER_H, METER_LEAST, METER_SPRING, PX_EPSILON } from "./draw.js";
import { ROW_PAD, CHEV_W, ICON, ICON_GAP, NAME_SIZE, KIND_W, BADGE_W } from "./tree.js";
import { lifeOf, lifeEl } from "./life.js";
import { POINT_FADE } from "./point.js";

// The rows' own icons (24-unit SVGs, tinted with the text colour).
export const TREE_ICON = { folder: "mods/comet/icons/folder.svg", file: "mods/comet/icons/file.svg" };
// How a row moves to a new place: a native spring on its top (no overshoot), as quick as the reference's glide, settling
// at half a pixel ((M1) draw.js PX_EPSILON).
export const ROW_SPRING = Object.freeze({ response: 360, damping: 1, epsilon: PX_EPSILON });
// The guides: thin, straight, dim (no dots, never ports).
export const GUIDE_W = 1.2, GUIDE_COLOR = DEAD_LINE;
// A row's frame and fill: its toucher's colour at these strengths (a faint fill, a clear frame).
export const FILL_MIX = 0.1, FRAME_MIX = 0.75;
// A meter's middle, above the row's bottom edge.
export const ROW_METER = 4 * U;
const line = (w, V) => Math.max(1, w * V.z);
const inR = (V, x, y, w, h) => { const r = V.region; return !r || (x + w >= r.x0 && x <= r.x1 && y + h >= r.y0 && y <= r.y1); };
// The fewest letters a name shows in its row: fewer, it shows only in the hover pill.
const LEAST = 3;

/** A row's colours: its frame, fill, name, icons. Gray rows in Dead boxes' gray, sensitive ones red, untouched or
 * plain ones the cards' own. */
export function rowColors(r) {
  if (r.sens) return { frame: RED, fill: SENS_BG, name: SENS_TEXT, icon: RED };
  if (r.gray) return { frame: DEAD_CARD_LINE, fill: DEAD_CARD, name: DEAD_NAME, icon: DEAD_NAME };
  if (!r.color) return { frame: CARD_STROKE, fill: CARD_BG, name: MUTED, icon: DIM };
  return { frame: mix(CARD_STROKE, r.color, FRAME_MIX), fill: mix(TILE_BG, r.color, FILL_MIX), name: FG, icon: r.color };
}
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
  const text = shown(slashed(r)) + (r.group ? ` \u00d7${r.group}` : "");
  r.cut = room < textW("abc", NAME_SIZE) ? null : fit(text, NAME_SIZE, room);
  if (r.cut !== null && r.cut !== text && [...r.cut].length < LEAST) r.cut = null;
  return r.cut;
}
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
// it was last drawn (UI.was: key -> {color, did, gone}), plain when it wasn't; its colour and kind icon come with the
// pulse (contract: "the row flashes and lights ... when the pulse arrives"). A sensitive row never waits.
const asBefore = (r, was) => { const b = was?.get(r.key); return { ...r, color: b?.color ?? null, did: b?.did ?? null, gone: b?.gone ?? null }; };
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
    const wait = !r.sens && Boolean(ui.waits?.(r.key));
    if (!wait) ui.was?.set(r.key, { color: r.color, did: r.did, gone: r.gone });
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
function rowEl(r, above, V, picked, fade = null, life = { level: 1, ms: 0, dying: null }) {
  const z = V.z, c = rowColors(r), h = r.h * z, w = r.w * z;
  let el = div().id(r.id).absolute().left(r.x * z).top(r.y * z).w(w).h(h);
  // ((M1) The pointing part's hook: the row's brightness (a div's opacity; 1 when absent).) ((PT) Given, always drawn with
  // it and its native fade (point.js POINT_FADE), 1 while nothing's pointed at: a change of it eases (Herdr fades only a
  // div that had its opacity and fade in the draw before).) ((M3) On the row's own div; LF's life level on its life div
  // inside it: the two multiply.)
  if (typeof fade === "function") el = el.opacity(Math.max(0, Math.min(1, fade("row", r.key)))).transition("opacity", POINT_FADE);
  if (V.springs) el = el.spring("top", ROW_SPRING);
  const guides = above !== null && V.small ? guideEls(r, above, V) : [], parts = [];
  if (V.names) {
    const s = ICON * z, mid = h / 2;
    // ((CUR) A group row's too once tree.js lets it open (its canOpen): its folders listed under it.)
    if (r.kind === "dir" && r.canOpen !== false && !r.engine)
      parts.push(svg(r.open ? ICONS.down : ICONS.chevron).absolute().left(ROW_PAD * z).top(mid - 6 * U * z).size(12 * U * z).text_color(c.icon === RED ? RED : MUTED));
    parts.push(svg(r.kind === "dir" ? TREE_ICON.folder : TREE_ICON.file).absolute().left((ROW_PAD + CHEV_W) * z).top(mid - s / 2).size(s).text_color(c.icon));
    const name = rowName(r);
    if (name !== null) {
      let t = div().absolute().left(NAME_X * z).top(mid - NAME_SIZE * z * 0.65).whitespace_nowrap().text_size(NAME_SIZE * z)
        .font_weight(r.bold ? 700 : 500).text_color(c.name).child(name);
      if (r.gone) t = t.line_through();
      parts.push(t);
    }
    const k = kindIcon(r);
    if (k) parts.push(svg(k).absolute().left(w - (ROW_PAD + KIND_W / 2 + 7 * U) * z).top(mid - 7 * U * z).size(14 * U * z).text_color(c.icon));
    if (r.folded > 0 && V.small) {
      const label = `+${r.folded}`, bw = textW(label, 11 * U) + 10 * U;
      parts.push(div().absolute().left(w - (ROW_PAD + KIND_W + 4 * U + bw) * z).top(mid - 8 * U * z).w(bw * z).h(16 * U * z).rounded(8 * U * z)
        .bg(see(r.gray ? DEAD_CARD : CARD_BG, V.see)).border(line(1, V)).border_color(c.frame).flex().items_center().justify_center()
        .text_size(11 * U * z).text_color(r.gray ? DEAD_NAME : MUTED).child(label));
    }
  }
  const look = box => { const b = box.rounded(6 * U * z).bg(see(c.fill, V.see)).border(line(r.sens ? 1.6 : picked ? 1.8 : 1.2, V)).border_color(picked ? FG : c.frame); return parts.length ? b.children(parts) : b; };
  return el.children([...guides, lifeEl(r.key, life, w, h, look)]);
}

/** The rows' meters (their own content over the rows: main.js MetersPart) at view UI.view: each touched row's along
 * its bottom, by its goal (the ticks it will have a second on), gliding natively; it rides its row's top spring. (LF) Its
 * colour in a life div of its own (UI.life: lifeOf's U for this layer), dimming and dying with its row. */
export function treeMetersContent(L, ui = {}) {
  const V = ui.view ?? AT_100, z = V.z, kids = [], lu = ui.life ? { ...ui.life, waits: ui.waits } : null;
  if (V.meters) for (const r of L.rows) {
    if (!(r.meter > 0) || r.gray || !inR(V, r.x, r.y, r.w, r.h)) continue;
    // ((M1) Fed when its pulse arrives: while it waits, as it was last drawn (UI.was: id -> {goal, color}), none before.)
    const wait = !r.sens && Boolean(ui.waits?.(r.key)), b = wait ? ui.was?.get(r.id) : null, goal = wait ? b?.goal ?? 0 : r.goal ?? r.meter;
    if (!wait) ui.was?.set(r.id, { goal, color: r.color });
    if (!(goal > 0) && wait) continue;
    const color = r.sens ? RED : (wait ? b?.color : r.color) ?? MUTED, x = r.x + ROW_PAD, mw = r.w - 2 * ROW_PAD, hh = Math.max(METER_LEAST, METER_H * 0.7 * z);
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
export const fullName = r => r.group ? `${slashed(r)} \u00d7${r.group}` : r.depth === 0 ? slashed(r) : shown(String(r.path ?? r.name).split("/").pop()) + (r.kind === "dir" ? "/" : "");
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
