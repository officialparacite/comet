// (H2, round 2: contract.md "Dec 11 2026, round 2" History and Hovering, round 2b's Inspector halves and Pointing; the
// spec's videos 24-26, 31, 35) Each Inspector split by a plain thin line fixed in its middle, as CATALYST's side column
// (RAM's halves.js): live entries grow down from the top half, history grows up from the bottom of the other (the oldest
// at the bottom, the newest on top, right under the line once it's full), each half scrolling on its own, windowed (only
// the rows near the view are built); ((FIX) fixed in the middle in the columns and the slide-outs alike, as the owner
// decided in the design questions: the lead's corrected bullet, Dec 12 ~04:30, reverting P3's halfRide and P3b's
// halfFit); history rows dimmed, reading "42 s ago"; the history's count small at the line's right end. The moment
// column: a process entry under the pointer lists exactly that process's files at that moment (kinds, counts, when),
// sliding out from behind the files Inspector's left edge. The 🧹: one click clears both Inspectors' history and the
// tree's gray rows. Cues here, words on the hint line (main.js). Pure builders.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { U, FG, MUTED, DIM, RED, FRAME_BG, FRAME_STROKE, CARD_BG, RAISED, ICON, alpha, mix, see, num, fit, textW, libOf } from "./look.js";
import { INSP_NAME, INSP_SMALL, INSP_ICON, KIND_ICON, procCols, PROC_TIME_W, PROC_FILE_W } from "./draw.js";
// ((R2F-a) The slide's live look: a kind's icon.)
import { DID_ICON } from "./look.js";
import { POINT_FADE } from "./point.js";
// ((SHOW-M5) The chips' dimming of the programs they leave out.)
import { lensFade } from "./lens.js";
import { agoOf, HIST_PROCS, HIST_FILES, HIST_TOTAL } from "./history.js";
import { CTL_BOX_H, CTL_R, CLEAR_W, CLEAR_W_PANE } from "./chrome.js";

// The line's room (the line at its middle), its inset; a row's height and step (both Inspectors': 26 + 2 px); the rows
// built past each edge of a half's view; history rows' strength (names, then times).
// ((P3) A row's pitch is the videos' 28 px (real_view3 proc_list and file_list: `* 28`, a 26 px hover band; real-wide at
// 17.6 s fits 15 history rows where 32.5 px fit 12), in the videos' own px as L2's list (no U).)
export const LINE_H = 12 * U, LINE_IN = 8 * U, HALF_ROW = 26, HALF_GAP = 2, HALF_STEP = HALF_ROW + HALF_GAP, HALF_SPARE = 3;
export const HIST_NAME = 0.5, HIST_TIME = 0.85;
// The moment column: its width at most, its rows shown before it scrolls, its head; how it slides (a spring on its left).
export const MOMENT_W = 360 * U, MOMENT_LEAST = 220 * U, MOMENT_ROWS = 16, MOMENT_HEAD = 34 * U, MOMENT_PAD = 10 * U;
// ((R2F-a) On L2's screen (screen.js: the videos' own px, no U: 26 px rows, 44 px strips) the lead's "at least 220 px"
// is 220 of them (MOMENT_LEAST, 220 U, was 275 there: over half the tree at 700 px).)
export const MOMENT_LEAST_PX = 220;
// ((R2F-a) Its gap to the files Inspector's left edge: 8 U from a column (glass pillars, video 25); from a strip, whose
// second pillar is a 6 px line 6 px from it (screen.js), 4 px, so the column covers that line instead of leaving a sliver
// of it between the two.)
export const MOMENT_GAP = 8 * U, MOMENT_GAP_STRIP = 4;
export const SLIDE = Object.freeze({ response: 250, damping: 1, epsilon: 0.5 });
export const MOMENT_FADE = Object.freeze({ duration: 180, easing: "ease-out" });

// ((SHOW-M, show-contract.md §5) History's caps keep their count: one gray row at a history half's oldest end (its bottom),
// "+N older let go (History keeps ...)", N what the caps let go in the view's spaces since their history was last cleared
// (history.js lost). LOST_ID: its rows' key (no process id or path is one). ((SHOW-M2, the review's finding 6) Its words
// name the three caps: in a build the paths' cap in all (a process weighs its files) usually lets rows go first.)
export const LOST_ID = "\u0000lost";
export const lostWords = n => `+${num(n)} older let go (History keeps ${num(HIST_PROCS)} processes, ${num(HIST_FILES)} files and ${num(HIST_TOTAL)} paths in all)`;
/** The history list ROWS (newest first) with its lost row at the end when N > 0 ({lost: N, id, path: LOST_ID}). */
// (Its times the oldest of all, so the list stays newest first with it at the end.)
export const withLost = (rows, n) => n > 0 ? [...rows, { lost: n, id: LOST_ID, path: LOST_ID, last: -Infinity, ended: -Infinity, moved: -Infinity }] : rows;
/** The lost row drawn: gray words, ID its part's id, INNER the row's room. */
export function lostRow(h, id, inner) {
  return h_flex().id(id).h(HALF_ROW).flex_none().w_full().items_center().px(6 * U)
    .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_SMALL).text_color(DIM).child(fit(lostWords(h.lost), INSP_SMALL, Math.max(40 * U, inner - 12 * U))));
}
/** A list of BOX px split in halves (ON: history on): {live, hist} heights, the line between (LINE_H); off: live only.
 * ((FIX) The line fixed in the middle whatever the rows' counts, columns and slide-outs alike.) */
export function halfSizes(box, on) {
  const b = Math.max(0, Math.floor(Number(box) || 0));
  if (!on) return { live: b, hist: 0, line: 0 };
  const live = Math.max(HALF_ROW, Math.floor((b - LINE_H) / 2));
  return { live, hist: Math.max(HALF_ROW, b - LINE_H - live), line: LINE_H };
}
/** A half's window for N rows H px tall scrolled TOP px (BOTTOM: its rows sit at its bottom while they don't fill it):
 * {h, top, pad (px above the first row), from, to} (rows built [from, to)). */
export function halfWindow(n, h, top, bottom = false) {
  const total = n > 0 ? n * HALF_STEP - HALF_GAP : 0, most = Math.max(0, total - h), t = Math.max(0, Math.min(most, Number.isFinite(top) ? top : 0));
  return { h, top: t, pad: bottom ? Math.max(0, h - total) : 0, from: Math.max(0, Math.floor(t / HALF_STEP) - HALF_SPARE), to: Math.min(n, Math.ceil((t + h) / HALF_STEP) + HALF_SPARE) };
}
/** The scroll kept by the row at a half's top (KEY(row)) and how far into it, so rows coming in above don't move what's in
 * view; at the very top it stays at the top (the newest show). halfTopOf: that scroll on ROWS now. */
export function halfAnchor(rows, top, scope, key) {
  const i = Math.min(rows.length - 1, Math.floor(top / HALF_STEP));
  return { scope, top, k: i >= 0 ? key(rows[i]) : null, off: i >= 0 ? top - i * HALF_STEP : 0 };
}
export function halfTopOf(rows, a, scope, key) {
  if (!a || a.scope !== scope || !(a.top > 0)) return 0;
  const j = a.k === null ? -1 : rows.findIndex(r => key(r) === a.k);
  return j >= 0 ? j * HALF_STEP + a.off : a.top;
}
/** The line between the halves (ID), W px wide, the history's count N at its right end (none at 0). */
export const halfLine = (id, n) => h_flex().id(id).h(LINE_H).flex_none().w_full().items_center().gap(6 * U).px(LINE_IN)
  .child(div().flex_1().h(0).border_b(1).border_color(FRAME_STROKE))
  .when(n > 0, el => el.child(div().flex_none().text_size(INSP_SMALL * 0.9).text_color(alpha(DIM, 0.8)).child(num(n))));
/** A half (ID) of window W holding ITEMS (built rows, each [index, element]), its wheel WHEEL(e, cx), its hover HOVER;
 * ((P3) GLIDE false: its rows placed at once this time, no top spring (files.js glideOK: no row drawn over another).) */
export function halfList(id, W, items, wheel, hover, glide = true) {
  const kids = items.map(([i, el]) => { const e = el.absolute().left(0).top(W.pad + i * HALF_STEP); return glide ? e.spring("top", SLIDE) : e; });
  let el = div().id(id).relative().flex_none().w_full().h(W.h).overflow_hidden();
  if (hover) el = el.on_hover(hover);
  if (wheel) el = el.on_scroll_wheel(wheel);
  return el.child(div().id(`${id}-items`).absolute().left(0).top(-W.top).w_full().h(Math.max(W.h, W.pad + items.length * HALF_STEP)).children(kids));
}
// A level for the pointing part's hook FADE (KIND, REF), 1 without one.
const levelOf = (fade, kind, ref) => { if (typeof fade !== "function") return 1; const a = fade(kind, ref); return Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1; };
/** A history process row: its name and count in its colour, dimmed, and how long ago it ended; INNER: the row's room;
 * NOW (ms); O.fade: the pointing part's hook ("proc", its id). Its words on the hint line (main.js). */
export function histProcRow(h, act, inner, now, o = {}) {
  const id = `insp-hist:${h.id}`, it = { id, kind: "hist-proc", pid: h.id }, when = agoOf(now - h.ended), c = h.color ?? MUTED;
  const timeW = textW(when, INSP_SMALL), nameW = Math.max(textW("x\u2026", INSP_NAME), inner - timeW - 24 * U);
  // ((SHOW-M5) The chips' dimming (O.lensDim, lens.js lensLevel): an ended program too, by its rows in the tree now; its
  // name and time in a layer of their own inside the row, as a live row's (draw.js cometRow).)
  const kl = typeof o.lensDim === "function" ? o.lensDim(String(h.id)) : null;
  const kids = [div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_NAME).text_color(alpha(c, HIST_NAME))
      .child(fit(h.name + (h.count > 1 ? ` \u00d7${num(h.count)}` : ""), INSP_NAME, nameW)),
    div().flex_none().whitespace_nowrap().text_size(INSP_SMALL).text_color(alpha(DIM, HIST_TIME)).child(when)];
  return h_flex().id(id).h(HALF_ROW).flex_none().w_full().items_center().gap(8 * U).rounded(6 * U).px(6 * U).hover(st => st.bg(RAISED))
    .on_hover((on, cx) => act.hover(it, 2, on, cx, id)).on_mouse_down("left", (_e, cx) => act.press(cx))
    .children(kl === null ? kids : [h_flex().id(`insp-hkind:${h.id}`).flex_1().min_w(0).h_full().items_center().gap(8 * U).opacity(kl).transition("opacity", lensFade(kl)).children(kids)])
    .opacity(levelOf(o.fade, "proc", String(h.id))).transition("opacity", POINT_FADE);
}
/** Kinds KS ([{k, n}]) as icons with counts in colour C at strength A, right to left as the files Inspector's. */
// (Each kind in the colour of the process that did it, x.c, when known: a row's kinds keep their processes' colours.)
export const kindsEls = (ks, c, a, idp) => ks.map(x => h_flex().id(`${idp}:${x.k}`).flex_none().items_center().gap(3 * U)
  .child(svg(KIND_ICON[x.k]).flex_none().size(INSP_ICON).text_color(alpha(x.c ?? c, a))).child(div().text_size(INSP_SMALL).text_color(alpha(x.c ?? c, a)).child(num(x.n))));
const kindsWidth = ks => ks.reduce((s, x) => s + INSP_ICON + 3 * U + textW(num(x.n), INSP_SMALL) + 7 * U, 0);
// Text cut in its middle to fit W px at SIZE (a path keeps its start and its file's name), as files.js midFit.
const cutMid = (s, size, w) => {
  const chars = [...String(s ?? "")], room = Math.floor(w / (size * 0.6));
  if (chars.length <= room) return chars.join("");
  if (room <= 1) return "\u2026";
  const keep = room - 1, head = Math.floor(keep / 2), tail = keep - head;
  return chars.slice(0, head).join("") + "\u2026" + (tail > 0 ? chars.slice(chars.length - tail).join("") : "");
};
const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/** The moment column's height for M (its files and the +N row), at most MOMENT_ROWS rows before it scrolls. */
export const momentRows = M => (M?.files?.length ?? 0) + (M?.more > 0 ? 1 : 0);
// ((P3) A live process's files from the picture's entries (31 at 3 s: "cargo, live, touched 737 files in its last 10 s"
// and "+715" under the moment column): the engine lists a process's newest 50 only (core picture.rs PROC_FILES), while
// every touched entry's `who` names who touched it, how often and when last. whoFiles: process ID's files in picture PIC
// as a process's own `files` list is ([path, count, its last touch], each kind's counts summed), from every entry's `who`
// (((MOD-2C4)) a folder's own entry too: its who rows are its touches; not an engine's fold unless it was listed itself); null when the picture's entries carry no
// `who` (an engine before E8: the process's own list stands). Worked out once a picture and process (one pass for it).
const WHO_FILES = new WeakMap();
export function whoFiles(pic, id) {
  if (!pic || typeof pic !== "object") return null;
  let by = WHO_FILES.get(pic);
  if (by === null) return null;
  if (by === undefined) WHO_FILES.set(pic, by = new Map());
  let out = by.get(id);
  if (out !== undefined) return out;
  // (One pass for this process alone: its rows of every entry's `who`, a list per file.)
  let any = false;
  const m = new Map();
  for (const l of [pic.files, pic.outside]) for (const e of l ?? []) {
    const who = e?.who;
    // ((MOD-2C4) Not a folder's own entry with no touch: a plain folder, no row (treevis.js plainOf).)
    if (!Array.isArray(who) || typeof e.path !== "string" || (e.folded && !e.did) || (e.folder && !e.folded && !(Number.isFinite(e.last) || typeof e.gone === "number"))) continue;
    for (let k = 0; k < who.length; k++) {
      const w = who[k];
      if (!Array.isArray(w)) continue;
      any = true;
      if (w[0] !== id) continue;
      const t = Number.isFinite(w[3]) ? w[3] : -Infinity, n = Math.max(1, Number(w[2]) || 1), f = m.get(e.path);
      if (f) { f[1] += n; if (t > f[2]) f[2] = t; } else m.set(e.path, [e.path, n, t]);
    }
  }
  if (!any) { WHO_FILES.set(pic, null); return null; }
  by.set(id, out = [...m.values()]);
  return out;
}
export const momentH = M => MOMENT_HEAD + 2 * MOMENT_PAD + Math.max(1, Math.min(MOMENT_ROWS, momentRows(M))) * HALF_STEP - HALF_GAP;
/** The moment column for M {id, name, count, color, live, started, ended, files [{path, kinds, at, sens}], more}, at
 * PLACE {left, top, w, open, out} (left: where it is now; OUT: its left when slid out; closed it waits behind the files
 * Inspector at 0), its list's window W (halfWindow over momentRows), NOW; SHOWN: how a path is written. Its parts'
 * words on the hint line; its wheel scrolls it (act.momentWheel). */
export function momentEl(M, place, W, act, now, shown = s => String(s ?? ""), o = {}) {
  const c = M?.color ?? MUTED, w = place.w, inner = w - 2 * MOMENT_PAD - 12 * U, rows = [];
  const right = !M ? "" : M.live ? clock(now - (M.started ?? now)) : agoOf(now - (M.ended ?? now));
  const files = M?.files ?? [];
  for (let i = W.from; i < W.to; i++) {
    if (i >= files.length) { rows.push([i, div().id("moment-more").h(HALF_ROW).flex_none().w_full().px(6 * U).flex().items_center().text_size(INSP_SMALL).text_color(DIM).child(`+${num(M.more)}`)]); continue; }
    // ((SHOW-M2, the review's finding 4) A library read's row half bright (look.js libOf toward the column's card), as the
    // tree's and the files Inspector's (contract §4.1: "the same 50% in ... the moment column").)
    const f = files[i], fc = f.sens ? RED : f.lib ? libOf(c, CARD_BG) : c, when = f.at != null ? agoOf(now - f.at) : "", whenW = textW(when, INSP_SMALL);
    const nameW = Math.max(textW("x\u2026", INSP_NAME), inner - kindsWidth(f.kinds) - whenW - 16 * U - (f.sens ? INSP_ICON + 7 * U : 0)), id = `moment-row:${f.path}`;
    rows.push([i, h_flex().id(id).h(HALF_ROW).flex_none().w_full().items_center().gap(7 * U).rounded(6 * U).px(6 * U).hover(st => st.bg(RAISED))
      .on_hover((on, cx) => act.hover({ id, kind: "moment-row", path: f.path, pid: M.id }, 4, on, cx, id))
      .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_NAME).text_color(f.sens ? mix(FG, RED, 0.3) : fc).child(cutMid(shown(f.view ?? f.path), INSP_NAME, nameW)))
      .children(kindsEls(f.kinds, fc, 1, `moment-kind:${f.path}`))
      // (A sensitive file: the alert triangle, as the files Inspector's row has it.)
      .when(f.sens, el => el.child(svg(ICON.alert).id(`moment-alert:${f.path}`).flex_none().size(INSP_ICON).text_color(RED)))
      .child(div().flex_none().whitespace_nowrap().text_size(INSP_SMALL).text_color(DIM).child(when))]);
  }
  const head = h_flex().id("moment-head").h(MOMENT_HEAD).flex_none().w_full().items_center().gap(8 * U).px(6 * U)
    .on_hover((on, cx) => act.hover({ id: "moment-head", kind: "moment-head", pid: M?.id ?? null }, 4, on, cx, "moment-head"))
    .child(div().flex_none().size(9 * U).rounded(4.5 * U).bg(c))
    .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_NAME * 1.08).font_weight(600).text_color(c)
      .child(fit(M ? M.name + (M.count > 1 ? ` \u00d7${num(M.count)}` : "") : "", INSP_NAME * 1.08, inner - textW(right, INSP_SMALL) - 24 * U)))
    .child(div().flex_none().text_size(INSP_SMALL).text_color(DIM).child(right));
  const list = halfList("moment-list", W, rows, (e, cx) => act.momentWheel(e, cx), null);
  return v_flex().id("comet-moment").absolute().top(place.top).left(place.left).w(w).h(momentH(M)).spring("left", SLIDE)
    .rounded(10 * U).bg(see(alpha(CARD_BG, 0.97), o.see)).border(1.2 * U).border_color(alpha(c, 0.75)).px(MOMENT_PAD).py(MOMENT_PAD).overflow_hidden()
    .on_mouse_down("left", (_e, cx) => act.press(cx))
    .child(head).child(list)
    .opacity(place.open ? 1 : 0).transition("opacity", MOMENT_FADE);
}
/** ((M5) The width the moment column's rows need for M at NOW (SHOWN: how a path is written): its widest row (path, kinds,
 * when, the alert) or its head, with the column's padding; main.js keeps it within the lead's bounds. */
export function momentFitW(M, now, shown = s => String(s ?? "")) {
  const files = M?.files ?? [], right = !M ? "" : M.live ? clock(now - (M.started ?? now)) : agoOf(now - (M.ended ?? now));
  let inner = textW(M ? M.name + (M.count > 1 ? ` \u00d7${num(M.count)}` : "") : "", INSP_NAME * 1.08) + textW(right, INSP_SMALL) + 24 * U + 17 * U;
  for (const f of files.slice(0, 200)) {
    const when = f.at != null ? agoOf(now - f.at) : "";
    inner = Math.max(inner, textW(shown(f.view ?? f.path), INSP_NAME) + kindsWidth(f.kinds ?? []) + textW(when, INSP_SMALL) + 16 * U + 14 * U + (f.sens ? INSP_ICON + 7 * U : 0));
  }
  return Math.ceil(inner + 2 * MOMENT_PAD + 12 * U);
}
/** Where the moment column goes for a files Inspector at X (its left edge, px of the layer it's drawn in) with ROOM px
 * free left of it before the tree's rows (it may cover the second pillar, never a row): {w, out} (out: its left). */
export function momentPlace(x, room) {
  const w = Math.max(MOMENT_LEAST, Math.min(MOMENT_W, Number.isFinite(room) ? room - 8 * U : MOMENT_W));
  return { w, out: x - w - 8 * U };
}

// The 🧹 (a broom): ICON_CLEAR; its button for the tree viewport's bottom-left group (L2 places it). ANY: something to
// clear (else dim). Its words on the hint line (main.js: kind "clear-history").
export const ICON_CLEAR = "mods/comet/icons/broom.svg", CLEAR_S = 28 * U;
// ((P1) A rounded square as videos 26 and 35 draw it: 34 x 28 (a pane's 30), 8 px round, beside the Row life box.)
export const clearEl = (act, any, pane = false) => h_flex().id("tree-clear").flex_none().w(pane ? CLEAR_W_PANE : CLEAR_W).h(CTL_BOX_H).rounded(CTL_R).items_center().justify_center().cursor_pointer()
  .bg(alpha(FRAME_BG, 0.92)).border(1.3).border_color(FRAME_STROKE).hover(st => st.border_color(MUTED).bg(RAISED))
  .on_hover((on, cx) => act.hover({ id: "tree-clear", kind: "clear-history", any: Boolean(any) }, 3, on, cx, "tree-clear"))
  .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); act.press(cx); }).on_click((_e, cx) => act.clearHistory(cx))
  .child(svg(ICON_CLEAR).size(15).text_color(any ? MUTED : DIM));

// ---- (R2F-a) An ended process's row slides across the line into history (checklist 79 and 132; video 21 from 16.4 s):
// as it ends its live row glides from where it was, down across the line, onto the top of the history stack, its live
// words (run time, current file) fading out as "0 s ago" fades in; the history row itself is built once it lands
// (main.js slides). Drawn in the line's part (halfLine's OVER), so neither half clips it on its way. SLIDE_GO_MS: drawn
// at its start first, given its target this much later (Herdr's motion rule); SLIDE_MS: its glide, then it's gone.
export const SLIDE_GO_MS = 60, SLIDE_MS = 450;
export const SLIDE_SPRING = Object.freeze({ response: 360, damping: 1, epsilon: 0.5 });
export const SLIDE_FADE = Object.freeze({ duration: 300, easing: "ease-out" });
/** The sliding row for S {id, p (its live row: name, count, time, did, file, color, depth), h (its history entry)} at
 * TOP (px from the line's top: its live row's place, then its history row's), INNER: the rows' room, NOW (ms); GO: on its
 * way (the history words shown). Its two looks as the live row (draw.js cometRow) and the history row (histProcRow)
 * draw them, so it starts and lands where they are. */
export function slideEl(s, top, inner, now, go) {
  const p = s.p ?? {}, h = s.h ?? {}, c = h.color ?? p.color ?? MUTED, id = String(s.id);
  const name = n => String(n.name ?? "") + ((n.count ?? 1) > 1 ? ` \u00d7${num(n.count)}` : "");
  // (Its live look: cometRow's columns ((P3) draw.js procCols: the room the row really leaves the file).)
  // ((FIXF-2, item 86) The tree's live row as cometRow draws it now: the video's columns, the time dim in its own.)
  const time = String(p.time ?? ""), C = procCols(p, inner, { mid: true, video: true });
  const live = h_flex().id(`insp-slide-live:${id}`).absolute().left(0).top(0).w_full().h(HALF_ROW).items_center().gap(8 * U).pl(6 * U + C.indent).pr(6 * U)
    .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_NAME).text_color(p.color ?? c).child(C.name))
    .child(div().flex_none().min_w(PROC_TIME_W).whitespace_nowrap().text_size(INSP_SMALL).text_color(DIM).child(time))
    .child(div().flex_none().w(PROC_FILE_W).whitespace_nowrap().overflow_hidden().text_size(INSP_SMALL).text_color(MUTED).child(C.file))
    .opacity(go ? 0 : 1).transition("opacity", SLIDE_FADE);
  // (Its history look: histProcRow's.)
  const when = agoOf(now - (Number.isFinite(h.ended) ? h.ended : now)), hw = Math.max(textW("x\u2026", INSP_NAME), inner - textW(when, INSP_SMALL) - 24 * U);
  const hist = h_flex().id(`insp-slide-hist:${id}`).absolute().left(0).top(0).w_full().h(HALF_ROW).items_center().gap(8 * U).px(6 * U)
    .child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(INSP_NAME).text_color(alpha(c, HIST_NAME)).child(fit(name(h.name != null ? h : p), INSP_NAME, hw)))
    .child(div().flex_none().whitespace_nowrap().text_size(INSP_SMALL).text_color(alpha(DIM, HIST_TIME)).child(when))
    .opacity(go ? 1 : 0).transition("opacity", SLIDE_FADE);
  return div().id(`insp-slide:${id}`).absolute().left(0).top(top).w_full().h(HALF_ROW).spring("top", SLIDE_SPRING).child(live).child(hist);
}
/** The line between the halves (halfLine, as ID-bar) in a part of its own (ID) holding OVER (the rows sliding across
 * it), unclipped: the part has no padding, so a sliding row's left is the halves' rows' left. */
export const slideLine = (id, n, over) => div().id(id).h(LINE_H).flex_none().w_full().child(halfLine(`${id}-bar`, n)).children(over ?? []);
