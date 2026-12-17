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
// ((SHOW-M) The monitor's own Show switches.)
import { SHOW_BUSY, SHOW_WRAPPERS, showOn } from "./look.js";
// (FS) Tint, the see-throughs' switch.
import { SEE_TINT, tintOf } from "./look.js";
import { DEFAULTS, SLIDE, slideOf } from "./view.js";
import { shown } from "./words.js";
// ((FT) The tree map: Map's shared key and the group switch.)
import { groupOf, PROMPT_WORDS } from "./tree.js";
import { SETTINGS_AT, TRY } from "./filter.js";
import { tryOn, TRY_OFF, WIDTHS, WIDTH, widthOf } from "./comets.js";
import { trackArgs, trackWhy } from "./tabs.js";
import { ROWLIFE_KEY, ROWLIFE_STEPS, ROWLIFE, rowLifeOf, lifeWords, FOLDTO_KEY, FOLDTO_STEPS, FOLDTO, foldToOf, foldWords, HISTORY_KEY, HISTORY_STEPS, HISTORY, historyOf, historyWords, SAFETY_KEY, safetyOf, TEXT_STEPS, TEXT, textKey, textOf, textWords } from "./chips.js";
// ((ROWLIFE-2C) A change of Row life writes its floor too (rowlife.js): it never brings dead rows back. ((ROWLIFE-2C2) And
// the change itself first (stepsAt: the rule at any moment, for an ended process's files and History's dates).)
import { FLOOR_KEY, STEPS_KEY, floorAt, stepsAt } from "./rowlife.js";

export const SETTINGS_TOP = "comet.settings.top";
// (FTop) What a Watch kind that's off says in place of its count.
export const NOT_RECORDED = "not recorded while off";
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

// ((SHOW-M, show-contract.md §6) Settings › Show: what comet holds back to keep the map readable, a switch each that shows
// it (the owner, Dec 12 2026: "We can't lie to users. We can have sane defaults but should not hide things from user"),
// all off at first, in this order (files, then processes). `key`: comet-core's (settings.json `show`,
// changed by `comet-core settings show NAME on|off`, on from the settings answer's `show`, its `show_why` a sentence when
// it can't act here); `shared`: the monitor's own (written only on a change). No preset holds, sets or counts any of them.
// ((MERGE-2M2c1, the owner Dec 14: "drop the mask then") No Values in commands row: comet-core sends command lines whole
// and refuses `settings show values` (its switches are the six keys below), so the mod neither asks it nor reads it.)
export const SHOW_ABOUT = "What comet holds back to keep the map readable. Each switch shows it; off is how comet starts. Whole environments are never kept or shown. The kinds of events are in Watch.";
// ((MOD-2C4, TRUTH-2C's findings 12 and 13; truth2c-fix-plan.md) Watch's closing line: what no watcher of comet's delivers
// yet, one plain line in the settings window (words go here, not in the panels). ((MERGE-2M2c1, ENG-2C6's item 5: the
// list has one source) From settings answer A's `not_watched` (doctor.rs NOT_WATCHED, item by item, in its order): "Not
// watched yet: " + the items joined by ", " + "."; none when the answer has none.)
export function notWatchedLine(a) {
  const items = Array.isArray(a?.not_watched) ? a.not_watched.filter(x => typeof x === "string" && x.trim() !== "").map(x => x.trim()) : [];
  return items.length ? `Not watched yet: ${items.join(", ")}.` : null;
}
export const SHOW_ROWS = [
  { id: "show-library", key: "library", title: "Library reads", about: "Reads of the system's own files and toolchains (/usr, /System, ~/.rustup, a program reading its own file) are counted, not drawn. On, they're dim rows.",
    cost: "Hundreds more rows while a build runs; off at first." },
  // ((MOD-2C4c, changes-protocol.md "The truth check's engine findings" 3: comet-core's `show.devices`) Devices.)
  { id: "show-devices", key: "devices", title: "Devices", about: "Touches of devices, named pipes and sockets by their path (/dev/null, /dev/tty, a terminal's /dev/pts/2) are counted, not drawn. On, they're dim rows.",
    cost: "A few more rows a command (most programs write to /dev/null or read /dev/tty); off at first." },
  { id: "show-busy", shared: SHOW_BUSY, title: "Busy folders open", about: "A folder with more than 40 live rows folds into one row with its count. On, it stays open.",
    cost: "Thousands of rows in a big build; the safety limit may then show +N more; off at first." },
  { id: "show-backups", key: "backups", title: "Backup files in saves", about: "An editor saving through a backup (nvim makes main.rs~ and deletes it) counts as main.rs's save. On, the backup gets its own row, made and deleted.",
    cost: "One more row a save; off at first." },
  { id: "show-repeats", key: "repeats", title: "Every run its own comet", about: "Programs of one name under one parent share one comet with their count (rustc 54). On, each run is its own comet while it runs.",
    cost: "More comets and cables while a build runs; off at first." },
  { id: "show-shells", key: "shells", title: "Shells and idle terminals", about: "An agent stands for its terminal's shell, and a terminal where nothing touched a file has no comet. On, every terminal's shell is a comet, an idle one reading idle.",
    cost: "One comet a terminal; off at first." },
  { id: "show-wrappers", shared: SHOW_WRAPPERS, title: "Wrappers", about: "node, bun and the sh round a command only start another program, so they fold into the chain the Inspector lists. On, each is its own comet.",
    cost: "A few more comets; off at first." },
  { id: "show-others", key: "others", title: "Other accounts' programs", about: "Programs of other accounts on this computer (root's, Spotlight's) that touch this space's files are dropped. On, they're gray comets with their account's name.",
    cost: "More gray comets after a build, while Spotlight reads what it wrote; off at first. On Linux it also widens the watcher to every account." },
];
/** Show switch R's state in settings answer A (an engine row: its `show` key, a missing one off) or shared state (a
 * monitor row): {on, why (null, or the sentence saying why it can't act here)}. */
export function showState(R, a) {
  if (R.shared) return { on: showOn(shared(R.shared)), why: null };
  const why = typeof a?.show_why?.[R.key] === "string" && a.show_why[R.key].trim() ? a.show_why[R.key].trim() : null;
  return { on: a?.show?.[R.key] === true, why };
}

// (Part B2, the comets pass) The map's view settings (contract.md): each row's comet-core command, its choices (the
// value as the settings answer gives it, the word the command takes, the word shown).
export const VIEW_ROWS = [
  { id: "rank", field: "rank", title: "Which comets win", about: "When the comet count shows fewer than all: the busiest over the last 10 s, or the most recently active.", type: "choice",
    options: [["busiest", "busiest", "busiest"], ["recent", "recent", "most recent"]] },
  { id: "grid-motion", field: "grid_motion", title: "Moving dots", about: "The dot grid twinkles slowly, like stars.", type: "switch", options: [[true, "on", "on"], [false, "off", "off"]] },
];

// (Part B2) The Try switches (contract.md, Dec 10 ~04:40): look choices still open, each on at first, kept in shared
// comet.try (not comet-core's settings), written only when one changes.
export const TRY_ROWS = [
  ["wrappers", "Wrappers in the chain", "node, bun and sh that only run another program fold into its chain (off: each gets a comet)."],
  ["family", "Family dimming", "Hovering or picking a comet dims everything outside its family."],
  ["rest", "Idle agents rest", "An agent doing nothing rests in the strip left of the frame (off: it stays on its last file)."],
  // (UX1) comet.try.rings, a missing key on.
  ["rings", "Rings", "A thick ring in its comet's hue round every head, a little out from it, dim with a dim head; the one under the pointer brighter, the picked one's white (off: only the picked one's)."],
  // (U1) comet.try.glow, off at first (comets.js TRY_OFF): a missing key off. (G1) With every Trail width.
  ["glow", "Glow", "A soft glow round each trail, as in the mockup."],
];
export const TRY_KEYS = TRY_ROWS.map(r => r[0]);
// (G1) The Trail width (the owner, Dec 10 2026: "A person can't have both at the same time so the setting should be
// like I can only choose one"): one choice, shared comet.try.width (comets.js widthOf), Settings › Map's and the Look
// menu's Cable width (thin or thick).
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
// ((B2-X, the lead) A preset holds only what the settings show: comet-core's view rows (VIEW_ROWS), the Try switches
// and the Trail width (WIDTH); no box life, places, trail style, ticks, Trail fade or Dead boxes (comet.ticks and
// comet.dead stay the tree's: a preset leaves them as they are).)
const preset = (name, about, settings = {}) => ({ name, about, settings: Object.fromEntries(VIEW_ROWS.map(v => [v.field, v.field in settings ? settings[v.field] : DEFAULTS[v.field]])),
  try: { ...Object.fromEntries(TRY_KEYS.map(k => [k, !TRY_OFF.includes(k)])), width: WIDTH } });
export const PRESETS = [
  preset("Default", "every setting as it comes, every Try switch on"),
  preset("Space", "moving dots, nodes 40% and panels 30% see-through; everything else as Default", { grid_motion: true }),
];
// ((S1) Slide the view, shared comet.slide, is a comfort setting as Reduce motion is, the owner's: no preset holds it,
// picking one leaves it as it is, and it never makes the values "custom".)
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
// ((CUR, the owner's bar, contract.md Dec 11 2026 later) And Tint (comet.see.tint) and Group numbered folders
// (comet.try.group): on and on in every shipped one. None holds Slide the view: picking one leaves it as it is. Each
// with its words for the tree.)
for (const p of PRESETS) { p.tint = true; p.group = true; }
const TREE_ABOUT = { Default: "every setting as it comes", Space: "moving dots, rows 40% and panels 30% see-through, Tint on; everything else as Default" };
for (const p of PRESETS) if (TREE_ABOUT[p.name]) p.treeAbout = TREE_ABOUT[p.name];
/** The shipped presets (Default and Space), then SAVED (the owner's own). */
export const presetsFor = (saved = []) => [...PRESETS, ...saved];
/** Preset P's words. */
export const aboutOf = p => p.treeAbout ?? p.about;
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
export const same = (p, c) => VIEW_ROWS.every(v => p.settings[v.field] === c.settings[v.field]) && TRY_KEYS.every(k => p.try[k] === c.try[k]) && widthOf(p.try) === widthOf(c.try);
// ((CUR) Whether preset P holds the values C as the settings show them (Group numbered folders, Cable width (thin or
// thick), Glow, Moving dots, the see-throughs, Tint, Which comets win). ((M8) Programs' own files went: they're tree rows.)
// C: { settings, try, see, tint, group }.)
const cableOf = t => widthOf(t) === "thick" ? "thick" : "thin";
export function sameIn(p, c) {
  if (!(seesAlike(seesOf(p), seesOf(c)) && tintOf(p.tint) === tintOf(c.tint))) return false;
  return p.settings.rank === c.settings.rank && p.settings.grid_motion === c.settings.grid_motion && tryOn(p.try, "glow") === tryOn(c.try, "glow")
    && cableOf(p.try) === cableOf(c.try) && (p.group !== false) === (c.group !== false);
}
// A saved preset in words: how it differs from Default ((CUR) the words name what the settings show).
const differs = p => {
  const d = [];
  // ((TR1) The see-throughs against solid.)
  for (const r of SEE_ROWS) if (seesOf(p)[r.key] > 0) d.push(`${(r.treeTitle ?? r.title).toLowerCase()} ${pct(seesOf(p)[r.key])}`);
  for (const v of VIEW_ROWS) if (p.settings[v.field] !== DEFAULTS[v.field]) d.push(`${v.title.toLowerCase()} ${v.options.find(o => o[0] === p.settings[v.field])?.[2]}`);
  // ((U1) Against each switch's own start: the glow is off at first, so a preset with it on says so.)
  for (const [k, title] of TRY_ROWS) if (k === "glow" && p.try[k] !== !TRY_OFF.includes(k)) d.push(`${title.toLowerCase()} ${p.try[k] ? "on" : "off"}`);
  // ((CUR) The cable thick.)
  if (cableOf(p.try) !== "thin") d.push("cable width thick");
  // ((CUR) Tint against its on, Group numbered folders too.)
  if (!tintOf(p.tint)) d.push("tint off");
  if (p.group === false) d.push("numbered folders not grouped");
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
    try: { ...Object.fromEntries(TRY_KEYS.map(k => [k, tryOn(t, k)])), width: widthOf(t) } };
  // ((TR1) Its see-throughs: one it doesn't hold, or a bad one, solid.)
  p.see = seesOf(e);
  // ((CUR) Its Tint (none or a bad one: on) and Group numbered folders (none: on).)
  p.tint = tintOf(e.tint);
  p.group = e.group !== false;
  p.about = differs(p);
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

// ((SHOW-M5, the keyboard's gaps: the memory ram-dialog-keyboard-after-key-bar) The settings windows open now, each with
// when it opened, shared by every copy of the mod (on globalThis: a build reloaded into a running Herdr gets a module
// scope of its own while the VM stays, and Herdr swaps a reloaded view without calling the old one's close(), so an
// older build's windows could stay counted for good). The new build's first use (Comet's first constructor) drops the
// registry an older build left. While one is open the monitor takes no keyboard (main.js claim()), and the newest takes
// it back on a newer shared comet.kb (SettingsWindow keepKeys(), as RAM's dialogs do on ram.kb.took).
const OPEN_KEY = "__cometSettingsOpen", BUILD = Object.freeze({});
export function settingsOpen() {
  const g = globalThis[OPEN_KEY];
  if (g && g.build === BUILD && g.open instanceof Map) return g.open;
  return (globalThis[OPEN_KEY] = { build: BUILD, open: new Map() }).open;
}
// (The stamp a popup over comet writes as it closes: main.js KB_BACK's name, read here too.)
const COMET_KB = "comet.kb";
const kbOf = v => Number.isFinite(Number(v?.at)) ? Number(v.at) : 0;

/** The settings window opened ((SHOW-M) on SECTION's page when given: a section's id, e.g. "show"). */
export function openSettings(section = null) {
  const at = Date.now();
  setShared(SETTINGS_TOP, at);
  openOverlay({ mod: "comet", kind: "dialog", width: 0.64, height: 0.62, props: { role: "settings", at, ...(typeof section === "string" ? { section } : {}) } });
}

const stop = (_e, cx) => cx.stop_propagation();
// ((POLISH-2C) The part that speaks of those under the pointer (said()): the deepest, of two as deep the later.)
const topSaid = hovers => [...hovers.values()].reduce((a, h) => !a || h.depth >= a.depth ? h : a, null);
const objOf = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};

export class SettingsWindow {
  constructor(cx, p) {
    this.at = p?.at ?? 0;
    this.section = 0;
    // ((SHOW-M) Opened on a section's page (the held-back mark opens Show's): its id, found once the sections are made.)
    this.sectionId = typeof p?.section === "string" ? p.section : null;
    this.answer = null;
    this.problem = null;
    this.busy = false;
    this.hover = null;
    // ((POLISH-2C) The parts under the pointer (id: {text, key, depth}), the moves' parts told and the parts drawn: said().)
    this.hovers = new Map();
    this.told = null;
    this.drawing = null;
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
    // ((SHOW-M5) Counted open (settingsOpen), and the comet.kb stamp there is now: only a newer one hands the keys back.)
    this.openedAt = Date.now();
    this.kbSeen = kbOf(shared(COMET_KB));
    settingsOpen().set(this, this.openedAt);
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
  presets() { return presetsFor(this.saved); }
  // The values now: the view settings as comet-core gave them (the default where it has none), the Try switches.
  current() {
    const a = this.answer, t = shared(TRY), now = t && typeof t === "object" ? t : {};
    return { settings: Object.fromEntries(VIEW_ROWS.map(v => [v.field, a && v.field in a ? a[v.field] : DEFAULTS[v.field]])),
      try: { ...Object.fromEntries(TRY_KEYS.map(k => [k, tryOn(now, k)])), width: widthOf(now) },
      // ((CUR) And the see-throughs, Tint and Group numbered folders, as presets hold them.)
      see: seesNow(), tint: tintOf(shared(SEE_TINT)), group: groupOf(now) };
  }
  // The preset the values are (the one picked or saved last first); null: custom; undefined: comet-core not read yet.
  presetNow() {
    if (!this.answer) return undefined;
    const c = this.current(), all = this.presets(), last = all.find(p => p.name === this.picked);
    // ((S1) Not Slide the view: no preset holds it.)
    // ((TR1) And the see-throughs. (CUR) And Tint; only what the settings show (sameIn).)
    const alike = p => sameIn(p, c);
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
      // ((CUR) Its Tint, only on a change. Never Slide the view.)
      this.putTint(p.tint);
    };
    const c = this.current(), cmds = [], changes = TRY_KEYS.some(k => c.try[k] !== p.try[k]) || widthOf(c.try) !== widthOf(p.try)
      || c.group !== (p.group !== false) || c.tint !== tintOf(p.tint);
    for (const v of VIEW_ROWS) if (p.settings[v.field] !== c.settings[v.field]) cmds.push(["settings", v.id, v.options.find(o => o[0] === p.settings[v.field])[1]]);
    // (Merge 4, review 3) Try switches alone: no command, so a preset's words from before (applied only in part) go
    // now; a problem comet-core gave stays, since nothing has asked it again.
    if (!cmds.length) { if (this.problem?.code === "preset") this.problem = null; tries(); this.putSees(p); return; }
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
      if (!failed) { tries(); this.putSees(p); }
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
      const r = await changePresets(list => [...list.filter(e => !named(name)(e)), { name, settings: c.settings, try: c.try, see: seesNow(),
        tint: c.tint, group: c.group }]);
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
        rows: kinds, foot: notWatchedLine(a) },
      // ((SHOW-M, show-contract.md §6) Show, between Watch and Map.)
      { id: "show", name: "Show", icon: ICON.eyeOff, about: SHOW_ABOUT, rows: this.showRows(a) },
      { id: "map", name: "Map", icon: ICON.gear, about: "How the map draws what happened.",
        rows: this.mapRows([{ id: "trail", title: "Trail length", about: "How many of its last files each circle's trail shows, however long ago: more shows a more detailed trail.",
          cost: `${TRAIL_MIN} to ${TRAIL_MAX}, ${8} at first`, type: "steps", value: trail, can: true,
          less: cx => trail > TRAIL_MIN && this.change(["trail", String(trail - 1)], cx),
          more: cx => trail < TRAIL_MAX && this.change(["trail", String(trail + 1)], cx) }, ...this.viewRows(a), this.slideRow()]),
        // ((MOD-2C4d, item 4: the lead's call with the owner) The prompt's own programs, which never reopen a folder closed by
        // hand (tree.js PROMPT_PROGRAMS), said read-only after Map's rows.)
        foot: PROMPT_WORDS },
    ];
  }
  // ((SHOW-M) Settings › Show's rows (SHOW_ROWS): an engine one on from the answer's `show`, a click running `comet-core
  // settings show NAME on|off` (change: the answer drawn as it comes, carried to every copy by comet.settings.at); one whose
  // `show_why` is a sentence off, can't be switched on, the sentence its note; a monitor one its shared key, written only
  // when it changes.)
  showRows(a) {
    return SHOW_ROWS.map(R => {
      const { on, why } = showState(R, a), can = R.shared ? true : !why || on;
      const act = cx => {
        if (R.shared) { const now = showOn(shared(R.shared)); setShared(R.shared, !now); return; }
        if (!can) return;
        this.change(["show", R.key, on ? "off" : "on"], cx);
      };
      // ((SHOW-M2, the review's finding 8) The file's own state drawn: on while settings.json says on (a file shared with a
      // computer where it can act), with the sentence why it can't act here; its click switches it off, and says so.)
      return { id: R.id, title: R.title, about: R.about, cost: R.cost, note: why, cant: why ? "it can't act here" : null, type: "switch", on, can, act, ...(on && why ? { verb: "Click: switch it off (it can't act here)" } : {}) };
    });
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
    });
  }
  // ((FT, the owner's bar, contract.md Dec 11 2026 later) Settings › Map: the curated rows (treeRows); Trail length,
  // comet-core's own, hidden.)
  mapRows(rows) {
    return this.treeRows(rows);
  }
  // ((CUR, the owner's bar, contract.md Dec 11 2026 later) Settings › Map, curated: the Look menu's items in its order
  // (Group numbered folders, Cable width, Glow, Moving dots, Rows and Panels see-through, Tint), then Which comets win
  // ((M8) Programs' own files went: tree rows, as any; P1: no Slide the view). Every either/or setting one choice row. ROWS: comet-core's rows (Moving dots,
  // Which comets win and Slide the view taken from it); the rest made here.)
  treeRows(rows) {
    const by = id => rows.find(r => r.id === id);
    // ((C2, round 2) The tree from /: the round 2 rows first (round2Rows); the Map choice, Dead boxes and the ticks gone from
    // the window (row life and fold back replace them).)
    return [...this.round2Rows(), this.groupRow(), this.cableRow(), this.glowRow(), by("grid-motion"), ...SEE_ROWS.map(x => this.seeRow(x, true)), this.tintRow(true),
      // ((P1) Not Slide the view: it's the free map's, which tree mode doesn't have.)
      by("rank")].filter(Boolean);
  }
  // ((C2, round 2: contract.md "the tree from /") Row life (shared comet.rowlife, seconds: 10 at first; the stepper in the
  // tree's bottom-left corner is the same), Old rows fold to (comet.foldto: the top, 1, 2 or 3 levels; 1), History
  // (comet.history: off to 30 min; off), Safety limit (comet.safety: on unless false), Text size in comet's own layout
  // and in panes (L2's comet.text.<form>: 80% to 160%; 100%). Each written only on a change.)
  round2Rows() {
    const put = (key, v, now) => { if (v !== now) setShared(key, v); };
    const life = rowLifeOf(shared(ROWLIFE_KEY)), fold = foldToOf(shared(FOLDTO_KEY)), hist = historyOf(shared(HISTORY_KEY)), safe = safetyOf(shared(SAFETY_KEY));
    const rows = [
      this.ownList("rowlife", "Row life", "How long a row stays after it lights (its cable reaches /, then the ripple runs down to it): its meter is the life it has left, then it fades out. A new touch lights it again with the whole life. The stepper in the tree's bottom-left corner sets it too.",
        ROWLIFE_STEPS.map(x => [x, String(x), lifeWords(x)]), ROWLIFE_STEPS.indexOf(life), lifeWords(ROWLIFE), x => { if (x !== life) { const at = Date.now(); setShared(STEPS_KEY, stepsAt(shared(STEPS_KEY), at, shared(FLOOR_KEY), life)); setShared(FLOOR_KEY, floorAt(shared(FLOOR_KEY), at, life)); } put(ROWLIFE_KEY, x, life); }),
      this.ownChoice("foldto", "Old rows fold to", "What stays of the tree once its rows' life runs out, gray: the top (nothing but / and the spaces' folders), or the first 1, 2 or 3 levels of each tree. Folders you opened stay open until you close them.",
        FOLDTO_STEPS.map(x => [x, String(x), foldWords(x)]), FOLDTO_STEPS.indexOf(fold), foldWords(FOLDTO), x => put(FOLDTO_KEY, x, fold)),
      this.ownList("history", "History", "How long each Inspector's lower half keeps what ended: the processes that ran and the files whose rows' life ran out, dimmed, reading how long ago. Off: no history. Kept in memory for each comet view.",
        HISTORY_STEPS.map(x => [x, String(x), historyWords(x)]), HISTORY_STEPS.indexOf(hist), historyWords(HISTORY), x => put(HISTORY_KEY, x, hist)),
      // ((FIX-2Cv3, item 2; FIX-2Cv2's what's left 4) Its words say what the code does: step 1 takes a picture at most every
      // stage.js PACE_SAFE_MS (0.5 s; they said 0.2 s, the tree's hold that part S2A replaced), step 2 shows each folder's
      // newest main.js SAFE_NEWEST rows, either coming on when a stage runs over stage.js SAFE_STAGE_MS three pictures
      // running or pictures take over SAFE_SHARE of the time (main.js safeLook); and the cable cap, which follows the
      // setting, not the step (main.js flowTake: flow.js CABLES_MOST while it's on; a process with an alert keeps its cable,
      // flow.js wire). No more lines than the section's longest words in Settings at its narrowest (0.64 of his Mac's 1,512
      // px window: four).) ((FIX-2Cv5, item 2; the lead's call, Dec 17 23:58) "At most 64" names the firm ones the cap never
      // holds back (flow.js wire: an alert's process, the comet picked and the one pointed at, drawn at once even past 64, the
      // cable cut for one fading beside it); "(an alert's always shows)" left the picked and pointed-at ones out. For the
      // four lines, "comet's own work" is "comet's work" and "; it steps back when the work fits" is ", until the work fits".)
      this.ownChoice("safety", "Safety limit", "On, the map draws at most 64 cables, plus any alert's, picked or pointed-at one. When comet's work keeps taking over 30 ms at a time, or over half the time, it takes a picture at most every 0.5 s, then shows each folder's newest 5 rows (+N more), until the work fits.",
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
  // ((CUR) Cable width: thin or thick (comet.try.width; an old tapered reads thin).)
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
  groupRow() {
    const t = shared(TRY), now = t && typeof t === "object" ? t : {}, on = groupOf(now);
    return { id: "group", title: "Group numbered folders", about: "Sibling folders whose names differ only in their numbers (3 or more alive, such as a test's temporary folders) share one row, prefix-\u2026 \u00d7N, its +N what's inside them. The Look menu switches it too.",
      type: "switch", on, can: true, act: _cx => setShared(TRY, { ...now, group: !on }) };
  }
  // (TR1) A see-through's row (R: SEE_ROWS), the monitor's own (shared R.shared, no comet-core command): a - + stepper as
  // Trail length's, 0% to 80% in 10% steps, 0% at first; written only on a change.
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
  // ((SHOW-M5) Gone (main.js Comet.close, before it writes comet.kb for the monitor): no longer counted open.)
  closed() { this.leaving = true; settingsOpen().delete(this); }
  // ((SHOW-M5) The keyboard back on a newer comet.kb (a popup over the window closed, as ^b's bar with Esc: Herdr gave the
  // keyboard to the window's frame, so no key reached the window and Esc no longer closed it), once a stamp, only while
  // it's the newest window open (RAM's keepKeys rule: one under another never takes them).)
  keepKeys(cx) {
    const kb = kbOf(shared(COMET_KB));
    if (!(kb > this.kbSeen) || this.leaving) return;
    this.kbSeen = kb;
    for (const [w, at] of settingsOpen()) if (w !== this && at > this.openedAt) return;
    cx.timer.after(0, () => { if (!this.leaving && !this.handle.is_focused()) this.handle.focus(); });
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

  // ((POLISH-2C) Each part under the pointer kept until its exit (or until it isn't drawn: render), the deepest speaking (of
  // two as deep, the later). GPUI tells a part before the parts around it (v0.1.21 window.rs dispatch_mouse_event: reverse
  // paint order), so keeping the last one entered put a row's words over its choice's or stepper's, and a preset's over its
  // ✕. DEPTH: 2 for a part inside a row or a preset. A part told entered (GPUI counted nothing as hovered after a key, and
  // Herdr dropped the "left" while the pointer stayed inside it): the deeper parts that move didn't tell were left unseen,
  // and go. ((POLISH-2Cc, REV-POLISH-2C's issue 1) Whenever it's told entered, not only again: a key on Row life's −, then a
  // first move straight onto another row (a fresh entry) kept the −'s words over that row's. Each part of depth 2 sits
  // inside one row or preset and rows don't overlap, so one the move didn't tell is one the pointer has left.)
  said(id, text, key = "", depth = 1) {
    this.drawing?.add(id);
    return (on, cx) => {
      if (on) {
        if (!this.told) { this.told = new Set(); cx.timer?.after?.(0, () => { this.told = null; }); }
        this.told.add(id);
        for (const [k, h] of [...this.hovers]) if (k !== id && h.depth > depth && !this.told.has(k)) this.hovers.delete(k);
        this.hovers.delete(id);
        this.hovers.set(id, { id, text, key, depth });
      } else this.hovers.delete(id);
      this.hover = topSaid(this.hovers);
      cx.notify();
    };
  }
  // ((POLISH-2Cc, REV-POLISH-2C's issues 1 and 5) The window itself, around every part: GPUI tells it after all of them, so
  // when it's told entered (the first move after a key, the pointer back from outside), every part under the pointer has
  // been told in that move, and an entry it didn't tell (a row's too) is a part the pointer left unseen: those go. A key,
  // then a first move onto no part, or onto another row and then off it, kept the last part's words over the window.)
  windowSaid(on, cx) {
    // ((POLISH-2Cc) Moves in the window watched (windowMoved) only while the pointer is over this window.)
    if (Boolean(on) !== Boolean(this.inWin)) { this.inWin = Boolean(on); cx.notify(); }
    if (!on) return;
    const n = this.hovers.size;
    for (const k of [...this.hovers.keys()]) if (!this.told?.has(k)) this.hovers.delete(k);
    if (this.hovers.size === n) return;
    this.hover = topSaid(this.hovers);
    cx.notify();
  }
  // ((POLISH-2Cc, REV-POLISH-2C's issue 4) Every pointer move in the window while the pointer is over this one (an observer,
  // run before any part's listeners): one off this window while entries are kept arms one 0 ms timer, which runs once the
  // move's listeners have; the entries still kept then are parts GPUI won't tell an exit for (a key, then a move off the
  // window), and go, the observer with them.) ((POLISH-2Cd, REV-POLISH-2Cb's issue 6) As main.js winMoved: armed only with
  // something kept (an entry, or the window counted under the pointer), and drawing again only if something still is once
  // the move's listeners ran: on a plain exit the parts' and the window's exits have emptied it and drawn the window, and
  // the timer drew it a second time.)
  windowMoved(e, cx) {
    const l = e?.local_position, b = e?.bounds;
    if (!l || !b || !(b.width > 0 && b.height > 0)) return;
    this.off = !(l.x >= 0 && l.y >= 0 && l.x < b.width && l.y < b.height);
    if (!this.off || this.offTask || !cx?.timer || (!this.hovers.size && !this.inWin)) return;
    this.offTask = cx.timer.after(0, cx => {
      this.offTask = null;
      if (!this.off || this.leaving || (!this.hovers.size && !this.inWin)) return;
      this.inWin = false;
      this.hovers.clear();
      this.hover = null;
      cx.notify();
    });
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
    const verb = r.type === "choice" ? "Click a choice" : r.type === "switch" ? r.verb ?? (!r.can ? r.cant ?? "its watcher isn't installed" : r.on ? "Click: switch it off" : "Click: switch it on") : "its \u2212 and + change it";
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
        .on_hover(this.said(id, `${r.title}: ${o[2]}${on ? " (set)" : " \u00b7 Click: set it"}`, "click", 2))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); r.set(i, cx); cx.notify(); })
        .child(o[2]);
    }));
  }
  // (Part P) The Presets row, at the top of every section's page: a pill per preset (shipped, then saved ones with
  // their ✕), the one the values are lit, else "custom"; "Save as preset", which turns the row into a name field.
  presetsEl() {
    const now = this.presetNow(), ready = Boolean(this.answer) && !this.busy;
    const pill = (p, id, on, kids = []) => h_flex().id(id).h(24 * U).pl(10 * U).pr((kids.length ? 4 : 10) * U).gap(4 * U).flex_none().items_center().rounded(4)
      .border(1).border_color(on ? AMBER : INPUT).bg(on ? AMBER : CLEAR).opacity(ready || on ? 1 : 0.5)
      .text_size(11.5 * U).font_weight(on ? 600 : 400).text_color(on ? "#0a100d" : FG).hover(st => st.bg(on ? AMBER : RAISED))
      .on_hover(this.said(id, `${shown(p.name)}: ${aboutOf(p)}${on ? " (the values now)" : " \u00b7 Click: set the look to it"}`, "click"))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.pick(p, cx); cx.notify(); })
      .child(div().whitespace_nowrap().child(shown(p.name))).children(kids);
    const pills = presetsFor().map(p => pill(p, `settings-preset-${p.name.toLowerCase()}`, now === p));
    this.saved.forEach((p, i) => {
      const id = `settings-preset-mine-${i}`, on = now === p, asking = this.deleting === p.name, del = `${id}-delete`;
      pills.push(pill(p, id, on, [div().id(del).h(18 * U).px(4 * U).flex().items_center().rounded(3).hover(st => st.bg(on ? "#c79a3a" : HOVER))
        .on_hover(this.said(del, asking ? `Click again: delete ${shown(p.name)} from ~${PRESETS_FILE}` : `Delete ${shown(p.name)} (a second click deletes it)`, "", 2))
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
      .child(div().text_size(10.5 * U).text_color(DIM).child(now ? `${shown(now.name)}: ${aboutOf(now)}.` : now === null ? "custom: the settings below aren't any preset's." : "Asking comet-core\u2026"))
      .when(Boolean(said), e => e.child(div().id("settings-preset-said").text_size(10.5 * U).text_color(said.warn ? AMBER : MUTED).child(said.text)));
  }
  stepper(id, icon, can, act, text) {
    return div().id(id).size(24 * U).flex_none().flex().items_center().justify_center().rounded(4).border(1).border_color(INPUT)
      .opacity(can ? 1 : 0.35).hover(st => st.bg(RAISED))
      .on_hover(this.said(id, text, id.endsWith("less") ? "-" : "+", 2))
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
      .on_hover(this.said("settings-track-warning", `Init's recorded terminals: ${words}`, ""))
      .child(svg(ICON.alert).flex_none().size(14 * U).text_color(AMBER))
      .child(div().id("settings-track-warning-text").flex_1().min_w(0).text_size(11.5 * U).text_color(AMBER).child(words))];
  }
  render(cx) {
    // ((POLISH-2C) The parts drawn with words this render (said()), and a draw ends the move before it.)
    this.drawing = new Set();
    this.told = null;
    const p = props() ?? {};
    if (p.at && shared(SETTINGS_TOP) !== p.at && !this.leaving) { this.leaving = true; cx.spawn(async () => this.close()); }
    // ((SHOW-M5) Still counted open (a copy reloaded puts itself back), and the keyboard back on a newer comet.kb.)
    if (!this.leaving && !settingsOpen().has(this)) settingsOpen().set(this, this.openedAt);
    this.keepKeys(cx);
    const list = this.sections();
    // ((SHOW-M) Opened on a section's page: that one, once.)
    if (this.sectionId !== null) { const i = list.findIndex(x => x.id === this.sectionId); if (i >= 0) this.section = i; this.sectionId = null; }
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
    if (!this.answer) { if (!this.problem) body.push(div().pt(14 * U).text_size(11 * U).text_color(DIM).child("Asking comet-core\u2026")); }
    else if (!rows.length) body.push(div().pt(14 * U).text_size(11 * U).text_color(DIM).child("Nothing to switch here."));
    else for (const r of rows) body.push(this.rowEl(r));
    const page = v_flex().id("settings-page").w_full().max_w(700 * U).px(24 * U).pt(18 * U).pb(12 * U)
      .child(this.presetsEl())
      .child(div().text_size(15 * U).font_semibold().text_color(FG).child(s.name))
      .child(div().pt(4 * U).pb(10 * U).text_size(11 * U).text_color(DIM).child(s.about))
      .children(body)
      // ((MOD-2C4) A section's closing line (Watch's: what comet doesn't watch yet), plain, after its rows.)
      .when(Boolean(s.foot) && Boolean(this.answer), e => e.child(div().id(`settings-foot-${s.id}`).pt(12 * U).text_size(10.5 * U).text_color(DIM).child(s.foot)));
    const close = div().id("settings-close").absolute().top(10 * U).right(12 * U).size(24 * U).flex().items_center().justify_center()
      .rounded(3).text_color(MUTED).hover(st => st.bg(HOVER).text_color(AMBER))
      .on_hover(this.said("settings-close", "Close comet's settings", "click"))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.close(); })
      .child(svg(ICON.close).size(14 * U));
    // ((POLISH-2C) The warnings' parts said before the hint line is made; a part no longer drawn (another section, a row
    // gone) took its listener with it, so GPUI tells it nothing more: its entry goes.)
    const warnings = [...this.warningEl(), ...this.trackWarningEl()];
    for (const k of [...this.hovers.keys()]) if (!this.drawing.has(k)) this.hovers.delete(k);
    this.drawing = null;
    this.hover = topSaid(this.hovers);
    const h = this.hover, keys = this.naming !== null ? [["type", "the preset's name"], ["enter", "save"], ["backspace", "erase"], ["escape", "cancel"]]
      : [["click", "a row: switch or pick it"], ["\u2212 +", "a number"], ["click \u2715", "close"]];
    const line = h_flex().id("settings-hint").h(24 * U).flex_none().gap(10 * U).items_center().overflow_hidden().border_t(1).border_color(BORDER).pt(2 * U)
      .children(h ? [div().flex_1().min_w(0).whitespace_nowrap().overflow_hidden().text_size(11 * U).text_color(MUTED).child(h.text),
        div().flex_none().text_size(11 * U).font_semibold().text_color(AMBER).child(h.key)]
        : keys.map(([k, w]) => h_flex().flex_none().gap(5 * U).items_center()
          .child(div().text_size(11 * U).font_semibold().text_color(AMBER).child(k))
          .child(div().text_size(11 * U).text_color(DIM).child(w))));
    return v_flex().id("comet-settings").size_full().bg(POPOVER)
      .on_hover((on, cx) => this.windowSaid(on, cx)).when(Boolean(this.inWin), el => el.on_window_mouse_move((e, cx) => this.windowMoved(e, cx)))
      .when(this.naming !== null, el => el.key_context(NAME_CONTEXT))
      .track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .on_action(UNNAME, (_e, cx) => this.unname(cx))
      .children(warnings)
      .child(h_flex().flex_1().min_h(0).items_start()
        .child(nav)
        .child(div().id("settings-body").relative().flex_1().min_w(0).h_full()
          .child(div().id("settings-scroll").size_full().overflow_y_scroll().child(page))
          .child(close)))
      .child(div().flex_none().px(12 * U).pb(6 * U).child(line));
  }
}
