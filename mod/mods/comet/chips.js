// (C2, round 2: contract.md "Dec 11 2026, round 2", "Kind chips coloured"; the spec: manim/out/round2/27-kind-chips-
// coloured.mp4, any-screen/32-any-size.mp4) The kind chips' element, the Row life stepper and the round 2 settings'
// values. The chips: sky for read, amber for write, green for new, rose for deleted, alert red for alerts (the
// reference's catalyst.py KIND_COLOR), each with its count, a half-second brighter flash when a count rises, gray at 0;
// the rows' own kind icons keep their process's colour (not drawn here). Wide: a row of them in the top bar (draw.js
// filterEls); below wide L2 places chipsStack() in the files strip (stacked, 34 x 24 each).
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { ICON, U, AMBER, GREEN, RED, RAISED, FRAME_STROKE, CARD_BG, GRAY, FG, MUTED, DIM, alpha, num, textW, see } from "./look.js";

// The reference's colours (catalyst.py SKY, ROSE: a softer red than the alerts').
export const SKY = "#6ec1ff", ROSE = "#f0849a";
export const CHIP_KINDS = ["read", "write", "new", "gone", "alert"];
export const KIND_COLOR = Object.freeze({ read: SKY, write: AMBER, new: GREEN, gone: ROSE, alert: RED });
export const CHIP_ICON = Object.freeze({ read: ICON.eye, write: ICON.pencil, new: ICON.plus, gone: ICON.close, alert: ICON.alert });
// The flash: how long a rise lights its chip (ms; it fades out natively over that), and its brightest fill.
export const FLASH_MS = 500, FLASH_FILL = 0.38;
// The chips' counts: the kinds' (tabs.js kindCounts / rowKindCounts) and the alerts not seen yet (the ⚠ chip keeps an
// alert counted until it's seen, its row long gone: contract round 2).
export const chipCounts = (kinds, unseen) => {
  const n = {};
  for (const k of CHIP_KINDS) n[k] = k === "alert" ? Math.max(0, Math.round(Number(unseen) || 0)) : Math.max(0, Math.round(Number(kinds?.[k]) || 0));
  return n;
};
// Which chips flash: a count higher than the one drawn before (BEFORE null: the first draw, none). FLASHES: kind -> the
// time its flash started (kept while it lasts; a new rise starts it again). Returns the new map (pure).
export function flashesOf(before, now, at, flashes = {}) {
  const out = {};
  for (const k of CHIP_KINDS) {
    if (before && (now?.[k] ?? 0) > (before[k] ?? 0)) out[k] = at;
    else if (Number.isFinite(flashes[k]) && at - flashes[k] < FLASH_MS) out[k] = flashes[k];
  }
  return out;
}
// A chip's look at count N: its colour (gray at 0) for the icon and the number, the border (its colour at 0.6, the
// frame's at 0), the fill (raised, half at 0), the number bold while above 0.
export const chipLook = (k, n) => n > 0 ? { color: KIND_COLOR[k], border: alpha(KIND_COLOR[k], 0.6), fill: RAISED, bold: true }
  : { color: alpha(GRAY, 0.75), border: FRAME_STROKE, fill: alpha(RAISED, 0.5), bold: false };
// A top-bar chip's width with count N (pane: a pane's smaller bar).
export const kindChipW = (n, pane) => (pane ? 6 : 9) * U + (pane ? 12 : 15) * U + 4 * U + textW(num(n), pane ? 11 * U : 12 * U) + (pane ? 6 : 9) * U;
// (The lead, Dec 11: big counts in a 44 px strip read compact.) N as "1.5k", "15k", "1.2M" from a thousand on.
export const compactNum = n => { const v = Math.round(Number(n) || 0), a = Math.abs(v);
  if (a < 1000) return String(v);
  const [d, u] = a < 1e6 ? [1e3, "k"] : [1e6, "M"], x = v / d;
  return `${Math.abs(x) < 10 ? (Math.floor(x * 10) / 10).toString() : Math.floor(x).toString()}${u}`; };
// A chip: KIND with count N, H tall, W wide; FLASH: lit (the rise's first draw: full, at once) or fading (the next draw:
// down to nothing over FLASH_MS), or null; its flash layer is a div of its own with a stable id (an opacity transition
// glides there), over the chip, taking no pointer. O: { id, pane, picked, on, act } (act.chip, act.hover, act.press).
export function kindChip(k, n, w, h, flash, o = {}) {
  const L = chipLook(k, n), pane = Boolean(o.pane), icon = pane ? 12 * U : 15 * U, id = o.id ?? `top-kind:${k}`, c = KIND_COLOR[k];
  const dim = o.on === false && n > 0;
  let el = h_flex().id(id).relative().flex_none().h(h).w(w).rounded(h / 2).items_center().justify_center().gap(4 * U)
    .bg(o.picked ? alpha(c, 0.16) : L.fill).border(1).border_color(o.picked ? alpha(c, 0.9) : L.border)
    .child(svg(CHIP_ICON[k]).flex_none().size(icon).text_color(dim ? alpha(L.color, 0.5) : L.color))
    .child(div().flex_none().text_size(pane ? 11 * U : 12 * U).font_weight(L.bold ? 700 : 500).whitespace_nowrap().text_color(dim ? alpha(L.color, 0.5) : L.color).child(o.compact ? compactNum(n) : num(n)))
    .child(div().id(`flash:${id}`).absolute().left(0).top(0).size_full().rounded(h / 2).bg(alpha(c, FLASH_FILL)).border(2 * U).border_color(c)
      .opacity(flash === "lit" ? 1 : 0).transition("opacity", { duration: flash === "fading" ? FLASH_MS : 0, easing: "ease-out" }));
  if (o.act) el = el.cursor_pointer().hover(st => st.border_color(MUTED))
    .on_hover((on, cx) => o.act.hover({ id, kind: k === "alert" ? "alerts" : "kind", what: k }, 1, on, cx))
    .on_mouse_down("left", (_e, cx) => o.act.press(cx))
    .on_click((e, cx) => k === "alert" ? o.act.alerts(cx) : o.act.chip(k, Boolean(e?.modifiers?.platform || e?.modifiers?.control), cx));
  return el;
}
// (For L2) The chips stacked in the files strip (any-screen video 32: 34 x 24 each, 32 px apart, the count beside its
// icon, big counts compact), COUNTS the chips' counts (chipCounts), FLASH what the bar draws (kind -> "lit" | "fading");
// O as kindChip's (its ids `strip-kind:K`).
export const STACK_W = 34 * U, STACK_H = 24 * U, STACK_STEP = 32 * U;
export function chipsStack(counts, flash = {}, o = {}) {
  return v_flex().id("strip-kinds").flex_none().w(STACK_W).gap(STACK_STEP - STACK_H).items_center()
    .children(CHIP_KINDS.map(k => kindChip(k, counts?.[k] ?? 0, STACK_W, STACK_H, flash?.[k] ?? null, { ...o, id: `strip-kind:${k}`, pane: true, compact: true })));
}

// ---------------------------------------------------------------- the round 2 settings (contract round 2, pass-round2)
// Row life (shared comet.rowlife, seconds): how long a row lives after its last touch. Its steps (the stepper's and the
// settings row's): 10 s at first.
export const ROWLIFE_KEY = "comet.rowlife", ROWLIFE_STEPS = [3, 5, 10, 15, 20, 30, 45, 60, 120, 300], ROWLIFE = 10;
export const rowLifeOf = v => ROWLIFE_STEPS.includes(Number(v)) ? Number(v) : ROWLIFE;
export const lifeWords = s => s < 60 ? `${s} s` : s % 60 === 0 ? `${s / 60} min` : `${s} s`;
// Old rows fold to (shared comet.foldto): the top (no gray rows kept) or 1, 2, 3 levels; 1 at first.
export const FOLDTO_KEY = "comet.foldto", FOLDTO_STEPS = ["top", 1, 2, 3], FOLDTO = 1;
export const foldToOf = v => FOLDTO_STEPS.includes(v) ? v : FOLDTO_STEPS.includes(Number(v)) ? Number(v) : FOLDTO;
export const foldWords = v => v === "top" ? "the top" : v === 1 ? "1 level" : `${v} levels`;
// History (shared comet.history, seconds; 0 off): each Inspector's history half; 5 min at first.
export const HISTORY_KEY = "comet.history", HISTORY_STEPS = [0, 10, 30, 60, 120, 300, 600, 1800], HISTORY = 300;
export const historyOf = v => HISTORY_STEPS.includes(Number(v)) && v !== null && v !== "" ? Number(v) : HISTORY;
export const historyWords = s => s === 0 ? "off" : lifeWords(s);
// The safety limit (shared comet.safety): on unless false.
export const SAFETY_KEY = "comet.safety";
export const safetyOf = v => v !== false;
// Text size (L2's shared comet.text.<form>, a share: 0.8 to 1.6), 100% at first.
export const TEXT_STEPS = [0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6], TEXT = 1;
export const textKey = form => `comet.text.${form === "pane" ? "pane" : "layout"}`;
export const textOf = v => { const n = Number(v); return Number.isFinite(n) && n >= 0.8 - 1e-9 && n <= 1.6 + 1e-9 ? Math.round(n * 10) / 10 : TEXT; };
export const textWords = v => `${Math.round(v * 100)}%`;
// The next step of STEPS from V by D (-1, +1), held at the ends; V not a step: the nearest step on that side.
export function stepOf(steps, v, d) {
  const i = steps.indexOf(v);
  if (i >= 0) return steps[Math.max(0, Math.min(steps.length - 1, i + d))];
  const nums = steps.filter(Number.isFinite);
  const up = nums.find(s => s > v), down = [...nums].reverse().find(s => s < v);
  return d > 0 ? up ?? nums[nums.length - 1] : down ?? nums[0];
}

// ---------------------------------------------------------------- the Row life stepper (the tree viewport's bottom left)
// (The lead, Dec 11: an hourglass icon with its value, its words in the hint bar; video 23's) an hourglass, then
// "‹ 10 s ›": a click on ‹ or › steps shared comet.rowlife (ROWLIFE_STEPS, held at the ends). L2 places it (with H2's
// 🧹 beside it); O: { act (act.rowLife(d, cx), act.hover, act.press), see (Panels see-through), pane }.
export const LIFE_STEP_W = 128 * U, LIFE_STEP_H = 29 * U;
export function rowLifeStepper(v, o = {}) {
  const s = rowLifeOf(v), i = ROWLIFE_STEPS.indexOf(s), act = o.act, h = o.pane ? 24 * U : LIFE_STEP_H, w = o.pane ? 112 * U : LIFE_STEP_W;
  const end = (id, d, can) => {
    let b = h_flex().id(id).flex_none().w(h).h_full().items_center().justify_center().rounded(6 * U)
      .child(svg(d < 0 ? ICON.left : ICON.chevron).size(10 * U).text_color(can ? MUTED : alpha(DIM, 0.4)));
    if (act) b = b.cursor_pointer().hover(st => st.bg(alpha(FG, 0.06)))
      .on_hover((on, cx) => act.hover({ id, kind: "rowlife", part: d < 0 ? "less" : "more", can }, 2, on, cx))
      .on_mouse_down("left", (_e, cx) => act.press(cx)).on_click((_e, cx) => act.rowLife(d, cx));
    return b;
  };
  let el = h_flex().id("rowlife").flex_none().w(w).h(h).rounded(8 * U).items_center().pl(8 * U).bg(see(CARD_BG, o.see ?? 0)).border(1).border_color(FRAME_STROKE)
    .child(svg(ICON.hourglass).id("rowlife-icon").flex_none().size((o.pane ? 12 : 14) * U).text_color(MUTED))
    .child(end("rowlife-less", -1, i > 0))
    .child(div().id("rowlife-value").flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size((o.pane ? 11 : 12) * U).text_color(MUTED).flex().justify_center().child(lifeWords(s)))
    .child(end("rowlife-more", 1, i < ROWLIFE_STEPS.length - 1));
  if (act) el = el.on_hover((on, cx) => act.hover({ id: "rowlife", kind: "rowlife", part: "value" }, 1, on, cx));
  return el;
}
