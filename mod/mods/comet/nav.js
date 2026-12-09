// Comet's monitor, folders and life (the redesign's part M2; contract.md, "Added by the lead (Dec 9 2026,
// ~17:05)" and "~17:20"; DESIGN.md §3, §8, §9): where the monitor is and how long it lives.
// - The folder shown: a click, l or Enter on a folder enters it (the map lays out that folder alone, nested from
//   there: layout.js's root); h goes up one, g s back to the space's folder, a part of the path in the top bar
//   goes there. Every folder on the way to the one shown is named with `next --unfold PATH` on every call
//   (comet-core keeps nothing between calls and ignores a PATH it doesn't fold), and so are the folders it folds
//   inside it that the nesting shows as boxes (see wantDeep), a level at a time.
// - The nesting: < and > (and the corner control), from 1 up to as deep as the deepest file below the folder
//   shown (the picture's space.depth, counted from the space's folder), 3 by default; at a home or / space
//   (space.depth null) from 1, a level more at a time while a level brings more folders.
// - Its life: comet-core open --space ID when the layout's copy starts showing a space (it stays open until it's
//   closed, whether or not anything asks for pictures), close on Q or the ✕; every answer written to shared
//   comet.open (RAM's icon). Leaving the layout (^b M, ← RAM) closes nothing. A pane only checks (open alone):
//   whoever docked it opened its space, and a pane mustn't open one the owner closed.
// - The eye (`.`, beside the nesting control; contract.md ~20:20): off (the default), the nesting goes up to
//   space.depth and opens a fold only when every reason in its `why` is `deep`; on, up to space.depth_all, and
//   `ignored` and `git` folds may open too. `big`, `guarded`, `unreadable` and `unlisted` never open with the
//   nesting; at a home or / space, where every fold says `home`, the nesting opens a level at a time as before. The
//   40-file rule holds either way; a picture without `why` (an older comet-core) keeps the rule before it.
// - The place per space: shared comet.place.<space id> {folder, sel, nest, all (only while the eye is on)}, written
//   as it changes and as the copy ends, read as a copy starts (a folder gone: the space's folder); closing forgets
//   all but the nesting and the eye.
// - The pane form (props {space, dock}): a mod pane beside a terminal. Herdr never tells a mod pane its own pane,
//   so whoever docks records it in shared comet.panes {TOKEN: {pane, space, beside}} under the props' dock token;
//   a pane closes itself (pane.close {pane}, never a bare pane.close: that closes the focused pane, which can be
//   the owner's terminal) when its space's monitor is closed.
// No element is built here: draw.js draws, main.js wires the parts, keys.js holds the keys.
import { shared, setShared, run, spaces, panes, focused, props, window as hostWindow } from "herdr";
import { core, hostWords, trouble } from "./engine.js";
import { shown } from "./words.js";
import { prefixes, depthOf, under } from "./layout.js";
import { entryOf, keyFor } from "./keys.js";
import { BOX_BUDGET, FOLDER_BUDGET, parentOf, baseName, tilde } from "./look.js";

export const OPEN = "comet.open", SHOW = "comet.show", PANES = "comet.panes", BACK = "comet.back";
export const placeKey = id => `comet.place.${id}`;
// The view's own keys (part M1's: its zoom and where the canvas is), removed when the monitor closes.
export const viewKeys = id => [`comet.view.${id}.layout`, `comet.view.${id}.pane`];
// The nesting when the owner hasn't set one (at a home or / space, where comet-core can't know how deep the files
// go, 1); comet-core folds folders deeper than ENGINE_DEEP below the space's folder, and those with more than
// ENGINE_BIG files in them (DESIGN.md §13.2).
export const NEST = 3, NEST_UNKNOWN = 1, ENGINE_DEEP = 3, ENGINE_BIG = 40;
// Docking: Herdr's run() only queues the split, so the new pane shows in panes() a moment later: looked for every
// DOCK_STEP ms, DOCK_TRIES times.
export const DOCK_STEP = 50, DOCK_TRIES = 40;
// After a failed open (a code next would say too), it's tried again this much later, the pictures asked meanwhile.
export const OPEN_AGAIN = 10000;
// open and close answer at once (a file and a socket): Herdr stops them after this.
export const OPEN_TIMEOUT = 10000;
// A double-click right after the folder changed lands on the new map: it does nothing then.
export const DOUBLE_MS = 800;
// The codes a failed open can't go past (next would fail the same way): asked again after this long.
const STOPS = { no_engine: 3000, missing: 10000, unrunnable: 10000, timeout: 3000, exec: 3000, garbled: 3000 };
// macOS asks the owner before a program reads these, so comet-core never reads them unless the space's folder is
// inside one (part L): the nesting never opens them (entering one does).
const GUARDED = ["Desktop", "Documents", "Downloads", "Pictures", "Movies", "Music", "Library", ".Trash"];
let tokens = 0;

// A folder the picture says comet-core folds (its files aren't in the picture).
export const byEngine = it => (it?.kind === "folded" && Boolean(it.entry?.folded) && !it.entry?.mine) || (it?.kind === "else" && it.folded);
export const isFolder = it => it?.kind === "card" || it?.kind === "folded" || (it?.kind === "else" && it.folder);
export const isFile = it => it?.kind === "file" || it?.kind === "out" || (it?.kind === "else" && !it.folder);
// The folder on the way from F down to G (G under F): its child folder there.
const childOn = (f, g) => prefixes(g)[depthOf(f)] ?? "";
// Shared comet.panes as an object (each entry {pane, space, beside}).
export const record = () => { const v = shared(PANES); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };

export class Nav {
  constructor(m) {
    this.m = m;
    this.form = "layout";
    this.token = null;
    this.folder = "";
    this.nest = null;
    // The eye: folders git ignores and .git counted in the nesting (and opened with it).
    this.all = false;
    // Folders comet-core folds that the nesting shows as boxes, asked for with their files (--unfold) ...
    this.deep = new Set();
    // ... and those that turned out to hold more than the map draws: not asked for again while here.
    this.big = new Set();
    // Each fold's reasons as the picture gave them while it was folded (once opened, it's listed without them): the
    // eye turned off lets the ignored and git ones go again.
    this.whys = new Map();
    this.noUnfold = false;
    this.chord = null;
    this.navAt = -Infinity;
    // A pane's Inspector over the map: shown on a click, i shows or hides it, Esc hides it.
    this.insp = false;
    this.opened = false;
    this.noOpen = false;
    this.openAt = 0;
    this.done = false;
    this.closing = false;
    this.openAgain = 0;
    this.docking = null;
    this.checking = false;
    this.away = false;
    this.saved = null;
  }

  // ---------------------------------------------------------------- which space, and where in it

  // The space this copy shows: a pane's from its props (wherever the pane goes); the layout's from shared
  // comet.show when RAM named one (set back to null once taken, so it doesn't win at the next ^b M), else the
  // space on screen.
  which() {
    const all = spaces() ?? [], p = props() ?? {};
    if (typeof p.space === "string" && p.space) {
      this.form = "pane";
      this.token = typeof p.dock === "string" && p.dock ? p.dock : null;
      return all.find(s => s.id === p.space) ?? { id: p.space, name: p.space, machine: null, folder: "", missing: true };
    }
    const show = shared(SHOW);
    if (show && typeof show === "object" && typeof show.space === "string") {
      setShared(SHOW, null);
      const s = all.find(x => x.id === show.space);
      if (s) return s;
    }
    return all.find(x => x.active) ?? null;
  }
  // The place kept for the space (comet.place.<id>): the folder shown, the selection, the nesting.
  restore() {
    const p = this.m.space ? shared(placeKey(this.m.space.id)) : null;
    if (p && typeof p === "object") {
      if (typeof p.folder === "string") this.folder = p.folder.replace(/^\/+|\/+$/g, "");
      if (Number.isInteger(p.nest) && p.nest >= 1) this.nest = p.nest;
      if (typeof p.sel === "string" && p.sel) this.m.sel = p.sel;
      if (p.all === true) this.all = true;
    }
    this.saved = JSON.stringify(this.place());
  }
  // The place as kept: the eye only while it's on (a place kept before the eye reads the same).
  place(folder = this.folder, sel = this.m.sel ?? null) { return { folder, sel, nest: this.nest, ...(this.all ? { all: true } : {}), ...(this.m.filters?.place() ?? {}) }; }
  // Written as the folder or the nesting changes (each write of shared state redraws every mod: the selection
  // alone goes with them, and as the copy ends, not at each j or k), and as the copy ends.
  save() {
    const m = this.m;
    if (!m.space || m.space.missing || this.done) return;
    const v = this.place(), s = JSON.stringify(v);
    if (s === this.saved) return;
    this.saved = s;
    setShared(placeKey(m.space.id), v);
  }

  // What layout() needs of the place.
  opts() { return { root: this.folder, nest: this.nestNow(), stripW: this.m.mapW, strip: this.m.stripRoom?.() ?? true, compact: this.form === "pane" }; }
  // The folders to name with --unfold on a next call.
  unfolds() {
    if (this.noUnfold) return [];
    const out = prefixes(this.folder);
    for (const p of [...this.deep].sort()) if (!out.includes(p)) out.push(p);
    return out;
  }
  // A picture came (laid out as L): the folder shown gone, the folders to ask for now.
  took(L, cx) {
    const m = this.m;
    if (L.missing && this.folder) {
      const gone = this.folder;
      this.folder = "";
      this.deep.clear();
      m.sel = null;
      m.relayout();
      m.askNow();
      m.say(`${shown(gone)}/ isn't there any more: back at ${shown(m.space?.name ?? "")}'s folder`, cx);
      this.save();
      return;
    }
    // Asked for, but more than the map draws (the box budget folds it, or a folder it's in): not asked for again
    // while here.
    for (const p of [...this.deep]) if (prefixes(p).some(q => L.auto?.has(q))) { this.deep.delete(p); this.big.add(p); m.askNow(); }
    if (this.wantDeep()) m.askNow();
  }

  // ---------------------------------------------------------------- entering, going up, the path

  // l, a click or Enter on a folder: the map shows that folder alone. On a file, l opens it, as Enter does.
  into(it, cx) {
    const m = this.m;
    if (!it) { m.say(`Pick a folder first (${keyFor("next", this.form)} ${keyFor("prev", this.form)}), or click one`, cx); return; }
    if (!isFolder(it)) { m.edit(cx); return; }
    if (it.gone) { m.select(it.id, cx); m.say(`${shown(it.path)}/ was deleted`, cx); return; }
    const engine = byEngine(it);
    if (engine && this.noUnfold) {
      m.select(it.id, cx);
      m.say(`${shown(it.path)}/ is folded by comet-core, and this comet-core can't list its files (it doesn't know next --unfold)`, cx);
      return;
    }
    this.go(it.path, null, cx);
    if (engine) m.say(`Opening ${shown(it.path)}/: asking comet-core for its files`, cx);
  }
  // h: up one folder, the one you came out of picked.
  up(cx) {
    const m = this.m;
    if (!this.folder) { m.say(`${shown(m.space?.name ?? "This")} is the space's folder: nothing above it here`, cx); return; }
    this.go(parentOf(this.folder), `dir:${this.folder}`, cx);
  }
  // g s: back to the space's folder, the folder you came out of picked.
  top(cx) {
    const m = this.m;
    if (!this.folder) { m.say(`Already at ${shown(m.space?.name ?? "the space")}'s folder`, cx); return; }
    this.go("", `dir:${childOn("", this.folder)}`, cx);
  }
  // A part of the path: that folder, the one on the way back down picked.
  goPath(path, cx) {
    if (path === this.folder) { this.m.say(`${path ? `${shown(path)}/` : `${shown(this.m.space?.name ?? "")}'s folder`} is the folder shown`, cx); return; }
    this.go(path, under(this.folder, path) ? `dir:${childOn(path, this.folder)}` : null, cx);
  }
  // The folder shown is now PATH ("": the space's folder), PICK picked in it.
  go(path, pick, cx) {
    const m = this.m, before = this.unfolds().join("\n");
    this.folder = path;
    this.chord = null;
    this.navAt = Date.now();
    this.big.clear();
    m.sel = pick;
    if (!pick) this.insp = false;
    m.relayout();
    this.wantDeep();
    // (The current picture at once, with the folders to unfold as they are now.)
    if (this.unfolds().join("\n") !== before) m.askNow();
    // (The canvas shows the new map fitted, another folder being its top, and fits it again as its folder's files come
    // in while the owner leaves the view be: canvas.js placed().)
    m.refresh({ top: true, map: true, insp: true, hint: true }, cx);
    this.save();
  }
  // A double-click right after the folder changed: its second click lands on the new map.
  justMoved() { return Date.now() - this.navAt < DOUBLE_MS; }
  // The path in the top bar: the space's name, then each folder down to the one shown.
  parts() {
    const s = this.m.space, name = s ? `${shown(this.m.pic?.space?.name ?? s.name)}${s.machine ? ` @${s.machine}` : ""}` : "comet";
    return [{ path: "", label: name }, ...prefixes(this.folder).map(p => ({ path: p, label: shown(baseName(p)) }))];
  }
  // A part's words on the hint line.
  partHint(path) {
    const s = this.m.space, here = path === this.folder, name = shown(this.m.pic?.space?.name ?? s?.name ?? ""), k = d => keyFor(d, this.form);
    if (path === "") {
      const where = `${name} · ${shown(tilde(s?.folder ?? "", this.m.home))}${s?.machine ? ` on ${s.machine}` : ""}`;
      return here ? { text: `${where} · the space's folder, shown now` } : { text: `${where} · the space's folder`, click: "go there", key: k("top") };
    }
    if (here) return { text: `${shown(path)}/ · the folder shown · ${k("up")} goes up one, ${k("top")} back to ${name}'s folder` };
    return { text: `${shown(path)}/ · a folder above the one shown`, click: "go there", key: path === parentOf(this.folder) ? k("up") : null };
  }

  // ---------------------------------------------------------------- the nesting

  // Whether comet-core knows how deep the space's files go: not at a home or / space (space.depth null).
  depthKnown() { const d = this.m.pic?.space?.depth; return d === undefined || (d !== null && Number.isFinite(Number(d))); }
  // As deep as the deepest file below the folder shown: the picture's space.depth is counted from the space's
  // folder. Not known (null), or an older comet-core (none): as deep as the folders the picture names go, so
  // each > opens a level while a level brings more folders.
  // (Below the folder shown: as deep as the folders the picture lists there go, when it lists them all; one
  // comet-core folds there may hold deeper ones, and then space.depth says.)
  nestMax() {
    const pic = this.m.pic, d = this.depth(), base = depthOf(this.folder);
    let k = 1, unlisted = false;
    for (const f of pic?.files ?? []) {
      if (!f?.folder || !under(f.path, this.folder) || f.path === this.folder) continue;
      k = Math.max(k, depthOf(f.path) - base);
      if (f.folded && f.count !== 0) unlisted = true;
    }
    if (d != null && Number.isFinite(Number(d))) return Math.max(1, unlisted ? Number(d) - base : Math.min(Number(d) - base, k));
    return k;
  }
  // The space's depth the nesting goes up to: space.depth, or with the eye on space.depth_all (an older comet-core
  // without it: space.depth).
  depth() { const sp = this.m.pic?.space; return this.all && sp && sp.depth_all !== undefined ? sp.depth_all : sp?.depth; }
  // The nesting shown: the owner's (3 unless set; 1 where the depth isn't known), or the most the folder shown
  // allows when that's less (so going back up shows the owner's again).
  nestNow() { return Math.max(1, Math.min(this.nest ?? (this.depthKnown() ? NEST : NEST_UNKNOWN), this.nestMax())); }
  fewer(cx) {
    const n = this.nestNow();
    if (n <= 1) { this.m.say("1 level of boxes: the fewest", cx); return; }
    this.setNest(n - 1, cx);
  }
  more(cx) {
    const n = this.nestNow(), max = this.nestMax(), here = this.folder ? `${shown(this.folder)}/` : shown(this.m.space?.name ?? "this space");
    if (n >= max) { this.m.say(`${n} ${n === 1 ? "level" : "levels"} of boxes: as deep as the folders in ${here} go`, cx); return; }
    this.setNest(n + 1, cx);
  }
  setNest(n, cx) {
    const m = this.m, before = this.unfolds().join("\n");
    this.nest = n;
    m.relayout();
    this.wantDeep();
    if (this.unfolds().join("\n") !== before) m.askNow();
    m.refresh({ map: true, insp: true, hint: true }, cx);
    m.say(`${n} ${n === 1 ? "level" : "levels"} of boxes`, cx);
    this.save();
  }
  // The folders comet-core folds for being deep (more than ENGINE_DEEP levels below the space's folder) inside
  // the folder shown, that the nesting shows as boxes: asked for with --unfold, so they're drawn open, a level at
  // a time (each answer names the next level's). Only small ones (at most ENGINE_BIG files: a bigger one may be
  // folded for its size as well, which stays, as do what git ignores and .git: DESIGN.md §2, §13.2; entering one
  // opens it). Not a folder macOS guards (it would ask the owner), nor a deleted one. At a home or / space, where
  // comet-core lists one level and counts nothing, every level opens so. A level opens whole or not at all: all
  // its folders, when their files and those of the levels above fit the map's budget (BOX_BUDGET files,
  // FOLDER_BUDGET folders); else it and the deeper ones stay fields of dots. True when the set changed.
  wantDeep() {
    const m = this.m, pic = m.pic, want = new Set();
    if (pic && !this.noUnfold) {
      const base = depthOf(this.folder), max = this.nestNow(), unknown = !this.depthKnown(), here = new Set(), levels = new Map();
      for (const f of pic.files ?? []) {
        if (!f?.folder || !under(f.path, this.folder) || f.path === this.folder) continue;
        here.add(f.path);
        const rel = depthOf(f.path) - base;
        if (!f.folded || this.big.has(f.path) || f.gone) continue;
        const why = Array.isArray(f.why) ? f.why : null;
        if (why) this.whys.set(f.path, why);
        if (why ? !this.opens(why, unknown) : /(^|\/)\.git(\/|$)/.test(f.path)) continue;
        if (this.guarded(f.path)) continue;
        const counted = Number.isFinite(f.count) && !f.more;
        // (Its reasons decide when it gives them; else, as comet-core folded before `why`, deeper than ENGINE_DEEP.)
        if (unknown ? !(counted || f.count == null) : !((why || depthOf(f.path) > ENGINE_DEEP) && counted && f.count <= ENGINE_BIG)) continue;
        (levels.get(rel) ?? levels.set(rel, []).get(rel)).push({ path: f.path, files: counted ? f.count : 0 });
      }
      // (Those asked for before that the picture lists open now stay asked for, or they'd fold again.)
      let files = 0, dirs = 0;
      for (const p of this.deep) if (here.has(p) && depthOf(p) - base <= max && !this.big.has(p) && (!this.whys.has(p) || this.opens(this.whys.get(p), unknown))) { want.add(p); dirs++; }
      if (want.size) for (const f of pic.files) if (f && !f.folder && prefixes(parentOf(f.path)).some(q => want.has(q))) files++;
      for (let rel = 1; rel <= max; rel++) {
        // (One with more files than the map draws can't open in place: it stays a field; the rest of its level opens
        // whole or not at all.)
        const level = (levels.get(rel) ?? []).filter(x => x.files <= BOX_BUDGET), add = level.reduce((a, x) => a + x.files, 0);
        if (!level.length) continue;
        if (files + add > BOX_BUDGET || dirs + level.length > FOLDER_BUDGET) break;
        for (const x of level) want.add(x.path);
        files += add;
        dirs += level.length;
      }
    }
    const same = want.size === this.deep.size && [...want].every(p => this.deep.has(p));
    this.deep = want;
    return !same;
  }
  // Whether a fold whose reasons are WHY opens with the nesting: each of them `deep`, or with the eye on `ignored` or
  // `git`; at a home or / space (HOME) `home` too, the reason every fold there gives. Never `big`, `guarded`,
  // `unreadable` nor `unlisted`.
  opens(why, home) {
    const may = r => r === "deep" || (home && r === "home") || (this.all && (r === "ignored" || r === "git"));
    return why.length > 0 && why.every(may);
  }
  // . and the eye: the folders git ignores and .git counted in the nesting or not, for this space (kept with its
  // nesting). Off with the nesting deeper than space.depth: the nesting comes down to it.
  eye(cx) {
    const m = this.m, before = this.unfolds().join("\n");
    this.all = !this.all;
    const d = m.pic?.space?.depth;
    if (!this.all && this.nest != null && d != null && Number.isFinite(Number(d)) && this.nest > Math.max(1, Number(d))) this.nest = Math.max(1, Number(d));
    m.relayout();
    this.wantDeep();
    if (this.unfolds().join("\n") !== before) m.askNow();
    m.refresh({ map: true, insp: true, hint: true }, cx);
    const n = this.nestNow(), lv = `${n} ${n === 1 ? "level" : "levels"} of boxes`;
    m.say(this.all ? `Folders git ignores and .git now count in the nesting: ${lv}, up to ${this.nestMax()} here` : `Folders git ignores and .git left out of the nesting: ${lv}, up to ${this.nestMax()} here`, cx);
    this.save();
  }
  // A folder macOS guards (part L's list): the home's Desktop, Documents and the like, other volumes, other
  // people's homes; only where the space's folder holds them.
  guarded(path) {
    const s = this.m.space, base = String(s?.folder ?? "").replace(/\/+$/, ""), full = `${base}/${path}`, home = String(this.m.home ?? "").replace(/\/+$/, "");
    if (home && GUARDED.some(g => full === `${home}/${g}` || full.startsWith(`${home}/${g}/`))) return true;
    if (/^\/Volumes\/[^/]+/.test(full)) return true;
    return /^\/Users\/[^/]+/.test(full) && home && !(full === home || full.startsWith(`${home}/`)) && full !== "/Users/Shared" && !full.startsWith("/Users/Shared/");
  }

  // ---------------------------------------------------------------- opening and closing

  // comet-core open --space ID: the space's monitor is open from now until it's closed (✕, q), whether or not
  // anything asks for its pictures. Its answer (every open space) goes into shared comet.open for RAM's icon.
  // A comet-core before open (bad_args) leaves the monitor as before: open while next is asked.
  // A pane only checks (comet-core open, alone): whoever docked it (the monitor's |, RAM's icon) opened its space,
  // and a pane Herdr brings back as it starts, or one left after its monitor was closed (alone in its space's only
  // tab), mustn't open it again. Its space not in the answer: the monitor was closed, so the pane closes.
  async open(cx) {
    const m = this.m, pane = this.form === "pane", a = await core(pane ? ["open"] : ["open", "--space", m.space.id], OPEN_TIMEOUT);
    if (m.closed) return { a, wait: 0 };
    if (a.ok && a.answer.kind === "open") {
      this.share(a.answer);
      if (pane && !(a.answer.spaces ?? []).some(s => s?.id === m.space.id)) { this.closedElsewhere(cx); return { a, wait: 0 }; }
      this.opened = true;
      this.openAt = Date.now();
      return { a, wait: 0 };
    }
    if (!a.ok && a.code === "bad_args") { this.noOpen = true; return { a, wait: 0 }; }
    if (!a.ok && STOPS[a.code]) return { a, wait: STOPS[a.code] };
    // (Anything else, no_space or running say: next says it too, and is asked as before; open again a while later.)
    if (!a.ok) this.openAgain = Date.now() + OPEN_AGAIN;
    return { a, wait: 0 };
  }
  share(answer) {
    const list = (Array.isArray(answer?.spaces) ? answer.spaces : []).filter(s => s && typeof s.id === "string")
      .map(s => ({ id: s.id, name: String(s.name ?? ""), unseen: Number(s.unseen) || 0 }));
    setShared(OPEN, { at: Date.now(), spaces: list });
  }
  // Whether the copy may open the space (not once the owner closed it here, nor while it's closing it).
  mayOpen() { return !this.opened && !this.noOpen && !this.done && !this.closing && Date.now() >= this.openAgain; }
  // Q and the ✕: the monitor closed (comet-core close --space ID, comet.open from its answer), every pane
  // comet.panes names for it closed at once (this one last), its place forgotten but the nesting, its view
  // removed; then the layout goes back (as ← RAM does).
  close(cx) {
    const m = this.m, s = m.space;
    if (this.closing) return;
    // (While a dock waits for its pane: closing now would leave that pane unrecorded, so it couldn't close itself.)
    if (this.docking) { m.say(`Putting the monitor beside your terminal: ${keyFor("close", this.form)} closes it once its pane is there`, cx); return; }
    if (!s || s.missing || m.state === "remote" || m.state === "none") { if (this.form === "pane") this.closePanes(s?.id, cx); else m.back(cx); return; }
    this.closing = true;
    cx.spawn(async cx => {
      const a = this.noOpen ? { ok: true, answer: null } : await core(["close", "--space", s.id], OPEN_TIMEOUT);
      this.closing = false;
      if (m.closed) return;
      // (No engine: nothing is watched; a comet-core before close: the monitor closes as it did, when next stops.)
      if (!(a.ok || a.code === "no_engine" || a.code === "bad_args")) {
        const why = a.code === "timeout" ? `comet-core took longer than ${a.secs} s to answer and was stopped` : trouble(a.code ?? "garbled", a, m.platform).hint;
        m.say(`The monitor stays open: ${why}`, cx);
        return;
      }
      if (a.ok && a.answer?.kind === "open") this.share(a.answer);
      this.done = true;
      setShared(placeKey(s.id), this.place("", null));
      // (The view kept for the space forgotten, the layout's and a pane's; the canvas writes it no more.)
      m.canvas?.forget();
      for (const k of viewKeys(s.id)) setShared(k, null);
      this.closePanes(s.id, cx);
      if (this.form !== "pane") m.back(cx);
    });
  }
  // Every pane comet.panes names for space ID that panes() still has, closed (this copy's own last), and their
  // entries dropped with those whose panes are gone. A pane not named there can't be closed by its id: it says
  // the monitor is closed (Herdr's own close takes it away).
  closePanes(id, cx) {
    const all = new Set((panes() ?? []).map(p => p.pane)), rec = record(), mine = this.myPane(), keep = {};
    const shut = [];
    for (const [t, r] of Object.entries(rec)) {
      if (!r || typeof r !== "object" || !all.has(r.pane)) continue;
      if (r.space === id) { if (r.pane !== mine) shut.push(r.pane); continue; }
      keep[t] = r;
    }
    if (JSON.stringify(keep) !== JSON.stringify(rec)) setShared(PANES, keep);
    for (const p of shut) this.shut(p, cx);
    if (this.form === "pane") this.closeMine(cx, mine);
  }
  // pane.close {pane}, but not for a pane alone in its space's only tab: Herdr would close the space with it,
  // asking the owner first ("Close space?"). Such a pane stays, saying its monitor is closed. True when closed.
  shut(pane, cx) {
    const all = panes() ?? [], info = all.find(p => p.pane === pane);
    if (!info || this.lone(pane)) return false;
    try { run("pane.close", { pane }); return true; } catch (err) { this.m.say(`Couldn't close a pane of this monitor: ${hostWords(err)}`, cx); return false; }
  }
  // Whether PANE is alone in its space's only tab (closing it would close the space).
  lone(pane) {
    const all = panes() ?? [], info = all.find(p => p.pane === pane);
    if (!info) return false;
    const alone = !all.some(p => p.tab === info.tab && p.pane !== pane);
    const space = (spaces() ?? []).find(s => (s.tabs ?? []).some(t => t.id === info.tab));
    return alone && (space?.tabs?.length ?? 1) <= 1;
  }
  closeMine(cx, mine = this.myPane()) {
    if (!mine || !this.shut(mine, cx)) {
      // (No record of its own pane: it can't close itself; or it's its space's only pane, which comet leaves, as
      // closing it would close the space: each says so, and Herdr's own pane close takes it away.)
      const m = this.m;
      m.state = mine && this.lone(mine) ? "lone" : "closed";
      m.pic = null;
      m.L = null;
      m.sel = null;
      m.refresh({ top: true, map: true, insp: true, hint: true }, cx);
      return;
    }
  }
  // A picture's space.open: false while the space's monitor isn't open. A pane closes itself (the monitor was
  // closed elsewhere: its ✕, Q, RAM's icon menu); the layout's copy, which the owner is looking at, opens it again.
  checkOpen(pic, cx) {
    if (pic?.space?.open !== false || !this.opened || this.done || this.closing) return;
    if (this.form === "pane") { this.closedElsewhere(cx); return; }
    // (At most once in 10 s: a comet-core that kept saying false would have it asked again and again.)
    if (Date.now() - (this.reopened ?? -Infinity) < 10000) return;
    this.reopened = Date.now();
    this.opened = false;
    this.m.askNow();
  }
  // Shared comet.open newer than this copy's own open, without its space: asked once more (comet-core open,
  // alone) before a pane closes itself, so a list read just before this copy opened it closes nothing.
  watch(cx) {
    if (this.form !== "pane" || !this.opened || this.done || this.checking) return;
    const v = shared(OPEN), at = Number(v?.at);
    if (!Number.isFinite(at) || at <= this.openAt || !Array.isArray(v?.spaces) || v.spaces.some(s => s?.id === this.m.space?.id)) return;
    this.checking = true;
    this.openAt = at;
    cx.timer.after(0, cx => cx.spawn(async cx => {
      const a = await core(["open"], OPEN_TIMEOUT);
      this.checking = false;
      if (this.m.closed || !a.ok || a.answer.kind !== "open") return;
      if ((a.answer.spaces ?? []).some(s => s?.id === this.m.space?.id)) { this.openAt = Date.now(); this.share(a.answer); return; }
      this.closedElsewhere(cx);
    }));
  }
  closedElsewhere(cx) {
    this.done = true;
    // (Closed: its view forgotten, as the closer forgot it; this copy's end mustn't write it back.)
    this.m.canvas?.forget();
    this.closePanes(this.m.space?.id, cx);
  }

  // ---------------------------------------------------------------- the pane form

  // This pane copy's own pane: comet.panes under its props' dock token (the record can come a moment after the
  // copy starts: the copy reads it again as shared state changes). Whoever acts on it checks panes() (shut()).
  myPane() {
    if (this.form !== "pane" || !this.token) return null;
    const r = record()[this.token];
    return r && typeof r.pane === "string" ? r.pane : null;
  }
  // The pane it was docked beside, while it's there.
  beside() {
    const r = this.token ? record()[this.token] : null;
    return r && typeof r.beside === "string" && (panes() ?? []).some(p => p.pane === r.beside) ? r.beside : null;
  }
  // The pane on screen: its tab the one shown, in a layout that shows tabs (not the monitor's own), the window
  // not hidden. A pane's copy outlives a layout switch (Herdr keeps a tab's mod panes), so it stops asking while
  // it's off screen.
  onScreen() {
    if (this.form !== "pane") return true;
    if (shared("layout") === "comet" || hostWindow()?.visible === false) return false;
    const p = this.myPane(), info = p ? (panes() ?? []).find(x => x.pane === p) : null, tab = shownTab();
    return !info || !tab || info.tab === tab;
  }
  // Esc with nothing left to clear, in a pane: the keyboard back to the pane it was docked beside.
  giveBack(cx) {
    const b = this.beside();
    if (!b) { this.m.say("Click the terminal to type there (the pane this monitor was put beside is gone)", cx); return; }
    try { run("pane.focus", { pane: b }); } catch (err) { this.m.say(`Couldn't give the keyboard back: ${hostWords(err)}`, cx); }
  }
  // Whether a popup closing over this copy (shared comet.kb) gives it the keyboard: the layout's always; a pane's
  // only while it's the focused pane (the owner was in it).
  mayTakeKeys() { const p = this.myPane(); return this.form !== "pane" || (p != null && focused()?.pane === p); }
  // i, in a pane: the picked part in the Inspector over the map, or hidden again.
  inspector(cx) {
    const m = this.m;
    if (this.form !== "pane") { m.say(`The Inspector is on the right here (${keyFor("inspector", "pane")} shows or hides it in a pane)`, cx); return; }
    if (!m.sel && !this.insp) { m.say(`Pick something first (${keyFor("next", this.form)} ${keyFor("prev", this.form)}, or a click): ${keyFor("inspector", this.form)} shows it in the Inspector`, cx); return; }
    this.insp = !this.insp;
    m.refresh({ insp: true, hint: true }, cx);
  }
  // ⤢ in a pane's top bar: this space's monitor in its own layout (as ^b M), and back from there to this layout.
  toLayout(cx) {
    const m = this.m, s = m.space;
    if (!s || s.missing) return;
    const here = shared("layout");
    try {
      setShared(SHOW, { at: Date.now(), space: s.id });
      if (typeof here === "string" && here && here !== "comet") setShared(BACK, here);
      run("layout.switch", { name: "comet" });
    } catch (err) { m.say(`Couldn't open the monitor's layout: ${hostWords(err)}`, cx); }
  }
  // The copy ends: its place written; a pane's entry in comet.panes dropped once its pane is gone.
  ended() {
    this.save();
    if (this.form !== "pane" || !this.token) return;
    const rec = record(), r = rec[this.token];
    if (r && !(panes() ?? []).some(p => p.pane === r.pane)) { const next = { ...rec }; delete next[this.token]; setShared(PANES, next); }
  }

  // ---------------------------------------------------------------- docking

  // | and the dock button (the layout's): this space's monitor as a pane beside the pane the owner was in (pane.split
  // right, mod comet, props {space, dock: a new token}), the keyboard back to that pane (pane.focus), then back to
  // comet.back's layout. Herdr's run() only queues commands, so the new pane (the comet pane panes() didn't list
  // before, in that tab) is looked for as Herdr makes it, recorded in comet.panes {token: {pane, space, beside}},
  // and only then the layout switch (it ends this copy). One pane per space a tab: where this monitor has one, that
  // pane gets the keyboard instead (it takes it as it becomes the focused pane: main.js render()).
  dock(cx) {
    const m = this.m, s = m.space;
    if (this.form === "pane") { m.say("This monitor is already beside your terminal (Herdr's dots at the top of its pane move it in its tab)", cx); return; }
    if (!s || s.missing || m.state === "remote" || m.state === "none") { m.say("No space's monitor to put beside a terminal", cx); return; }
    // (Not before comet-core open has answered: the pane only checks that its space is open, so a pane docked
    // before would find it closed and close itself.)
    if (!this.opened && !this.noOpen) { m.say(`The monitor isn't open yet: ${keyFor("dock", this.form)} puts it beside your terminal once it is`, cx); return; }
    if (this.docking) return;
    const f = focused(), beside = f?.pane ?? null, before = panes() ?? [];
    if (!beside) { m.say("No pane to put it beside: open a terminal tab first", cx); return; }
    const tab = before.find(p => p.pane === beside)?.tab ?? f.tab, now = new Set(before.map(p => p.pane));
    const rec = record(), keep = {};
    for (const [t, r] of Object.entries(rec)) if (r && typeof r === "object" && now.has(r.pane)) keep[t] = r;
    if (JSON.stringify(keep) !== JSON.stringify(rec)) setShared(PANES, keep);
    const there = Object.values(keep).find(r => r.space === s.id && before.find(p => p.pane === r.pane)?.tab === tab);
    try {
      if (there) {
        run("pane.focus", { pane: there.pane });
        run("layout.switch", { name: m.backTo() });
        return;
      }
      const token = `d${Date.now().toString(36)}${(++tokens).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
      run("pane.split", { direction: "right", pane: beside, mod: "comet", props: { space: s.id, dock: token } });
      run("pane.focus", { pane: beside });
      this.docking = { token, space: s.id, beside, tab, now, tries: 0 };
      cx.timer.after(DOCK_STEP, cx => this.docked(cx));
    } catch (err) { m.say(`Couldn't put it beside your terminal: ${hostWords(err)}`, cx); }
  }
  docked(cx) {
    const d = this.docking, m = this.m;
    if (!d || m.closed) return;
    const made = (panes() ?? []).find(p => p.mod === "comet" && !d.now.has(p.pane) && (!d.tab || p.tab === d.tab));
    if (!made && ++d.tries < DOCK_TRIES) { cx.timer.after(DOCK_STEP, cx => this.docked(cx)); return; }
    this.docking = null;
    if (!made) { m.say("The monitor's pane didn't come: Herdr says why when it can't split a pane", cx); return; }
    setShared(PANES, { ...record(), [d.token]: { pane: made.pane, space: d.space, beside: d.beside } });
    try { run("layout.switch", { name: m.backTo() }); } catch (err) { m.say(`Couldn't go back: ${hostWords(err)}`, cx); }
  }

  // ---------------------------------------------------------------- the g chord

  // The key after a chord's first (g): its entry in keys.js (g s: the space's folder); Esc cancels; anything else
  // cancels it and says so.
  chordKey(k, cx) {
    const m = this.m, first = this.chord, x = entryOf(`${first} ${k}`, this.form), does = x && m.does[x.does];
    this.chord = null;
    if (does) does(cx);
    else if (k === "escape") m.showHint(true);
    else m.say(`${first} ${k} isn't a key here: ${keyFor("top", this.form)} goes back to ${shown(m.space?.name ?? "the space")}'s folder`, cx);
  }
}

// The tab on screen: the shown space's selected tab.
function shownTab() {
  const s = (spaces() ?? []).find(x => x.active);
  return s?.tabs?.find(t => t.active)?.id ?? null;
}
