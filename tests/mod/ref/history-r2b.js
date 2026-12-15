// (H2, round 2: contract.md "Dec 11 2026, round 2", History; the spec's video 24) History per comet view, in memory.
// Every process that touched a file moves below its Inspector's line when it ends (or leaves the picture), every file
// when its row's life runs out (shared comet.rowlife after its last touch, the tree's own rule) and it isn't on the
// tree any more; each stays the History setting's time after it moved (shared comet.history: off | 10 s ... 30 min,
// 5 min by default), newest first. Each space of a view keeps its own (main.js hands over every picture of each:
// take), a clear (the 🧹) forgets what moved before it, and caps keep a long build from filling memory. A history
// process keeps its files at that moment (those it touched in its last row life before it ended: the moment column
// and the tree's lights read them); a history file keeps who touched it (hover lights and words). Pure: no Herdr calls.
import { ago, num } from "./look.js";

export const HISTORY = "comet.history", ROW_LIFE = "comet.rowlife";
// The History setting's steps (seconds; 0 is off) and its default; Row life's default (T2's setting, seconds).
export const HISTORY_STEPS = [0, 10, 30, 60, 120, 300, 600, 1800], HISTORY_DEFAULT = 300, ROW_LIFE_DEFAULT = 10;
// Caps: a history process's files kept (the rest counted), a space's history processes and files, the view's paths in
// all (each process's files and every file; past it the oldest go first).
export const HIST_PATHS = 2000, HIST_PROCS = 1000, HIST_FILES = 2000, HIST_TOTAL = 20000;
// The kinds a row shows, left to right (files.js FILES_KINDS).
export const HIST_KINDS = ["read", "write", "new", "gone"];

// Seconds from a value as the settings window may write it: off/false/0, a number of seconds, "30 s", "5 min".
function secsOf(v, fallback) {
  if (v === false || v === "off" || v === 0) return 0;
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : fallback;
  const m = typeof v === "string" ? /^\s*(\d+(?:\.\d+)?)\s*(s|sec|min|m|h)?\s*$/.exec(v) : null;
  if (!m) return fallback;
  const n = Number(m[1]), u = m[2] ?? "s";
  return u === "h" ? n * 3600 : u === "min" || u === "m" ? n * 60 : n;
}
/** The History setting in seconds (0: off). */
export const historyOf = v => secsOf(v && typeof v === "object" ? v.s ?? v.secs ?? v.value : v, HISTORY_DEFAULT);
/** Row life in seconds (at least 1). */
export const rowLifeOf = v => Math.max(1, secsOf(v && typeof v === "object" ? v.s ?? v.value : v, ROW_LIFE_DEFAULT) || ROW_LIFE_DEFAULT);
/** How long until a history row YOUNG ms old reads otherwise (agoOf: its seconds under a minute, then its minutes). */
export function ageTickMs(young) {
  const s = Math.round(Math.max(0, young) / 1000);
  if (s < 59) return (s + 0.5) * 1000 - young + 1;
  return ((Math.floor(s / 60) + 1) * 60 - 0.5) * 1000 - young + 1;
}
/** How long ago, as a history row reads it: "0 s ago", "42 s ago", "1 min ago". */
export const agoOf = ms => { const a = ago(ms); return a === "now" ? "0 s ago" : `${a} ago`; };

// Whether a process touched a file (wrappers and idle parents never enter the history).
export const touchedProc = pr => (Array.isArray(pr?.files) && pr.files.length > 0) || typeof pr?.at === "string";
// When entry E was last touched (its delete when it's gone and has no other time), null: never.
const lastOf = e => Number.isFinite(e?.last) ? e.last : typeof e?.gone === "number" ? e.gone : null;
const touchedFile = e => Boolean(e?.did || e?.gone || e?.sensitive || (Array.isArray(e?.who) && e.who.length));
const kindsList = n => HIST_KINDS.filter(k => n[k] > 0).map(k => ({ k, n: n[k] }));
// Each file entry of PIC by path (made once a take, only when something moves).
const indexOf = pic => { const m = new Map(); for (const l of [pic?.files, pic?.outside]) for (const e of l ?? []) if (e && typeof e.path === "string") m.set(e.path, e); return m; };

// One kind done once (most of a build's files), shared by every row that has it.
const ONCE = Object.freeze({ read: Object.freeze([Object.freeze({ k: "read", n: 1 })]), write: Object.freeze([Object.freeze({ k: "write", n: 1 })]), new: Object.freeze([Object.freeze({ k: "new", n: 1 })]) });
/** Process PR's files at moment WHEN (ms): those it touched in the LIFE ms before (its row life), each {path, kinds
 * [{k, n}], at, sens}, alerts first, then the newest first; at most HIST_PATHS ({files, more}). BYPATH: indexOf(pic).
 * (A build's 3,600 files at a hover: one pass, no arrays per file, and the order by a native sort of numbers (each key
 * the file's place in the order and its index): Herdr's engine calls a sort's comparator slowly.) */
export function filesAt(pr, byPath, when, life) {
  const list = Array.isArray(pr?.files) ? pr.files : [], from = Number.isFinite(when) && Number.isFinite(life) ? when - life : -Infinity;
  // (First its order alone, from each file's own time in the process's list (the engine's: its last touch of it), alerts
  // first: no objects yet; then the HIST_PATHS first in that order made whole.)
  // ((ALERT-2Ce, applied to the reference: REV-ALERT-2Cc's finding 2, lens.js alarmBy) TRI: each file's triangle, which
  // orders the alerts first too: a sensitive file's, but for a program with no row of its own in an entry with rows
  // (comet-core's cap pushed it out), whose triangle is only for its deletion of the file (its own time its last touch)
  // inside the window.)
  const pick = [], es = [], ats = [], tri = [];
  const triOf = (e, at) => {
    if (!e?.sensitive) return false;
    const who = Array.isArray(e.who) ? e.who : null;
    if (who === null || !who.length) return true;
    for (const w of who) if (Array.isArray(w) && w[0] === pr.id) return true;
    const g = typeof e.gone === "number" ? e.gone : lastOf(e);
    return Boolean(e.gone && lastOf(e) !== null && at >= lastOf(e)) && Number.isFinite(g) && g >= from;
  };
  let top = -Infinity;
  for (let i = 0; i < list.length; i++) {
    const f = list[i], path = Array.isArray(f) ? f[0] : null;
    // ((MOD-2C4, applied to the reference) The space's own folder's entry is at "": a path as any.)
    if (typeof path !== "string" || (!path && byPath.get(path)?.folder !== true)) continue;
    const at = Number.isFinite(f[2]) ? f[2] : -Infinity;
    if (at > -Infinity && at < from) continue;
    pick.push(i); es.push(byPath.get(path)); ats.push(at); tri.push(triOf(es[es.length - 1], at));
    if (at > top) top = at;
  }
  const n = pick.length, keys = new Float64Array(n), SPAN = 1e11, B = 16384, order = new Array(n);
  if (n <= B) {
    for (let j = 0; j < n; j++) { const age = ats[j] === -Infinity ? SPAN : Math.min(SPAN, Math.max(0, Math.round(top - ats[j]))); keys[j] = ((tri[j] ? 0 : SPAN + 1) + age) * B + j; }
    keys.sort();
    for (let j = 0; j < n; j++) order[j] = keys[j] % B;
  } else {
    for (let j = 0; j < n; j++) order[j] = j;
    order.sort((a, b) => (Number(tri[b]) - Number(tri[a])) || (ats[b] - ats[a]) || a - b);
  }
  const keep = Math.min(n, HIST_PATHS), out = new Array(keep);
  for (let q = 0; q < keep; q++) {
    const j = order[q], f = list[pick[j]], path = f[0], e = es[j], who = Array.isArray(e?.who) ? e.who : null;
    let at = ats[j], r = 0, wr = 0, nw = 0, mine = false;
    if (who) for (let k = 0; k < who.length; k++) {
      const w = who[k];
      if (!Array.isArray(w) || w[0] !== pr.id) continue;
      mine = true;
      const c = Math.max(1, Number(w[2]) || 0);
      if (w[1] === "read") r += c; else if (w[1] === "write") wr += c; else if (w[1] === "new") nw += c;
      if (Number.isFinite(w[3]) && w[3] > at) at = w[3];
    }
    if (!mine) { const c = Math.max(1, Number(f[1]) || 1); if (e?.did === "write") wr = c; else if (e?.did === "new") nw = c; else r = c; }
    // (Deleted by it: gone, and its own last touch is the file's last. One kind done once: a shared list.)
    const gone = Boolean(e?.gone && lastOf(e) !== null && at >= lastOf(e));
    let kinds = !gone && r + wr + nw === 1 ? ONCE[r ? "read" : wr ? "write" : "new"] : null;
    if (!kinds) {
      kinds = [];
      if (r) kinds.push({ k: "read", n: r });
      if (wr) kinds.push({ k: "write", n: wr });
      if (nw) kinds.push({ k: "new", n: nw });
      if (gone) kinds.push({ k: "gone", n: 1 });
    }
    out[q] = { path, kinds, at: at > -Infinity ? at : null, sens: tri[j] };
    // ((MOD-2C4, applied to the reference) A folder's own entry: its name written with its slash.)
    if (e?.folder && !e.folded) out[q].dir = true;
  }
  return { files: out, more: n - keep };
}
// A process's words: its name and count, its command line (the hint bar's), when it started.
const procBits = pr => ({ id: pr.id, name: String(pr.name ?? ""), count: Math.max(1, Number(pr.count) || 1), started: Number.isFinite(pr.started) ? pr.started : null,
  cmd: Array.isArray(pr.argv) && pr.argv.length ? pr.argv.map(String).join(" ") : String(pr.name ?? "") });
/** A history process: PR ended at END (ms), its files then (filesAt), its colour from COLOR(id) (main.js: its hue). */
// ((MD, applied to the reference) Process PR's files as its own list is, from every entry's `who` in PIC (halves.js
// whoFiles' rule), by path; its own list when no entry has a `who` row or none names it.)
function whoAfresh(pic, pr) {
  let any = false;
  const m = new Map();
  for (const l of [pic.files, pic.outside]) for (const e of l ?? []) {
    const who = e?.who;
    // ((MOD-2C4, applied to the reference) A folder's own entry with a touch counts as a file's; a plain one (no touch) not.)
    if (!Array.isArray(who) || typeof e.path !== "string" || (e.folded && !e.did) || (e.folder && !e.folded && lastOf(e) === null)) continue;
    for (const w of who) {
      if (!Array.isArray(w)) continue;
      any = true;
      if (w[0] !== pr.id) continue;
      const t = Number.isFinite(w[3]) ? w[3] : -Infinity, n = Math.max(1, Number(w[2]) || 1), f = m.get(e.path);
      if (f) { f[1] += n; if (t > f[2]) f[2] = t; } else m.set(e.path, [e.path, n, t]);
    }
  }
  if (!any || !m.size) return Array.isArray(pr.files) ? pr.files : [];
  return [...m.values()].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
}
// ((MD, applied to the reference) Its words count every file in PF (whoAfresh) touched in its last LIFE ms before END.)
function moreAfresh(h, pf, end, life) {
  const from = Number.isFinite(end) && Number.isFinite(life) ? end - life : -Infinity;
  const n = pf.filter(f => !(f[2] > -Infinity && f[2] < from)).length;
  if (n > h.files.length + (h.more ?? 0)) h.more = n - h.files.length;
  return h;
}
export function procEntry(pr, end, byPath, life, color) {
  const { files, more } = filesAt(pr, byPath, end, life);
  return { ...procBits(pr), ended: end, files, more, color: typeof color === "function" ? color(pr.id) ?? null : null };
}
/** A history file: entry E last touched at LAST, its row's life out at MOVED; who touched it ([{id, k, n, at, name}],
 * oldest first), its kinds, its last toucher's colour (COLOR(id)), NAMES(id): a process's name. */
export function fileEntry(e, last, moved, color, names) {
  const who = [], n = { read: 0, write: 0, new: 0, gone: 0 }, kb = {};
  let by = null, byAt = -Infinity;
  for (const w of Array.isArray(e.who) ? e.who : []) {
    if (!Array.isArray(w) || typeof w[0] !== "string") continue;
    const k = w[1] in n ? w[1] : "read", c = Math.max(1, Number(w[2]) || 0), at = Number.isFinite(w[3]) ? w[3] : null;
    n[k] += c;
    who.push({ id: w[0], k, n: c, at, name: typeof names === "function" ? names(w[0]) ?? null : null });
    if ((at ?? -Infinity) >= byAt) { byAt = at ?? -Infinity; by = w[0]; }
    // (Each kind in the colour of the process that did it last.)
    if (!kb[k] || (at ?? -Infinity) >= kb[k].at) kb[k] = { id: w[0], at: at ?? -Infinity };
  }
  if (!who.length && e.did in n) n[e.did] = 1;
  if (e.gone) n.gone = 1;
  who.sort((a, b) => (a.at ?? -Infinity) - (b.at ?? -Infinity));
  const col = id => id && typeof color === "function" ? color(id) ?? null : null;
  // ((MOD-2C4, applied to the reference) A folder's own entry kept as a file's: dir.)
  return { path: e.path, last, moved, kinds: kindsList(n).map(x => ({ ...x, c: col(kb[x.k]?.id) })), who, by, sens: Boolean(e.sensitive), color: col(by), ...(e.folder && !e.folded ? { dir: true } : {}) };
}

// ((SHOW-M2, applied to the reference) What the caps let go, by key, at its time (an end, a move): never taken back while
// it's the same; past the History setting forgotten (none would be taken then).) ((SHOW-M4, applied to the reference) A
// file's key time its touch (Row life moves its move), kept History plus Row life's longest (10 s); the caps take unseen
// alerts last; a longer History setting forgets the keys (its count afresh).)
const newSpace = () => ({ procs: new Map(), files: new Map(), live: new Map(), names: new Map(), cleared: -Infinity, by: null, gone: { procs: new Map(), files: new Map() }, keepWas: null });

/** A comet view's history: by space id, its processes and files below the line. */
export class History {
  constructor() { this.by = new Map(); this.rev = 0; }
  space(id) { let S = this.by.get(id); if (!S) this.by.set(id, S = newSpace()); return S; }
  /** Picture PIC of space SPACE at NOW (ms). O: keep (s, the History setting; 0: nothing kept), life (s, Row life),
   * color(id) (a process's colour), skip(pr) (not a process to keep), alive(path) (on the tree now: the shown space's
   * layout), alerts (the paths of the unseen alerts: kept below the line until seen, whatever the time or a clear).
   * Whether anything below the line changed. */
  take(space, pic, now, o = {}) {
    if (space == null || !pic) return false;
    const keep = Math.max(0, Number(o.keep ?? HISTORY_DEFAULT)) * 1000, life = rowLifeOf(o.life) * 1000, S = this.space(space);
    if (!keep) { const had = S.procs.size + S.files.size; S.procs.clear(); S.files.clear(); S.live.clear(); S.by = null; S.gone = { procs: new Map(), files: new Map() }; S.keepWas = 0; if (had) this.rev++; return had > 0; }
    // ((SHOW-M5, applied to the reference) No fresh count on a longer setting: a key past its time stays while the picture
    // still has its entry at that time (prune).)
    S.pic = pic;
    let byPath = null, changed = false;
    const idx = () => byPath ??= indexOf(pic), seen = new Set();
    for (const pr of Array.isArray(pic.procs) ? pic.procs : []) {
      if (!pr || typeof pr.id !== "string") continue;
      if (pr.name != null && (S.names.has(pr.id) || touchedProc(pr))) S.names.set(pr.id, String(pr.name));
      if (!touchedProc(pr) || o.skip?.(pr)) continue;
      seen.add(pr.id);
      if (pr.running) { S.live.set(pr.id, { pr, pic, seen: now }); continue; }
      S.live.delete(pr.id);
      // ((MD, applied to the reference) An ended process's files from every entry's `who`, worked out afresh each take.)
      const end = Number.isFinite(pr.ended) ? pr.ended : now, was = S.procs.get(pr.id), pf = whoAfresh(pic, pr);
      if (end <= S.cleared || now - end >= keep || (was && was.ended === end && was.n === pf.length) || S.gone.procs.get(pr.id) === end) continue;
      const h = moreAfresh(procEntry(pr, end, idx(), life, o.color), pf, end, life);
      h.n = pf.length;
      S.procs.set(pr.id, h);
      changed = true;
    }
    // (A running one gone from the picture without an end: ended when it was last seen, its files as then.)
    for (const [id, s] of S.live) if (!seen.has(id)) {
      S.live.delete(id);
      if (s.seen > S.cleared && now - s.seen < keep) { S.procs.set(id, moreAfresh(procEntry(s.pr, s.seen, indexOf(s.pic), life, o.color), whoAfresh(pic, s.pr), s.seen, life)); changed = true; }
    }
    for (const l of [pic.files, pic.outside]) for (const e of l ?? []) {
      // ((MOD-2C4, applied to the reference) A folder's own entry too; an engine's fold not.)
      if (!e || typeof e.path !== "string" || (e.folder && e.folded)) continue;
      const last = lastOf(e);
      if (last === null || !touchedFile(e)) continue;
      const moved = last + life, was = S.files.get(e.path), alert = Boolean(o.alerts?.has?.(e.path));
      if (moved > now || o.alive?.(e.path)) { if (was) { S.files.delete(e.path); changed = true; } continue; }
      if ((!alert && (moved <= S.cleared || now - moved >= keep)) || (was && was.last === last && was.alert === alert) || S.gone.files.get(e.path) === last) continue;
      S.files.set(e.path, Object.assign(fileEntry(e, last, moved, o.color, id => S.names.get(id) ?? null), { alert }));
      changed = true;
    }
    // (An alert seen since: kept by the time rule alone from now on.)
    if (o.alerts) for (const h of S.files.values()) if (h.alert && !o.alerts.has(h.path)) { h.alert = false; changed = true; }
    if (this.prune(now, keep)) changed = true;
    if (changed) { S.by = null; this.rev++; }
    return changed;
  }
  /** Everything older than KEEP ms dropped, then the caps (the oldest first). Whether anything went. */
  prune(now, keep) {
    let gone = false, total = 0;
    for (const S of this.by.values()) {
      const still = (w, k, t) => w === "files" ? [...(S.pic?.files ?? []), ...(S.pic?.outside ?? [])].some(e => e?.path === k && (typeof e.last === "number" ? e.last : typeof e.gone === "number" ? e.gone : null) === t)
        : (S.pic?.procs ?? []).some(pr => pr?.id === k && !pr.running && pr.ended === t);
      for (const [w, m] of [["procs", S.gone.procs], ["files", S.gone.files]]) for (const [k, t] of m) if (now - t >= keep + 10_000 && !still(w, k, t)) m.delete(k);
      for (const [id, h] of S.procs) if (now - h.ended >= keep) { S.procs.delete(id); gone = true; }
      for (const [p, h] of S.files) if (!h.alert && now - h.moved >= keep) { S.files.delete(p); gone = true; }
      for (const [m, cap, t, w] of [[S.procs, HIST_PROCS, h => h.ended, "procs"], [S.files, HIST_FILES, h => h.moved, "files"]]) if (m.size > cap) {
        for (const [k, h] of [...m].sort((a, b) => (a[1].alert === true) - (b[1].alert === true) || t(a[1]) - t(b[1])).slice(0, m.size - cap)) { m.delete(k); S.gone[w].set(k, w === "procs" ? h.ended : h.last); }
        gone = true;
      }
      for (const h of S.procs.values()) total += h.files.length;
      total += S.files.size;
    }
    if (total > HIST_TOTAL) {
      const all = [];
      for (const S of this.by.values()) { for (const [k, h] of S.procs) all.push([h.ended, S.procs, k, h.files.length, S.gone.procs, false, h.ended]); for (const [k, h] of S.files) all.push([h.moved, S.files, k, 1, S.gone.files, h.alert === true, h.last]); }
      all.sort((a, b) => a[5] - b[5] || a[0] - b[0]);
      for (const [, m, k, n, g, , t] of all) { if (total <= HIST_TOTAL) break; m.delete(k); g.set(k, t); total -= n; }
      gone = true;
    }
    if (gone) for (const S of this.by.values()) S.by = null;
    return gone;
  }
  /** History processes of SPACES (ids), newest first ({...entry, space}). */
  procs(spaces) { return this.rows(spaces, "procs", h => h.ended); }
  /** History files of SPACES, newest touch first ({...entry, space}). */
  files(spaces) { return this.rows(spaces, "files", h => h.last); }
  rows(spaces, which, t) {
    const out = [];
    for (const id of spaces ?? []) { const S = this.by.get(id); if (S) for (const h of S[which].values()) out.push(h.space === id ? h : Object.assign(h, { space: id })); }
    return out.sort((a, b) => t(b) - t(a) || (String(a.id ?? a.path) < String(b.id ?? b.path) ? -1 : 1));
  }
  /** History process ID (in SPACES), null: none. */
  proc(id, spaces) { for (const s of spaces ?? []) { const h = this.by.get(s)?.procs.get(id); if (h) return h; } return null; }
  /** History file PATH (in SPACES), null: none. */
  file(path, spaces) { for (const s of spaces ?? []) { const h = this.by.get(s)?.files.get(path); if (h) return h; } return null; }
  /** The history processes (ids) of SPACES whose files at their moment hold PATH. */
  touchers(path, spaces) {
    const out = [];
    for (const s of spaces ?? []) {
      const S = this.by.get(s);
      if (!S) continue;
      if (!S.by) { S.by = new Map(); for (const h of S.procs.values()) for (const f of h.files) { const l = S.by.get(f.path); if (l) l.push(h.id); else S.by.set(f.path, [h.id]); } }
      out.push(...(S.by.get(path) ?? []));
    }
    return out;
  }
  /** The 🧹: SPACES' history forgotten at NOW (what moved before it never comes back). */
  clear(spaces, now) {
    let had = 0;
    // (An unseen alert stays: listed below the line, counted by ⚠, until seen.)
    for (const s of spaces ?? []) { const S = this.space(s); had += S.procs.size + S.files.size; S.procs.clear(); for (const [p, h] of S.files) if (!h.alert) S.files.delete(p); S.by = null; S.cleared = now; S.gone = { procs: new Map(), files: new Map() }; }
    this.rev++;
    return had > 0;
  }
  /** Space SPACE dropped (taken out of the view), or every space (the view closed). */
  drop(space) { if (this.by.delete(space)) this.rev++; }
  dropAll() { if (this.by.size) this.rev++; this.by.clear(); }
}

// ---- words for the hint bar

const KIND_VERB = { read: "read", write: "wrote", new: "made", gone: "deleted" };
const base = p => { const s = String(p ?? ""); const t = s.endsWith("/") ? s.slice(0, -1) : s; return t.slice(t.lastIndexOf("/") + 1) || s; };
// One verb for kinds KS ([{k}]): one kind's own, else "touched".
const verbOf = ks => { const set = new Set(ks.map(x => x.k)); return set.size === 1 ? KIND_VERB[[...set][0]] ?? "touched" : "touched"; };
/** A process entry's words: H {name, files, more, ended | live}, NOW, LIFE (s): "rg read main.c and util.c 42 s ago";
 * live: "cargo, live, touched 870 files in its last 10 s (newest x.d)". SHOWN: how a name is written. */
export function procWords(h, now, life, shown = s => s) {
  const name = shown(h.name) + (h.count > 1 ? ` \u00d7${h.count}` : ""), n = h.files.length + (h.more ?? 0);
  if (!n) return h.live ? `${name}, live: no files in its last ${life} s` : `${name}: no files at its end, ${agoOf(now - h.ended)}`;
  const names = h.files.map(f => shown(base(f.path)));
  const list = n === 1 ? names[0] : n === 2 ? `${names[0]} and ${names[1]}` : `${names[0]}, ${names[1]} and ${num(n - 2)} more`;
  const verb = verbOf(h.files.flatMap(f => f.kinds));
  if (h.live) return `${name}, live, ${verb} ${n === 1 ? list : `${num(n)} files`} in its last ${life} s${n > 1 ? ` (newest ${names[0]})` : ""}`;
  return `${name} ${verb} ${list} ${agoOf(now - h.ended)}`;
}
/** A file's words from who touched it (WHO [{name, k, at}], oldest first): "kiro wrote util.c 1 min ago; rg read it 42 s
 * ago"; NAME: the file's path. */
export function fileWords(path, who, now, shown = s => s) {
  const by = new Map();
  for (const w of who ?? []) { const k = w.name ?? w.id; const x = by.get(k) ?? { name: k, ks: [], at: -Infinity }; x.ks.push({ k: w.k }); if ((w.at ?? -Infinity) > x.at) x.at = w.at ?? -Infinity; by.set(k, x); }
  const list = [...by.values()].sort((a, b) => a.at - b.at);
  if (!list.length) return shown(path);
  return list.map((x, i) => `${shown(x.name)} ${verbOf(x.ks)} ${i ? "it" : shown(base(path))}${Number.isFinite(x.at) ? ` ${agoOf(now - x.at)}` : ""}`).join("; ");
}
