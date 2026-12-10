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
//   Digit runs of 9 or more in a shown name read "…".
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

/**
 * The layout L in tree mode for picture PIC (contract.md "the layout L in tree mode").
 * O: layout()'s options (width, now, nest, visible, tries, fade, root: unused, the tree shows the whole space) and
 *    open: key -> true | false (a folder's chevron: open or closed; absent: open above the nesting), group: whether
 *    numbered folders are grouped (absent: on), before: the layout before ((M1) its rows and places kept when the rows'
 *    shape is the same: only their lights are worked out again).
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
  const placeFolded = e => splitRoot(e.path)[0] !== "" && Number.isFinite(e.count) && e.count > 0;
  // ((M1) The rows' shape: everything that decides which rows there are and where (the entries shown, as folders,
  // folded and counted, the sensitive ones, which are alive while numbered folders are grouped, the whole space's
  // folders, the nesting, the chevrons, the group switch, the space). The same as O.before's: its rows and places are
  // kept and only their lights (who, what, ticks, meters, dead, gray, held) worked out again for this picture (FT's
  // probe: a 2,000-file layout took 57-62 ms in Herdr's engine each picture, the rows the same at almost every one).)
  const parts = [`${nest}\u0001${group ? 1 : 0}\u0001${gray ? 1 : 0}\u0001${JSON.stringify([...open])}\u0001${pic?.space?.name ?? ""}\u0001${pic?.space?.folder ?? ""}`];
  for (const e of entries) parts.push(`${e.path}\u0001${e.folder ? 1 : 0}${e.folded ? 1 : 0}${isSens(e) ? 1 : 0}${group && H ? ((H.get(e.path) ?? 0) > 0 ? 1 : 0) : ""}\u0001${Number.isFinite(e.count) ? e.count : ""}`);
  if (gray) for (const f of folders) parts.push(`\u0003${f}`);
  const shape = parts.join("\u0002"), B = o.before;
  if (B && B.mode === "tree" && B.shape === shape && typeof B.relight === "function") return B.relight(pic, { entries, H, N, M, held, lit, byId, now, T, fade: o.fade });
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
  const weight = new Map(entries.map(e => [e.path, engineFolded.has(e.path) ? Math.max(1, Number(e.count) || 0) : 1]));
  const opened = (key, depth) => {
    if (engineFolded.has(key)) return false;
    if (keep.has(key)) return true;
    const v = open.get(key);
    return typeof v === "boolean" ? v : depth < nest;
  };
  const rowsBy = new Map();
  const node = (key, root, rel, kind, depth = rel ? rel.split("/").length : 0) => {
    let n = rowsBy.get(key);
    if (!n) {
      n = { key, root, rel, depth, kind, members: [], inside: 0, entry: null, group: 0, kids: [] };
      rowsBy.set(key, n);
    } else if (kind === "dir") n.kind = "dir";
    return n;
  };
  for (const e of entries) {
    const [root, rel] = splitRoot(e.path), parts = rel.split("/").filter(Boolean);
    // The folders on its way, from the root: it stops at the first closed one.
    let at = node(root, root, "", "dir"), stop = null, sub = "";
    for (let i = 0; i < parts.length; i++) {
      sub = i ? `${sub}/${parts[i]}` : parts[0];
      const key = joinRoot(root, sub), last = i === parts.length - 1;
      if (!opened(at.key, at.depth)) { stop = at; break; }
      at = node(key, root, sub, last && !isDir.has(e.path) ? "file" : "dir", i + 1);
    }
    const n = stop ?? at;
    n.members.push(e.path);
    if (n.key === e.path) { n.entry = e; if (engineFolded.has(e.path)) n.inside += weight.get(e.path); } else n.inside += weight.get(e.path);
  }
  if (gray) for (const f of folders) {
    // (The whole space: its folders as rows too, down to what's open.)
    const parts = f.split("/");
    let at = node("", "", "", "dir");
    for (let i = 0; i < parts.length && opened(at.key, at.depth); i++) at = node(parts.slice(0, i + 1).join("/"), "", parts.slice(0, i + 1).join("/"), "dir");
  }
  if (rowsBy.size || pic?.space) node("", "", "", "dir");

  // ---- the parents' lists, then grouping numbered folders (siblings by pattern, 3 or more alive, no sensitive inside).
  const parentKey = n => n.rel ? joinRoot(n.root, parentOf(n.rel)) : null;
  for (const n of rowsBy.values()) { const p = parentKey(n); if (p !== null) rowsBy.get(p)?.kids.push(n); }
  const alive = n => n.members.some(p => !H || (H.get(p) ?? 0) > 0) || n.kids.some(alive);
  const sensPaths = new Set(entries.filter(isSens).map(e => e.path));
  const sensIn = n => n.members.some(p => sensPaths.has(p)) || n.kids.some(sensIn);
  const membersIn = (n, out = []) => { for (const p of n.members) out.push(p); for (const k of n.kids) membersIn(k, out); return out; };
  if (group) for (const parent of [...rowsBy.values()]) {
    const sets = new Map();
    for (const k of parent.kids) {
      if (k.kind !== "dir") continue;
      const name = baseName(k.rel), pat = patternOf(name);
      if (pat === name) continue;
      (sets.get(pat) ?? sets.set(pat, []).get(pat)).push(k);
    }
    for (const [pat, list] of sets) {
      const ok = list.filter(k => !sensIn(k));
      if (ok.filter(alive).length < 3) continue;
      const key = `${joinRoot(parent.root, parent.rel ? `${parent.rel}/` : "")}\u2063${pat}`;
      const g = { key, root: parent.root, rel: parent.rel ? `${parent.rel}/${pat}` : pat, depth: parent.depth + 1, kind: "dir", members: [], inside: 0, entry: null,
        group: ok.length, kids: [], name: groupName(pat), parent: parent.key };
      const drop = new Set();
      for (const k of ok) {
        const ms = membersIn(k);
        g.members.push(...ms);
        for (const p of ms) g.inside += weight.get(p) ?? 1;
        const gone = x => { drop.add(x.key); x.kids.forEach(gone); };
        gone(k);
      }
      for (const x of drop) rowsBy.delete(x);
      parent.kids = parent.kids.filter(k => !drop.has(k.key));
      parent.kids.push(g);
      rowsBy.set(key, g);
    }
  }

  // ---- each row's state: who touched it last, what was done, its ticks and meter, dead or gray.
  let byPath = new Map();
  for (const e of entries) byPath.set(e.path, e);
  for (const e of pic?.files ?? []) if (e?.folder && !e.folded && !byPath.has(e.path)) byPath.set(e.path, e);
  const lastOf = e => Number.isFinite(e?.last) ? e.last : typeof e?.gone === "number" ? e.gone : null;
  const whoLast = e => { let b = null; for (const w of e?.who ?? []) if (Array.isArray(w) && (!b || (Number(w[3]) || 0) > (Number(b[3]) || 0))) b = w; return b; };
  let states = new Map();
  function stateOf(n) {
    // (What it stands for: its own entry and what's folded into it; a folder row's meter is its healthiest path's,
    // through every row below it: its own paths, then its rows' states, each worked out once.)
    const got = states.get(n);
    if (got) return got;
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
      if (!held.has(p)) isHeld = false;
      if (lit?.has(p)) isLit = true;
    }
    // (Red only for the sensitive path itself: a folder holding one isn't.)
    for (const p of n.members) if (sensPaths.has(p)) sens = true;
    const w = whoLast(best), pr = w ? byId.get(w[0]) : null;
    did = best?.did ?? null;
    const st = { best, ticks, next, did, sens, allHeld: isHeld, held: H ? isHeld && ticks === 0 : false, lit: isLit, by: pr ? pr.id : null, color: pr ? procColor(pr) : null, last: lastOf(best) };
    states.set(n, st);
    return st;
  }

  // ---- the order: each root (the space first), depth first, folders before files, by name.
  // (Each row's sort key made once: in Herdr's engine a lower-cased name per comparison was most of a 2,000-row layout.)
  const sk = n => n.sk ?? (n.sk = lower(n.name ?? lastOf_(n.rel)));
  const sortKids = n => n.kids.sort((a, b) => (a.kind === "dir" ? 0 : 1) - (b.kind === "dir" ? 0 : 1) || byText(sk(a), sk(b)) || byText(a.key, b.key));
  const order = [];
  const walk = n => { order.push(n); sortKids(n); for (const k of n.kids) walk(k); };
  const roots = ROOTS.map(r => rowsBy.get(r)).filter(n => n && (n.root === "" || n.kids.length || n.members.length));
  for (const r of roots) walk(r);

  // ---- places: rows top to bottom (a gap before each root after the first), every row ending at the tree's right edge.
  const spaceName = String(pic?.space?.name ?? "") || baseName(pic?.space?.folder ?? "") || "space";
  const rootName = r => r === "" ? spaceName : r === "/" ? "/" : `${r}/`;
  const shown = n => n.shown ?? (n.shown = n.name ?? (n.rel ? shortDigits(lastOf_(n.rel)) : rootName(n.root)));
  let need = 0;
  for (const n of order) need = Math.max(need, n.depth * INDENT + 2 * ROW_PAD + CHEV_W + ICON + ICON_GAP + textW(shown(n) + (n.group ? ` \u00d7${n.group}` : ""), NAME_SIZE) + KIND_W + BADGE_W);
  const treeW = Math.min(TREE_MAX, Math.max(TREE_MIN, need));
  const TX = PRISM_W + CABLE_ROOM, RX = TX + treeW;
  const rows = [], row = new Map(), rowOf = new Map();
  let y = PILLAR_PAD;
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
  order.forEach((n, i) => {
    if (n.depth === 0 && i > 0) y += ROOT_GAP;
    const x = TX + n.depth * INDENT;
    const isOpen = n.kind === "dir" ? !n.group && opened(n.key, n.depth) : undefined;
    const folded = n.inside;
    const r = {
      id: `row:${n.key}`, key: n.key, path: n.group ? null : n.rel ? n.key : n.root, root: n.root, depth: n.depth, kind: n.kind, name: shown(n),
      open: isOpen, canOpen: n.kind === "dir" && !n.group && !engineFolded.has(n.key) && !keep.has(n.key), folded, group: n.group,
      members: n.members, ...lightOf(n), bold: n.depth === 0, engine: engineFolded.has(n.key),
      parent: n.depth === 0 ? null : n.parent ?? parentKey(n), x, y, w: RX - x, h: ROW_H,
      inp: { x, y: y + ROW_H / 2 }, out: { x: RX, y: y + ROW_H / 2 }, guideX: n.depth === 0 ? null : TX + (n.depth - 1) * INDENT + GUIDE_IN,
    };
    rows.push(r);
    row.set(r.key, r);
    for (const p of r.members) rowOf.set(p, r.key);
    y += ROW_H + ROW_GAP;
  });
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
  const where = p => {
    if (p == null) return null;
    const k = rowOf.get(p);
    if (k !== undefined) return row.get(k);
    for (let up = parentOf(p); up; up = parentOf(up)) { const r = row.get(up); if (r) return r; }
    const [root] = splitRoot(p);
    return row.get(root) ?? null;
  };
  const L = {
    mode: "tree", rows, row, rowOf, prism, pillar, tree: { x: TX, w: treeW, right: RX },
    w: px + PILLAR_W, h: H0, cards: [], fields: [], boxes: [], oboxes: [], circles: [], trails: [], order: rows, byPath: new Map(rows.filter(r => r.path !== null).map(r => [r.path, r])),
    more: [], frame: null, band: null, strip: null, tied: false, byTouch: [], auto: new Set(), seq: pic?.seq, at: pic?.at, root: "", missing: false, nest,
    where, tries: T, fade: o.fade, now, group, shape,
  };
  // ((M1) The next picture with the same shape: the rows (the same objects, their places, names and cuts kept) take
  // their lights from it, L's per-picture fields its; a new L, its circles the flow's to fill.)
  L.relight = (pic2, x) => {
    ({ H, N, M, held, lit, byId } = x);
    byPath = new Map();
    for (const e of x.entries) byPath.set(e.path, e);
    for (const e of pic2?.files ?? []) if (e?.folder && !e.folded && !byPath.has(e.path)) byPath.set(e.path, e);
    states = new Map();
    for (let i = 0; i < rows.length; i++) Object.assign(rows[i], lightOf(order[i]));
    return { ...L, circles: [], comets: undefined, seq: pic2?.seq, at: pic2?.at, now: x.now, tries: x.T, fade: x.fade };
  };
  return L;
}
