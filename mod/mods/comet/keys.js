// The monitor's keys, in one table (DESIGN.md §13.1, contract.md): what each key does (main.js runs the entry's
// action), and what the hint line lists while the pointer is on nothing. A change of key is one line here.
// The menus' own keys while one is open (main.js menuKey(): j k, the arrows, ⏎, Esc) aren't in the table.
// The owner's keys (contract.md, Dec 9 ~20:20): q goes back without closing (to RAM; in a pane, the keyboard to
// the terminal), Q closes, W watch all the time, ! the newest alert, , the settings, o opens as Enter does.
// . the eye beside the nesting control (contract.md ~20:20): folders git ignores and .git in the nesting or not, as
// . shows hidden files in RAM's Files.
// Each entry: { keys, does, bar: [label, words] or null (not listed), form: "both" | "layout" | "pane", mouse: its mouse
// way (every key has one, DESIGN.md §13.1) }.
// A key is spelled as typed (typed()): a letter as its key and ⇧ make it ("q", "Q": Herdr says ⇧Q as the key q
// with ⇧ held and the character Q, or only the first), else the character when it types one ("<", "|", "!", ",",
// whatever shift does on that keyboard), else the key's name ("enter", "escape", "down", "left"); two keys with a
// space between ("g s"). + is the character, whichever key types it (⇧= on one keyboard, a key of its own on
// another), and = is the + key without ⇧.
export const KEYS = [
  { keys: ["j", "down"], does: "next", bar: ["j k", "box"], form: "both", mouse: "a click on a box" },
  { keys: ["k", "up"], does: "prev", bar: null, form: "both", mouse: "a click on a box" },
  { keys: ["l", "right"], does: "into", bar: ["l h", "in/up"], form: "both", mouse: "a click on a folder" },
  { keys: ["h", "left"], does: "up", bar: null, form: "both", mouse: "a click on the path's part before the last" },
  { keys: ["g s"], does: "top", bar: ["g s", "top"], form: "both", mouse: "a click on the path's first part" },
  { keys: ["]"], does: "circleNext", bar: ["[ ]", "circle"], form: "both", mouse: "a click on a circle" },
  { keys: ["["], does: "circlePrev", bar: null, form: "both", mouse: "a click on a circle" },
  { keys: ["<"], does: "fewer", bar: ["< >", "nesting"], form: "both", mouse: "the nesting control's \u2039" },
  { keys: [">"], does: "more", bar: null, form: "both", mouse: "the nesting control's \u203a" },
  { keys: ["."], does: "eye", bar: null, form: "both", mouse: "the eye beside the nesting control" },
  // (Part B2, the comets pass: the search bar, the kind chips' menu, the comet count. The hint line has room for two more
  // at 1800 px before esc: f and { }; e is named by the chips' own words. ((GR1) A, the whole space or the touched view
  // per space, went with that view: Dead boxes, every space's, is the whole-space button's, Settings › Map's and the Look
  // menu's alone, no key (the owner, Dec 10 2026 ~20:45: "remove all the keybinds for comet. We'll set proper keybinds,
  // once I'm happy with the design").))
  { keys: ["f"], does: "search", bar: ["f", "search"], form: "both", mouse: "a click on the search bar" },
  { keys: ["e"], does: "kinds", bar: null, form: "both", mouse: "a click on a kind chip (\u2318-click adds or removes it)" },
  { keys: ["{"], does: "fewerComets", bar: ["{ }", "comets"], form: "both", mouse: "the comet count's \u2039" },
  { keys: ["}"], does: "moreComets", bar: null, form: "both", mouse: "the comet count's \u203a" },
  // (H1) ( and ) how fast boxes' health bars drain: ( slower, ) faster (the slider beside the comet count names them on
  // hover; the hint line has no room for them before esc).
  { keys: ["("], does: "slower", bar: null, form: "both", mouse: "a notch of the slider beside the comet count" },
  { keys: [")"], does: "faster", bar: null, form: "both", mouse: "a notch of the slider beside the comet count" },
  { keys: ["+", "="], does: "zoomIn", bar: ["+ -", "zoom"], form: "both", mouse: "the zoom control's +, a pinch, \u2318 and scrolling" },
  { keys: ["-"], does: "zoomOut", bar: null, form: "both", mouse: "the zoom control's \u2212, a pinch, \u2318 and scrolling" },
  { keys: ["0"], does: "fit", bar: ["0", "fit"], form: "both", mouse: "the zoom control's Fit" },
  // (A2c) F follows a comet: the view keeps it in view (the crosshair in the top bar names its key on hover).
  { keys: ["F"], does: "follow", bar: null, form: "both", mouse: "the crosshair button in the top bar" },
  // (LM1) T the Look menu (the palette button names it on hover): T is free in comet, Files and Rift (L is Files' forward
  // and Rift's newer; t starts Files' t t / t s).
  { keys: ["T"], does: "look", bar: null, form: "both", mouse: "the palette button in the top bar" },
  { keys: ["enter", "o"], does: "open", bar: ["\u23ce", "open"], form: "both", mouse: "a double-click on a file, a click on a folder" },
  // (B1, contract.md Dec 10 ~03:45) i shows or hides the Inspector in both forms; | opens "Dock where?" in both; @ the
  // mark's space list (as @ picks what a panel looks at in RAM's Files and Rift).
  // (The merge: at 1800 px the hint line holds 17 keys with esc last; i and | give way, as their buttons sit in the top
  // bar and name their keys on hover; @, f and { } stay listed.)
  { keys: ["i"], does: "inspector", bar: null, form: "both", mouse: "the Inspector's button in the top bar" },
  { keys: ["|"], does: "dockMenu", bar: null, form: "both", mouse: "the dock button" },
  { keys: ["@"], does: "markList", bar: ["@", "mark"], form: "both", mouse: "a click on the mark chip" },
  { keys: ["q"], does: "back", bar: ["q", "back"], form: "layout", mouse: "\u2190 CATALYST" },
  { keys: ["q"], does: "giveBack", bar: ["q", "back"], form: "pane", mouse: "a click on the terminal" },
  // (B1) Q closes the marked space, clears the mark and closes the monitor's panes; q keeps the mark.
  { keys: ["Q"], does: "close", bar: ["Q", "close"], form: "both", mouse: "the \u2715" },
  { keys: ["W"], does: "watch", bar: ["W", "watch"], form: "both", mouse: "the mark" },
  { keys: [","], does: "settings", bar: [",", "settings"], form: "both", mouse: "the gear" },
  { keys: ["!"], does: "alert", bar: ["!", "alert"], form: "both", mouse: "the alert count" },
  { keys: ["escape"], does: "escape", bar: ["esc", "clear"], form: "both", mouse: "a click on the map's empty space" },
];
// Keys that aren't the monitor's (the prefix mod's: Herdr's own binding). (^b M isn't listed on the hint line: q does
// the same in the monitor.)
export const ALSO = [{ keys: ["^b M"], does: "back", bar: null, form: "layout", mouse: "\u2190 CATALYST" }, { keys: ["^b M"], does: "layoutForm", bar: null, form: "pane", mouse: "\u2922 in the pane's top bar" }];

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
// What key event E does in FORM when it's a key of its own (not a chord's first key, g: main.js onKey), the
// entry's action; null for a chord with ^, ⌘, ⌥ or fn (Herdr's) and for a key the table doesn't have.
export function actionOf(e, form) {
  const m = e?.modifiers ?? {};
  if (m.control || m.platform || m.alt || m.function) return null;
  return entryOf(typed(e), form)?.does ?? null;
}
// An event's key as typed: a letter by its key and ⇧ (macOS and Linux both report ⇧Q as the key q with ⇧ held, the
// character Q when there is one: GPUI's parse_keystroke, keystroke_from_xkb), else the character when it types one
// (so < is "<" and ! is "!" whatever shift does on that keyboard: GPUI drops ⇧ from such keys), else the key's name
// ("escape", "enter", "left").
export function typed(e) {
  // (A letter by its key and ⇧, not the character: with Caps Lock on, q types Q, and q mustn't close the monitor.)
  const k = e?.key, m = e?.modifiers ?? {};
  if (typeof k === "string" && /^[a-z]$/.test(k)) return m.shift ? k.toUpperCase() : k;
  const ch = e?.key_char;
  return typeof ch === "string" && ch.length === 1 && ch !== " " && !/[\x00-\x1f\x7f]/.test(ch) ? ch : String(e?.keystroke ?? e?.key ?? "");
}
