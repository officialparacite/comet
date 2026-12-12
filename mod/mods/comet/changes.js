// (MD, round 2: ~/.local/state/comet-dev/changes-protocol.md; E10's exact JSON) Pictures of what changed. Once the copy
// holds a picture (its seq and run), the loop asks `comet-core next --after SEQ --run RUN --changes`: comet-core answers
// kind "changes", every field of a picture whole but `files` and `outside`, which come as {set, gone} against picture SEQ
// (set: each entry whose sent form changed or that's new, whole, in the whole picture's order; gone: the paths picture SEQ
// sent that this one doesn't, one that came and went meanwhile among them), with `v` on every entry (the seq its sent form
// last changed), the whole lists' lengths (files_n, outside_n) and a digest: the XOR over every entry of the whole lists
// of FNV-1a 32 over the UTF-16 code units of `L:path\0v` (L "f" or "o"). A whole picture asked with --changes carries `v`
// too (the digest's start).
// The Book holds the copy's whole picture as of its seq: each list's entries in slots (an entry changed takes its old
// slot, a new one the next slot at the end, one gone leaves a hole), so a slot's number is an entry's place, kept from
// picture to picture (treevis.js orders its change log, and History its looks, by it). A whole picture is placed in the
// same slots by path (the E10 review's finding 5: the order the mod keeps is the same whether a picture came whole or as
// changes; an entry with the same v in the same series keeps the held object). The picture handed on is shaped as a whole
// one (files and outside arrays, the holes left out) plus `delta`: exactly what changed against the picture the Book
// handed before it (deltaOf). Changes that don't check out (the counts, the digest, an answer against another picture,
// another run or other --unfold folders, an entry without a path or v) let the Book go: the loop asks a whole picture.
// ((SHOW-M, changes-protocol.md "Processes as changes", Dec 13 2026) `procs` come as changes too: {set, gone} by id, with
// procs_n and the digest's `p:id\0v` parts. The Book holds the procs by id (Procs): an answer's gone ids go, its set
// entries replace or join, every other held one stays but for its places ([]), skipped (0) and last30 (moved the whole
// seconds between the held picture's `at` and the answer's); then the procs go in the whole picture's order (by
// `started`, then by id as JavaScript's < compares strings). The picture handed on has `procs` as an array, and
// `delta.procs` {set, gone, moved}: the ids set and gone and that move (moved: 0 within a second).

// FNV-1a 32 over the UTF-16 code units of S (Math.imul keeps it in 32 bits, as the engine's u32 wrapping multiply).
export function fnv(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}
// An entry's part of the digest (L "f" files, "o" outside).
export const partOf = (L, e) => fnv(`${L}:${e.path}\u0000${e.v}`);
// ((SHOW-M) A proc's part: `p:id\0v`.)
export const procPart = e => fnv(`p:${e.id}\u0000${e.v}`);
/** ((SHOW-M) A whole picture's procs order: by `started`, then by id as JavaScript's < compares strings. */
export const procOrder = (a, b) => { const x = Number.isFinite(a?.started) ? a.started : 0, y = Number.isFinite(b?.started) ? b.started : 0; return x - y || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); };
/** ((SHOW-M) last30 L moved K whole seconds on (its first K counts of each list gone, K zeros at its end; K >= 30: zeros). */
export function moved30(l, k) {
  if (!l || typeof l !== "object" || !(k > 0)) return l;
  const on = a => Array.isArray(a) ? (k >= a.length ? a.map(() => 0) : [...a.slice(k), ...new Array(k).fill(0)]) : a;
  return { ...l, read: on(l.read), written: on(l.written) };
}
const lit30 = l => Boolean(l) && [l.read, l.written].some(a => Array.isArray(a) && a.some(x => Number(x) !== 0));
export const hex8 = h => (h >>> 0).toString(16).padStart(8, "0");
// The --unfold folders as the engine keys a picture's series (each trimmed of its trailing "/", sorted, once).
export const unfoldKey = list => JSON.stringify([...new Set((list ?? []).map(p => String(p).replace(/\/+$/, "")))].sort());
// Whether an engine's refusal (bad_args) is of --changes: its words name it, or name no option at all (the newest option is
// the likeliest one an older engine doesn't know; --run and --unfold refusals name theirs).
export const refusesChanges = msg => /--changes/.test(String(msg ?? "")) || !/--(run|unfold|after|wait|space)\b/.test(String(msg ?? ""));

// The pictures a Book handed out: each one's number (IDS), and for one with holes in its lists the slot of each entry
// (PLACES: [files, outside], parallel to the lists; none: each entry's slot is its index). Weak: the pictures go when
// nothing holds them.
const IDS = new WeakMap(), PLACES = new WeakMap(), DELTAS = new WeakMap();
let NEXT_ID = 0;
/** The Book's number for picture PIC (one it handed out), else undefined. */
export const idOf = pic => pic && typeof pic === "object" ? IDS.get(pic) : undefined;
/** Each entry's slot in a Book's picture whose lists have holes ([files, outside]), else null (its index). */
export const placeOf = pic => (pic && typeof pic === "object" ? PLACES.get(pic) : undefined) ?? null;
/** What changed in picture PIC (a Book's) against the picture the Book handed before it: {from, files: {set, at, gone,
 * was}, outside: ...} (at: each set entry's slot; was: each gone path's slot before), else null (a whole picture, or a
 * Book's picture renumbered: every entry its index). The same object as `pic.delta`. */
export const deltaOf = pic => (pic && typeof pic === "object" ? DELTAS.get(pic) : undefined) ?? null;

const HOLE = null;
// ((SHOW-M2) A changes answer applied in slices (Book.applyJob): the entries between two looks at the clock (APPLY_STEP;
// ~1-2 ms of Herdr's engine), and a slice's time at most by default (APPLY_SLICE_MS: the join 5 s after a build's runs
// end sends 769-827 KB, ~66 ms of the Book's work in one turn in Herdr's engine).)
export const APPLY_STEP = 64, APPLY_SLICE_MS = 10;
// ((SHOW-M2, part ENG-LAG; the owner, Dec 13 2026) A touch that arrives late lives its Row life from its arrival, so nothing
// late is skipped: one whose time is new in a picture and LATE_MS or more before the mod first sees it, within what the
// engine says it's behind (behind_ms, plus LATE_MS: an old touch is no late one), is handed on as a copy of its entry with
// `last` its arrival and `real` its own time (hover words and History read real), kept per path while its time is the same.)
export const LATE_MS = 2000;
const clockMs = () => (typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now());
// A list's slots: entries in order with holes (HOLE), each path's slot (at), the holes' count, the XOR of its entries'
// digest parts (dig: worked out when first needed; null too while an entry has no v: vOK false), a stamp per slot (mark:
// a whole list's placing).
class Slots {
  constructor(L, list) {
    this.L = L; this.e = list.slice(); this.at = new Map(); this.holes = 0; this.dig = null; this.bad = null; this.mark = []; this.g = 0; this.vOK = true;
    // ((SHOW-M2, part ENG-LAG) The entries of the last apply or placing whose touch time is new (new, or `last` moved).)
    this.fresh = new Set();
    for (let i = 0; i < this.e.length; i++) {
      const x = this.e[i];
      if (!x || typeof x !== "object" || typeof x.path !== "string") { this.bad = "an entry without a path"; return; }
      if (this.at.has(x.path)) { this.bad = `${x.path} twice`; return; }
      if (!Number.isFinite(x.v)) this.vOK = false;
      this.at.set(x.path, i);
    }
  }
  get size() { return this.e.length - this.holes; }
  digest() {
    if (this.dig === null) { let d = 0; for (const x of this.e) if (x !== HOLE) d ^= partOf(this.L, x); this.dig = d >>> 0; this.wi = 0; }
    return this.dig;
  }
  // The digest worked out N slots at a time (a whole picture's is ~8 us an entry in Herdr's engine: 27 ms for 3,500 at
  // once): whether it's whole now. Any change of the slots meanwhile starts it again (wi: where it got to; wd its XOR).
  warm(n) {
    if (this.dig !== null || !this.vOK) return true;
    if (this.wv !== this.g || this.wi === undefined || this.wl !== this.e.length) { this.wi = 0; this.wd = 0; this.wv = this.g; this.wl = this.e.length; }
    const end = Math.min(this.e.length, this.wi + n);
    for (let i = this.wi; i < end; i++) { const x = this.e[i]; if (x !== HOLE) this.wd ^= partOf(this.L, x); }
    this.wi = end;
    if (end === this.e.length) { this.dig = this.wd >>> 0; return true; }
    return false;
  }
  // Changes CH ({set, gone}) applied in place: {set, at, gone, was} (what was really changed), or a string (why not: the
  // slots are then spoilt, the Book lets them go). ((SHOW-M2) As steps (applySteps: a pause every APPLY_STEP entries, the
  // held digest worked out a slice at a time first); apply runs them all.)
  apply(ch) { const it = this.applySteps(ch); for (;;) { const s = it.next(); if (s.done) return s.value; } }
  *applySteps(ch) {
    if (!this.vOK) { this.g++; return "the picture held has entries without v"; }
    if (!ch || typeof ch !== "object" || !Array.isArray(ch.set) || !Array.isArray(ch.gone)) { this.g++; return "its changes aren't {set, gone}"; }
    while (!this.warm(4 * APPLY_STEP)) yield;
    this.g++;
    this.fresh = new Set();
    let d = this.digest();
    const gone = [], was = [], set = [], at = [];
    for (let q = 0; q < ch.gone.length; q++) {
      if (q % APPLY_STEP === APPLY_STEP - 1) yield;
      const p = ch.gone[q];
      if (typeof p !== "string") return "a gone path that isn't text";
      const i = this.at.get(p);
      // (One that came and went since the picture asked after: never held.)
      if (i === undefined) continue;
      d ^= partOf(this.L, this.e[i]);
      this.e[i] = HOLE; this.at.delete(p); this.holes++;
      gone.push(p); was.push(i);
    }
    const folds = [];
    for (let q = 0; q < ch.set.length; q++) {
      if (q % APPLY_STEP === APPLY_STEP - 1) yield;
      const x = ch.set[q];
      if (!x || typeof x !== "object" || typeof x.path !== "string") return "a set entry without a path";
      if (!Number.isFinite(x.v)) return `${x.path} without v`;
      let i = this.at.get(x.path);
      if (i !== undefined) { const h = this.e[i]; d ^= partOf(this.L, h); if (x.folded && !h.folded) folds.push(i); if (h.last !== x.last) this.fresh.add(x); }
      else { i = this.e.length; this.e.push(HOLE); this.at.set(x.path, i); if (x.folded) folds.push(i); this.fresh.add(x); }
      this.e[i] = x;
      d ^= partOf(this.L, x);
      set.push(x); at.push(i);
    }
    this.dig = d >>> 0;
    if (folds.length) this.foldsFirst(folds, set, at);
    return { set, at, gone, was };
  }
  // Each folded folder new here (or folded now) before what's in it (the one order a whole picture promises, kept by the
  // slots too): held entries under it in slots before its own move after it, to new slots in their order (named in the
  // delta's set with their new slots: their places changed).
  foldsFirst(folds, set, at) {
    let inSet = null;
    for (const fi of folds) {
      const f = this.e[fi];
      if (f === HOLE || !f.folded) continue;
      const pre = `${f.path}/`, moving = [];
      for (let i = 0; i < fi; i++) { const x = this.e[i]; if (x !== HOLE && x.path.startsWith(pre)) moving.push(i); }
      if (!moving.length) continue;
      inSet ??= new Map(set.map((x, q) => [x.path, q]));
      for (const i of moving) {
        const x = this.e[i], j = this.e.length;
        this.e[i] = HOLE; this.holes++;
        this.e.push(x); this.at.set(x.path, j);
        const q = inSet.get(x.path);
        if (q !== undefined) at[q] = j; else { inSet.set(x.path, set.length); set.push(x); at.push(j); }
      }
    }
  }
  // Whole list LIST placed in these slots by path (each held path keeps its slot, a new one takes the next at the end, a
  // held one it hasn't leaves a hole); SAME: the series is the held one's (an entry with the same v is the held one: the
  // held object kept). {set, at, gone, was} as apply's, or a string (why it can't be: an entry without a path, one twice).
  place(list, same) {
    const g = ++this.g, set = [], at = [], gone = [], was = [], folds = [];
    this.fresh = new Set();
    let d = this.dig, vOK = true;
    for (const x of list) {
      if (!x || typeof x !== "object" || typeof x.path !== "string") return "an entry without a path";
      const v = Number.isFinite(x.v);
      if (!v) vOK = false;
      let i = this.at.get(x.path);
      if (i !== undefined) {
        if (this.mark[i] === g) return `${x.path} twice`;
        this.mark[i] = g;
        const h = this.e[i];
        if (same && v && h.v === x.v) continue;
        if (d !== null) d ^= partOf(this.L, h);
        if (x.folded && !h.folded) folds.push(i);
        if (h.last !== x.last) this.fresh.add(x);
      } else { i = this.e.length; this.e.push(HOLE); this.mark[i] = g; this.at.set(x.path, i); if (x.folded) folds.push(i); this.fresh.add(x); }
      this.e[i] = x;
      if (d !== null && v) d ^= partOf(this.L, x);
      set.push(x); at.push(i);
    }
    for (const [p, i] of this.at) if (this.mark[i] !== g) {
      if (d !== null) d ^= partOf(this.L, this.e[i]);
      this.e[i] = HOLE; this.at.delete(p); this.holes++;
      gone.push(p); was.push(i);
    }
    this.vOK = vOK;
    this.dig = vOK && d !== null ? d >>> 0 : null;
    if (folds.length) this.foldsFirst(folds, set, at);
    return { set, at, gone, was };
  }
  // The list as a picture has it (the holes left out) and each entry's slot (null: none left out: its index).
  list() {
    if (!this.holes) return { list: this.e.slice(), place: null };
    const list = new Array(this.size), place = new Array(list.length);
    for (let i = 0, j = 0; i < this.e.length; i++) { const x = this.e[i]; if (x !== HOLE) { list[j] = x; place[j++] = i; } }
    return { list, place };
  }
  // Renumbered: the holes taken out, each entry's slot its index from now on.
  pack() {
    const { list } = this.list();
    this.e = list; this.at = new Map(); this.holes = 0; this.mark = []; this.g++;
    for (let i = 0; i < list.length; i++) this.at.set(list[i].path, i);
  }
}

// ((SHOW-M) The held picture's procs by id (BY), in the whole picture's order (LIST), the XOR of their digest parts (DIG);
// BAD: why a whole list can't be held (a proc without an id, an id twice); vOK: every one has v.)
class Procs {
  constructor(list) {
    this.by = new Map(); this.list = []; this.bad = null; this.vOK = true; this.dig = 0;
    for (const x of Array.isArray(list) ? list : []) {
      if (!x || typeof x !== "object" || typeof x.id !== "string") { this.bad = "a process without an id"; return; }
      if (this.by.has(x.id)) { this.bad = `${x.id} twice`; return; }
      if (!Number.isFinite(x.v)) this.vOK = false; else this.dig ^= procPart(x);
      this.by.set(x.id, x);
    }
    this.dig >>>= 0;
    this.list = Array.isArray(list) ? list.slice() : [];
  }
  get size() { return this.by.size; }
  /** Changes CH ({set, gone}) applied, the held ones moved K whole seconds on: {set (ids), gone (ids), moved}, or a string
   * (why not: the Book lets go). ((SHOW-M2) As steps: applySteps, a pause every APPLY_STEP processes.) */
  apply(ch, k) { const it = this.applySteps(ch, k); for (;;) { const s = it.next(); if (s.done) return s.value; } }
  *applySteps(ch, k) {
    if (!this.vOK) return "the picture held has processes without v";
    if (!ch || typeof ch !== "object" || !Array.isArray(ch.set) || !Array.isArray(ch.gone)) return "its procs aren't {set, gone}";
    let d = this.dig, reorder = false, n = 0;
    const gone = [], set = [], inSet = new Set();
    for (const id of ch.gone) {
      if (++n % APPLY_STEP === 0) yield;
      if (typeof id !== "string") return "a gone process that isn't text";
      const h = this.by.get(id);
      // (One that came and went since the picture asked after: never held.)
      if (h === undefined) continue;
      d ^= procPart(h); this.by.delete(id); gone.push(id); reorder = true;
    }
    for (const x of ch.set) {
      if (++n % APPLY_STEP === 0) yield;
      if (!x || typeof x !== "object" || typeof x.id !== "string") return "a set process without an id";
      if (!Number.isFinite(x.v)) return `${x.id} without v`;
      if (inSet.has(x.id)) return `${x.id} twice`;
      inSet.add(x.id);
      const h = this.by.get(x.id);
      if (h !== undefined) d ^= procPart(h);
      // (A newcomer, or one whose start moved, puts the list in order again; else each keeps its place.)
      if (h === undefined || h.started !== x.started) reorder = true;
      this.by.set(x.id, x); d ^= procPart(x); set.push(x.id);
    }
    // (Every other held one: it did nothing since (else it would be in set): no places, none skipped; its last30 moved on.)
    const m = Math.max(0, Math.floor(Number(k) || 0));
    for (const [id, h] of this.by) if (!inSet.has(id)) {
      if (++n % APPLY_STEP === 0) yield;
      const pl = Array.isArray(h.places) && h.places.length > 0, sk = (Number(h.skipped) || 0) !== 0, mv = m > 0 && lit30(h.last30);
      if (pl || sk || mv) this.by.set(id, { ...h, ...(pl || "places" in h ? { places: [] } : {}), ...(sk || "skipped" in h ? { skipped: 0 } : {}), ...(mv ? { last30: moved30(h.last30, m) } : {}) });
    }
    this.dig = d >>> 0;
    this.list = reorder ? [...this.by.values()].sort(procOrder) : this.list.map(e => this.by.get(e.id));
    return { set, gone, moved: m };
  }
}

// A list renumbered (its holes taken out) once its holes outnumber both PACK_MIN and its entries: the picture made then
// has no delta (each entry's place is its index again: treevis.js looks at every entry once). A whole picture's delta is
// given while what changed is at most DELTA_SHARE of its entries (else every entry is looked at: no delta).
export const PACK_MIN = 256, DELTA_SHARE = 0.5;
// The fields a changes answer has that a picture hasn't (the picture handed on is shaped as a whole one).
const CHANGES_ONLY = ["after", "files_n", "outside_n", "procs_n", "digest"];

/** The copy's held picture for one space's asks (main.js's loop): its seq, run, the --unfold folders it was asked with
 * (ask: unfoldKey), its lists' slots; `why`: why it let go last. It holds one for changes (holds) while every entry has v
 * and nothing went wrong since its last whole picture (trust). Letting go keeps the slots' order: the whole picture
 * asked then is placed in it (the order stays the one a series of whole pictures would have had). */
export class Book {
  constructor() { this.id = ++NEXT_ID; this.n = 0; this.why = null; this.job = null; this.drop(null); }
  drop(why) { this.end(); this.seq = null; this.run = null; this.ask = null; this.F = null; this.O = null; this.P = null; this.at = null; this.last = null; this.trust = false; this.came = new Map(); if (why) this.why = why; }
  clear(why) { this.end(); this.trust = false; if (why) this.why = why; }
  // ((SHOW-M2) An apply in slices (applyJob) let go before it ended: it answers null, and the held lists' digests are
  // worked out afresh (it may have changed some slots, not their digest yet).)
  end() { const j = this.job; if (!j) return; this.job = null; j.out = null; this.spoilt(); }
  spoilt() { for (const S of [this.F, this.O]) if (S) { S.dig = null; S.g++; } }
  get holds() { return this.job === null && this.F !== null && this.trust && this.F.vOK && this.O.vOK && this.P !== null && this.P.vOK; }
  /** The held lists' digest worked out N more entries (main.js's loop, between two asks): whether it's whole (nothing to
   * do: none held, or done). */
  warm(n) { return !this.holds || (this.F.warm(n) && this.O.warm(n)); }
  // (Picture PIC made from the Book's lists (whole: none of the changes-only fields), numbered; its places when its lists
  // have holes; its delta when given.)
  hand(pic, D) {
    // (Both lists renumbered together: the picture without a delta has every entry's place its index.)
    const packed = [this.F, this.O].some(S => S.holes > PACK_MIN && S.holes > S.size);
    if (packed) { this.F.pack(); this.O.pack(); }
    const from = idOf(this.last), lf = this.F.list(), lo = this.O.list();
    // ((SHOW-M2, part ENG-LAG) The late touches' entries as copies timed by their arrival (the delta names the copies).)
    const now = Date.now(), lag = Math.max(0, Number(pic.behind_ms) || 0), was = this.came, came = this.came = new Map(), sub = new Map();
    if (was.size || lag >= LATE_MS) for (const [S, l] of [[this.F, lf.list], [this.O, lo.list]]) for (let i = 0; i < l.length; i++) {
      const e = l[i], t = e.last;
      if (typeof t !== "number" || !(t - t === 0)) continue;
      let m = was.get(e.path);
      if (m !== undefined && m.t !== t) m = undefined;
      if (m === undefined) { if (!S.fresh.has(e) || !(now - t >= LATE_MS && now - t <= lag + LATE_MS)) continue; m = { t, at: now, src: null, copy: null }; }
      // (Its `who` rows' times moved by the same delay, so whatever counts a touch within the row life (the chips, the rows'
      // kinds) counts it; a reader of real times takes the delay off again (history.js realOf).)
      if (m.src !== e) { m.src = e; const d = m.at - t; m.copy = { ...e, last: m.at, real: t, ...(Array.isArray(e.who) ? { who: e.who.map(w => Array.isArray(w) && typeof w[3] === "number" ? [w[0], w[1], w[2], w[3] + d, ...w.slice(4)] : w) } : {}) }; }
      came.set(e.path, m); sub.set(e, m.copy); l[i] = m.copy;
    }
    if (sub.size && D) for (const x of [D[0], D[1]]) if (x && Array.isArray(x.set)) x.set = x.set.map(e => sub.get(e) ?? e);
    for (const k of CHANGES_ONLY) delete pic[k];
    pic.kind = "picture";
    pic.files = lf.list;
    pic.outside = lo.list;
    // ((SHOW-M) The procs as the Book holds them, in the whole picture's order. ((SHOW-M2, the review's finding 9) Each
    // picture its own objects (shallow copies): staging writes a process's hue on its picture's (hues.js), which must
    // never land on the drawn picture's while a newer one stages, is restarted or dropped.)
    pic.procs = this.P.list.map(p => ({ ...p }));
    IDS.set(pic, `${this.id}:${++this.n}`);
    if (!packed && (lf.place || lo.place)) PLACES.set(pic, [lf.place, lo.place]);
    if (!packed && D) {
      // ((SHOW-M) procs: {set, gone, moved} for a changes answer; null (look at every one) for a whole picture's.)
      const delta = { from, files: D[0], outside: D[1], procs: D[2] ?? null };
      DELTAS.set(pic, delta);
      Object.defineProperty(pic, "delta", { value: delta, enumerable: false, writable: true, configurable: true });
    }
    this.last = pic;
    return pic;
  }
  /** Whole picture PIC (kind picture) asked with --unfold folders ASK (unfoldKey): placed in the held slots by path (the
   * first one as it comes), so its order is the one the changes keep; held for the next changes while every entry has v
   * (each path once). Returns the picture to take (PIC itself, its lists in the held order; delta: what changed, when
   * that's at most DELTA_SHARE of it). One that can't be placed (an entry without a path, one twice): PIC as it came. */
  whole(pic, ask) {
    // ((SHOW-M2) A changes answer being applied in slices lets go: this picture is the one taken.)
    if (this.job) this.clear("a whole picture came while changes were being applied");
    const files = Array.isArray(pic?.files) ? pic.files : [], outside = Array.isArray(pic?.outside) ? pic.outside : [], seq = Number(pic?.seq);
    if (!Number.isFinite(seq)) { this.drop("a picture without a seq"); return pic; }
    const run = pic.run ?? null;
    // ((SHOW-M) Its procs held by id, as it sends them.)
    const P = new Procs(pic.procs);
    if (P.bad) { this.drop(P.bad); return pic; }
    if (this.F === null) {
      const F = new Slots("f", files), O = new Slots("o", outside);
      if (F.bad || O.bad) { this.drop(F.bad ?? O.bad); return pic; }
      this.F = F; this.O = O; this.P = P; this.at = Number(pic.at); this.seq = seq; this.run = run; this.ask = ask; this.trust = true; this.why = null;
      return this.hand(pic, null);
    }
    // (The held object is kept for an entry with the same v only while the held lists are the series' own picture.)
    const same = this.trust && this.ask === ask && this.run === run, f = this.F.place(files, same), o = typeof f === "string" ? null : this.O.place(outside, same);
    if (typeof f === "string" || typeof o === "string") { this.drop(typeof f === "string" ? f : o); return pic; }
    this.P = P; this.at = Number(pic.at);
    this.seq = seq; this.run = run; this.ask = ask; this.trust = true; this.why = null;
    const n = f.set.length + f.gone.length + o.set.length + o.gone.length;
    return this.hand(pic, n <= DELTA_SHARE * (this.F.size + this.O.size) ? [f, o] : null);
  }
  /** Changes answer A (kind changes) asked with ASK: applied to the held picture, the whole picture made of it (with
   * `delta`), or null when it can't be (why says why; the Book lets go: the loop asks a whole picture). ((SHOW-M2) All at
   * once: applyJob's slices run to their end.) */
  apply(a, ask) { const j = this.applyJob(a, ask); for (;;) { const r = j.run(Infinity); if (r !== undefined) return r; } }
  /** ((SHOW-M2, for the picture loop) Changes answer A applied in slices: a job whose run(MS) does about MS ms of the work
   * (APPLY_SLICE_MS when not given) and answers undefined while there's more, then what apply answers (the picture made,
   * or null: why says why). Until it ends the Book holds nothing to ask after (holds false; warm does nothing) and the
   * picture it handed last is still the one drawn: nothing is drawn from a half-applied Book. A whole picture taken, a
   * drop, a clear or another answer applied meanwhile lets it go (its run answers null, the held lists' digests worked out
   * afresh). */
  applyJob(a, ask) { return new ApplyJob(this, a, ask); }
  // (The apply's work as steps: a pause between slices of entries.)
  *steps(a, ask) {
    const f = yield* this.F.applySteps(a.files), o = typeof f === "string" ? null : yield* this.O.applySteps(a.outside);
    if (typeof f === "string" || typeof o === "string") { this.job = null; this.spoilt(); this.clear(`files: ${typeof f === "string" ? f : o}`); return null; }
    // ((SHOW-M) The procs: held ones moved on by the whole seconds between the held picture and this one.)
    const sec = t => Math.floor(Number(t) / 1000), k = Number.isFinite(Number(a.at)) && Number.isFinite(this.at) ? sec(a.at) - sec(this.at) : 0;
    const pr = yield* this.P.applySteps(a.procs, k);
    if (typeof pr === "string") { this.job = null; this.clear(`procs: ${pr}`); return null; }
    this.job = null;
    const nF = Number(a.files_n), nO = Number(a.outside_n), nP = Number(a.procs_n);
    if (this.F.size !== nF || this.O.size !== nO || this.P.size !== nP) { this.clear(`the counts: ${this.F.size}/${this.O.size}/${this.P.size} held, ${a.files_n}/${a.outside_n}/${a.procs_n} sent`); return null; }
    const dig = hex8(this.F.digest() ^ this.O.digest() ^ this.P.dig);
    if (dig !== String(a.digest)) { this.clear(`the digest: ${dig} held, ${a.digest} sent`); return null; }
    this.seq = Number(a.seq); this.run = a.run ?? null; this.ask = ask; this.why = null;
    if (Number.isFinite(Number(a.at))) this.at = Number(a.at);
    return this.hand(a, [f, o, pr]);
  }
  // Why answer A can't be applied to the held picture (null: it can).
  misfit(a, ask) {
    if (this.job) return "another changes answer was being applied";
    if (!this.holds) return this.F === null ? "no picture held" : "the picture held has entries without v";
    if (!a || typeof a !== "object") return "no answer";
    if (!Number.isFinite(Number(a.seq)) || Number(a.after) !== this.seq) return `changes after ${a?.after}, the picture held is ${this.seq}`;
    if ((a.run ?? null) !== this.run) return `changes of run ${a.run ?? "none"}, the picture held is of ${this.run ?? "none"}`;
    if (ask !== this.ask) return UNFOLD_MISFIT;
    return null;
  }
}
// ((SHOW-M2) A changes answer being applied in slices (Book.applyJob). run(MS): its steps until MS ms have gone (looked at
// after each slice of APPLY_STEP entries), undefined while there's more, then its answer (kept: run again gives it).)
class ApplyJob {
  constructor(B, a, ask) {
    this.B = B; this.out = undefined; this.it = null; this.slices = 0;
    const why = B.misfit(a, ask);
    // (A misfit, or another answer still being applied: the Book lets go (that one too), a whole picture is asked.)
    if (why) { B.clear(why); this.out = null; return; }
    B.job = this;
    this.it = B.steps(a, ask);
  }
  run(ms = APPLY_SLICE_MS) {
    if (this.out !== undefined) return this.out;
    if (this.B.job !== this) return (this.out = null);
    const t0 = clockMs();
    this.slices++;
    for (;;) {
      const s = this.it.next();
      if (s.done) { if (this.B.job === this) this.B.job = null; return (this.out = s.value); }
      if (this.B.job !== this) return (this.out = null);
      if (clockMs() - t0 >= ms) return undefined;
    }
  }
  get done() { return this.out !== undefined; }
}
// ((SPEED-3) The misfit of changes asked with other --unfold folders than the picture held (main.js changesTake: it
// doesn't count toward stopping --changes).)
export const UNFOLD_MISFIT = "asked for other folders (--unfold) than the picture held";
