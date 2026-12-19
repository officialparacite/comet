// The tree map (contract.md, Dec 11 2026, round 2 "the tree from /" and 2b "comet on any screen"): the layout L in tree
// mode, worked out once per picture (never in render: DESIGN.md §8). Plain math, no Herdr calls, so node runs it as it is
// (tests/mod/t2.mjs, tree.mjs, tp.mjs) and Herdr's engine times it (the probe). Its rules are the reference renders'
// (~/.local/state/comet-dev/manim/real_view3.py flatten3, real_view2.py build and chain_label), in comet's sizes:
// - (T2) One tree from `/`: every path at its real place (the picture's space.home and space.tmp say where `~/` and
//   `$TMPDIR/` are), one row per folder or file, folders first, then files, by name (code unit order). A run of folders
//   that each hold one folder is one row (`~/projects/testing/`), split when a second thing shows inside; never past a
//   space's folder or a group, and `/` stands alone. No nesting limit: live paths unfold down to their file.
// - (T2) Two trees at rest: `/` alone (pinned) and each shown space's folder row alone (named by its whole place). A live
//   path inside a space joins it: its row sits at its real place in the tree from `/` and stands alone again when none
//   does. A space is never shown twice. Several spaces (C2's merged pictures, pic.spaces) each have their row.
// - (T2) Row life (shared comet.rowlife, 10 s): a path lives while its last touch is younger than the row life; its
//   meter is the life left. Nothing is exempt but `/` and the spaces' rows (always shown).
// - (T2) Fold back (shared comet.foldto: "top" | 1 | 2 | 3, 1 by default): dead rows leave, each tree keeping the first
//   N levels it showed as gray rows. Folders opened by hand (comet.tree.open.<space>: key -> true) stay open until closed
//   (false), their dead rows gray, the engine's `ls` of them (O.listed) as `listed` rows.
// - (T2) Busy folders: a folder whose open contents would take more than BUSY_AT live rows folds into one row with
//   `busy {count, kinds, meter}`, deepest first, reopening below BUSY_OPEN; never `/`, a space's folder or its parents, a
//   folder holding a sensitive file, one opened by hand. (M6: R2F-b's hover list shows a busy folder's rows; nothing
//   opens one in place.)
// - Programs' own files are rows like any others (round 2: nothing is exempt; MD made it so, M8 took the `own` Try switch
//   and its settings row away: they did nothing in tree mode).
// - Group numbered folders (o.group, the `group` Try switch, on when absent): sibling folders whose names are the same
//   once digit runs are replaced, 3 or more alive, share one row "prefix-…" ×N; ((FP) a click opens it as a folder's:
//   O.open by the group's key, closed when absent). Digit runs of 9 or more in a shown name read "…".
// Rows (contract "Between the parts", T2 -> L2, F2, H2): {id, key, path (display: "~/…", "$TMPDIR/…", "/…"), real (the
// absolute folder or file), name (full), depth, parent, kind, live, gray, manual, listed, busy, chain, space, pinned,
// ends (ms: when it dies; Infinity: it doesn't)} with today's places and lights for the drawing; surviving rows keep their
// objects and ids from the layout before (L.how: fresh, kept, patched).
import { keep } from "./build.js";
import { tries } from "./comets.js";
import { procColor } from "./hues.js";
import { U, RED, textW, num } from "./look.js";
// ((SHOW-M5) The chips' lens: the tree's entries as it sees them, and the processes a row in the tree owes to them.)
// ((CLOSE-RUNS) And a who row's run and kind runs, for the close rule.)
import { lensEntry, lensTouchers, timesOf, alarmAt, alertTimes, keptLit, runOfRow, kindRunsOf, procEntry, bareEntry, ownKind } from "./lens.js";
// ((CLOSE-RUNS) The close rule's runs: each picture's run table, the walk to a run's top, the prompt test (runs.js).)
import { runsOf, walkCtx, runWalk, PROMPT_PROGRAMS } from "./runs.js";
// ((ROWLIFE-2C) Row life's floor: a change of Row life never brings dead rows back.)
import { floorFor, sinceOf } from "./rowlife.js";
// ((MD) The own files tree mode leaves out: none (round 2).)
const NO_OWN = new Set();
// ((ALERT-2Cc) The most an alert's touch and the row's newest touch can be apart and share one light (ms): a take's light
// waits no longer (tabs.js PREV_MS, its cable's growth, the replay and the ripple).
export const SAME_TAKE_MS = 3000;

// ((B2-X) The Map choice went with boxes mode (round 2): the tree is the only map.)
// The `group` switch in shared comet.try: on when absent.
export const groupOf = t => !(t && typeof t === "object" && t.group === false);
// ---- (T2) the round 2 settings the tree reads (shared; C2's settings window writes them).
export const ROWLIFE = "comet.rowlife", FOLDTO = "comet.foldto", SAFETY = "comet.safety";
export const ROWLIFE_S = 10, FOLDTO_CHOICES = ["top", 1, 2, 3], FOLDTO_DEFAULT = 1;
// A row life in seconds (1 to 3600; anything else the default); fold back's levels (0 for "the top"); the safety limit.
// ((SHOW-M2) Halves too (Row life's steps are 0.5 s to 10 s: the monitor reads the setting by chips.js rowLifeOf).)
export const rowLifeOf = v => Number.isFinite(v) && v >= 0.5 && v <= 3600 ? v : ROWLIFE_S;
export const foldToOf = v => v === "top" ? 0 : [1, 2, 3].includes(v) ? v : FOLDTO_DEFAULT;
export const safetyOf = v => v !== false;
// Busy folders: fold over BUSY_AT live rows, open again under BUSY_OPEN (no flicker at the threshold).
export const BUSY_AT = 40, BUSY_OPEN = 30;
// ((SPEED-2b) A folder's live rows counted no further than this: past BUSY_AT, the most any rule asks.)
const LIVE_CAP = BUSY_AT + 1;
// (T2b) A busy row's kinds in this order (the rest after, by name).
const KIND_RANK = { read: 0, write: 1, new: 2, create: 3, gone: 4 };
// How many rows the fold-back memory keeps at most (the oldest go first).
export const KEPT_MAX = 4000;
// How many places the kept node tree may hold before it's made afresh (a long session's old paths let go).
export const NODES_MAX = 60000;
// ((CRASH3) The kept node tree and the places cache (L.nodes, L.absOf) let go of what nothing alive uses once they pass
// NODES_SWEEP and NODES_SLACK times what the picture has: on the owner's real load (every part's commands in one Kiro
// terminal: ~4,000 outside files a picture, ~3,000 new places a minute) they grew to NODES_MAX in about 20 minutes, each
// view its own (~1 KB a node in QuickJS: ~60-80 MB a view before it was made afresh, and the old one left as garbage that
// only a collection frees), which filled the window's one VM with the layout and a pane open. A node is ~45 fields: the
// slack kept small (each sweep is one pass over the map, every ~1,000 new places on his load).)
export const NODES_SWEEP = 4096, NODES_SLACK = 1.25;
// (TEST-ONLY switch, on in the app: soak.mjs draws a reel with it off and on and compares what's drawn.)
export const SWEEP = { on: true, n: 0 };
// ((LAYOUT-2C) TEST-ONLY switch, on in the app: a death's layout from the layout before's rows (treeLayout's deathsAlone); n
// counts them. layout.mjs lays scenes out with it off and on and compares every layout's rows.)
export const DEATHS = { on: true, n: 0, rows: 0, why: {} };
// ((LAYOUT-2C2) TEST-ONLY switch, on in the app: a layout that takes the whole path (a chip's lens, a search, held rows, the
// whole space) keeps the quick index of the layout before it (L.ix0) for the next quick one; resumed counts the quick
// layouts that took such a kept index, grays the whole-path layouts that took their gray rows' +N from it. layout2c.mjs
// lays lens scenes out with it off and on and compares every layout.)
export const LENSIX = { on: true, resumed: 0, grays: 0 };
// ((SHARE-2Cd, for the checks) The index's updates given a change log: from it (log), or over every entry (bulk).)
export const TREE_LOGS = { log: 0, bulk: 0 };
// ((LAYOUT-2C2, the review of LAYOUT-2C's issue 8) TEST-ONLY switch, OFF in the app: L.byPath (each path's row, through its
// place), read by no mod code (a death's layout copied it whole each time); the checks' harness turns it on (harness.mjs
// loadMod), and layout2c.mjs 9 lays layouts out with it off and on.)
export const BYPATH = { on: false };
// ((LAYOUT-2C3, the lead's call: the picture's tree stage about 1.4x cheaper, nothing drawn changed) TEST-ONLY switch, on in
// the app: a kept row whose node is as its fields were made from (its members the very array of the layout before: the
// index's memo of them holds while the node's version holds, membersNow), its process's colour, its last toucher and its
// library mark the same, and its place, words and shape the same, takes its clock alone, its light (lightOf) not worked out
// again: 94% of the real scene's picture layouts' rows (135,301 of 143,870 in 72 staged pictures, Busy folders open on),
// lightOf and its checks about a quarter of a picture's layout in an interpreter. n counts them; layout2c.mjs 12 lays scenes
// out with it off and on and compares every layout.)
export const LIGHTKEEP = { on: true, n: 0 };
// ((LAYOUT-2C3) TEST-ONLY switch, on in the app: rows' words kept on their nodes (treeLayout's names); layout2c.mjs 12 lays
// scenes out with it off and on.)
export const NAMES = { on: true };
const NO_MEM = Object.freeze([]);
// ((LAYOUT-2C) TEST-ONLY counts: the rows a staged layout copied from the drawn one (own), the clocks it kept for the commit.)
export const COW = { copied: 0, settled: 0 };
/** ((LAYOUT-2C) Layout L's kept rows given the clocks it worked out for them (L.times), once: a staged layout's kept rows are
 * the drawn layout's until its commit (stage.js stageSet). */
export function settleTimes(L) {
  const t = L?.times;
  if (!Array.isArray(t)) return;
  L.times = null;
  const rows = L.rows;
  for (let j = 0; j < t.length; j += 5) { const r = rows[t[j]]; r.ticks = t[j + 1]; r.meter = t[j + 2]; r.goal = t[j + 3]; r.ends = t[j + 4]; }
  COW.settled += t.length / 5;
}
/** ((FIX-2Cw6, item 1; REV-FIX-2Cw5's Low: a folder coloured by a light still on its way) Row KEY of tree layout L: its newest
 * entry by its light as L read it (the row's own rule, beats: the later light, the first path by name between two at once)
 * among the entries whose light has come by NOW and that the flow lights as L read it (SAME(x): no take re-lit it since), as
 * {t, e} (its light and entry), or null. A folder's colour is its best entry's toucher's (lightOf's `by`, `bp` its path); when
 * that one's light is still to come (its ripple in flight, or re-lit at the take after L read it at its touch: main.js
 * litTints), this is the newest light that has come under it, the one drawn till then. A node whose best answers itself (come,
 * as read); one whose best doesn't is looked into, its entries and its folders, each node once a call (M). Null as well when
 * L's nodes have moved on since (a layout made after it, or one under way): they're the index's, kept from layout to layout. */
export function comeUnder(L, key, same, now, M = new Map()) {
  const r = L?.row?.get?.(key), nodes = L?.nodes;
  if (!r || typeof r.real !== "string" || !(nodes instanceof Map) || nodes.busy || typeof same !== "function") return null;
  if (L.ix ? L.ix.lay !== L.lid : false) return null;
  const n0 = nodes.get(r.real);
  if (!n0 || (!L.ix && n0.g !== L.gen)) return null;
  const tOf = x => x.t ?? 0, beats = (x, b) => tOf(x) > tOf(b) || (tOf(x) === tOf(b) && x.e.path < b.e.path);
  const ok = x => Boolean(x.e?.did || x.e?.gone) && tOf(x) <= now && same(x);
  const walk = n => {
    const b = n.best;
    if (!b) return null;
    if (ok(b)) return b;
    if (M.has(n)) return M.get(n);
    let c = null;
    for (const x of n.items) if ((!c || beats(x, c)) && ok(x)) c = x;
    for (const k of n.kids) { const y = walk(k); if (y && (!c || beats(y, c))) c = y; }
    M.set(n, c);
    return c;
  };
  const x = walk(n0);
  return x ? { t: tOf(x), e: x.e } : null;
}
/** The nodes of NODES that needn't stay (STAYS(n) false) and that nothing staying is under: let go, deepest first (a node
 * never goes while a node of the map sits under it, so a folder found again is the one its places point to). TOP stays.
 * How many went. */
export function sweepNodes(nodes, top, stays) {
  const under = new Map();
  for (const n of nodes.values()) if (n.up0) under.set(n.up0, (under.get(n.up0) ?? 0) + 1);
  const empty = n => n !== top && !(under.get(n) > 0) && !stays(n);
  const q = [];
  for (const n of nodes.values()) if (empty(n)) q.push(n);
  let gone = 0;
  while (q.length) {
    const n = q.pop();
    if (nodes.get(n.a) !== n || !empty(n)) continue;
    nodes.delete(n.a); gone++;
    const p = n.up0;
    if (p) { const c = under.get(p) - 1; under.set(p, c); if (c === 0 && empty(p)) q.push(p); }
  }
  return gone;
}
// (The index's node needs to stay: a record's, one with anything alive or counted at it or below, a space's, a kept list's.)
const staysIx = used => n => used.has(n) || n.num > 0 || n.allN > 0 || n.dirN > 0 || n.items.length > 0 || n.kids.length > 0 || n.space !== null || n.mb !== undefined || n.ki !== -1;
// ((SPEED-3) The layouts made, numbered: each one's rowOf state, L.lid.)
let LAYOUT_N = 0;
// ((CRASH4, the CRASH3 review's issue 2) Each layout's own stamp (gen): two layouts made from one layout before (a staged
// picture's from beforeOf, let go or begun again, then the drawn one's) took the same gen, so the second took the first's
// nodes for done (fresh's cg, nodeAt's g): its plans, chains, counts and busy folds, made for the other picture.)
let GEN_N = 0;

// ---- sizes (world design px)
export const ROW_H = 30 * U, ROW_GAP = 6 * U, INDENT = 26 * U, ROOT_GAP = 16 * U;
// A row's insides from its left: its padding, the chevron's room (folders draw one there), the icon, the name.
export const ROW_PAD = 8 * U, CHEV_W = 14 * U, ICON = 16 * U, ICON_GAP = 7 * U, NAME_SIZE = 13 * U, KIND_W = 22 * U, BADGE_W = 44 * U;
// Where a folder's guide runs down, from its row's left edge (under its chevron); its children's rows start INDENT in.
export const GUIDE_IN = ROW_PAD + CHEV_W / 2;
// The tree's width (every row ends at its right edge): its longest row's needs, within these.
export const TREE_MIN = 340 * U, TREE_MAX = 640 * U;
// The pillars: the prism left of the tree (the cables' room between), the second pillar right of it (the sparks').
export const PRISM_W = 34 * U, CABLE_ROOM = 170 * U, SPARK_ROOM = 120 * U, PILLAR_W = 34 * U, PILLAR_PAD = 22 * U, PILLAR_MIN = 260 * U;
// The picture's own spellings of a path's start (its key's root): the space's ("", relative), ~/, $TMPDIR/, /.
export const ROOTS = ["", "~", "$TMPDIR", "/"];

// A picture path's root and its path below it: "src/a.rs" ["", "src/a.rs"], "~/.zshenv" ["~", ".zshenv"],
// "$TMPDIR/x/y" ["$TMPDIR", "x/y"], "/etc/hosts" ["/", "etc/hosts"].
export function splitRoot(p) {
  const s = String(p ?? "");
  if (s === "~" || s === "$TMPDIR" || s === "/") return [s, ""];
  if (s.startsWith("~/")) return ["~", s.slice(2)];
  if (s.startsWith("$TMPDIR/")) return ["$TMPDIR", s.slice(8)];
  if (s.startsWith("/")) return ["/", s.slice(1)];
  return ["", s];
}
// Back: a root and a path below it as the picture writes it ("" below: the root's own key).
export function joinRoot(root, rel) {
  if (!rel) return root;
  return root === "" ? rel : root === "/" ? `/${rel}` : `${root}/${rel}`;
}
// A name as a row shows it: digit runs of 9 or more read "…" (rift-pins-37885-1796731748233473-41 rift-pins-37885-…-41;
// id_ed25519 stays), several in a row one "…".
// ((SHOW-M3) Kept by name (at most DIGITS_MAX): every row's name went through both patterns at every layout.)
// ((SHOW-M5, the review of SHOW-M3/M4's finding 8) A name without a run of 9 digits is itself, with nothing made or kept (most
// names); only the rest are kept (a busy build's 20,000 hashed names held ~1.9 MB in node).)
const DIGITS = keep(new Map()), DIGITS_MAX = 20000, NINE = /\d{9}/;
export const shortDigits = name => {
  const s = String(name ?? "");
  if (!NINE.test(s) && !s.includes("\u2026")) return s;
  let v = DIGITS.get(s);
  if (v === undefined) { if (DIGITS.size >= DIGITS_MAX) DIGITS.clear(); v = s.replace(/\d{9,}/g, "\u2026").replace(/\u2026([-_.]\u2026)+/g, "\u2026"); DIGITS.set(s, v); }
  return v;
};
// A folder name with its digit runs replaced: siblings with the same one are grouped.
export const patternOf = name => String(name ?? "").replace(/\d+/g, "#");
// The group row's name: the name up to its first digit run, then "-…" (rift-many-37885-… rift-many-…).
export const groupName = pat => `${String(pat).replace(/(#[-_.]?)+.*$/, "").replace(/[-_.]+$/, "")}-\u2026`;
// ((T2) patternOf for a folder's name, kept (names come again picture after picture; at most PAT_MAX kept).)
const PATS = keep(new Map()), PAT_MAX = 20000;
const patOf = name => { let v = PATS.get(name); if (v === undefined) { if (PATS.size >= PAT_MAX) PATS.clear(); v = patternOf(name); PATS.set(name, v); } return v; };
// By UTF-16 code unit (Herdr's engine has no working localeCompare).
const byText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const lower = s => String(s).toLowerCase();
// A folder given as an absolute path, without its trailing slash ("/" stays); anything else null.
const absDir = f => typeof f === "string" && f.startsWith("/") && !f.includes("\u0000") ? (f.length > 1 ? f.replace(/\/+$/, "") || "/" : "/") : null;
const under = (p, d) => d === "/" ? p.startsWith("/") : p === d || p.startsWith(`${d}/`);
const rest = (p, d) => d === "/" ? p.slice(1) : p.slice(d.length + 1);

/**
 * (T2) The picture's places: where its spellings sit from `/` and back. HOME and TMP the picture's space.home and
 * space.tmp (an engine before E8 sends none: `~` and `$TMPDIR` then stand as folders of `/` of their own); the spaces
 * shown (pic.spaces, C2's merged pictures, else pic.space), the first one's paths relative.
 * abs(p): a picture path's absolute place; key(a): an absolute place in the picture's spelling (the first space's
 * paths relative to its folder, "" its folder; then $TMPDIR/ or ~/ where they start, the deeper first; else "/…");
 * show(a): as rows read it ("~/…", "$TMPDIR/…", "/…").
 */
export function placesOf(pic) {
  const sp = pic?.space ?? {};
  const home = absDir(sp.home) ?? "/~", tmp = absDir(sp.tmp) ?? "/$TMPDIR";
  const list = Array.isArray(pic?.spaces) && pic.spaces.length ? pic.spaces : [sp];
  const spaces = [], seen = new Set();
  for (const s of list) {
    const folder = absDir(s?.folder);
    if (!folder || seen.has(folder)) continue;
    seen.add(folder);
    spaces.push({ id: s?.id ?? null, name: String(s?.name ?? ""), folder });
  }
  const F = spaces[0]?.folder ?? null;
  // (~ and $TMPDIR: the deeper first, so a temp folder inside the home folder reads $TMPDIR/.)
  const marks = [["~", home], ["$TMPDIR", tmp]].sort((a, b) => b[1].length - a[1].length);
  const abs = p => {
    const s = String(p ?? "");
    if (s === "~" || s.startsWith("~/")) return s.length > 1 ? `${home}${s.slice(1)}` : home;
    if (s === "$TMPDIR" || s.startsWith("$TMPDIR/")) return s.length > 7 ? `${tmp}${s.slice(7)}` : tmp;
    if (s.startsWith("/")) return s.length > 1 ? s.replace(/\/+$/, "") : "/";
    if (!F) return `/${s}`;
    return s ? (F === "/" ? `/${s}` : `${F}/${s}`) : F;
  };
  const show = a => {
    for (const [w, d] of marks) if (d !== "/" && under(a, d)) return a === d ? w : `${w}/${rest(a, d)}`;
    return a;
  };
  const key = a => {
    if (F && F !== "/" && under(a, F)) return a === F ? "" : rest(a, F);
    return show(a);
  };
  return { home, tmp, spaces, F, abs, show, key };
}

// ---- ((MOD-2C4, item 7; the owner, Dec 13 2026: "If I fold a folder, it's not opening up again when there is another
// process that's affecting a file in that folder"; the agreed rule, "I'm aligned with your suggestions") A folder (or a
// group) closed by hand stays closed against the programs that were touching inside it then; a touch inside it by any
// other program opens it again (the ripple travels to the file) and the close is forgotten: the folder opens and folds on
// its own again (a group, closed unless opened, opens). Kept in shared comet.tree.open.<space> (key -> true: opened by
// hand; a close: {runs: [KEY, ...], at: ms}, the run keys it stays closed against and when), so the layout and every pane
// agree; `false` is a close against nobody.
// ((CLOSE-RUNS, changes-protocol.md parts ENG-2C8 to ENG-2C13; REV-MOD-2C4d's findings 1, 2 and 9) A program here is a run,
// judged by its key: each who row names the run that made its newest touch (and each kind another run touched last,
// that run), and a run stands for its top (runs.js runWalk: the command a terminal's shell or an agent started, so a
// build's rustcs are its cargo's and each of an agent's tool calls is its own). The programs touching inside the folder
// when he closed it are the tops of the runs with live touches there then (closeRecord); a later touch inside reopens it
// when its run's top isn't one of them, and neither its run nor any run on its walk up to its top is one of the prompt's
// own programs (PROMPT_PROGRAMS, by each run's own command line). A circle's pid, command line and start say nothing of
// which of its runs touched (its newest run's, its earliest shown one's), so none is read: the closing build writing on
// after `cargo --version` or after an agent's next tool call is still the build, and a typed `z foo`, a quick `mise
// install` or a backgrounded `mise run dev &` reopens though the prompt's `zoxide add` or `mise hook-env` names its circle.
// A touch whose run isn't known (null) can't be judged: passed over. After an engine restart a close kept across it may
// reopen at its own command's next touch: a run whose starter ended before the new engine started has no `up` there, so
// its top sits lower than it did at the close (its key still matches; runs.js).
// ((MOD-2C4d, the review of mod-2c-truth's issues 2-5, 14 and 16) What's inside a folder is by absolute place (placesOf's
// abs), so the project's paths are inside a folder above the project (~/projects/, ~/, /). A touch's own time is what's
// compared with the close's: a late one's real time (changes.js moves a late copy's who times to its arrival), so a touch
// made before the close that came after it reopens nothing; one at or before Row life's floor (FLOOR) none either. The
// layout judges only the entries that changed since the layout before (the index's records), all of them for a close it
// hasn't judged yet.
/** Run KEY's top in picture PIC (runs.js runWalk over its run table): the key of the command it belongs to, itself when
 * the picture has no entry for it; null for no key. */
export function runTop(pic, key) { return typeof key === "string" ? runWalk(key, runsOf(pic), walkCtx(pic)).top : null; }
// (The prompt's own programs, runs.js PROMPT_PROGRAMS: Settings › Map says them.)
export { PROMPT_PROGRAMS };
export const PROMPT_WORDS = `Your prompt's own programs don't reopen a folder you closed: ${PROMPT_PROGRAMS.map(([p, s]) => s ? `${p} ${s}` : p).join(", ")}.`;
/** A close record's form: V's run keys and time, or null when V isn't a close (true: opened by hand; absent; REOPENED). */
export const closeOf = v => v === false ? NO_CLOSE : v && typeof v === "object" && !Array.isArray(v) ? { runs: Array.isArray(v.runs) ? v.runs.filter(x => typeof x === "string") : [], at: Number.isFinite(v.at) ? v.at : -Infinity } : null;
const NO_CLOSE = Object.freeze({ runs: Object.freeze([]), at: -Infinity });
const NO_KEYS = Object.freeze([]);
// ((MOD-2C4d, the review's issue 14) A group whose close gave way: open (the ripple reaches the file) while its row lives,
// then forgotten (L.letGo: main.js lets the key go), so it folds into its group row on its own again; `true` (opened by
// hand) stayed for good, one key per group ever reopened.)
export const REOPENED = "reopened";
// (TEST-ONLY count, kept in the app: the entries the closes were judged against, for truth2c.mjs §12's check that a layout
// judges only what changed; ((MOD-2C4e) the touchers looked up (who) and the folders' insides worked out (inside), §17.)
export const CLOSE_LOOKS = { n: 0, who: 0, inside: 0, rows: 0 };
// (A group's key: its folder's key, then U+2063 and the names' pattern: tree.js planOf's gk.)
const GROUP_MARK = "\u2063";
export const groupKeyOf = k => typeof k === "string" && k.includes(GROUP_MARK);
/** Folder (or group) KEY's insides, its row's key in the picture's places PL (placesOf): [the folder's absolute place, the
 * pattern of a group's names or null]. A place is inside a folder when it's below it (`/`: every place but itself); inside
 * a group when its name below the group's folder is one of the group's (patternOf). */
function placeOfKey(key, PL) {
  const i = key.indexOf(GROUP_MARK);
  if (i < 0) return [PL.abs(key), null];
  // ((MOD-2C4) A group right under `/` ("/\u2063…"): its folder `/`, not the project's ""; a deeper one's key ends in "/".)
  const f = key.slice(0, i);
  return [PL.abs(f === "" || f === "/" ? f : f.replace(/\/$/, "")), key.slice(i + 1)];
}
function insideOf(a, A, pat) {
  if (typeof a !== "string" || typeof A !== "string" || a === A) return false;
  let rest;
  if (A === "/") { if (!a.startsWith("/")) return false; rest = a.slice(1); }
  else { if (!a.startsWith(A) || a.charCodeAt(A.length) !== 47) return false; rest = a.slice(A.length + 1); }
  if (pat === null) return true;
  const j = rest.indexOf("/");
  return patternOf(j < 0 ? rest : rest.slice(0, j)) === pat;
}
/** The close record for folder (or group) KEY (its row's key) in picture PIC at NOW (ms) with Row life LIFE (ms) and Row
 * life's FLOOR (epoch ms; none: -Infinity): the tops of the runs with a touch inside it whose row lives now (within Row
 * life, after the floor): each row's run (its newest touch's) and each kind's run another run touched last, at that
 * kind's time; {runs: [KEY, ...], at: NOW}. */
export function closeRecord(pic, key, now, life, floor = -Infinity) {
  const PL = placesOf(pic), [A, pat] = placeOfKey(String(key ?? ""), PL), T = runsOf(pic), C = walkCtx(pic), runs = [], seen = new Set();
  const since = Math.max(now - life, Number.isFinite(floor) ? floor : -Infinity);
  const add = k => { if (typeof k !== "string") return; const top = runWalk(k, T, C).top; if (!seen.has(top)) { seen.add(top); runs.push(top); } };
  for (const list of [pic?.files, pic?.outside]) for (const e of Array.isArray(list) ? list : []) {
    if (!e || typeof e.path !== "string" || !Array.isArray(e.who) || !insideOf(PL.abs(e.path), A, pat)) continue;
    for (const w of e.who) {
      if (!Array.isArray(w)) continue;
      if (Number(w[3]) > since) add(runOfRow(w));
      const kr = kindRunsOf(w), o = kr === null ? null : timesOf(w);
      if (o !== null) for (const k in kr) if (Number(o[k]) > since) add(kr[k]);
    }
  }
  return { runs, at: now };
}
/** Whether entry E at absolute place A gives way to close record REC (MINE: its run keys) of the folder or group at
 * absolute place F (PAT: a group's pattern): a touch inside it of its own time after the close's, after Row life's floor
 * (X.floor), by a run whose top isn't one of the close's and that isn't the prompt's own (runs.js runWalk's prompt): a
 * row's newest touch by its run, and each kind another run touched last by that run, at that kind's time; a touch whose
 * run isn't known (null) can't be judged: passed over. X: the layout's runs (run: a key's walk, kept a layout; abs: a
 * path's absolute place).
 * ((MOD-2C4e, the review of MOD-2C4d's issue 5: the closing build writing on cost 1.6 ms a layout on the quick path, 4-7
 * ms on the whole one) Only touches newer than the close are judged: E's own newest time (`real` for a late copy, its
 * arrival for the floor) not after the close's is passed over at once, before its rows and its place. CLS: what each run
 * is to this close, kept a layout (classOf: NEVER for the close's own runs and the prompt's, else its walk), so a row of
 * the closing build costs one look-up; A (null: X.abs) and the folder's insides are worked out only for a row that could
 * give way. */
function gives(e, a, F, pat, rec, mine, X, cls) {
  CLOSE_LOOKS.n++;
  const who = e?.who;
  if (!Array.isArray(who)) return false;
  // (A late copy's who times are its arrival's, `real` its own: changes.js. Its touches were that much earlier.)
  const cur = Number.isFinite(e.last) ? e.last : typeof e.gone === "number" ? e.gone : null, late = typeof e.real === "number" && cur !== null;
  if (cur !== null && !((late ? e.real : cur) > rec.at && cur > X.floor)) return false;
  const d = late ? cur - e.real : 0;
  // (Touch AT (ms, as the row says it) by run K: after the close and the floor, by a run that isn't the close's.)
  const after = (at, k) => {
    if (typeof k !== "string") return false;
    let r = cls.get(k);
    if (r === undefined) r = classOf(k, mine, X, cls);
    return r !== NEVER && at - d > rec.at && at > X.floor;
  };
  let inside = null;
  CLOSE_LOOKS.rows += who.length;
  for (let i = 0; i < who.length; i++) {
    const w = who[i];
    if (!Array.isArray(w)) continue;
    let by = after(Number(w[3]), runOfRow(w));
    if (!by) { const kr = kindRunsOf(w), o = kr === null ? null : timesOf(w); if (o !== null) for (const k in kr) if (after(Number(o[k]), kr[k])) { by = true; break; } }
    if (!by) continue;
    if (inside === null) { CLOSE_LOOKS.inside++; inside = insideOf(a ?? X.abs(e.path), F, pat); }
    return inside;
  }
  return false;
}
// ((MOD-2C4e) What run KEY is to a close against MINE: NEVER (its top one of the close's, or the prompt's own on its walk),
// else its walk ({top, prompt}); kept in CLS for the layout.)
const NEVER = 0;
function classOf(key, mine, X, cls) {
  CLOSE_LOOKS.who++;
  const r = X.run(key), c = r.prompt || mine.has(r.top) ? NEVER : r;
  cls.set(key, c);
  return c;
}

/**
 * The layout L in tree mode for picture PIC (contract.md "Between the parts", T2's line).
 * O: layout()'s options (width, now, visible, tries, fade; nest is no more: live paths unfold to their file) and
 *    rowlife (s), foldto ("top" | 1 | 2 | 3), open (key -> true: opened by hand, false: closed by hand; a group's by its
 *    key), listed (key -> the engine's `ls` answer for a folder opened by hand: {entries: [{name, dir}]}), group
 *    (numbered folders grouped; absent: on), cap (the safety limit's
 *    step 2: each folder's newest CAP rows, the rest one "+N more" row), before (the layout before: its rows kept by key,
 *    its fold-back memory and busy folders carried on).
 */
export function treeLayout(pic, o = {}) {
  const V = o.visible ?? null, now = o.now ?? pic?.at ?? 0, T = o.tries ?? tries(null);
  const life = rowLifeOf(o.rowlife) * 1000, foldto = foldToOf(o.foldto), group = o.group !== false, LF = { rowlife: life / 1000, floor: floorFor(o.floor, now) };
  // ((MOD-2C6, the lead's call, Dec 14 18:55) O.lit(path, t): the time a touch lives its Row life from (its light, main.js
  // from flow.js litOf); O.relit: paths whose light came since (looked at again).)
  const LIT = typeof o.lit === "function" ? o.lit : null;
  // ((FIX-2Cs, item 4; the lead's rule, Dec 17: each part of a row lives its own Row life from its own light, the row as long
  // as its longest part) O.litRow(path, e, t0, floor): the latest light among entry E's kinds' touches (main.js from flow.js
  // litRowOf), the row's own clock; T0's light (LIT) without it.)
  const LITROW = LIT !== null && typeof o.litRow === "function" ? o.litRow : null;
  const mapIn = v => v instanceof Map ? v : new Map(Object.entries(v && typeof v === "object" ? v : {}));
  const open = new Map(mapIn(o.open)), listed = mapIn(o.listed);
  const cap = Number.isFinite(o.cap) && o.cap >= 1 ? Math.floor(o.cap) : Infinity;
  // ((SHOW-M, show-contract.md §4.3) Settings › Show › Busy folders open (shared comet.show.busy): no folder folds busy.)
  const busyOpen = o.busyOpen === true;
  const PL = placesOf(pic), B = o.before?.mode === "tree" ? o.before : null;
  const spaceId = pic?.space?.id ?? null, sameSpace = B && B.spaceId === spaceId;
  // (The fold-back memory: every row a tree showed in its first levels (and under a folder opened by hand), key ->
  // {key, parent, name, kind, tree, lvl, a}; kept from layout to layout of one space, cleared by L.clearKept.)
  const mem = sameSpace && B.kept instanceof Map ? B.kept : new Map();
  const wasBusy = sameSpace && B.busyKeys instanceof Set ? B.busyKeys : new Set();
  // (The same places as the layout before: its node tree and its paths' places kept (L.nodes, L.absOf).)
  // ((CRASH4) Not when a layout before was cut off while changing them (its node tree still marked busy, below): Herdr
  // cuts off a job that runs past its budget and runs no finally, and a layout cut off between the index's changes and
  // ix.lay left rowOf patched with only some of the paths that left: the files Inspector listed 1,297 of the owner's
  // files as live where none was, for as long as the view lived (CRASH3's gate, 10 s after an "interrupted" line).
  // Everything carried (node tree, index, places, rowOf) is then made afresh; the rows are still kept by key.)
  const samePlaces = sameSpace && B.places?.home === PL.home && B.places?.tmp === PL.tmp && B.places?.F === PL.F && B.nodes instanceof Map && !B.nodes.busy;
  const ABS = samePlaces && B.absOf instanceof Map && B.absOf.size < NODES_MAX ? B.absOf : new Map();
  const procs = (pic?.procs ?? []).filter(p => p && typeof p.id === "string"), byId = new Map(procs.map(p => [p.id, p]));
  // ((LAYOUT-2C) Each process's colour as the rows take it (hues.js procColor): a death's layout makes the rows of one whose
  // colour moved again (the monitor frees a hue once its circle has left the map).)
  const colors = new Map();
  for (const p of procs) colors.set(p.id, procColor(p));
  const alerted = new Set((pic?.alerts ?? []).map(a => a?.path).filter(Boolean));
  // ((MOD-2C4d, the review's issue 1) A row is an alert's (red, ⚠) by lens.js alarmOf: an alert names it, or it's sensitive
  // and more than its details were read; a stat of .env or ~/.ssh is drawn as the details read it is.)
  // ((ALERT-2Cc, the lead's rule, Dec 15) Only while that touch lives: ALARMTA(E), its touch (lens.js alarmAt: its newest
  // that's more than a details read, or the one an alert names; -Infinity: none), drawn as an alert while ALARMLIT (its
  // light) plus Row life is after NOW, the floor by the touch ((FIX-2Cw, item 2) by its light now) (tabs.js kindEnds' rule), so a later details read of a file
  // that alerted earlier (ls -la, the prompt's stat) is drawn as the details read it is. ALARMLIT: that touch's light, LIT's, else the one kept for it (KT, KL: the touch and light a record or the layout before kept;
  // flow.js keeps a path's newest touch's light alone, so a details read lit since leaves LIT the content read's own time),
  // else, while none was ever seen for it, the light of the row's newest touch T0 when that came within SAME_TAKE_MS of it
  // (a take that brought both, cat and the prompt's stat: one ripple, one light for the row, flow.js take's; no touch's
  // light waits that long, tabs.js PREV_MS). BA: those kept lights of the layout before (L.alarmK: every sensitive
  // entry's alert's touch and its light, the index's kept from layout to layout, the whole path's made in its one pass).
  // ALARMS: the paths drawn as alerts in this layout (L.alarms, for every reader that draws one: files.js, list.js,
  // point.js, flow.js, main.js's ⚠ count); ALARML: each one's touch and its light (L.alarmL: life.js redNextOf, when the
  // first stops while its row lives on: the tree is laid out again then).)
  // ((TRACK-2C) NV: a narrowed view's lens (lens.js narrowLens: a tracked terminal or a search), or null. Its rows are made
  // from its target's touches alone (take: procEntry), so a row's life, kinds, colour and red are theirs; only the alerts
  // its processes raised name a file (NV.times).)
  const NV = V?.lens?.procs ? V.lens : null;
  const alertAt = NV !== null ? NV.times : alertTimes(pic), BA = B?.alarmK instanceof Map ? B.alarmK : null;
  const alarmTa = e => alarmAt(e, alertAt.get(e.path));
  const alarmLight = (ta, p, kt, kl, t0) => {
    if (!(ta > -Infinity)) return -Infinity;
    const l = LIT !== null ? LIT(p, ta) : ta;
    if (kt === ta && kl > l) return kl;
    if (l === ta && LIT !== null && t0 !== null && t0 >= ta) { const lr = LIT(p, t0); if (lr > t0 && lr - ta <= SAME_TAKE_MS) return lr; }
    return l;
  };
  // ((FIX-2Cw, item 2) The floor by that light, as the rows read it.)
  const alarmLit = (ta, p, kt, kl, t0) => { const x = alarmLight(ta, p, kt, kl, t0); return x > LF.floor ? x : -Infinity; };
  const isSens = e => { const ta = alarmTa(e), k = BA?.get(e.path); return alarmLit(ta, e.path, k?.[0], k?.[1], lastOf(e)) + life > now; };
  const alarms = new Set(), alarmL = new Map();
  let alarmK = null;
  // ((MD, round 2: "nothing is exempt"; P2's and P3's finding) A program's own files are tree rows as any others: none
  // left out (the visible set folds none in tree mode, treevis.js).)
  const ownOut = NO_OWN;
  const lit = V?.lit instanceof Set ? V.lit : null, held = V?.held instanceof Set ? V.held : new Set(), whole = Boolean(V?.gray);
  // ((SHOW-M5) The chips' lens (treevis.js hands it with the set): each entry the tree takes is its lens entry (lens.js), so
  // a row's life and kinds are its touches of the kinds on; BRIGHT: the processes with a touch of a kind on behind a live
  // row of this layout (the process Inspector lights only them, and only they keep a cable: the list matches the tree).)
  // ((TRACK-2C) A narrowed view's lens (lens.js narrowLens: its target's touches alone) dims nothing by itself: BRIGHT only
  // while the chips narrow.)
  const LENS = V?.lens ?? null, bright = LENS && LENS.chips !== false ? new Set() : null;
  const lastOf = e => Number.isFinite(e?.last) ? e.last : typeof e?.gone === "number" ? e.gone : null;
  // ((MOD-2C4, TRUTH-2C's finding 1; the owner: `ls` "only shows the files in the file tree and not the folders") A folder's
  // own entry with a touch (listed, its details read, made, removed, moved: changes-protocol.md, ENG-2C3's section) is a row
  // at its folder's place as a file's entry is: its node's record (fo), lighting it by its own touch and kind, counted,
  // living its Row life. One with no touch (the listing's plain folders) is none, as before; the space's own folder is the
  // entry at "" (its node the space's: PL.abs("")). FOIN: whether node N holds one now (its row is then a folder's).)
  const foOf = e => Boolean(e?.folder && !e.folded) && lastOf(e) !== null;
  const foIn = n => { for (const it of n.items) if (it.fo) return true; return false; };
  // (Which of two entries lights a folder: the newer touch, the first path by name between two touched at once.)
  const tOf = x => x.t ?? 0, beats = (x, b) => tOf(x) > tOf(b) || (tOf(x) === tOf(b) && x.e.path < b.e.path);
  const placeFolded = e => Number.isFinite(e.count) && e.count > 0 && (e.path.startsWith("~/") || e.path.startsWith("$TMPDIR/") || e.path.startsWith("/"));

  // ---- the spaces: each joined while a live path is inside its folder, else standing alone (its own tree).
  const spaces = PL.spaces.map((s, i) => ({ ...s, key: PL.key(s.folder), first: i === 0, joined: s.folder === "/" }));
  const upA = a => { const i = a.lastIndexOf("/"); return i <= 0 ? "/" : a.slice(0, i); };
  // ((T2b) The speed: with no search, no held rows and not the whole space shown (V's lit, held and gray), every entry
  // shown is alive, and the layout works from an index kept from layout to layout (L.ix): each live path's record and
  // the node tree's counts, changed only where an entry changed (a touch, its life's end, its leaving the picture) by
  // deltas up its folders; the folders' plans and busy folds kept while nothing below them changed (fresh). Else (and
  // the first time of a space and places) the entries are taken whole, as below.)
  const quick = !lit && held.size === 0 && !whole;
  // ((LAYOUT-2C2) The quick index to go on from: the layout before's own, or the one a whole-path layout before kept for
  // the next quick layout (B.ix0: a chip's lens on, then off). Each layout of the whole path made it a node tree from
  // scratch and dropped the index, so the next quick layout made the index again over every entry and every place (a chip
  // click's turn back to no lens: ~150 ms in the PC's real app, of a second turn of 190). A kept index is as the last quick
  // layout left it: the change log goes on from it (the same picture again: nothing to look at but what ran out), else
  // every entry is looked at against its records, as for any log it can't follow.)
  const KI = B?.ix ? { ix: B.ix, nodes: B.nodes } : LENSIX.on && B?.ix0 && !B.ix0.nodes.busy ? B.ix0 : null;
  const IX = quick && samePlaces && KI && KI.ix.life === life && KI.ix.floor === LF.floor && KI.ix.nodes === KI.nodes && KI.nodes.size < NODES_MAX ? KI.ix : null;
  if (IX && !B.ix) LENSIX.resumed++;
  // ---- the node tree (absolute places): `/`'s, and each standing space's own (its folder its root). (Its nodes are kept
  // from layout to layout of one space with the same places (L.nodes, by place, each knowing its folder up0): taken
  // whole, each layout stamps the ones it uses (gen), their kids and entries made again; the rest wait, unused.)
  // ((CRASH4, the CRASH3 review's issues 3 and 4) The whole path never takes a map a quick index owns (B.ix): it resets
  // every node it stamps and sweeps the rest, and a quick layout later made from the same layout before went on from it.)
  const nodes = IX ? KI.nodes : !quick && samePlaces && !B.ix && B.nodes.size < NODES_MAX ? B.nodes : new Map(), gen = ++GEN_N;
  // ((CRASH4) Busy from the first change of what's carried (the node tree, the index, the places, rowOf) until this layout
  // is whole (its end, below): a layout that finds it still busy was cut off or threw, and takes nothing carried.)
  nodes.busy = true;
  const mk = (a, up0) => {
    const n = { a, name: a === "/" ? "/" : a.slice(a.lastIndexOf("/") + 1), up0, d: up0 ? up0.d + 1 : 0, g: 0, kids: [], items: [], dir: false, live: false, newest: -Infinity, count: 0, sens: false,
      sensLive: false, best: null, allHeld: false, lit: true, space: null, alone: false, num: 0, sensN: 0, dirN: 0, allN: 0, v: 0, ki: -1 };
    nodes.set(a, n);
    return n;
  };
  const known = a => nodes.get(a) ?? mk(a, a === "/" ? null : known(upA(a)));
  const top = known("/");
  // (The index's paths that left the map since the layout before (rowOf lets them go).)
  let ix = null, gone = null, mw = 0;
  // ((LAYOUT-2C) What the index's update did this layout, for the deaths' layout (deathsAlone below): GREW, a path came on or
  // was touched; SAME, the log was the layout before's own (the same picture again: only row lives ran out); DIED, the
  // places that went off the tree (their last live path gone).)
  let grew = false, same = false, chgs = null;
  const died = [];
  // ((MOD-2C4d, the review's issue 5) CHANGED: the index's records whose entry is new or changed in this layout, the only ones the
  // closes it judged before are judged against (null: the whole layout, every entry).)
  let changed = null;
  if (quick) {
    ix = IX ?? { life, floor: LF.floor, nodes, recs: new Map(), w: 0, marks: [], hk: [], hv: [], lid: null, ln: null, now: -Infinity, own: null, alerted: null, kept: new Set(), alarmed: new Set() };
    ix.kept ??= new Set();
    // ((ALERT-2Cc) The records drawn as alerts (sens), each looked at again once its alert's look ends (sa) while it lives;
    // every sensitive record's alert's touch and its light (alarmK: L.alarmK, for a whole-path layout after this one).)
    ix.alarmed ??= new Set();
    alarmK = ix.alarmK ??= new Map();
    if (alarmK.size > 4096) alarmK.clear();
    const recs = ix.recs, w0 = ++ix.w;
    mw = w0;
    changed = [];
    let bulk = false;
    gone = [];
    let seen = 0;
    // (A folder's kids: the nodes below it with live paths, each knowing its place there (ki).)
    const link = c => { const p = c.up0; if (!p) return; c.ki = p.kids.length; p.kids.push(c); p.dir = true; };
    const unlink = c => {
      const p = c.up0;
      if (!p) return;
      const k = p.kids, last = k.pop();
      if (last !== c) { k[c.ki] = last; last.ki = c.ki; }
      c.ki = -1;
      // ((CRASH4, the CRASH3 review's issue 5) Its cached plan, end and chain let go with it (each made again when needed):
      // a dead folder's kept plan held nodes the sweep let go.) ((CRASH5) Only the fields it has: setting one it hasn't adds
      // it, and in QuickJS that's a property more (and at times a bigger property array) on every node that ever went off
      // the tree. In a node test of a 3,000-file picture 3,324 of 3,330 nodes carried all five (c385477: 4); in soak 15's
      // look-alike of his load 97.7% of a view's places carried them (c385477: 31.4%, the planned ones).)
      if (c.end !== undefined) c.end = undefined;
      if (c.plan !== undefined) c.plan = undefined;
      if (c.chain !== undefined) c.chain = undefined;
      if (c.liveIn !== undefined) c.liveIn = undefined;
      if (c.busyD !== undefined) c.busyD = undefined;
      // ((MERGE-2M, CRASH5's note) And show-mod's kinds memo (kmOf): its key, so a node back on the tree works its kinds
      // out again; the memo's numbers hold nothing.)
      if (c.kmv !== undefined) c.kmv = undefined;
      p.dir = p === top || k.length > 0 || p.dirN > 0 || p.space !== null || foIn(p);
    };
    // (Each change waits at its node (queue: its pending counts, newest touch, light and the newest touch that left), and
    // the folders take them once a layout, deepest first (settle): each node once, however many paths changed below.)
    const Q = [];
    let maxD = 0;
    const queue = n => {
      if (n.pq === w0) return n;
      n.pq = w0; n.pNum = 0; n.pCount = 0; n.pSens = 0; n.pNewest = -Infinity; n.pBest = null; n.pDropT = -Infinity; n.pAll = 0; n.pLive = false;
      (Q[n.d] ??= []).push(n);
      if (n.d > maxD) maxD = n.d;
      return n;
    };
    const lightsOf = x => Boolean(x.e.did || x.e.gone);
    // ((SPEED-3) The records whose being on the tree or kind may have changed this layout, each once (on0: on before it),
    // for the member lists and kind counts the index keeps of folders shown as one row (keptOf): patched by them, not made
    // again whenever anything below changed.)
    const chg = chgs = [];
    const mark = x => { if (x.mg !== w0) { x.mg = w0; x.on0 = x.on; chg.push(x); } };
    // Live record X onto the tree: its node's entries; its counts, touch and light wait there for its folders.
    const add = x => {
      mark(x);
      grew = true;
      const n = known(x.a);
      x.n = n; x.ii = n.items.length; n.items.push(x); x.on = true;
      // ((SPEED-2b) Its row life's end in the heap: looked at again then (the log's layouts look at nothing else unchanged);
      // a pass over every entry makes the heap once at its end instead (bulk).)
      if (!bulk) heapPush(ix, x.t + life, x);
      if (x.dir) { n.dirN++; n.dir = true; n.engine = true; }
      // ((MOD-2C4) A folder's own entry: its node a folder's row, with its chevron (no engine fold).)
      else if (x.fo) n.dir = true;
      queue(n).pLive = true;
      n.pNum++; n.pCount += x.w;
      if (x.sens) n.pSens++;
      if (x.t > n.pNewest) n.pNewest = x.t;
      if (lightsOf(x) && (!n.pBest || beats(x, n.pBest))) n.pBest = x;
    };
    // And off again. (AGAIN: it goes back on at once, touched as late or later and lighting as before or now: its
    // folders' newest touch and light it is again then.)
    const drop = (x, again = false) => {
      mark(x);
      const n = x.n, its = n.items, last = its.pop();
      if (last !== x) { its[x.ii] = last; last.ii = x.ii; }
      x.on = false;
      if (x.dir) { n.dirN--; n.engine = n.dirN > 0; n.dir = n === top || n.kids.length > 0 || n.dirN > 0 || n.space !== null || foIn(n); }
      else if (x.fo) n.dir = n === top || n.kids.length > 0 || n.dirN > 0 || n.space !== null || foIn(n);
      queue(n).pLive = true;
      n.pNum--; n.pCount -= x.w;
      if (x.sens) n.pSens--;
      if (!again && x.t > n.pDropT) n.pDropT = x.t;
    };
    // (A touch again, alive still: its folders' newest touch and light move on, nothing else.)
    const touch = (x, t) => {
      mark(x);
      grew = true;
      x.t = t;
      if (!bulk) heapPush(ix, t + life, x);
      const n = queue(x.n);
      n.pLive = true;
      if (t > n.pNewest) n.pNewest = t;
      if (lightsOf(x) && (!n.pBest || beats(x, n.pBest))) n.pBest = x;
    };
    // (A node's newest touch and light from its own entries and its kids', when the one it had left.)
    const redo = c => {
      let newest = -Infinity, best = null;
      for (const x of c.items) { if (x.t > newest) newest = x.t; if (lightsOf(x) && (!best || beats(x, best))) best = x; }
      for (const k of c.kids) { if (k.newest > newest) newest = k.newest; if (k.best && (!best || beats(k.best, best))) best = k.best; }
      c.newest = newest; c.best = best;
    };
    const settle = () => {
      for (let d = maxD; d >= 0; d--) {
        const list = Q[d];
        if (!list) continue;
        for (const c of list) {
          if (c.pLive) c.v++;
          const was = c.num;
          c.num += c.pNum; c.count += c.pCount; c.sensN += c.pSens; c.allN += c.pAll;
          c.sens = c.sensLive = c.sensN > 0;
          if (c.num <= 0) { c.live = false; c.newest = -Infinity; c.best = null; if (was > 0) { unlink(c); died.push(c); } }
          else {
            c.live = true;
            if (was <= 0) link(c);
            let again = false;
            if (c.pDropT >= c.newest && c.pNewest < c.newest) again = true; else if (c.pNewest > c.newest) c.newest = c.pNewest;
            if (c.best && !c.best.on) { if (c.pBest && beats(c.pBest, c.best)) c.best = c.pBest; else again = true; }
            else if (c.pBest && (!c.best || beats(c.pBest, c.best))) c.best = c.pBest;
            if (again) redo(c);
          }
          const p = c.up0;
          if (!p) continue;
          queue(p);
          p.pNum += c.pNum; p.pCount += c.pCount; p.pSens += c.pSens; p.pAll += c.pAll;
          if (c.pLive) p.pLive = true;
          if (c.newest > p.pNewest) p.pNewest = c.newest;
          if (c.pDropT > p.pDropT) p.pDropT = c.pDropT;
          if (c.best && (!p.pBest || beats(c.best, p.pBest))) p.pBest = c.best;
        }
      }
    };
    // Each entry of the picture against its record: alive (its last touch younger than the row life), not a folder's own
    // entry with no touch ((MOD-2C4) one with a touch is a row as a file's), not a program's own file (but a sensitive one).
    // ((T2b) Every entry that would be a row when alive (not an untouched folder's own entry, not a program's own file but
    // a sensitive one) is counted at its node, alive or not (allN: a gray folder's +N, the touched files it folds).)
    const tally = (x, d) => { const n = queue(x.n ?? (x.n = known(x.a))); n.pAll += d * x.w; };
    const set = (x, t, w, sens, dir, fo) => { if (w !== x.w) { tally(x, -1); x.w = w; tally(x, 1); } x.t = t; x.sens = sens; x.dir = dir; x.fo = fo; };
    const off = (x, p) => { if (x.on) { drop(x); gone.push(p); } };
    const see = e => {
      // ((MOD-2C4) The space's own folder's entry is at "": a path like any (no other entry is empty).)
      if (!e || typeof e.path !== "string" || (!e.path && !e.folder)) return;
      const p = e.path;
      let x = recs.get(p);
      if (x !== undefined && x.s === w0) return;
      // ((MOD-2C6) Its Row life from its light (LIT); the floor by the touch's own time.) ((FIX-2Cw, item 2; the lead's call, Dec
      // 17, from Settings' words "a row stays N after it lights") The floor by the light too: a raise of Row life ended rows still
      // alive by their light (scene 402: 2 of 4 lit rows at a raise from 1 s to 2 s).)
      // ((ALERT-2Cc) An alert's while its touch that's more than a details read lives (SA: till then; isSens).)
      const t0 = Number.isFinite(e.last) ? e.last : typeof e.gone === "number" ? e.gone : null, t = t0 === null || LIT === null ? t0 : LITROW !== null ? LITROW(p, e, t0, LF.floor) : LIT(p, t0), ta = alarmTa(e);
      const k0 = x === undefined ? BA?.get(p) : undefined, tl = alarmLit(ta, p, x !== undefined ? x.ta : k0?.[0], x !== undefined ? x.tl : k0?.[1], t0), sa = tl + life, sens = sa > now;
      // ((MOD-2C4) A folder's own entry counts once it has a touch (foOf), as a file's.)
      const fo = foOf(e), counts = (fo || !(e.folder && !e.folded)) && (sens || ownOut.size === 0 || !ownOut.has(p));
      if (!counts) { if (x !== undefined) { off(x, p); tally(x, -1); recs.delete(p); ix.alarmed.delete(x); } return; }
      // ((ROWLIFE-2C2, the review's finding F) rowlife.js alive() written out (LF.floor is floorFor's already): it ran for
      // every entry of every layout, about a quarter of the whole entries' way in an interpreter.)
      const show = t !== null && t > LF.floor && life - (now - t) > 0;
      // ((R2F-c, E9) Every entry weighs 1, an engine's folded folder too (its own listing's touch: its touched files are
      // entries of their own since E8, so weighing it by its count counted them twice, the review of E8's finding 2:
      // target read 3,103 for 1,675 files); one with no touch time is never a row and weighs nothing in a +N.)
      const dir = Boolean(e.folded) || (e.count !== undefined && placeFolded(e)), w = t === null ? 0 : 1;
      if (x === undefined) {
        let a = ABS.get(p);
        if (a === undefined) { a = PL.abs(p); ABS.set(p, a); }
        x = { e, a, t, w, sens, sa, ta, tl, dir, fo, live: true, held: false, unlit: false, n: null, ii: -1, s: w0, on: false };
        if (ta > -Infinity) alarmK.set(p, [ta, tl]);
        recs.set(p, x); seen++; changed.push(x);
        if (sens) ix.alarmed.add(x);
        tally(x, 1);
        if (show) add(x);
        return;
      }
      x.s = w0; seen++;
      const was = x.e;
      const hadTa = x.ta > -Infinity;
      x.e = e; x.sa = sa; x.ta = ta; x.tl = tl;
      if (ta > -Infinity) alarmK.set(p, [ta, tl]); else if (hadTa) alarmK.delete(p);
      if (sens) ix.alarmed.add(x); else if (x.sens) ix.alarmed.delete(x);
      if (was !== e) changed.push(x);
      if (!show || !x.on) { off(x, p); set(x, t, w, sens, dir, fo); if (show) add(x); return; }
      if (w === x.w && sens === x.sens && dir === x.dir && fo === x.fo && Boolean(was.did || was.gone) === Boolean(e.did || e.gone) && t >= x.t) {
        // ((FIX-2Cw, item 7) Or its own kind as its who rows say it changed with its did the same (lens.js ownKind: a who row
        // that did its did gone from the 5 newest), as the whole path lays it out (s2b, s3).)
        if (t > x.t || was.did !== e.did || was.gone !== e.gone || (was !== e && ownKind(was) !== ownKind(e))) touch(x, t);
        // ((SHOW-M7) Its entry new with nothing else moved (a who row added at an older time): the kinds kept below its
        // folders (kmOf) looked at again.)
        else if (was !== e) for (let c = x.n; c && !c.kmd; c = c.up0) c.kmd = true;
        return;
      }
      drop(x, t >= x.t && (Boolean(e.did || e.gone) || !(was.did || was.gone)));
      set(x, t, w, sens, dir, fo);
      add(x);
    };
    // ((SPEED-2b) From the visible set's change log of this picture (O.log, treevis.js logOf) when it follows the one the
    // index took last (the next picture of the same index, or the same one again) at a clock not gone back: the entries it
    // names (new or changed), the paths gone, the programs' own files and the alerts come or gone, and the live entries
    // whose row life ran out since (the heap); the rest are as they were. Else every entry, as before.)
    const log = o.log ?? null, A0 = ix.alerted, own0 = ix.own;
    const viaLog = IX !== null && log !== null && !log.dup && ix.lid === log.ix && (log.n === ix.ln + 1 || log.n === ix.ln) && now >= ix.now && A0 !== null && own0 !== null;
    bulk = !viaLog;
    if (log !== null) TREE_LOGS[viaLog ? "log" : "bulk"]++;
    same = viaLog && log.n === ix.ln;
    if (viaLog) {
      const again = p => { const t = log.recs.get(p); if (t !== undefined) see(t.e); else { const x = recs.get(p); if (x !== undefined) see(x.e); } };
      if (log.n !== ix.ln) {
        for (const p of log.gone) { const x = recs.get(p); if (x !== undefined && x.s !== w0) { off(x, p); tally(x, -1); recs.delete(p); } }
        for (const t of log.changed) see(t.e);
      }
      if (ownOut !== own0) { for (const p of ownOut) if (!own0.has(p)) again(p); for (const p of own0) if (!ownOut.has(p)) again(p); }
      for (const p of alerted) if (!A0.has(p)) again(p);
      for (const p of A0) if (!alerted.has(p)) again(p);
      if (o.relit instanceof Set) for (const p of o.relit) again(p);
      // ((MOD-2C6b) And those a whole-path layout kept for this index meanwhile (keep0 below).)
      if (ix.relit) for (const p of ix.relit) again(p);
      while (ix.hk.length && ix.hk[0] <= now) { const x = heapPop(ix); if (x.on && x.t + life <= now && recs.get(x.e.path) === x) see(x.e); }
      // ((ALERT-2Cc) And each alert's record whose alert's look ended since (a details read keeps its row on): plain now.)
      if (ix.alarmed.size) for (const x of ix.alarmed) { if (recs.get(x.e.path) !== x || !x.sens) ix.alarmed.delete(x); else if (x.sa <= now) see(x.e); }
    } else {
      for (const e of pic?.files ?? []) see(e);
      for (const e of pic?.outside ?? []) see(e);
      if (seen < recs.size) for (const [p, x] of recs) if (x.s !== w0) { off(x, p); tally(x, -1); recs.delete(p); }
      // (The heap made once from every live record (Floyd's: each from the middle down), none of them due.)
      const K = [], Vh = [];
      for (const x of recs.values()) if (x.on) { K.push(x.t + life); Vh.push(x); }
      ix.hk = K; ix.hv = Vh;
      for (let i = (K.length >> 1) - 1; i >= 0; i--) heapDown(ix, i);
    }
    Object.assign(ix, { lid: log?.ix ?? null, ln: log?.n ?? null, now, own: ownOut, alerted, relit: null });
    // ((ALERT-2Cc) The paths drawn as alerts, and the first moment one's look ends while its row lives on.)
    for (const x of ix.alarmed) { if (recs.get(x.e.path) !== x || !x.sens) { ix.alarmed.delete(x); continue; } if (!x.on) continue; alarms.add(x.e.path); alarmL.set(x.e.path, [x.ta, x.tl, lastOf(x.e)]); }
    // ((SPEED-3) Each record that came on, went off or changed its kind: the kept lists of the folders it's in follow.)
    for (const x of chg) {
      const k1 = x.on ? kindOf(x.e) : null;
      if (ix.kept.size && (x.on0 !== x.on || (x.on && x.kd !== k1))) for (let a = x.n; a; a = a.up0) if (a.mb !== undefined) keptPatch(a, x, k1, w0);
      x.kd = k1;
    }
    settle();
    // (The spaces: joined while a live path is below their folder; their marks made again.)
    for (const s of spaces) if (!s.joined) s.joined = (nodes.get(s.folder)?.num ?? 0) > 0;
    for (const n of ix.marks) { n.space = null; n.alone = false; n.dir = n === top || n.kids.length > 0 || n.dirN > 0 || foIn(n); }
    ix.marks = [];
    top.dir = true;
    for (const s of spaces) {
      const n = s.folder === "/" ? top : known(s.folder);
      n.space = s; n.dir = true;
      if (!s.joined) n.alone = true;
      ix.marks.push(n);
    }
    // ((CRASH3) What nothing alive uses let go once the kept tree or the places cache pass NODES_SWEEP and NODES_SLACK
    // times the picture's records (each made again, the same, when its path comes back).)
    // ((CRASH3) Past NODES_SLACK times what the last sweep kept too: on his real tree the records' places and their folders
    // are ~2x the records, and a trigger on the records alone swept at every picture for nothing.)
    // ((CRASH4, the CRASH3 review's issue 11) A fresh index's map holds only what its first pass made: nothing to let go.)
    if (IX === null && ix.swept === undefined) ix.swept = nodes.size;
    if (SWEEP.on && nodes.size > NODES_SWEEP && nodes.size > NODES_SLACK * Math.max(recs.size, ix.swept ?? 0)) {
      const used = new Set();
      for (const x of recs.values()) if (x.n) used.add(x.n);
      sweepNodes(nodes, top, staysIx(used));
      ix.swept = nodes.size; SWEEP.n++;
    }
    if (SWEEP.on && ABS.size > NODES_SWEEP && ABS.size > NODES_SLACK * recs.size) for (const p of ABS.keys()) if (!recs.has(p)) ABS.delete(p);
  } else {
    // ---- the entries that show: alive (their last touch younger than the row life), H2's held ones, and with the whole
    // space (V.gray) every file and folder of the first space; own files left out, a search's unlit ones too (but whole).
    const items = [], F = PL.F;
    const inFirst = a => F !== null && under(a, F);
    const take = (e0, mine) => {
      if (!e0 || typeof e0.path !== "string" || (!e0.path && !e0.folder)) return;
      // ((TRACK-2C) A narrowed view's entry: its target's touches alone; one it never touched, the map's bare entry (the whole
      // space's plain row, no one's activity: no life, kind or red).)
      if (NV !== null) e0 = procEntry(e0, NV) ?? bareEntry(e0);
      // ((ALERT-2Cc) An alert's while its touch that's more than a details read lives (SA: till then).)
      const ta = alarmTa(e0), k0 = BA?.get(e0.path), tl = alarmLit(ta, e0.path, k0?.[0], k0?.[1], lastOf(e0)), sens = tl + life > now;
      if (ta > -Infinity) (alarmK ??= new Map()).set(e0.path, [ta, tl]);
      // ((MOD-2C4) A folder's own entry with a touch is taken as a file's (fo); one with none only for the whole space.)
      const folder = Boolean(e0.folder && !e0.folded), fo = folder && foOf(e0);
      if (folder && !fo && !(whole && mine)) return;
      if (!sens && ownOut.size > 0 && ownOut.has(e0.path)) return;
      const unlit = lit ? !lit.has(e0.path) : false;
      if (unlit && !whole) return;
      // ((SHOW-M5) Through the lens: its touches of the kinds on (none: the whole space's untouched row).)
      const le = LENS && (!folder || fo) ? lensEntry(e0, LENS) : e0, e = le ?? e0;
      // ((MOD-2C6b, REV-MOD-2C6's Medium) Its Row life from its light (LIT), the floor by the touch's own time, as the index
      // path has it: a search, a chip's lens, tracking, held rows and Dead boxes "gray" counted from the touch, 👁 and the
      // death timer from the light. Its touchers bright by the same rule (lens.js lensTouchers' LIT).) ((FIX-2Cw, item 2) The
      // floor by the light now, as the index path's.)
      // ((ALERT-2Cc) A row whose newest touch is its alert's (⚠'s lens keeps only those) lives from that touch's light as
      // its red does (TL: kept once known; flow.js keeps a path's newest touch's light alone, a details read's since).)
      const t0 = LENS && (le === null || unlit) ? null : lastOf(e), t1 = t0 === null || LIT === null ? t0 : LITROW !== null ? LITROW(e.path, e, t0, LF.floor) : LIT(e.path, t0), t = t0 !== null && t0 === ta && tl > t1 ? tl : t1;
      const left = t === null || (folder && !fo) || !(t > LF.floor) ? 0 : Math.min(life, life - (now - t));
      const live = left > 0;
      // ((ALERT-2Cd) Its alert's touch lit as its red row is (TL), so its toucher dims with that row, not up to a cable's wait
      // before it.)
      if (bright !== null && live && !unlit) lensTouchers(e, sinceOf(now, LF), bright, e0, ta > -Infinity && tl > -Infinity ? keptLit(LIT, ta, tl) : LIT, LF.floor);
      const isHeld = !live && held.size > 0 && held.has(e.path);
      if (!live && !isHeld && !(whole && mine)) return;
      let a = ABS.get(e.path);
      if (a === undefined) { a = PL.abs(e.path); ABS.set(e.path, a); }
      if (!live && !isHeld && !inFirst(a)) return;
      const dir = folder || Boolean(e.folded) || placeFolded(e);
      // ((FIX) HOLD: the pointer (or the ⚠ chip's pick) holds its path in the visible set, live or not: never in "+N more".)
      items.push({ e, a, t, live, sens, dir, fo, held: isHeld, hold: held.size > 0 && held.has(e.path), unlit, w: 1 });
      if (sens && (live || isHeld)) { alarms.add(e.path); alarmL.set(e.path, [ta, tl, lastOf(e0)]); }
    };
    for (const e of pic?.files ?? []) take(e, true);
    for (const e of pic?.outside ?? []) take(e, false);
    for (const it of items) if (it.live) for (const s of spaces) if (!s.joined && under(it.a, s.folder)) s.joined = true;
    const reset = n => { n.g = gen; n.kids = []; n.items = []; n.dir = false; n.space = null; n.alone = false; n.engine = false; n.end = n.plan = n.chain = n.liveIn = n.busyD = undefined; };
    reset(top);
    top.dir = true;
    // (The spaces standing alone: their folders roots of their own this layout.)
    const roots = new Set([top]);
    for (const s of spaces) {
      if (s.folder === "/") { top.space = s; continue; }
      const n = known(s.folder);
      if (!s.joined) { reset(n); n.dir = true; n.space = s; n.alone = true; roots.add(n); }
    }
    // (N and the folders on its way stamped once a layout (top down), each put in its folder's kids once.)
    const way = [];
    const nodeAt = a => {
      const n = known(a);
      if (n.g === gen) return n;
      way.length = 0;
      for (let c = n; c && c.g !== gen; c = roots.has(c) ? null : c.up0) way.push(c);
      for (let i = way.length - 1; i >= 0; i--) { const c = way[i]; reset(c); const p = c.up0; if (p && p.g === gen) { p.kids.push(c); p.dir = true; } }
      return n;
    };
    for (const s of spaces) if (s.joined && s.folder !== "/") { const n = nodeAt(s.folder); n.space = s; n.dir = true; }
    for (const it of items) { const n = nodeAt(it.a); n.items.push(it); if (it.dir) { n.dir = true; n.engine = !it.e.folder; } }

    // ---- each node's state, bottom up: alive, its newest live touch (its life left: leftOf), its live files (an
    // engine's folded folder 1, (R2F-c) its files counted by their own entries), a sensitive file below, its newest entry
    // (its light), all held, lit.
    const stat = n => {
      let live = false, newest = -Infinity, count = 0, sens = false, sensLive = false, best = null, allHeld = n.items.length + n.kids.length > 0, isLit = !lit, hold = false;
      const newer = x => !best || beats(x, best);
      for (const it of n.items) {
        if (it.live) { live = true; count += it.w; if (it.t > newest) newest = it.t; }
        if (it.sens) { sens = true; if (it.live) sensLive = true; }
        if (it.hold) hold = true;
        if ((it.e.did || it.e.gone) && newer(it)) best = it;
        if (!it.held) allHeld = false;
        if (!it.unlit) isLit = true;
      }
      for (const k of n.kids) {
        stat(k);
        if (k.live) { live = true; count += k.count; if (k.newest > newest) newest = k.newest; }
        if (k.sens) sens = true;
        if (k.sensLive) sensLive = true;
        if (k.hold) hold = true;
        if (k.best && newer(k.best)) best = k.best;
        if (!k.allHeld) allHeld = false;
        if (k.lit) isLit = true;
      }
      Object.assign(n, { live, newest, count, sens, sensLive, best, allHeld, lit: isLit, hold });
    };
    stat(top);
    for (const n of roots) if (n !== top) stat(n);
    // ((CRASH3) The places this layout didn't use let go once there are many (they keep the items of the layout that last
    // used them: old pictures' entries), and the places cache past twice the picture's entries.)
    if (SWEEP.on && nodes.size > NODES_SWEEP) {
      let n = 0;
      for (const x of nodes.values()) if (x.g === gen) n++;
      if (nodes.size > NODES_SLACK * n) sweepNodes(nodes, top, x => x.g === gen);
    }
    if (SWEEP.on && ABS.size > NODES_SWEEP && ABS.size > NODES_SLACK * ((pic?.files?.length ?? 0) + (pic?.outside?.length ?? 0))) ABS.clear();
  }
  // ((MOD-2C4, item 7) Each close given way to (another program touched inside it since: gives): open again in this
  // layout (a folder as if never closed, a group opened), its key in L.reopened for main.js to forget in the shared state.)
  // ((MOD-2C4d, the review's issue 5) Judged against the entries that changed since the layout before (the index's CHANGED)
  // when this index judged the same close then (ix.cj, by its stamp), else every entry; a group reopened (REOPENED) open
  // while its row lives (L.letGo after the rows, issue 14).)
  const reopened = [], reopenedKeys = [];
  if (open.size) {
    // ((CLOSE-RUNS) A run key's walk (runs.js runWalk: {top, prompt}) over the picture's run table, each key's once a layout;
    // the table and the walk's context taken at the first.)
    const runs = new Map();
    let RT = null, RC = null;
    const X = { floor: LF.floor, run: key => {
      let r = runs.get(key);
      if (r === undefined) { if (RT === null) { RT = runsOf(pic); RC = walkCtx(pic); } r = runWalk(key, RT, RC); runs.set(key, r); }
      return r;
    } };
    const cj = new Map(), was = ix?.cj instanceof Map ? ix.cj : null;
    const absOf = p => { let a = ABS.get(p); if (a === undefined) { a = PL.abs(p); ABS.set(p, a); } return a; };
    X.abs = absOf;
    // (What a close's judgment found, by its stamp, kept on the index: one that gave way stays given way for the same close,
    // as the whole path finds it again, until main.js forgets it (a cut before its write, a copy that doesn't write).)
    // ((MOD-2C4e, the review of MOD-2C4d's issue 5) CLS: each run's class for this close (gives), made as its rows come.)
    const judge = (k, rec) => {
      const [F, pat] = placeOfKey(k, PL), mine = new Set(rec.runs);
      const stamp = `${rec.at}\u0000${[...mine].join("\u0001")}`, before = was?.get(k), cls = new Map();
      let gave = false;
      if (ix !== null && changed !== null && before?.stamp === stamp) { gave = before.gave; if (!gave) for (const x of changed) if (gives(x.e, x.a, F, pat, rec, mine, X, cls)) { gave = true; break; } }
      else if (ix !== null) { for (const x of ix.recs.values()) if (gives(x.e, x.a, F, pat, rec, mine, X, cls)) { gave = true; break; } }
      else for (const list of [pic?.files, pic?.outside]) { for (const e of Array.isArray(list) ? list : []) if (e && typeof e.path === "string" && gives(e, null, F, pat, rec, mine, X, cls)) { gave = true; break; } if (gave) break; }
      cj.set(k, { stamp, gave });
      return gave;
    };
    for (const [k, v] of open) {
      if (v === REOPENED) { open.set(k, true); reopenedKeys.push(k); continue; }
      const rec = closeOf(v);
      if (rec === null) { if (v !== true) open.delete(k); continue; }
      if (!judge(k, rec)) { open.set(k, false); continue; }
      reopened.push(k);
      if (groupKeyOf(k)) { open.set(k, true); reopenedKeys.push(k); } else open.delete(k);
    }
    if (ix !== null) ix.cj = cj;
  } else if (ix !== null && ix.cj !== undefined) ix.cj = undefined;
  // (The folders never folded busy: /, each space's folder and its parents.)
  const keepOpen = new Set(["/"]);
  for (const s of spaces) for (let q = s.folder; q !== "/"; q = upA(q)) keepOpen.add(q);
  // ((FIX) The way to each joined space's row from `/` (its folder and its parents): the safety limit's step 2 never puts
  // one in "+N more", so the space row (a chain row too: `w/sp/` is its head `w`'s) always shows.)
  const spaceWay = new Set();
  for (const s of spaces) if (s.joined) for (let q = s.folder; q !== "/"; q = upA(q)) spaceWay.add(q);
  // (A node's life left: its newest live touch's; its busy row's paths and kinds, kept by the index while nothing below
  // it changed (its version v).)
  const leftOf = n => n.live ? Math.min(life, life - (now - n.newest)) : 0;
  const membersUnder = (n, out = []) => { for (const it of n.items) out.push(it.e.path); for (const k of n.kids) membersUnder(k, out); return out; };
  const kindsUnder = (n, out = {}) => {
    for (const it of n.items) if (it.live) { const k = it.e.gone ? "gone" : ownKind(it.e) ?? "read"; out[k] = (out[k] ?? 0) + it.w; }
    for (const k of n.kids) kindsUnder(k, out);
    return out;
  };
  // ((SPEED-3) With the index: the folder's kept list (keptOf: made once, then patched by what came on or went off below
  // it), the same paths as membersUnder's, in another order.)
  const membersOf = n => !ix ? membersUnder(n) : keptOf(ix, n, mw).mb;
  // (A busy row's kinds in one order whatever the order of its paths: KIND_ORDER's, then by name.)
  const kindsIn = n => { const k = kindsUnder(n), out = {}; for (const w of Object.keys(k).sort((a, b) => (KIND_RANK[a] ?? 9) - (KIND_RANK[b] ?? 9) || byText(a, b))) out[w] = k[w]; return out; };
  const kindsOf = n => !ix ? kindsIn(n) : keptKinds(keptOf(ix, n, mw).mk);
  // ((MOD-2C4d, issue 13) Node N's own entry's live weight (its folder's own touch, at its own place), and N's kinds K
  // without it.)
  const selfN = n => { let c = 0; for (const it of n.items) if (it.fo && it.live !== false) c += it.w; return c; };
  const kindsLess = (k, n) => { for (const it of n.items) if (it.fo && it.live !== false) { const q = kindOf(it.e); k[q] = (k[q] ?? 0) - it.w; if (!(k[q] > 0)) delete k[q]; } return k; };
  // (The inputs of the folders' plans: the folders opened or closed by hand, the safety limit's cap, groups, the
  // spaces. A node's plan, chain, live rows and busy fold kept by the index while they and
  // its version are the same: fresh.)
  const sig = ix ? JSON.stringify([[...open], Number.isFinite(cap) ? cap : 0, group, spaces.map(s => s.joined ? s.folder : `${s.folder}\u2063`), [...wasBusy], busyOpen]) : null;
  const fresh = n => {
    if (n.cg === gen) return;
    n.cg = gen;
    if (ix && n.cv === n.v && n.cs === sig) return;
    n.cv = n.v; n.cs = sig;
    n.end = n.plan = n.chain = n.liveIn = n.busyD = undefined;
  };

  // ---- the rows, top to bottom (the reference's flatten3): each tree from its root, chains as one row, groups, gray
  // rows from the memory, listed rows under folders opened by hand, busy folders folded (deepest first).
  const out = [], busyKeys = new Set();
  const memBy = new Map();
  for (const m of mem.values()) (memBy.get(m.parent) ?? memBy.set(m.parent, []).get(m.parent)).push(m);
  // ((SHOW-M6, the lead's call on the review of SHOW-M5, finding 6: gray first-level rows per chip state, as the video's
  // renderer keeps each state's own past, r3v4_view.py catch_up) The remembered rows the chips on show gray: each one's
  // kinds as it was shown (km: the kinds of its newest touches, gathered while it was remembered; sa: an alert's or a
  // sensitive file below), so "Only written" shows no gray folder of old reads and "Only read" none of old writes; none
  // on: every one, as before.)
  const LMASK = LENS ? [...LENS.kinds].reduce((a, k) => a | (KM_BIT[k] ?? 0), 0) : 0;
  const memShows = m => !LENS || !m.km || (m.km & LMASK) !== 0 || (LENS.alert && m.sa === true);
  const memShown = LENS ? new Map() : memBy;
  if (LENS) for (const [k, list] of memBy) { const l = list.filter(memShows); if (l.length) memShown.set(k, l); }
  const alone = spaces.filter(s => !s.joined);
  const insideAlone = a => alone.some(s => under(a, s.folder));
  const overlaps = (a, b) => a === b || under(a, b) || under(b, a);
  const sk = x => x.sk ?? (x.sk = lower(x.name));
  const order = (a, b) => (a.dir ? 0 : 1) - (b.dir ? 0 : 1) || byText(sk(a), sk(b)) || byText(a.a, b.a);
  // A chain row's words: the folders from below its parent row down to it, ~/ and $TMPDIR/ where they start.
  const labelOf = (P, a) => {
    const s = PL.show(a);
    let w;
    if (!P) w = s;
    else if (P.a === "/") w = s.startsWith("/") ? s.slice(1) : s;
    else { const ps = PL.show(P.a); w = s.startsWith(`${ps}/`) ? s.slice(ps.length + 1) : s; }
    return w === "/" ? "/" : w.split("/").map(shortDigits).join("/");
  };
  const desc = (o2) => ({ gray: false, listed: false, manual: false, busy: null, chain: null, space: null, pinned: false, group: 0, members: [], node: null, folded: 0, ...o2 });
  // A row for remembered or listed folder X (no live node): gray or listed, its kids the memory's (to its level, or
  // all of them opened by hand) and, opened by hand, its listing.
  function stub(x, P, depth, tag, lvl) {
    const manual = x.kind === "dir" && open.get(x.key) === true;
    const r = desc({ key: x.key, a: x.a, depth, parent: P.key, name: x.name, kind: x.kind, gray: !x.listed, listed: Boolean(x.listed), manual, tag, lvl });
    out.push(r);
    if (x.kind === "dir" && (manual || lvl < foldto)) under2(r, [], tag, lvl + 1, manual);
    return r;
  }
  // (R's remembered rows not shown (SHOWN: the live ones' places), gray: its own, to the fold level (all of them opened
  // by hand), and ((T2b) a chain split this layout, checklist 6) its folder row's that are below R now (the old
  // chain), named from R; the memory moves them there after the layout.)
  // ((LAYOUT-2C) SHOWN, or a function giving it: R's live rows' places, looked at only when R has remembered rows (most folders
  // have none: Busy folders open's thousands of rows, each folder's kids' places gathered and indexed at every layout).)
  function graysOf(R, shown, tag, manual) {
    const split = R.kind === "dir" && R.parent !== null ? splitOf(R).map(m => ({ ...m, name: labelOf(R, m.a) })) : [];
    if (!split.length && !(memShown.get(R.key)?.length > 0)) return [];
    if (typeof shown === "function") shown = shown();
    // ((P2, item 3) A dead fold's row is its tail's: its newest member's folder, named as a chain from R.)
    // ((SHOW-M3) Whether a remembered row overlaps a row shown below R: by its first name below R's place when it's below it
    // (SHOWN, R's live rows, are its folder's own: they overlap exactly the remembered rows inside them or at them), each
    // looked at once: a busy folder opened (Settings › Show › Busy folders open) showed ~600 rows and remembered as many,
    // and looking through all of them for each was 360,000 checks a layout.)
    const pre = R.a === "/" ? "/" : `${R.a}/`, firsts = new Set(), odd = [];
    const first = a => { if (typeof a !== "string" || !a.startsWith(pre) || a.length === pre.length) return null; const q = a.slice(pre.length), i = q.indexOf("/"); return i < 0 ? q : q.slice(0, i); };
    for (const a of shown) { const f = first(a); if (f === null || f !== a.slice(pre.length)) odd.push(a); else firsts.add(f); }
    const hit = m => { const f = first(m.a); return (f === null ? shown : odd).some(a => overlaps(a, m.a)) || (f !== null && firsts.has(f)); };
    const gray = (memShown.get(R.key) ?? []).concat(split).filter(m => (manual || m.lvl <= foldto) && !(tag === "/" && insideAlone(m.a)) && !hit(m))
      .map(m => m.tail ? { ...m, key: m.tail.key, a: m.tail.a, name: m.tail.name } : m).sort((a, b) => byText(lower(a.name), lower(b.name)));
    const seen = new Set(shown), list = [];
    for (const m of gray) { if (seen.has(m.a)) continue; seen.add(m.a); list.push(m); }
    return list;
  }
  // ((T2b) A chain split this layout: the remembered rows of R's folder row that are below R now. ((SHOW-M3) Looked for
  // among those sharing R's first name below that row's place (an index of its list by first name, made once a layout:
  // the list doesn't change while the rows are made), not all of them for each of its rows.)
  const splitIdx = new Map();
  function splitOf(R) {
    const sib = memShown.get(R.parent) ?? [], P = R.up ?? null;
    if (!sib.length) return [];
    const inR = m => m.a !== R.a && under(m.a, R.a);
    if (!P || typeof P.a !== "string" || !under(R.a, P.a) || R.a === P.a) return sib.filter(inR);
    const pre = P.a === "/" ? "/" : `${P.a}/`, first = a => { const q = a.slice(pre.length), i = q.indexOf("/"); return i < 0 ? q : q.slice(0, i); };
    let I = splitIdx.get(R.parent);
    if (!I || I.pre !== pre || I.n !== sib.length) {
      I = { pre, n: sib.length, by: new Map() };
      for (const m of sib) if (typeof m.a === "string" && m.a.startsWith(pre) && m.a.length > pre.length) { const f = first(m.a); (I.by.get(f) ?? I.by.set(f, []).get(f)).push(m); }
      splitIdx.set(R.parent, I);
    }
    return (I.by.get(first(R.a)) ?? []).filter(inR);
  }
  // The rows under row R after its live ones: its gray ones (GRAYS; DRAWN: placed among the live ones already), then,
  // opened by hand, its listing's entries not shown (listed).
  function under2(R, shown, tag, lvl, manual, grays = graysOf(R, shown, tag, manual), drawn = false) {
    // ((LAYOUT-2C) Not opened by hand: its gray rows alone (SHOWN not needed).)
    if (!manual) { if (!drawn) for (const m of grays) stub(m, R, R.depth + 1, tag, lvl); return; }
    if (typeof shown === "function") shown = shown();
    const seen = new Set(shown);
    for (const m of grays) { seen.add(m.a); if (!drawn) stub(m, R, R.depth + 1, tag, lvl); }
    const ls = listed.get(R.key)?.entries;
    if (!Array.isArray(ls)) return;
    // (A listed entry stands for what's shown inside it already: the first name below R of every row shown.)
    const firsts = new Set(), base = R.a === "/" ? "" : R.a;
    for (const a of seen) if (under(a, R.a) && a !== R.a) { const q = rest(a, R.a), i = q.indexOf("/"); firsts.add(`${base}/${i < 0 ? q : q.slice(0, i)}`); }
    const list = ls.filter(x => x && typeof x.name === "string" && x.name && !x.name.includes("/"))
      .map(x => { const a = R.a === "/" ? `/${x.name}` : `${R.a}/${x.name}`; return { key: PL.key(a), a, name: shortDigits(x.name), kind: x.dir ? "dir" : "file", listed: true, dir: Boolean(x.dir) }; })
      .filter(x => !firsts.has(x.a) && !alone.some(s => s.folder === x.a))
      .sort(order);
    for (const x of list) { seen.add(x.a); stub(x, R, R.depth + 1, tag, lvl); }
  }

  // (Each node's plan, worked out once a layout and only where needed: its chain's end (a run of folders that each hold
  // one folder, never past a space's folder; not through one opened or closed by hand), its kids as rows (folders not
  // grouped, numbered folders' groups (3 or more alive, none sensitive), files; the safety limit's step 2 keeping the
  // newest CAP), how many live rows its open contents take (its busy folders folded first) and whether it folds busy.)
  const byHand = x => open.get(x.k ?? (x.k = PL.key(x.a)));
  const kOf = x => x.k ?? (x.k = PL.key(x.a));
  const endOf = n => {
    fresh(n);
    if (n.end) return n.end;
    let cur = n;
    const chain = [];
    if (n !== top && !n.space) while (cur.dir && !cur.space && !cur.items.length && cur.kids.length === 1 && cur.kids[0].dir && byHand(cur) === undefined) { chain.push(kOf(cur)); cur = cur.kids[0]; }
    if (chain.length) { chain.push(kOf(cur)); n.chain = chain; }
    return (n.end = cur);
  };
  const planOf = cur => {
    fresh(cur);
    if (cur.plan) return cur.plan;
    let kids = cur.kids;
    const groups = [];
    if (group && kids.length >= 3) {
      let sets = null;
      for (const k of kids) {
        if (!k.dir || k.space) continue;
        const pat = patOf(k.name);
        if (pat === k.name) continue;
        sets ??= new Map();
        (sets.get(pat) ?? sets.set(pat, []).get(pat)).push(k);
      }
      // ((FIX-2Cw3, INV-2D's F1) The groups' folders taken out of the kids in one pass, once every group is known: a filter
      // per group went over the kids once a group, 469,994 looks on his reel for a folder of 3,827 folders in 140 groups (a
      // fifth of a big picture's tree stage in node). The same kids in the same order: the loop never reads them, and a kid
      // has one pattern.)
      let drop = null;
      if (sets) for (const [pat, list] of sets) {
        if (list.length < 3) continue;
        const ok = list.filter(k => !k.sens);
        let alive = 0;
        for (const k of ok) if (k.live) alive++;
        if (alive < 3) continue;
        const ck = kOf(cur), gk = `${ck === "" ? "" : ck === "/" ? "/" : `${ck}/`}\u2063${pat}`;
        groups.push({ gk, pat, ok, name: groupName(pat), opened: open.get(gk) === true });
        drop ??= new Set();
        for (const k of ok) drop.add(k);
      }
      if (drop !== null) kids = kids.filter(k => !drop.has(k));
    }
    let more = null;
    // ((FIX) Step 2 never folds `/` (never a kid), the way to a joined space's row (its folder, its chain's head and the
    // folders above: spaceWay), a folder holding a sensitive or alerted file (isSens: sens), or a row the pointer holds
    // (V.held: hold); the newest fill the rest of the cap.)
    if (kids.length + groups.length > cap) {
      const keep = new Set(kids.filter(k => k.sens || k.hold || spaceWay.has(k.a)));
      for (const k of kids.slice().sort((a, b) => (b.best?.t ?? 0) - (a.best?.t ?? 0) || byText(a.a, b.a))) { if (keep.size >= cap) break; keep.add(k); }
      const hid = kids.filter(k => !keep.has(k));
      if (hid.length) { more = hid; kids = kids.filter(k => keep.has(k)); }
    }
    return (cur.plan = { kids, groups, more });
  };
  // (Live rows of CUR's open contents; whether CUR folds busy: more than BUSY_AT (BUSY_OPEN once folded), never /, a
  // space's folder or its parents, a folder holding a sensitive file, one opened or closed by hand or opened in place.)
  const rowsOf = k => { const e = endOf(k); return (e.live ? 1 : 0) + (e.dir && !busyOf(e) && byHand(e) !== false ? liveIn(e) : 0); };
  // ((SPEED-2b) Counted up to LIVE_CAP only: every reader compares it with BUSY_AT or BUSY_OPEN - 1 (busyOf) or adds it
  // up for its folder's (rowsOf), so a count past BUSY_AT says as much, and a folder of 1,000 files stops at its 41st.)
  const liveIn = cur => {
    fresh(cur);
    if (cur.liveIn !== undefined) return cur.liveIn;
    const P = planOf(cur);
    let n = 0;
    for (const k of P.kids) { n += rowsOf(k); if (n >= LIVE_CAP) return (cur.liveIn = LIVE_CAP); }
    for (const g of P.groups) { if (g.ok.some(f => f.live)) n++; if (g.opened) for (const f of g.ok) n += rowsOf(f); if (n >= LIVE_CAP) return (cur.liveIn = LIVE_CAP); }
    return (cur.liveIn = n);
  };
  // (Whether CUR may fold busy at all.)
  const foldable = cur => !busyOpen && cur.dir && cur.live && !keepOpen.has(cur.a) && !cur.sens && byHand(cur) === undefined;
  const busyOf = cur => {
    fresh(cur);
    if (cur.busyD !== undefined) return cur.busyD;
    const k = kOf(cur), most = wasBusy.has(k) ? BUSY_OPEN - 1 : BUSY_AT;
    if (!(foldable(cur) && liveIn(cur) > most)) return (cur.busyD = false);
    // ((SHOW-M4, BASH-T's bug 9) Its biggest open subfolders of BUSY_OPEN live rows or more fold first, when that keeps it to
    // MOST: a folder of exactly 40 files ("more than 40" isn't) beside a few others folded its parent instead, the others
    // with it. Deepest first, as the rule says.)
    const big = bigKids(cur, most);
    if (big === null) return (cur.busyD = true);
    for (const b of big) b.busyD = true;
    cur.liveIn = undefined;
    return (cur.busyD = false);
  };
  // (CUR's open subfolders to fold so its live rows are MOST or fewer: the biggest first, each of BUSY_OPEN live rows or more;
  // null when they can't (its own rows too many). Looks at no more of its kids than that takes.)
  const bigKids = (cur, most) => {
    const P = planOf(cur), big = [];
    let n = 0;
    for (const k of P.kids) {
      const e = endOf(k), r = rowsOf(k);
      if (e.dir && r - 1 >= BUSY_OPEN && foldable(e) && !busyOf(e)) big.push([r, e]); else n += r;
      if (n + big.length > most) return null;
    }
    for (const g of P.groups) { if (g.ok.some(f => f.live)) n++; if (g.opened) for (const f of g.ok) n += rowsOf(f); if (n + big.length > most) return null; }
    let total = n;
    for (const [r] of big) total += r;
    big.sort((a, b) => b[0] - a[0]);
    const out = [];
    for (const [r, e] of big) { if (total <= most) break; total -= r - 1; out.push(e); }
    return total <= most ? out : null;
  };
  // ((SHOW-M3) A node's own paths (its row's members): with the index, the array of the layout before while the node's
  // version is the same (nothing came on, went off or was touched below it), so the row's rowOf isn't set again
  // (members the same array: its paths the same); made afresh otherwise.)
  const membersNow = n => {
    if (!ix) return n.items.map(it => it.e.path);
    if (n.memV === n.v && n.memG === mw - 1 && Array.isArray(n.mem0)) { n.memG = mw; return n.mem0; }
    n.memV = n.v; n.memG = mw;
    return (n.mem0 = n.items.map(it => it.e.path));
  };
  // Live node N's row under row P (null: a tree's root) at DEPTH, in tree TAG at level LVL, then its rows below.
  function emit(n, P, depth, tag, lvl) {
    const cur = endOf(n), key = kOf(cur), hand = byHand(cur), sp = cur.space;
    const r = { key, a: cur.a, depth, parent: P?.key ?? null, name: null, up: P, kind: cur.dir ? "dir" : "file", node: cur, chain: n.chain ?? null,
      space: sp ? sp.id ?? sp.key : null, pinned: cur === top, manual: hand === true, tag, lvl, members: membersNow(cur),
      gray: false, listed: false, busy: null, group: 0, folded: 0 };
    out.push(r);
    if (!cur.dir) return r;
    // ((MOD-2C4d, the review of mod-2c-truth's issue 13) A folder shown as one row (closed, busy) counts what's inside it, as
    // its hover list (list.js busyEntries) and a gray folder's +N do: its own entry's touch is its row's own light.)
    const ownN = selfN(cur);
    if (hand === false) { r.closed = true; r.members = membersOf(cur); r.folded = cur.count - ownN; return r; }
    const kt = cur === top ? "/" : sp ? key : tag, kl = cur === top || sp ? 1 : lvl + 1;
    if (busyOf(cur)) {
      r.busy = { count: cur.count - ownN, kinds: ownN ? kindsLess(kindsOf(cur), cur) : kindsOf(cur), meter: Math.max(0, Math.min(1, leftOf(cur) / life)) };
      r.members = membersOf(cur);
      r.folded = cur.count - ownN;
      busyKeys.add(key);
      return r;
    }
    // ((SHOW-M3) Its kids in their order kept with its plan (the plan's made again whenever anything below it changed): a
    // busy folder opened (Settings › Show › Busy folders open) sorted its hundreds of kids again at every layout.)
    const PL2 = planOf(cur), kids = PL2.sorted ??= PL2.kids.slice().sort(order), groups = PL2.gsorted ??= PL2.groups.slice().sort((a, b) => byText(lower(a.name), lower(b.name)));
    // ((P2, item 4; real-wide at 16 and 26 s, 36 at 26 s: manim real_view3 flatten3) Its live rows first, folders first,
    // by name, then the rows kept from the past (gray) by name, folders and files mixed as `ls` lists them (T2b merged
    // the gray rows among the live ones, folders first: videos 21 at 29.5 s and 24 at 26 s, round 2's designed scenes).)
    // ((LAYOUT-2C) Its live rows' places made only when its gray rows or its listing look at them (graysOf, under2).)
    let sa = null;
    const shownA = () => sa ??= PL2.kids.map(k => k.a).concat(PL2.groups.flatMap(g => g.ok.map(f => f.a))), grays = graysOf(r, shownA, kt, hand === true);
    const segOf = m => m.sg ?? (m.sg = (() => { const q = rest(m.a, cur.a), i = q.indexOf("/"); return lower(i < 0 ? q : q.slice(0, i)); })());
    const bySeg = (a, b) => byText(segOf(a), segOf(b)) || byText(a.a, b.a), gs = grays.slice().sort(bySeg);
    for (const k of kids) if (k.dir) emit(k, r, depth + 1, kt, kl);
    for (const g of groups) {
      const m = [];
      if (!g.opened) for (const f of g.ok) membersUnder(f, m);
      const gr = { key: g.gk, a: cur.a, depth: depth + 1, parent: key, name: g.name, up: r, kind: "dir", node: null, chain: null, space: null, pinned: false, manual: false,
        tag: kt, lvl: kl, members: m, gray: false, listed: false, busy: null, group: g.ok.length, folded: 0, gnodes: g.ok, open2: g.opened };
      out.push(gr);
      if (g.opened) for (const f of g.ok.slice().sort(order)) emit(f, gr, depth + 2, kt, kl + 1);
      else gr.folded = g.ok.reduce((s, f) => s + f.count, 0);
    }
    for (const k of kids) if (!k.dir) emit(k, r, depth + 1, kt, kl);
    for (const m of gs) stub(m, r, depth + 1, kt, kl);
    if (PL2.more) {
      const m = [];
      for (const k of PL2.more) membersUnder(k, m);
      out.push({ key: key === "/" ? "/\u2064more" : key === "" ? "\u2064more" : `${key}/\u2064more`, a: `${cur.a}/\u2064more`, depth: depth + 1, parent: key, name: `+${num(PL2.more.length)} more`, up: r,
        kind: "more", node: null, chain: null, space: null, pinned: false, manual: false, tag: kt, lvl: kl, members: m, gray: false, listed: false, busy: null, group: 0, folded: 0, more: PL2.more.length, gnodes: PL2.more });
    }
    // (Remembered rows not shown (gray), and opened by hand, its listing.)
    under2(r, shownA, kt, kl, hand === true, grays, true);
    return r;
  }
  // ((LAYOUT-2C, SHOW-M7's plan for Busy folders open's steady frames) A death's layout: with Settings › Show › Busy folders
  // open's ~2,900 rows about 290 die a second, and each death's layout (DEATH_EVERY_MS apart) emitted every row again, looked
  // for every folder's gray rows, set every remembered row again and made every row's light (16-19 ms in node, a third of
  // the steady frames). When nothing but row lives ran out since layout B (the index's update took the same picture's
  // log again: no path came on or was touched) and nothing of its shape can follow from that, the rows are B's less the
  // dead ones and their rows below, each kept row as the emit would make it again: an ancestor of a dead row made again
  // (its light, its own paths), every other one with only its life's clock moved (ticks, meter, goal, ends: rowTimes).
  // What could change the shape, each a reason for the whole layout: a chain that would grow (an ancestor left with one
  // folder and nothing of its own), a gray or listed row that would show (a remembered row at the fold level under an
  // ancestor, a folder opened by hand), a group's or a closed folder's count, the safety limit's "+N more", a busy fold
  // (Busy folders open only), the tree's width, the spaces joined, the processes' hues, a dead row whose place the layout
  // didn't draw on its own. layout.mjs's two worlds compare every layout's rows field by field with this off.)
  // (B, the layout before, given as an argument: no closure of treeLayout's reads it (CRASH3: in node's V8 one that did kept
  // every layout before alive through L.where).)
  function deathsAlone(B) {
    // (Why not, counted for the probes (DEATHS.why).)
    const no = w => { DEATHS.why[w] = (DEATHS.why[w] ?? 0) + 1; return null; };
    if (!DEATHS.on || !ix || IX === null || !B) return null;
    if (!same || grew) return no("a picture");
    if (LENS !== null || !busyOpen || cap !== Infinity) return no("lens, busy or cap");
    if (IX.lay !== B.lid || B.dup !== false || B.sig !== sig || B.foldto !== foldto || !(B.colors instanceof Map)) return no("inputs");
    const ds = B.ds, needs = B.needs, n = Array.isArray(ds) ? ds.length : -1;
    if (n !== B.rows.length || !(needs instanceof Float64Array) || needs.length !== n || !(B.row instanceof Map)) return no("inputs");
    for (const v of open.values()) if (v === true) return no("opened by hand");
    // (B's rows by key, by their place (a chain's by its end) and by their head's key; the folders holding a group.)
    const byNode = new Map(), byHead = new Map(), groupIn = new Set();
    for (let i = 0; i < n; i++) {
      const d = ds[i];
      if (d.group) groupIn.add(d.parent);
      if (d.node) { byNode.set(d.node, i); byHead.set(d.chain ? d.chain[0] : d.key, i); }
    }
    // (Each place that went off with its folder still on: its row and the rows below it go. The rows of every place still on
    // whose paths changed below it (up to its tree's root): ancestors, made again.)
    const cut = new Uint8Array(n), up = new Set(), dead = [];
    for (const c of died) {
      const p = c.up0;
      // ((MOD-2C5) A place that died with `/` (top): the index's last live places went, and no folder is left live to cut
      // their rows from (the skip below), so they stayed drawn, their folders' and `/`'s live, until the next picture
      // (truth2c 22). Laid out whole. (`/` dying alone, its own entry the last, is the bare rule's below: truth2c 18.))
      if (p === top && !top.live) return no("the last live place");
      if (!p || !p.live) continue;
      const pi = byNode.get(p), i = byHead.get(kOf(c));
      if (pi === undefined || i === undefined || ds[i].parent !== ds[pi].key || ds[i].node?.live !== false) return no("a dead row not drawn on its own");
      const dep = ds[i].depth;
      cut[i] = 1;
      for (let j = i + 1; j < n && ds[j].depth > dep; j++) cut[j] = 1;
      dead.push([pi, c.a]);
    }
    // ((LAYOUT-2C2, the review's issue 1) A changed path whose place lives on without a row of its own sits in a fold: a
    // closed group's member (its row sums the members' touches, counts and light: no node, never an ancestor here), or a
    // folder closed by hand. Laid out whole.)
    // ((MERGE-2M2c2, MERGE-2M2b2's members gap) A changed path's own place gone off the tree with its row still drawn (`/`
    // and a space's row show with nothing live in them) takes its paths as the emit does (BARE: membersNow, none of those
    // that went off), not B's: `/` kept its own entry among its members after that entry's life ended (truth2c 18).)
    const bare = new Set();
    for (const x of chgs ?? NO_MEM) {
      if (x.n?.live && !byNode.has(x.n)) return no("inside a fold");
      if (x.n && !x.n.live) { const i = byNode.get(x.n); if (i !== undefined && !cut[i]) bare.add(i); }
      for (let a = x.n; a; a = a.up0) {
        if (!a.live) continue;
        const i = byNode.get(a);
        if (i === undefined) continue;
        if (up.has(i)) break;
        up.add(i);
      }
    }
    // (A process whose colour moved: its rows made again, as an ancestor's are.)
    let moved = null;
    for (const [id, c] of colors) if (B.colors.get(id) !== c) (moved ??= new Set()).add(id);
    for (const id of B.colors.keys()) if (!colors.has(id)) (moved ??= new Set()).add(id);
    if (moved !== null) for (let i = 0; i < n; i++) if (!cut[i] && moved.has(B.rows[i].by)) up.add(i);
    // (An ancestor: a plain folder's row, and no chain growing through it now (endOf's walk: one that lost rows or its own
    // paths can be left with one folder and nothing of its own).)
    for (const a of up) {
      const d = ds[a], An = d.node;
      if (cut[a] || !An || !An.live || d.manual || d.closed || d.group || d.busy || d.gray || d.listed || d.kind === "more") return no("an ancestor not a plain folder");
      // ((LAYOUT-2C2, the review's issue 3) A place whose folder side went (its kids gone, its own plain entry left): the emit
      // makes it a file row among the files.)
      if (An.dir !== (d.kind === "dir")) return no("a folder no more");
      // ((LAYOUT-2C2, the review's issue 2) A numbered folder red before and no longer sensitive: its folder's plan may take
      // it into a group now (planOf leaves sensitive members out). ((LAYOUT-2C3, the review of LAYOUT-2C2's issue 1) Whether
      // or not its folder held a group before: the plan also forms one once a third member isn't sensitive.)
      if (B.rows[a].sensIn && !An.sens) return no("a group");
      if (An !== top && An.dir && !An.space && !An.items.length && An.kids.length === 1 && An.kids[0].dir && open.get(kOf(An)) === undefined) return no("a chain");
    }
    // (A folder that lost rows: no group among them, no remembered row at the fold level that a dead row hid and that
    // would show gray now (graysOf: its own, and its folder row's below it).)
    for (const [pi, a] of dead) {
      const d = ds[pi];
      if (groupIn.has(d.key)) return no("a group");
      for (const m of memBy.get(d.key) ?? NO_MEM) if (m.lvl <= foldto && overlaps(m.a, a)) return no("a gray row");
      if (d.parent !== null) for (const m of memBy.get(d.parent) ?? NO_MEM) if (m.lvl <= foldto && m.a !== d.a && under(m.a, d.a) && overlaps(m.a, a)) return no("a gray row");
    }
    // (The tree's width: its longest kept row's.)
    let need = 0;
    for (let i = 0; i < n; i++) if (!cut[i] && needs[i] > need) need = needs[i];
    if (Math.min(TREE_MAX, Math.max(TREE_MIN, need)) !== B.tree?.w) return no("the width");
    // (Every remembered row the memory's loop would set: there, under its folder row. ((LAYOUT-2C2, the review's issue 8)
    // Their keys kept in the rows' order for memBump, which moved them after looking for them all again.)
    const keyAt = new Map(), mset = [];
    for (let i = 0; i < n; i++) if (!cut[i]) keyAt.set(ds[i].key, ds[i]);
    for (let i = 0; i < n; i++) {
      if (cut[i] || !memSets(ds[i], keyAt)) continue;
      const was = mem.get(ds[i].key);
      if (!was || was.parent !== ds[i].parent) return no("the memory");
      mset.push(ds[i].key);
    }
    const list = [], nd = new Float64Array(n), aff = new Set();
    for (let i = 0; i < n; i++) {
      if (cut[i]) continue;
      let d = ds[i];
      // (An ancestor's own paths as the emit takes them; its descriptor a copy: B's stay B's.)
      if (up.has(i) || bare.has(i)) { d = { ...d, members: membersNow(d.node) }; aff.add(d); }
      else if (d.node) {
        const m = d.node;
        // (As membersNow keeps a place's paths while its version holds: the next layout finds them kept.)
        if (m.memV === m.v && m.memG === mw - 1) m.memG = mw;
        if (d.closed) keptOf(ix, m, mw);
      }
      nd[list.length] = needs[i];
      list.push(d);
    }
    return { list, needs: nd.slice(0, list.length), aff, need, mset };
  }
  // (Whether the memory's loop below sets row D's remembered row (KEYS: the rows by key): a live row under a row that isn't
  // a group's, in a tree's first 3 levels or under a folder opened by hand.)
  function memSets(d, keys) {
    if (d.parent === null || d.gray || d.listed || d.kind === "more" || d.group || !d.node?.live) return false;
    const P = keys.get(d.parent);
    return Boolean(P) && !P.group && (d.lvl <= 3 || P.manual);
  }
  // (The memory as the loop leaves it for the rows when each one's remembered row is already as the loop would set it: each
  // moved to the memory's end, in the rows' order. ((LAYOUT-2C2) KEYS: those rows' keys, as deathsAlone found them.)
  function memBump(keys) {
    for (const k of keys) { const m = mem.get(k); mem.delete(k); mem.set(k, m); }
  }

  // ---- the trees: `/`'s first (pinned), then each space standing alone.
  // ((LAYOUT-2C) Or, when only row lives ran out since the layout before (deathsAlone), its rows less the dead ones: nothing
  // emitted again, the memory's rows only moved to its end in the order the emit would set them (memBump).)
  const FAST = deathsAlone(B);
  if (FAST) { DEATHS.n++; for (const d of FAST.list) out.push(d); memBump(FAST.mset); }
  else {
  const root = emit(top, null, 0, "/", 0);
  for (const s of alone) { const n = nodes.get(s.folder); if (n) emit(n, null, 0, s.key, 0); }
  // (A live row's words, worked out for the rows shown only: a chain's from below its parent row.)
  // ((LAYOUT-2C3) Each node's words kept on it (NAMES: TEST-ONLY switch, on in the app): a file's, its name shortened
  // (shortDigits: its name never changes); a folder's, its words from its parent row's place (labelOf: the same parent
  // place, the same words; the places are the node tree's own, samePlaces). ~10% of a picture's layout in an interpreter.)
  if (NAMES.on) { for (const r of out) if (r.name === null) { const n = r.node; if (n === top) r.name = "/"; else if (!n.dir) r.name = n.sd ??= shortDigits(n.name); else { const pa = r.up?.a ?? null; if (n.lb === undefined || n.lbp !== pa) { n.lbp = pa; n.lb = labelOf(r.up ?? null, r.a); } r.name = n.lb; } } }
  else for (const r of out) if (r.name === null) r.name = r.node === top ? "/" : !r.node.dir ? shortDigits(r.node.name) : labelOf(r.up ?? null, r.a);
  // ((T2b) A gray folder's +N (checklist 28: `.git/ +6`): the touched files it folds, the picture's entries below its
  // place that would be rows when alive (none is: it's gray), but in `/`'s tree not those of a space standing alone (its
  // own tree shows them). The index counts them per node (allN); else counted here.)
  const grays = out.filter(r => r.gray && r.kind === "dir");
  // ((LAYOUT-2C2) Without an index of its own, a whole-path layout of the very picture its kept index took last (a chip's
  // lens on the picture shown: the same log) takes the counts from that index's places too: they don't depend on the lens
  // (every touched entry below, alive or not). Else every entry and its folders up to `/` (a string a folder), as before.)
  const lg = o.log ?? null;
  const KN = !ix && LENSIX.on && samePlaces && KI !== null && !KI.nodes.busy && lg !== null && !lg.dup && KI.ix.lid === lg.ix && KI.ix.ln === lg.n ? KI.nodes : null;
  const allNodes = ix ? nodes : KN;
  const allOf = a => allNodes.get(a)?.allN ?? 0;
  // ((LAYOUT-2C3, the review of LAYOUT-2C2's issue 2: the lead's call, nothing drawn changes) The index counts a plain entry
  // at the folder's own place too (a file deleted, its path a folder now: tally at its node); every entry's count starts a
  // file at its folder, as a lens layout counted before: the kept index's +N less that entry.)
  const ownW = a => { if (!KN) return 0; const x = KI.ix.recs.get(PL.key(a)); return x !== undefined && x.a === a && !x.dir ? x.w : 0; };
  // ((MOD-2C4) Less the gray folder's own entry (a folder's touch is its parents' +N, not its own: as the whole path counts;
  // one placed as an engine's fold (dir: a count) its own, as the whole path's placeFolded).)
  const selfW = r => { const x = ix?.recs.get(r.key); return x !== undefined && x.fo && !x.dir && x.a === r.a ? x.w : 0; };
  if (grays.length && allNodes) { if (KN) LENSIX.grays++; for (const r of grays) r.folded = allOf(r.a) - ownW(r.a) - selfW(r) - (r.tag === "/" ? alone.reduce((n, s) => n + (under(s.folder, r.a) ? allOf(s.folder) : 0), 0) : 0); }
  else if (grays.length) {
    const at = new Map(grays.map(r => [r.a, 0])), tagAt = new Map(grays.map(r => [r.a, r.tag]));
    for (const e of [...(pic?.files ?? []), ...(pic?.outside ?? [])]) {
      if (!e || typeof e.path !== "string" || (!e.path && !e.folder) || (ownOut.size > 0 && ownOut.has(e.path) && !isSens(e))) continue;
      // ((R2F-c) As the index: an entry with no touch time weighs nothing; any other 1, an engine's fold too; ((MOD-2C4)
      // a folder's own entry with a touch too, counted from its folder up as a file is.)
      if (lastOf(e) === null) continue;
      let a = ABS.get(e.path);
      if (a === undefined) { a = PL.abs(e.path); ABS.set(e.path, a); }
      const dir = Boolean(e.folded) || placeFolded(e), w = 1, mineOnly = insideAlone(a);
      for (let q = dir ? a : upA(a); ; q = upA(q)) { const v = at.get(q); if (v !== undefined && !(mineOnly && tagAt.get(q) === "/")) at.set(q, v + w); if (q === "/") break; }
    }
    for (const r of grays) r.folded = at.get(r.a) ?? 0;
  }

  // ---- the memory: every live row shown in a tree's first 3 levels or under a folder opened by hand, the newest
  // words of a subtree winning (a row its folder showed before that overlaps it goes).
  const byKey = new Map();
  for (const r of out) if (!byKey.has(r.key)) byKey.set(r.key, r);
  // ((SHOW-M) Each parent's remembered rows by their first name below it, made when the parent is first met here: two of
  // them overlap only when they share it, so a row looks at those alone (and a kept row's entry is changed in place, not
  // looked for). With Settings › Show › Busy folders open a folder shows thousands of rows, and looking through all of its
  // remembered rows for each was O(n²): 0.64 s a picture in node for 2,000 rows in target/debug/deps/.)
  const segIdx = new Map();
  const segOf = (P, a) => { const pre = P.a === "/" ? "/" : `${P.a}/`; if (typeof a !== "string" || !a.startsWith(pre)) return null; const q = a.slice(pre.length), i = q.indexOf("/"); return i < 0 ? q : q.slice(0, i); };
  const idxAdd = (I, o) => { const g = segOf(I.P, o.a); if (g === null) I.odd.push(o); else (I.by.get(g) ?? I.by.set(g, []).get(g)).push(o); };
  const idxDel = (I, o) => { const g = segOf(I.P, o.a), L = g === null ? I.odd : I.by.get(g); const j = L ? L.indexOf(o) : -1; if (j >= 0) L.splice(j, 1); };
  const idxOf = (P, sib) => { let I = segIdx.get(P.key); if (!I) { I = { P, by: new Map(), odd: [] }; for (const o of sib) idxAdd(I, o); segIdx.set(P.key, I); } return I; };
  // ((SHOW-M7, the review of SHOW-M6, finding 7) A remembered row's kinds: those of every live entry below its node (one OR
  // an entry, each node once a layout: kmg), not only its newest entry's, so a folder whose write was followed by a newer
  // read keeps "written" in its memory and shows gray under "Only written", as the video's written state has it.)
  const kmOf = n => {
    if (!n) return 0;
    if (n.kmg === gen) return n.km;
    // ((With the index, quick: kept while nothing below the node changed (its version v, and no entry below it new with
    // nothing else moved: kmd); else once a layout.)
    if (ix !== null && n.kmv === n.v && n.kmv !== undefined && !n.kmd) { n.kmg = gen; return n.km; }
    let km = 0;
    for (const it of n.items) if (it.live !== false) km |= kindMask(it.e);
    for (const k of n.kids) if (k.live) km |= kmOf(k);
    n.kmg = gen; n.km = km; n.kmv = ix !== null ? n.v : undefined; n.kmd = false;
    return km;
  };
  for (const r of out) {
    if (r.parent === null || r.gray || r.listed || r.kind === "more" || r.group || !r.node?.live) continue;
    const P = byKey.get(r.parent);
    if (!P || P.group || !(r.lvl <= 3 || P.manual)) continue;
    const sib = memBy.get(P.key) ?? memBy.set(P.key, []).get(P.key), I = idxOf(P, sib), g = segOf(P, r.a);
    // (Those that can overlap R, in the order the list holds them, the last first, as the scan from its end went.)
    const cand = g === null ? sib.slice() : [...(I.by.get(g) ?? []), ...I.odd];
    if (g !== null && cand.length > 1) { const pos = new Map(cand.map(o => [o, sib.indexOf(o)])); cand.sort((x, y) => pos.get(x) - pos.get(y)); }
    for (let c = cand.length - 1; c >= 0; c--) {
      const o = cand[c];
      if (o.key === r.key || !overlaps(o.a, r.a)) continue;
      const i = sib.indexOf(o);
      if (i >= 0) sib.splice(i, 1);
      idxDel(I, o);
      // ((T2b) A chain split by a second thing inside it (checklist 6, video 21 24-29 s): the old branch below the new
      // chain row stays under it, gray, named from it (`~/projects/testing/` becomes `testing/` under `~/projects/`).)
      if (r.kind === "dir" && under(o.a, r.a) && o.a !== r.a) { o.parent = r.key; o.name = labelOf(r, o.a); (memBy.get(r.key) ?? memBy.set(r.key, []).get(r.key)).push(o); const Ir = segIdx.get(r.key); if (Ir) idxAdd(Ir, o); }
      else mem.delete(o.key);
    }
    const was = mem.get(r.key);
    if (was && was.parent !== P.key) { const ws = memBy.get(was.parent); if (ws) { const j = ws.indexOf(was); if (j >= 0) ws.splice(j, 1); } const Iw = segIdx.get(was.parent); if (Iw) idxDel(Iw, was); }
    // ((SHOW-M6) Its kinds as shown now, added to those it had (memShows).)
    const m = { key: r.key, parent: P.key, name: r.name, kind: r.kind === "dir" ? "dir" : "file", tree: r.tag, lvl: r.lvl, a: r.a,
      km: (was?.km ?? 0) | kmOf(r.node), sa: was?.sa === true || Boolean(r.node?.sens) };
    // ((P2, item 3; real-wide at 24.5-26 s) A folded busy row remembers its newest member's folder below it (its tail), so a
    // fold that dies whole leaves its last label, as the videos' (`$TMPDIR/ 270` ends as the gray `$TMPDIR/rift-where-…-46/`:
    // the chain it would show with only its last members left), not its own folded name.)
    if (r.busy) {
      const b = r.node?.best?.a, q = typeof b === "string" && under(b, r.a) ? rest(b, r.a) : "", i = q.indexOf("/");
      if (i > 0) { const ta = r.a === "/" ? `/${q.slice(0, i)}` : `${r.a}/${q.slice(0, i)}`; m.tail = { key: PL.key(ta), a: ta, name: labelOf(P, ta) }; }
    }
    // (Its entry in the list: the one there changed in place (the same key: the same place, the same first name), else
    // added.)
    const same = (g === null ? sib : I.by.get(g) ?? []).find(x => x.key === r.key);
    if (same) { for (const k of Object.keys(same)) if (!(k in m)) delete same[k]; Object.assign(same, m); }
    else { sib.push(m); idxAdd(I, m); }
    mem.delete(r.key); mem.set(r.key, same ?? m);
  }
  while (mem.size > KEPT_MAX) mem.delete(mem.keys().next().value);
  }

  // ---- each row's light: who touched it last, what was done, its life left (the meter), when it dies.
  // ((LAYOUT-2C) One light object for the layout, written for each row and read by its row's writing alone (rowFill,
  // sameButTimes, timesLater): ~2,900 objects of 17 fields a busy layout before. GRAY undefined: the row's own.)
  // ((FIX-2Cw5, item 1) BT: the light of the touch the row's colour and kind come from (BEST's, by its light as this layout read
  // it), -Infinity without one: main.js litTints colours a row by a light the flow took after it once that one is later.)
  // ((FIX-2Cw6, item 1) BP: that touch's path (null without one): while the flow lights it later than now (its ripple in flight,
  // or re-lit at the take after this layout read it at its touch), main.js litTints draws the newest light come under the row
  // (comeUnder) till it comes.)
  const LT = { by: null, color: null, sensIn: false, did: null, gone: null, sens: false, lib: false, gray: undefined, ticks: 0, meter: 0, goal: 0, dead: false, held: false, unlit: false, last: null, live: false, ends: Infinity, self: false, bt: -Infinity, bp: null };
  const lightOf = r => {
    const ns = r.node ? [r.node] : r.gnodes ?? (r.kind === "more" ? [] : null);
    if (!ns) {
      LT.by = null; LT.color = null; LT.sensIn = false; LT.did = null; LT.gone = null; LT.sens = false; LT.lib = false; LT.gray = undefined; LT.ticks = 0; LT.meter = 0; LT.goal = 0;
      LT.dead = false; LT.held = false; LT.unlit = false; LT.last = null; LT.live = false; LT.ends = Infinity; LT.self = false; LT.bt = -Infinity; LT.bp = null;
      return LT;
    }
    let live = false, newest = -Infinity, best = null, allHeld = ns.length > 0, isLit = !lit;
    for (const n of ns) {
      if (n.live) { live = true; if (n.newest > newest) newest = n.newest; }
      if (n.best && (!best || beats(n.best, best))) best = n.best;
      if (!n.allHeld) allHeld = false;
      if (n.lit) isLit = true;
    }
    const always = r.pinned || r.space !== null;
    // ((MOD-2C4) `/` and a space's row (always shown, plain while lit from below: treedraw.js plainRow) lit by their own
    // folder's entry alone while it lives (V7's footage of `ls`: the space's row in eza's lime, its eye, its meter):
    // self, its own newest live one.)
    let self = null;
    if (always && r.node) for (const it of r.node.items) if (it.fo && it.live !== false && it.unlit !== true && (!self || beats(it, self))) self = it;
    if (self) { live = true; newest = self.t; best = self; }
    const left = live ? Math.min(life, life - (now - newest)) : 0, be = best?.e ?? null;
    // ((MOD-2C4) A folder's row sensitive by its own entry (a sensitive place listed: ~/.ssh), as a file's by its own.)
    const w = whoLastOf(be), pr = w ? byId.get(w[0]) : null, sens = Boolean(r.node?.items.some(it => it.sens && (r.kind === "file" || it.fo)));
    // ((T2, the lead's settling, Dec 11 ~21:25) The folders above a live sensitive file red too (sensIn), so a scrolled
    // list still leads to it; `sens` stays the sensitive path's own row.)
    // ((MOD-2C4d, the review of mod-2c-truth's issue 10) Never `/`: the red parents start below it (a pinned `/` lit by its own
    // touch, git's stat of it, turned red above a live .env).)
    const sensIn = !sens && r.kind !== "file" && !r.pinned && ns.some(n => n.sensLive);
    const meter = live ? Math.min(1, left / life) : 0;
    // ((P2, item 6; round 2: "rows kept from the past show gray") In the whole-space view a touched row past its Row life
    // (nothing of it alive or held) is gray as fold back's rows: no colour, no kind icon; an untouched one stays plain,
    // `/` and a space's row as item 2 draws them.)
    // ((ALERT-2C, the owner: an alert's row "behaves like any other") A sensitive one too: red while it lives, gray past its
    // life as the tree's goes then (it stayed red past its life, C39).)
    const past = whole && !live && !allHeld && !sensIn && !always && be != null && lastOf(be) !== null;
    const off = (!isLit && !sens) || past;
    // ((MOTION, item 3) Deleted is a row's own: the newest of its own entries says it, never a file below it (VR-PC1: `/`
    // and `$TMPDIR/` read deleted from 14.9 s to past 20 s, the temp repos' rm under them being their newest touch); `/`
    // and a space's row never are.)
    let own = self;
    if (!always && !past) for (const n of ns) for (const it of n.items) if ((it.e.did || it.e.gone) && (!own || beats(it, own))) own = it;
    // ((SHOW-M, show-contract.md §4.1) A library read's file row (Library reads on: its entry carries `library`): a live row
    // drawn half bright (treedraw.js); a folder on a library path a plain folder row.)
    // ((MOD-2C4) A folder's row too while its own entry lights it (a system folder listed, Library reads on).)
    // ((MOD-2C4c, changes-protocol.md "The truth check's engine findings" 3) A device's row (Settings › Show › Devices on: its
    // entry's `device`) drawn dim as a library read's.)
    const lib = (r.kind === "file" || Boolean(best?.fo)) && !sens && (be?.library === true || be?.device === true);
    // ((MOD-2C4) A row lit by its own touch alone (self: `/`, a space's) ends with it: its light, not the row, goes then.)
    LT.by = off ? null : pr?.id ?? null; LT.color = off ? null : sens || sensIn ? RED : pr ? procColor(pr) : null; LT.sensIn = sensIn; LT.did = off ? null : be ? ownKind(be) : null;
    LT.gone = own?.e?.gone ?? null; LT.sens = sens && !past; LT.lib = lib; LT.gray = Boolean(r.gray) || past;
    LT.ticks = live ? Math.ceil(left / 1000) : 0; LT.meter = meter; LT.goal = live ? Math.max(0, (left - 1000) / life) : 0; LT.dead = false; LT.held = !live && allHeld; LT.unlit = !isLit; LT.last = lastOf(be);
    LT.live = live; LT.ends = live && (!always || self) ? now + left : Infinity; LT.self = self !== null; LT.bt = best?.t ?? -Infinity; LT.bp = best?.e?.path ?? null;
    return LT;
  };
  // ---- the rows at their places (L2 places them on screen; these are the drawing's world places until then), every
  // row ending at the tree's right edge, a gap before each tree after the first; rows of the layout before kept by key.
  const spaceName = s => s?.name || s?.folder?.slice(s.folder.lastIndexOf("/") + 1) || "space";
  const needOf = r => r.lvl0 * INDENT + 2 * ROW_PAD + CHEV_W + ICON + ICON_GAP + textW(r.name + (r.group ? ` \u00d7${num(r.group)}` : ""), NAME_SIZE) + KIND_W + BADGE_W;
  const seenKey = new Set(), list = FAST ? FAST.list : [];
  if (!FAST) for (const r of out) {
    if (seenKey.has(r.key)) continue;
    seenKey.add(r.key); r.lvl0 = r.depth;
    list.push(r);
  }
  // ((LAYOUT-2C) Each row's need kept with the layout (L.needs, by row): a death's layout takes its width from the rows it
  // keeps.)
  let need = 0;
  const needs = FAST ? FAST.needs : new Float64Array(list.length);
  if (FAST) need = FAST.need;
  else for (let i = 0; i < list.length; i++) { const v = needOf(list[i]); needs[i] = v; if (v > need) need = v; }
  const treeW = Math.min(TREE_MAX, Math.max(TREE_MIN, need)), TX = PRISM_W + CABLE_ROOM, RX = TX + treeW;
  const oldRow = sameSpace && B.row instanceof Map ? B.row : null;
  // ((T2b) rowOf patched with the index: the paths that left let go, the rows whose paths changed (their members array
  // isn't the one before) set again.)
  // ((SPEED-3) Only from the layout the index made last (ix.lay): a staged picture's layout let go (stage.js: begun again
  // after a relayout, the copy closed) has moved the index on, so the paths that left since B are more than this
  // layout's; rowOf afresh then.)
  const patchOf = Boolean(IX && oldRow && B.rowOf instanceof Map && IX.lay === B.lid);
  // ((LAYOUT-2C) A death's layout keeps the layout before's paths' rows less those that went (its rows are the same).)
  const rows = [], row = new Map(), rowOf = patchOf ? B.rowOf : new Map(), byPath = !BYPATH.on ? null : FAST ? new Map(B.byPath ?? []) : new Map();
  // ((LAYOUT-2C, SHOW-M7's merge note 1) A staged picture's or relayout's layout is made from the drawn one's rows as they
  // are (stage.js beforeOf: COW): a row this layout changes is copied first (own: the one place a layout writes a kept
  // row's fields), and a kept row whose only change is its life's clock (ticks, meter, goal, ends) keeps the drawn one's
  // until the commit (TIMES: row index and its four values, written by settleTimes when the picture is swapped in). Before,
  // every row of the drawn layout was copied for each staged layout (~60 fields, 2,863 rows at the real scene's most).)
  const cow = Boolean(B?.cow), mine = cow ? new Map() : null, times = cow ? [] : null;
  const own = r => { if (!cow || mine.has(r)) return r; const c = { ...r }; mine.set(c, r); COW.copied++; return c; };
  // ((SPEED-3) What rowOf changed since the layout before's (its state: B.lid): every path let go or set to another row,
  // so the files Inspector's rows follow it alone (files.js deltaRows); null when rowOf is made afresh.)
  const rlog = patchOf && B.lid !== undefined ? [] : null;
  if (patchOf) for (const p of gone) if (rowOf.delete(p) && rlog !== null) rlog.push(p);
  if (FAST && byPath) for (const p of gone) byPath.delete(p);
  // ((SHOW-M7, job 3) Row O's fields from emitted row D, its light LT, NAME, IS_OPEN and its place (X, Y, W): the row
  // literal's fields and order before SHOW-M7, written into O (a kept row, or a new object).)
  const rowFill = (o, d, lt, name, isOpen, x, y, w) => {
    // ((LAYOUT-2C) A kept row's id and words for its place as they were: the same key, place and places.)
    const same0 = o.key === d.key && o.id !== undefined, real = d.group || d.kind === "more" ? null : d.a;
    if (!same0) o.id = `row:${d.key}`;
    o.key = d.key; o.path = same0 && samePlaces && o.real === real && real !== null ? o.path : d.kind === "more" ? null : d.group ? null : PL.show(d.a); o.real = real; o.root = d.depth === 0 ? d.key : (d.tag === "/" ? "/" : d.tag);
    o.depth = d.depth; o.kind = d.kind; o.name = name; o.open = isOpen; o.canOpen = d.kind === "dir" && !d.busy; o.folded = d.folded; o.group = d.group; o.members = d.members;
    o.gray = lt.gray ?? d.gray; o.manual = d.manual; o.listed = d.listed; o.busy = d.busy; o.chain = d.chain; o.space = d.space; o.pinned = d.pinned; o.more = d.more ?? 0; o.closed = Boolean(d.closed);
    o.by = lt.by; o.color = lt.color; o.sensIn = lt.sensIn; o.did = lt.did; o.gone = lt.gone; o.sens = lt.sens; o.lib = lt.lib; o.ticks = lt.ticks; o.meter = lt.meter; o.goal = lt.goal; o.dead = lt.dead;
    o.held = lt.held; o.unlit = lt.unlit; o.last = lt.last; o.live = lt.live; o.ends = lt.ends; o.self = lt.self; o.bt = lt.bt; o.bp = lt.bp;
    o.bold = d.depth === 0; o.engine = Boolean(d.node?.engine); o.parent = d.parent; o.x = x; o.y = y; o.w = w; o.h = ROW_H;
    o.inp = { x, y: y + ROW_H / 2 }; o.out = { x: RX, y: y + ROW_H / 2 }; o.guideX = d.depth === 0 ? null : TX + (d.depth - 1) * INDENT + GUIDE_IN;
    return o;
  };
  // ((LAYOUT-2C) Row R's life's clock from emitted row D, as lightOf has it (its places' newest live touch): the fields a
  // death's layout writes into a row that keeps its light.)
  const rowTimes = (r, d) => {
    if (!d.node && !d.gnodes) return;
    let live = false, newest = -Infinity;
    if (d.node) { if (d.node.live) { live = true; newest = d.node.newest; } }
    else for (const n of d.gnodes) if (n.live) { live = true; if (n.newest > newest) newest = n.newest; }
    const left = live ? Math.min(life, life - (now - newest)) : 0;
    r.ticks = live ? Math.ceil(left / 1000) : 0; r.meter = live ? Math.min(1, left / life) : 0; r.goal = live ? Math.max(0, (left - 1000) / life) : 0;
    r.ends = live && !(d.pinned || d.space !== null) ? now + left : Infinity;
  };
  // ((LAYOUT-2C) The rows' span before they're written (their tops step by ROOT_GAP at each tree's root after the first, as
  // the loop below steps them), so the pillars' place and the rows' shift down to it are known first: a row a death's
  // layout keeps as it was is already where the shift put it.)
  let yLast = PILLAR_PAD;
  for (let i = 1; i < list.length; i++) if (list[i].depth === 0) yLast += ROOT_GAP;
  const top0 = PILLAR_PAD, bottom = list.length ? yLast + ROW_H : PILLAR_PAD + ROW_H;
  const mid = (top0 + bottom) / 2, ph = Math.max(PILLAR_MIN, bottom - top0 + 2 * PILLAR_PAD);
  let py = mid - ph / 2;
  // ((LAYOUT-2C3) Rows' light kept by their node's version: only with the quick index (its nodes' versions follow every
  // change of what a row's light reads: a touch, a record on or off, a sensitive one; a search's, a hold's or the whole
  // space's inputs never come with it; its members' memo holds only while the version does), for a node's own row (not a
  // group's, not a remembered one).)
  const keepLight = LIGHTKEEP.on && ix !== null && !whole && lit === null;
  const shift = py < 0 ? -py : 0, timed = FAST || cow || keepLight ? new Set() : null;
  // ((LAYOUT-2C) Staged: row R's clock (from emitted row D, or light LT) kept for the commit as row I's, when it moved.)
  const timesLater = (i, r, d, lt) => {
    let tk, mt, gl, en;
    if (lt) { tk = lt.ticks; mt = lt.meter; gl = lt.goal; en = lt.ends; }
    else {
      if (!d.node && !d.gnodes) return;
      let live = false, newest = -Infinity;
      if (d.node) { if (d.node.live) { live = true; newest = d.node.newest; } }
      else for (const n of d.gnodes) if (n.live) { live = true; if (n.newest > newest) newest = n.newest; }
      const left = live ? Math.min(life, life - (now - newest)) : 0;
      tk = live ? Math.ceil(left / 1000) : 0; mt = live ? Math.min(1, left / life) : 0; gl = live ? Math.max(0, (left - 1000) / life) : 0;
      en = live && !(d.pinned || d.space !== null) ? now + left : Infinity;
    }
    if (r.ticks !== tk || r.meter !== mt || r.goal !== gl || r.ends !== en) times.push(i, tk, mt, gl, en);
  };
  // ((LAYOUT-2C) Whether kept row O is what rowFill would make it from D, LT, NAME, IS_OPEN, X, Y, W but for its clock:
  // every field it writes, the rows' shift down to the pillars counted.)
  const sameButTimes = (o, d, lt, name, isOpen, x, y, w) => {
    const yy = y + shift, mid = y + ROW_H / 2 + shift;
    return o.key === d.key && o.real === (d.group || d.kind === "more" ? null : d.a) && (samePlaces || o.path === (d.kind === "more" ? null : d.group ? null : PL.show(d.a)))
      && o.root === (d.depth === 0 ? d.key : (d.tag === "/" ? "/" : d.tag)) && o.depth === d.depth && o.kind === d.kind && o.name === name && o.open === isOpen
      && o.canOpen === (d.kind === "dir" && !d.busy) && o.folded === d.folded && o.group === d.group && o.members === d.members && o.gray === (lt.gray ?? d.gray)
      && o.manual === d.manual && o.listed === d.listed && o.busy === d.busy && o.chain === d.chain && o.space === d.space && o.pinned === d.pinned
      && o.more === (d.more ?? 0) && o.closed === Boolean(d.closed) && o.by === lt.by && o.color === lt.color && o.sensIn === lt.sensIn && o.did === lt.did
      && o.gone === lt.gone && o.sens === lt.sens && o.lib === lt.lib && o.dead === lt.dead && o.held === lt.held && o.unlit === lt.unlit && o.last === lt.last
      && o.live === lt.live && o.bt === lt.bt && o.bp === lt.bp && o.bold === (d.depth === 0) && o.engine === Boolean(d.node?.engine) && o.parent === d.parent && o.x === x && o.y === yy && o.w === w
      && o.h === ROW_H && o.guideX === (d.depth === 0 ? null : TX + (d.depth - 1) * INDENT + GUIDE_IN) && o.inp?.x === x && o.inp.y === mid && o.out?.x === RX && o.out.y === mid;
  };
  // ((LAYOUT-2C3) Whether kept row O is what rowFill would make it from D, NAME, IS_OPEN, X, Y, W but for its light and its
  // clock: sameButTimes' fields less the light's (LIGHTKEEP: the light the same by its node's version, which its members'
  // array stands for, and colour).)
  const sameButLight = (o, d, name, isOpen, x, y, w) => {
    const yy = y + shift, mid = y + ROW_H / 2 + shift;
    return o.key === d.key && o.real === d.a && (samePlaces || o.path === PL.show(d.a))
      && o.root === (d.depth === 0 ? d.key : (d.tag === "/" ? "/" : d.tag)) && o.depth === d.depth && o.kind === d.kind && o.name === name && o.open === isOpen
      && o.canOpen === (d.kind === "dir" && !d.busy) && o.folded === d.folded && o.group === d.group && o.members === d.members && o.gray === false
      && o.manual === d.manual && o.listed === d.listed && o.busy === d.busy && o.chain === d.chain && o.space === d.space && o.pinned === d.pinned
      && o.more === (d.more ?? 0) && o.closed === Boolean(d.closed) && o.dead === false && o.bold === (d.depth === 0) && o.engine === Boolean(d.node?.engine)
      && o.parent === d.parent && o.x === x && o.y === yy && o.w === w && o.h === ROW_H && o.guideX === (d.depth === 0 ? null : TX + (d.depth - 1) * INDENT + GUIDE_IN)
      && o.inp?.x === x && o.inp.y === mid && o.out?.x === RX && o.out.y === mid;
  };
  let y = PILLAR_PAD, reused = 0;
  list.forEach((d, i) => {
    if (d.depth === 0 && i > 0) y += ROOT_GAP;
    const x = TX + d.depth * INDENT, w = RX - x;
    const isOpen = d.kind === "dir" ? (d.group ? Boolean(d.open2) : !d.busy && !d.closed && list[i + 1]?.parent === d.key) : undefined;
    // ((LAYOUT-2C) A death's layout: a kept row that isn't an ancestor of a dead one, at its place, open as before: its life's
    // clock alone (its light, paths and words are as they were).)
    if (FAST && !FAST.aff.has(d)) {
      const r0 = oldRow.get(d.key);
      if (r0 !== undefined && !r0.self && r0.key === d.key && r0.open === isOpen && r0.x === x && r0.y === y + shift && r0.w === w && r0.members === d.members) {
        if (cow) timesLater(rows.length, r0, d, null); else rowTimes(r0, d);
        DEATHS.rows++; timed.add(r0);
        reused++; rows.push(r0); row.set(r0.key, r0);
        return;
      }
    }
    // ((LAYOUT-2C3) A kept row whose light its node's version keeps (LIGHTKEEP): its clock alone, as a death's layout keeps one.)
    // ((LAYOUT-2C4, the review of LAYOUT-2C3's issue 1) Not a folder closed by hand: its members are its kept list (keptOf),
    // copied only when a record below it comes on, goes off or changes its kind, so the same array doesn't say its node's
    // version held (a write below newer than a read kept its read icon, an alert below it its process's colour, not red).)
    // ((LAYOUT-2C5, the review of LAYOUT-2C4's issue 3) Said outright: only a row whose members are membersNow's memo of its
    // node (the array of the layout before while the node's version holds), which leaves out a folder closed by hand and a
    // busy fold alike (both keptOf's list; a busy one stayed out only because each layout makes it a new busy record).)
    if (keepLight && d.node && !d.gnodes && d.kind !== "more" && d.members === d.node.mem0 && oldRow !== null) {
      const r0 = oldRow.get(d.key);
      if (r0 !== undefined && !r0.self && r0.by != null && colors.get(r0.by) === r0.color && (mine === null || !mine.has(r0))) {
        // (What an entry changed in place without a new version could move (its last toucher's row at the same time, its
        // library mark): looked at as lightOf does.)
        const be = d.node.best?.e ?? null, wl = whoLastOf(be);
        const name0 = d.space !== null && !d.name ? spaceName(spaces.find(s => (s.id ?? s.key) === d.space)) : d.name;
        if (wl !== null && wl[0] === r0.by && r0.lib === ((r0.kind === "file" || Boolean(d.node.best?.fo)) && !r0.sens && (be?.library === true || be?.device === true)) && sameButLight(r0, d, name0, isOpen, x, y, w)) {
          if (cow) timesLater(rows.length, r0, d, null); else rowTimes(r0, d);
          LIGHTKEEP.n++; timed.add(r0);
          reused++; rows.push(r0); row.set(r0.key, r0);
          if (!(patchOf && r0.members === d.members)) { if (rlog === null) for (const p of r0.members) rowOf.set(p, r0.key); else for (const p of r0.members) if (rowOf.get(p) !== r0.key) { rowOf.set(p, r0.key); rlog.push(p); } }
          if (byPath && d.node) for (const it of d.node.items) byPath.set(it.e.path, r0);
          return;
        }
      }
    }
    // ((SHOW-M3) The light's fields written out, not spread into the row's 60-odd: an object built so went slow (V8's
    // dictionary properties), and copying it into the row before was most of a layout's ~25 ms for Settings › Show › Busy
    // folders open's ~2,900 rows. The same fields and values: the light's `gray` wins over the row's, as the spread did.)
    const lt = lightOf(d);
    // ((SHOW-M7, job 3: Busy folders open's steady frames) A row kept from the layout before gets its fields written in
    // place (rowFill, the same fields and values as the row literal it was copied from): no 60-field object a row and a
    // layout (a death's layout came about once a frame with ~2,900 rows, and the garbage collector took 22% of the steady
    // frames' profile). A new row is made with the same fields in the same order.)
    const name = d.space !== null && !d.name ? spaceName(spaces.find(s => (s.id ?? s.key) === d.space)) : d.name;
    let r = oldRow?.get(d.key);
    const sameM = patchOf && r !== undefined && r.members === d.members;
    // ((SPEED-3) A folder shown as one row whose kept list was patched this layout, the row before showing that list as it
    // was: rowOf takes the paths that came on below it (those that went off left with `gone`).)
    const kn = patchOf && !sameM && r !== undefined && d.node?.mb === d.members && d.node.mw === mw && r.members === d.node.mf ? d.node : null;
    if (r !== undefined && r.key === d.key) {
      // ((LAYOUT-2C) Staged: a kept row the same but for its clock keeps the drawn one's fields until the commit.)
      if (cow && !mine.has(r) && sameButTimes(r, d, lt, name, isOpen, x, y, w)) {
        timesLater(rows.length, r, null, lt); timed.add(r);
        reused++; rows.push(r); row.set(r.key, r);
        if (!sameM) { if (rlog === null) for (const p of r.members) rowOf.set(p, r.key); else for (const p of r.members) if (rowOf.get(p) !== r.key) { rowOf.set(p, r.key); rlog.push(p); } }
        if (byPath && d.node) for (const it of d.node.items) byPath.set(it.e.path, r);
        return;
      }
      r = own(r);
      if (r.w !== w || r.name !== name || r.folded !== d.folded || r.group !== d.group) r.cut = undefined;
      rowFill(r, d, lt, name, isOpen, x, y, w);
      reused++;
    } else r = rowFill({}, d, lt, name, isOpen, x, y, w);
    rows.push(r);
    row.set(r.key, r);
    if (kn !== null) { for (const p of kn.ma) if (rowOf.get(p) !== r.key) { rowOf.set(p, r.key); if (rlog !== null) rlog.push(p); } }
    else if (!sameM) { if (rlog === null) for (const p of r.members) rowOf.set(p, r.key); else for (const p of r.members) if (rowOf.get(p) !== r.key) { rowOf.set(p, r.key); rlog.push(p); } }
    if (byPath && d.node) for (const it of d.node.items) byPath.set(it.e.path, r);
  });
  // ((SHOW-M) Compared in a plain loop: an arrow naming B put the layout before in this call's closures' context, so every
  // layout kept the one before it alive through L.where (and that one its own): with Settings › Show › Busy folders open, a
  // 1,200-row layout chained every picture, +2.3 MB a picture in node until nothing was left.)
  // ((CRASH3) No closure here reads B: in node's V8 one closure that reads a variable keeps it for every closure of the
  // function (one shared context), so L.where and L.clearKept kept the layout before, which kept its own, a chain of
  // every layout of the copy (+1.1 MB a picture on the owner's real pictures). QuickJS keeps only what each closure reads,
  // so Herdr never had the chain; the soak's heap checks run in node.)
  let kept = Boolean(oldRow) && reused === rows.length && B.rows.length === rows.length;
  // ((LAYOUT-2C) A staged layout's copy of a drawn row counts as that row: the layout is kept as it was laid out in turn.)
  for (let i = 0; kept && i < rows.length; i++) if (B.rows[i] !== rows[i] && (mine === null || mine.get(rows[i]) !== B.rows[i])) kept = false;
  const how = !oldRow || !reused ? "fresh" : kept ? "kept" : "patched";
  // (Kept: the layout before's rows, the same array (TP's kept layout).)
  const rowsL = kept && !cow ? B.rows : rows;
  // ---- the pillars, spanning the rows (at least PILLAR_MIN tall, round the rows' middle: py above).
  if (py < 0) { for (const r of rows) if (timed === null || !timed.has(r)) { r.y += shift; r.inp.y += shift; r.out.y += shift; } py = 0; }
  const prism = { x: 0, y: py, w: PRISM_W, h: ph, inp: { x: 0, y: py + ph / 2 } };
  const px = RX + SPARK_ROOM, pillar = { x: px, y: py, w: PILLAR_W, h: ph, out: { x: px + PILLAR_W, y: py + ph / 2 } };
  const H0 = Math.max(py + ph, (rows.length ? rows[rows.length - 1].y + ROW_H : 0) + PILLAR_PAD);
  // (A path's row: its own, else the deepest row on its way (its folder's), else its tree's root.)
  const where = p => {
    if (p == null) return null;
    const k = rowOf.get(p);
    if (k !== undefined) return row.get(k) ?? null;
    for (let a = PL.abs(p); ; a = upA(a)) { const r = row.get(PL.key(a)); if (r) return r; if (a === "/") return null; }
  };
  // ((MOD-2C6b, REV-MOD-2C6's Low 1) The kept quick index (ix0, below) takes the paths lit since the layout before (O.relit:
  // read once, by whichever layout comes next) while its change log can still be followed (this picture its own or the
  // next), so the quick layout that resumes it looks at them again: a chip's lens on and off within one picture left a
  // row's ticks and meter counting from its touch until its heap end.)
  const keep0 = ix === null && LENSIX.on && samePlaces && KI !== null && LENS !== null && V?.lensOnly === true && !whole ? KI : null;
  if (keep0 !== null) { const k = keep0.ix, lg = o.log ?? null; if (lg !== null && !lg.dup && k.lid === lg.ix && (lg.n === k.ln || lg.n === k.ln + 1)) { if (o.relit instanceof Set) for (const p of o.relit) (k.relit ??= new Set()).add(p); } else k.relit = null; }
  const L = {
    mode: "tree", rows: rowsL, row, rowOf, byPath, prism, pillar, tree: { x: TX, w: treeW, right: RX },
    root: row.get("/") ?? null, spaces: spaces.map(s => ({ id: s.id, name: s.name, key: s.key, folder: s.folder, joined: s.joined, row: row.get(s.key) ?? null })),
    w: px + PILLAR_W, h: H0, cards: [], fields: [], boxes: [], oboxes: [], circles: [], trails: [], order: rowsL,
    more: [], frame: null, band: null, strip: null, tied: false, byTouch: [], auto: new Set(), seq: pic?.seq, at: pic?.at, missing: false,
    where, tries: T, fade: o.fade, now, group, how, kept: mem, busyKeys, spaceId, rowlife: life / 1000, floor: LF.floor, foldto, places: PL, nodes, gen, absOf: ABS, ix,
    // ((LAYOUT-2C2) A whole-path layout's kept quick index (the layout before's, or the one it kept), for the next quick
    // layout of the same places: untouched here (its own node tree is another map).) ((LAYOUT-2C3, the review of
    // LAYOUT-2C2's issue 3: memory is tight) A chip's lens's alone (rows held under the pointer meanwhile too), not a search,
    // a tracked terminal, a comet count or the whole space, which can stay on for a session.)
    ix0: keep0,
    // ((SPEED-3) Its rowOf's state (lid: one per layout) and what changed in it from the layout before's (rowLog: from that
    // state, the paths, the Map they're in), for files.js deltaRows.)
    lid: ++LAYOUT_N, rowLog: rlog === null ? null : { from: B.lid, paths: rlog, map: rowOf },
    // ((LAYOUT-2C) What a death's layout after it starts from: its emitted rows (ds, one a row), their needs, the plans'
    // inputs, whether a key came twice, the processes' colours.)
    // ((LAYOUT-2C2, the review of LAYOUT-2C's issue 6) Kept only while Busy folders open is on, the only time a death's layout
    // reads them: ~21 fields a row (~1.4 MB a layout in QuickJS at the real scene's 3,414 rows), freed with each layout
    // before LAYOUT-2C.)
    ds: busyOpen ? list : null, needs: busyOpen ? needs : null, sig, dup: out.length !== list.length, colors: busyOpen ? colors : null,
    // ((LAYOUT-2C) Staged from the drawn rows: the clocks its kept rows take at the commit (settleTimes), or null.)
    times: times && times.length ? times : null,
    // (H2's 🧹: the tree's gray rows forgotten; the next layout shows none.)
    clearKept: () => { mem.clear(); },
    // ((SHOW-M5) The chips' lens this layout saw its entries through (null: everything shows), and the processes bright under
    // it (null without one).)
    lens: LENS, bright,
    // ((ALERT-2Cc) The paths drawn as alerts (isSens), and each one's touch that makes it one, that touch's light and the
    // entry's newest touch ([t, light, newest]: life.js redNextOf, when the first stops; the tree is laid out again then).)
    alarms, alarmL, alarmK,
    // ((MOD-2C4, item 7) The closes by hand another program's touch gave way to: main.js forgets them in the shared state.)
    reopened,
    // ((MOD-2C4d, the review's issue 14) The groups reopened (REOPENED) whose row no longer lives: main.js lets them go, so
    // each folds into its group row on its own again.)
    letGo: reopenedKeys.length ? reopenedKeys.filter(k => !row.get(k)?.live) : NO_KEYS,
  };
  // ((SPEED-3) The layout the index made last: the next one patches rowOf only from it. The kept lists no row used this
  // time let go (a folder no longer folded: made afresh if it folds again).)
  if (ix) { ix.lay = L.lid; for (const n of ix.kept) if (n.mu !== mw) { n.mb = n.mi = n.mk = n.mf = n.ma = undefined; ix.kept.delete(n); } }
  // ((CRASH4) Whole: what's carried may be taken by the next layout.)
  nodes.busy = false;
  return L;
}
// ((SHOW-M6) The kinds' bits for the memory's rows (memShows): read 1, write 2, new 4, deleted 8; entry E's: its who rows'
// kinds (each kind's time, else its own), its deletion.
const KM_BIT = Object.freeze({ read: 1, write: 2, new: 4, gone: 8 });
function kindMask(e) {
  if (!e || typeof e !== "object") return 0;
  let m = 0;
  for (const w of Array.isArray(e.who) ? e.who : []) {
    if (!Array.isArray(w)) continue;
    const o = timesOf(w);
    if (o !== null) { for (const k in o) m |= KM_BIT[k === "details" ? "read" : k] ?? 0; } else m |= KM_BIT[w[1]] ?? 0;
  }
  if (!m && typeof e.did === "string") m |= KM_BIT[e.did] ?? 0;
  if (e.gone) m |= KM_BIT.gone;
  return m;
}
// ((SHOW-M3) Row F's fields into the row before, R (as Object.assign did, field by field: its generic copy was half of a
// layout of ~2,900 rows, Settings › Show › Busy folders open's).
function rowInto(r, f) {
  r.id = f.id; r.key = f.key; r.path = f.path; r.real = f.real; r.root = f.root; r.depth = f.depth; r.kind = f.kind; r.name = f.name;
  r.open = f.open; r.canOpen = f.canOpen; r.folded = f.folded; r.group = f.group; r.members = f.members; r.gray = f.gray; r.manual = f.manual; r.listed = f.listed;
  r.busy = f.busy; r.chain = f.chain; r.space = f.space; r.pinned = f.pinned; r.more = f.more; r.closed = f.closed; r.by = f.by; r.color = f.color;
  r.sensIn = f.sensIn; r.did = f.did; r.gone = f.gone; r.sens = f.sens; r.lib = f.lib; r.ticks = f.ticks; r.meter = f.meter; r.goal = f.goal;
  r.dead = f.dead; r.held = f.held; r.unlit = f.unlit; r.last = f.last; r.live = f.live; r.ends = f.ends; r.self = f.self; r.bold = f.bold; r.engine = f.engine;
  r.parent = f.parent; r.x = f.x; r.y = f.y; r.w = f.w; r.h = f.h; r.inp = f.inp; r.out = f.out; r.guideX = f.guideX;
}
// ((SPEED-3) A folder shown as one row (busy, or closed by hand): its paths (mb, each one's place in it: mi) and how many of
// each kind (mk), kept on its node by index IX from the layout that first needs them (made from its subtree once), then
// patched as records come on, go off or change kind below it (keptPatch: a copy of the list the first time a layout
// changes it (mf: the one before, ma: the paths that came), so the drawn rows keep theirs); MW: the layout's stamp (mu:
// last used). A record's kind as kindsUnder counts it: kindOf.)
// ((FIX-2Cw, item 7) The own kind its who rows say (lens.js ownKind).)
const kindOf = e => e.gone ? "gone" : ownKind(e) ?? "read";
function keptOf(ix, n, mw) {
  n.mu = mw;
  if (n.mb !== undefined) return n;
  const mb = [], mi = new Map(), mk = {};
  const walk = c => { for (const x of c.items) { const p = x.e.path, k = kindOf(x.e); mi.set(p, mb.length); mb.push(p); x.kd = k; mk[k] = (mk[k] ?? 0) + 1; } for (const k of c.kids) walk(k); };
  walk(n);
  Object.assign(n, { mb, mi, mk, mw: -1, mf: null, ma: null });
  ix.kept.add(n);
  return n;
}
function keptPatch(a, x, k1, w0) {
  if (a.mw !== w0) { a.mf = a.mb; a.mb = a.mb.slice(); a.ma = []; a.mw = w0; }
  const p = x.e.path, mk = a.mk;
  if (x.on0 && !x.on) {
    const i = a.mi.get(p);
    if (i !== undefined) { const last = a.mb.pop(); if (last !== p) { a.mb[i] = last; a.mi.set(last, i); } a.mi.delete(p); }
    mk[x.kd] = (mk[x.kd] ?? 0) - 1;
  } else if (!x.on0 && x.on) { a.mi.set(p, a.mb.length); a.mb.push(p); a.ma.push(p); mk[k1] = (mk[k1] ?? 0) + 1; }
  else if (x.on && x.kd !== k1) { mk[x.kd] = (mk[x.kd] ?? 0) - 1; mk[k1] = (mk[k1] ?? 0) + 1; }
}
// (Its kinds as a busy row has them: KIND_RANK's order, then by name, those done at all.)
function keptKinds(mk) {
  const out = {};
  for (const w of Object.keys(mk).filter(k => mk[k] > 0).sort((a, b) => (KIND_RANK[a] ?? 9) - (KIND_RANK[b] ?? 9) || byText(a, b))) out[w] = mk[w];
  return out;
}
// ((SPEED-2b) A heap of [end, record] on O (hk, hv): the earliest first.)
function heapPush(o, k, v) {
  const K = o.hk, V = o.hv;
  let i = K.length;
  K.push(k); V.push(v);
  while (i > 0) { const up = (i - 1) >> 1; if (K[up] <= k) break; K[i] = K[up]; V[i] = V[up]; i = up; }
  K[i] = k; V[i] = v;
}
function heapPop(o) {
  const K = o.hk, V = o.hv, r = V[0], k = K.pop(), v = V.pop(), n = K.length;
  if (n > 0) {
    let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; }
    K[i] = k; V[i] = v;
  }
  return r;
}
// (Element I sifted down to its place.)
function heapDown(o, i) {
  const K = o.hk, V = o.hv, n = K.length, k = K[i], v = V[i];
  for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; }
  K[i] = k; V[i] = v;
}
// Who touched entry E last: its `who` entry [id, kind, count, at] with the latest at.
function whoLastOf(e) {
  let b = null;
  for (const w of e?.who ?? []) if (Array.isArray(w) && (!b || (Number(w[3]) || 0) > (Number(b[3]) || 0))) b = w;
  return b;
}
