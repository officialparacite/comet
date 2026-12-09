// Where everything goes on the map, worked out once per picture (never in
// render: DESIGN.md §8), as make_mockup.py places it: the project's frame,
// its folders' boxes in rows (each file a box of one size, in name order),
// folded folders as fields of dots, the folder's own files in a row at its
// bottom, the dashed outside band under the frame, the circles at the bottom
// right of their last file and their trails. Plain math: no Herdr calls, so
// node runs it as it is (the tests) and Herdr's engine times it (the probe).
import {
  TW, TH, HG, VG, PAD, TITLE, BPAD, FRAME_IN, FRAME_TITLE, FRAME_BOTTOM, BAND_GAP, BAND_TITLE, BAND_BOTTOM,
  OTW, OTH, PITCH, STEP, HEAD_GAP, U, VIOLET, WHITE, GRAY, OTHERS, KIND, DIM, RED, KEEP_MS, BOX_BUDGET, FOLDER_BUDGET, OUT_MAX, TRAIL_PATHS,
  bright, share, baseName, parentOf, mix, textW,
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
// before its files, both in name order).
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
  return root;
}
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

// What a folder the owner folded (h) shows: its files' count and dots, as
// the engine works them out for the folders it folds (picture.rs folded()).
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

// The family color of a circle: Kiro violet, the owner's own white, other
// agents in the order their terminals appeared, from outside the space gray.
export function familyColor(pr, agents = []) {
  if (pr.outside) return GRAY;
  if (!pr.agent) return WHITE;
  if (/kiro/i.test(pr.agent)) return VIOLET;
  const others = (agents ?? []).filter(a => a && !/kiro/i.test(a));
  const i = others.indexOf(pr.agent);
  return OTHERS[(i < 0 ? others.length : i) % OTHERS.length];
}

// A quadratic arc from P to Q bowed by B (the mockup's arc()): its control point.
function bow(p, q, b) {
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

/**
 * The map's layout for picture PIC.
 * O: { width: the room for the map (design px), folded: paths the owner folded (h),
 *      open: paths the owner unfolded (l) that the box budget mustn't fold while others can, now: ms }
 */
export function layout(pic, o = {}) {
  const now = o.now ?? pic.at ?? 0, folded = new Set(o.folded ?? []), open = o.open ?? new Set();
  const room = Math.max(CARD_MIN + 2 * FRAME_IN, o.width ?? 1200);
  const L = { w: 0, h: 0, cards: [], fields: [], boxes: [], oboxes: [], circles: [], trails: [], order: [], byPath: new Map(), more: [],
    frame: null, band: null, seq: pic.seq, at: pic.at };
  const root = tree(pic.files);
  // The box budget: beyond BOX_BUDGET file boxes the biggest folders fold
  // (the ones the owner opened with l last), so one draw stays quick.
  const auto = new Set();
  {
    const dirs = [], walk = n => { for (const d of n.dirs) if (!d.entry?.folded) { dirs.push(d); walk(d); } };
    walk(root);
    const shown = n => folded.has(n.path) || auto.has(n.path) ? 0 : n.files.length + n.dirs.reduce((a, d) => a + (d.entry?.folded ? 0 : shown(d)), 0);
    const size = new Map(dirs.map(d => [d, filesUnder(d).length]));
    // (A folder the owner opened stays open while others can fold, unless it's too big to draw by itself.)
    const kept = d => open.has(d.path) && size.get(d) <= BOX_BUDGET;
    const order = [...dirs].sort((a, b) => Number(kept(a)) - Number(kept(b)) || size.get(b) - size.get(a) || (a.path < b.path ? -1 : 1));
    for (const d of order) {
      if (shown(root) <= BOX_BUDGET) break;
      if (!folded.has(d.path) && !auto.has(d.path) && ![...auto].some(x => d.path.startsWith(x + "/"))) auto.add(d.path);
    }
    for (const x of auto) folded.add(x);
    // The folder budget: past FOLDER_BUDGET folder boxes, the open folder with the most of them
    // under it folds, again and again (each fold hides all of them).
    const shut = d => Boolean(d.entry?.folded) || folded.has(d.path);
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
  const topOf = (list, keep) => { let t = 0; for (const f of list) if (keep(f)) t = Math.max(t, f.score ?? 0); return t; };
  const topFile = topOf(all, f => !f.folder), topDir = topOf(all, f => f.folder), topOut = topOf(pic.outside ?? [], () => true);

  const isFolded = n => Boolean(n.entry?.folded) || folded.has(n.path);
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
    // The project's folded folders stack in a column on the right, beside
    // its other folders (the mockup's target and .git), when there's room.
    const shut = n.dirs.filter(isFolded), open = n.dirs.filter(d => !isFolded(d));
    const colW = Math.max(CARD_MIN, Math.min(520 * U, inner * 0.3));
    const side = depth === 0 && shut.length > 0 && open.length > 0 && inner >= colW + CARD_GAP_X + CARD_MIN;
    const left = side ? inner - colW - CARD_GAP_X : inner;
    const dirs = side ? open : [...open, ...shut];
    const subs = dirs.map(d => measure(d, left, depth + 1));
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
  const item = (o) => { L.byPath.set(o.path, o); L.order.push(o); return o; };
  function placeFile(f, x, y, depth) {
    const s = f.did ? bright(now - (f.last ?? 0)) : 0;
    const it = item({ kind: "file", id: `file:${f.path}`, path: f.path, name: baseName(f.path), x, y, w: TW, h: TH, entry: f,
      did: f.did ?? null, s, hot: Boolean(f.did) && now - (f.last ?? 0) < 1000, bar: share(f.score ?? 0, topFile), gone: f.gone ?? null,
      sensitive: isSensitive(f), depth });
    L.boxes.push(it);
  }
  function placeField(it) {
    const e = it.entry, cells = e.cells ?? [], color = e.did ? KIND[e.did] : DIM;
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
    const n = m.n, depth = m.depth ?? 0;
    if (depth === 0) {
      L.frame = { x, y, w: m.w, h: m.h, title: pic.space?.folder ?? "" };
    } else {
      const e = m.folded ? m.e : (n.entry ?? { path: n.path, folder: true });
      const did = e.did ?? null, s = did ? bright(now - (e.last ?? 0)) : 0;
      const it = item({ kind: m.folded ? "folded" : "card", id: `dir:${n.path}`, path: n.path, name: baseName(n.path), x, y, w: m.w, h: m.h,
        entry: e, did, s, hot: Boolean(did) && now - (e.last ?? 0) < 1000, bar: share(e.score ?? 0, topDir), depth,
        count: m.folded ? (e.count === null ? null : e.count ?? 0) : countUnder(n), more: m.folded ? Boolean(e.more) : countMore(n), gone: e.gone ?? null,
        mine: Boolean(e.mine) && !auto.has(n.path), auto: auto.has(n.path), node: n });
      L.cards.push(it);
      if (m.folded) { placeField(it); return; }
    }
    for (const k of m.kids) place({ ...k.s, depth: depth + 1 }, x + k.x, y + k.y);
    const list = depth === 0 && n.files.length > BOX_BUDGET ? n.files.slice(0, BOX_BUDGET - 1) : n.files;
    list.forEach((f, i) => placeFile(f, x + m.pad + (i % m.cols) * (TW + HG), y + m.filesAt + Math.floor(i / m.cols) * (TH + VG), depth + 1));
    if (list.length < n.files.length) {
      const i = list.length;
      L.more.push({ id: "more:files", kind: "more", count: n.files.length - list.length, x: x + m.pad + (i % m.cols) * (TW + HG),
        y: y + m.filesAt + Math.floor(i / m.cols) * (TH + VG), w: TW, h: TH, what: "files in the project's own folder" });
    }
  }
  const frame = measure(root, room, 0);
  place({ ...frame, depth: 0 }, 0, 0);

  // ---- outside: a dashed band under the frame, its boxes in rows.
  const bw = frame.w, inner = bw - 2 * FRAME_IN, ow = Math.min(OTW, inner), ocols = fitCols(inner, ow);
  const every = pic.outside ?? [], outs = every.length > OUT_MAX ? every.slice(0, OUT_MAX - 1) : every;
  const orows = Math.ceil((outs.length + (outs.length < every.length ? 1 : 0)) / ocols);
  const by = frame.h + BAND_GAP, bh = orows ? BAND_TITLE + gridH(orows) + BAND_BOTTOM : BAND_TITLE + BAND_BOTTOM / 2;
  L.band = { x: 0, y: by, w: bw, h: bh, hidden: pic.hidden_reads ?? 0 };
  outs.forEach((f, i) => {
    const x = FRAME_IN + (i % ocols) * (ow + HG), y = by + BAND_TITLE + Math.floor(i / ocols) * (OTH + VG);
    const s = bright(now - (f.last ?? 0));
    const it = item({ kind: "out", id: `out:${f.path}`, path: f.path, name: f.path, x, y, w: ow, h: OTH, entry: f, did: f.did ?? "read", s,
      hot: now - (f.last ?? 0) < 1000, bar: share(f.score ?? 0, topOut), count: f.count ?? null, sensitive: isSensitive(f), gone: f.gone ?? null, depth: 2 });
    L.oboxes.push(it);
  });
  if (outs.length < every.length) {
    const i = outs.length;
    L.more.push({ id: "more:outside", kind: "more", count: every.length - outs.length, x: FRAME_IN + (i % ocols) * (ow + HG),
      y: by + BAND_TITLE + Math.floor(i / ocols) * (OTH + VG), w: ow, h: OTH, what: "places outside" });
  }
  L.w = bw;
  L.h = by + bh;

  // ---- circles: at the bottom right of their last file, several on one box side by side.
  const where = p => {
    if (p == null) return null;
    if (L.byPath.has(p)) return L.byPath.get(p);
    // A file inside a folder the owner folded shows in that folder's box.
    for (let up = parentOf(p); up; up = parentOf(up)) { const c = L.byPath.get(up); if (c && c.kind === "folded") return c; }
    return null;
  };
  L.where = where;
  const anchor = it => it.kind === "folded"
    ? { x: it.x + it.w / 2, y: it.y + TITLE + (it.h - TITLE - BPAD) / 2 }
    : { x: it.x + it.w - 28 * U, y: it.y + it.h - 26 * U };
  const alarmed = new Set((pic.alerts ?? []).map(a => a.proc));
  const onBox = new Map();
  const onMap = pr => pr.running || (pr.ended != null && now - pr.ended < KEEP_MS);
  for (const pr of pic.procs ?? []) {
    if (!onMap(pr)) continue;
    const it = where(pr.at);
    if (!it) continue;
    const list = onBox.get(it) ?? [];
    list.push(pr);
    onBox.set(it, list);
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
  // Ended ones first (under), then running ones, in the engine's order.
  const shown = (pic.procs ?? []).filter(pr => spot.has(pr.id));
  const order = [...shown.filter(pr => !pr.running), ...shown.filter(pr => pr.running)];
  for (const pr of order) {
    const p = spot.get(pr.id), color = familyColor(pr, pic.space?.agents);
    const c = { id: pr.id, pr, x: p.x, y: p.y, on: p.it, color, running: Boolean(pr.running), alert: alarmed.has(pr.id),
      count: pr.count ?? 1, head: [], below: p.below, tag: p.tag };
    // Its name tag, centred on it but kept inside the map.
    c.tagW = Math.min(textW(pr.name, 12 * U) + 16 * U, 160 * U);
    const left = Math.max(2, Math.min(L.w - c.tagW - 2, c.x - c.tagW / 2));
    c.tagDx = left - (c.x - c.tagW / 2);
    L.circles.push(c);
    if (!pr.outside) trail(c, pr);
  }
  function trail(c, pr) {
    const pts = [];
    for (const [path, t] of pr.trail ?? []) {
      const it = where(path);
      if (!it) continue;
      if (pts.length && pts[pts.length - 1].it === it) { pts[pts.length - 1].t = Math.max(pts[pts.length - 1].t, t); continue; }
      pts.push({ it, t, ...anchor(it) });
    }
    if (!pts.length) return;
    const last = pts[pts.length - 1];
    if (last.it === c.on) { last.x = c.x; last.y = c.y; } else pts.push({ it: c.on, t: now, x: c.x, y: c.y });
    const n = pts.length - 1, steps = [], crumbs = [];
    const dim = c.running ? 1 : 0.45;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[i + 1], len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len < 1) continue;
      const t = (i + 1) / n, age = now - q.t, fresh = 0.4 + 0.6 * Math.max(0, 1 - Math.max(0, age) / 30000);
      const b = len < 2 * STEP ? 0 : (i % 2 ? -0.12 : 0.12), ctl = bow(p, q, b);
      const d = (1.6 + 3.2 * t) * U, op = Math.min(1, (0.15 + 0.8 * t) * fresh * dim);
      let end = q, ctlEnd = ctl;
      if (i === n - 1) {
        // Round dots beside the circle (a few: they move with it); the dashes stop short of them.
        const back = backFromEnd(p, ctl, q, HEAD_GAP, STEP, 3);
        c.head = back.out.map((v, k) => ({ dx: v.x - q.x, dy: v.y - q.y, r: (2.8 - 0.35 * k) * U, o: Math.min(1, (0.95 - 0.12 * k) * fresh * dim) }));
        const cut = back.total - HEAD_GAP - STEP * Math.max(0, c.head.length - 0.5);
        if (cut <= STEP / 2) { end = null; } else {
          const tc = back.tOf(cut);
          end = at(p, ctl, q, tc);
          ctlEnd = { x: p.x + (ctl.x - p.x) * tc, y: p.y + (ctl.y - p.y) * tc };
        }
      }
      // A circle with an alert (cat on the key): its trail turns red toward it.
      const color = c.alert ? mix(c.color, RED, t) : c.color;
      if (end) steps.push({ x0: p.x, y0: p.y, cx: ctlEnd.x, cy: ctlEnd.y, x1: end.x, y1: end.y, d, gap: Math.max(1, STEP - d), o: op, color });
      crumbs.push({ x: p.x, y: p.y, o: Math.min(1, (0.35 + 0.55 * (i / Math.max(1, n))) * fresh * dim),
        color: c.alert ? mix(c.color, RED, i / Math.max(1, n)) : c.color });
    }
    if (c.alert) for (const h of c.head) h.color = RED;
    // A long trail (up to 50): its newest steps one path each, the older ones in one path of
    // their own (their size and brightness the oldest kept one's), round dots on the newest only.
    let older = null;
    if (steps.length > TRAIL_PATHS) {
      const old = steps.splice(0, steps.length - TRAIL_PATHS);
      older = { segs: old.map(st => [st.x0, st.y0, st.cx, st.cy, st.x1, st.y1]), d: old[0].d, gap: old[0].gap,
        o: Math.max(...old.slice(-8).map(st => st.o)), color: old[old.length - 1].color };
      crumbs.splice(0, crumbs.length - TRAIL_PATHS);
    }
    if (steps.length || crumbs.length) L.trails.push({ id: c.id, color: c.color, steps, crumbs, older });
  }
  return L;
}
