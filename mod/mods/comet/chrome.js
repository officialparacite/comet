// (P1, round 2's polish: p1-briefing.md items 2 and 4; the spec: real-wide at 11 s, 35 at 16 s, 36 at 5.5 s, round2/26)
// Tree mode's chrome inside the map's area at the videos' px (no U): the Inspectors' heads (the process Inspector's
// `◎ N`, the files Inspector's `🗋 N live files`, 14 px, a thin line under them; no label, no pin), the bottom
// controls' sizes (28 px boxes, 13 px words: chips.js rowLifeStepper, halves.js clearEl, list.js ctlEl read them here).
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { ICON, MUTED, DIM, WHITE, HEADER_LINE, alpha, num } from "./look.js";

// The head: a 24 px row (its icon, its words at 14 px), 5 px, the line, 5 px.
export const TREE_HEAD = 35, TREE_HEAD_ROW = 24, TREE_HEAD_TEXT = 14;
export const HEAD_ICON = "mods/comet/icons/head.svg", HEAD_CORE = "mods/comet/icons/head-core.svg";
const line = () => div().flex_none().mt(5).h(1).w_full().bg(HEADER_LINE);
const head = (id, icon, words, right) => v_flex().id(id).h(TREE_HEAD).flex_none().w_full()
  .child(h_flex().id(`${id}-row`).h(TREE_HEAD_ROW).flex_none().w_full().items_center().gap(4).child(icon)
    .child(div().id(`${id}-words`).flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(TREE_HEAD_TEXT).text_color(MUTED).child(words))
    .when(Boolean(right), el => el.child(right)))
  .child(line());
// The process Inspector's: a comet's head (the logo's, in MUTED) and how many are running. RIGHT: Whole Mac's warning.
export function procsHead(n, right = null) {
  const icon = div().relative().flex_none().size(24)
    .child(svg(HEAD_ICON).absolute().left(0).top(0).size(24).text_color(MUTED))
    .child(svg(HEAD_CORE).absolute().left(0).top(0).size(24).text_color(alpha(WHITE, 0.85)));
  return head("insp-head", icon, num(n), right);
}
// The files Inspector's: a file and how many live files, "live files" after the count (real-wide at 11 s). RIGHT: the
// engine's budget's badge (R2F-c), with its own hover.
export function filesHead(n, right = null, hover = null) {
  let el = head("files-head", div().flex_none().w(18).h(24).flex().items_center().justify_center().child(svg(ICON.file).size(15).text_color(MUTED)), `${num(n)} live files`, right);
  if (hover) el = el.on_hover(hover);
  return el;
}
// The process Inspector's running count (its rows less the spaces' group heads).
export const runningOf = procs => (procs ?? []).filter(p => p && !p.group && p.running).length;

// The bottom controls (real_view3 draw_chrome): 28 px boxes 8 px round, 13 px words in MUTED; Row life 120 px wide with
// its hourglass (a pane's 104), the 🧹 34 (30) a rounded square, the text size 150.
export const CTL_BOX_H = 28, CTL_R = 8, CTL_TEXT = 13, LIFE_W = 120, LIFE_W_PANE = 104, CLEAR_W = 34, CLEAR_W_PANE = 30, TEXT_CTL_W = 150;
