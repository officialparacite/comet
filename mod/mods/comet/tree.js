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
//   folder holding a sensitive file, one opened by hand or by openBusy (O.busyOpen).
// - Programs' own files (view.js ownFiles, the `own` Try switch: V.folded) are no rows: they're the +N on their
//   process's Inspector row. A sensitive file is never folded.
// - Group numbered folders (o.group, the `group` Try switch, on when absent): sibling folders whose names are the same
//   once digit runs are replaced, 3 or more alive, share one row "prefix-…" ×N; ((FP) a click opens it as a folder's:
//   O.open by the group's key, closed when absent). Digit runs of 9 or more in a shown name read "…".
// Rows (contract "Between the parts", T2 -> L2, F2, H2): {id, key, path (display: "~/…", "$TMPDIR/…", "/…"), real (the
// absolute folder or file), name (full), depth, parent, kind, live, gray, manual, listed, busy, chain, space, pinned,
// ends (ms: when it dies; Infinity: it doesn't)} with today's places and lights for the drawing; surviving rows keep their
// objects and ids from the layout before (L.how: fresh, kept, patched).
import { tries } from "./comets.js";
import { procColor } from "./hues.js";
import { U, RED, textW } from "./look.js";

// ---- the Map choice (Settings › Map and the Look menu): shared comet.map, "tree" (absent or anything else) | "boxes".
export const MAP = "comet.map";
export const MAP_CHOICES = ["tree", "boxes"];
export const mapOf = v => v === "boxes" ? "boxes" : "tree";
// The `group` switch in shared comet.try: on when absent.
export const groupOf = t => !(t && typeof t === "object" && t.group === false);
// ---- (T2) the round 2 settings the tree reads (shared; C2's settings window writes them).
export const ROWLIFE = "comet.rowlife", FOLDTO = "comet.foldto", SAFETY = "comet.safety";
export const ROWLIFE_S = 10, FOLDTO_CHOICES = ["top", 1, 2, 3], FOLDTO_DEFAULT = 1;
// A row life in seconds (1 to 3600; anything else the default); fold back's levels (0 for "the top"); the safety limit.
export const rowLifeOf = v => Number.isFinite(v) && v >= 1 && v <= 3600 ? v : ROWLIFE_S;
export const foldToOf = v => v === "top" ? 0 : [1, 2, 3].includes(v) ? v : FOLDTO_DEFAULT;
export const safetyOf = v => v !== false;
// Busy folders: fold over BUSY_AT live rows, open again under BUSY_OPEN (no flicker at the threshold).
export const BUSY_AT = 40, BUSY_OPEN = 30;
// How many rows the fold-back memory keeps at most (the oldest go first).
export const KEPT_MAX = 4000;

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
export const shortDigits = name => String(name ?? "").replace(/\d{9,}/g, "\u2026").replace(/\u2026([-_.]\u2026)+/g, "\u2026");
// A folder name with its digit runs replaced: siblings with the same one are grouped.
export const patternOf = name => String(name ?? "").replace(/\d+/g, "#");
// The group row's name: the name up to its first digit run, then "-…" (rift-many-37885-… rift-many-…).
export const groupName = pat => `${String(pat).replace(/(#[-_.]?)+.*$/, "").replace(/[-_.]+$/, "")}-\u2026`;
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

/**
 * The layout L in tree mode for picture PIC (contract.md "Between the parts", T2's line).
 * O: layout()'s options (width, now, visible, tries, fade; nest is no more: live paths unfold to their file) and
 *    rowlife (s), foldto ("top" | 1 | 2 | 3), open (key -> true: opened by hand, false: closed by hand; a group's by its
 *    key), listed (key -> the engine's `ls` answer for a folder opened by hand: {entries: [{name, dir}]}), busyOpen (keys
 *    of busy folders opened in place: openBusy), group (numbered folders grouped; absent: on), cap (the safety limit's
 *    step 2: each folder's newest CAP rows, the rest one "+N more" row), before (the layout before: its rows kept by key,
 *    its fold-back memory and busy folders carried on).
 */
export function treeLayout(pic, o = {}) {
  const V = o.visible ?? null, now = o.now ?? pic?.at ?? 0, T = o.tries ?? tries(null);
  const life = rowLifeOf(o.rowlife) * 1000, foldto = foldToOf(o.foldto), group = o.group !== false;
  const mapIn = v => v instanceof Map ? v : new Map(Object.entries(v && typeof v === "object" ? v : {}));
  const open = mapIn(o.open), listed = mapIn(o.listed);
  const busyOpen = o.busyOpen instanceof Set ? o.busyOpen : new Set(Array.isArray(o.busyOpen) ? o.busyOpen : []);
  const cap = Number.isFinite(o.cap) && o.cap >= 1 ? Math.floor(o.cap) : Infinity;
  const PL = placesOf(pic), B = o.before?.mode === "tree" ? o.before : null;
  const spaceId = pic?.space?.id ?? null, sameSpace = B && B.spaceId === spaceId;
  // (The fold-back memory: every row a tree showed in its first levels (and under a folder opened by hand), key ->
  // {key, parent, name, kind, tree, lvl, a}; kept from layout to layout of one space, cleared by L.clearKept.)
  const mem = sameSpace && B.kept instanceof Map ? B.kept : new Map();
  const wasBusy = sameSpace && B.busyKeys instanceof Set ? B.busyKeys : new Set();
  const procs = (pic?.procs ?? []).filter(p => p && typeof p.id === "string"), byId = new Map(procs.map(p => [p.id, p]));
  const alerted = new Set((pic?.alerts ?? []).map(a => a?.path).filter(Boolean));
  const isSens = e => Boolean(e?.sensitive) || alerted.has(e?.path);
  const ownOut = V?.folded instanceof Set ? V.folded : new Set();
  const lit = V?.lit instanceof Set ? V.lit : null, held = V?.held instanceof Set ? V.held : new Set(), whole = Boolean(V?.gray);
  const lastOf = e => Number.isFinite(e?.last) ? e.last : typeof e?.gone === "number" ? e.gone : null;
  const placeFolded = e => (e.path.startsWith("~/") || e.path.startsWith("$TMPDIR/") || e.path.startsWith("/")) && Number.isFinite(e.count) && e.count > 0;

  // ---- the entries that show: alive (their last touch younger than the row life), H2's held ones, and with the whole
  // space (V.gray) every file and folder of the first space; own files left out, a search's unlit ones too (but whole).
  const items = [], F = PL.F;
  const inFirst = a => F !== null && under(a, F);
  const take = (e, mine) => {
    if (!e || typeof e.path !== "string" || !e.path) return;
    const sens = isSens(e), a = PL.abs(e.path);
    const folder = Boolean(e.folder && !e.folded);
    if (folder && !(whole && mine)) return;
    if (!sens && ownOut.has(e.path)) return;
    const t = lastOf(e), left = t === null || folder ? 0 : Math.min(life, life - (now - t));
    const live = left > 0, unlit = lit ? !lit.has(e.path) : false;
    if (unlit && !whole) return;
    const isHeld = !live && held.has(e.path);
    if (!live && !isHeld && !(whole && mine && inFirst(a))) return;
    const dir = folder || Boolean(e.folded) || placeFolded(e);
    items.push({ e, a, k: PL.key(a), live, left: live ? left : 0, sens, dir, held: isHeld, unlit, w: dir && !folder ? Math.max(1, Number(e.count) || 0) : 1 });
  };
  for (const e of pic?.files ?? []) take(e, true);
  for (const e of pic?.outside ?? []) take(e, false);

  // ---- the spaces: each joined while a live path is inside its folder, else standing alone (its own tree).
  const spaces = PL.spaces.map((s, i) => ({ ...s, key: PL.key(s.folder), first: i === 0, joined: s.folder === "/" }));
  for (const it of items) if (it.live) for (const s of spaces) if (!s.joined && under(it.a, s.folder)) s.joined = true;
  // (The folders never folded busy: /, each space's folder and its parents.)
  const keepOpen = new Set(["/"]);
  const upA = a => { const i = a.lastIndexOf("/"); return i <= 0 ? "/" : a.slice(0, i); };
  for (const s of spaces) for (let q = s.folder; q !== "/"; q = upA(q)) keepOpen.add(q);

  // ---- the node tree (absolute places): `/`'s, and each standing space's own (its folder its root).
  const nodes = new Map();
  const mk = (a, name, up) => {
    const n = { a, name, kids: [], up, items: [], dir: false, live: false, left: 0, count: 0, sens: false, best: null, kinds: null, allHeld: true, lit: false, space: null };
    nodes.set(a, n);
    if (up) { up.kids.push(n); up.dir = true; }
    return n;
  };
  const top = mk("/", "/", null);
  top.dir = true;
  for (const s of spaces) {
    if (s.folder === "/") { top.space = s; continue; }
    if (!s.joined) { const n = mk(s.folder, s.folder.slice(s.folder.lastIndexOf("/") + 1), null); n.dir = true; n.space = s; n.alone = true; }
  }
  const nodeAt = a => {
    let n = nodes.get(a);
    if (n) return n;
    const i = a.lastIndexOf("/");
    n = mk(a, a.slice(i + 1), nodeAt(upA(a)));
    for (const s of spaces) if (s.folder === a) { n.space = s; n.dir = true; }
    return n;
  };
  for (const s of spaces) if (s.joined && s.folder !== "/") nodeAt(s.folder);
  for (const it of items) { const n = nodeAt(it.a); n.items.push(it); if (it.dir) { n.dir = true; n.engine = !it.e.folder; } }

  // ---- each node's state, bottom up: alive, its life left (the longest below), its live files (an engine's folded
  // folder weighs its count), a sensitive file below, its newest entry (its light), all held, lit.
  const stat = n => {
    let live = false, left = 0, count = 0, sens = false, best = null, allHeld = n.items.length + n.kids.length > 0, isLit = !lit;
    const newer = e => !best || (lastOf(e) ?? 0) > (lastOf(best) ?? 0);
    for (const it of n.items) {
      if (it.live) { live = true; count += it.w; if (it.left > left) left = it.left; }
      if (it.sens) sens = true;
      if ((it.e.did || it.e.gone) && newer(it.e)) best = it.e;
      if (!it.held) allHeld = false;
      if (!it.unlit) isLit = true;
    }
    for (const k of n.kids) {
      stat(k);
      if (k.live) { live = true; count += k.count; if (k.left > left) left = k.left; }
      if (k.sens) sens = true;
      if (k.best && newer(k.best)) best = k.best;
      if (!k.allHeld) allHeld = false;
      if (k.lit) isLit = true;
    }
    Object.assign(n, { live, left, count, sens, best, allHeld, lit: isLit });
  };
  stat(top);
  for (const n of nodes.values()) if (n.alone) stat(n);
  const membersUnder = (n, out = []) => { for (const it of n.items) out.push(it.e.path); for (const k of n.kids) membersUnder(k, out); return out; };
  const kindsUnder = (n, out = {}) => {
    for (const it of n.items) if (it.live) { const k = it.e.gone ? "gone" : String(it.e.did ?? "read"); out[k] = (out[k] ?? 0) + it.w; }
    for (const k of n.kids) kindsUnder(k, out);
    return out;
  };

  // ---- the rows, top to bottom (the reference's flatten3): each tree from its root, chains as one row, groups, gray
  // rows from the memory, listed rows under folders opened by hand, busy folders folded (deepest first).
  const out = [], busyKeys = new Set();
  const memBy = new Map();
  for (const m of mem.values()) (memBy.get(m.parent) ?? memBy.set(m.parent, []).get(m.parent)).push(m);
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
  // The rows under row R after its live ones (SHOWN: their places): remembered ones not shown (gray), then, opened by
  // hand, its listing's entries not shown (listed).
  function under2(R, shown, tag, lvl, manual) {
    const seen = new Set(shown);
    const gray = (memBy.get(R.key) ?? []).filter(m => (manual || m.lvl <= foldto) && !(tag === "/" && insideAlone(m.a)) && !shown.some(a => overlaps(a, m.a)))
      .sort((a, b) => byText(lower(a.name), lower(b.name)));
    for (const m of gray) { if (seen.has(m.a)) continue; seen.add(m.a); stub(m, R, R.depth + 1, tag, lvl); }
    if (!manual) return;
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

  // Live node N's row under row P (null: a tree's root) at DEPTH, in tree TAG at level LVL, then its rows below.
  function emit(n, P, depth, tag, lvl) {
    let cur = n;
    const chain = [];
    const byHand = x => open.get(PL.key(x.a));
    if (n !== top && !n.space) {
      while (cur.dir && !cur.space && !cur.items.length && cur.kids.length === 1 && cur.kids[0].dir && byHand(cur) === undefined) { chain.push(PL.key(cur.a)); cur = cur.kids[0]; }
    }
    const key = PL.key(cur.a), hand = byHand(cur), sp = cur.space;
    if (chain.length) chain.push(key);
    const name = cur === top ? "/" : !cur.dir ? shortDigits(cur.name) : labelOf(P, cur.a);
    const r = desc({ key, a: cur.a, depth, parent: P?.key ?? null, name, kind: cur.dir ? "dir" : "file", node: cur, chain: chain.length ? chain : null,
      space: sp ? sp.id ?? sp.key : null, pinned: cur === top, manual: hand === true, tag, lvl, members: cur.items.map(it => it.e.path) });
    out.push(r);
    if (!cur.dir) return r;
    if (hand === false) { r.closed = true; r.members = membersUnder(cur); r.folded = cur.count; return r; }
    const kt = cur === top ? "/" : sp ? key : tag, kl = cur === top || sp ? 1 : lvl + 1, start = out.length;
    // (The live kids, numbered folders grouped (3 or more alive, none sensitive); a group's row holds everything in them.)
    let kids = cur.kids.slice().sort(order);
    const groups = [];
    if (group) {
      const sets = new Map();
      for (const k of kids) {
        if (!k.dir || k.space) continue;
        const pat = patternOf(k.name);
        if (pat !== k.name) (sets.get(pat) ?? sets.set(pat, []).get(pat)).push(k);
      }
      for (const [pat, list] of sets) {
        const ok = list.filter(k => !k.sens);
        if (ok.filter(k => k.live).length < 3) continue;
        const gk = `${key === "" ? "" : key === "/" ? "/" : `${key}/`}\u2063${pat}`;
        groups.push({ gk, pat, ok, name: groupName(pat), dir: true, a: `${cur.a === "/" ? "" : cur.a}/${pat}` });
        const drop = new Set(ok);
        kids = kids.filter(k => !drop.has(k));
      }
    }
    // (The safety limit's step 2: a folder's newest CAP rows, the sensitive ones and a space's, the rest one "+N more".)
    let more = null;
    if (kids.length + groups.length > cap && !busyOpen.has(key)) {
      const keep = new Set(kids.filter(k => k.sens || k.space));
      for (const k of kids.slice().sort((a, b) => (lastOf(b.best) ?? 0) - (lastOf(a.best) ?? 0))) { if (keep.size >= cap) break; keep.add(k); }
      const hid = kids.filter(k => !keep.has(k));
      if (hid.length) { more = hid; kids = kids.filter(k => keep.has(k)); }
    }
    const all = [...kids.filter(k => k.dir), ...groups, ...kids.filter(k => !k.dir)];
    for (const k of all) {
      if (k.gk) {
        const g = k, opened = open.get(g.gk) === true, m = [];
        for (const f of g.ok) membersUnder(f, m);
        const gr = desc({ key: g.gk, a: cur.a, depth: depth + 1, parent: key, name: g.name, kind: "dir", group: g.ok.length, members: opened ? [] : m, tag: kt, lvl: kl, gnodes: g.ok, open2: opened });
        out.push(gr);
        if (opened) for (const f of g.ok) emit(f, gr, depth + 2, kt, kl + 1);
        else gr.folded = g.ok.reduce((s, f) => s + f.count, 0);
        continue;
      }
      emit(k, r, depth + 1, kt, kl);
    }
    if (more) {
      const m = [];
      for (const k of more) membersUnder(k, m);
      out.push(desc({ key: key === "/" ? "/\u2064more" : key === "" ? "\u2064more" : `${key}/\u2064more`, a: `${cur.a}/\u2064more`, depth: depth + 1, parent: key, name: `+${more.length} more`, kind: "more", members: m, more: more.length, tag: kt, lvl: kl }));
    }
    // (Remembered rows not shown (gray), and opened by hand, its listing.)
    under2(r, kids.map(k => k.a).concat(groups.flatMap(g => g.ok.map(f => f.a))), kt, kl, hand === true);
    // (Busy: more than BUSY_AT live rows below (BUSY_OPEN once folded), its folders folded first; never /, a space's folder
    // or its parents, a folder holding a sensitive file, one opened by hand or in place.)
    if (!keepOpen.has(cur.a) && !cur.sens && hand !== true && !busyOpen.has(key)) {
      let liveRows = 0;
      for (let i = start; i < out.length; i++) if (!out[i].gray && !out[i].listed) liveRows++;
      if (liveRows > (wasBusy.has(key) ? BUSY_OPEN - 1 : BUSY_AT)) {
        out.length = start;
        r.busy = { count: cur.count, kinds: kindsUnder(cur), meter: Math.max(0, Math.min(1, cur.left / life)) };
        r.members = membersUnder(cur);
        r.folded = cur.count;
        busyKeys.add(key);
      }
    }
    return r;
  }
  // ---- the trees: `/`'s first (pinned), then each space standing alone.
  const root = emit(top, null, 0, "/", 0);
  for (const s of alone) { const n = nodes.get(s.folder); if (n) emit(n, null, 0, s.key, 0); }

  // ---- the memory: every live row shown in a tree's first 3 levels or under a folder opened by hand, the newest
  // words of a subtree winning (a row its folder showed before that overlaps it goes).
  const byKey = new Map();
  for (const r of out) if (!byKey.has(r.key)) byKey.set(r.key, r);
  for (const r of out) {
    if (r.parent === null || r.gray || r.listed || r.kind === "more" || r.group || !r.node?.live) continue;
    const P = byKey.get(r.parent);
    if (!P || P.group || !(r.lvl <= 3 || P.manual)) continue;
    const sib = memBy.get(P.key) ?? memBy.set(P.key, []).get(P.key);
    for (let i = sib.length - 1; i >= 0; i--) if (sib[i].key !== r.key && overlaps(sib[i].a, r.a)) { mem.delete(sib[i].key); sib.splice(i, 1); }
    const was = mem.get(r.key);
    if (was && was.parent !== P.key) { const ws = memBy.get(was.parent); if (ws) { const j = ws.indexOf(was); if (j >= 0) ws.splice(j, 1); } }
    const m = { key: r.key, parent: P.key, name: r.name, kind: r.kind === "dir" ? "dir" : "file", tree: r.tag, lvl: r.lvl, a: r.a };
    mem.delete(r.key); mem.set(r.key, m);
    const j = sib.findIndex(x => x.key === r.key);
    if (j >= 0) sib[j] = m; else sib.push(m);
  }
  while (mem.size > KEPT_MAX) mem.delete(mem.keys().next().value);

  // ---- each row's light: who touched it last, what was done, its life left (the meter), when it dies.
  const lightOf = r => {
    const ns = r.node ? [r.node] : r.gnodes ?? (r.kind === "more" ? [] : null);
    if (!ns) return { by: null, color: null, did: null, gone: null, sens: false, ticks: 0, meter: 0, goal: 0, dead: false, held: false, unlit: false, last: null, live: false, ends: Infinity };
    let live = false, left = 0, best = null, allHeld = ns.length > 0, isLit = !lit;
    for (const n of ns) {
      if (n.live) { live = true; if (n.left > left) left = n.left; }
      if (n.best && (!best || (lastOf(n.best) ?? 0) > (lastOf(best) ?? 0))) best = n.best;
      if (!n.allHeld) allHeld = false;
      if (n.lit) isLit = true;
    }
    const w = whoLastOf(best), pr = w ? byId.get(w[0]) : null, sens = r.kind === "file" && Boolean(r.node?.items.some(it => it.sens));
    const meter = live ? Math.min(1, left / life) : 0, always = r.pinned || r.space !== null;
    const off = !isLit && !sens;
    return { by: off ? null : pr?.id ?? null, color: off ? null : sens ? RED : pr ? procColor(pr) : null, did: off ? null : best?.did ?? null, gone: best?.gone ?? null, sens,
      ticks: live ? Math.ceil(left / 1000) : 0, meter, goal: live ? Math.max(0, (left - 1000) / life) : 0, dead: false, held: !live && allHeld, unlit: !isLit, last: lastOf(best),
      live, ends: live && !always ? now + left : Infinity };
  };
  // ---- the rows at their places (L2 places them on screen; these are the drawing's world places until then), every
  // row ending at the tree's right edge, a gap before each tree after the first; rows of the layout before kept by key.
  const spaceName = s => s?.name || s?.folder?.slice(s.folder.lastIndexOf("/") + 1) || "space";
  const needOf = r => r.lvl0 * INDENT + 2 * ROW_PAD + CHEV_W + ICON + ICON_GAP + textW(r.name + (r.group ? ` \u00d7${r.group}` : ""), NAME_SIZE) + KIND_W + BADGE_W;
  const seenKey = new Set(), list = [];
  for (const r of out) { if (seenKey.has(r.key)) continue; seenKey.add(r.key); r.lvl0 = r.depth; list.push(r); }
  let need = 0;
  for (const r of list) need = Math.max(need, needOf(r));
  const treeW = Math.min(TREE_MAX, Math.max(TREE_MIN, need)), TX = PRISM_W + CABLE_ROOM, RX = TX + treeW;
  const oldRow = sameSpace && B.row instanceof Map ? B.row : null;
  const rows = [], row = new Map(), rowOf = new Map(), byPath = new Map();
  let y = PILLAR_PAD, reused = 0;
  list.forEach((d, i) => {
    if (d.depth === 0 && i > 0) y += ROOT_GAP;
    const x = TX + d.depth * INDENT, w = RX - x;
    const isOpen = d.kind === "dir" ? (d.group ? Boolean(d.open2) : !d.busy && !d.closed && list[i + 1]?.parent === d.key) : undefined;
    const f = {
      id: `row:${d.key}`, key: d.key, path: d.kind === "more" ? null : d.group ? null : PL.show(d.a), real: d.group || d.kind === "more" ? null : d.a, root: d.depth === 0 ? d.key : (d.tag === "/" ? "/" : d.tag),
      depth: d.depth, kind: d.kind, name: d.name, open: isOpen, canOpen: d.kind === "dir" && !d.busy, folded: d.folded, group: d.group, members: d.members,
      gray: d.gray, manual: d.manual, listed: d.listed, busy: d.busy, chain: d.chain, space: d.space, pinned: d.pinned, more: d.more ?? 0, closed: Boolean(d.closed),
      ...lightOf(d), bold: d.depth === 0, engine: Boolean(d.node?.engine), parent: d.parent, x, y, w, h: ROW_H,
      inp: { x, y: y + ROW_H / 2 }, out: { x: RX, y: y + ROW_H / 2 }, guideX: d.depth === 0 ? null : TX + (d.depth - 1) * INDENT + GUIDE_IN,
    };
    if (d.space !== null && !f.name) f.name = spaceName(spaces.find(s => (s.id ?? s.key) === d.space));
    let r = oldRow?.get(d.key);
    if (r && r.id === f.id) {
      if (r.w !== f.w || r.name !== f.name || r.folded !== f.folded || r.group !== f.group) r.cut = undefined;
      Object.assign(r, f); r.inp = f.inp; r.out = f.out;
      reused++;
    } else r = f;
    rows.push(r);
    row.set(r.key, r);
    for (const p of r.members) rowOf.set(p, r.key);
    if (d.node) for (const it of d.node.items) byPath.set(it.e.path, r);
  });
  const kept = oldRow && reused === rows.length && B.rows.length === rows.length && rows.every((r, i) => B.rows[i] === r);
  const how = !oldRow || !reused ? "fresh" : kept ? "kept" : "patched";
  // (Kept: the layout before's rows, the same array (TP's kept layout).)
  const rowsL = kept ? B.rows : rows;
  const top0 = rows.length ? rows[0].y : PILLAR_PAD, bottom = rows.length ? rows[rows.length - 1].y + ROW_H : PILLAR_PAD + ROW_H;
  // ---- the pillars, spanning the rows (at least PILLAR_MIN tall, round the rows' middle).
  const mid = (top0 + bottom) / 2, ph = Math.max(PILLAR_MIN, bottom - top0 + 2 * PILLAR_PAD);
  let py = mid - ph / 2;
  if (py < 0) { const d = -py; for (const r of rows) { r.y += d; r.inp.y += d; r.out.y += d; } py = 0; }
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
  const L = {
    mode: "tree", rows: rowsL, row, rowOf, byPath, prism, pillar, tree: { x: TX, w: treeW, right: RX },
    root: row.get("/") ?? null, spaces: spaces.map(s => ({ id: s.id, name: s.name, key: s.key, folder: s.folder, joined: s.joined, row: row.get(s.key) ?? null })),
    w: px + PILLAR_W, h: H0, cards: [], fields: [], boxes: [], oboxes: [], circles: [], trails: [], order: rowsL,
    more: [], frame: null, band: null, strip: null, tied: false, byTouch: [], auto: new Set(), seq: pic?.seq, at: pic?.at, missing: false,
    where, tries: T, fade: o.fade, now, group, how, kept: mem, busyKeys, spaceId, rowlife: life / 1000, foldto, places: PL,
    // (H2's 🧹: the tree's gray rows forgotten; the next layout shows none.)
    clearKept: () => { mem.clear(); },
  };
  return L;
}
// Who touched entry E last: its `who` entry [id, kind, count, at] with the latest at.
function whoLastOf(e) {
  let b = null;
  for (const w of e?.who ?? []) if (Array.isArray(w) && (!b || (Number(w[3]) || 0) > (Number(b[3]) || 0))) b = w;
  return b;
}
