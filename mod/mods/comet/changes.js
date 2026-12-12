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
// picture to picture (treevis.js orders its change log, and History its looks, by it). The picture handed on is shaped as
// a whole one (files and outside arrays, the holes left out) plus `delta`: exactly what changed against the picture the
// Book handed before it (deltaOf). Anything that doesn't check out (the counts, the digest, an answer against another
// picture, another run or other --unfold folders, an entry without a path or v) lets the Book go: the loop asks a whole
// picture.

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
// A list's slots: entries in order with holes (HOLE), each path's slot (at), the holes' count, and the XOR of its entries'
// digest parts (dig: worked out when first needed).
class Slots {
  constructor(L, list) {
    this.L = L; this.e = list.slice(); this.at = new Map(); this.holes = 0; this.dig = null; this.bad = null;
    for (let i = 0; i < this.e.length; i++) {
      const x = this.e[i];
      if (!x || typeof x !== "object" || typeof x.path !== "string") { this.bad = "an entry without a path"; return; }
      if (!Number.isFinite(x.v)) { this.bad = "an entry without v"; return; }
      if (this.at.has(x.path)) { this.bad = `${x.path} twice`; return; }
      this.at.set(x.path, i);
    }
  }
  get size() { return this.e.length - this.holes; }
  digest() {
    if (this.dig === null) { let d = 0; for (const x of this.e) if (x !== HOLE) d ^= partOf(this.L, x); this.dig = d >>> 0; }
    return this.dig;
  }
  // Changes CH ({set, gone}) applied in place: {set, at, gone, was} (what was really changed), or a string (why not: the
  // slots are then spoilt, the Book lets them go).
  apply(ch) {
    if (!ch || typeof ch !== "object" || !Array.isArray(ch.set) || !Array.isArray(ch.gone)) return "its changes aren't {set, gone}";
    let d = this.digest();
    const gone = [], was = [], set = [], at = [];
    for (const p of ch.gone) {
      if (typeof p !== "string") return "a gone path that isn't text";
      const i = this.at.get(p);
      // (One that came and went since the picture asked after: never held.)
      if (i === undefined) continue;
      d ^= partOf(this.L, this.e[i]);
      this.e[i] = HOLE; this.at.delete(p); this.holes++;
      gone.push(p); was.push(i);
    }
    for (const x of ch.set) {
      if (!x || typeof x !== "object" || typeof x.path !== "string") return "a set entry without a path";
      if (!Number.isFinite(x.v)) return `${x.path} without v`;
      let i = this.at.get(x.path);
      if (i !== undefined) d ^= partOf(this.L, this.e[i]);
      else { i = this.e.length; this.e.push(HOLE); this.at.set(x.path, i); }
      this.e[i] = x;
      d ^= partOf(this.L, x);
      set.push(x); at.push(i);
    }
    this.dig = d >>> 0;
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
    this.e = list; this.at = new Map(); this.holes = 0;
    for (let i = 0; i < list.length; i++) this.at.set(list[i].path, i);
  }
}

// A list renumbered (its holes taken out) once its holes outnumber both PACK_MIN and its entries: the picture made then
// has no delta (each entry's place is its index again: treevis.js looks at every entry once).
export const PACK_MIN = 256;
// The fields a changes answer has that a picture hasn't (the picture handed on is shaped as a whole one).
const CHANGES_ONLY = ["after", "files_n", "outside_n", "digest"];

/** The copy's held picture for one space's asks (main.js's loop, a background poll): its seq, run, the --unfold folders
 * it was asked with (ask: unfoldKey), its lists' slots; `why`: why it let go last (null: it holds one, or never did). */
export class Book {
  constructor() { this.id = ++NEXT_ID; this.n = 0; this.why = null; this.clear(null); }
  clear(why) { this.seq = null; this.run = null; this.ask = null; this.F = null; this.O = null; this.last = null; if (why) this.why = why; }
  get holds() { return this.F !== null; }
  // (A picture made from the Book's lists: numbered, its places when its lists have holes.)
  handed(pic, place, delta) {
    IDS.set(pic, `${this.id}:${++this.n}`);
    if (place) PLACES.set(pic, place);
    if (delta) DELTAS.set(pic, delta);
    this.last = pic;
    return pic;
  }
  /** Whole picture PIC (kind picture) asked with --changes and --unfold folders ASK (unfoldKey): held as the next changes'
   * base when every entry has a path (each once) and v. Returns PIC (as it came: no delta). An engine that ignores
   * --changes answers pictures with no v: not held (why). */
  whole(pic, ask) {
    const F = new Slots("f", Array.isArray(pic?.files) ? pic.files : []), O = new Slots("o", Array.isArray(pic?.outside) ? pic.outside : []);
    const seq = Number(pic?.seq);
    if (F.bad || O.bad || !Number.isFinite(seq)) { this.clear(F.bad ?? O.bad ?? "a picture without a seq"); return pic; }
    this.F = F; this.O = O; this.seq = seq; this.run = pic.run ?? null; this.ask = ask; this.why = null;
    return this.handed(pic, null, null);
  }
  /** Changes answer A (kind changes) asked with ASK: applied to the held picture, the whole picture made of it (with
   * `delta`), or null when it can't be (why says why; the Book lets go: the loop asks a whole picture). */
  apply(a, ask) {
    const why = this.misfit(a, ask);
    if (why) { this.clear(why); return null; }
    const f = this.F.apply(a.files), o = typeof f === "string" ? null : this.O.apply(a.outside);
    if (typeof f === "string" || typeof o === "string") { this.clear(`files: ${typeof f === "string" ? f : o}`); return null; }
    const nF = Number(a.files_n), nO = Number(a.outside_n);
    if (this.F.size !== nF || this.O.size !== nO) { this.clear(`the counts: ${this.F.size}/${this.O.size} held, ${a.files_n}/${a.outside_n} sent`); return null; }
    const dig = hex8(this.F.digest() ^ this.O.digest());
    if (dig !== String(a.digest)) { this.clear(`the digest: ${dig} held, ${a.digest} sent`); return null; }
    // (Renumbered once its holes outnumber its entries: that picture goes without a delta, its places its indices.)
    let packed = false;
    for (const S of [this.F, this.O]) if (S.holes > PACK_MIN && S.holes > S.size) { S.pack(); packed = true; }
    const from = idOf(this.last), lf = this.F.list(), lo = this.O.list(), pic = a;
    for (const k of CHANGES_ONLY) delete pic[k];
    pic.kind = "picture";
    pic.files = lf.list;
    pic.outside = lo.list;
    this.seq = Number(a.seq); this.run = a.run ?? null; this.ask = ask;
    if (packed) return this.handed(pic, null, null);
    const delta = { from, files: f, outside: o };
    Object.defineProperty(pic, "delta", { value: delta, enumerable: false, writable: true, configurable: true });
    return this.handed(pic, lf.place || lo.place ? [lf.place, lo.place] : null, delta);
  }
  // Why answer A can't be applied to the held picture (null: it can).
  misfit(a, ask) {
    if (!this.holds) return "no picture held";
    if (!a || typeof a !== "object") return "no answer";
    if (!Number.isFinite(Number(a.seq)) || Number(a.after) !== this.seq) return `changes after ${a?.after}, the picture held is ${this.seq}`;
    if ((a.run ?? null) !== this.run) return `changes of run ${a.run ?? "none"}, the picture held is of ${this.run ?? "none"}`;
    if (ask !== this.ask) return "asked for other folders (--unfold) than the picture held";
    return null;
  }
}
