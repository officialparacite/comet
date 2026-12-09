// The monitor's keys, in one table (DESIGN.md §13.1, contract.md): what each key does (main.js runs the entry's
// action), and what the hint line lists while the pointer is on nothing. A change of key is one line here.
// The owner is still being asked about some (contract.md ~17:20: - w a o clash with RAM's panels, and q); these
// are the contract's for now.
// Each entry: { keys, does, bar: [label, words] or null (not listed), form: "both" | "layout" | "pane" }.
// A key is spelled as typed (typed()): the character when it types one ("<", "|", "j"), else the key's name
// ("enter", "escape", "down", "left"); two keys with a space between ("g s").
// (Part M1's zoom keys, + = - 0, go here too.)
export const KEYS = [
  { keys: ["j", "down"], does: "next", bar: ["j k", "box"], form: "both" },
  { keys: ["k", "up"], does: "prev", bar: null, form: "both" },
  { keys: ["l", "right"], does: "into", bar: ["l h", "in/up"], form: "both" },
  { keys: ["h", "left"], does: "up", bar: null, form: "both" },
  { keys: ["g s"], does: "top", bar: ["g s", "top"], form: "both" },
  { keys: ["]"], does: "circleNext", bar: ["[ ]", "circle"], form: "both" },
  { keys: ["["], does: "circlePrev", bar: null, form: "both" },
  { keys: ["<"], does: "fewer", bar: ["< >", "nesting"], form: "both" },
  { keys: [">"], does: "more", bar: null, form: "both" },
  { keys: ["enter"], does: "open", bar: ["\u23ce", "open"], form: "both" },
  { keys: ["i"], does: "inspector", bar: ["i", "inspector"], form: "pane" },
  { keys: ["|"], does: "dock", bar: ["|", "dock"], form: "layout" },
  // (In a pane | only says it's docked already: not listed there.)
  { keys: ["|"], does: "dock", bar: null, form: "pane" },
  { keys: ["q"], does: "close", bar: ["q", "close"], form: "both" },
  { keys: ["w"], does: "watch", bar: ["w", "watch"], form: "both" },
  { keys: ["o"], does: "settings", bar: ["o", "settings"], form: "both" },
  { keys: ["a"], does: "alert", bar: ["a", "alert"], form: "both" },
  { keys: ["escape"], does: "escape", bar: ["esc", "clear"], form: "both" },
];
// Keys that aren't the monitor's (the prefix mod's: Herdr's own binding), listed on the hint line all the same.
export const ALSO = [{ keys: ["^b M"], does: "back", bar: ["^b M", "back"], form: "layout" }, { keys: ["^b M"], does: "layoutForm", bar: null, form: "pane" }];

const on = (x, form) => x.form === "both" || x.form === form;
// The entry KEY (a whole chord: "g s") runs in FORM ("layout" or "pane"), or null.
export const entryOf = (key, form) => KEYS.find(x => on(x, form) && x.keys.includes(key)) ?? null;
// Whether KEY starts a chord (its second key comes next).
export const chordStart = (key, form) => KEYS.some(x => on(x, form) && x.keys.some(k => k.startsWith(`${key} `)));
// How the screen writes a key (keyFor, the hint line): Esc, ⏎; the rest as spelled.
const SHOWN = { escape: "esc", enter: "\u23ce" };
export const keyText = k => String(k).split(" ").map(x => SHOWN[x] ?? x).join(" ");
// The key that does DOES in FORM, as the screen writes it (the hint line's words name keys from here, so a change
// of key here changes them too); "" when none does.
export function keyFor(does, form) {
  const x = [...KEYS, ...ALSO].find(e => e.does === does && on(e, form)) ?? [...KEYS, ...ALSO].find(e => e.does === does);
  return x ? keyText(x.keys[0]) : "";
}
// The keys the hint line lists in FORM: [label, words].
export const barKeys = form => [...KEYS, ...ALSO].filter(x => x.bar && on(x, form)).map(x => x.bar);
// An event's key as typed: the character when it types one (so < is "<" whatever shift does on that keyboard),
// else the key's name ("escape", "enter", "left").
export function typed(e) {
  const ch = e?.key_char;
  return typeof ch === "string" && ch.length === 1 && ch !== " " && !/[\x00-\x1f\x7f]/.test(ch) ? ch : String(e?.keystroke ?? e?.key ?? "");
}
