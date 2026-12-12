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
  const pick = [], es = [], ats = [];
  let top = -Infinity;
  for (let i = 0; i < list.length; i++) {
    const f = list[i], path = Array.isArray(f) ? f[0] : null;
    if (typeof path !== "string" || !path) continue;
    const at = Number.isFinite(f[2]) ? f[2] : -Infinity;
    if (at > -Infinity && at < from) continue;
    pick.push(i); es.push(byPath.get(path)); ats.push(at);
    if (at > top) top = at;
  }
  const n = pick.length, keys = new Float64Array(n), SPAN = 1e11, B = 16384, order = new Array(n);
  if (n <= B) {
    for (let j = 0; j < n; j++) { const age = ats[j] === -Infinity ? SPAN : Math.min(SPAN, Math.max(0, Math.round(top - ats[j]))); keys[j] = ((es[j]?.sensitive ? 0 : SPAN + 1) + age) * B + j; }
    keys.sort();
    for (let j = 0; j < n; j++) order[j] = keys[j] % B;
  } else {
    for (let j = 0; j < n; j++) order[j] = j;
    order.sort((a, b) => (Number(Boolean(es[b]?.sensitive)) - Number(Boolean(es[a]?.sensitive))) || (ats[b] - ats[a]) || a - b);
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
    out[q] = { path, kinds, at: at > -Infinity ? at : null, sens: Boolean(e?.sensitive) };
  }
  return { files: out, more: n - keep };
}
// A process's words: its name and count, its command line (the hint bar's), when it started.
const procBits = pr => ({ id: pr.id, name: String(pr.name ?? ""), count: Math.max(1, Number(pr.count) || 1), started: Number.isFinite(pr.started) ? pr.started : null,
  cmd: Array.isArray(pr.argv) && pr.argv.length ? pr.argv.map(String).join(" ") : String(pr.name ?? "") });
/** A history process: PR ended at END (ms), its files then (filesAt), its colour from COLOR(id) (main.js: its hue). */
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
  return { path: e.path, last, moved, kinds: kindsList(n).map(x => ({ ...x, c: col(kb[x.k]?.id) })), who, by, sens: Boolean(e.sensitive), color: col(by) };
}

const newSpace = () => ({ procs: new Map(), files: new Map(), live: new Map(), names: new Map(), cleared: -Infinity, by: null, ix: null, loF: Infinity, loP: Infinity });

// ((SPEED-2b) The entries index of a space's history, kept from take to take (S.ix): a record per path of the picture
// taken last ({p, e, last, ok, pend, alv, g}: its entry, its last touch, whether it's a touched file the history keeps,
// still in its row life at the last look, on the tree then), the records in that picture's order (the engine keeps its
// entries' order: most are found by a step along it, the rest by path), the take's clock and settings. A take looks only
// at what can have changed since: an entry whose last touch or kind of file changed, one whose row life ran out since,
// one on the tree before when the tree may have changed, an alert come or gone; everything when a setting, the clear,
// the clock going back or a cap's prune says so (full). The records stand in for the picture's paths index too.)
const lastIn = e => { const L = e.last; return typeof L === "number" && L - L === 0 ? L : typeof e.gone === "number" ? e.gone : null; };
// (What a take must look at again whatever changed: FULL, every entry (the first take, a setting, the clear, the clock
// going back, a cap's prune, the alerts or the tree's answer of another kind, the tree's answer changed unless it's the
// row life's own); the alerts come or gone (flips); whether the entries on the tree at the last look are asked again.)
function ixHead(S, now, life, keep, o) {
  const was = S.ix, alerts = o.alerts ?? null, A = alerts instanceof Set ? alerts : null;
  // (The tree's answer, alive(path): unchanged while it's the same as the take before's (aliveKey), none past the row
  // life when the tree's own rule is the history's (aliveLife: its layout of this picture at this clock, H2's alive).)
  const aliveKey = o.alive ? o.aliveKey ?? null : null, aliveLife = Boolean(o.alive && o.aliveLife);
  const full = !was || was.full || was.life !== life || was.keep !== keep || was.cleared !== S.cleared || now < was.now || Boolean(was.alive) !== Boolean(o.alive)
    || (alerts !== null && A === null) || Boolean(was.alerts) !== Boolean(A) || (Boolean(o.alive) && !aliveLife && (aliveKey === null || aliveKey !== was.aliveKey));
  let flips = null;
  if (!full && A) {
    for (const p of A) if (!was.alerts.has(p)) (flips ??= new Set()).add(p);
    for (const p of was.alerts) if (!A.has(p)) (flips ??= new Set()).add(p);
  }
  return { full, flips, aliveRedo: !full && aliveLife, next: { now, life, keep, cleared: S.cleared, alive: Boolean(o.alive), aliveKey, alerts: A ? new Set(A) : null, full: false } };
}
// (The records still in their row life, by its end (a heap of [end, record]; one whose end moved or that went is let go
// when it comes up), and those on the tree at the last look (alv).)
function heapPush(ix, k, r) {
  const K = ix.hk, V = ix.hv;
  let i = K.length;
  K.push(k); V.push(r);
  while (i > 0) { const up = (i - 1) >> 1; if (K[up] <= k) break; K[i] = K[up]; V[i] = V[up]; i = up; }
  K[i] = k; V[i] = r;
}
function heapDown(ix, i) {
  const K = ix.hk, V = ix.hv, n = K.length, k = K[i], v = V[i];
  for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; }
  K[i] = k; V[i] = v;
}
function heapPop(ix) {
  const K = ix.hk, V = ix.hv, r = V[0], k = K.pop(), v = V.pop(), n = K.length;
  if (n > 0) {
    let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; }
    K[i] = k; V[i] = v;
  }
  return r;
}
// The take's entries to look at from the picture itself: every entry against its record, the records stepped along in
// the order of the picture before (O.log: the visible set's log of this picture: each record linked to the index's, for
// the takes after).
function ixPass(S, pic, now, life, keep, o) {
  const was = S.ix, { full, flips, aliveRedo, next } = ixHead(S, now, life, keep, o), log = o.log ?? null;
  const ix = Object.assign(next, { recs: was?.recs ?? new Map(), order: [[], []], gen: (was?.gen ?? 0) + 1, hk: was?.hk ?? [], hv: was?.hv ?? [], alv: was?.alv ?? new Set(),
    lid: log?.ix ?? null, ln: log?.n ?? null, bulk: full });
  const recs = ix.recs, gen = ix.gen, cand = [], lists = [pic.files ?? [], pic.outside ?? []], T = log?.recs ?? null;
  let seen = 0;
  for (let li = 0; li < 2; li++) {
    const list = lists[li], prev = was?.order?.[li] ?? [], ord = ix.order[li];
    let j = 0;
    for (let i = 0, n = list.length; i < n; i++) {
      const e = list[i];
      if (!e) continue;
      const p = e.path;
      if (typeof p !== "string") continue;
      let r = prev[j];
      if (r !== undefined && r.p === p) j++;
      else {
        r = undefined;
        for (let k = j + 1; k < j + 4 && k < prev.length; k++) if (prev[k].p === p) { r = prev[k]; j = k + 1; break; }
        if (r === undefined) r = recs.get(p);
        if (r === undefined) { r = { p, e, t: null, last: undefined, ok: false, pend: false, alv: false, moved: 0, g: 0, c: 0 }; recs.set(p, r); }
      }
      const dup = r.g === gen;
      if (!dup) { r.g = gen; seen++; }
      r.e = e;
      if (T !== null && (r.t === null || r.t.e !== e)) r.t = T.get(p) ?? null;
      ord[ord.length] = r;
      // (lastIn and okIn, written out: this runs for every entry of every picture.)
      const L = e.last, last = typeof L === "number" && L - L === 0 ? L : typeof e.gone === "number" ? e.gone : null;
      const ok = last !== null && !e.folder && Boolean(e.did || e.gone || e.sensitive || (Array.isArray(e.who) && e.who.length));
      if (full || dup || last !== r.last || ok !== r.ok || (r.pend && last + life <= now) || (r.alv && aliveRedo) || (flips !== null && flips.has(p))) {
        r.last = last; r.ok = ok;
        if (ok) cand.push(r, e);
        else { r.pend = false; if (r.alv) { r.alv = false; ix.alv.delete(r); } }
      }
    }
  }
  // (The paths gone from the picture: their records.)
  if (seen < recs.size) for (const [p, r] of recs) if (r.g !== gen) { recs.delete(p); ix.alv.delete(r); }
  // (What came due meanwhile the pass looked at itself.)
  while (ix.hk.length && ix.hk[0] <= now) heapPop(ix);
  S.ix = ix;
  return cand;
}
// The take's entries to look at from the visible set's log alone (O.log: this picture's, the next after the one the
// take before had, or that one again): the entries the log names, those whose row life ran out since (the heap), those
// on the tree at the last look when it's asked again, the alerts come or gone; in the picture's order (each record's
// place in the index's). Null when the log can't say (none, another index, a gap, a path twice, or a full look due).
function ixLog(S, now, life, keep, o) {
  const was = S.ix, log = o.log ?? null;
  if (!was || !log || log.dup || was.lid !== log.ix || !(log.n === was.ln + 1 || log.n === was.ln)) return null;
  const { full, flips, aliveRedo, next } = ixHead(S, now, life, keep, o);
  if (full) return null;
  const ix = Object.assign(next, { recs: was.recs, order: null, gen: was.gen + 1, hk: was.hk, hv: was.hv, alv: was.alv, lid: log.ix, ln: log.n });
  const recs = ix.recs, gen = ix.gen, list = [];
  const want = r => { if (r.c !== gen && r.t !== null && r.ok) { r.c = gen; list.push(r); } };
  if (log.n !== was.ln) {
    for (const p of log.gone) { const r = recs.get(p); if (r !== undefined) { recs.delete(p); ix.alv.delete(r); } }
    for (const t of log.changed) {
      const p = t.p, e = t.e;
      let r = recs.get(p);
      if (r === undefined) { r = { p, e, t, last: undefined, ok: false, pend: false, alv: false, moved: 0, g: 0, c: 0 }; recs.set(p, r); }
      r.t = t; r.e = e;
      const L = e.last, last = typeof L === "number" && L - L === 0 ? L : typeof e.gone === "number" ? e.gone : null;
      const ok = last !== null && !e.folder && Boolean(e.did || e.gone || e.sensitive || (Array.isArray(e.who) && e.who.length));
      r.last = last; r.ok = ok;
      if (ok) want(r);
      else { r.pend = false; if (r.alv) { r.alv = false; ix.alv.delete(r); } }
    }
  }
  while (ix.hk.length && ix.hk[0] <= now) { const r = heapPop(ix); if (r.pend && r.moved <= now && recs.get(r.p) === r) want(r); }
  if (aliveRedo) for (const r of ix.alv) want(r);
  if (flips !== null) for (const p of flips) { const r = recs.get(p); if (r !== undefined) want(r); }
  if (list.length > 1) list.sort((a, b) => a.t.k - b.t.k);
  const cand = new Array(2 * list.length);
  for (let i = 0; i < list.length; i++) { const r = list[i]; r.e = r.t.e; cand[2 * i] = r; cand[2 * i + 1] = r.e; }
  S.ix = ix;
  return cand;
}
// (The picture's entries by path for filesAt, the newest of a path's entries as indexOf's: the records' (from the log:
// the index's, current, and the plain folders it leaves out).)
const recsIndex = recs => ({ get: p => { const r = recs.get(p); return r === undefined ? undefined : r.e; } });
function logIndex(log) {
  let F = null;
  return { get: p => { const t = log.recs.get(p); if (t !== undefined) return t.e; if (F === null) { F = new Map(); for (const e of log.folders) F.set(e.path, e); } return F.get(p); } };
}
// ((MD) Each process's files as a process's own `files` list is ([path, count, its last touch], each kind's counts summed),
// from every entry's `who` (halves.js whoFiles' rule: not a folder's own entry, not an engine's fold unless it was listed
// itself), for the whole space S: kept from picture to picture along the visible set's change log LOG (the entries it
// names, the paths gone; the same log the take before took, or the next one), else made from every entry of PIC. The
// engine lists a process's newest 50 only (core picture.rs PROC_FILES).)
function whoIndex(S, pic, log) {
  let W = S.who;
  // (Made from every entry (a path twice in a picture: both entries' rows summed, as whoFiles sums them) when the log can't
  // say: none, another index, a gap, a path twice.)
  if (!W || !log || log.dup || W.lid !== log.ix || !(log.n === W.ln + 1 || log.n === W.ln)) {
    W = S.who = { lid: null, ln: null, ids: new Map(), by: new Map(), any: false };
    for (const l of [pic.files, pic.outside]) if (Array.isArray(l)) for (const e of l) whoSee(W, e, true);
  } else if (log.n !== W.ln) {
    for (const p of log.gone) whoDrop(W, p);
    for (const t of log.changed) whoSee(W, t.e);
  }
  W.lid = log?.ix ?? null; W.ln = log?.n ?? null;
  return W;
}
function whoDrop(W, p) {
  const ids = W.ids.get(p);
  if (!ids) return;
  for (const id of ids) { const m = W.by.get(id); if (m) { m.delete(p); if (!m.size) W.by.delete(id); } }
  W.ids.delete(p);
}
function whoSee(W, e, sum = false) {
  const p = e?.path;
  if (typeof p !== "string") return;
  if (!sum) whoDrop(W, p);
  const who = e.who;
  if (!Array.isArray(who) || (e.folder && !e.folded) || (e.folded && !e.did)) return;
  const ids = [];
  for (const w of who) {
    if (!Array.isArray(w)) continue;
    W.any = true;
    if (typeof w[0] !== "string") continue;
    let m = W.by.get(w[0]);
    if (!m) W.by.set(w[0], m = new Map());
    const t = Number.isFinite(w[3]) ? w[3] : -Infinity, n = Math.max(1, Number(w[2]) || 1), f = m.get(p);
    if (f) { f[1] += n; if (t > f[2]) f[2] = t; } else { m.set(p, [p, n, t]); ids.push(w[0]); }
  }
  if (ids.length) { const had = sum ? W.ids.get(p) : undefined; W.ids.set(p, had ? [...had, ...ids] : ids); }
}
// (History entry H of process PR (made from its own list: the engine's newest 50, each of them named) counting every file
// it touched in its last LIFE ms before END (filesAt's window), from the index: the ones not named are its `more`.)
function whoMore(h, W, pr, end, life) {
  const m = W.any ? W.by.get(pr.id) : null;
  if (!m || !m.size) return h;
  const from = Number.isFinite(end) && Number.isFinite(life) ? end - life : -Infinity;
  let n = 0;
  for (const f of m.values()) if (!(f[2] > -Infinity && f[2] < from)) n++;
  if (n > h.files.length + (h.more ?? 0)) h.more = n - h.files.length;
  return h;
}
// (The index's count of PR's files (its own list's length when it names none), for the check whether an entry is made again.)
function whoCount(W, pr) {
  const m = W.any ? W.by.get(pr.id) : null;
  return m && m.size ? m.size : Array.isArray(pr.files) ? pr.files.length : 0;
}
// (A history file set: the lowest row-life end of the space's files (an unseen alert's too: looked at, kept), for prune.)
const fileSet = (S, p, h) => { S.files.set(p, h); if (h.moved < S.loF) S.loF = h.moved; };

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
    if (!keep) { const had = S.procs.size + S.files.size; S.procs.clear(); S.files.clear(); S.live.clear(); S.by = null; S.ix = null; S.who = null; S.loF = S.loP = Infinity; if (had) this.rev++; return had > 0; }
    let changed = false;
    // ((SPEED-2b) The picture's entries first, against their records (ixPass): which to look at again; the records are
    // the paths index the processes' files read (the newest entry of a path, as indexOf's).)
    // ((SPEED-2b) From the visible set's log when it can say (ixLog), else from the picture itself (ixPass).)
    let cand = ixLog(S, now, life, keep, o), byPath;
    if (cand !== null) byPath = logIndex(o.log);
    else { cand = ixPass(S, pic, now, life, keep, o); byPath = recsIndex(S.ix.recs); }
    // ((MD) Each process's files from every entry's `who`, kept along the log (whoIndex): an ended process counts every
    // file it touched, not the engine's newest 50 (its own `files`).)
    const W = whoIndex(S, pic, o.log ?? null);
    const ix = S.ix, seen = new Set();
    for (const pr of Array.isArray(pic.procs) ? pic.procs : []) {
      if (!pr || typeof pr.id !== "string") continue;
      if (pr.name != null && (S.names.has(pr.id) || touchedProc(pr))) S.names.set(pr.id, String(pr.name));
      if (!touchedProc(pr) || o.skip?.(pr)) continue;
      seen.add(pr.id);
      if (pr.running) { S.live.set(pr.id, { pr, pic, seen: now }); continue; }
      S.live.delete(pr.id);
      const end = Number.isFinite(pr.ended) ? pr.ended : now, was = S.procs.get(pr.id), n = whoCount(W, pr);
      if (end <= S.cleared || now - end >= keep || (was && was.ended === end && was.n === n)) continue;
      const h = whoMore(procEntry(pr, end, byPath, life, o.color), W, pr, end, life);
      h.n = n;
      S.procs.set(pr.id, h);
      if (end < S.loP) S.loP = end;
      changed = true;
    }
    // (A running one gone from the picture without an end: ended when it was last seen, its files as then.)
    for (const [id, s] of S.live) if (!seen.has(id)) {
      S.live.delete(id);
      if (s.seen > S.cleared && now - s.seen < keep) { S.procs.set(id, whoMore(procEntry(s.pr, s.seen, indexOf(s.pic), life, o.color), W, s.pr, s.seen, life)); if (s.seen < S.loP) S.loP = s.seen; changed = true; }
    }
    // (The entries looked at again, in the picture's order: each by the rule every take had for every entry.)
    for (let c = 0; c < cand.length; c += 2) {
      const r = cand[c], e = cand[c + 1], p = r.p, last = lastIn(e);
      const moved = last + life, was = S.files.get(p), alert = Boolean(o.alerts?.has?.(p));
      r.moved = moved; r.pend = moved > now;
      if (r.pend && !ix.bulk) heapPush(ix, moved, r);
      const alv = !r.pend && Boolean(o.alive?.(p));
      if (alv !== r.alv) { r.alv = alv; if (alv) ix.alv.add(r); else ix.alv.delete(r); }
      if (moved > now || alv) { if (was) { S.files.delete(p); changed = true; } continue; }
      if ((!alert && (moved <= S.cleared || now - moved >= keep)) || (was && was.last === last && was.alert === alert)) continue;
      fileSet(S, p, Object.assign(fileEntry(e, last, moved, o.color, id => S.names.get(id) ?? null), { alert }));
      changed = true;
    }
    // ((SPEED-2b) A look at every entry makes the heap of row-life ends once, at its end (Floyd's).)
    if (ix.bulk) {
      const K = [], V = [];
      for (const r of ix.recs.values()) if (r.ok && r.pend) { K.push(r.moved); V.push(r); }
      ix.hk = K; ix.hv = V; ix.bulk = false;
      for (let i = (K.length >> 1) - 1; i >= 0; i--) heapDown(ix, i);
    }
    // (An alert seen since: kept by the time rule alone from now on.)
    if (o.alerts) for (const h of S.files.values()) if (h.alert && !o.alerts.has(h.path)) { h.alert = false; changed = true; }
    if (this.prune(now, keep)) changed = true;
    if (changed) { S.by = null; this.rev++; }
    return changed;
  }
  /** Everything older than KEEP ms dropped, then the caps (the oldest first). Whether anything went. ((SPEED-2b) A space's
   * processes and files looked through only when the oldest of them (loP, loF: never later than it) can have aged out;
   * what a cap let go is looked at again by the next take (full), as every take looked at every entry.) */
  prune(now, keep) {
    let gone = false, total = 0;
    for (const S of this.by.values()) {
      if (now - S.loP >= keep) {
        let lo = Infinity;
        for (const [id, h] of S.procs) { if (now - h.ended >= keep) { S.procs.delete(id); gone = true; } else if (h.ended < lo) lo = h.ended; }
        S.loP = lo;
      }
      if (now - S.loF >= keep) {
        let lo = Infinity;
        for (const [p, h] of S.files) { if (!h.alert && now - h.moved >= keep) { S.files.delete(p); gone = true; } else if (h.moved < lo) lo = h.moved; }
        S.loF = lo;
      }
      for (const [m, cap, t] of [[S.procs, HIST_PROCS, h => h.ended], [S.files, HIST_FILES, h => h.moved]]) if (m.size > cap) {
        for (const [k] of [...m].sort((a, b) => t(a[1]) - t(b[1])).slice(0, m.size - cap)) m.delete(k);
        if (S.ix) S.ix.full = true;
        gone = true;
      }
      for (const h of S.procs.values()) total += h.files.length;
      total += S.files.size;
    }
    if (total > HIST_TOTAL) {
      const all = [];
      for (const S of this.by.values()) { if (S.ix) S.ix.full = true; for (const [k, h] of S.procs) all.push([h.ended, S.procs, k, h.files.length]); for (const [k, h] of S.files) all.push([h.moved, S.files, k, 1]); }
      all.sort((a, b) => a[0] - b[0]);
      for (const [, m, k, n] of all) { if (total <= HIST_TOTAL) break; m.delete(k); total -= n; }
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
    // ((SPEED-3) The same answer while nothing below the lines changed (rev) for the same spaces: its sort isn't redone for
    // each reader of a picture (the files stage's describe, the commit's, the ticking ages, the 🧹's look).)
    const key = `${which}\u0000${(spaces ?? []).join("\u0001")}`, M = this.memo ??= new Map(), m = M.get(key);
    if (m !== undefined && m.rev === this.rev) return m.out;
    const out = [];
    for (const id of spaces ?? []) { const S = this.by.get(id); if (S) for (const h of S[which].values()) out.push(h.space === id ? h : Object.assign(h, { space: id })); }
    out.sort((a, b) => t(b) - t(a) || (String(a.id ?? a.path) < String(b.id ?? b.path) ? -1 : 1));
    if (M.size >= 16 && m === undefined) M.clear();
    M.set(key, { rev: this.rev, out });
    return out;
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
    for (const s of spaces ?? []) { const S = this.space(s); had += S.procs.size + S.files.size; S.procs.clear(); for (const [p, h] of S.files) if (!h.alert) S.files.delete(p); S.by = null; S.cleared = now; }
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
  const name = shown(h.name) + (h.count > 1 ? ` \u00d7${num(h.count)}` : ""), n = h.files.length + (h.more ?? 0);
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
