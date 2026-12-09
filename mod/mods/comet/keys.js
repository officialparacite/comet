// Every key of the monitor in one table (DESIGN.md §13.1: the owner is still choosing some, so a key changes
// here and only here): what it does (ACT: the monitor's keyActs names it), the keys that do it (KEYS: the
// keystroke as GPUI spells it; TYPED: the character a key types, whichever key types it: + is ⇧= on one
// keyboard and a key of its own on another), its words on the hint line (HINT: shown while the pointer is
// on nothing), and its mouse way (MOUSE: every key has one, DESIGN.md §13.1). Chords with Ctrl, ⌘, ⌥ or fn
// are Herdr's and never taken (^b M is the prefix mod's: it never reaches the monitor).
export const KEYMAP = [
  { act: "next", keys: ["j", "down"], hint: ["j k", "box"], mouse: "a click on a box" },
  { act: "previous", keys: ["k", "up"], mouse: "a click on a box" },
  { act: "nextCircle", keys: ["]"], hint: ["[ ]", "circle"], mouse: "a click on a circle" },
  { act: "previousCircle", keys: ["["], mouse: "a click on a circle" },
  { act: "unfold", keys: ["l", "right"], hint: ["l h", "unfold/fold"], mouse: "a click on a folded folder" },
  { act: "fold", keys: ["h", "left"], mouse: "a double-click on a folder" },
  { act: "edit", keys: ["enter"], hint: ["\u23ce", "open"], mouse: "a double-click on a file" },
  { act: "mark", keys: ["w"], hint: ["w", "watch"], mouse: "the mark" },
  { act: "settings", keys: ["o"], hint: ["o", "settings"], mouse: "the gear" },
  { act: "alerts", keys: ["a"], hint: ["a", "alert"], mouse: "the alert count" },
  { act: "zoomIn", typed: ["+", "="], hint: ["+ -", "zoom"], mouse: "the zoom control's +, a pinch, \u2318 and scrolling" },
  { act: "zoomOut", typed: ["-"], mouse: "the zoom control's \u2212, a pinch, \u2318 and scrolling" },
  { act: "fit", typed: ["0"], hint: ["0", "fit"], mouse: "the zoom control's Fit" },
  { act: "clear", keys: ["escape"], hint: ["esc", "clear"], mouse: "a click on the map's empty space" },
  { act: null, keys: [], hint: ["^b M", "back"], mouse: "\u2190 RAM" },
];
// The hint line's list: [key, what] for each key that shows there.
export const KEYS = KEYMAP.filter(k => k.hint).map(k => k.hint);
// What key event E does in the monitor (an ACT above), or null: a chord, or a key the monitor doesn't take.
export function keyAct(e) {
  const m = e?.modifiers ?? {};
  if (m.control || m.platform || m.alt || m.function) return null;
  const typed = typeof e?.key_char === "string" && e.key_char.length === 1 ? e.key_char : m.shift ? null : e?.key;
  for (const k of KEYMAP) {
    if (!k.act) continue;
    if (k.keys?.includes(e?.keystroke)) return k.act;
    if (typed && k.typed?.includes(typed)) return k.act;
  }
  return null;
}
