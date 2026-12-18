// Pointing (part PT of the flow redesign, contract.md "Pointing (one rule; phase 1)"; the reference behaviour:
// ~/.local/state/comet-dev/manim/hover.py linked() and real_view.py frame()). Whatever the pointer rests on lights
// everything linked to it and the rest fades, one rule for the tree, both Inspectors and the flow:
// - a process row (the comet list's, a picked comet's children, a box's who, a head on the map): it and its family (the
//   processes under it now, by id: its own id and every id that starts with it and "/"), their exits, cables, heads,
//   sparks, and every row they touched (tree rows and files Inspector rows);
// - a files Inspector row: that file's tree row and every process that touched it (its `who`);
// - a tree row: everything inside it (its rows and the files under its path) and every process that touched any of it.
// Lit parts stay at 1; a lit row's parent folders at UP; everything else FADED; alerts (sensitive rows and files, red)
// never fade; the part pointed at is always lit. Leaving, everything eases back to 1.
// While the pointer is on a list or the tree, that part holds still (holdList, heldTree): a list keeps its order (new
// rows wait, rows gone keep their last words), the tree keeps its places (new rows wait in the deepest held folder,
// rows whose ticks ran out stay in place without their light); leaving, everything takes the new layout.
// Pure: no Herdr calls. main.js says what's pointed at (Pointing.set), hands each new layout over (Pointing.take) and
// reads the levels: fadeAt (the target: divs fade to it natively, POINT_FADE) and fadeNow (the level this frame: the
// flow's paths, which can't take an opacity, are drawn again each frame of the ease by the flow's one timer).

// The levels: what isn't linked, a lit row's parent folders.
// ((SHOW-M) A library row's most when lit: half.)
import { LIB_LEVEL } from "./look.js";
// ((ROWLIFE-2C) Row life's floor: a change never brings dead rows back.)
import { alive } from "./rowlife.js";
// ((SHOW-M2) The picture's library paths (one Set a picture, made once).)
import { libPaths } from "./flow.js";
import { alarmOf, procEntry } from "./lens.js";
export const FADED = 0.22, UP = 0.8;
// How long a fade takes each way (ms) and its curve: a div's native transition; fadeNow eases the same way.
export const POINT_MS = 250;
export const POINT_FADE = Object.freeze({ duration: POINT_MS, easing: "ease-out" });
// How long the pointer rests on something before its light changes (a sweep down a list lights nothing on the way),
// and how long the tree stays held after the pointer left its last row (crossing the gap between two rows).
export const POINT_DWELL_MS = 80, TREE_GRACE_MS = 250;
// The levels step a frame at a time in these steps (a path's paint is kept per level: draw.js pathPaint).
const STEP = 100;
const easeOut = u => 1 - (1 - u) * (1 - u);

/** What hover entry {el, it} names for pointing, or null: a process row ("proc", its id), a files Inspector row or a
 * picked comet's file row ("file", its path), a tree row ("row", its key), a head on the map ("proc"). */
export function pointOf(el, it) {
  const id = String(el ?? "");
  if (/^insp-(proc|child|who):/.test(id)) return it?.kind === "circle" && it.pid != null ? { kind: "proc", ref: String(it.pid) } : null;
  if (id.startsWith("files-row:")) return { kind: "file", ref: id.slice(10) };
  if (id.startsWith("insp-file:")) return { kind: "file", ref: id.slice(10) };
  if (id.startsWith("row:")) return it?.key != null ? { kind: "row", ref: String(it.key) } : null;
  if (id.startsWith("core:") && it?.kind === "circle") return { kind: "proc", ref: id.slice(5) };
  // ((H2) The history halves: a history process ("proc", its id), a history file ("file", its path); the moment
  // column's rows name their file.)
  if (id.startsWith("insp-hist:")) return it?.pid != null ? { kind: "proc", ref: String(it.pid), hist: true } : null;
  if (id.startsWith("files-hist:")) return { kind: "file", ref: id.slice(11), hist: true };
  if (id.startsWith("moment-row:") && typeof it?.path === "string") return { kind: "file", ref: it.path };
  return null;
}
// The deepest hover that names something (HOVERS: main.js's {it, depth, el}), as pointOf says; null: none.
export function pointedOf(hovers) {
  let best = null, P = null;
  for (const h of hovers ?? []) { const p = pointOf(h.el, h.it); if (p && (!best || h.depth >= best.depth)) { best = h; P = p; } }
  return P;
}
export const samePoint = (a, b) => (a ?? null) === (b ?? null) || Boolean(a && b && a.kind === b.kind && a.ref === b.ref);

/** The touches behind layout L (tree mode) of picture PIC, worked out once a layout: by each alive path the map shows
 * (L.rowOf), the processes that touched it during its life on the map now (its entry's `who`, each process's last touch
 * at SINCE(path) or after: the reference counts a file's touches since it last came back on the map, hover.py's alive);
 * by process, the alive paths it touched so; the sensitive paths (and those an alert names); each row's place in L.rows.
 * SINCE: path -> ms (main.js: view.js Health.since); absent, or a `who` without its times, every toucher counts. */
// ((P3) OWN: the programs' own files (the visible set's `folded`, null: none): no tree rows, but files Inspector rows while
// they live (files.js filesAll: their last touch within L's row life), so those are linked as the alive paths are.)
export function touchesOf(L, pic, since = null, own = null) {
  const by = new Map(), of = new Map(), sens = new Set(), at = new Map(), rowOf = L?.rowOf instanceof Map ? L.rowOf : new Map();
  const life = (Number(L?.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000, now = Number(L?.now) || 0;
  const ownLive = e => { if (own === null || !own.has(e.path)) return false; const t = Number.isFinite(e.last) ? e.last : typeof e.gone === "number" ? e.gone : null; return t !== null && alive(t, now, L); };
  // ((ALERT-2Cc, the lead's rule, Dec 15) The paths the tree draws as alerts (L.alarms: while a touch that's more than a
  // details read lives), else the picture's alerts and alarmOf's.)
  const am = L?.alarms instanceof Set ? L.alarms : null;
  if (am !== null) for (const p of am) sens.add(p);
  else for (const a of pic?.alerts ?? []) if (typeof a?.path === "string") sens.add(a.path);
  // ((TRACK-2C) A narrowed view's (L.lens with its target, lens.js narrowLens): its target's touches alone link.)
  const NV = L?.lens?.procs ? L.lens : null;
  for (const list of [pic?.files, pic?.outside]) for (const e0 of list ?? []) {
    const e = NV !== null ? procEntry(e0, NV) : e0;
    if (!e || typeof e.path !== "string") continue;
    // ((MOD-2C4d, the review's issue 1) Kept lit while pointing only when it's an alert (lens.js alarmOf).)
    if (am === null && alarmOf(e)) sens.add(e.path);
    if (!(rowOf.has(e.path) || ownLive(e)) || !Array.isArray(e.who)) continue;
    const ids = [], from = typeof since === "function" ? since(e.path) : -Infinity;
    // ((FP2) A process whose last touch here came before the path's life now: of an earlier life, not linked.)
    for (const w of e.who) if (Array.isArray(w) && typeof w[0] === "string" && !(Number.isFinite(w[3]) && w[3] < from)) {
      ids.push(w[0]);
      const l = of.get(w[0]);
      if (l) l.push(e.path); else of.set(w[0], [e.path]);
    }
    by.set(e.path, ids);
  }
  (L?.rows ?? []).forEach((r, i) => at.set(r.key, i));
  return { L, pic, by, of, sens, at, own };
}

/** Everything linked to P ({kind, ref}) on layout L of picture PIC (T: touchesOf(L, PIC)): {procs (ids), paths (the
 * alive paths lit, for the files Inspector), rows (tree row keys lit), ups (their parent folders not lit)}. */
export function linked(L, pic, P, T = touchesOf(L, pic), H = null) {
  const procs = new Set(), paths = new Set(), rows = new Set(), ups = new Set();
  if (!P || !L) return { procs, paths, rows, ups };
  // ((H2) H: the history's links (main.js histLinks): a history process lights its files at its moment (on the tree once
  // the tree has unfolded them; in the files Inspector live or below the line); a file lights the history processes
  // whose moment holds it too, and a history file every process that touched it.)
  if (H && P.kind === "proc") { const h = H.proc?.(P.ref); if (h) for (const f of h.files ?? []) paths.add(f.path); }
  if (H && P.kind === "file") { for (const id of H.touchers?.(P.ref) ?? []) procs.add(id); const h = H.file?.(P.ref); if (h) { paths.add(P.ref); for (const w of h.who ?? []) procs.add(w.id); } }
  const rowOf = L.rowOf instanceof Map ? L.rowOf : new Map(), row = L.row instanceof Map ? L.row : new Map(), list = L.rows ?? [];
  const alive = p => rowOf.has(p);
  if (P.kind === "proc") {
    const pre = `${P.ref}/`, mine = id => id === P.ref || id.startsWith(pre);
    procs.add(P.ref);
    for (const pr of pic?.procs ?? []) if (typeof pr?.id === "string" && mine(pr.id)) procs.add(pr.id);
    for (const id of T.of.keys()) if (mine(id)) procs.add(id);
    for (const id of procs) for (const p of T.of.get(id) ?? []) paths.add(p);
  } else if (P.kind === "file") {
    if (alive(P.ref)) paths.add(P.ref);
    for (const id of T.by.get(P.ref) ?? []) procs.add(id);
  } else if (P.kind === "row") {
    // (L.rows is depth first: what's inside a row is the run right after it of rows deeper than it.)
    const i = T.at.get(P.ref);
    if (i !== undefined) {
      const r = list[i];
      rows.add(r.key);
      for (const p of r.members ?? []) if (alive(p)) paths.add(p);
      for (let j = i + 1; j < list.length && list[j].depth > r.depth; j++) { rows.add(list[j].key); for (const p of list[j].members ?? []) if (alive(p)) paths.add(p); }
    }
    for (const p of paths) for (const id of T.by.get(p) ?? []) procs.add(id);
  }
  for (const p of paths) { const k = rowOf.get(p); if (k !== undefined) rows.add(k); }
  for (const k of rows) for (let q = row.get(k)?.parent ?? null; q != null && !rows.has(q) && !ups.has(q); q = row.get(q)?.parent ?? null) ups.add(q);
  return { procs, paths, rows, ups };
}

/** What's pointed at and every part's level: main.js keeps one. */
export class Pointing {
  constructor() {
    this.P = null;
    this.lit = null;
    this.T = null;
    this.L = null;
    // ((SHOW-M2) The pointed picture's library paths (flow.js libPaths), null: none.)
    this.libs = null;
    // (fadeNow) Each part's level as last drawn while pointing or easing back: "kind\0ref" -> {from, to, t0, v, d}; when
    // what's pointed at last changed; until when something drawn with fadeNow eases. ((MOD-2C3d, REV-MOD-2C3c finding 3)
    // d: when the part was drawn last; drawn: the newest draw's clock (forget).)
    this.cur = new Map();
    this.changed = -Infinity;
    this.until = -Infinity;
    this.drawn = -Infinity;
    // ((FP2) Since when each path lives on the map now (path -> ms; main.js gives Health.since): its touchers before then
    // aren't linked. Null: every toucher.)
    this.since = null;
    // ((H2) The history's links (linked's H), null: none.)
    this.hist = null;
    // ((P3) The programs' own files linked too (a function giving a Set, null: none).)
    this.own = null;
  }
  // The touches of layout L of picture PIC (kept for that layout).
  // ((P3) OWN(): the programs' own files (main.js: the visible set's `folded`), linked too: the files Inspector lists them.)
  touches(L, pic) { const own = typeof this.own === "function" ? this.own() ?? null : null; if (!this.T || this.T.L !== L || this.T.pic !== pic || this.T.own !== own) this.T = touchesOf(L, pic, this.since, own); return this.T; }
  /** Now pointed at: P ({kind, ref} or null) on layout L of picture PIC at NOW (ms). Whether any level can have changed. */
  set(P, L, pic, now) {
    const was = this.lit;
    this.P = P ?? null;
    this.lit = this.P && L && L.mode === "tree" ? linked(L, pic, this.P, this.touches(L, pic), this.hist) : null;
    if (!this.lit) this.T = null;
    this.L = L ?? null;
    this.libs = this.lit ? libPaths(pic) : null;
    if (Number.isFinite(now)) this.changed = now;
    return Boolean(was) || Boolean(this.lit);
  }
  /** A new layout L (or picture PIC) while pointing: what's linked worked out again on it (new touches light). */
  take(L, pic) {
    this.forget();
    if (!this.P) { this.L = L ?? null; return; }
    this.lit = L && L.mode === "tree" ? linked(L, pic, this.P, this.touches(L, pic), this.hist) : null;
    this.L = L ?? null;
    this.libs = this.lit ? libPaths(pic) : null;
  }
  on() { return Boolean(this.lit); }
  /** The level part KIND REF fades to: "row" (a tree row's key), "file" (a path), "proc" | "cable" (a process id). */
  fadeAt(kind, ref) {
    const lit = this.lit;
    if (!lit) return 1;
    const P = this.P;
    if (P && String(ref) === P.ref && (kind === P.kind || (P.kind === "proc" && kind === "cable"))) return 1;
    switch (kind) {
      case "row": {
        // ((SHOW-M, show-contract.md §4.1) A library row lit by pointing goes no higher than half (LIB_LEVEL).)
        if (lit.rows.has(ref)) return this.L?.row?.get?.(ref)?.lib ? LIB_LEVEL : 1;
        if (this.L?.row?.get?.(ref)?.sens) return 1;
        return lit.ups.has(ref) ? UP : FADED;
      }
      // ((SHOW-M) A library file at half, as its tree row. ((SHOW-M2, the review's finding 2) By the picture's own entry
      // (libPaths): a file inside a folded busy folder hangs on the folder's row, never a library one.)
      case "file": { if (this.T?.sens.has(ref)) return 1; if (!lit.paths.has(ref)) return FADED; return this.libs?.has(ref) ? LIB_LEVEL : 1; }
      case "proc": case "cable": return lit.procs.has(String(ref)) ? 1 : FADED;
    }
    return 1;
  }
  /** Part KIND REF's level at NOW (ms): eased from what it was last drawn at to fadeAt's, over POINT_MS from when that
   * changed (seen first at NOW: the parts that read it are drawn again at the change). For what's drawn each frame. */
  fadeNow(kind, ref, now) {
    const to = this.fadeAt(kind, ref), k = `${kind}\u0000${ref}`;
    this.drawn = now;
    let s = this.cur.get(k);
    if (!s) {
      if (to === 1 && !this.lit) return 1;
      // (First drawn within POINT_MS of the change: it was there at 1 and eases from the change; later: a new part, shown
      // at its level at once.)
      const fresh = now - this.changed < POINT_MS && to !== 1;
      s = fresh ? { from: 1, to, t0: this.changed, v: 1, d: now } : { from: to, to, t0: now, v: to, d: now };
      this.cur.set(k, s);
      if (fresh) this.until = Math.max(this.until, this.changed + POINT_MS);
    } else {
      s.d = now;
      if (s.to !== to) { s.from = s.v; s.to = to; s.t0 = now; this.until = Math.max(this.until, now + POINT_MS); }
    }
    const u = Math.max(0, Math.min(1, (now - s.t0) / POINT_MS));
    s.v = u >= 1 ? s.to : Math.round((s.from + (s.to - s.from) * easeOut(u)) * STEP) / STEP;
    if (u >= 1 && s.to === 1 && !this.lit) this.cur.delete(k);
    return s.v;
  }
  /** ((MOD-2C3d, REV-MOD-2C3c finding 3) The parts not drawn for POINT_MS before the newest draw, their ease done, let go
   * (take: each new layout). While the pointer rested on something, every cable, head and spark drawn kept its entry:
   * under his reel ~90 more a minute, ~5,000 an hour (~2 MB of node heap). A part drawn again later starts at its level,
   * as a new one does. By the draws' own clock (the flow's), so a still flow, drawn last long ago, keeps what it drew. */
  forget() {
    const D = this.drawn;
    if (!this.cur.size || !Number.isFinite(D)) return;
    for (const [k, s] of this.cur) if (D - s.d >= POINT_MS && D - s.t0 >= POINT_MS) this.cur.delete(k);
  }
  /** Whether something drawn with fadeNow still eases at NOW (the flow's timer goes on for it). */
  easing(now) {
    if (now < this.until) return true;
    // (All settled: nothing pointed at, every part back at 1, nothing kept.)
    if (!this.lit && this.cur.size) this.cur.clear();
    return false;
  }
}

// ---- holds

/** A list held still: its rows' ids in order now (ROWS, ID: a row's id), their last words. */
export const listHold = (rows, id = r => r.id) => ({ ids: rows.map(id), last: new Map(rows.map(r => [id(r), r])) });
/** ROWS (a list's rows now) as held list H shows them: in H's order, each with its words now (or, gone, its last ones),
 * new ones left out until H ends; KEEP: fields kept from when the hold began (a comet row's indent). */
export function holdList(rows, H, id = r => r.id, keep = null) {
  if (!H) return rows;
  const now = new Map(rows.map(r => [id(r), r])), out = [];
  for (const k of H.ids) {
    const was = H.last.get(k), r = now.get(k) ?? was;
    if (!r) continue;
    const shown = keep && was && r !== was ? { ...r, ...Object.fromEntries(keep.map(f => [f, was[f]])) } : r;
    if (now.has(k)) H.last.set(k, r);
    out.push(shown);
  }
  return out;
}

// A row's fields that are its place, its shape and its name (held); the rest is its light (taken from the layout now).
const PLACE = new Set(["id", "key", "path", "root", "depth", "kind", "name", "open", "canOpen", "group", "bold", "engine", "parent", "x", "y", "w", "h", "inp", "out", "guideX", "cut", "members"]);
// What a held row shows once its row has gone from the layout now (its ticks ran out): in place, without its light.
// ((FIX-2Cz3, item 2; REV-FIX-2Cz's issue 2) Its red too (sens, sensIn): cat's .env stayed red at full past its end, ⚠ 0. It's
// drawn dead (life.js lifeOf: `dead`), as the counts leave it out.)
const OUT = { by: null, color: null, did: null, gone: null, ticks: 0, meter: 0, goal: 0, dead: true, held: false, unlit: true, sens: false, sensIn: false };

/** The tree held still from layout L (tree mode; KEY: what arranged it: the nesting, the open folders, the group
 * switch, Dead boxes, the space): its rows' places copied (the layouts after it keep and move their own rows). */
export function treeHold(L, key) {
  const rows = (L?.rows ?? []).map(r => ({ ...r, inp: { ...r.inp }, out: { ...r.out } }));
  return { key, rows, row: new Map(rows.map(r => [r.key, r])), prism: L?.prism ? { ...L.prism, inp: { ...L.prism.inp } } : null,
    pillar: L?.pillar ? { ...L.pillar, out: { ...L.pillar.out } } : null, tree: L?.tree ? { ...L.tree } : null, w: L?.w ?? 0, h: L?.h ?? 0, used: false };
}
/** Layout REAL (the tree laid out now) as hold H shows it: H's rows at their places, each lit as its row in REAL is (by
 * key) or, gone from it, without its light; every alive path on the deepest held row its row in REAL sits in (new rows
 * wait there); the pillars and bounds H's. */
export function heldTree(H, real) {
  const rowOf = new Map(), members = new Map(), held = H.row, rr = real.row instanceof Map ? real.row : new Map();
  const keyOf = k => { for (let q = k, n = 0; q != null && n < 512; q = rr.get(q)?.parent ?? null, n++) if (held.has(q)) return q; return null; };
  const seen = new Map();
  for (const [p, k] of real.rowOf ?? []) {
    let hk = seen.get(k);
    if (hk === undefined) { hk = keyOf(k); seen.set(k, hk); }
    if (hk == null) continue;
    rowOf.set(p, hk);
    const m = members.get(hk);
    if (m) m.push(p); else members.set(hk, [p]);
  }
  // ((FIX-2Cz4, item 3) A held folder gone from the layout now because a chain took it in (its folder holds one folder alone
  // now: tree.js lays the run out as one row, `cfg/prod/` where cfg/ and prod/ were) lit as that row is: it lives on in it, red
  // over a live alert. As OUT it was drawn dead and plain while cfg/prod/.env lived on, red, under it.)
  let inChain = null;
  const chained = k => {
    if (inChain === null) { inChain = new Map(); for (const q of real.rows ?? []) if (Array.isArray(q.chain)) for (const c of q.chain) if (!inChain.has(c)) inChain.set(c, q); }
    return inChain.get(k) ?? null;
  };
  for (const r of H.rows) {
    const now = rr.get(r.key) ?? (r.kind === "dir" ? chained(r.key) : null), folded = r.folded;
    if (now) { for (const f in now) if (!PLACE.has(f)) r[f] = now[f]; }
    else Object.assign(r, OUT);
    r.members = members.get(r.key) ?? [];
    if (Boolean(folded > 0) !== Boolean(r.folded > 0)) delete r.cut;
  }
  H.used = true;
  const where = p => {
    if (p == null) return null;
    const k = rowOf.get(p);
    if (k !== undefined) return held.get(k) ?? null;
    const r = real.where?.(p);
    const hk = r ? keyOf(r.key) : null;
    return hk == null ? null : held.get(hk) ?? null;
  };
  return { ...real, rows: H.rows, row: held, order: H.rows, rowOf, where, prism: H.prism, pillar: H.pillar, tree: H.tree, w: H.w, h: H.h,
    byPath: new Map(H.rows.filter(r => r.path != null).map(r => [r.path, r])), circles: [], comets: undefined, held: true,
    // (Never a layout before for tree.js: its rows aren't the tree's own.)
    shape: null, relight: undefined };
}
