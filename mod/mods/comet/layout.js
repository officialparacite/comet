// Where everything goes on the map, worked out once per picture (never in
// render: DESIGN.md §8), as make_mockup.py places it: the project's frame,
// its folders' boxes in rows (each file a box of one size, in name order),
// folded folders as fields of dots, the folder's own files in a row at its
// bottom, the dashed outside band under the frame, the circles at the bottom
// right of their last file and their trails. Plain math: no Herdr calls, so
// node runs it as it is (the tests) and Herdr's engine times it (the probe).
import { procColor, lastBy } from "./hues.js";
import { lay, GUT, rests, agentShells, wrappers, tries } from "./comets.js";
import {
  TW, TH, HG, VG, PAD, TITLE, BPAD, FRAME_IN, FRAME_TITLE, FRAME_BOTTOM, BAND_GAP, BAND_TITLE, BAND_BOTTOM,
  OTW, OTH, PITCH, STEP, HEAD_GAP, U, DIM, RED, KEEP_MS, BOX_BUDGET, FOLDER_BUDGET, OUT_MAX, TRAIL_PATHS, REST, DEAD_LINE,
  STRIP_H, STRIP_BW, STRIP_BH, STRIP_TITLE, STRIP_PAD, STRIP_BW_PANE, STRIP_TITLE_PANE,
  bright, share, baseName, parentOf, mix, textW, touchColor,
} from "./look.js";

const CARD_GAP_X = 16 * U, CARD_GAP_Y = 20 * U;
// A folder's box that shows only files: about as wide as it is tall (10 files: 5 x 2).
const colsFor = n => Math.max(1, Math.min(n, Math.round(Math.sqrt(n * 2.2))));
const gridW = cols => cols * TW + (cols - 1) * HG;
const gridH = rows => rows <= 0 ? 0 : rows * TH + (rows - 1) * VG;
const fitCols = (w, bw = TW) => Math.max(1, Math.floor((w + HG) / (bw + HG)));
// The least a folder's box is wide: two files.
const CARD_MIN = gridW(2) + 2 * PAD;
// Which was done most: new over written over read (the engine's order).
const RANK = { read: 1, write: 2, new: 3 };
export const most = (a, b) => (RANK[b] ?? 0) > (RANK[a] ?? 0) ? b : a;

// The project as a tree of folders, from the picture's files (each folder
// before its files, both in name order). Its `byPath` holds every folder by its path.
export function tree(files) {
  const root = { path: "", entry: null, dirs: [], files: [] }, byPath = new Map([["", root]]);
  for (const e of files ?? []) {
    const up = byPath.get(parentOf(e.path)) ?? root;
    if (e.folder) {
      const d = { path: e.path, entry: e, dirs: [], files: [] };
      byPath.set(e.path, d);
      up.dirs.push(d);
    } else up.files.push(e);
  }
  root.byPath = byPath;
  return root;
}
// A path's folders from the top, itself last: "src/net" gives ["src", "src/net"] ("" none).
export const prefixes = p => { const parts = String(p ?? "").split("/").filter(Boolean); return parts.map((_, i) => parts.slice(0, i + 1).join("/")); };
// How many folders deep PATH is below the space's folder ("" 0, "src" 1, "src/net" 2).
export const depthOf = p => String(p ?? "").split("/").filter(Boolean).length;
// Whether P is the folder F or under it ("" holds everything).
export const under = (p, f) => !f || p === f || String(p).startsWith(f + "/");
// Every file under folder node N, deepest included.
function filesUnder(n, out = []) {
  for (const f of n.files) out.push(f);
  for (const d of n.dirs) filesUnder(d, out);
  return out;
}
// How many files are under N now: the ones listed (not deleted) and those
// inside the folders the engine folded (only counted there).
function countUnder(n) {
  let k = n.files.filter(f => !f.gone).length;
  for (const d of n.dirs) k += d.entry?.folded ? (d.entry.count ?? 0) : countUnder(d);
  return k;
}
// Whether that is only at least how many: a folder the engine folded under N it stopped counting
// ("more": at least its count) or didn't count at all (count null: its counting budget ran out).
function countMore(n) {
  return n.dirs.some(d => d.entry?.folded ? Boolean(d.entry.more) || d.entry.count === null : countMore(d));
}

// What a folder the layout folds (a budget, the nesting) shows: its files' count and dots, as the engine works
// them out for the folders it folds (picture.rs folded()); `mine`: folded here, not by comet-core (nav.js byEngine).
function foldMine(n, now) {
  const files = filesUnder(n).filter(f => !f.gone), cells = Math.min(300, files.length), v = new Array(cells).fill(0);
  let did = null, last = null, score = 0;
  const who = new Map();
  files.forEach((f, i) => {
    if (!f.did) return;
    did = did ? most(did, f.did) : f.did;
    last = Math.max(last ?? 0, f.last ?? 0);
    score += f.score ?? 0;
    const c = Math.floor(i * cells / files.length);
    v[c] = Math.max(v[c], Math.round(bright(now - (f.last ?? 0)) * 100) / 100);
    for (const [id, d, k, t] of f.who ?? []) {
      const w = who.get(id) ?? [id, d, 0, t];
      w[1] = most(w[1], d); w[2] += k; w[3] = Math.max(w[3], t);
      who.set(id, w);
    }
  });
  const e = { path: n.path, folder: true, folded: true, count: countUnder(n), more: countMore(n), cells: v, mine: true, gone: n.entry?.gone ?? null };
  if (did) Object.assign(e, { did, last, score: Math.round(score * 100) / 100, who: [...who.values()].sort((a, b) => b[3] - a[3]) });
  return e;
}

// A trail's line width at T (0 its oldest step, 1 its newest): thin where it started, wider toward its circle.
export const lineW = t => (1.2 + 1.8 * t) * U;
// A quadratic arc from P to Q bowed by B (the mockup's arc()): its control point.
export function bow(p, q, b) {
  const dx = q.x - p.x, dy = q.y - p.y;
  return { x: (p.x + q.x) / 2 - dy * b, y: (p.y + q.y) / 2 + dx * b };
}
const at = (p, c, q, t) => ({ x: (1 - t) ** 2 * p.x + 2 * (1 - t) * t * c.x + t * t * q.x, y: (1 - t) ** 2 * p.y + 2 * (1 - t) * t * c.y + t * t * q.y });
// Points every LEN along the arc, walking back from its end: [{x, y}] (at most N).
function backFromEnd(p, c, q, from, gap, n) {
  const k = 24, pts = [at(p, c, q, 0)], cum = [0];
  for (let i = 1; i <= k; i++) { const v = at(p, c, q, i / k); cum.push(cum[i - 1] + Math.hypot(v.x - pts[i - 1].x, v.y - pts[i - 1].y)); pts.push(v); }
  const total = cum[k], out = [];
  for (let s = total - from, j = k; s > 0 && out.length < n; s -= gap) {
    while (j > 1 && cum[j - 1] > s) j--;
    const f = (s - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1);
    out.push({ x: pts[j - 1].x + (pts[j].x - pts[j - 1].x) * f, y: pts[j - 1].y + (pts[j].y - pts[j - 1].y) * f, s });
  }
  return { total, out, tOf: s => { let j = 1; while (j < k && cum[j] < s) j++; return ((j - 1) + (s - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1)) / k; } };
}

const STRIP_GAP = 10 * U;
/**
 * The strip "elsewhere in <space>" while the folder F is shown (the redesign's part M2): what's touched in the
 * rest of the project, in one row of boxes along the bottom of the map's area (it doesn't zoom or move, so its
 * places are its own, from its left top). Grouped as the outside area groups (DESIGN.md RD-14's rule): each
 * touched file, or folded folder, under the first folder on its path that isn't one of F's own parents (inside
 * src/net, src/main.rs alone, src/fs/a.rs under src/fs, target under target); a group of several as that
 * folder's box with how many; a sensitive file alone. Sensitive first, then the newest touch; what doesn't fit
 * the row is one "+N more" box. W: the strip's width. Its `where(PATH)` is the box a path shows in.
 */
export function stripOf(pic, F, now, w, isSensitive = e => Boolean(e?.sensitive), compact = false) {
  const byId = new Map((pic.procs ?? []).map(p => [p.id, p]));
  const ups = new Set(["", ...prefixes(F)]);
  const keyOf = p => { for (const q of prefixes(p)) if (!ups.has(q)) return q; return p; };
  const groups = new Map(), lone = [];
  for (const e of pic.files ?? []) {
    if (!e || typeof e.path !== "string" || under(e.path, F) || (e.folder && !e.folded) || !e.did) continue;
    if (isSensitive(e)) { lone.push({ key: e.path, members: [e] }); continue; }
    const k = keyOf(e.path);
    (groups.get(k) ?? groups.set(k, { key: k, members: [] }).get(k)).members.push(e);
  }
  const all = [...lone, ...groups.values()].map(g => {
    if (g.members.length === 1) {
      const e = g.members[0];
      return { key: g.key, path: e.path, folder: Boolean(e.folder), group: false, touched: 1, entry: e, members: [e.path], sensitive: isSensitive(e) };
    }
    // Several in one folder: its box, what was done most, the newest touch, the scores added, who touched them.
    let did = null, last = 0, score = 0;
    const who = new Map();
    for (const e of g.members) {
      did = did ? most(did, e.did) : e.did;
      last = Math.max(last, e.last ?? 0);
      score += e.score ?? 0;
      for (const [id, d, k, t] of e.who ?? []) {
        const x = who.get(id) ?? [id, d, 0, t];
        x[1] = most(x[1], d); x[2] += k; x[3] = Math.max(x[3], t);
        who.set(id, x);
      }
    }
    const entry = { path: g.key, folder: true, did, last, score: Math.round(score * 100) / 100, who: [...who.values()].sort((a, b) => b[3] - a[3]),
      gone: g.members.every(e => e.gone) ? g.members[0].gone : null };
    return { key: g.key, path: g.key, folder: true, group: true, touched: g.members.length, entry, members: g.members.map(e => e.path), sensitive: false };
  });
  all.sort((a, b) => Number(b.sensitive) - Number(a.sensitive) || (b.entry.last ?? 0) - (a.entry.last ?? 0) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  // (A pane's strip is narrower: its title one word, its boxes smaller, so a pane beside a terminal shows some.)
  const BW = compact ? STRIP_BW_PANE : STRIP_BW, x0 = STRIP_PAD + (compact ? STRIP_TITLE_PANE : STRIP_TITLE), y0 = (STRIP_H - STRIP_BH) / 2;
  const fits = Math.max(0, Math.floor((w - x0 - STRIP_PAD + STRIP_GAP) / (BW + STRIP_GAP)));
  const kept = all.length > fits ? all.slice(0, Math.max(0, fits - 1)) : all;
  const top = all.reduce((t, x) => Math.max(t, x.entry.score ?? 0), 0);
  const S = { w, h: STRIP_H, items: [], more: null, circles: [], byPath: new Map(), all: all.length, compact };
  kept.forEach((x, i) => {
    const e = x.entry, s = e.did ? bright(now - (e.last ?? 0)) : 0;
    const it = { kind: "else", id: `else:${x.path}`, path: x.path, name: x.path, x: x0 + i * (BW + STRIP_GAP), y: y0, w: BW, h: STRIP_BH,
      entry: e, did: e.did ?? null, s, hot: Boolean(e.did) && now - (e.last ?? 0) < 1000, bar: share(e.score ?? 0, top), folder: x.folder, group: x.group,
      touched: x.touched, count: x.group ? null : e.folded ? (e.count === null ? null : e.count ?? 0) : null, more: Boolean(e.more), folded: Boolean(e.folded),
      sensitive: x.sensitive, gone: e.gone ?? null, members: x.members, depth: 2, by: lastBy(e, byId) };
    S.items.push(it);
    for (const p of x.members) S.byPath.set(p, it);
    S.byPath.set(x.path, it);
  });
  if (kept.length < all.length) {
    const i = kept.length;
    S.more = { id: "smore", kind: "smore", count: all.length - kept.length, x: x0 + i * (BW + STRIP_GAP), y: y0, w: Math.min(BW, Math.max(0, w - STRIP_PAD - x0 - i * (BW + STRIP_GAP))), h: STRIP_BH };
    for (const x of all.slice(kept.length)) for (const p of [...x.members, x.path]) S.byPath.set(p, S.more);
  }
  // A path's box: its own (a member, or the group's folder), else the box of the folded folder it's in.
  S.where = p => {
    if (p == null || under(p, F)) return null;
    for (let q = p; q; q = parentOf(q)) { const it = S.byPath.get(q); if (it) return it; }
    return null;
  };
  return S;
}

// ---- the visible set (view.js; contract.md, the comets pass): what's drawn of the picture.
// The folders on the way to each path of KEEP (the files of one folder share them: worked out once per folder,
// not once per file, which made the touched view's layout of 2,000 files 9 ms slower than the whole space's).
export function upsOf(keep) {
  const ups = new Set(), seen = new Set();
  for (const p of keep) {
    const d = parentOf(p);
    if (seen.has(d)) continue;
    seen.add(d);
    for (const q of prefixes(d)) ups.add(q);
  }
  return ups;
}
// Packed: the picture with only the boxes drawn (a folded folder kept while something drawn is in it, and the
// folders on their way), so only they are laid out.
export function packedPic(pic, V, ups = V?.boxes ? upsOf(V.boxes) : null) {
  if (!V?.boxes) return pic;
  const keep = V.boxes;
  const files = (pic.files ?? []).filter(e => e && (e.folder && !e.folded ? ups.has(e.path) || keep.has(e.path) : keep.has(e.path) || (e.folded && ups.has(e.path))));
  return { ...pic, files, outside: (pic.outside ?? []).filter(e => e && keep.has(e.path)) };
}
// Fixed (and packed, after it): everything has its place, but a box V doesn't draw is never made (layout's
// drawsBox: a folder's box shows while it holds something drawn); here the boxes V doesn't light are drawn
// plain, and (H1) a touched box's ticks left are its meter (full at V.most) and its brightness, as its age was: a
// folder's (open or folded here) its healthiest file's, one the engine folds its own (its files aren't listed).
// (H2) A box at 0 ticks drawn only because the pointer names it (V.held), a folder holding only such ones: `held`.
export function keepVisible(L, V) {
  if (!V) return;
  const plain = it => { it.did = null; it.s = 0; it.hot = false; it.by = null; it.unlit = true; };
  const fields = new Map(L.fields.map(f => [f.path, f]));
  // ((N1) The meters' goals, a second on (V.next: the boxes losing ticks; the rest keep theirs), a folder's its best file's.)
  const H = V.ticks ?? null, N = V.next ?? null, M = V.most > 0 ? V.most : 1, best = new Map(), bestNext = new Map();
  const nextOf = p => N?.get(p) ?? H.get(p) ?? 0;
  if (H) for (const [p, h] of H) {
    for (let q = parentOf(p); q && !((best.get(q) ?? 0) >= h); q = parentOf(q)) best.set(q, h);
    const nx = nextOf(p);
    for (let q = parentOf(p); q && !((bestNext.get(q) ?? 0) >= nx); q = parentOf(q)) bestNext.set(q, nx);
  }
  const heldUp = new Set();
  if (V.held?.size) for (const p of V.held) for (let q = parentOf(p); q && !heldUp.has(q); q = parentOf(q)) heldUp.add(q);
  for (const it of L.order) {
    if (V.lit && it.kind !== "card" && !V.lit.has(it.path)) {
      plain(it);
      const f = fields.get(it.path);
      if (f) { f.lit = []; f.color = DIM; f.s = 0; }
    }
    // (An open folder's meter shows its healthiest box's ticks though nothing touched the folder itself.)
    if (!H || (!it.did && it.kind !== "card")) continue;
    const up = it.kind === "card" || it.kind === "folded", h = Math.max(H.get(it.path) ?? 0, up ? best.get(it.path) ?? 0 : 0);
    it.ticks = h;
    if (heldUp.size || V.held?.size) it.held = h === 0 && (V.held.has(it.path) || ((it.kind === "card" || it.kind === "folded") && heldUp.has(it.path)));
    it.bar = Math.min(1, h / M);
    // ((N1) Where its meter glides to: the ticks it will have a second on, never above its bar now.)
    it.goal = h > 0 ? Math.min(it.bar, Math.max(H.has(it.path) ? nextOf(it.path) : 0, up ? bestNext.get(it.path) ?? 0 : 0) / M) : 0;
    if (it.did) it.s = REST + (1 - REST) * it.bar;
    const f = it.kind === "folded" ? fields.get(it.path) : null;
    if (f && !it.unlit) f.s = it.s;
  }
  // (GR1, the owner: "if a file/folder is dead they turn gray") Dead boxes gray (V.gray: comet.dead "gray", the whole space
  // laid out): a box with no ticks left, never touched, or not lit by the filters (search, chips, count, tracking), and a
  // folder with no such box alive in it, gray: no color, no icon, no glow, no meter (`gray`, draw.js paints it); its ticks
  // stay for the hint line. Sensitive files stay red (as alerts: an unseen alert's box always has its ticks).
  if (V.gray) {
    const alive = new Set();
    for (const it of L.order) if (it.kind !== "card" && !it.unlit && it.did && it.ticks > 0) for (let q = parentOf(it.path); q && !alive.has(q); q = parentOf(q)) alive.add(q);
    for (const it of L.order) {
      if (it.sensitive || (it.kind === "card" ? alive.has(it.path) : !it.unlit && it.did && it.ticks > 0)) continue;
      it.gray = true; it.did = null; it.s = 0; it.hot = false; it.by = null; it.bar = 0; it.goal = 0;
      const f = it.kind === "folded" ? fields.get(it.path) : null;
      if (f) { f.lit = []; f.color = DEAD_LINE; f.s = 0; f.gray = true; }
    }
  }
}

/**
 * The map's layout for picture PIC.
 * O: { width: the room for the map (design px), root: the folder shown ("" the space's folder; nav.js), nest:
 *      how many levels of folders below it are boxes (deeper ones are folded: fields of dots; no limit when
 *      left out), stripW: the width of the strip "elsewhere" (shown while ROOT isn't ""), now: ms,
 *      visible: the visible set (view.js visibleSet; null or left out: everything) }
 * A ROOT that isn't a folder of the picture lays out the space's folder, with `missing` set.
 */
export function layout(pic, o = {}) {
  // (The visible set, view.js: packed, only its boxes are laid out; fixed, all are, and only its own drawn.)
  const V = o.visible ?? null;
  // (The boxes V draws, and the folders on their way: a box it doesn't draw keeps its place but isn't made.)
  const keep = V?.boxes ?? null, ups = keep ? upsOf(keep) : null;
  const drawsBox = (kind, path) => !keep || ups.has(path) || (kind !== "card" && keep.has(path));
  if (V?.packed) pic = packedPic(pic, V, ups);
  // (The folders the layout folds: the box budget's and the folder budget's.)
  const now = o.now ?? pic.at ?? 0, folded = new Set(), byId = new Map((pic.procs ?? []).map(p => [p.id, p]));
  const nest = Number.isFinite(o.nest) && o.nest >= 1 ? o.nest : Infinity;
  const room = Math.max(CARD_MIN + 2 * FRAME_IN, o.width ?? 1200);
  const L = { w: 0, h: 0, cards: [], fields: [], boxes: [], oboxes: [], circles: [], trails: [], order: [], byPath: new Map(), more: [],
    frame: null, band: null, seq: pic.seq, at: pic.at, root: "", missing: false, nest, strip: null };
  const top = tree(pic.files), asked = String(o.root ?? "");
  const root = (asked && top.byPath.get(asked)) || top;
  L.root = root === top ? "" : asked;
  L.missing = Boolean(asked) && root === top;
  // How many levels below the folder shown each folder is (its own folders 1).
  const rel = new Map([[root, 0]]);
  { const walk = n => { for (const d of n.dirs) { rel.set(d, rel.get(n) + 1); walk(d); } }; walk(root); }
  const nested = d => (rel.get(d) ?? 0) > nest;
  // The box budget: beyond BOX_BUDGET file boxes the biggest folders fold, so one draw stays quick.
  const auto = new Set();
  {
    const dirs = [], walk = n => { for (const d of n.dirs) if (!d.entry?.folded && !nested(d)) { dirs.push(d); walk(d); } };
    walk(root);
    const shown = n => folded.has(n.path) || auto.has(n.path) ? 0 : n.files.length + n.dirs.reduce((a, d) => a + (d.entry?.folded || nested(d) ? 0 : shown(d)), 0);
    const size = new Map(dirs.map(d => [d, filesUnder(d).length]));
    const order = [...dirs].sort((a, b) => size.get(b) - size.get(a) || (a.path < b.path ? -1 : 1));
    for (const d of order) {
      if (shown(root) <= BOX_BUDGET) break;
      if (!folded.has(d.path) && !auto.has(d.path) && ![...auto].some(x => d.path.startsWith(x + "/"))) auto.add(d.path);
    }
    for (const x of auto) folded.add(x);
    // The folder budget: past FOLDER_BUDGET folder boxes, the open folder with the most of them
    // under it folds, again and again (each fold hides all of them).
    const shut = d => Boolean(d.entry?.folded) || folded.has(d.path) || nested(d);
    const under = n => n.dirs.reduce((a, d) => a + 1 + (shut(d) ? 0 : under(d)), 0);
    for (let total = under(root); total > FOLDER_BUDGET;) {
      let best = null, most = 0;
      const walk = n => { for (const d of n.dirs) if (!shut(d)) { const k = under(d); if (k > most) { most = k; best = d; } walk(d); } };
      walk(root);
      if (!best) break;
      auto.add(best.path);
      folded.add(best.path);
      total -= most;
    }
  }
  L.auto = auto;

  // The meters: files against the busiest file, folders against folders,
  // outside boxes among themselves (DESIGN.md §3).
  const all = pic.files ?? [];
  // (A loop, not Math.max(...list): Herdr's engine refuses a call with over 65,535 arguments.)
  // (Only against the boxes drawn: the visible set's, view.js.)
  const topOf = (list, keep) => { let t = 0; for (const f of list) if (keep(f) && (!V?.boxes || V.boxes.has(f.path))) t = Math.max(t, f.score ?? 0); return t; };
  const topFile = topOf(all, f => !f.folder), topDir = topOf(all, f => f.folder), topOut = topOf(pic.outside ?? [], () => true);

  const isFolded = n => Boolean(n.entry?.folded) || folded.has(n.path) || nested(n);
  // Sensitive: as the engine marks it (outside the project, and in it: a .env), or a file with an
  // alert (a file the engine's list doesn't name, touched: an alert all the same).
  const alerted = new Set((pic.alerts ?? []).map(a => a.path));
  const isSensitive = f => Boolean(f.sensitive) || alerted.has(f.path);
  // ---- measuring: each folder's box, its parts placed relative to it.
  function measureFolded(n, maxW, fixedW = null) {
    const e = n.entry?.folded ? n.entry : foldMine(n, now), c = Math.max(1, e.cells?.length ?? 0);
    const natural = Math.max(6, Math.min(24, Math.ceil(Math.sqrt(c * 2)))) * PITCH + PITCH + 2 * PAD;
    const w = fixedW ?? Math.min(maxW, Math.max(CARD_MIN, natural));
    const cols = Math.max(1, Math.floor((w - 2 * PAD - PITCH) / PITCH) + 1), rows = Math.max(2, Math.ceil(c / cols));
    return { n, e, folded: true, w, h: TITLE + rows * PITCH + PITCH + BPAD };
  }
  function measure(n, maxW, depth) {
    if (depth > 0 && isFolded(n)) return measureFolded(n, maxW);
    const pad = depth === 0 ? FRAME_IN : PAD, top = depth === 0 ? FRAME_TITLE : TITLE, bottom = depth === 0 ? FRAME_BOTTOM : BPAD;
    const inner = Math.max(TW, maxW - 2 * pad);
    // The folder shown with more folders than one draw holds (node_modules entered): the first ones, then one
    // box saying how many more (its folders can't fold: it's the frame).
    const list = depth === 0 && n.dirs.length > FOLDER_BUDGET ? n.dirs.slice(0, FOLDER_BUDGET - 1) : n.dirs, extra = n.dirs.length - list.length;
    // The project's folded folders stack in a column on the right, beside
    // its other folders (the mockup's target and .git), when there's room.
    const shut = list.filter(isFolded), open = list.filter(d => !isFolded(d));
    const colW = Math.max(CARD_MIN, Math.min(520 * U, inner * 0.3));
    const side = depth === 0 && shut.length > 0 && open.length > 0 && inner >= colW + CARD_GAP_X + CARD_MIN;
    const left = side ? inner - colW - CARD_GAP_X : inner;
    const dirs = side ? open : [...open, ...shut];
    const subs = dirs.map(d => measure(d, left, depth + 1));
    if (extra) subs.push({ more: extra, w: CARD_MIN, h: TITLE + 3 * PITCH + BPAD });
    // Folder boxes in rows (shelves); a row's boxes take its height, and its
    // folded ones share what's left of its width.
    const rows = [];
    let row = [], x = 0;
    for (const s of subs) {
      if (row.length && x + s.w > left) { rows.push(row); row = []; x = 0; }
      row.push(s); x += s.w + CARD_GAP_X;
    }
    if (row.length) rows.push(row);
    let y = top, used = 0;
    const kids = [];
    for (const r of rows) {
      const h = r.reduce((a, s) => Math.max(a, s.h), 0);
      const spare = left - r.reduce((a, s) => a + s.w, 0) - CARD_GAP_X * (r.length - 1);
      const grow = r.filter(s => s.folded);
      if (depth === 0 && grow.length && spare > 0) for (const s of grow) s.w += spare / grow.length;
      let cx = pad;
      for (const s of r) { kids.push({ x: cx, y, s }); s.h = h; cx += s.w + CARD_GAP_X; }
      used = Math.max(used, cx - CARD_GAP_X - pad);
      y += h + CARD_GAP_Y;
    }
    if (side) {
      // The column as tall as the folders beside it (each folded box a share), or its boxes' own heights.
      const col = shut.map(d => measureFolded(d, colW, colW));
      const own = col.reduce((a, s) => a + s.h, 0) + CARD_GAP_Y * (col.length - 1), room = y - CARD_GAP_Y - top;
      if (room > own) { const more = (room - own) / col.length; for (const s of col) s.h += more; }
      let cy = top;
      for (const s of col) { kids.push({ x: pad + left + CARD_GAP_X, y: cy, s }); cy += s.h + CARD_GAP_Y; }
      y = Math.max(y, cy);
      used = inner;
    }
    // Its own files: a grid under its folders (the project's: rows as wide as it is).
    const nf = n.files.length, most = fitCols(inner);
    const cols = nf ? Math.min(most, depth === 0 ? most : colsFor(nf)) : 0, frows = nf ? Math.ceil(nf / cols) : 0;
    const filesAt = y;
    if (nf) y += gridH(frows) + VG; else if (!rows.length) y += TH * 0.5 + VG;
    const titleW = 2 * pad + 13 * U * 0.6 * (baseName(n.path).length + 2);
    const w = depth === 0 ? maxW : Math.min(maxW, Math.max(CARD_MIN, used + 2 * pad, nf ? gridW(cols) + 2 * pad : 0, titleW));
    return { n, w, h: y - VG + bottom, kids, cols, filesAt, pad, depth };
  }

  // ---- placing: absolute positions, and the reading order j/k walks.
  // (Each box the color of the process that touched it last: `by`, look.js touchColor.)
  const item = (o) => { o.by = lastBy(o.entry, byId); L.byPath.set(o.path, o); L.order.push(o); return o; };
  function placeFile(f, x, y, depth) {
    if (!drawsBox("file", f.path)) return;
    const s = f.did ? bright(now - (f.last ?? 0)) : 0;
    const it = item({ kind: "file", id: `file:${f.path}`, path: f.path, name: baseName(f.path), x, y, w: TW, h: TH, entry: f,
      did: f.did ?? null, s, hot: Boolean(f.did) && now - (f.last ?? 0) < 1000, bar: share(f.score ?? 0, topFile), gone: f.gone ?? null,
      sensitive: isSensitive(f), depth });
    L.boxes.push(it);
  }
  function placeField(it) {
    const e = it.entry, cells = e.cells ?? [], color = touchColor(it) ?? DIM;
    const fx = it.x + PAD, fy = it.y + TITLE, fw = Math.max(PITCH, it.w - 2 * PAD), fh = Math.max(PITCH, it.h - TITLE - BPAD);
    const fitC = Math.max(1, Math.floor(fw / PITCH)), fitR = Math.max(1, Math.floor(fh / PITCH));
    const dots = Math.min(cells.length, fitC * fitR);
    // Few cells: a cluster in the middle, shaped like the box.
    let cols = fitC, rows = Math.ceil(dots / cols);
    if (dots && dots < fitC * fitR) {
      cols = Math.max(1, Math.min(fitC, Math.ceil(Math.sqrt(dots * fitC / fitR))));
      rows = Math.ceil(dots / cols);
    }
    // Fewer cells than room: spaced out to fill more of the box (up to twice the pitch).
    const pitch = dots && dots < fitC * fitR ? Math.max(PITCH, Math.min(2 * PITCH, fw / cols, fh / rows)) : PITCH;
    const ox = fx + (fw - (cols - 1) * pitch) / 2, oy = fy + (fh - (rows - 1) * pitch) / 2;
    const value = i => {
      if (cells.length <= dots) return cells[i] ?? 0;
      let v = 0;
      for (let c = Math.floor(i * cells.length / dots), end = Math.floor((i + 1) * cells.length / dots); c < end; c++) v = Math.max(v, cells[c]);
      return v;
    };
    const runs = [], lit = [];
    for (let r = 0; r < rows; r++) {
      const n = Math.min(cols, dots - r * cols);
      if (n > 0) runs.push({ x: ox, y: oy + r * pitch, n });
      for (let c = 0; c < n; c++) {
        const v = value(r * cols + c);
        if (v > 0) lit.push({ x: ox + c * pitch, y: oy + r * pitch, v });
      }
    }
    L.fields.push({ id: `field:${it.path}`, path: it.path, x: fx, y: fy, w: fw, h: fh, runs, lit, color, dots, pitch, s: it.s });
  }
  function place(m, x, y) {
    if (m.more) {
      L.more.push({ id: "more:dirs", kind: "more", count: m.more, x, y, w: m.w, h: m.h, what: L.root ? `folders in ${L.root}/ itself` : "folders in the project's own folder" });
      return;
    }
    const n = m.n, depth = m.depth ?? 0;
    if (depth === 0) {
      L.frame = { x, y, w: m.w, h: m.h, title: L.root ? `${pic.space?.folder ?? ""}/${L.root}` : pic.space?.folder ?? "" };
    } else {
      // (A folder's box V doesn't draw: nothing under it is drawn either.)
      if (!drawsBox(m.folded ? "folded" : "card", n.path)) return;
      const e = m.folded ? m.e : (n.entry ?? { path: n.path, folder: true });
      const did = e.did ?? null, s = did ? bright(now - (e.last ?? 0)) : 0;
      const it = item({ kind: m.folded ? "folded" : "card", id: `dir:${n.path}`, path: n.path, name: baseName(n.path), x, y, w: m.w, h: m.h,
        entry: e, did, s, hot: Boolean(did) && now - (e.last ?? 0) < 1000, bar: share(e.score ?? 0, topDir), depth,
        count: m.folded ? (e.count === null ? null : e.count ?? 0) : countUnder(n), more: m.folded ? Boolean(e.more) : countMore(n), gone: e.gone ?? null,
        auto: auto.has(n.path), nested: m.folded && !n.entry?.folded && nested(n), node: n });
      L.cards.push(it);
      if (m.folded) { placeField(it); return; }
    }
    for (const k of m.kids) place({ ...k.s, depth: depth + 1 }, x + k.x, y + k.y);
    const list = depth === 0 && n.files.length > BOX_BUDGET ? n.files.slice(0, BOX_BUDGET - 1) : n.files;
    list.forEach((f, i) => placeFile(f, x + m.pad + (i % m.cols) * (TW + HG), y + m.filesAt + Math.floor(i / m.cols) * (TH + VG), depth + 1));
    if (list.length < n.files.length) {
      const i = list.length;
      L.more.push({ id: "more:files", kind: "more", count: n.files.length - list.length, x: x + m.pad + (i % m.cols) * (TW + HG),
        y: y + m.filesAt + Math.floor(i / m.cols) * (TH + VG), w: TW, h: TH, what: L.root ? `files in ${L.root}/ itself` : "files in the project's own folder" });
    }
  }
  const frame = measure(root, Math.max(CARD_MIN + 2 * FRAME_IN, room - GUT), 0);
  // (Left of the frame and the band, the strip where idle agents and shells rest: comets.js GUT.)
  place({ ...frame, depth: 0 }, GUT, 0);

  // ---- outside: a dashed band under the frame, its boxes in rows.
  const bw = frame.w, inner = bw - 2 * FRAME_IN, ow = Math.min(OTW, inner), ocols = fitCols(inner, ow);
  const every = pic.outside ?? [], outs = every.length > OUT_MAX ? every.slice(0, OUT_MAX - 1) : every;
  const orows = Math.ceil((outs.length + (outs.length < every.length ? 1 : 0)) / ocols);
  const by = frame.h + BAND_GAP, bh = orows ? BAND_TITLE + gridH(orows) + BAND_BOTTOM : BAND_TITLE + BAND_BOTTOM / 2;
  L.band = { x: GUT, y: by, w: bw, h: bh, hidden: pic.hidden_reads ?? 0 };
  outs.forEach((f, i) => {
    if (!drawsBox("out", f.path)) return;
    const x = GUT + FRAME_IN + (i % ocols) * (ow + HG), y = by + BAND_TITLE + Math.floor(i / ocols) * (OTH + VG);
    const s = bright(now - (f.last ?? 0));
    const it = item({ kind: "out", id: `out:${f.path}`, path: f.path, name: f.path, x, y, w: ow, h: OTH, entry: f, did: f.did ?? "read", s,
      hot: now - (f.last ?? 0) < 1000, bar: share(f.score ?? 0, topOut), count: f.count ?? null, sensitive: isSensitive(f), gone: f.gone ?? null, depth: 2 });
    L.oboxes.push(it);
  });
  if (outs.length < every.length) {
    const i = outs.length;
    L.more.push({ id: "more:outside", kind: "more", count: every.length - outs.length, x: GUT + FRAME_IN + (i % ocols) * (ow + HG),
      y: by + BAND_TITLE + Math.floor(i / ocols) * (OTH + VG), w: ow, h: OTH, what: "places outside" });
  }
  L.w = GUT + bw;
  L.h = by + bh;
  keepVisible(L, V);

  // ---- circles: at the bottom right of their last file, several on one box side by side.
  // (While a folder is shown, a circle whose last file is elsewhere in the project sits on the strip's box for
  // it, L.strip.circles, drawn with the strip; the folder shown itself (a folded folder's own box, as comet-core
  // may name it) anchors at the frame's bottom right.)
  const frameSpot = L.root ? { kind: "frame", id: "frame", x: L.frame.x, y: L.frame.y, w: L.frame.w, h: L.frame.h } : null;
  if (L.root && o.strip !== false) L.strip = stripOf(pic, L.root, now, Math.max(0, o.stripW ?? room), isSensitive, Boolean(o.compact));
  const where = p => {
    if (p == null) return null;
    if (L.byPath.has(p)) return L.byPath.get(p);
    // A file inside a folded folder shows in that folder's box.
    for (let up = parentOf(p); up; up = parentOf(up)) { const c = L.byPath.get(up); if (c && c.kind === "folded") return c; }
    if (frameSpot && under(p, L.root)) return frameSpot;
    return L.strip?.where(p) ?? null;
  };
  L.where = where;
  const onStrip = it => it?.kind === "else" || it?.kind === "smore";
  const anchor = it => it.kind === "folded"
    ? { x: it.x + it.w / 2, y: it.y + TITLE + (it.h - TITLE - BPAD) / 2 }
    : { x: it.x + it.w - 28 * U, y: it.y + it.h - 26 * U };
  const alarmed = new Set((pic.alerts ?? []).map(a => a.proc));
  const onBox = new Map(), onElse = new Map();
  const onMap = pr => pr.running || (pr.ended != null && now - pr.ended < KEEP_MS);
  // Idle agents and terminals' shells rest in the strip left of the frame, level with their last file (comets.js
  // rests); an agent's own terminal shell gets no comet (the agent stands for it).
  // (The Try switches, comets.js tries: rest off, idle agents stay on their files; wrappers off, they get comets.)
  const T = o.tries ?? tries(null);
  L.tries = T;
  // ((FD) The Trail fade, shared comet.fade as read: comets.js lay takes it, a missing or bad value 25%.)
  L.fade = o.fade;
  const resting = [], restOf = T.rest ? rests(pic, now) : new Map(), shells = agentShells(pic.procs), wrapOf = T.wrappers ? new Map() : wrappers(pic);
  // (The visible set, view.js: the comets it shows and the dim heads where they came from; the rest aren't drawn.)
  const drawsProc = pr => !V || V.procs.has(pr.id) || V.dim.has(pr.id);
  for (const pr of pic.procs ?? []) {
    if (!onMap(pr) || shells.has(pr.id) || !drawsProc(pr)) continue;
    const r = restOf.get(pr.id);
    if (r?.idle) {
      const it = where(r.path);
      if (it && !onStrip(it) && it.kind !== "out") resting.push({ pr, it, y: anchor(it).y });
      continue;
    }
    const it = where(pr.at ?? wrapOf.get(pr.id) ?? null);
    if (!it) continue;
    const boxes = onStrip(it) ? onElse : onBox, list = boxes.get(it) ?? [];
    list.push(pr);
    boxes.set(it, list);
  }
  // On the strip: small circles at the right end of their box, side by side (no tags, no trails: the strip
  // doesn't zoom or move with the map; the hint line names them).
  // (Their trails come with the map's below: a step with an end on the strip is a tie, worked out on screen.)
  const stripCircles = [];
  for (const [it, list] of onElse) {
    const run = [...list.filter(pr => !pr.running), ...list.filter(pr => pr.running)];
    run.forEach((pr, k) => { const c = { id: pr.id, pr, x: Math.max(it.x + 12 * U, it.x + it.w - 14 * U - k * 20 * U), y: it.y + it.h / 2, on: it,
      color: procColor(pr), running: Boolean(pr.running), alert: alarmed.has(pr.id), count: pr.count ?? 1, strip: true };
    L.strip.circles.push(c); stripCircles.push(c); });
  }
  const spot = new Map();
  for (const [it, list] of onBox) {
    const a = anchor(it);
    list.forEach((pr, k) => {
      let x = a.x, y = a.y;
      if (it.kind === "folded") {
        const step = 64 * U, per = Math.max(1, Math.floor((it.w - 2 * PAD) / step));
        const col = k % per, row = Math.floor(k / per), side = col % 2 ? -1 : 1;
        x = a.x + side * Math.ceil(col / 2) * step;
        y = a.y + (row % 2 ? -1 : 1) * Math.ceil(row / 2) * 50 * U;
      } else {
        const step = 34 * U, per = Math.max(1, Math.floor((it.w - 26 * U) / step));
        x = a.x - (k % per) * step;
        y = a.y - Math.floor(k / per) * 30 * U;
      }
      // On a crowded box only the running ones carry a name tag (the hint line names the rest).
      spot.set(pr.id, { x, y, it, below: k % 2 === 1, tag: list.length < 3 || Boolean(pr.running) });
    });
  }
  // (Resting ones one above another where two would meet.)
  resting.sort((a, b) => a.y - b.y);
  for (let i = 1; i < resting.length; i++) resting[i].y = Math.max(resting[i].y, resting[i - 1].y + 40 * U);
  for (const q of resting) spot.set(q.pr.id, { x: GUT / 2, y: q.y, it: q.it, below: false, tag: true, rest: true });
  // Ended ones first (under), then running ones, in the engine's order.
  const shown = (pic.procs ?? []).filter(pr => spot.has(pr.id));
  const order = [...shown.filter(pr => !pr.running), ...shown.filter(pr => pr.running)];
  for (const pr of order) {
    const p = spot.get(pr.id), color = procColor(pr);
    const c = { id: pr.id, pr, x: p.x, y: p.y, on: p.it, color, running: Boolean(pr.running), alert: alarmed.has(pr.id),
      count: pr.count ?? 1, below: p.below, tag: p.tag, rest: Boolean(p.rest) };
    // (Where a shown comet came from: a dim head, no tail, set here before its trail. Its own files' count: comets.js
    // lay, from the same visible set.)
    if (V?.dim.has(pr.id)) c.dim = true;
    // Its name tag, centred on it but kept inside the map.
    c.tagW = Math.min(textW(pr.name, 12 * U) + 16 * U, 160 * U);
    const left = Math.max(2, Math.min(L.w - c.tagW - 2, c.x - c.tagW / 2));
    c.tagDx = left - (c.x - c.tagW / 2);
    L.circles.push(c);
    // (A resting one has no tail: it's touching nothing. A dim one has none either: it only says where one came from.)
    if (!pr.outside && !c.rest && !c.dim) trail(c, pr);
  }
  for (const c of stripCircles) if (!c.pr.outside && !V?.dim.has(c.id)) trail(c, c.pr);
  // A trail: its points on the map's boxes (layout px), and, while a folder is shown, on the strip's (the strip's
  // own px: STRIP). A step between two map points is drawn in the map (steps, older: solid lines, one path a step);
  // one with an end on the strip is a tie (ties, olderTies), drawn on screen for the view
  // (canvas.js tieEls): its map end moves with the canvas, its strip end stays.
  function trail(c, pr) {
    const pts = [];
    for (const [path, t] of pr.trail ?? []) {
      const it = where(path);
      if (!it) continue;
      if (pts.length && pts[pts.length - 1].it === it) { pts[pts.length - 1].t = Math.max(pts[pts.length - 1].t, t); continue; }
      pts.push(onStrip(it) ? { it, t, x: it.x + it.w - 14 * U, y: it.y + it.h / 2, strip: true } : { it, t, ...anchor(it), strip: false });
    }
    if (!pts.length) return;
    const last = pts[pts.length - 1];
    if (last.it === c.on) { last.x = c.x; last.y = c.y; } else pts.push({ it: c.on, t: now, x: c.x, y: c.y, strip: Boolean(c.strip) });
    // (The comet's tail goes through the map's points in order, its head last: comets.js.)
    if (!c.strip) c.pts = pts.filter(q => !q.strip).map(q => ({ x: q.x, y: q.y }));
    const n = pts.length - 1, steps = [], ties = [];
    const dim = c.running ? 1 : 0.45;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[i + 1], tie = p.strip || q.strip, len = tie ? Infinity : Math.hypot(q.x - p.x, q.y - p.y);
      if (len < 1) continue;
      const t = (i + 1) / n, age = now - q.t, fresh = 0.4 + 0.6 * Math.max(0, 1 - Math.max(0, age) / 30000);
      if (tie) {
        // (Its bow and its stop short of the circle at its end are worked out on screen, canvas.js.)
        const d = lineW(t), color = c.alert ? mix(c.color, RED, t) : c.color;
        ties.push({ p: { x: p.x, y: p.y, strip: p.strip }, q: { x: q.x, y: q.y, strip: q.strip }, b: i % 2 ? -0.12 : 0.12, d,
          o: Math.min(1, (0.15 + 0.8 * t) * fresh * dim), color, last: i === n - 1 });
        continue;
      }
      const b = len < 2 * STEP ? 0 : (i % 2 ? -0.12 : 0.12), ctl = bow(p, q, b);
      const d = lineW(t), op = Math.min(1, (0.15 + 0.8 * t) * fresh * dim);
      let end = q, ctlEnd = ctl;
      if (i === n - 1) {
        // The last step stops HEAD_GAP short of the circle, along its curve.
        const back = backFromEnd(p, ctl, q, HEAD_GAP, STEP, 0), cut = back.total - HEAD_GAP;
        if (cut <= STEP / 2) { end = null; } else {
          const tc = back.tOf(cut);
          end = at(p, ctl, q, tc);
          ctlEnd = { x: p.x + (ctl.x - p.x) * tc, y: p.y + (ctl.y - p.y) * tc };
        }
      }
      // A circle with an alert (cat on the key): its trail turns red toward it.
      const color = c.alert ? mix(c.color, RED, t) : c.color;
      if (end) steps.push({ x0: p.x, y0: p.y, cx: ctlEnd.x, cy: ctlEnd.y, x1: end.x, y1: end.y, d, o: op, color });
    }
    // A long trail (up to 50): its newest steps one path each, the older ones in one path of
    // their own (their width and brightness the oldest kept one's).
    let older = null;
    if (steps.length > TRAIL_PATHS) {
      const old = steps.splice(0, steps.length - TRAIL_PATHS);
      older = { segs: old.map(st => [st.x0, st.y0, st.cx, st.cy, st.x1, st.y1]), d: old[0].d,
        o: Math.max(...old.slice(-8).map(st => st.o)), color: old[old.length - 1].color };
    }
    // (Ties the same way: the newest one each, the older ones together.)
    let olderTies = null;
    if (ties.length > TRAIL_PATHS) {
      const old = ties.splice(0, ties.length - TRAIL_PATHS);
      olderTies = { ties: old, d: old[0].d, o: Math.max(...old.slice(-8).map(st => st.o)), color: old[old.length - 1].color };
    }
    if (ties.length) L.tied = true;
    if (steps.length || ties.length) L.trails.push({ id: c.id, color: c.color, steps, older, ties, olderTies });
  }
  // ---- the comets: the folded tree, sizes by generation, tails, launch arcs, names beside heads (comets.js).
  // ((P2) The layout before, o.before: its tails handed on where nothing they're made from changed.)
  lay(L, pic, o.visible ?? null, o.before ?? null);
  L.byTouch = touchOrder(L);
  return L;
}
// (U1) The map's boxes, the most recently touched first, as a sort by the touch's brightness keeps them (ties in the
// layout's order): the order the map's names are placed in (draw.js labelsOf). Worked out once a picture, here and
// not in the map's draw, by a native sort of keys: on f2000 the names' places took a millisecond more of a new
// picture's render in Herdr's engine with a sort of 2,000 boxes in it.
export function touchOrder(L) {
  const all = [...L.boxes, ...L.oboxes], keys = new Float64Array(all.length), out = new Array(all.length);
  // ((F3, review 7) A brightness that isn't a number counts as 0: a NaN key would leave a hole in the order, read in render.)
  for (let i = 0; i < all.length; i++) { const s = all[i].s; keys[i] = Math.floor((1 - Math.max(0, Math.min(1, Number.isFinite(s) ? s : 0))) * 2147483648) * 2097152 + i; }
  keys.sort();
  for (let k = 0; k < keys.length; k++) out[k] = all[keys[k] % 2097152];
  return out;
}
