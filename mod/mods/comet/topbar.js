// (P1, round 2's polish: p1-briefing.md item 1; the spec: manim/out/real4/real-wide.mp4 at 1.5 s, any-screen/35 at
// 1.5 s and 36 at 5.5 s, their code manim/real_view3.py draw_chrome and frame3, real_view4.py top_chips) Tree mode's top
// bar as the videos draw it, at their px (no U): comet's logo and its word at the left, the tabs (the shown one lit,
// its dot while its space records, a ✕ only under the pointer), the space's name, the search field ("search"), the
// kind chips while wide, then "…" (one menu for every other control: the spaces' list, the whole space, watched all the
// time, the Look, the settings, follow, dock; each with its state, its words on the hint line), "← main" and the ✕. A
// pane: the logo, the space's name, "find", "…" and the ✕. What doesn't fit gives way in one order: the word "comet",
// the search field to 120 px then its magnifier, the tabs' names (then a "+N"), the space's name, last the chips (into
// "…"). draw.js topBar() hands T here when T.tree; main.js moreItems() fills the "…" menu (moreMenuEl below).
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { ICON, AMBER, GREEN, RED, VIOLET, CYAN, FG, MUTED, DIM, WHITE, RAISED, CLEAR, FRAME_STROKE, HEADER_BG, HEADER_LINE, GRIP_W,
  alpha, num, textW, fit, see } from "./look.js";
import { layoutWord } from "./words.js";
import { fitTabs } from "./tabs.js";
import { barChip, barChipW, CHIP_KINDS } from "./chips.js";

// The bar's sizes (real_view3 Geo and draw_chrome): the layout's bar 52 px tall with 28 px parts, a pane's 38 with 26.
export const BAR_H = 52, BAR_H_PANE = 38, PART_H = 28, PART_H_PANE = 26, PART_R = 8, PART_R_PANE = 7, BAR_GAP = 8;
export const BAR_PAD = 14, BAR_PAD_PANE = 8;
// ((SHOW-M2, part ENG-LAG; the owner, Dec 13 2026) comet-core BEHIND_MS or more behind: the bar's badge (the engine answers
// by the same line, serve.rs LAG_SHOWN_MS: change both or neither).)
export const BEHIND_MS = 2000;
// ((SHOW-M8, changes-protocol.md "The badge's seconds come from the engine") The badge's seconds: an answer's lag_s as it
// is (comet-core's count: behind_ms's whole seconds rounded down, once over the line for 200 ms, else 0), from BEHIND_MS's
// seconds on (null: no badge). Never worked out here from behind_ms: one rounding rule, the engine's.)
export const lagSecs = s => Number.isInteger(s) && s >= BEHIND_MS / 1000 ? s : null;
// The logo (real_view3 logo(): a tail and a glowing head, 0.7 of it in a pane) and the word after it.
export const LOGO = { w: 47, h: 32, top: 4 }, LOGO_PANE = { w: 34, h: 22.4, top: 2.2, left: 1 }, WORD = 17, WORD_GAP = 21;
export const LOGO_ICON = "mods/comet/icons/logo.svg", LOGO_CORE = "mods/comet/icons/logo-core.svg";
// The tabs: 13 px names (12 in a pane), 14 px in at the left; a slot for the dot or the ✕ (24 px with the right pad),
// a + slot for adding a space (C2's), 8 px apart, the space's name 26 px after them.
export const TAB_SIZE = 13, TAB_IN = 14, TAB_SLOT = 29, TAB_JOIN = 18, TAB_GAP = 8, NAME_GAP = 26, TAB_DOT = 7;
export const TAB_CAPS_TREE = [160, 120, 90, 60, 0];
// The space's name (16 px bold; 14 in a pane), the search field at 560 px from comet's left edge where there's room
// (560 less the bar's 14 px pad), 200 x 28 (120 when tight, then its magnifier alone); a pane's "find", 66 x 26.
export const NAME = 16, NAME_PANE = 14, SEARCH_AT = 546, SEARCH_W = 200, SEARCH_TIGHT = 120, SEARCH_ICON = 34, FIND_W = 66, FIND_OPEN = 170;
// The chips 24 px after the field; "…", "← main" and the ✕ at the right (90 and 38 px; a pane's ✕ and "…" 30).
export const CHIPS_GAP = 24, MORE_W = 38, MORE_W_PANE = 30, BACK_W = 90, X_W = 38, X_W_PANE = 30, WIN_W = 30, DRAG_LEAST = 16;

const press = act => (_e, cx) => act.press(cx), keep = act => (_e, cx) => act.pressKeep(cx);
const hov = (act, it, depth = 1) => (on, cx) => act.hover(it, depth, on, cx);
const box = (id, w, h, r) => h_flex().id(id).flex_none().w(w).h(h).rounded(r).items_center();

// The logo: its head and tail in cyan, a white core over it (two masks: an svg is drawn in one colour).
export function logoEl(pane) {
  const L = pane ? LOGO_PANE : LOGO, k = pane ? 0.7 : 1;
  return div().id("top-logo").relative().flex_none().w(L.w).h(pane ? BAR_H_PANE : BAR_H)
    .child(svg(LOGO_ICON).absolute().left(0).top(L.top).w(48 * k).h(32 * k).text_color(CYAN))
    .child(svg(LOGO_CORE).absolute().left(0).top(L.top).w(48 * k).h(32 * k).text_color(alpha(WHITE, 0.85)));
}

// A tab's width with its name cut to CAP px.
export const treeTabW = (t, cap, pane) => {
  const size = pane ? TAB_SIZE - 1 : TAB_SIZE, least = 3 * size * 0.6;
  return TAB_IN + textW(fit(t.name, size, t.mac ? Infinity : Math.max(least, cap)), size) + (t.join ? TAB_JOIN : 0) + (slotted(t) ? TAB_SLOT : TAB_IN);
};
// (A tab with a dot or a ✕ to show keeps their room, so nothing moves when the pointer comes onto it.)
const slotted = t => Boolean(t.here || t.close || t.unseen > 0);
const tabMoreW = (n, pane) => 20 + textW(`+${num(n)}`, pane ? TAB_SIZE - 1 : TAB_SIZE);

// The tabs at most ROOM wide (tabs.js fitTabs), as in the videos: rounded boxes, the shown one raised with a green edge.
// Its slot: the shown tab's dot (FG, as the videos' "rift ●", while its space records, T.live; (P1b) FG too while its
// space has alerts not seen: the ⚠ chip says those), a tab not shown a red dot while its space has alerts not seen (it
// has no other way to say them), or, under the pointer (T.tabHot), its ✕ (stop recording). C2's + / ✕ slot for adding a
// space as before. {el, w, ids}.
export function treeTabs(T, act, pane, room) {
  const h = pane ? PART_H_PANE - 2 : PART_H, size = pane ? TAB_SIZE - 1 : TAB_SIZE, least = 3 * size * 0.6;
  const F = fitTabs(T.tabs, Math.max(0, room), (t, cap) => treeTabW(t, cap, pane), TAB_CAPS_TREE, TAB_GAP, tabMoreW(T.tabs.length, pane));
  const ids = [];
  const kids = F.tabs.map(t => {
    const id = `top-tab:${t.id}`, name = fit(t.name, size, t.mac ? Infinity : Math.max(least, t.cap)), hot = T.tabHot === t.id, added = t.join === "added";
    ids.push(id);
    let el = box(id, treeTabW(t, t.cap, pane), h, PART_R).bg(t.here || added ? RAISED : CLEAR)
      .border(1).border_color(t.here ? alpha(GREEN, 0.8) : added ? alpha(VIOLET, 0.85) : FRAME_STROKE).hover(st => st.border_color(MUTED))
      .on_hover(hov(act, { id, kind: "tab", tab: t.id }))
      .child(h_flex().id(`top-tab-name:${t.id}`).flex_1().min_w(0).h_full().pl(TAB_IN).items_center().cursor_pointer()
        .on_mouse_down("left", press(act)).on_click((_e, cx) => act.tab(t.id, cx))
        .child(div().flex_none().text_size(size).text_color(t.here ? FG : MUTED).whitespace_nowrap().child(name)));
    if (t.join) {
      const jid = `top-tab-join:${t.id}`, lit = added || hot;
      ids.push(jid);
      el = el.child(h_flex().id(jid).flex_none().size(TAB_JOIN).rounded(TAB_JOIN / 2).items_center().justify_center().cursor_pointer()
        .hover(st => st.bg(added ? alpha(RED, 0.16) : alpha(CYAN, 0.16))).child(svg(added ? ICON.close : ICON.plus).size(pane ? 10 : 11).text_color(!lit ? CLEAR : added ? MUTED : CYAN))
        .on_hover(hov(act, { id: jid, kind: "tab-join", tab: t.id }, 2)).on_mouse_down("left", press(act))
        .on_click((_e, cx) => added ? act.unjoin(t.id, cx) : act.join(t.id, cx)));
    }
    if (!slotted(t)) return el.child(div().flex_none().w(TAB_IN));
    let slot = h_flex().id(`top-tab-slot:${t.id}`).flex_none().w(TAB_SLOT).h_full().pr(5).items_center().justify_center();
    if (hot && t.close) {
      ids.push(`top-tab-x:${t.id}`);
      slot = slot.child(h_flex().id(`top-tab-x:${t.id}`).flex_none().size(18).rounded(9).items_center().justify_center().cursor_pointer()
        .hover(st => st.bg(alpha(RED, 0.16))).child(svg(ICON.close).size(pane ? 9 : 10).text_color(MUTED))
        .on_hover(hov(act, { id: `top-tab-x:${t.id}`, kind: "tab-x", tab: t.id }, 2)).on_mouse_down("left", press(act)).on_click((_e, cx) => act.tabClose(t.id, cx)));
    } else if (t.here) { if (T.live) slot = slot.child(div().id(`top-tab-live:${t.id}`).flex_none().size(TAB_DOT).rounded(TAB_DOT / 2).bg(FG)); }
    else if (t.unseen > 0) slot = slot.child(div().id(`top-tab-dot:${t.id}`).flex_none().size(TAB_DOT).rounded(TAB_DOT / 2).bg(RED));
    return el.child(slot);
  });
  if (F.more > 0) {
    ids.push("top-tab-more");
    kids.splice(kids.length - 1, 0, box("top-tab-more", tabMoreW(F.more, pane), h, PART_R).justify_center().cursor_pointer()
      .border(1).border_color(FRAME_STROKE).hover(st => st.border_color(MUTED)).text_size(size).text_color(MUTED).child(`+${num(F.more)}`)
      .on_hover(hov(act, { id: "top-tab-more", kind: "tab-more", n: F.more })).on_mouse_down("left", keep(act)).on_click((_e, cx) => act.markList(cx)));
  }
  return { el: h_flex().id("top-tabs").flex_none().h(h).w(F.w).gap(TAB_GAP).items_center().children(kids), w: F.w, ids };
}

// The search field (B2's and CUR's rules, at the videos' px): the layout's 200 px field (a magnifier, the search or
// "search", how many processes match, a ✕ that clears it); a pane's "find" (the magnifier and the word) opening into a
// field while typing, a kept search there its magnifier lit with the count (red while its pattern is refused). W: its
// width (findW). Ids as before: top-find, top-find-text, top-find-count, top-find-clear.
const fitEnd = (t, size, w) => { const chars = [...String(t ?? "")], room = Math.floor(w / (size * 0.6));
  return chars.length <= room ? chars.join("") : room <= 1 ? "\u2026" : "\u2026" + chars.slice(chars.length - (room - 1)).join(""); };
export const countOf = F => F.find && !F.bad && F.matches != null ? num(F.matches) : null;
export function findW(F, pane, want) {
  if (!pane) return want;
  if (F.typing) return Math.max(80, Math.min(FIND_OPEN, want));
  if (F.find) { const c = countOf(F); return c ? 30 + textW(c, 11) + 16 : 34; }
  return FIND_W;
}
export function findEl(F, act, pane, w) {
  const h = pane ? PART_H_PANE : PART_H, r = pane ? PART_R_PANE : PART_R, size = pane ? 12 : 13, open = !pane || F.typing, kept = pane && !F.typing && Boolean(F.find);
  let el = box("top-find", w, h, r).gap(6).px(w <= SEARCH_ICON ? 0 : pane ? 8 : 10).cursor_pointer().border(1)
    .border_color(F.bad ? RED : F.typing || kept ? alpha(FG, 0.55) : FRAME_STROKE).bg(F.bad ? alpha(RED, 0.1) : kept ? alpha(FG, 0.12) : CLEAR)
    .hover(st => st.border_color(F.bad ? RED : MUTED)).on_hover(hov(act, { id: "top-find", kind: "find", ...(kept ? { kept: true } : {}) }))
    .on_mouse_down("left", press(act)).on_click((_e, cx) => act.find(cx));
  if (w <= SEARCH_ICON) el = el.justify_center();
  el = el.child(svg(ICON.search).flex_none().size(pane ? 13 : 14).text_color(F.bad ? RED : F.find ? FG : DIM));
  if (w <= SEARCH_ICON) return el;
  const count = countOf(F);
  if (kept) return count ? el.child(div().id("top-find-count").flex_none().h(16).px(5).rounded(8).bg(alpha(AMBER, 0.14)).flex().items_center()
    .text_size(11).font_weight(700).text_color(AMBER).child(count)) : el;
  if (!open) return el.child(div().id("top-find-text").flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(size).text_color(DIM).child("find"));
  const cw = count ? textW(count, 11) + 12 : 0, clear = Boolean(F.find), xw = clear ? 20 : 0;
  const words = (F.find || (F.typing ? "" : "search")) + (F.typing ? "\u258f" : "");
  el = el.child(div().id("top-find-text").flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(size).text_color(F.bad ? RED : F.find ? FG : DIM)
    .child((F.typing ? fitEnd : fit)(words, size, Math.max(10, w - 2 * (pane ? 8 : 10) - 20 - cw - xw))));
  if (count) el = el.child(div().id("top-find-count").flex_none().h(18).px(6).rounded(9).bg(alpha(AMBER, 0.14)).flex().items_center()
    .text_size(11).font_weight(700).text_color(AMBER).child(count));
  if (clear) el = el.child(div().id("top-find-clear").flex_none().size(16).rounded(4).flex().items_center().justify_center().cursor_pointer()
    .hover(st => st.bg(RAISED)).on_hover(hov(act, { id: "top-find-clear", kind: "findClear" }))
    .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); act.press(cx); }).on_click((_e, cx) => act.findClear(cx))
    .child(svg(ICON.close).size(9).text_color(MUTED)));
  return el;
}

// The tracking chip (A2b, at the videos' px): "tracking &4 cargo test" and its ✕, at most ROOM wide; SMALL: a terminal's
// icon and the ✕.
export function trackEl(T, act, pane, room = Infinity, small = false) {
  const h = pane ? PART_H_PANE - 2 : PART_H - 2, size = pane ? 12 : 13, x = 18;
  const words = small ? "" : fit(`tracking ${T.track.label}`, size, Math.max(textW("tracking\u2026", size), Math.min(240, room - 10 - x - 6)));
  const w = small ? 6 + 13 + x + 6 : textW(words, size) + 10 + x + 6;
  const el = box("top-track", w, h, h / 2).pl(small ? 6 : 10).pr(3).gap(3).bg(alpha(AMBER, 0.1)).border(1).border_color(alpha(AMBER, 0.55))
    .on_hover(hov(act, { id: "top-track", kind: "track" }))
    .child(small ? svg(ICON.terminal).flex_none().size(13).text_color(AMBER)
      : div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(size).font_weight(600).text_color(AMBER).child(words))
    .child(h_flex().id("top-track-x").flex_none().size(x).rounded(x / 2).items_center().justify_center().cursor_pointer().hover(st => st.bg(RAISED))
      .child(svg(ICON.close).size(9).text_color(AMBER))
      .on_hover(hov(act, { id: "top-track-x", kind: "track-x" }, 2)).on_mouse_down("left", press(act)).on_click((_e, cx) => act.untrack(cx)));
  return { el, w };
}

// The space's name (the path's first part, nav.js parts(): its words on the hint line as before), bold; cut to ROOM.
function nameEl(T, act, pane, room) {
  const p = (T.parts ?? [{ path: "", label: "comet" }])[0], size = pane ? NAME_PANE : NAME, words = fit(p.label, size, Math.max(3 * size * 0.6, room)), id = `top-path:${p.path}`;
  T.drawn?.([id]);
  const el = div().id(id).flex_none().whitespace_nowrap().text_size(size).font_weight(700).text_color(FG).child(words)
    .on_hover(hov(act, { id, kind: "path", path: p.path }));
  return { el, w: textW(words, size) };
}

// The bar. T as draw.js topBar's (and T.live: the shown space records now). Tells T.overflow the "…" menu's ids (main.js
// moreItems), T.places where the menus open (all under "…": its right edge from the window's right), T.chipsAt where
// the chips end (from the right), T.tabsDrawn and T.drawn the parts drawn.
export function treeTopBar(T, act) {
  const pane = Boolean(T.pane), W = T.width ?? 1600, F = T.filters ?? null, h = pane ? PART_H_PANE : PART_H, r = pane ? PART_R_PANE : PART_R;
  const left = pane ? LOGO_PANE.left : T.left, logoW = (pane ? LOGO_PANE : LOGO).w, padR = pane ? BAR_PAD_PANE : BAR_PAD;
  // The right end: missed's count (a pane lists it in "…"), "…", ← back (the layout's), the ✕, the window's buttons.
  const right = [], rightIds = [];
  const add = (el, w, id) => { right.push([el, w]); rightIds.push(id); };
  // ((SHOW-M2, part ENG-LAG) While comet-core is behind: an amber clock and its seconds ("30 s"), first of the right end, in
  // the layout and a pane alike (its sentence on the hint line: main.js "behind"; the panel a cue only).) ((SHOW-M8) T.lag:
  // the answer's lag_s.)
  const late = lagSecs(T.lag);
  if (late !== null) {
    const label = `${num(late)} s`, iw = pane ? 12 : 13, w = 8 + iw + 5 + textW(label, 12) + 9;
    add(box("top-behind", w, h - 4, (h - 4) / 2).pl(8).pr(9).gap(5).bg(alpha(AMBER, 0.1)).border(1).border_color(alpha(AMBER, 0.55))
      .child(svg(ICON.clock).id("top-behind-icon").flex_none().size(iw).text_color(AMBER))
      .child(div().flex_none().whitespace_nowrap().text_size(12).font_weight(600).text_color(AMBER).child(label))
      .on_hover(hov(act, { id: "top-behind", kind: "behind" })), w, "top-behind");
  }
  if (T.missed > 0 && !pane) {
    const label = `missed ${num(T.missed)}`, w = textW(label, 12) + 20;
    add(box("top-missed", w, h - 4, (h - 4) / 2).px(10).bg(alpha(AMBER, 0.1)).border(1).border_color(alpha(AMBER, 0.45)).text_size(12).text_color(AMBER).child(label)
      .on_hover(hov(act, { id: "top-missed", kind: "missed" })), w, "top-missed");
  }
  const open = T.menu === "overflow", mw = pane ? MORE_W_PANE : MORE_W;
  add(box("top-overflow", mw, h, r).justify_center().cursor_pointer().bg(open ? RAISED : CLEAR).border(1).border_color(open ? alpha(FG, 0.55) : FRAME_STROKE)
    .hover(st => st.border_color(MUTED)).child(div().text_size(pane ? 14 : 15).font_weight(700).text_color(open ? FG : MUTED).child("\u2026"))
    .on_hover(hov(act, { id: "top-overflow", kind: "overflow" })).on_mouse_down("left", keep(act)).on_click((_e, cx) => act.overflow(cx)), mw, "top-overflow");
  if (!pane) {
    const word = fit(layoutWord(T.backName), 13, 120), bw = Math.max(BACK_W, 58 + textW(word, 13));
    add(box("top-back", bw, h, r).justify_center().gap(7).cursor_pointer().border(1).border_color(FRAME_STROKE).hover(st => st.border_color(MUTED))
      .child(svg(ICON.back).size(12).text_color(FG)).child(div().text_size(13).text_color(FG).whitespace_nowrap().child(word))
      .on_hover(hov(act, { id: "top-back", kind: "back" })).on_mouse_down("left", press(act)).on_click((_e, cx) => act.back(cx)), bw, "top-back");
  }
  if (T.closable) { const xw = pane ? X_W_PANE : X_W;
    add(box("top-close", xw, h, r).justify_center().cursor_pointer().border(1).border_color(FRAME_STROKE).hover(st => st.border_color(RED))
      .child(svg(ICON.close).size(pane ? 12 : 13).text_color(MUTED)).on_hover(hov(act, { id: "top-close", kind: "close" }))
      .on_mouse_down("left", press(act)).on_click((_e, cx) => act.close(cx)), xw, "top-close"); }
  if (T.buttons) for (const [id, label, command] of [["min", "_", "window.minimize"], ["max", "\u25a1", "window.maximize"], ["close", "\u00d7", "window.close"]])
    add(box(`top-win-${id}`, WIN_W, h, r).justify_center().cursor_pointer().text_size(14).text_color(MUTED).hover(st => st.bg(RAISED)).child(label)
      .on_hover(hov(act, { id: `top-win-${id}`, kind: "win", command })).on_mouse_down("left", press(act)).on_click((_e, cx) => act.win(command, cx)), WIN_W, `top-win-${id}`);
  const rightW = right.reduce((a, x) => a + x[1] + BAR_GAP, 0) + padR;
  const fromRight = id => { const i = rightIds.indexOf(id); return i < 0 ? null : right.slice(i + 1).reduce((a, x) => a + x[1] + BAR_GAP, 0) + padR; };
  // What's between the logo and the right end, and what gives way (the word, the field, the tabs' names, the name, the chips).
  const chips = topChips(F);
  const chipsW = chips.reduce((a, [, n]) => a + barChipW(n) + BAR_GAP, -BAR_GAP);
  const p0 = (T.parts ?? [{ label: "comet" }])[0], nameSize = pane ? NAME_PANE : NAME, nameFull = textW(p0.label, nameSize);
  const trackFull = T.track ? trackEl(T, act, pane).w + BAR_GAP : 0, wordW = textW("comet", WORD) + WORD_GAP;
  const tabsFull = T.tabs ? fitTabs(T.tabs, Infinity, (t, cap) => treeTabW(t, cap, pane), TAB_CAPS_TREE, TAB_GAP, 0).w : 0;
  const fw0 = F ? findW(F, pane, pane ? FIND_OPEN : SEARCH_W) : 0;
  const o = { word: !pane, tabs: tabsFull, name: nameFull, track: trackFull, find: fw0, chips: chips.length > 0 };
  const used = q => (q.word ? wordW : BAR_GAP) + (T.tabs ? q.tabs + NAME_GAP : 0) + q.name + q.track + (F ? BAR_GAP * 3 + q.find : 0) + (q.chips ? CHIPS_GAP + chipsW : 0);
  // (A pane's left part keeps clear of the middle, where Herdr draws its grip for moving panes.)
  const avail = W - left - logoW - rightW - DRAG_LEAST, leftMost = pane ? W / 2 - GRIP_W / 2 - left - logoW : Infinity;
  const leftOf = q => (q.word ? wordW : BAR_GAP) + (T.tabs ? q.tabs + NAME_GAP : 0) + q.name + q.track;
  if (used(o) > avail) o.word = false;
  if (used(o) > avail && F && !pane) o.find = SEARCH_TIGHT;
  if (used(o) > avail && F && !pane && !F.typing && !F.find) o.find = SEARCH_ICON;
  let tabs = null;
  if (T.tabs) { tabs = treeTabs(T, act, pane, Math.min(avail - used({ ...o, tabs: 0 }) - NAME_GAP - Math.min(nameFull, 60), leftMost - leftOf({ ...o, tabs: 0 }) - NAME_GAP - Math.min(nameFull, 40)));
    o.tabs = tabs.w; T.tabsDrawn?.(tabs.ids); } else T.tabsDrawn?.([]);
  if (used(o) > avail || leftOf(o) > leftMost) o.name = Math.max(3 * nameSize * 0.6, Math.min(nameFull, avail - used({ ...o, name: 0 }), leftMost - leftOf({ ...o, name: 0 })));
  if (T.track && (used(o) > avail || leftOf(o) > leftMost)) o.track = trackEl(T, act, pane, 0, true).w + BAR_GAP;
  if (used(o) > avail && o.chips) o.chips = false;
  // ((FRAMES-B1, cut 5) Whether this bar holds the chips (main.js: drawn as a part of their own then, else with the bar).)
  T.chipsShown?.(Boolean(o.chips));
  // The "…" menu's ids: every control that has no place of its own in this bar (main.js moreItems).
  const more = ["spaces", ...(F ? ["whole"] : []), "top-mark", "top-look", "top-gear", "top-follow", ...(T.closable ? ["top-dock"] : []),
    ...(pane ? ["top-expand"] : []), ...(pane && T.missed > 0 ? ["top-missed"] : []), ...(chips.length && !o.chips ? ["kinds"] : [])];
  T.overflow?.(more);
  T.places?.({ chip: null, dock: null, look: null, more: fromRight("top-overflow") });
  const name = nameEl(T, act, pane, o.name), track = T.track ? trackEl(T, act, pane, Infinity, o.track !== trackFull) : null;
  const kids = [div().flex_none().w(left), logoEl(pane)];
  if (o.word) kids.push(div().id("top-word").flex_none().text_size(WORD).font_weight(700).text_color(FG).whitespace_nowrap().child("comet"), div().flex_none().w(WORD_GAP));
  else kids.push(div().flex_none().w(BAR_GAP));
  if (tabs) kids.push(tabs.el, div().flex_none().w(NAME_GAP));
  kids.push(name.el);
  if (track) kids.push(div().flex_none().w(BAR_GAP), track.el);
  let x = left + logoW + leftOf({ ...o, name: name.w });
  const tail = [];
  if (F) {
    const fe = findEl(F, act, pane, o.find);
    if (pane) tail.push(fe, div().flex_none().w(BAR_GAP));
    else { const at = Math.max(x + 3 * BAR_GAP, left + SEARCH_AT), fits = at + o.find + (o.chips ? CHIPS_GAP + chipsW : 0) + DRAG_LEAST + rightW <= W;
      const gapW = fits ? at - x : 3 * BAR_GAP; kids.push(div().flex_none().w(gapW), fe); x += gapW + o.find; }
  }
  if (o.chips) {
    // ((FRAMES-B1, cut 5) The chips' own part where main.js gives one (T.chipsView: it draws topChipsRow), else drawn here.)
    const row = T.chipsView ?? topChipsRow(chips, F, pane, act);
    if (pane) tail.push(row, div().flex_none().w(BAR_GAP)); else { kids.push(div().flex_none().w(CHIPS_GAP), row); x += CHIPS_GAP + chipsW; }
    T.chipsAt?.(pane ? rightW : W - x);
  } else T.chipsAt?.(fromRight("top-overflow"));
  kids.push(div().id("top-drag").flex_1().min_w(DRAG_LEAST), ...tail);
  right.forEach(([el], i) => { kids.push(el); if (i < right.length - 1) kids.push(div().flex_none().w(BAR_GAP)); });
  kids.push(div().flex_none().w(padR));
  return h_flex().id("comet-top").w_full().h(pane ? BAR_H_PANE : BAR_H).flex_none().overflow_hidden().bg(see(HEADER_BG, T.see)).border_b(1).border_color(HEADER_LINE)
    .items_center().children(kids);
}

// ((FRAMES-B1, cut 5) The bar's chips: CHIPS [[kind, count], ...] as treeTopBar lists them, F the bar's filters (their
// flashes, the kinds shown alone), PANE, ACT. main.js's chips part draws it (drawChips), the bar keeps its room.)
export function topChipsRow(chips, F, pane, act) {
  // ((SHOW-M5) Each chip turned on lit, ⚠ too; the others at half while any is on.)
  const els = chips.map(([k, n]) => barChip(k, n, F.flash?.[k] ?? null, { pane, picked: Boolean(F.kinds?.includes(k)), on: !F.kinds || F.kinds.includes(k), anyOn: Boolean(F.kinds?.length), act }));
  return h_flex().id("top-chips").flex_none().gap(BAR_GAP).items_center().children(els);
}
// ((FRAMES-B1, cut 5) The chips treeTopBar lists for its filters F: [[kind, count], ...], none unless round 2's while wide.)
export const topChips = F => F?.round2 && F.chips !== false ? CHIP_KINDS.map(k => [k, Math.max(0, Number(F.counts?.[k]) || 0)]) : [];
// ((FRAMES-B1, cut 5) What a bar drawn from T is, its chips' own drawing aside: T's values (callbacks and the chips' part
// left out), its chips' counts only as the room they take (their widths' sum, as treeTopBar lays them), their flashes
// left to the chips. Two bars with one key are drawn alike but for their chips.)
export function topKey(T) {
  const F = T.filters ?? null, chipsW = topChips(F).reduce((a, [, n]) => a + barChipW(n) + BAR_GAP, -BAR_GAP);
  return JSON.stringify({ ...T, chipsView: null, filters: F ? { ...F, counts: null, flash: null, chipsW } : null });
}

// The "…" menu and the menus opened from it (the spaces' list, "Dock where?"), under the "…" at the videos' px (M as
// main.js's menu {kind, items, i}; O {top, room, right, width, see}). A "…" row: its icon (lit while on), its name, its
// state at the right (on / off, the choice now; a "›" where it opens a menu of its own); the spaces': comet's icon on
// the marked one; "Dock where?": its spaces' names as headings. As many rows as the room holds, around the picked one.
export const MENU_ROW_H = 28, MENU_TEXT = 13, MENU_STATE = 12;
export function moreMenuEl(M, act, O) {
  const n = M.items.length, fitN = Math.max(1, Math.floor((O.room - 12) / MENU_ROW_H)), from = Math.max(0, Math.min(M.i - Math.floor(fitN / 2), n - fitN));
  const items = M.items.slice(from, from + fitN), more = M.kind === "overflow";
  const stateW = it => it.state ? textW(it.state, MENU_STATE) + 12 : 0, subW = it => it.sub ? 14 : 0;
  const W = Math.min(Math.max(more ? 240 : 220, ...items.map(it => textW(it.label, MENU_TEXT) + 52 + Math.min(140, stateW(it)) + subW(it))), Math.max(160, (O.width ?? 1600) - 16), 380);
  let el = v_flex().id(`comet-menu-${M.kind}`).absolute().top(O.top).right(Math.max(8, O.right ?? 8)).w(W).py(5).bg(see(HEADER_BG, O.see)).border(1).border_color(FRAME_STROKE)
    .rounded(8).on_mouse_down("left", (_e, cx) => cx.stop_propagation());
  return el.children(items.map((it, k) => {
    const i = from + k, id = `menu-${i}`;
    let row = h_flex().id(id).flex_none().h(MENU_ROW_H).w_full().px(10).gap(8).items_center().on_hover(hov(act, { id, kind: "menu", i }, 3));
    if (it.kind === "head") return row.child(div().text_size(MENU_STATE).font_weight(700).text_color(MUTED).whitespace_nowrap().child(fit(it.label, MENU_STATE, W - 20)));
    row = row.cursor_pointer().bg(!more && i === M.i ? RAISED : CLEAR).hover(st => st.bg(RAISED)).on_click((_e, cx) => act.menuPick(i, cx));
    const mark = more ? (it.icon ? svg(it.icon).flex_none().size(13).text_color(it.lit ? CYAN : MUTED) : div().flex_none().size(13))
      : M.kind === "mark" ? svg(ICON.comet).flex_none().size(13).text_color(it.marked ? CYAN : CLEAR) : svg(it.kind === "new" ? ICON.plus : ICON.dock).flex_none().size(13).text_color(it.kind === "beside" ? FG : MUTED);
    const sw = Math.min(140, stateW(it)), room = W - 20 - 13 - 8 - sw - subW(it);
    row = row.child(mark).child(div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(MENU_TEXT).text_color(FG).child(fit(it.label, MENU_TEXT, room)));
    if (it.state) row = row.child(div().id(`menu-state-${i}`).flex_none().whitespace_nowrap().text_size(MENU_STATE).text_color(it.lit ? CYAN : DIM).child(fit(it.state, MENU_STATE, sw - 4)));
    if (it.sub) row = row.child(svg(ICON.chevron).flex_none().size(10).text_color(DIM));
    return row;
  }));
}

// ---------------------------------------------------------------- (P1, item 2) tree mode's chrome at the videos' px
// (real_view3 Geo: the top bar 52 px (a pane's 38), the hint line 44 (40) with 13 px words; the Inspectors and the tree
// 12 px under the bar and over the hint line, 14 px from comet's sides (a pane's strips 4 px).) FORM "pane" or the
// layout's; TREE false: boxes mode's U sizes (look.js), as before. {top, hint, x, y}.
export const HINT_BAR_H = 44, HINT_BAR_H_PANE = 40, HINT_TEXT = 13, BODY_X = 14, BODY_X_PANE = 4, BODY_Y = 12;
export const chromeOf = (pane, tree, old) => tree ? { top: pane ? BAR_H_PANE : BAR_H, hint: pane ? HINT_BAR_H_PANE : HINT_BAR_H, x: pane ? BODY_X_PANE : BODY_X, y: BODY_Y } : old;
