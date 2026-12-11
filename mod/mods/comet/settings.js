// Comet's settings window (DESIGN.md §9), laid out like RAM's and Herdr's
// own: its sections on the left (Watch, Map), the picked one's settings on
// the right, each a row with what it is, what it costs or does, and its
// control. Watch lists the event kinds `comet-core settings` names, each on
// or off (a kind whose watcher isn't installed says so and stays off); Map
// holds the trail's length, 2 to 50. Every change is a comet-core command
// (contract.md), whose answer is drawn as it comes. Opened by the monitor's
// gear; Esc (Herdr's) or its ✕ closes it (while a preset's name is typed, Esc
// cancels the typing). (FK) No keys of its own: everything is a click; the
// keyboard types a preset's name (Enter saves it, backspace erases).
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { closeOverlay, openOverlay, props, shared, setShared, checking, home, readTextFile, writeTextFile, window as hostWindow } from "herdr";
import { core, trouble, hostWords } from "./engine.js";
import { U, FG, MUTED, DIM, AMBER, CYAN, RAISED, HOVER, POPOVER, FRAME_STROKE, CLEAR, ICON, num, alpha, SEE_NODES, SEE_PANELS, SEE_MAX, SEES, seeOf } from "./look.js";
// (FS) Tint, the see-throughs' switch.
import { SEE_TINT, tintOf } from "./look.js";
import { DEFAULTS, TICKS, TICK_DEFAULTS, TICK_STEPS, START_STEPS, FEED_STEPS, ticksOf, tickWords, mostOf, SLIDE, slideOf, DEAD, deadOf, DEAD_CHOICES } from "./view.js";
import { shown } from "./words.js";
// ((FT) The tree map: Map's shared key and the group switch.)
import { MAP, MAP_CHOICES, mapOf, groupOf } from "./tree.js";
import { SETTINGS_AT, TRY } from "./filter.js";
import { tryOn, TRY_OFF, FADE, FADE_MAX, FADE_STEP, fadeOf, WIDTHS, WIDTH, widthOf } from "./comets.js";
// ((CUR) Tree mode's own rows: Bursts (bursts.js, shared comet.bursts) and Travel speed (travel.js, shared comet.travel),
// read by the flow; Settings › Map holds their rows.)
import { BURSTS_KEY, BURSTS, burstsOf } from "./bursts.js";
import { trackArgs, trackWhy } from "./tabs.js";
import { SPEED_KEY, SPEEDS, speedOf, speedWord } from "./travel.js";
import { ROWLIFE_KEY, ROWLIFE_STEPS, ROWLIFE, rowLifeOf, lifeWords, FOLDTO_KEY, FOLDTO_STEPS, FOLDTO, foldToOf, foldWords, HISTORY_KEY, HISTORY_STEPS, HISTORY, historyOf, historyWords, SAFETY_KEY, safetyOf, TEXT_STEPS, TEXT, textKey, textOf, textWords } from "./chips.js";

export const SETTINGS_TOP = "comet.settings.top";
// (FTop) What a Watch kind that's off says in place of its count.
export const NOT_RECORDED = "not recorded while off";
// (FD) The Trail fade's shared key (comets.js fadeOf reads it: the share, 0 to FADE_MAX) and its steps, as words.
export const FADE_KEY = "comet.fade";
export const FADES = Array.from({ length: Math.round(FADE_MAX / FADE_STEP) + 1 }, (_, i) => i / Math.round(1 / FADE_STEP));
const pct = f => `${Math.round(f * 100)}%`;
export const TRAIL_MIN = 2, TRAIL_MAX = 50;
const BORDER = FRAME_STROKE, INPUT = "#3f6b52";
// What each kind of event is, in a line (DESIGN.md §6).
const ABOUT = {
  close: "Counts a file opened to write as written only once its close says it really changed.",
  write: "Every write call a program makes, not only its opening of the file.",
  readdir: "Programs listing what's in a folder.",
  stat: "Programs reading files' details (size, dates, kind): a great many events.",
};

// (Part B2, the comets pass) The map's view settings (contract.md): each row's comet-core command, its choices (the
// value as the settings answer gives it, the word the command takes, the word shown).
export const LIFE = [[10, "10", "10 s"], [30, "30", "30 s"], [60, "60", "1 min"], [300, "300", "5 min"], [900, "900", "15 min"], [3600, "3600", "1 h"], [null, "never", "never"]];
// ((CUR) The ones tree mode shows: Which comets win and Moving dots.)
export const TREE_VIEW = ["rank", "grid_motion"];
export const VIEW_ROWS = [
  { id: "trail-style", field: "trail_style", title: "Trail style", about: "How a comet's trail is drawn: solid lines, or dots along the way.", type: "choice",
    options: [["lines", "lines", "lines"], ["dots", "dots", "dots"]] },
  { id: "box-life", field: "box_life_s", title: "Box life in comet-core (not used now)", about: "comet-core still keeps this, but it no longer decides how long a box stays: the Ticks rows do (they move into comet-core later).", type: "list",
    options: LIFE },
  { id: "places", field: "places", title: "Places", about: "In the touched view: fixed keeps every box where the whole space has it; packed lays out only the boxes shown.", type: "choice",
    options: [["fixed", "fixed", "fixed"], ["packed", "packed", "packed"]] },
  { id: "rank", field: "rank", title: "Which comets win", about: "When the comet count shows fewer than all: the busiest over the last 10 s, or the most recently active.", type: "choice",
    options: [["busiest", "busiest", "busiest"], ["recent", "recent", "most recent"]] },
  { id: "grid-motion", field: "grid_motion", title: "Moving dots", about: "The dot grid twinkles slowly, like stars.", type: "switch", options: [[true, "on", "on"], [false, "off", "off"]] },
];

// (Part B2) The Try switches (contract.md, Dec 10 ~04:40): look choices still open, each on at first, kept in shared
// comet.try (not comet-core's settings), written only when one changes.
export const TRY_ROWS = [
  ["arcs", "Launch arcs", "A comet started by another flies out of it along an arc."],
  ["wrappers", "Wrappers in the chain", "node, bun and sh that only run another program fold into its chain (off: each gets a comet)."],
  ["family", "Family dimming", "Hovering or picking a comet dims everything outside its family."],
  ["rest", "Idle agents rest", "An agent doing nothing rests in the strip left of the frame (off: it stays on its last file)."],
  ["own", "Programs' own files as +N", "A program's own files (cargo's ~/.cargo, kiro's ~/.kiro) fold into a +N on its comet (off: they're boxes)."],
  ["sizes", "Sizes by generation", "A comet's size says how far down its family it is (off: all one size)."],
  // (UX1) comet.try.rings, a missing key on.
  ["rings", "Rings", "A thick ring in its comet's hue round every head, a little out from it, dim with a dim head; the one under the pointer brighter, the picked one's white (off: only the picked one's)."],
  // (Part P) Drawn by part A2b: comet.try.lines, a missing key on.
  ["lines", "Lines from the Inspector", "A thin line in each comet's hue runs from its row in the Inspector's list to its head on the map (to the map's edge, pointing at it, when it's off screen)."],
  // (U1) comet.try.glow, off at first (comets.js TRY_OFF): a missing key off. (G1) With every Trail width.
  ["glow", "Glow", "A soft glow round each trail, as in the mockup."],
];
export const TRY_KEYS = TRY_ROWS.map(r => r[0]);
// (G1) The Trail width (the owner, Dec 10 2026: "we have thin trails and thick trails. A person can't have both at the
// same time so the setting should be like I can only choose one"): one choice, shared comet.try.width (comets.js
// widthOf), in the Try section before Glow, instead of the Thin trails and Thick tails switches. Its options: the value,
// the word in its pills' ids, the word shown.
export const WIDTH_ROW = { title: "Trail width", about: "How each comet's trail is drawn: thin, one bright line, each older stretch dimmer by Trail fade (Map); thick, the same line thicker, every comet's; tapered, a solid tail that keeps its width for most of its length and thins toward its end.",
  options: WIDTHS.map(w => [w, w, w]) };
/** (G1) The Trail width now (shared comet.try.width: comets.js WIDTHS, thin at first). */
export const trailWidth = () => widthOf(shared(TRY));
/** (G1) Shared comet.try.width set to W (one of comets.js WIDTHS), written only when it changes; the map redraws at
 * once (main.js lays it out again on a change of comet.try). */
export function setTrailWidth(w) {
  const t = shared(TRY), now = t && typeof t === "object" ? t : {};
  if (WIDTHS.includes(w) && widthOf(now) !== w) setShared(TRY, { ...now, width: w });
}

// (Part P, contract.md Dec 10 ~04:50) Presets: one sets every view setting (VIEW_ROWS, through comet-core settings as
// their rows do) and every Try switch at once; any of them can still be changed, and the Presets row then says
// "custom". The trail's length and the Watch kinds aren't part of one (what's watched costs CPU; a preset is a look).
// Shipped first, then the owner's own, saved by name into ~/.config/comet/presets.json.
// ((H1) And the ticks, shared comet.ticks: TICK_DEFAULTS but what TICKS names.)
// ((G1) And the Trail width, comet.try.width: WIDTH but where WIDTH says.)
const preset = (name, about, settings = {}, off = [], ticks = {}, width = WIDTH) => ({ name, about, settings: { ...DEFAULTS, ...settings },
  try: { ...Object.fromEntries(TRY_KEYS.map(k => [k, !off.includes(k) && !TRY_OFF.includes(k)])), width }, ticks: { ...TICK_DEFAULTS, ...ticks } });
export const PRESETS = [
  preset("Default", "every setting as it comes, every Try switch on"),
  // (Part P2) The first look had no lines from the Inspector either.
  // ((U1) and no glow: it had dotted trails. (G1) Its Trail width tapered. (UX1) Nor rings.)
  preset("Classic", "the first look: dotted trails, fixed places, tapered trails; no launch arcs, wrappers, family dimming, resting, +N, sizes, lines from the Inspector, glow or rings",
    { trail_style: "dots", places: "fixed" }, ["wrappers", "sizes", "arcs", "rest", "own", "family", "lines", "glow", "rings"], {}, "tapered"),
  preset("Calm", "ticks twice as fast (one every 0.5 s), no launch arcs, family dimming on, the grid still", { grid_motion: false }, ["arcs"], { tick_s: 0.5 }),
  preset("Space", "moving dots, nodes 40% and panels 30% see-through; everything else as Default", { grid_motion: true }),
];
// ((FD) And the Trail fade, shared comet.fade: 25% in every shipped one. ((S1) Slide the view, shared comet.slide, is a
// comfort setting as Reduce motion is, the owner's: no preset holds it, picking one leaves it as it is, and it never
// makes the values "custom".) ((GR1) And Dead boxes, shared comet.dead: go in every shipped one; gray is "custom".)
for (const p of PRESETS) { p.fade = FADE; p.dead = "go"; }
// ((TR1) And the see-throughs, shared comet.see.nodes and comet.see.panels: solid in every shipped one but Space's, the
// grid and the stars showing through its boxes (40%) and panels (30%).)
export const SEE_ROWS = [
  { key: "nodes", shared: SEE_NODES, id: "see-nodes", title: "Nodes see-through", treeTitle: "Rows see-through",
    treeAbout: "How much of the dot grid and the stars shows through the fills of the tree's rows (0%: solid). Their names, icons, frames and meters stay solid.", about: "How much of the dot grid and the stars shows through the fills of the boxes, the folders, the project's frame, the outside band and the strip's boxes (0%: solid). Their names, icons, borders and meters stay solid." },
  { key: "panels", shared: SEE_PANELS, id: "see-panels", title: "Panels see-through",
    treeAbout: "How much of the map shows through the fills of both Inspectors, the top bar, the corner controls, the menus and the hint line (0%: solid). Their words and icons stay solid.", about: "How much of the map shows through the fills of the Inspector, the top bar, the corner controls (zoom, comet count, tick slider, nesting), the menus and the hint line (0%: solid). Their words and icons stay solid." },
];
const PRESET_SEE = { Space: { nodes: 0.4, panels: 0.3 } };
for (const p of PRESETS) p.see = { nodes: 0, panels: 0, ...PRESET_SEE[p.name] };
// ((CUR, the owner's bar, contract.md Dec 11 2026 later) And Tint (comet.see.tint), Group numbered folders (comet.try.group)
// and Bursts (comet.bursts): on, on and fan in every shipped one. None holds Map, Travel speed or Slide the view: picking
// one leaves them as they are. In tree mode only Default and Space show (Classic and Calm are the boxes' looks), each with
// its words for the tree.)
for (const p of PRESETS) { p.tint = true; p.group = true; p.bursts = "fan"; }
export const TREE_PRESETS = ["Default", "Space"];
const TREE_ABOUT = { Default: "every setting as it comes", Space: "moving dots, rows 40% and panels 30% see-through, Tint on; everything else as Default" };
for (const p of PRESETS) if (TREE_ABOUT[p.name]) p.treeAbout = TREE_ABOUT[p.name];
/** The shipped presets MAP shows (tree: Default and Space; boxes: all four), then SAVED (the owner's own, in both). */
export const presetsFor = (map, saved = []) => [...PRESETS.filter(p => mapOf(map) !== "tree" || TREE_PRESETS.includes(p.name)), ...saved];
/** Preset P's words in MAP. */
export const aboutOf = (p, map) => mapOf(map) === "tree" ? p.treeAbout ?? p.about : p.about;
/** Preset P's see-throughs ({nodes, panels}, each a share: a missing or bad one 0). */
export const seesOf = p => ({ nodes: seeOf(p?.see?.nodes), panels: seeOf(p?.see?.panels) });
const seesNow = () => ({ nodes: seeOf(shared(SEE_NODES)), panels: seeOf(shared(SEE_PANELS)) });
const seesAlike = (a, b) => a.nodes === b.nodes && a.panels === b.panels;
export const PRESETS_DIR = "/.config/comet", PRESETS_FILE = `${PRESETS_DIR}/presets.json`;
export const NAME_MAX = 24;
// (Part P2) Esc while a preset's name is typed cancels the typing and keeps the window. Herdr binds escape to
// overlay.close in its "Overlay" context; this binding's context is declared by the window's focused root only
// while a name is typed, a deeper context, so it wins there (as RAM's search window does; cx.bind_keys from init).
export const NAME_CONTEXT = "CometPresetName", UNNAME = "comet_settings.unname";
export const BINDINGS = [{ keystroke: "escape", action: UNNAME, context: NAME_CONTEXT }];
const reserved = name => name.toLowerCase() === "custom" || PRESETS.some(p => p.name.toLowerCase() === name.toLowerCase());
// The same values: every view setting and every Try switch.
// ((H1) and the ticks; (GR1) and Dead boxes.)
const TICK_KEYS = ["start", "feed", "tick_s"];
export const same = (p, c) => VIEW_ROWS.every(v => p.settings[v.field] === c.settings[v.field]) && TRY_KEYS.every(k => p.try[k] === c.try[k]) && widthOf(p.try) === widthOf(c.try)
  && TICK_KEYS.every(k => ticksOf(p.ticks)[k] === ticksOf(c.ticks)[k]) && deadOf(p.dead) === deadOf(c.dead);
// ((CUR) Whether preset P holds the values C in MAP: in tree mode the ones its settings show there (Dead boxes, Group
// numbered folders, Cable width (thin or thick: tapered draws thin), Glow, Moving dots, the see-throughs, Tint, Bursts, the
// ticks, Programs' own files, Which comets win, Trail fade); in boxes mode every view setting and Try switch, the ticks, Dead
// boxes, Trail fade, the see-throughs and Tint. C: { settings, try, ticks, dead, fade, see, tint, group, bursts }.)
const cableOf = t => widthOf(t) === "thick" ? "thick" : "thin";
export function sameIn(map, p, c) {
  if (!(TICK_KEYS.every(k => ticksOf(p.ticks)[k] === ticksOf(c.ticks)[k]) && deadOf(p.dead) === deadOf(c.dead) && fadeOf(p.fade) === fadeOf(c.fade)
    && seesAlike(seesOf(p), seesOf(c)) && tintOf(p.tint) === tintOf(c.tint))) return false;
  if (mapOf(map) !== "tree") return same(p, c);
  return p.settings.rank === c.settings.rank && p.settings.grid_motion === c.settings.grid_motion && tryOn(p.try, "glow") === tryOn(c.try, "glow")
    && tryOn(p.try, "own") === tryOn(c.try, "own") && cableOf(p.try) === cableOf(c.try) && (p.group !== false) === (c.group !== false) && burstsOf(p.bursts) === burstsOf(c.bursts);
}
// A saved preset in words: how it differs from Default ((CUR) in MAP: tree mode's words name what tree mode shows).
const differs = (p, map = "boxes") => {
  const d = [], tree = mapOf(map) === "tree";
  // ((FD) The Trail fade against its 25%.)
  if (fadeOf(p.fade) !== FADE) d.push(`trail fade ${pct(fadeOf(p.fade))}`);
  // ((TR1) The see-throughs against solid.)
  for (const r of SEE_ROWS) if (seesOf(p)[r.key] > 0) d.push(`${(tree ? r.treeTitle ?? r.title : r.title).toLowerCase()} ${pct(seesOf(p)[r.key])}`);
  for (const v of VIEW_ROWS) if ((!tree || TREE_VIEW.includes(v.field)) && p.settings[v.field] !== DEFAULTS[v.field]) d.push(`${v.title.toLowerCase()} ${v.options.find(o => o[0] === p.settings[v.field])?.[2]}`);
  // ((U1) Against each switch's own start: the glow is off at first, so a preset with it on says so.)
  for (const [k, title] of TRY_ROWS) if ((!tree || k === "glow") && p.try[k] !== !TRY_OFF.includes(k)) d.push(`${title.toLowerCase()} ${p.try[k] ? "on" : "off"}`);
  // ((CUR) In tree mode: Programs' own files shown, the cable thick.)
  if (tree && !tryOn(p.try, "own")) d.push("programs' own files shown");
  if (tree && cableOf(p.try) !== "thin") d.push("cable width thick");
  // ((G1) The Trail width against its thin.)
  if (!tree && widthOf(p.try) !== WIDTH) d.push(`trail width ${widthOf(p.try)}`);
  // ((CUR) Tint against its on; in tree mode Group numbered folders and Bursts too.)
  if (!tintOf(p.tint)) d.push("tint off");
  if (tree && p.group === false) d.push("numbered folders not grouped");
  if (tree && burstsOf(p.bursts) !== "fan") d.push(`bursts ${burstsOf(p.bursts)}`);
  // ((H1) The ticks against theirs.)
  const t = ticksOf(p.ticks);
  if (t.start !== TICK_DEFAULTS.start) d.push(`${t.start} ticks to start`);
  if (t.feed !== TICK_DEFAULTS.feed) d.push(`${t.feed} ticks a touch`);
  if (t.tick_s !== TICK_DEFAULTS.tick_s) d.push(t.tick_s === null ? "ticks stopped" : `a tick every ${tickWords(t.tick_s)}`);
  // ((GR1) Dead boxes against go.)
  if (deadOf(p.dead) !== "go") d.push("dead boxes gray");
  return d.length ? d.join(", ") : "the same as Default";
};
// One entry of presets.json as a preset: a value it doesn't hold (or one no row offers) is the default; a Try switch
// it doesn't name is on. Null: not a preset (no name, too long, or a shipped one's name).
const fromFile = e => {
  if (!e || typeof e !== "object" || typeof e.name !== "string") return null;
  const name = e.name.trim(), s = e.settings && typeof e.settings === "object" ? e.settings : {}, t = e.try && typeof e.try === "object" ? e.try : {};
  // ((Fix 2) Its length in characters, as typing counts it: an emoji is one.)
  if (!name || [...name].length > NAME_MAX || reserved(name)) return null;
  const p = { name, saved: true, settings: Object.fromEntries(VIEW_ROWS.map(v => [v.field, v.options.some(o => o[0] === s[v.field]) ? s[v.field] : DEFAULTS[v.field]])),
    try: { ...Object.fromEntries(TRY_KEYS.map(k => [k, tryOn(t, k)])), width: widthOf(t) }, ticks: ticksOf(e.ticks) };
  // ((FD) Its Trail fade: one it doesn't hold, or a bad one, 25%. (GR1) Its Dead boxes: none or a bad one, go.)
  p.fade = fadeOf(e.fade);
  // ((TR1) Its see-throughs: one it doesn't hold, or a bad one, solid.)
  p.see = seesOf(e);
  p.dead = deadOf(e.dead);
  // ((CUR) Its Tint (none or a bad one: on), Group numbered folders (none: on) and Bursts (none or a bad one: fan).)
  p.tint = tintOf(e.tint);
  p.group = e.group !== false;
  p.bursts = burstsOf(e.bursts);
  p.about = differs(p);
  p.treeAbout = differs(p, "tree");
  return p;
};
// presets.json as it is now: {text (null: none yet), doc, list}, or {problem} for a file left as it is.
export async function readPresets() {
  let text;
  try { text = await readTextFile(home() + PRESETS_FILE); } catch (e) { return { problem: `~${PRESETS_FILE} can't be read (${hostWords(e)}), so it's left as it is.` }; }
  if (text === null) return { text: null, doc: { presets: [] }, list: [] };
  let doc;
  // ((Fix 2) A leading UTF-8 byte order mark, as some editors write, isn't JSON's: it's skipped. The text as read is
  // what a write expects to find.)
  try { doc = JSON.parse(text.replace(/^\uFEFF/, "")); } catch (_) { return { problem: `~${PRESETS_FILE} doesn't parse, so it's left as it is: mend it or move it away to save presets.` }; }
  if (!doc || typeof doc !== "object" || Array.isArray(doc) || !Array.isArray(doc.presets)) return { problem: `~${PRESETS_FILE} isn't a list of presets ({"presets": [...]}), so it's left as it is.` };
  const list = [];
  for (const p of doc.presets.map(fromFile)) if (p && !list.some(x => x.name.toLowerCase() === p.name.toLowerCase())) list.push(p);
  return { text, doc, list };
}
// Changes presets.json: EDIT(the file's list) gives the new list. The folder is checked first: readTextFile on it is
// refused as "Not a regular file" when it's a folder, and gives null when it isn't there (Herdr's writeTextFile
// then makes it, as comet-core does for its own settings; v0.1.21 src/mod_files.rs); a file in its place is said.
// A file changed meanwhile is read again (up to 3 tries, as Herdr's own settings window does). {list} or {problem}.
export async function changePresets(edit) {
  let dir;
  try { dir = await readTextFile(home() + PRESETS_DIR); } catch (e) { dir = /Not a regular file/.test(hostWords(e)) ? false : { why: hostWords(e) }; }
  if (typeof dir === "string") return { problem: `~${PRESETS_DIR} is a file, not a folder: presets can't be saved there.` };
  if (dir && dir.why) return { problem: `~${PRESETS_DIR} can't be used (${dir.why}): presets can't be saved there.` };
  for (let i = 0; ; i++) {
    const r = await readPresets();
    if (r.problem) return r;
    const doc = { ...r.doc, presets: edit(r.doc.presets) };
    try {
      await writeTextFile(home() + PRESETS_FILE, `${JSON.stringify(doc, null, 2)}\n`, r.text);
      return readPresets();
    } catch (e) {
      if (i < 2 && /changed/.test(hostWords(e))) continue;
      return { problem: `~${PRESETS_FILE} wasn't written (${hostWords(e)}).` };
    }
  }
}
const named = name => e => e && typeof e === "object" && typeof e.name === "string" && e.name.trim().toLowerCase() === name.toLowerCase();
// (Fix 2) A preset that didn't go through, in words for the window's problem place: FAILED the command's answer that
// failed (null: none did), SET and REFUSED the settings set and those comet-core here doesn't have, LEFT those not
// run from the failed one on, TRIES whether its Try switches would change (written only when every command went through).
const partWords = (p, failed, set, refused, left, tries, platform) => {
  const name = shown(p.name), all = xs => xs.join(", ");
  if (!failed) return { line: `${name} was applied only in part`, hint: `comet-core here doesn't have ${all(refused)} yet, so the monitor uses ${refused.length > 1 ? "their defaults" : "its default"} \u00b7 the rest is set` };
  const why = failed.code === "timeout" ? `comet-core took longer than ${failed.secs} s to answer and was stopped` : trouble(failed.code, failed, platform).hint;
  const not = [...refused, ...left, ...(tries ? ["the Try switches"] : [])];
  return { line: set.length ? `${name} was applied only in part` : `${name} wasn't applied`, hint: `${why}${set.length ? ` \u00b7 set: ${all(set)}` : ""} \u00b7 not set: ${all(not)}` };
};

export function openSettings() {
  const at = Date.now();
  setShared(SETTINGS_TOP, at);
  openOverlay({ mod: "comet", kind: "dialog", width: 0.64, height: 0.62, props: { role: "settings", at } });
}

const stop = (_e, cx) => cx.stop_propagation();
const objOf = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};

export class SettingsWindow {
  constructor(cx, p) {
    this.at = p?.at ?? 0;
    this.section = 0;
    this.answer = null;
    this.problem = null;
    this.busy = false;
    this.hover = null;
    this.leaving = false;
    this.platform = hostWindow()?.platform ?? "macos";
    // (Part B2) The view settings comet-core refused (an engine before them): their rows say so.
    this.refused = new Set();
    // (Part P) The saved presets (presets.json, read as the window opens), what's wrong with that file (left as it
    // is), the preset picked or saved last (lit while the values are still its own), the name being typed (null:
    // not saving), the saved preset whose ✕ asks to be clicked again, and what the last save or delete did.
    this.saved = [];
    this.fileProblem = null;
    this.picked = null;
    this.naming = null;
    this.deleting = null;
    this.presetWords = null;
    this.handle = cx.focus_handle();
    this.handle.focus();
    try { cx.bind_keys?.(BINDINGS); } catch (_) { /* Esc then closes the window while naming, as Herdr's does */ }
    // ((FP) Whether Whole Mac records the terminals serve kept: the track answer's why (status's track_why), read once as
    // the window opens, before the settings (an engine before Whole Mac refuses track: no line).)
    this.trackWhy = null;
    if (!checking()) cx.spawn(async cx => { const a = await core(trackArgs()); this.trackWhy = trackWhy(a); if (this.trackWhy) cx.notify(); });
    if (!checking()) cx.spawn(async cx => this.ask(["settings"], cx));
    if (!checking()) cx.spawn(async cx => { const r = await readPresets(); this.took(r); cx.notify(); });
  }

  // (Part P) presets.json as read or written: its list, or what's wrong with it (the list as it was).
  took(r) {
    if (r.problem) this.fileProblem = r.problem;
    else { this.saved = r.list; this.fileProblem = null; }
  }
  presets() { return presetsFor(mapOf(shared(MAP)), this.saved); }
  // The values now: the view settings as comet-core gave them (the default where it has none), the Try switches.
  current() {
    const a = this.answer, t = shared(TRY), now = t && typeof t === "object" ? t : {};
    return { settings: Object.fromEntries(VIEW_ROWS.map(v => [v.field, a && v.field in a ? a[v.field] : DEFAULTS[v.field]])),
      try: { ...Object.fromEntries(TRY_KEYS.map(k => [k, tryOn(now, k)])), width: widthOf(now) }, ticks: ticksOf(shared(TICKS)), dead: deadOf(shared(DEAD)),
      // ((CUR) And the Trail fade, the see-throughs, Tint, Group numbered folders and Bursts, as presets hold them.)
      fade: fadeOf(shared(FADE_KEY)), see: seesNow(), tint: tintOf(shared(SEE_TINT)), group: groupOf(now), bursts: burstsOf(shared(BURSTS_KEY)) };
  }
  // The preset the values are (the one picked or saved last first); null: custom; undefined: comet-core not read yet.
  presetNow() {
    if (!this.answer) return undefined;
    const c = this.current(), all = this.presets(), last = all.find(p => p.name === this.picked);
    // ((FD) The Trail fade too: another one than a preset's is "custom".)
    // ((S1) Not Slide the view: no preset holds it.)
    // ((TR1) And the see-throughs. (CUR) And Tint; in tree mode only what tree mode shows (sameIn).)
    const map = mapOf(shared(MAP)), alike = p => sameIn(map, p, c);
    return last && alike(last) ? last : all.find(alike) ?? null;
  }
  // Picking one: each view setting that differs, one comet-core settings command at a time as the rows run them
  // (comet.settings.at once at the end), then its Try switches (comet.try, written only if one changes). (Fix 2) The
  // Try switches only once every command has gone through (a setting comet-core here doesn't have yet is said and
  // left to the default); a command that fails stops the batch, and the window says which preset was applied only in
  // part, and why, where it says what went wrong. An old problem doesn't stop a batch: it's cleared first.
  pick(p, cx) {
    if (this.busy || !this.answer) return;
    this.picked = p.name; this.deleting = null; this.presetWords = null;
    const tries = () => {
      // ((CUR) Group numbered folders with them, in comet.try.)
      const t = shared(TRY), now = t && typeof t === "object" ? t : {}, group = p.group !== false;
      if (TRY_KEYS.some(k => tryOn(now, k) !== p.try[k]) || widthOf(now) !== widthOf(p.try) || groupOf(now) !== group) setShared(TRY, { ...now, ...p.try, width: widthOf(p.try), ...(groupOf(now) !== group ? { group } : {}) });
      // ((H1) Its ticks, written only if one changes. (GR1) Its Dead boxes likewise.)
      const want = ticksOf(p.ticks), had = ticksOf(shared(TICKS)); if (TICK_KEYS.some(k => want[k] !== had[k])) setShared(TICKS, want);
      this.putDead(p.dead);
      // ((CUR) Its Tint and Bursts, each only on a change. Never Map, Travel speed or Slide the view.)
      this.putTint(p.tint); this.putBursts(p.bursts);
    };
    const c = this.current(), cmds = [], changes = TRY_KEYS.some(k => c.try[k] !== p.try[k]) || widthOf(c.try) !== widthOf(p.try) || TICK_KEYS.some(k => ticksOf(c.ticks)[k] !== ticksOf(p.ticks)[k]) || deadOf(c.dead) !== deadOf(p.dead)
      || c.group !== (p.group !== false) || c.tint !== tintOf(p.tint) || c.bursts !== burstsOf(p.bursts);
    for (const v of VIEW_ROWS) if (p.settings[v.field] !== c.settings[v.field]) cmds.push(["settings", v.id, v.options.find(o => o[0] === p.settings[v.field])[1]]);
    // (Merge 4, review 3) Try switches alone: no command, so a preset's words from before (applied only in part) go
    // now; a problem comet-core gave stays, since nothing has asked it again.
    if (!cmds.length) { if (this.problem?.code === "preset") this.problem = null; tries(); this.putFade(p.fade); this.putSees(p); return; }
    this.problem = null;
    this.busy = true;
    cx.spawn(async cx => {
      const batch = { changed: false }, set = [], refused = [], title = args => VIEW_ROWS.find(v => v.id === args[1]).title.toLowerCase();
      let failed = null, left = [];
      for (const [i, args] of cmds.entries()) {
        const a = await this.ask(args, cx, batch);
        if (this.problem) { failed = this.problem; left = cmds.slice(i).map(title); break; }
        (a.ok ? set : refused).push(title(args));
      }
      // ((LM1) Carrying the last answer: every copy of the monitor draws it at once, asking nothing.)
      if (batch.changed) setShared(SETTINGS_AT, { at: Date.now(), answer: this.answer });
      if (!failed) { tries(); this.putFade(p.fade); this.putSees(p); }
      if (failed || refused.length) { this.problem = { code: "preset", ...partWords(p, failed, set, refused, left, changes, this.platform) }; cx.notify(); }
    });
  }
  // Saving the values now under NAME (one of that name is replaced), or deleting a saved one.
  save(cx) {
    const name = (this.naming ?? "").trim();
    if (!name || this.busy || !this.answer) return;
    if (reserved(name)) { this.presetWords = { warn: true, text: `${shown(name)} is a shipped preset's name: pick another one.` }; return; }
    const c = this.current();
    this.busy = true;
    cx.spawn(async cx => {
      const r = await changePresets(list => [...list.filter(e => !named(name)(e)), { name, settings: c.settings, try: c.try, ticks: c.ticks, fade: fadeOf(shared(FADE_KEY)), see: seesNow(), dead: c.dead,
        tint: c.tint, group: c.group, bursts: c.bursts }]);
      this.busy = false; this.took(r);
      if (!r.problem) { this.naming = null; this.picked = name; this.presetWords = { text: `Saved ${shown(name)} in ~${PRESETS_FILE}.` }; }
      cx.notify();
    });
  }
  remove(p, cx) {
    if (this.busy) return;
    if (this.deleting !== p.name) { this.deleting = p.name; return; }
    this.deleting = null; this.busy = true;
    cx.spawn(async cx => {
      const r = await changePresets(list => list.filter(e => !named(p.name)(e)));
      this.busy = false; this.took(r);
      if (!r.problem) this.presetWords = { text: `Deleted ${shown(p.name)} from ~${PRESETS_FILE}.` };
      cx.notify();
    });
  }

  // One comet-core settings command; its answer is what the window shows. (A preset's commands share one BATCH:
  // comet.settings.at is written once, after the last.)
  async ask(args, cx, batch = null) {
    this.busy = true;
    const a = await core(args);
    this.busy = false;
    const view = VIEW_ROWS.find(r => r.id === args[1]);
    if (a.ok && a.answer.kind === "settings") {
      this.answer = a.answer; this.problem = null;
      if (view) this.refused.delete(view.id);
      // (A change: every copy of the monitor takes the settings again, shared comet.settings.at: (LM1) it carries comet-core's
      // answer, so each draws the new values at once, asking nothing.)
      if (args.length > 1) { if (batch) batch.changed = true; else setShared(SETTINGS_AT, { at: Date.now(), answer: a.answer }); }
    } else if (view && !a.ok && a.code === "bad_args") this.refused.add(view.id);
    else this.problem = a.ok ? { code: "garbled", message: `comet-core answered ${a.answer.kind}` } : a;
    cx.notify();
    return a;
  }
  change(args, cx) {
    if (this.busy) return;
    cx.spawn(async cx => this.ask(["settings", ...args], cx));
  }

  // The sections, each a list of rows: { id, title, about, kind: "switch"|"steps", on, can, act }.
  sections() {
    const a = this.answer;
    const kinds = (a?.kinds ?? []).map(k => {
      // ((FTop) Off, the engine doesn't record it: it says so where an on kind's count is.)
      const rate = !k.on ? NOT_RECORDED : Number.isFinite(k.rate) ? `${num(k.rate)} events a second` : null;
      const cost = [k.cost, rate].filter(Boolean).join(" \u00b7 ");
      const can = k.installed || k.on;
      return { id: `kind-${k.kind}`, title: k.name[0].toUpperCase() + k.name.slice(1), about: ABOUT[k.kind] ?? "", cost,
        note: k.installed ? null : "Its watcher isn't installed, so it can't be switched on.", type: "switch", on: Boolean(k.on), can,
        act: cx => this.change(["kind", k.kind, k.on ? "off" : "on"], cx) };
    });
    const trail = a?.trail ?? 8;
    return [
      { id: "watch", name: "Watch", icon: ICON.eye, about: "The kinds of events comet watches besides the default ones. One watcher serves every space, so a kind costs the same whichever space shows it.",
        rows: kinds },
      { id: "map", name: "Map", icon: ICON.gear, about: "How the map draws what happened.",
        rows: this.mapRows([{ id: "trail", title: "Trail length", about: "How many of its last files each circle's trail shows, however long ago: more shows a more detailed trail.",
          cost: `${TRAIL_MIN} to ${TRAIL_MAX}, ${8} at first`, type: "steps", value: trail, can: true,
          less: cx => trail > TRAIL_MIN && this.change(["trail", String(trail - 1)], cx),
          more: cx => trail < TRAIL_MAX && this.change(["trail", String(trail + 1)], cx) }, ...this.viewRows(a), this.slideRow()]) },
      // (H1) The ticks: a box's life (shared comet.ticks, written only when one changes; the map's slider is the tick).
      { id: "ticks", name: "Ticks", icon: ICON.plus, about: "A box lives on ticks: a new one starts with some, each touch feeds it more (three times the start at most), one is taken every tick, and at 0 it dies.", local: true,
        rows: this.tickRows() },
      { id: "try", name: "Try", icon: ICON.plus, about: "Look choices still open: switch one off to see the map without it. Each is on at first but Glow; Trail width is thin at first.", local: true,
        rows: this.tryRows() },
    // ((CUR, the owner's bar) Tree mode: Watch and Map, every setting on Map's page (the ticks there too); no Try.)
    ].filter(s => mapOf(shared(MAP)) !== "tree" || s.id === "watch" || s.id === "map");
  }
  // The Try rows: a switch each (comet.try.<key>), (G1) and the Trail width's choice (comet.try.width) before Glow.
  tryRows() {
    const t = shared(TRY), now = t && typeof t === "object" ? t : {};
    const rows = TRY_ROWS.map(([key, title, about]) => {
      const on = tryOn(now, key);
      return { id: `try-${key}`, title, about, type: "switch", on, can: true, act: _cx => setShared(TRY, { ...now, [key]: !on }) };
    });
    const O = WIDTH_ROW.options, at = WIDTHS.indexOf(widthOf(now)), set = (i, _cx) => { if (O[i]) setTrailWidth(O[i][0]); };
    rows.splice(rows.findIndex(r => r.id === "try-glow"), 0, { id: "try-width", title: WIDTH_ROW.title, about: WIDTH_ROW.about,
      cost: `${O.map(o => o[2]).join(", ")} \u00b7 ${WIDTH} at first`, note: null, type: "choice", options: O, at, value: O[at][2], can: true,
      set, act: cx => set((at + 1) % O.length, cx) });
    return rows;
  }
  // (H1) The Ticks rows: start, feed and the tick, each a list of its steps (view.js), written into comet.ticks.
  // ((CUR) TREE: the tree's words (a row, not a box), for Settings › Map in tree mode.)
  tickRows(tree = false) {
    const T = ticksOf(shared(TICKS)), put = (k, v) => { const t = shared(TICKS), now = t && typeof t === "object" ? t : {}; if (ticksOf(now)[k] !== v) setShared(TICKS, { ...now, [k]: v }); };
    const row = (id, k, title, about, steps, word) => {
      const at = Math.max(0, steps.indexOf(T[k])), set = (i, _cx) => { if (i >= 0 && i < steps.length) put(k, steps[i]); };
      return { id, title, about, cost: `${steps.map(word).join(", ")} \u00b7 ${word(TICK_DEFAULTS[k])} at first`, note: null, type: "list",
        options: steps.map(v => [v, v === null ? "stopped" : String(v), word(v)]), at, value: word(steps[at]), can: true,
        set, act: cx => set((at + 1) % steps.length, cx), less: cx => at > 0 && set(at - 1, cx), more: cx => at < steps.length - 1 && set(at + 1, cx) };
    };
    const box = tree ? "row" : "box";
    return [
      row("ticks-start", "start", `Ticks a new ${box} starts with`, `An untouched new ${box} lives this many ticks; a ${box} holds ${mostOf(T)} at most (three times this).`, START_STEPS, v => `${v}`),
      row("ticks-feed", "feed", "Ticks a touch feeds", `Each touch of a ${box} gives it this many more ticks.`, FEED_STEPS, v => `${v}`),
      row("ticks-tick", "tick_s", "A tick every", `How often a ${box} loses a tick: the slider beside the comet count is the same (a click on one of its notches). Stopped: no ${box} dies.`, TICK_STEPS, tickWords),
    ];
  }
  // (Part B2) The view settings' rows: each value as the answer gives it (an engine without it: the default, said).
  viewRows(a) {
    return VIEW_ROWS.map(v => {
      const has = a && v.field in a, value = has ? a[v.field] : DEFAULTS[v.field];
      let at = v.options.findIndex(o => o[0] === value);
      if (at < 0) at = v.options.findIndex(o => o[0] === DEFAULTS[v.field]);
      const set = (i, cx) => { const o = v.options[i]; if (o && i !== at) this.change([v.id, o[1]], cx); };
      const note = this.refused.has(v.id) || (a && !has) ? "comet-core here doesn't have this setting yet: the monitor uses the default." : null;
      return { id: v.id, title: v.title, about: v.about, cost: `${v.options.map(o => o[2]).join(", ")} \u00b7 ${v.options.find(o => o[0] === DEFAULTS[v.field])[2]} at first`,
        note, type: v.type, options: v.options, at, value: v.options[at][2], on: v.type === "switch" ? v.options[at][0] === true : undefined, can: true,
        set, act: cx => set((at + 1) % v.options.length, cx), less: cx => at > 0 && set(at - 1, cx), more: cx => at < v.options.length - 1 && set(at + 1, cx) };
    // ((TR1) The see-throughs right after Moving dots. (GR1) Dead boxes right after Places.)
    }).flatMap(r => r.id === "trail-style" ? [r, this.fadeRow()] : r.id === "places" ? [r, this.deadRow()] : r.id === "grid-motion" ? [r, ...SEE_ROWS.map(x => this.seeRow(x)), this.tintRow()] : [r]);
  }
  // ((FT, the owner's bar, contract.md Dec 11 2026 later) Settings › Map in tree mode: Map first (tree | boxes, shared
  // comet.map), Group numbered folders right after Dead boxes (comet.try.group, on when absent); the boxes' own rows
  // (Trail length, Trail style, Trail fade, Places) hidden there. In boxes mode the rows as before, Map before Slide the view.)
  mapRows(rows) {
    if (mapOf(shared(MAP)) !== "tree") return rows.flatMap(r => r.id === "slide" ? [this.mapRow(), r] : [r]);
    return this.treeRows(rows);
  }
  // ((CUR, the owner's bar, contract.md Dec 11 2026 later) Settings › Map in tree mode, curated: the Look menu's items in
  // its order (Map, Dead boxes, Group numbered folders, Cable width, Glow, Moving dots, Rows and Panels see-through, Tint,
  // Bursts), then the ticks (start, feed, tick), Programs' own files, Slide the view, Which comets win, Travel speed and
  // Trail fade. Every either/or setting one choice row. ROWS: the boxes' list (Moving dots, Which comets win and Slide the
  // view taken from it); the rest made here with the tree's words.)
  treeRows(rows) {
    const by = id => rows.find(r => r.id === id);
    // ((C2, round 2) The tree from /: the round 2 rows first (round2Rows); the Map choice, Dead boxes and the ticks gone from
    // the window (row life and fold back replace them; boxes mode keeps its own rows).)
    return [...this.round2Rows(), this.groupRow(), this.cableRow(), this.glowRow(), by("grid-motion"), ...SEE_ROWS.map(x => this.seeRow(x, true)), this.tintRow(true),
      // ((P1) Not Slide the view: it's the free map's, which tree mode doesn't have.)
      this.burstsRow(), this.ownRow(), by("rank"), this.travelRow(), this.fadeRow(true)].filter(Boolean);
  }
  // ((C2, round 2: contract.md "the tree from /") Row life (shared comet.rowlife, seconds: 10 at first; the stepper in the
  // tree's bottom-left corner is the same), Old rows fold to (comet.foldto: the top, 1, 2 or 3 levels; 1), History
  // (comet.history: off to 30 min; 5 min), Safety limit (comet.safety: on unless false), Text size in comet's own layout
  // and in panes (L2's comet.text.<form>: 80% to 160%; 100%). Each written only on a change.)
  round2Rows() {
    const put = (key, v, now) => { if (v !== now) setShared(key, v); };
    const life = rowLifeOf(shared(ROWLIFE_KEY)), fold = foldToOf(shared(FOLDTO_KEY)), hist = historyOf(shared(HISTORY_KEY)), safe = safetyOf(shared(SAFETY_KEY));
    const rows = [
      this.ownList("rowlife", "Row life", "How long a row stays after its last touch: its meter is the life it has left, then it fades out. A touch gives it the whole life again. The stepper in the tree's bottom-left corner sets it too.",
        ROWLIFE_STEPS.map(x => [x, String(x), lifeWords(x)]), ROWLIFE_STEPS.indexOf(life), lifeWords(ROWLIFE), x => put(ROWLIFE_KEY, x, life)),
      this.ownChoice("foldto", "Old rows fold to", "What stays of the tree once its rows' life runs out, gray: the top (nothing but / and the spaces' folders), or the first 1, 2 or 3 levels of each tree. Folders you opened stay open until you close them.",
        FOLDTO_STEPS.map(x => [x, String(x), foldWords(x)]), FOLDTO_STEPS.indexOf(fold), foldWords(FOLDTO), x => put(FOLDTO_KEY, x, fold)),
      this.ownList("history", "History", "How long each Inspector's lower half keeps what ended: the processes that ran and the files whose rows' life ran out, dimmed, reading how long ago. Off: no history. Kept in memory for each comet view.",
        HISTORY_STEPS.map(x => [x, String(x), historyWords(x)]), HISTORY_STEPS.indexOf(hist), historyWords(HISTORY), x => put(HISTORY_KEY, x, hist)),
      this.ownChoice("safety", "Safety limit", "When comet's own work for a picture takes over about 30 ms, it first updates the tree at most every 0.2 s, then shows each folder's newest rows with +N more; it steps back when the work fits. The hint line says when it's on.",
        [[true, "on", "on"], [false, "off", "off"]], safe ? 0 : 1, "on", x => put(SAFETY_KEY, x, safe)),
    ];
    for (const [form, word] of [["layout", "comet's own layout"], ["pane", "panes"]]) {
      const key = textKey(form), v = textOf(shared(key));
      rows.push(this.ownList(`text-${form}`, `Text size in ${word}`, `How big the tree's rows and the Inspectors' words are in ${word} (the Aa control in the tree's corner sets it too).`,
        TEXT_STEPS.map(x => [x, String(Math.round(x * 100)), textWords(x)]), Math.max(0, TEXT_STEPS.findIndex(x => Math.abs(x - v) < 1e-9)), textWords(TEXT), x => put(key, x, v)));
    }
    return rows;
  }
  // ((C2) A stepped row of the monitor's own (no comet-core command), as ownChoice's with a - + stepper.)
  ownList(id, title, about, options, at, first, put) {
    return { ...this.ownChoice(id, title, about, options, at, first, put), type: "list", words: ["less", "more"] };
  }
  // ((CUR) A choice row of the monitor's own (no comet-core command): OPTIONS [value, word in its pills' ids, word shown],
  // AT the one set, PUT(value) writing it (only on a change).)
  ownChoice(id, title, about, options, at, first, put) {
    const set = (i, _cx) => { if (i >= 0 && i < options.length && i !== at) put(options[i][0]); };
    return { id, title, about, cost: `${options.map(o => o[2]).join(", ")} \u00b7 ${first} at first`, note: null, type: "choice", options, at: Math.max(0, at), value: options[Math.max(0, at)][2], can: true,
      set, act: cx => set((at + 1) % options.length, cx), less: cx => set(at - 1, cx), more: cx => set(at + 1, cx) };
  }
  // ((CUR) Cable width: thin or thick (the Trail width's two, comet.try.width; tapered stays the boxes' and draws thin).)
  cableRow() {
    const now = objOf(shared(TRY)), O = [["thin", "thin", "thin"], ["thick", "thick", "thick"]];
    return this.ownChoice("width", "Cable width", "How each process's cable from the prism to its folder is drawn: thin, one bright line; thick, the same line thicker. The Look menu switches it too.",
      O, cableOf(now) === "thick" ? 1 : 0, "thin", v => setTrailWidth(v));
  }
  // ((CUR) Glow: comet.try.glow, off at first.)
  glowRow() {
    const now = objOf(shared(TRY)), on = tryOn(now, "glow");
    return { id: "glow", title: "Glow", about: "A soft glow round each cable. The Look menu switches it too.", cost: "on, off \u00b7 off at first", note: null, type: "switch",
      options: [[true, "on", "on"], [false, "off", "off"]], at: on ? 0 : 1, value: on ? "on" : "off", on, can: true,
      set: (i, _cx) => { if ((i === 0) !== on) setShared(TRY, { ...now, glow: i === 0 }); }, act: _cx => setShared(TRY, { ...now, glow: !on }) };
  }
  // ((CUR) Bursts: fan or split (shared comet.bursts, fan at first; the flow draws them).)
  burstsRow() {
    const v = burstsOf(shared(BURSTS_KEY));
    return this.ownChoice("bursts", "Bursts", "When a process touches 5 or more places in one picture. Fan: small comets fly from its exit to every folder it touched at once. Split: its comet flies to the first folder, then small comets fly from there to the others. Their trails are dotted. The Look menu switches it too.",
      BURSTS.map(x => [x, x, x]), BURSTS.indexOf(v), "fan", x => this.putBursts(x));
  }
  putBursts(v) { const b = burstsOf(v); if (b !== burstsOf(shared(BURSTS_KEY))) setShared(BURSTS_KEY, b); }
  // ((CUR) Programs' own files: fold (comet.try.own on, at first) or show.)
  ownRow() {
    const now = objOf(shared(TRY)), on = tryOn(now, "own");
    return this.ownChoice("own", "Programs' own files", "A program's own files (cargo's ~/.cargo, kiro's ~/.kiro and its logs) fold into a +N on its row in the process Inspector, so the tree shows what it works on. Show: they're rows of the tree too. A sensitive file is never folded.",
      [[true, "fold", "fold"], [false, "show", "show"]], on ? 0 : 1, "fold", x => { const t = objOf(shared(TRY)); if (tryOn(t, "own") !== x) setShared(TRY, { ...t, own: x }); });
  }
  // ((CUR) Travel speed: Auto or 1, 2, 4, 8 places a second (shared comet.travel, Auto at first). Presets leave it alone.)
  travelRow() {
    const v = speedOf(shared(SPEED_KEY));
    return this.ownChoice("travel", "Travel speed", "How fast a comet travels from place to place. Auto: at the places' own timing, faster while it's over a second behind, never over 2 s behind. A number: that many places a second, however fast they happened. Presets leave it as it is.",
      SPEEDS.map(x => [x, String(x), x === "auto" ? "Auto" : String(x)]), SPEEDS.indexOf(v), "Auto", x => { if (speedOf(x) !== speedOf(shared(SPEED_KEY))) setShared(SPEED_KEY, speedOf(x)); });
  }
  mapRow() {
    const v = mapOf(shared(MAP)), at = MAP_CHOICES.indexOf(v), set = (i, _cx) => { if (i >= 0 && i < MAP_CHOICES.length && i !== at) setShared(MAP, MAP_CHOICES[i]); };
    return { id: "map", title: "Map", about: "Tree: one row per folder or file, like a file tree, with the flow beside it (the prism, each comet's cable to the folder it touches). Boxes: the folders as boxes of files, as before. The Look menu switches it too.",
      cost: "tree, boxes \u00b7 tree at first", note: null, type: "choice", options: MAP_CHOICES.map(x => [x, x, x]), at, value: v, can: true,
      set, act: cx => set((at + 1) % MAP_CHOICES.length, cx), less: cx => set(at - 1, cx), more: cx => set(at + 1, cx) };
  }
  groupRow() {
    const t = shared(TRY), now = t && typeof t === "object" ? t : {}, on = groupOf(now);
    return { id: "group", title: "Group numbered folders", about: "Sibling folders whose names differ only in their numbers (3 or more alive, such as a test's temporary folders) share one row, prefix-\u2026 \u00d7N, its +N what's inside them. The Look menu switches it too.",
      type: "switch", on, can: true, act: _cx => setShared(TRY, { ...now, group: !on }) };
  }
  // (GR1) Dead boxes (shared comet.dead, the monitor's own: no comet-core command), right after Places: go (the touched
  // view) or gray (the whole space, dead boxes gray), as the top bar's whole-space button sets it; written only on a
  // change, and every monitor draws it at once (its render watches comet.dead).
  deadRow(tree = false) {
    const v = deadOf(shared(DEAD)), at = DEAD_CHOICES.indexOf(v);
    const set = (i, _cx) => { if (i >= 0 && i < DEAD_CHOICES.length && i !== at) this.putDead(DEAD_CHOICES[i]); };
    // ((CUR) Its tree words.)
    return { id: "dead", title: "Dead boxes", about: tree ? "A row lives on ticks (below). Go: a row with none left goes and the rows under it close up, so the tree shows what's alive. Gray: the whole space laid out, a row with none left (or never touched) gray. The map's whole-space button switches it too."
      : "A box lives on ticks (Ticks). Go: a box with none left goes, so the map shows what's alive. Gray: the whole space in its places, a box with none left (or never touched) gray, a folder gray when nothing in it is alive. The map's whole-space button switches it too.",
      cost: "go, gray \u00b7 go at first", note: null, type: "choice", options: DEAD_CHOICES.map(x => [x, x, x]), at, value: v, can: true,
      set, act: cx => set((at + 1) % DEAD_CHOICES.length, cx), less: cx => set(at - 1, cx), more: cx => set(at + 1, cx) };
  }
  // (GR1) Shared comet.dead set to V (the row's, a preset's), only if it changes.
  putDead(v) { const d = deadOf(v); if (d !== deadOf(shared(DEAD))) setShared(DEAD, d); }
  // (FD) Trail fade (shared comet.fade, the monitor's own: no comet-core command), right after Trail style: a - +
  // stepper as Trail length's, 0% to 50% in 5% steps; written only on a change (a shared write draws every mod again).
  fadeRow(tree = false) {
    const f = fadeOf(shared(FADE_KEY)), at = FADES.indexOf(f), set = (i, _cx) => { if (i >= 0 && i < FADES.length && i !== at) this.putFade(FADES[i]); };
    // ((CUR) In tree mode only the fading trail behind a travelling comet.)
    return { id: "trail-fade", title: "Trail fade", about: tree ? "How fast the trail behind a travelling comet fades: each older stretch of it is this much dimmer than the one after it (a stretch is one move, from one place to the next)."
      : "How much dimmer each older stretch of a comet's trail is than the one after it, so its newest moves stand out (a stretch is one move, from one file to the next). With Trail width tapered (Try), the solid tails fade by distance instead.",
      cost: `${pct(0)} to ${pct(FADE_MAX)}, ${pct(FADE)} at first`, type: "list", options: FADES.map(v => [v, String(Math.round(v * 100)), pct(v)]), at, value: pct(f), can: true,
      words: ["less", "more"], set, act: cx => set((at + 1) % FADES.length, cx), less: cx => set(at - 1, cx), more: cx => set(at + 1, cx) };
  }
  // (FD) Shared comet.fade set to F (a preset's, the row's), only if it changes what the map reads.
  putFade(f) { const v = fadeOf(f); if (v !== fadeOf(shared(FADE_KEY))) setShared(FADE_KEY, v); }
  // (TR1) A see-through's row (R: SEE_ROWS), the monitor's own (shared R.shared, no comet-core command): a - + stepper as
  // Trail fade's, 0% to 80% in 10% steps, 0% at first; written only on a change.
  seeRow(R, tree = false) {
    const v = seeOf(shared(R.shared)), at = SEES.indexOf(v), set = (i, _cx) => { if (i >= 0 && i < SEES.length && i !== at) this.putSee(R, SEES[i]); };
    // ((CUR) Its tree words: the rows are the tree's nodes.)
    return { id: R.id, title: tree ? R.treeTitle ?? R.title : R.title, about: tree ? R.treeAbout ?? R.about : R.about, cost: `${pct(0)} to ${pct(SEE_MAX)}, ${pct(0)} (solid) at first`, type: "list",
      options: SEES.map(x => [x, String(Math.round(x * 100)), pct(x)]), at, value: pct(v), can: true,
      words: ["less", "more"], set, act: cx => set((at + 1) % SEES.length, cx), less: cx => set(at - 1, cx), more: cx => set(at + 1, cx) };
  }
  // (FS) Tint (shared comet.see.tint, the monitor's own: no comet-core command), right after the see-throughs: a switch,
  // on at first; written only on a change, and every monitor draws its fills again at once (its render reads it).
  tintRow(tree = false) {
    const on = tintOf(shared(SEE_TINT));
    // ((CUR) Its tree words.)
    return { id: "see-tint", title: "Tint", about: tree ? "A light milky wash (white at 6%) over the see-through fills of the tree's rows and of the panels, so they read as glass over the grid. Nothing changes at 0% see-through."
      : "A light milky wash (white at 6%) over the see-through fills of the map's boxes and folders and of the panels, so they read as glass over the grid. Nothing changes at 0% see-through.",
      cost: "on, off \u00b7 on at first", note: null, type: "switch", options: [[true, "on", "on"], [false, "off", "off"]], at: on ? 0 : 1, value: on ? "on" : "off", on, can: true,
      set: (i, _cx) => this.putTint(i === 0), act: _cx => this.putTint(!on) };
  }
  // (FS) Shared comet.see.tint set to T (the row's; (CUR) a preset's), only if it changes.
  putTint(t) { const v = tintOf(t); if (v !== tintOf(shared(SEE_TINT))) setShared(SEE_TINT, v); }
  // (TR1) Shared R.shared set to V, only if it changes what the monitor reads; a preset's both.
  putSee(R, v) { const s = seeOf(v); if (s !== seeOf(shared(R.shared))) setShared(R.shared, s); }
  putSees(p) { const want = seesOf(p); for (const R of SEE_ROWS) this.putSee(R, want[R.key]); }
  // (fix6) Slide the view (shared comet.slide, the monitor's own: no comet-core command), the Map section's last row:
  // a switch, on at first; off, following a comet and an Inspector row's place jump there instead of sliding.
  slideRow() {
    const on = slideOf(shared(SLIDE));
    return { id: "slide", title: "Slide the view", about: "When the view moves to a comet you follow, or to the place an Inspector row names, it slides there (off: it jumps there at once).",
      cost: "on, off \u00b7 on at first", note: null, type: "switch", options: [[true, "on", "on"], [false, "off", "off"]], at: on ? 0 : 1, value: on ? "on" : "off", on, can: true,
      set: (i, _cx) => this.putSlide(i === 0), act: _cx => this.putSlide(!on) };
  }
  // (fix6) Shared comet.slide set to S (the row's; (S1) never a preset's), only if it changes.
  putSlide(s) { const v = slideOf(s); if (v !== slideOf(shared(SLIDE))) setShared(SLIDE, v); }

  close() {
    this.leaving = true;
    const o = props()?.overlay;
    if (o) closeOverlay(o);
  }

  // (FK) The keyboard only types a preset's name (no other key of comet's: the owner, Dec 10 2026).
  key(e, cx) {
    // (Part P) Typing a preset's name: keys go to the name (Enter saves it, backspace erases; Esc, bound in
    // NAME_CONTEXT, cancels it: unname()).
    if (this.naming !== null) {
      const k = e.key, ch = e.key_char ?? "", chord = /(^|-)(cmd|ctrl|alt|fn)-/.test(e.keystroke ?? "");
      if (k === "enter") this.save(cx);
      else if (k === "backspace") this.naming = [...this.naming].slice(0, -1).join("");
      else if (!chord && [...ch].length === 1 && ch >= " " && ch !== "\u007f") { if ([...this.naming].length < NAME_MAX) this.naming += ch; }
      else return;
      cx.stop_propagation();
      cx.notify();
      return;
    }
  }

  // (Part P2) Esc while naming: the typing ends, the window stays. (Should it come otherwise, the window closes, as
  // Herdr's Esc would.)
  unname(cx) {
    if (this.naming === null) { this.close(); return; }
    this.naming = null; this.presetWords = null;
    cx.notify();
  }

  said(id, text, key = "") {
    return (on, cx) => {
      if (on) this.hover = { id, text, key };
      else if (this.hover?.id === id) this.hover = null;
      cx.notify();
    };
  }

  // ((CUR) No cursor row outlined: there's no keyboard.)
  rowEl(r) {
    const control = r.type === "choice" ? this.choiceEl(r) : r.type === "list" ? h_flex().flex_none().gap(6 * U).items_center()
        .child(this.stepper(`settings-${r.id}-less`, ICON.minus, r.at > 0, cx => r.less(cx), `${r.title}: ${r.value} \u00b7 Click: ${r.words?.[0] ?? "shorter"}`))
        .child(div().id(`settings-${r.id}-value`).w(54 * U).text_center().text_size(13 * U).font_weight(600).text_color(FG).child(r.value))
        .child(this.stepper(`settings-${r.id}-more`, ICON.plus, r.at < r.options.length - 1, cx => r.more(cx), `${r.title}: ${r.value} \u00b7 Click: ${r.words?.[1] ?? "longer"}`))
      : r.type === "switch"
      ? div().id(`settings-${r.id}`).size(18 * U).flex_none().flex().items_center().justify_center().rounded(4)
        .border(1).border_color(r.on ? AMBER : INPUT).when(r.on, e => e.bg(AMBER)).opacity(r.can ? 1 : 0.4)
        .children(r.on ? [svg(ICON.check).size(12 * U).text_color("#0a100d")] : [])
      : h_flex().flex_none().gap(6 * U).items_center()
        .child(this.stepper(`settings-trail-less`, ICON.minus, r.value > TRAIL_MIN, cx => r.less(cx), `Trail length: ${r.value} · Click: one less`))
        .child(div().id("settings-trail-value").w(34 * U).text_center().text_size(13 * U).font_weight(600).text_color(FG).child(String(r.value)))
        .child(this.stepper(`settings-trail-more`, ICON.plus, r.value < TRAIL_MAX, cx => r.more(cx), `Trail length: ${r.value} · Click: one more`));
    const state = r.type === "switch" ? (r.on ? "on" : "off") : String(r.value);
    const verb = r.type === "choice" ? "Click a choice" : r.type === "switch" ? (!r.can ? "its watcher isn't installed" : r.on ? "Click: switch it off" : "Click: switch it on") : "its \u2212 and + change it";
    const el = h_flex().id(`settings-row-${r.id}`).relative().w_full().gap(14 * U).px(10 * U).py(9 * U).items_center().rounded(3)
      .border_b(1).border_color(BORDER).hover(st => st.bg(HOVER))
      .on_hover(this.said(`settings-row-${r.id}`, `${r.title}: ${state} · ${verb}`, r.type === "switch" || r.type === "choice" ? "click" : "\u2212 +"))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); if (r.type === "switch" && r.can) r.act(cx); cx.notify(); })
      .child(v_flex().flex_1().min_w(0).gap(3 * U)
        .child(div().text_size(12 * U).text_color(FG).child(r.title))
        .child(div().text_size(10.5 * U).text_color(DIM).child(r.about))
        .when(Boolean(r.cost), e => e.child(div().text_size(10.5 * U).text_color(MUTED).child(r.cost)))
        .when(Boolean(r.note), e => e.child(div().text_size(10.5 * U).text_color(AMBER).child(r.note))))
      .child(control);
    return el;
  }
  // (Part B2) A choice row's control: a pill per choice, the one set lit; a click sets it.
  choiceEl(r) {
    return h_flex().flex_none().gap(4 * U).items_center().children(r.options.map((o, i) => {
      const on = i === r.at, id = `settings-${r.id}-${o[1]}`;
      return div().id(id).h(24 * U).px(10 * U).flex().items_center().rounded(4).border(1).border_color(on ? AMBER : INPUT).bg(on ? AMBER : CLEAR)
        .text_size(11.5 * U).font_weight(on ? 600 : 400).text_color(on ? "#0a100d" : FG).hover(st => st.bg(on ? AMBER : RAISED))
        .on_hover(this.said(id, `${r.title}: ${o[2]}${on ? " (set)" : " \u00b7 Click: set it"}`, "click"))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); r.set(i, cx); cx.notify(); })
        .child(o[2]);
    }));
  }
  // (Part P) The Presets row, at the top of every section's page: a pill per preset (shipped, then saved ones with
  // their ✕), the one the values are lit, else "custom"; "Save as preset", which turns the row into a name field.
  presetsEl() {
    const now = this.presetNow(), ready = Boolean(this.answer) && !this.busy, map = mapOf(shared(MAP));
    const pill = (p, id, on, kids = []) => h_flex().id(id).h(24 * U).pl(10 * U).pr((kids.length ? 4 : 10) * U).gap(4 * U).flex_none().items_center().rounded(4)
      .border(1).border_color(on ? AMBER : INPUT).bg(on ? AMBER : CLEAR).opacity(ready || on ? 1 : 0.5)
      .text_size(11.5 * U).font_weight(on ? 600 : 400).text_color(on ? "#0a100d" : FG).hover(st => st.bg(on ? AMBER : RAISED))
      .on_hover(this.said(id, `${shown(p.name)}: ${aboutOf(p, map)}${on ? " (the values now)" : map === "tree" ? " \u00b7 Click: set the look to it" : " \u00b7 Click: set every view setting and Try switch to it"}`, "click"))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.pick(p, cx); cx.notify(); })
      .child(div().whitespace_nowrap().child(shown(p.name))).children(kids);
    const pills = presetsFor(map).map(p => pill(p, `settings-preset-${p.name.toLowerCase()}`, now === p));
    this.saved.forEach((p, i) => {
      const id = `settings-preset-mine-${i}`, on = now === p, asking = this.deleting === p.name, del = `${id}-delete`;
      pills.push(pill(p, id, on, [div().id(del).h(18 * U).px(4 * U).flex().items_center().rounded(3).hover(st => st.bg(on ? "#c79a3a" : HOVER))
        .on_hover(this.said(del, asking ? `Click again: delete ${shown(p.name)} from ~${PRESETS_FILE}` : `Delete ${shown(p.name)} (a second click deletes it)`, ""))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); this.remove(p, cx); cx.notify(); })
        .children(asking ? [div().text_size(10.5 * U).font_weight(600).text_color(on ? "#0a100d" : AMBER).child("delete?")] : [svg(ICON.close).size(10 * U).text_color(on ? "#0a100d" : MUTED)])]));
    });
    if (now === null) pills.push(h_flex().id("settings-preset-custom").h(24 * U).px(10 * U).flex_none().items_center().rounded(4).border(1).border_color(CYAN)
      .text_size(11.5 * U).font_weight(600).text_color(CYAN)
      .on_hover(this.said("settings-preset-custom", "custom: the settings below aren't any preset's (Save as preset keeps them)", ""))
      .child("custom"));
    const button = (id, icon, words, text, can, act, key = "") => h_flex().id(id).h(24 * U).px(8 * U).gap(5 * U).flex_none().items_center().rounded(4).border(1).border_color(INPUT)
      .opacity(can ? 1 : 0.4).text_size(11.5 * U).text_color(FG).hover(st => st.bg(RAISED))
      .on_hover(this.said(id, text, key))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); if (can) act(cx); cx.notify(); })
      .children([...(icon ? [svg(icon).size(11 * U).text_color(FG)] : []), div().whitespace_nowrap().child(words)]);
    const canSave = ready && !this.fileProblem;
    const naming = this.naming;
    const right = naming === null
      ? [button("settings-preset-save", ICON.plus, "Save as preset", this.fileProblem ? "presets.json is left as it is: nothing is saved into it" : "Save the settings as they are now as a preset of your own", canSave,
        _cx => { this.naming = ""; this.deleting = null; this.presetWords = null; })]
      : [h_flex().id("settings-preset-name").h(24 * U).w(170 * U).px(8 * U).flex_none().items_center().rounded(4).border(1).border_color(CYAN).overflow_hidden()
          .on_hover(this.said("settings-preset-name", `Type the preset's name (up to ${NAME_MAX} characters) · Enter saves it, Esc cancels`, "enter"))
          .child(div().whitespace_nowrap().text_size(11.5 * U).text_color(naming ? FG : DIM).child(naming || "name"))
          .child(div().w(1.5 * U).h(14 * U).flex_none().bg(CYAN)),
        button("settings-preset-name-save", null, "Save", naming.trim() ? `Save the settings as they are now as ${naming.trim()}` : "Type a name first", ready && Boolean(naming.trim()), cx => this.save(cx)),
        button("settings-preset-name-cancel", ICON.close, "", "Don't save a preset", true, _cx => { this.naming = null; }, "escape")];
    const said = this.fileProblem ? { warn: true, text: this.fileProblem } : this.presetWords;
    return v_flex().id("settings-presets").w_full().pb(12 * U).mb(14 * U).gap(6 * U).border_b(1).border_color(BORDER)
      .child(h_flex().w_full().gap(10 * U).items_start()
        .child(div().flex_none().pt(5 * U).text_size(12 * U).font_semibold().text_color(FG).child("Presets"))
        .child(h_flex().flex_1().min_w(0).flex_wrap().gap(4 * U).items_center().children(pills))
        .child(h_flex().flex_none().gap(4 * U).items_center().children(right)))
      .child(div().text_size(10.5 * U).text_color(DIM).child(now ? `${shown(now.name)}: ${aboutOf(now, map)}.` : now === null ? "custom: the settings below aren't any preset's." : "Asking comet-core\u2026"))
      .when(Boolean(said), e => e.child(div().id("settings-preset-said").text_size(10.5 * U).text_color(said.warn ? AMBER : MUTED).child(said.text)));
  }
  stepper(id, icon, can, act, text) {
    return div().id(id).size(24 * U).flex_none().flex().items_center().justify_center().rounded(4).border(1).border_color(INPUT)
      .opacity(can ? 1 : 0.35).hover(st => st.bg(RAISED))
      .on_hover(this.said(id, text, id.endsWith("less") ? "-" : "+"))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); if (can) act(cx); cx.notify(); })
      .child(svg(icon).size(12 * U).text_color(FG));
  }

  // (Merge 5) comet-core won't take settings.json (the settings answer's `why`: null when serve takes it, else why not,
  // with no path in it; an older engine doesn't carry it): one warning line at the window's top, a lit warning icon,
  // the sentence, and where to look for the fix (doctor's fix line holds the path, so the window shows none).
  warningEl() {
    const why = typeof this.answer?.why === "string" ? this.answer.why.trim() : "";
    if (!why) return [];
    const words = `${why} \u00b7 comet-core doctor says how to fix it`;
    return [h_flex().id("settings-warning").flex_none().w_full().px(14 * U).py(7 * U).gap(8 * U).items_center()
      .bg(alpha(AMBER, 0.1)).border_b(1).border_color(alpha(AMBER, 0.45))
      .on_hover(this.said("settings-warning", `comet-core won't take settings.json: ${words}`, ""))
      .child(svg(ICON.alert).flex_none().size(14 * U).text_color(AMBER))
      .child(div().id("settings-warning-text").flex_1().min_w(0).text_size(11.5 * U).text_color(AMBER).child(words))];
  }
  // ((FP) Whole Mac can't keep its list of recorded terminals (status's track_why, the track answer's why: a refused
  // track.json, or one serve couldn't write): a warning line as settings.json's, under it when both show.)
  trackWarningEl() {
    if (!this.trackWhy) return [];
    const words = `${shown(this.trackWhy)} \u00b7 comet-core doctor says how to fix it`;
    return [h_flex().id("settings-track-warning").flex_none().w_full().px(14 * U).py(7 * U).gap(8 * U).items_center()
      .bg(alpha(AMBER, 0.1)).border_b(1).border_color(alpha(AMBER, 0.45))
      .on_hover(this.said("settings-track-warning", `Whole Mac's recorded terminals: ${words}`, ""))
      .child(svg(ICON.alert).flex_none().size(14 * U).text_color(AMBER))
      .child(div().id("settings-track-warning-text").flex_1().min_w(0).text_size(11.5 * U).text_color(AMBER).child(words))];
  }
  render(cx) {
    const p = props() ?? {};
    if (p.at && shared(SETTINGS_TOP) !== p.at && !this.leaving) { this.leaving = true; cx.spawn(async () => this.close()); }
    const list = this.sections();
    this.section = Math.max(0, Math.min(this.section, list.length - 1));
    const s = list[this.section], rows = s.rows;
    const tab = (x, k) => {
      const on = k === this.section;
      return h_flex().id(`settings-section-${x.id}`).h(30 * U).flex_none().px(8 * U).gap(8 * U).items_center().rounded(3)
        .bg(on ? RAISED : CLEAR).hover(st => st.bg(RAISED))
        .on_hover(this.said(`settings-section-${x.id}`, `${x.name}${on ? " (shown)" : " · Click: show its settings"}`, "click"))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); this.section = k; cx.notify(); })
        .child(svg(x.icon).size(15 * U).flex_none().text_color(on ? AMBER : DIM))
        .child(div().flex_1().min_w(0).text_size(12 * U).text_color(on ? FG : MUTED).child(x.name));
    };
    const nav = v_flex().id("settings-sections").w(176 * U).h_full().flex_none().p(8 * U).gap(2 * U).border_r(1).border_color(BORDER)
      .child(v_flex().flex_none().px(8 * U).pt(4 * U).pb(12 * U).gap(1 * U)
        .child(div().text_size(13 * U).font_semibold().text_color(FG).child("Settings"))
        .child(div().text_size(10.5 * U).text_color(DIM).child("comet")))
      .children(list.map(tab));
    const body = [];
    // A command that failed: what went wrong, above the settings as comet-core last gave them.
    if (this.problem) {
      // (Slow: Herdr stopped comet-core; nothing asks again here, the rows are as it last gave them.)
      // ((Fix 2) A preset that didn't go through: its own words, made as its batch ended.)
      const t = this.problem.code === "preset" ? this.problem : this.problem.code === "timeout"
        ? { line: "comet-core is slow to answer", hint: `It took longer than ${this.problem.secs} s and was stopped: the settings below are as it last gave them` }
        : trouble(this.problem.code, this.problem, this.platform);
      body.push(v_flex().id("settings-problem").pt(14 * U).pb(this.answer ? 10 * U : 0).gap(4 * U)
        .child(div().text_size(12 * U).text_color(this.answer ? AMBER : FG).child(t.line))
        .child(div().text_size(11 * U).text_color(DIM).child(t.hint)));
    }
    // (Try's switches are the monitor's own: shown whatever comet-core says.)
    if (s.local) for (const r of rows) body.push(this.rowEl(r));
    else if (!this.answer) { if (!this.problem) body.push(div().pt(14 * U).text_size(11 * U).text_color(DIM).child("Asking comet-core\u2026")); }
    else if (!rows.length) body.push(div().pt(14 * U).text_size(11 * U).text_color(DIM).child("Nothing to switch here."));
    else for (const r of rows) body.push(this.rowEl(r));
    const page = v_flex().id("settings-page").w_full().max_w(700 * U).px(24 * U).pt(18 * U).pb(12 * U)
      .child(this.presetsEl())
      .child(div().text_size(15 * U).font_semibold().text_color(FG).child(s.name))
      .child(div().pt(4 * U).pb(10 * U).text_size(11 * U).text_color(DIM).child(s.about))
      .children(body);
    const close = div().id("settings-close").absolute().top(10 * U).right(12 * U).size(24 * U).flex().items_center().justify_center()
      .rounded(3).text_color(MUTED).hover(st => st.bg(HOVER).text_color(AMBER))
      .on_hover(this.said("settings-close", "Close comet's settings", "click"))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.close(); })
      .child(svg(ICON.close).size(14 * U));
    const h = this.hover, keys = this.naming !== null ? [["type", "the preset's name"], ["enter", "save"], ["backspace", "erase"], ["escape", "cancel"]]
      : [["click", "a row: switch or pick it"], ["\u2212 +", "a number"], ["click \u2715", "close"]];
    const line = h_flex().id("settings-hint").h(24 * U).flex_none().gap(10 * U).items_center().overflow_hidden().border_t(1).border_color(BORDER).pt(2 * U)
      .children(h ? [div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(11 * U).text_color(MUTED).child(h.text),
        div().flex_none().text_size(11 * U).font_semibold().text_color(AMBER).child(h.key)]
        : keys.map(([k, w]) => h_flex().flex_none().gap(5 * U).items_center()
          .child(div().text_size(11 * U).font_semibold().text_color(AMBER).child(k))
          .child(div().text_size(11 * U).text_color(DIM).child(w))));
    return v_flex().id("comet-settings").size_full().bg(POPOVER)
      .when(this.naming !== null, el => el.key_context(NAME_CONTEXT))
      .track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .on_action(UNNAME, (_e, cx) => this.unname(cx))
      .children([...this.warningEl(), ...this.trackWarningEl()])
      .child(h_flex().flex_1().min_h(0).items_start()
        .child(nav)
        .child(div().id("settings-body").relative().flex_1().min_w(0).h_full()
          .child(div().id("settings-scroll").size_full().overflow_y_scroll().child(page))
          .child(close)))
      .child(div().flex_none().px(12 * U).pb(6 * U).child(line));
  }
}
