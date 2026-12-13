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

// FNV-1a 32 over the UTF-16 code units of S (Math.imul keeps it in 32 bits, as the engine's u32 wrapping multiply).
export function fnv(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}
// An entry's part of the digest (L "f" files, "o" outside).
export const partOf = (L, e) => fnv(`${L}:${e.path}\u0000${e.v}`);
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
// ((CRASH4) One copy of what didn't change for every view of a space: each view's Book parsed and kept its own copy of
// every entry (the owner's picture: ~4,150 entries, 1.2-1.5 MB of JSON; the pictures were half of what two views kept).
// The entries a series (space, run, --unfold folders) holds now, by path, in a table every Book of that series shares
// (SHARES, this build's; on globalThis as PARTS is, so a new build's first Monitor lets go of the build before's: main.js
// takeOver, sharesTakeOver. Only the build before's: a Book may join before its view's first render): an
// entry that comes with the same path and v as the table's is that object (the same sent form: v is the seq it last
// changed), so two views of a space hold one copy of it. Nothing writes to an entry. The table goes with the series'
// last Book (leave). TEST-ONLY switch: SHARE_ON.on false keeps a copy each, as before.)
const SHARE = "comet.share", SHARES = new Map();
export const SHARE_ON = { on: true };
/** The series table KEY, joined (its users counted). */
export function shareJoin(key) {
  const R = SHARES;
  let T = R.get(key);
  if (!T) R.set(key, (T = { key, f: new Map(), o: new Map(), users: 0 }));
  T.users++;
  return T;
}
/** Series table T left: gone with its last user. */
export function shareLeave(T) {
  if (!T || T.users <= 0) return;
  if (--T.users > 0) return;
  if (SHARES.get(T.key) === T) SHARES.delete(T.key);
  T.f.clear(); T.o.clear();
}
const forget = R => { for (const T of R.values()) { T.f.clear(); T.o.clear(); T.users = 0; } R.clear(); };
/** (main.js takeOver) The build before's series tables let go (its module stays in the VM after a reload); this
 * build's on globalThis from now. */
export function sharesTakeOver() {
  const old = globalThis[SHARE];
  if (old instanceof Map && old !== SHARES) forget(old);
  globalThis[SHARE] = SHARES;
}
/** (TEST-ONLY) Every table of this build let go. */
export const forgetShares = () => forget(SHARES);
/** (TEST-ONLY) The tables now: [key, users, entries]. */
export const sharesNow = () => [...SHARES.values()].map(T => [T.key, T.users, T.f.size + T.o.size]);
// A list's slots: entries in order with holes (HOLE), each path's slot (at), the holes' count, the XOR of its entries'
// digest parts (dig: worked out when first needed; null too while an entry has no v: vOK false), a stamp per slot (mark:
// a whole list's placing).
class Slots {
  constructor(L, list) {
    this.L = L; this.e = list.slice(); this.at = new Map(); this.holes = 0; this.dig = null; this.bad = null; this.mark = []; this.g = 0; this.vOK = true; this.T = null;
    for (let i = 0; i < this.e.length; i++) {
      const x = this.e[i];
      if (!x || typeof x !== "object" || typeof x.path !== "string") { this.bad = "an entry without a path"; return; }
      if (this.at.has(x.path)) { this.bad = `${x.path} twice`; return; }
      if (!Number.isFinite(x.v)) this.vOK = false;
      this.at.set(x.path, i);
    }
  }
  get size() { return this.e.length - this.holes; }
  // ((CRASH4) Entry X as the series holds it: the table's object for its path when its v is X's, else X (the table's from now).)
  own(x) {
    const M = this.T;
    if (M === null || !Number.isFinite(x.v)) return x;
    const t = M.get(x.path);
    if (t !== undefined && t.v === x.v) return t;
    M.set(x.path, x);
    return x;
  }
  // ((CRASH4) Every held entry as series table M holds it (a series joined).)
  share(M) {
    this.T = M;
    if (M === null) return;
    for (let i = 0; i < this.e.length; i++) { const x = this.e[i]; if (x !== HOLE) this.e[i] = this.own(x); }
  }
  // (Path P's held entry H let go: the table's too, when it's that object.) ((CRASH5, REV-CRASH4 finding 4) Or when the
  // table's is no newer than SEQ, the picture this list now holds, in which P is gone: a view that left the series kept
  // such objects in the table (a path set by it, then gone before the views left set it again), up to the series' end.)
  unshare(p, h, seq = null) {
    if (this.T === null) return;
    const t = this.T.get(p);
    if (t !== undefined && (t === h || (seq !== null && Number.isFinite(t.v) && t.v <= seq))) this.T.delete(p);
  }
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
  // slots are then spoilt, the Book lets them go).
  apply(ch, seq = null) {
    this.g++;
    if (!this.vOK) return "the picture held has entries without v";
    if (!ch || typeof ch !== "object" || !Array.isArray(ch.set) || !Array.isArray(ch.gone)) return "its changes aren't {set, gone}";
    let d = this.digest();
    const gone = [], was = [], set = [], at = [];
    for (const p of ch.gone) {
      if (typeof p !== "string") return "a gone path that isn't text";
      const i = this.at.get(p);
      // (One that came and went since the picture asked after: never held.) ((CRASH5) The table's, if no newer: another
      // view of the series held it and left.)
      if (i === undefined) { this.unshare(p, undefined, seq); continue; }
      d ^= partOf(this.L, this.e[i]);
      this.unshare(p, this.e[i], seq);
      this.e[i] = HOLE; this.at.delete(p); this.holes++;
      gone.push(p); was.push(i);
    }
    const folds = [];
    for (let x of ch.set) {
      if (!x || typeof x !== "object" || typeof x.path !== "string") return "a set entry without a path";
      if (!Number.isFinite(x.v)) return `${x.path} without v`;
      x = this.own(x);
      let i = this.at.get(x.path);
      if (i !== undefined) { const h = this.e[i]; d ^= partOf(this.L, h); if (x.folded && !h.folded) folds.push(i); }
      else { i = this.e.length; this.e.push(HOLE); this.at.set(x.path, i); if (x.folded) folds.push(i); }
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
  place(list, same, seq = null) {
    const g = ++this.g, set = [], at = [], gone = [], was = [], folds = [];
    let d = this.dig, vOK = true;
    for (let x of list) {
      if (!x || typeof x !== "object" || typeof x.path !== "string") return "an entry without a path";
      const v = Number.isFinite(x.v);
      if (v) x = this.own(x);
      if (!v) vOK = false;
      let i = this.at.get(x.path);
      if (i !== undefined) {
        if (this.mark[i] === g) return `${x.path} twice`;
        this.mark[i] = g;
        const h = this.e[i];
        if (same && v && h.v === x.v) continue;
        if (d !== null) d ^= partOf(this.L, h);
        if (x.folded && !h.folded) folds.push(i);
      } else { i = this.e.length; this.e.push(HOLE); this.mark[i] = g; this.at.set(x.path, i); if (x.folded) folds.push(i); }
      this.e[i] = x;
      if (d !== null && v) d ^= partOf(this.L, x);
      set.push(x); at.push(i);
    }
    for (const [p, i] of this.at) if (this.mark[i] !== g) {
      if (d !== null) d ^= partOf(this.L, this.e[i]);
      this.unshare(p, this.e[i], seq);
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

// A list renumbered (its holes taken out) once its holes outnumber both PACK_MIN and its entries: the picture made then
// has no delta (each entry's place is its index again: treevis.js looks at every entry once). A whole picture's delta is
// given while what changed is at most DELTA_SHARE of its entries (else every entry is looked at: no delta).
export const PACK_MIN = 256, DELTA_SHARE = 0.5;
// The fields a changes answer has that a picture hasn't (the picture handed on is shaped as a whole one).
const CHANGES_ONLY = ["after", "files_n", "outside_n", "digest"];

/** The copy's held picture for one space's asks (main.js's loop): its seq, run, the --unfold folders it was asked with
 * (ask: unfoldKey), its lists' slots; `why`: why it let go last. It holds one for changes (holds) while every entry has v
 * and nothing went wrong since its last whole picture (trust). Letting go keeps the slots' order: the whole picture
 * asked then is placed in it (the order stays the one a series of whole pictures would have had). */
export class Book {
  // ((CRASH4) SPACE: the space whose pictures it holds (the series tables' key, with the run and the --unfold folders).)
  constructor(space = null) { this.id = ++NEXT_ID; this.n = 0; this.why = null; this.space = space; this.shared = null; this.drop(null); }
  drop(why) { this.leave(); this.seq = null; this.run = null; this.ask = null; this.F = null; this.O = null; this.last = null; this.trust = false; if (why) this.why = why; }
  // ((CRASH4) Its series' table joined (its held entries as the table holds them), or the one before left for another.)
  join(run, ask) {
    if (!SHARE_ON.on || this.space === null || this.F === null) return;
    const key = `${this.space}\u0000${run ?? ""}\u0000${ask ?? ""}`;
    if (this.shared?.key === key) return;
    this.leave();
    this.shared = shareJoin(key);
    this.F.share(this.shared.f); this.O.share(this.shared.o);
  }
  /** ((CRASH4) Its series' table left (a view closed, another space, the Book let go). */
  leave() {
    if (this.shared === null) return;
    const T = this.shared;
    this.shared = null;
    if (this.F) this.F.T = null;
    if (this.O) this.O.T = null;
    shareLeave(T);
  }
  clear(why) { this.trust = false; if (why) this.why = why; }
  get holds() { return this.F !== null && this.trust && this.F.vOK && this.O.vOK; }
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
    for (const k of CHANGES_ONLY) delete pic[k];
    pic.kind = "picture";
    pic.files = lf.list;
    pic.outside = lo.list;
    IDS.set(pic, `${this.id}:${++this.n}`);
    if (!packed && (lf.place || lo.place)) PLACES.set(pic, [lf.place, lo.place]);
    if (!packed && D) {
      const delta = { from, files: D[0], outside: D[1] };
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
    const files = Array.isArray(pic?.files) ? pic.files : [], outside = Array.isArray(pic?.outside) ? pic.outside : [], seq = Number(pic?.seq);
    if (!Number.isFinite(seq)) { this.drop("a picture without a seq"); return pic; }
    const run = pic.run ?? null;
    if (this.F === null) {
      const F = new Slots("f", files), O = new Slots("o", outside);
      if (F.bad || O.bad) { this.drop(F.bad ?? O.bad); return pic; }
      this.F = F; this.O = O; this.seq = seq; this.run = run; this.ask = ask; this.trust = true; this.why = null;
      this.join(run, ask);
      return this.hand(pic, null);
    }
    // (The held object is kept for an entry with the same v only while the held lists are the series' own picture.)
    if (this.shared !== null && this.shared.key !== `${this.space}\u0000${run ?? ""}\u0000${ask ?? ""}`) this.leave();
    const sq = Number.isFinite(Number(seq)) ? Number(seq) : null, same = this.trust && this.ask === ask && this.run === run, f = this.F.place(files, same, sq), o = typeof f === "string" ? null : this.O.place(outside, same, sq);
    if (typeof f === "string" || typeof o === "string") { this.drop(typeof f === "string" ? f : o); return pic; }
    this.seq = seq; this.run = run; this.ask = ask; this.trust = true; this.why = null;
    this.join(run, ask);
    const n = f.set.length + f.gone.length + o.set.length + o.gone.length;
    return this.hand(pic, n <= DELTA_SHARE * (this.F.size + this.O.size) ? [f, o] : null);
  }
  /** Changes answer A (kind changes) asked with ASK: applied to the held picture, the whole picture made of it (with
   * `delta`), or null when it can't be (why says why; the Book lets go: the loop asks a whole picture). */
  apply(a, ask) {
    const why = this.misfit(a, ask);
    if (why) { this.clear(why); return null; }
    const sq = Number.isFinite(Number(a.seq)) ? Number(a.seq) : null, f = this.F.apply(a.files, sq), o = typeof f === "string" ? null : this.O.apply(a.outside, sq);
    if (typeof f === "string" || typeof o === "string") { this.clear(`files: ${typeof f === "string" ? f : o}`); return null; }
    const nF = Number(a.files_n), nO = Number(a.outside_n);
    if (this.F.size !== nF || this.O.size !== nO) { this.clear(`the counts: ${this.F.size}/${this.O.size} held, ${a.files_n}/${a.outside_n} sent`); return null; }
    const dig = hex8(this.F.digest() ^ this.O.digest());
    if (dig !== String(a.digest)) { this.clear(`the digest: ${dig} held, ${a.digest} sent`); return null; }
    this.seq = Number(a.seq); this.run = a.run ?? null; this.ask = ask; this.why = null;
    return this.hand(a, [f, o]);
  }
  // Why answer A can't be applied to the held picture (null: it can).
  misfit(a, ask) {
    if (!this.holds) return this.F === null ? "no picture held" : "the picture held has entries without v";
    if (!a || typeof a !== "object") return "no answer";
    if (!Number.isFinite(Number(a.seq)) || Number(a.after) !== this.seq) return `changes after ${a?.after}, the picture held is ${this.seq}`;
    if ((a.run ?? null) !== this.run) return `changes of run ${a.run ?? "none"}, the picture held is of ${this.run ?? "none"}`;
    if (ask !== this.ask) return UNFOLD_MISFIT;
    return null;
  }
}
// ((SPEED-3) The misfit of changes asked with other --unfold folders than the picture held (main.js changesTake: it
// doesn't count toward stopping --changes).)
export const UNFOLD_MISFIT = "asked for other folders (--unfold) than the picture held";
