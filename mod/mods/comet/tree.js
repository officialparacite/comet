// The tree map (contract.md, Dec 11 2026: the flow redesign, "Map: tree"): the layout L in tree mode, worked out once
// per picture as layout.js's is (never in render: DESIGN.md §8). Plain math, no Herdr calls, so node runs it as it is
// (tests/mod/tree.mjs) and Herdr's engine times it (the probe). Its rules are the reference renders'
// (~/.local/state/comet-dev/manim/real_view.py tree()), in comet's sizes:
// - One row per folder or file, like `tree` or an editor's file tree: children below their folder, one step in,
//   folders first, then files, by name (code unit order: Herdr's engine has no localeCompare that works as node's).
// - Roots, top to bottom: the space's folder (named as the space), then ~/, $TMPDIR/, / (each only while something
//   under it shows), a small gap between roots.
// - The nesting (o.nest): rows down to that depth below each root; what's deeper shows on the deepest folder shown
//   (its +N). A folder's chevron opens or closes it (o.open: key -> true | false, kept per space by the monitor). The
//   engine's folded folders (.git, target, big ones) stay one row with their count. A sensitive file is never
//   folded: its row and its folders always show.
// - Programs' own files (view.js ownFiles, the `own` Try switch: V.folded) are no rows: they're the +N on their
//   process's Inspector row, as in the boxes map.
// - Group numbered folders (o.group, the `group` Try switch, on when absent): sibling folders whose names are the
//   same once digit runs are replaced, 3 or more alive, share one row "prefix-…" ×N, its +N what's inside them.
//   ((FP) A click opens a group row as a folder's (o.open by the group's key; closed when absent): its folders listed
//   under it, one step in, as ordinary folder rows (each opening as folders do), its count kept, no +N; a second click
//   closes it.) Digit runs of 9 or more in a shown name read "…".
// - Dead boxes (V): go, a row shows while something it stands for has ticks (the rows below close the gap); gray,
//   the whole space laid out, dead or untouched rows gray. Ticks and the meter are the visible set's (the boxes'
//   Health); H2's held rows stay at 0 ticks.
import { tries } from "./comets.js";
import { procColor } from "./hues.js";
import { U, RED, baseName, parentOf, textW } from "./look.js";

// ---- the Map choice (Settings › Map and the Look menu): shared comet.map, "tree" (absent or anything else) | "boxes".
export const MAP = "comet.map";
export const MAP_CHOICES = ["tree", "boxes"];
export const mapOf = v => v === "boxes" ? "boxes" : "tree";
// The `group` switch in shared comet.try: on when absent.
export const groupOf = t => !(t && typeof t === "object" && t.group === false);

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
// The roots, in the tree's order.
export const ROOTS = ["", "~", "$TMPDIR", "/"];
const ROOT_RANK = new Map(ROOTS.map((r, i) => [r, i]));

// A picture path's root and its path below it: "src/a.rs" ["", "src/a.rs"], "~/.zshenv" ["~", ".zshenv"],
// "$TMPDIR/x/y" ["$TMPDIR", "x/y"], "/etc/hosts" ["/", "etc/hosts"].
export function splitRoot(p) {
  const s = String(p ?? "");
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
// A path's last name and its folder, for the picture's own paths (no trailing slash): cheaper than look.js's baseName
// and parentOf (a regex each call), which were a fifth of a 2,000-row layout.
const lastOf_ = p => p.slice(p.lastIndexOf("/") + 1);
const upOf = p => { const i = p.lastIndexOf("/"); return i < 0 ? "" : p.slice(0, i); };
const lower = s => String(s).toLowerCase();
// ((TP) A path outside the space (under ~/, $TMPDIR/ or /): splitRoot's test without its slices.)
const outside = p => p.startsWith("~/") || p.startsWith("$TMPDIR/") || p.startsWith("/");

/**
 * The layout L in tree mode for picture PIC (contract.md "the layout L in tree mode").
 * O: layout()'s options (width, now, nest, visible, tries, fade, root: unused, the tree shows the whole space) and
 *    open: key -> true | false (a folder's chevron: open or closed; absent: open above the nesting; (FP) a group row's
 *    by its key: closed when absent), group: whether
 *    numbered folders are grouped (absent: on), before: the layout before ((M1) its rows and places kept when the rows
 *    are the same: only their lights are worked out again; (TP) its rows patched when some come or go: see L.next).
 *    The layout before is used up: its rows (the same objects) are the new layout's.
 */
export function treeLayout(pic, o = {}) {
  const V = o.visible ?? null, now = o.now ?? pic?.at ?? 0, T = o.tries ?? tries(null);
  const nest = Number.isFinite(o.nest) && o.nest >= 1 ? Math.floor(o.nest) : Infinity;
  const open = o.open instanceof Map ? o.open : new Map(Object.entries(o.open && typeof o.open === "object" ? o.open : {}));
  const group = o.group !== false;
  let procs = (pic?.procs ?? []).filter(p => p && typeof p.id === "string"), byId = new Map(procs.map(p => [p.id, p]));
  const alerted = new Set((pic?.alerts ?? []).map(a => a?.path).filter(Boolean));
  const isSens = e => Boolean(e?.sensitive) || alerted.has(e?.path);
  const ownOut = V?.folded instanceof Set ? V.folded : new Set();
  let drawn = V?.boxes instanceof Set ? V.boxes : null, lit = V?.lit instanceof Set ? V.lit : null;
  let H = V?.ticks instanceof Map ? V.ticks : null, N = V?.next instanceof Map ? V.next : null, M = V?.most > 0 ? V.most : 1, held = V?.held instanceof Set ? V.held : new Set();
  const gray = Boolean(V?.gray);

  // ---- the entries that show: the picture's boxes (files, folded folders, outside places) V draws, own files left
  // out; with the whole space (gray) the project's folders too, so the space is laid out whole.
  const entries = [], folders = new Set();
  for (const e of pic?.files ?? []) {
    if (!e || typeof e.path !== "string" || !e.path) continue;
    if (e.folder && !e.folded) { if (gray) folders.add(e.path); continue; }
    if (ownOut.has(e.path) && !isSens(e)) continue;
    if (drawn && !drawn.has(e.path)) continue;
    entries.push(e);
  }
  for (const e of pic?.outside ?? []) {
    if (!e || typeof e.path !== "string" || !e.path) continue;
    if (ownOut.has(e.path) && !isSens(e)) continue;
    if (drawn && !drawn.has(e.path)) continue;
    entries.push(e);
  }
  // Which shown paths are folders: the engine's folders and places (folded, or counted), and any path another lies under.
  // (An outside place with a count is a folder the engine grouped: DESIGN.md §3's outside grouping, N files in it.)
  const placeFolded = e => outside(e.path) && Number.isFinite(e.count) && e.count > 0;
  // ((TP) What decides the rows besides the entries: the nesting, the group switch, the whole space, the chevrons, the
  // space. The same as O.before's, the layout before is patched (L.next) instead of laid out afresh.)
  const params = `${nest}\u0001${group ? 1 : 0}\u0001${gray ? 1 : 0}\u0001${JSON.stringify([...open])}\u0001${pic?.space?.name ?? ""}\u0001${pic?.space?.folder ?? ""}`;
  // ((TP) An entry's own bits: a folder 1, folded 2, sensitive 4, a counted place 8; alive 16 while numbered folders are
  // grouped (3 alive make a group).)
  const sigOf = e => (e.folder ? 1 : 0) | (e.folded ? 2 : 0) | (isSens(e) ? 4 : 0) | (placeFolded(e) ? 8 : 0) | (group && H && (H.get(e.path) ?? 0) > 0 ? 16 : 0);
  const B = o.before;
  if (B && B.mode === "tree" && typeof B.next === "function") {
    const L = B.next(pic, { entries, folders, params, sigOf, H, N, M, held, lit, byId, now, T, fade: o.fade });
    if (L) return L;
  }
  const isDir = new Set(folders);
  for (const e of entries) if (e.folder || e.folded || placeFolded(e)) isDir.add(e.path);
  for (const e of entries) for (let q = upOf(e.path); q && q !== "~" && q !== "$TMPDIR" && !isDir.has(q); q = upOf(q)) isDir.add(q);

  // ---- each entry's row: the deepest folder shown on its way (the nesting, closed folders), itself when it shows.
  // A sensitive file always gets its own row, every folder on its way open for it.
  const keep = new Set();
  for (const e of entries) if (isSens(e)) {
    const [root, rel] = splitRoot(e.path), parts = rel.split("/").filter(Boolean);
    keep.add(root);
    for (let i = 1; i <= parts.length; i++) keep.add(joinRoot(root, parts.slice(0, i).join("/")));
  }
  // (A folder is open: its chevron's answer, else above the nesting; the engine's folded ones never.)
  const engineFolded = new Set(entries.filter(e => (e.folded || placeFolded(e)) && !isSens(e)).map(e => e.path));
  // (What a path weighs in a +N: the files the engine counted in a folder it folded, else 1.)
  const weightOf = e => engineFolded.has(e.path) ? Math.max(1, Number(e.count) || 0) : 1;
  const weight = new Map(entries.map(e => [e.path, weightOf(e)]));
  const opened = (key, depth) => {
    if (engineFolded.has(key)) return false;
    if (keep.has(key)) return true;
    const v = open.get(key);
    return typeof v === "boolean" ? v : depth < nest;
  };
  // ((TP) Each node knows its folder (up) and is put in its folder's list as it's made (all: every folder below it,
  // when some are grouped; kids: its rows'); inside a group's folders (hid: that group) it is hidden with them.)
  const rowsBy = new Map();
  let made = null;
  const node = (key, root, rel, kind, depth = rel ? rel.split("/").length : 0, up = null) => {
    let n = rowsBy.get(key);
    if (!n) {
      n = { key, root, rel, depth, kind, members: [], inside: 0, entry: null, group: 0, kids: [], up, hid: up?.hid ?? null };
      rowsBy.set(key, n);
      if (up) { (up.all ?? up.kids).push(n); made?.push(n); }
    } else if (kind === "dir") n.kind = "dir";
    return n;
  };
  // (An entry's place: the folders on its way, from the root; it stops at the first closed one. PUT adds its path to
  // its row's members, in the entries' order.)
  const nodeOf = new Map();
  const lodge = (e, put, kindOf) => {
    const [root, rel] = splitRoot(e.path), parts = rel.split("/").filter(Boolean);
    let at = node(root, root, "", "dir"), stop = null, sub = "";
    for (let i = 0; i < parts.length; i++) {
      sub = i ? `${sub}/${parts[i]}` : parts[0];
      const key = joinRoot(root, sub), last = i === parts.length - 1;
      if (!opened(at.key, at.depth)) { stop = at; break; }
      at = node(key, root, sub, last ? kindOf(e) : "dir", i + 1, at);
    }
    const n = stop ?? at;
    put(n.members, e.path);
    nodeOf.set(e.path, n);
    if (n.key === e.path) { n.entry = e; if (engineFolded.has(e.path)) n.inside += weight.get(e.path); } else n.inside += weight.get(e.path);
    return n;
  };
  for (const e of entries) lodge(e, (a, p) => a.push(p), x => isDir.has(x.path) ? "dir" : "file");
  if (gray) for (const f of folders) {
    // (The whole space: its folders as rows too, down to what's open; (TP) gk: kept while no entry is under it.)
    const parts = f.split("/");
    let at = node("", "", "", "dir");
    at.gk = true;
    for (let i = 0; i < parts.length && opened(at.key, at.depth); i++) { at = node(parts.slice(0, i + 1).join("/"), "", parts.slice(0, i + 1).join("/"), "dir", undefined, at); at.gk = true; }
  }
  if (rowsBy.size || pic?.space) node("", "", "", "dir");

  // ---- grouping numbered folders (siblings by pattern, 3 or more alive, no sensitive inside), over the folders as they
  // are (all), each group's members in the entries' order.
  const parentKey = n => n.rel ? joinRoot(n.root, parentOf(n.rel)) : null;
  const below = n => n.all ?? n.kids;
  const alive = n => n.members.some(p => !H || (H.get(p) ?? 0) > 0) || below(n).some(alive);
  const sensPaths = new Set(entries.filter(isSens).map(e => e.path));
  const sensIn = n => n.members.some(p => sensPaths.has(p)) || below(n).some(sensIn);
  const membersIn = (n, out = []) => { for (const p of n.members) out.push(p); for (const k of below(n)) membersIn(k, out); return out; };
  // (The groups a folder's rows have: [pattern, its folders]; TP's patch asks again after a change.)
  const plan = parent => {
    const sets = new Map(), out = [];
    for (const k of below(parent)) {
      if (k.kind !== "dir") continue;
      const name = k.nm ?? (k.nm = baseName(k.rel)), pat = patternOf(name);
      if (pat === name) continue;
      (sets.get(pat) ?? sets.set(pat, []).get(pat)).push(k);
    }
    for (const [pat, list] of sets) {
      const ok = list.filter(k => !sensIn(k));
      if (ok.filter(alive).length < 3) continue;
      out.push([pat, ok]);
    }
    return out;
  };
  const hide = (x, g) => { x.hid = g; for (const k of below(x)) hide(k, g); };
  // ((FP) An open group (its row clicked open: O.open by its key, closed when absent) hides nothing: its folders are its
  // rows (og: the open group a folder is listed under, its row's parent), one step in, each opening as folders do.)
  const list = (g, ok) => { g.kids = ok.slice(); for (const k of ok) { k.og = g; k.parent = g.key; } };
  // (A folder's rows: the folders not grouped, then its groups.)
  const rowsIn = parent => { parent.kids = parent.all.filter(k => !k.hid && !k.og); for (const g of parent.groups.values()) parent.kids.push(g); };
  if (group) {
    for (const parent of [...rowsBy.values()]) {
      if (parent.hid) continue;
      const groups = plan(parent);
      if (!groups.length) continue;
      parent.all = parent.kids;
      parent.groups = new Map();
      for (const [pat, ok] of groups) {
        const key = `${joinRoot(parent.root, parent.rel ? `${parent.rel}/` : "")}\u2063${pat}`;
        const g = { key, root: parent.root, rel: parent.rel ? `${parent.rel}/${pat}` : pat, depth: parent.depth + 1, kind: "dir", members: [], inside: 0, entry: null,
          group: ok.length, kids: [], name: groupName(pat), parent: parent.key, up: parent, hid: null, ok, open: open.get(key) === true };
        if (g.open) list(g, ok); else for (const k of ok) hide(k, g);
        parent.groups.set(pat, g);
        rowsBy.set(key, g);
      }
      rowsIn(parent);
    }
    for (const e of entries) { const g = nodeOf.get(e.path).hid; if (g) { g.members.push(e.path); g.inside += weight.get(e.path) ?? 1; } }
  }

  // ---- each row's state: who touched it last, what was done, its ticks and meter, dead or gray.
  let byPath = new Map();
  for (const e of entries) byPath.set(e.path, e);
  for (const e of pic?.files ?? []) if (e?.folder && !e.folded && !byPath.has(e.path)) byPath.set(e.path, e);
  const lastOf = e => Number.isFinite(e?.last) ? e.last : typeof e?.gone === "number" ? e.gone : null;
  const whoLast = e => { let b = null; for (const w of e?.who ?? []) if (Array.isArray(w) && (!b || (Number(w[3]) || 0) > (Number(b[3]) || 0))) b = w; return b; };
  // ((TP) Each picture's states kept on the nodes (st), this picture's while their sg is gen.)
  let gen = 0;
  function stateOf(n) {
    // (What it stands for: its own entry and what's folded into it; a folder row's meter is its healthiest path's,
    // through every row below it: its own paths, then its rows' states, each worked out once.)
    if (n.sg === gen) return n.st;
    let best = null, ticks = 0, next = 0, did = null, sens = false, isHeld = n.members.length > 0 || n.kids.length > 0, isLit = !lit;
    for (const k of n.kids) {
      const t = stateOf(k);
      if (t.best && (best === null || (lastOf(t.best) ?? 0) > (lastOf(best) ?? 0))) best = t.best;
      ticks = Math.max(ticks, t.ticks); next = Math.max(next, t.next);
      if (!t.allHeld) isHeld = false;
      if (t.lit) isLit = true;
    }
    for (const p of n.members) {
      const e = byPath.get(p);
      if (!e) continue;
      const t = lastOf(e);
      if (e.did && (best === null || (t ?? 0) > (lastOf(best) ?? 0))) best = e;
      ticks = Math.max(ticks, H ? H.get(p) ?? 0 : 0);
      next = Math.max(next, N ? N.get(p) ?? H?.get(p) ?? 0 : H?.get(p) ?? 0);
      if (!held.size || !held.has(p)) isHeld = false;
      if (lit?.has(p)) isLit = true;
    }
    // (Red only for the sensitive path itself: a folder holding one isn't.)
    for (const p of n.members) if (sensPaths.has(p)) sens = true;
    const w = whoLast(best), pr = w ? byId.get(w[0]) : null;
    did = best?.did ?? null;
    const st = { best, ticks, next, did, sens, allHeld: isHeld, held: H ? isHeld && ticks === 0 : false, lit: isLit, by: pr ? pr.id : null, color: pr ? procColor(pr) : null, last: lastOf(best) };
    n.st = st; n.sg = gen;
    return st;
  }

  // ---- the order: each root (the space first), depth first, folders before files, by name.
  // (Each row's sort key made once: in Herdr's engine a lower-cased name per comparison was most of a 2,000-row layout.)
  const sk = n => n.sk ?? (n.sk = lower(n.name ?? lastOf_(n.rel)));
  const sortKids = n => n.kids.sort((a, b) => (a.kind === "dir" ? 0 : 1) - (b.kind === "dir" ? 0 : 1) || byText(sk(a), sk(b)) || byText(a.key, b.key));
  // ((FP) Each row's level (lv): its depth, one more under each open group above it (its folders are listed one step in).)
  let order = [];
  const walk = (n, lv) => { order.push(n); n.lv = lv; sortKids(n); for (const k of n.kids) walk(k, lv + 1); };
  const roots = () => ROOTS.map(r => rowsBy.get(r)).filter(n => n && (n.root === "" || n.kids.length || n.members.length));
  for (const r of roots()) walk(r, 0);

  // ---- places: rows top to bottom (a gap before each root after the first), every row ending at the tree's right edge.
  const spaceName = String(pic?.space?.name ?? "") || baseName(pic?.space?.folder ?? "") || "space";
  const rootName = r => r === "" ? spaceName : r === "/" ? "/" : `${r}/`;
  const shown = n => n.shown ?? (n.shown = n.name ?? (n.rel ? shortDigits(lastOf_(n.rel)) : rootName(n.root)));
  // ((TP) What a row needs of the tree's width, worked out once a row (a group's again when its count changes).)
  const needOf = n => n.need ?? (n.need = n.lv * INDENT + 2 * ROW_PAD + CHEV_W + ICON + ICON_GAP + textW(shown(n) + (n.group ? ` \u00d7${n.group}` : ""), NAME_SIZE) + KIND_W + BADGE_W);
  // ((M1) A row's light: what changes with the ticks and the touches alone, worked out again for each picture (relight)
  // while its place is kept.)
  const lightOf = n => {
    const s = stateOf(n);
    const ticks = H ? s.ticks : null, meter = H ? Math.min(1, s.ticks / M) : 0;
    const dead = Boolean(H) && n.members.length > 0 && s.ticks <= 0 && !s.sens;
    const grayRow = gray && !s.sens && (!s.lit || (H ? s.ticks <= 0 : !s.did));
    return { by: grayRow || !s.lit ? null : s.by, color: grayRow || !s.lit ? null : (s.sens ? RED : s.color),
      did: grayRow || !s.lit ? null : s.did, gone: s.best?.gone ?? null, sens: s.sens, ticks, meter: grayRow ? 0 : meter, goal: grayRow || !H || s.ticks <= 0 ? 0 : Math.min(meter, s.next / M), dead, gray: grayRow,
      held: s.held, unlit: !s.lit, last: s.last };
  };
  let rows, row, rowOf, byRow, L, laid = 0;
  // ---- the rows at their places (TP: a node's row made once, kept by the patch: its place, width, count and light
  // set again; the patch's DIFF {added, removed}: the maps by key and path changed where rows and paths came or went,
  // not made again), the pillars and L.
  const lay = (pic2, xo, diff = null) => {
    let need = 0;
    for (const n of order) need = Math.max(need, needOf(n));
    const treeW = Math.min(TREE_MAX, Math.max(TREE_MIN, need));
    const TX = PRISM_W + CABLE_ROOM, RX = TX + treeW;
    const was = rows, stamp = ++laid;
    rows = [];
    if (!diff) { row = new Map(); rowOf = new Map(); byRow = new Map(); }
    let y = PILLAR_PAD;
    order.forEach((n, i) => {
      if (n.lv === 0 && i > 0) y += ROOT_GAP;
      const x = TX + n.lv * INDENT;
      let r = n.row;
      if (r) {
        // (A kept row: the same object at its new place; its cut name drawn again when its width, +N or count changed.)
        if (r.w !== RX - x || r.folded !== n.inside || r.group !== n.group) { r.w = RX - x; r.out.x = RX; r.folded = n.inside; r.group = n.group; r.cut = undefined; }
        r.y = y; r.inp.y = y + ROW_H / 2; r.out.y = y + ROW_H / 2; r.members = n.members;
        Object.assign(r, lightOf(n));
        if (n.unlisted) { n.unlisted = false; row.set(r.key, r); if (r.path !== null) byRow.set(r.path, r); }
      } else {
        // ((FP) A group row opens and closes as a folder's does: its own open, by its key.)
        const isOpen = n.kind === "dir" ? (n.group ? n.open : opened(n.key, n.depth)) : undefined;
        const folded = n.inside;
        r = n.row = {
          id: `row:${n.key}`, key: n.key, path: n.group ? null : n.rel ? n.key : n.root, root: n.root, depth: n.lv, kind: n.kind, name: shown(n),
          open: isOpen, canOpen: n.kind === "dir" && !engineFolded.has(n.key) && !keep.has(n.key), folded, group: n.group,
          members: n.members, ...lightOf(n), bold: n.lv === 0, engine: engineFolded.has(n.key),
          parent: n.lv === 0 ? null : n.parent ?? parentKey(n), x, y, w: RX - x, h: ROW_H,
          inp: { x, y: y + ROW_H / 2 }, out: { x: RX, y: y + ROW_H / 2 }, guideX: n.lv === 0 ? null : TX + (n.lv - 1) * INDENT + GUIDE_IN,
        };
        if (diff) { row.set(r.key, r); if (r.path !== null) byRow.set(r.path, r); }
      }
      n.laid = stamp;
      rows.push(r);
      if (!diff) { row.set(r.key, r); if (r.path !== null) byRow.set(r.path, r); for (const p of r.members) rowOf.set(p, r.key); }
      y += ROW_H + ROW_GAP;
    });
    if (diff) {
      // (Rows gone (their folders dropped, a root with nothing left), paths gone and new: a new path's row is its node's,
      // or its group's.)
      for (const r of was) {
        const n = rowsBy.get(r.key);
        if (n?.laid === stamp) continue;
        row.delete(r.key);
        if (r.path !== null && byRow.get(r.path) === r) byRow.delete(r.path);
        if (n) n.unlisted = true;
      }
      for (const p of diff.removed) rowOf.delete(p);
      for (const [e] of diff.added) { const n = nodeOf.get(e.path); rowOf.set(e.path, (n.hid ?? n).key); }
    }
    const top = rows.length ? rows[0].y : PILLAR_PAD, bottom = rows.length ? rows[rows.length - 1].y + ROW_H : PILLAR_PAD + ROW_H;
    // ---- the pillars, spanning the rows (at least PILLAR_MIN tall, round the rows' middle).
    const mid = (top + bottom) / 2, ph = Math.max(PILLAR_MIN, bottom - top + 2 * PILLAR_PAD);
    let py = mid - ph / 2;
    if (py < 0) { const d = -py; for (const r of rows) { r.y += d; r.inp.y += d; r.out.y += d; } py = 0; }
    const prism = { x: 0, y: py, w: PRISM_W, h: ph, inp: { x: 0, y: py + ph / 2 } };
    const px = RX + SPARK_ROOM, pillar = { x: px, y: py, w: PILLAR_W, h: ph, out: { x: px + PILLAR_W, y: py + ph / 2 } };
    const H0 = Math.max(py + ph, (rows.length ? rows[rows.length - 1].y + ROW_H : 0) + PILLAR_PAD);
    // ---- L: the tree's fields and every field the canvas and the monitor read from layout.js's L (the boxes' lists
    // empty, no frame, band or strip; `order` the rows, for the pointer's hit tests and prune).
    L = {
      mode: "tree", rows, row, rowOf, prism, pillar, tree: { x: TX, w: treeW, right: RX },
      w: px + PILLAR_W, h: H0, cards: [], fields: [], boxes: [], oboxes: [], circles: [], trails: [], order: rows, byPath: byRow,
      more: [], frame: null, band: null, strip: null, tied: false, byTouch: [], auto: new Set(), seq: pic2?.seq, at: pic2?.at, root: "", missing: false, nest,
      where, tries: xo.T, fade: xo.fade, now: xo.now, group, next, relight,
    };
    return L;
  };
  const where = p => {
    if (p == null) return null;
    const k = rowOf.get(p);
    if (k !== undefined) return row.get(k);
    for (let up = parentOf(p); up; up = parentOf(up)) { const r = row.get(up); if (r) return r; }
    const [root] = splitRoot(p);
    return row.get(root) ?? null;
  };
  // ((M1) The next picture with the same rows: the rows (the same objects, their places, names and cuts kept) take
  // their lights from it, L's per-picture fields its; a new L, its circles the flow's to fill.)
  // (The picture's own sets: its ticks, the next second's, the most, H2's held, the search's lit, its processes.)
  const take = x => { ({ H, N, M, held, lit, byId } = x); };
  const relight = (pic2, x) => {
    take(x);
    byPath = new Map();
    for (const e of x.entries) byPath.set(e.path, e);
    for (const e of pic2?.files ?? []) if (e?.folder && !e.folded && !byPath.has(e.path)) byPath.set(e.path, e);
    gen++;
    for (let i = 0; i < rows.length; i++) Object.assign(rows[i], lightOf(order[i]));
    return { ...L, circles: [], comets: undefined, seq: pic2?.seq, at: pic2?.at, now: x.now, tries: x.T, fade: x.fade };
  };
  // ---- (TP) the next picture patched in: what decides the rows besides the entries the same (params), the whole
  // space's folders the same, the entries kept in their order, entries come and go, an engine's count changes, a path's
  // ticks run out or start. Its rows are inserted and removed (their folders' made or dropped, the groups' members and
  // counts and the +Ns set again), the rows below moved by the change; every kept row the same object with the same id,
  // equal field by field to a fresh layout's (tests/mod/tp.mjs). Laid out afresh (null) when that would cost more or
  // the rows' rules change otherwise: a sensitive file or an alert coming or going (its folders are kept open), an
  // entry's own kind changing (a folder, folded, a counted place), an entry under another that is no folder of its own,
  // the entries' order changing, a group forming or coming apart, the folders of the whole space changing.
  let idxOf = new Map(entries.map((e, i) => [e.path, i])), sigs = new Map(entries.map(e => [e.path, sigOf(e)])), spent = idxOf.size !== entries.length;
  const upTo = (p, fn) => { for (let q = upOf(p); q && q !== "~" && q !== "$TMPDIR"; q = upOf(q)) if (fn(q)) return true; return false; };
  const next = (pic2, x) => {
    if (spent || x.params !== params) return null;
    if (gray) { if (x.folders.size !== folders.size) return null; for (const f of x.folders) if (!folders.has(f)) return null; }
    const E = x.entries, idx = new Map(), added = [], wts = [], lives = [];
    let at = -1;
    for (let i = 0; i < E.length; i++) {
      const e = E[i], p = e.path;
      idx.set(p, i);
      if (idx.size <= i) return null;
      const s = x.sigOf(e), was = sigs.get(p);
      if (was === undefined) { added.push([e, s]); continue; }
      const j = idxOf.get(p);
      if (j < at || (was ^ s) & 15) return null;
      at = j;
      if (was !== s) lives.push([p, s]);
      if (s & 10) {
        const w = weightOf(e);
        if (w !== weight.get(p)) wts.push([p, w]);
      }
    }
    const removed = [];
    if (E.length - added.length !== sigs.size) for (const p of sigs.keys()) if (!idx.has(p)) removed.push(p);
    if (!added.length && !removed.length && !wts.length && !lives.length) return relight(pic2, x);
    // (What a patch can't do: checked before anything changes.)
    const fresh = new Map(added.map(([e, s]) => [e.path, s]));
    const noDir = q => { const s = idx.has(q) ? sigs.get(q) ?? fresh.get(q) : undefined; return s !== undefined && !(s & 11); };
    for (const [e, s] of added) if (s & 4 || rowsBy.has(e.path) || upTo(e.path, noDir)) return null;
    for (const p of removed) if (sigs.get(p) & 4 || (engineFolded.has(p) && nodeOf.get(p).members.length > 1) || upTo(p, noDir)) return null;
    spent = true;
    take(x);
    const regroup = new Set(), resort = new Set();
    const ups = n => { for (let a = n.up; a; a = a.up) regroup.add(a); };
    const byIdx = (a, p) => { const i = idx.get(p); let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (idx.get(a[m]) < i) lo = m + 1; else hi = m; } a.splice(lo, 0, p); };
    const drop = (a, v) => { const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); };
    // (Paths gone: out of their row's members (and their group's), their folders dropped once empty.)
    for (const p of removed) {
      let n = nodeOf.get(p);
      const w = weight.get(p);
      drop(n.members, p);
      n.inside -= n.key === p ? (engineFolded.has(p) ? w : 0) : w;
      if (n.key === p) n.entry = null;
      if (n.hid) { drop(n.hid.members, p); n.hid.inside -= w; }
      ups(n);
      while (n.depth > 0 && !n.members.length && !below(n).length && !n.gk) {
        const P = n.up;
        rowsBy.delete(n.key);
        drop(below(P), n);
        if (P.all) drop(P.kids, n);
        resort.add(P);
        n = P;
      }
      nodeOf.delete(p); sigs.delete(p); weight.delete(p); engineFolded.delete(p);
    }
    // (Paths new: their folders made on their way, then into their row's members in the entries' order.)
    made = [];
    for (const [e, s] of added) {
      const p = e.path;
      if (s & 10) engineFolded.add(p);
      weight.set(p, weightOf(e));
      sigs.set(p, s);
      const n = lodge(e, (a, q) => byIdx(a, q), () => s & 11 ? "dir" : "file");
      if (n.hid) { byIdx(n.hid.members, p); n.hid.inside += weight.get(p); }
      ups(n);
    }
    for (const n of made) resort.add(n.up);
    made = null;
    // (An engine's count changed: its +N and its group's.)
    for (const [p, w] of wts) {
      const n = nodeOf.get(p), d = w - weight.get(p);
      n.inside += n.key === p ? (engineFolded.has(p) ? d : 0) : d;
      if (n.hid) n.hid.inside += d;
      weight.set(p, w);
    }
    for (const [p, s] of lives) { sigs.set(p, s); ups(nodeOf.get(p)); }
    idxOf = idx;
    // (The groups again where something below changed: the same patterns, else afresh; new folders join theirs.)
    if (group) for (const P of regroup) {
      if (P.hid || !rowsBy.has(P.key)) continue;
      const now2 = plan(P), had = P.groups;
      if (now2.length !== (had?.size ?? 0)) return null;
      for (const [pat, ok] of now2) {
        const g = had.get(pat);
        if (!g) return null;
        // ((FP) An open group's folders are its rows: listed under it again (new ones in, gone ones out), sorted.)
        if (g.open) {
          if (ok.length === g.ok.length && ok.every(k => k.og === g)) continue;
          list(g, ok);
          resort.add(g);
        } else {
          if (ok.length === g.ok.length && ok.every(k => k.hid === g)) continue;
          for (const k of ok) if (k.hid !== g) { hide(k, g); for (const q of membersIn(k)) { byIdx(g.members, q); g.inside += weight.get(q) ?? 1; } }
        }
        g.ok = ok; g.group = ok.length; g.need = undefined;
        resort.add(P);
      }
      if (had) { rowsIn(P); resort.add(P); }
    }
    for (const P of resort) if (rowsBy.has(P.key) && !P.hid) sortKids(P);
    order = [];
    const walk2 = (n, lv) => { order.push(n); n.lv = lv; for (const k of n.kids) walk2(k, lv + 1); };
    for (const r of roots()) walk2(r, 0);
    byPath = new Map();
    for (const e of E) byPath.set(e.path, e);
    for (const e of pic2?.files ?? []) if (e?.folder && !e.folded && !byPath.has(e.path)) byPath.set(e.path, e);
    gen++;
    spent = false;
    return lay(pic2, x, { added, removed });
  };
  return lay(pic, { T, fade: o.fade, now });
}
