// (R2F-d) The visible set in tree mode, kept from picture to picture: view.js visibleSet's answers for what tree mode
// reads (tree.js: folded, lit, held, gray; flow.js and main.js: procs, dim, decaying, boxes (histUnfold, the pointer's
// hold), matches, found), worked out from what changed since the picture before instead of every entry afresh. Merge
// M5 measured visibleSet at 39-50 ms on a cargo build's busiest pictures in Herdr's engine (3,300-3,500 boxes): the
// programs' own files (ownFiles: regexes per outside entry and toucher, ~34 ms), the boxes' Health (a Map per box,
// ~11 ms), each box's ticks and meter goal (~6 ms), the drawn set (~2.5 ms).
// - The index (TV, kept on the copy's Health, so a new space or a Health made anew starts it again): a record per path
//   of the picture, its entry's touches ([id, count] of each `who` row), its last touch and kinds as last seen. An entry
//   whose record says the same feeds nothing (Health.take's rule: no new touches), so only the changed ones are fed,
//   by the same rule as Health.take, on the same Health (point.js reads its `since`, life.js its ends).
// - Own files: an outside entry is a program's own file when one of the processes that touched it (its `who`, those
//   the picture has) or that list it (their `files`) is named as its path is (view.js ownedBy, namesOf); each path's
//   answer kept per program name (OWN), worked out again only when its touchers changed, one of them came, went or was
//   renamed (by id: BY), a process's `files` listing changed for it, its alert or sensitivity changed, or the `own`
//   Try switch.
// - Not made in tree mode (layout.js's alone, boxes mode): `ticks`, `next`, `own` (null here). `boxes` is the drawn set
//   as a Set made only when something reads more of it than whether it holds a path (Drawn).
// The search, the chips' kinds, the count, tracking and the whole space are as visibleSet works them: they narrow
// which processes show and which boxes are lit, over the boxes (only while one of them is on).
import { keep } from "./build.js";
import { Health, KINDS, ticksOf, mostOf, fed, ticksLeft, lifeFrom, pattern, matches, ranked, pointedAt, namesOf } from "./view.js";
// ((MD) A picture of what changed (changes.js): its delta against the picture the Book handed before it, and its entries'
// places (slots) when its lists have holes.)
import { deltaOf, idOf, placeOf } from "./changes.js";
// ((SHOW-M5) The chips as toggles: the tree's entries seen through the lens.)
import { lensEntry, alarmEnd, alertTimes, keptLit } from "./lens.js";

// (view.js touchesOf) A box's touches by process: the most any of its `who` rows says; null: no `who`.
function touchesOf(e) {
  if (!Array.isArray(e.who)) return null;
  const by = new Map();
  for (const w of e.who) if (Array.isArray(w) && typeof w[0] === "string") by.set(w[0], Math.max(by.get(w[0]) ?? 0, Number(w[2]) || 0));
  return by;
}
// (view.js kindsAt) The kinds a box shows for process ID (null: any).
function kindsAt(e, id) {
  const who = Array.isArray(e.who) ? e.who : null, out = new Set();
  if (!who) { if (e.did) out.add(e.did); if (e.gone) out.add("gone"); return out; }
  let last = null;
  for (const w of who) {
    if (!Array.isArray(w)) continue;
    if (id === null || w[0] === id) out.add(w[1]);
    if (!last || (w[3] ?? 0) > (last[3] ?? 0)) last = w;
  }
  if (e.gone && (id === null ? who.length > 0 || e.did : last?.[0] === id)) out.add("gone");
  if (id === null && e.did && !who.length) out.add(e.did);
  return out;
}
const NOT_ROW = {};
// ((MOD-2C4, TRUTH-2C's finding 1) A plain folder of the picture's files: a folder's own entry with no touch (the listing's
// folders, no record: the log's readers find them in log.folders). One with a touch (listed, its details read, made,
// removed, moved) is a record as a file's: its row in the tree, its lit and held, the change log's readers (the chips,
// History, the files rows) take it as a file's.)
const plainOf = e => Boolean(e.folder && !e.folded) && !(Number.isFinite(e.last) || typeof e.gone === "number");
const whoOf = e => {
  if (!Array.isArray(e.who)) return null;
  const k = new Array(2 * e.who.length);
  for (let i = 0; i < e.who.length; i++) { const w = e.who[i]; k[2 * i] = Array.isArray(w) ? w[0] : NOT_ROW; k[2 * i + 1] = Array.isArray(w) ? w[2] : undefined; }
  return k;
};
// (OWN) ownedBy's answers by path and a process's names (namesOf joined), and each path's names as ownedBy reads them
// (its parts, leading dots dropped, any case), made once a path: pure, so one for every copy; let go whole past OWN_MAX
// paths. (view.js ownedBy's rule, step for step: a name of 2 or more letters a part starts with.)
const OWN = keep(new Map()), OWN_MAX = 20000;
function partsOf(path) {
  const out = [];
  for (const part of String(path ?? "").split("/")) {
    let k = 0;
    while (k < part.length && part.charCodeAt(k) === 46) k++;
    const p = (k ? part.slice(k) : part).toLowerCase();
    if (p) out.push(p);
  }
  return out;
}
function ownedOnce(path, key, names) {
  let m = OWN.get(path);
  if (m === undefined) { if (OWN.size >= OWN_MAX) OWN.clear(); m = { parts: partsOf(path), by: new Map() }; OWN.set(path, m); }
  let v = m.by.get(key);
  if (v === undefined) {
    const ns = names.filter(n => n.length >= 2);
    v = ns.length > 0 && m.parts.some(p => ns.some(n => p.startsWith(n)));
    m.by.set(key, v);
  }
  return v;
}

// (Drawn) The drawn set of one visible set (not the whole space's): whether it holds a path is worked out from that
// path's record as it is until the next set changes it (its own file or not, touched, its ticks' end against the set's
// NOW, lit) and the set's own held boxes and the boxes its comets were on ((ALERT-2C) an alert's box by its ticks as any
// other's, seen or not: no longer drawn whatever its ticks), so nothing is made per box for
// it; the next set asks it of each box before changing the box's record (the pointer's hold: Health.kept), and asked
// later than that it throws (nothing holds one so long). Anything more (histUnfold adds a history entry's paths; a check
// lists it) makes it a plain Set first, while its records are still its own (before the next set: else it throws).
export class Drawn extends Set {
  constructor(tv, gen, now, lit, held, on) { super(); Object.assign(this, { tv, gen, now, lit, held, on, made: false }); }
  holds(r) { return !r.mine && r.act && (this.lit === null || this.lit.has(r.p)) && r.end > this.now; }
  make() {
    if (this.made) return;
    if (this.tv.gen !== this.gen) throw new Error("the drawn set of an older visible set (treevis.js Drawn)");
    for (const r of this.tv.recs.values()) if (this.holds(r)) super.add(r.p);
    for (const p of this.held) super.add(p);
    for (const p of this.on) super.add(p);
    this.made = true;
  }
  has(p) {
    if (this.made) return super.has(p);
    if (this.tv.gen !== this.gen && !(this.tv.gen === this.gen + 1 && this.tv.passing)) throw new Error("the drawn set of an older visible set (treevis.js Drawn)");
    if (this.on.has(p) || this.held.has(p)) return true;
    const r = this.tv.recs.get(p);
    return r !== undefined && this.holds(r);
  }
  add(p) { this.make(); return super.add(p); }
  delete(p) { this.make(); return super.delete(p); }
  clear() { this.make(); return super.clear(); }
  get size() { this.make(); return super.size; }
  forEach(f, t) { this.make(); return super.forEach(f, t); }
  values() { this.make(); return super.values(); }
  keys() { this.make(); return super.keys(); }
  entries() { this.make(); return super.entries(); }
  [Symbol.iterator]() { this.make(); return super.values(); }
}
// A box's ticks' end (ms, the pictures' clock) from its Health ST, one taken every TICK s: alive while the clock is before
// it (Health.level's ticks over 0: a whole number of ticks, so floor((now - at) / tick) < h is now < at + h tick);
// Infinity while stopped, -Infinity with none left or no Health.
const endOf = (st, tick) => st === undefined || !(st.h > 0) ? -Infinity : tick === null ? Infinity : st.at + st.h * tick * 1000;

// (A process's names as the own-files rule takes them, by its name and agent: namesOf's regexes once per name.)
const NAMES = keep(new Map()), NAMES_MAX = 2000;
function namesKey(pr) {
  const k = `${pr?.name ?? ""}\u0000${pr?.agent ?? ""}`;
  let v = NAMES.get(k);
  if (v === undefined) { if (NAMES.size >= NAMES_MAX) NAMES.clear(); const names = namesOf(pr); v = { key: names.join("\u0001"), names }; NAMES.set(k, v); }
  return v;
}
// ((SPEED-2b) The pictures' change log, for the parts that keep records of their own from picture to picture
// (history.js, tabs.js's chip counts, files.js's rows): for each picture the index fed, the records whose entry says
// anything new (a new path too; anything those parts read of it: its touches, what was done, its deletion, folder, fold
// and count, its `who` rows), the paths gone, the plain folders the index leaves out (folders: their entries), whether a
// path came twice (dup); numbered by feed (n) on one index (ix), with the index's records (recs: each one's entry (e)
// and place in the picture (k: its list's, then its place there)). The log holds no picture.)
let TVID = 0;
const LOGS = new WeakMap();
/** The change log of picture PIC (made when treeVisible first took it), null: none. ((SHARE-2Cd, REV-SHARE-2C issue 2) One
 * per visible-set index: the views of a space share its pictures (feed.js), and each view's index numbers its own log,
 * which its tree, files rows, History and counts follow. H given: the log of H's index (null: H has none, or its index
 * never took PIC); not given (the checks): the newest.) */
export const logOf = (pic, H) => {
  const m = pic && typeof pic === "object" ? LOGS.get(pic) : undefined;
  if (m === undefined) return null;
  if (H !== undefined) return m.get(H?.tv?.id) ?? null;
  let last = null;
  for (const l of m.values()) last = l;
  return last;
};
// ((SHARE-2Cd) The logs kept a picture: one a view of its space; past that the oldest goes.)
const LOGS_MOST = 8;
/** ((SHARE-2Cd) Health H's log of picture PIC let go (main.js close: its view closed): a log holds its index's records,
 * kept as long as the picture, which the space's other views hold.) */
export function logLeave(pic, H) {
  const m = pic && typeof pic === "object" ? LOGS.get(pic) : undefined;
  if (m !== undefined && H?.tv) m.delete(H.tv.id);
}
const sameList = (a, b) => { if (a === b) return true; if (!a || !b || a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
// The index for Health H: made anew when another space, a Health started again, or a picture visibleSet took in between
// (H.pic is then not the index's) has left it behind.
function indexOf(H) {
  const tv = H.tv;
  if (tv && tv.boxes === H.boxes && tv.space === H.space && tv.pic === H.pic) return tv;
  return H.tv = { boxes: H.boxes, space: H.space, pic: undefined, gen: 0, fresh: true, id: ++TVID, fed: 0, recs: new Map(), by: new Map(), ids: new Map(), has: new Map(),
    alerts: new Set(), own: null, folded: new Set(), out: null, order: null, top: -Infinity, tick: undefined, plain: new Map() };
}
// Record R's candidates for owning it changed to CAND: the index by process id (BY) follows.
function candTo(tv, r, cand) {
  const was = r.cand;
  if (sameList(was, cand)) return;
  if (was) for (const id of was) if (!cand.includes(id)) { const s = tv.by.get(id); if (s) { s.delete(r); if (!s.size) tv.by.delete(id); } }
  for (const id of cand) if (!was || !was.includes(id)) { let s = tv.by.get(id); if (!s) tv.by.set(id, s = new Set()); s.add(r); }
  r.cand = cand;
}

/** The visible set for picture PIC in tree mode: view.js visibleSet's options and answers (but `ticks`, `next`, `own`:
 * null), kept from picture to picture on O.health (a Health of its own when absent: nothing kept). */
// ((SPEED-2b, for SPEED-2a's stages) A space's first picture (no index on its Health yet, coldOf) costs 34-39 ms in
// Herdr's engine with 3,500 entries: over several turns, each feeds treeVisible the picture's first entries (coldParts:
// pictures of the first 1/N, 2/N, ... of each list, the same entry objects), and the last the picture itself, whose pass
// finds the parts' records unchanged and makes only the rest; the answers and the Health are those of the picture alone.)
// (coldOf: no index on Health H for PIC's space yet and no boxes kept on it: the parts' way gives the same Health.)
export const coldOf = (H, pic) => !(H instanceof Health) || H.space !== (pic?.space?.id ?? null) ? true : (!H.tv || H.tv.pic !== H.pic || H.tv.boxes !== H.boxes) && H.boxes.size === 0;
export function coldParts(pic, n) {
  const out = [], f = pic.files ?? [], g = pic.outside ?? [];
  for (let i = 1; i < n; i++) out.push({ ...pic, files: f.slice(0, Math.floor(f.length * i / n)), outside: g.slice(0, Math.floor(g.length * i / n)) });
  out.push(pic);
  return out;
}
export function treeVisible(pic, o = {}) {
  const now = o.now ?? pic.at ?? 0, procs = (pic.procs ?? []).filter(p => p && typeof p.id === "string");
  const byId = new Map(procs.map(p => [p.id, p]));
  const ids = o.ids instanceof Set ? o.ids : null, { re } = ids ? { re: null } : pattern(o.find), searched = re !== null || ids !== null;
  const track = typeof o.track === "string" && o.track ? o.track : null;
  // (The search first, as visibleSet's: a pass cut short throws here, before anything is changed.)
  const searchedProcs = ids ? procs.filter(pr => ids.has(pr.id)) : procs.filter(pr => matches(re, pr));
  const found = searched ? new Set(searchedProcs.map(p => p.id)) : null;
  let shownProcs = track === null ? searchedProcs : searchedProcs.filter(pr => pr.terminal === track);
  const matched = searched ? shownProcs.length : null;
  // ((SHOW-M5) The chips' lens (lens.js lensOf; null: everything shows). A list of kinds (O.kinds, the checks' older way)
  // is taken as the lens of those chips.)
  const lens = o.lens !== undefined ? o.lens ?? null : Array.isArray(o.kinds) && o.kinds.length && KINDS.some(k => !o.kinds.includes(k))
    ? { kinds: new Set(o.kinds.filter(k => KINDS.includes(k))), alert: false, alerts: new Set(), key: o.kinds.filter(k => KINDS.includes(k)).join(",") } : null;
  const kinds = lens ? lens.kinds : null;
  const count = Number.isInteger(o.count) && o.count >= 1 ? o.count : null;
  // ((MD, round 2: "nothing is exempt") Tree mode folds no program's own files: every outside entry is a box as any other,
  // and nothing of the own-files rule is worked out (its cost: ~34 ms on a cargo build's busiest pictures once).)
  const T = ticksOf(o.ticks), tick = T.tick_s, whole = Boolean(o.whole), own = false;
  // ((ALERT-2C, the owner, Dec 14: "their life runs out like others. It does not have to wait for me to view") An alert's box
  // lives on its ticks as any other, seen or not: its clock is no longer held while it's unseen (H1's "an unseen alert's
  // box keeps its ticks"), so it counts among the boxes still losing ticks (decaying: the per-second layout comes for an
  // alert alone too, its rows' meters running down, MOD-2C6d's note) and leaves the drawn set when they run out.)
  const alerts = pic.alerts ?? [];
  const allAlertPaths = new Set(alerts.map(a => a?.path).filter(Boolean));
  // (Health.take's start: another space starts again; the clock's speed; the same picture again feeds nothing.)
  const H = o.health instanceof Health ? o.health : new Health(), space = pic?.space?.id ?? null;
  if (space !== H.space) { H.space = space; H.pic = null; H.boxes = new Map(); H.kept = null; }
  H.retick(now, tick);
  const feed = pic !== H.pic, tv = indexOf(H), fresh = tv.fresh, gen = ++tv.gen, recs = tv.recs;
  tv.fresh = false;
  // (The comets: the count; the picked one and those with an alert. ((SHOW-M5) The chips no longer hide processes: every
  // one stays listed, those with no row of a kind on in the tree now dimmed there (tree.js L.bright).)
  if (count !== null) shownProcs = ranked(shownProcs, o.rank === "recent" ? "recent" : "busiest").slice(0, count);
  const P = new Set(shownProcs.map(p => p.id));
  if (o.pick && byId.has(o.pick)) P.add(o.pick);
  // ((ALERT-2Cd) ALONE: the processes shown only for their alerts (none: null).)
  let alone = null;
  // ((ALERT-2Ce, REV-ALERT-2Cc's finding 1; his rule: an alert's signs end with its Row life) A process the search doesn't
  // show is shown for an alert only while that file's alarm lives at NOW (O.alarm: { life (ms), floor, lit, kept }, the
  // tree's rule: lens.js alarmEnd from the alert touch's light, the one the drawn layout kept for it, L.alarmK, by keptLit;
  // the drawn layout's, not its L.alarms, so a new alert's process shows in the layout that draws its red row), so its
  // comet, cable and other files go with its red row (the life timer's layout at the alarm's end lays the search out
  // again). No O.alarm: every alert's process, as before (the pure checks that hand none).)
  const AR = o.alarm && typeof o.alarm === "object" && Number.isFinite(o.alarm.life) ? o.alarm : null;
  let alive = null;
  if (AR !== null) {
    let need = null;
    for (const a of alerts) if (a?.proc && byId.has(a.proc) && !P.has(a.proc) && typeof a.path === "string") (need ??= new Set()).add(a.path);
    if (need !== null) {
      alive = new Map();
      const at = alertTimes(pic), K = AR.kept instanceof Map ? AR.kept : null, lit0 = typeof AR.lit === "function" ? AR.lit : null;
      const floor = Number.isFinite(AR.floor) ? AR.floor : -Infinity;
      look: for (const list of [pic.files ?? [], pic.outside ?? []]) for (const e of list) {
        const p = e?.path;
        if (!need.has(p) || alive.has(p)) continue;
        const k = K !== null ? K.get(p) : undefined, lit = k !== undefined && k[0] > -Infinity && k[1] > -Infinity ? keptLit(lit0, k[0], k[1]) : lit0;
        alive.set(p, alarmEnd(e, at.get(p), AR.life, floor, lit) > now);
        if (alive.size === need.size) break look;
      }
    }
  }
  for (const a of alerts) {
    const id = a?.proc;
    if (!id || P.has(id) || !byId.has(id) || (AR !== null && alive?.get(a.path) !== true)) continue;
    (alone ??= new Set()).add(id); P.add(id);
  }
  const dim = new Set();
  for (const id of P) for (let up = byId.get(id)?.parent, k = 0; up && k < 64; up = byId.get(up)?.parent, k++) if (!P.has(up) && byId.has(up)) dim.add(up);
  const narrowed = searched || count !== null || lens !== null || track !== null;
  const on = new Set();
  for (const id of [...P, ...dim]) { const at = byId.get(id)?.at; if (typeof at === "string") on.add(at); }
  const held = new Set(), names = whole ? null : pointedAt(pic, o.point), before = H.kept ?? null;
  // ((MD) A picture of what changed (changes.js deltaOf): only the entries it names, and the records this index marks
  // (an own-files answer to work out again), are looked at, when the
  // delta is against the picture this index took last and nothing else makes every entry worth a look (the own-files
  // switch or the ticks' speed changed, a search, the chips or the count narrowing, tracking, the whole space, the
  // pointer holding boxes): the same answers, the same Health and the same change log as looking at every entry
  // (o.delta false: always every entry, for the checks).)
  const D = o.delta === false ? null : deltaOf(pic);
  const viaDelta = D !== null && feed && !fresh && H.pic != null && idOf(H.pic) === D.from && idOf(pic) !== undefined && tv.own === own && tv.tick === tick && !narrowed && !whole && names === null;
  const todo = viaDelta ? new Set() : null;
  // ---- own files: what can change a path's answer since the set before (its own entry's change is found as it's seen):
  // a process came, went or was renamed (its paths by BY), a process's `files` listing it, its alert, the Try switch.
  // ((MD) Only while own files fold (never in tree mode now: own is false): the rest of this part is the rule's.)
  const nm = new Map(), hasNow = new Map();
  const redo = r => { if (r) { r.od = true; if (todo !== null) todo.add(r); } };
  if (own || tv.own !== own) {
  for (const pr of procs) nm.set(pr.id, namesKey(pr));
  for (const pr of procs) for (const f of pr.files ?? []) {
    if (!Array.isArray(f)) continue;
    let l = hasNow.get(f[0]);
    if (l === undefined) hasNow.set(f[0], l = []);
    if (l[l.length - 1] !== pr.id) l.push(pr.id);
  }
  if (tv.own !== own) { for (const r of recs.values()) r.od = true; tv.own = own; }
  for (const [id, n] of nm) if (tv.ids.get(id) !== n.key) for (const r of tv.by.get(id) ?? []) redo(r);
  for (const id of tv.ids.keys()) if (!nm.has(id)) for (const r of tv.by.get(id) ?? []) redo(r);
  tv.ids = new Map([...nm].map(([id, n]) => [id, n.key]));
  for (const [p, l] of hasNow) if (!sameList(tv.has.get(p), l)) redo(recs.get(p));
  for (const p of tv.has.keys()) if (!hasNow.has(p)) redo(recs.get(p));
  tv.has = hasNow;
  for (const p of allAlertPaths) if (!tv.alerts.has(p)) redo(recs.get(p));
  for (const p of tv.alerts) if (!allAlertPaths.has(p)) redo(recs.get(p));
  tv.alerts = allAlertPaths;
  }
  // ---- each box of the picture against its record.
  // ((ALERT-2Cd, the lead's rule, Dec 15: an alert's look lives as long as its touch) ALERTLIT: the paths an alert names
  // that are lit only for it (its path, or a process shown only for its alerts touched it): tree.js keeps them lit only
  // while their alert's look lives (its `sens`, the layout's L.alarms), so a file stat'ed after an old alert isn't a plain
  // row the search doesn't match.)
  const lit = narrowed ? new Set() : null, wholeList = whole ? [] : null, alertLit = lit !== null && allAlertPaths.size ? new Set() : null;
  const byOthers = (e, le) => { const who = Array.isArray(le?.who) ? le.who : null; if (who) for (const w of who) if (Array.isArray(w) && P.has(w[0]) && !alone?.has(w[0])) return true;
    // (A deletion's by the whole entry's last toucher, as lensLit takes it.)
    const all = Array.isArray(e.who) ? e.who : null;
    if (le?.gone && all?.length) { let last = all[0]; for (const w of all) if ((w?.[3] ?? 0) > (last?.[3] ?? 0)) last = w; if (Array.isArray(last) && P.has(last[0]) && !alone?.has(last[0])) return true; }
    return false; };
  // ((SHOW-M5) Whether the lens keeps a touch of entry E by one of the processes shown: any process while nothing but the
  // chips narrows (its lens entry has a touch left), else a kept `who` row (a deletion: its last toucher) of one of them.)
  const allShown = !searched && count === null && track === null;
  const lensLit = e => {
    const le = lensEntry(e, lens);
    if (le === null) return false;
    if (allShown) return true;
    const who = Array.isArray(le.who) ? le.who : null;
    if (who) for (const w of who) if (Array.isArray(w) && P.has(w[0])) return true;
    // ((SHOW-M6, the review of SHOW-M5, finding 5) A deletion's by the whole entry's last toucher, as lensTouchers takes
    // it: under deleted alone the kept rows can be none.)
    const all = Array.isArray(e.who) ? e.who : null;
    if (le.gone && all?.length) { let last = all[0]; for (const w of all) if ((w?.[3] ?? 0) > (last?.[3] ?? 0)) last = w; if (Array.isArray(last) && P.has(last[0])) return true; }
    return false;
  };
  // (The latest end of a box's ticks: some box still loses ticks while it's ahead of NOW. Kept from set to set (a feed
  // only moves an end on); looked for again over every record when the box that had it went (BAD), and afresh with the
  // clock's speed changed.)
  const allEnds = fresh || tv.tick !== tick;
  tv.tick = tick;
  let top = allEnds ? -Infinity : tv.top, bad = false, flipped = false, seen = 0;
  // (Health.take's rule for entry E of record R: a new box (touched) starts its ticks, an old one is fed its new touches.)
  const healthOf = (r, e, last) => {
    let st = H.boxes.get(r.p);
    const by = touchesOf(e);
    if (!st) {
      r.st = undefined;
      if (!e.did && !e.gone) return;
      const n = by ? [...by.values()].reduce((a, k) => a + k, 0) : 0;
      st = { h: fed(0, Math.max(1, n), T), at: last ?? now, by: by ?? new Map(), last, from: lifeFrom(e, T) };
      H.boxes.set(r.p, st);
      r.st = st;
      return;
    }
    let n = 0;
    // ((MOD-2C3c) view.js Health.take's: the counts kept are its `who`'s now, an id that left it let go.)
    if (by) { for (const [id, k] of by) { const was = st.by.get(id) ?? 0; n += Math.max(0, k - was); if (was > k) by.set(id, was); } st.by = by; }
    else if (last !== null && (st.last === null || last > st.last)) n = 1;
    if (n > 0) {
      const t = Math.max(st.at, last ?? now), left = ticksLeft(st.h, st.at, t, tick);
      if (left <= 0 && tick > 0) st.from = st.at + st.h * tick * 1000;
      st.h = fed(left, n, T); st.at = t;
    }
    if (last !== null) st.last = Math.max(st.last ?? last, last);
    r.st = st;
  };
  // (Record R's own-files answer worked out again: its touchers the picture has, and those listing it.)
  const ownOf = r => {
    r.od = false;
    const cand = [], k = r.who, p = r.p;
    if (k) for (let j = 0; j < k.length; j += 2) if (typeof k[j] === "string" && !cand.includes(k[j])) cand.push(k[j]);
    const hl = hasNow.get(p);
    if (hl) for (const id of hl) if (!cand.includes(id)) cand.push(id);
    candTo(tv, r, cand);
    let mine = false;
    if (own && !r.sens && !allAlertPaths.has(p)) for (const id of cand) { const n = nm.get(id); if (n !== undefined && ownedOnce(p, n.key, n.names)) { mine = true; break; } }
    if (mine !== r.mine) { r.mine = mine; if (mine) tv.folded.add(p); else tv.folded.delete(p); flipped = true; }
  };
  // (Each list's records in the order the picture before had them: the engine keeps its entries' order, so most are
  // found by a step along that list (a few further on past the ones gone), the rest by path.)
  const lists = [pic.files ?? [], pic.outside ?? []], order = [[], []];
  const log = feed ? { ix: tv.id, n: ++tv.fed, recs, changed: [], gone: [], folders: [], dup: false } : null;
  tv.passing = true;
  // ((MD) Both ways' steps for one entry, the same code: a new path's record (make), a record's entry seen again (seeAgain:
  // whether its ticks moved), a record gone (letGo).)
  const make = (p, e, out) => {
    const last = Number.isFinite(e.last) ? e.last : typeof e.gone === "number" ? e.gone : null;
    const r = { p, e, out, last, who: whoOf(e), act: !!(e.did || e.gone), sens: !!e.sensitive, st: undefined, end: -Infinity, g: gen,
      mine: false, cand: null, od: out && own };
    recs.set(p, r);
    seen++;
    if (log !== null) { log.changed.push(r); r.lc = log.n; }
    if (feed) healthOf(r, e, last); else r.st = H.boxes.get(p);
    return r;
  };
  // ((MOD-2C1, E2E-2C's M1) Whether two who rows' fields past their time are the same: the per-kind times object
  // (changes-protocol.md "Per-kind times in a file's who rows") by its kinds and times, any other field as it is.)
  const whoTail = (a, b) => {
    const n = Math.max(a.length, b.length);
    for (let i = 4; i < n; i++) {
      const x = a[i], y = b[i];
      if (x === y) continue;
      if (x === null || y === null || typeof x !== "object" || typeof y !== "object") return false;
      let k = 0;
      for (const p in x) { if (x[p] !== y[p]) return false; k++; }
      for (const _p in y) k--;
      if (k !== 0) return false;
    }
    return true;
  };
  const seeAgain = (r, e, again, out) => {
    let moved = false;
    const L = e.last, last = typeof L === "number" && L - L === 0 ? L : typeof e.gone === "number" ? e.gone : null, act = !!(e.did || e.gone), sens = !!e.sensitive;
    // (The same touches: each `who` row's id and count as the record has them, in order; a row that isn't a list
    // never is, so its entry is taken afresh.)
    const who = Array.isArray(e.who) ? e.who : null, kw = r.who, oe = r.e;
    let same = who === null || kw === null ? who === kw : kw.length === 2 * who.length;
    // ((SPEED-2b) For the change log, in the same step: the rows' kinds and times against the entry before (its rows
    // are as many, and lists, while the processes and counts are the same).)
    const ow = log !== null && same && who !== null ? oe.who : null;
    let wr = false;
    if (same && who !== null) for (let q = 0, z = 0; q < who.length; q++, z += 2) {
      const w = who[q];
      if (w == null || kw[z] !== w[0] || kw[z + 1] !== w[2]) { same = false; break; }
      if (ow !== null && !wr) { const v = ow[q]; if (v[1] !== w[1] || v[3] !== w[3]) wr = true; }
      // ((MOD-2C1, E2E-2C's M1) And its per-kind times: a row whose kinds' times alone moved (one second's touches are one,
      // so its kind, count and newest time stay) is a change the chips' counts read (tabs.js LiveCounts: before, the
      // entry missed the log and 👁 stayed one low for its whole row life).)
      // ((MERGE-2M2c1, ENG-2C8's rows: every row has a fifth field now, its run) Its tail compared only when it can differ:
      // a fifth field not the same, or a sixth on either side (as whoTail would say: the same then).)
      if (ow !== null && !wr) { const v = ow[q]; if (v !== w && Array.isArray(v) && (v[4] !== w[4] || v.length > 5 || w.length > 5) && !whoTail(v, w)) wr = true; }
    }
    // (Anything else the log's readers read: what was done, the deletion, folder, fold and count; ((SHOW-M2)) whether it's a
    // library read: the files rows, the tree's rows and the chips' count read it.)
    if (log !== null && (again || !same || wr || last !== r.last || act !== r.act || sens !== r.sens || out !== r.out || oe.did !== e.did || oe.gone !== e.gone
      || oe.folder !== e.folder || oe.folded !== e.folded || oe.count !== e.count || (oe.library === true) !== (e.library === true) || (oe.device === true) !== (e.device === true))) { log.changed.push(r); r.lc = log.n; if (again) log.dup = true; }
    if (feed && (again || !same || last !== r.last || act !== r.act)) { healthOf(r, e, last); moved = true; }
    if (!same) r.who = whoOf(e);
    if (own && out && (again || !same || sens !== r.sens || out !== r.out)) r.od = true;
    r.e = e;
    if (last !== r.last) r.last = last;
    if (act !== r.act) r.act = act;
    if (sens !== r.sens) r.sens = sens;
    if (out !== r.out) r.out = out;
    return moved;
  };
  const letGo = r => {
    if (r.mine) { tv.folded.delete(r.p); flipped = true; }
    if (r.end >= top) bad = true;
    candTo(tv, r, []);
    recs.delete(r.p);
    if (log !== null) log.gone.push(r.p);
    if (feed) H.boxes.delete(r.p);
  };
  // (One record's look once its entry is seen (MOVED: its ticks may have moved; WAS: the pointer's hold): its own-files
  // answer, its ticks' end, the latest end, lit, the whole space, held.)
  const look = (r, e, p, moved, was) => {
    // (Nothing of it changed, nothing narrows, the pointer not on it: as it was.)
    if (!moved && !r.od && lit === null && !whole && !was) return;
    if (r.od) { if (r.out) ownOf(r); else { r.od = false; candTo(tv, r, []); if (r.mine) { r.mine = false; tv.folded.delete(p); flipped = true; } } }
    // (Its ticks' end: ((ALERT-2C)) an alert's box's too, its clock never held.)
    if (moved) { r.end = endOf(r.st, tick); if (r.end > top) top = r.end; }
    if (r.mine) return;
    let isLit = true;
    if (lit !== null) {
      // ((SHOW-M5) Through the chips' lens: an alert's file only while ⚠ is on (the lens keeps it whole then) or a kind of
      // its touches is; without the lens, as before: a shown process touched it, or an alert names it.)
      let mine = true;
      if (lens !== null) { isLit = lensLit(e); if (isLit && alertLit !== null && !allShown && allAlertPaths.has(p)) mine = byOthers(e, lensEntry(e, lens)); }
      else {
        const who = Array.isArray(e.who) ? e.who : null;
        const did = who ? [...P].some(id => kindsAt(e, id).size > 0) : (!searched && count === null && track === null && kindsAt(e, null).size > 0);
        isLit = did || allAlertPaths.has(p);
        if (isLit && alertLit !== null && allAlertPaths.has(p)) mine = did && (alone === null || (who ? [...P].some(id => !alone.has(id) && kindsAt(e, id).size > 0) : true));
      }
      if (isLit) { lit.add(p); if (!mine) alertLit.add(p); }
    }
    if (whole) { wholeList.push(p); return; }
    if (was && r.act && isLit && !(r.end > now) && !on.has(p) && names(p)) held.add(p);
  };
  // (The places of the picture's entries: a Book's picture with holes in its lists has each entry's slot (changes.js
  // placeOf), so a record's place (k) means the same from picture to picture; else its index.)
  const pl = placeOf(pic);
  if (viaDelta) deltaPass();
  else for (let li = 0; li < 2; li++) {
    const list = lists[li], out = li === 1, prev = tv.order?.[li] ?? [], ord = order[li], at = pl?.[li] ?? null;
    let j = 0;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || typeof e.path !== "string" || (!out && plainOf(e))) { if (log !== null && e && typeof e.path === "string") log.folders.push(e); continue; }
      const p = e.path;
      let r = j < prev.length && prev[j].p === p ? prev[j++] : undefined;
      if (r === undefined) {
        for (let k = j + 1; k < j + 4 && k < prev.length; k++) if (prev[k].p === p) { r = prev[k]; j = k + 1; break; }
        if (r === undefined) r = recs.get(p);
      }
      let again = false, moved = allEnds;
      // (Held by the pointer: whether the set before drew it, asked before its record changes.)
      const was = names !== null && !!before?.has(p);
      if (r === undefined) { r = make(p, e, out); moved = true; }
      else {
        if (r.g === gen) again = true; else { r.g = gen; seen++; }
        if ((r.e !== e || again) && seeAgain(r, e, again, out)) moved = true;
      }
      if (!again) { r.k = li * 1e9 + (at !== null ? at[i] : i); ord[ord.length] = r; }
      look(r, e, p, moved, was);
    }
  }
  // ---- the paths gone from the picture: their records, and (as Health.take) their boxes.
  // (Every record was on the lists of the picture before, those of a fresh index are all seen; after a pass by the delta
  // the index has no order: every record looked through.)
  if (!viaDelta && seen < recs.size) for (const r of tv.order ? [...tv.order[0], ...tv.order[1]] : [...recs.values()].filter(r => r.g !== gen).sort((a, b) => a.k - b.k)) if (r.g !== gen && recs.get(r.p) === r) letGo(r);
  // ((MD) The plain folders (no record: the log's readers find them in log.folders), kept for a pass by the delta.)
  if (!viaDelta && log !== null) { tv.plain = new Map(); for (const e of log.folders) tv.plain.set(e.path, e); }
  tv.order = viaDelta ? null : order;
  // ((MD) The pass by the delta D: the entries it sets, each in its place (its slot), with the records marked (todo: an
  // own-files answer to work out again), in the picture's order;
  // then those it lets go (and a record whose entry became a plain folder), in the order the picture before had them.)
  function deltaPass() {
    const looks = [], plain = tv.plain, goneNow = new Set(), drop = [];
    for (let li = 0; li < 2; li++) {
      const ch = li ? D.outside : D.files, out = li === 1;
      for (const p of ch.gone) { goneNow.add(p); if (!out) plain.delete(p); }
      for (let q = 0; q < ch.set.length; q++) {
        const e = ch.set[q], p = e.path, r = recs.get(p);
        if (!out && plainOf(e)) { plain.set(p, e); if (r !== undefined) drop.push(r); continue; }
        if (!out) plain.delete(p);
        looks.push({ k: li * 1e9 + ch.at[q], e, p, out, r });
      }
    }
    for (const x of looks) if (x.r !== undefined) x.r.dl = gen;
    const also = r => { if (r !== undefined && r.dl !== gen && !goneNow.has(r.p) && recs.get(r.p) === r) { r.dl = gen; looks.push({ k: r.k, e: r.e, p: r.p, out: r.out, r }); } };
    for (const r of todo) also(r);
    if (looks.length > 1) looks.sort((a, b) => a.k - b.k);
    for (const x of looks) {
      let r = x.r, moved = false;
      const e = x.e, p = x.p;
      if (r === undefined) { r = make(p, e, x.out); moved = true; }
      else {
        r.g = gen; seen++;
        if (r.e !== e && seeAgain(r, e, false, x.out)) moved = true;
      }
      r.k = x.k;
      look(r, e, p, moved, false);
    }
    const gone = drop.slice();
    for (let li = 0; li < 2; li++) for (const p of (li ? D.outside : D.files).gone) { const r = recs.get(p); if (r !== undefined) gone.push(r); }
    if (gone.length > 1) gone.sort((a, b) => a.k - b.k);
    for (const r of gone) if (recs.get(r.p) === r) letGo(r);
    if (log !== null) for (const e of plain.values()) log.folders.push(e);
  }
  // ((SHARE-2Cd, REV-SHARE-2C issue 2) Kept by its index: the second view to take a shared picture no longer puts its log
  // over the first's, whose later layouts of that picture would then go over every entry (the bulk way).)
  if (log !== null) {
    let m = LOGS.get(pic);
    if (m === undefined) LOGS.set(pic, m = new Map());
    m.delete(log.ix);
    m.set(log.ix, log);
    if (m.size > LOGS_MOST) m.delete(m.keys().next().value);
  }
  tv.passing = false;
  if (fresh && feed) for (const p of [...H.boxes.keys()]) if (!recs.has(p)) H.boxes.delete(p);
  if (feed) H.pic = pic;
  tv.pic = H.pic;
  // (The own files: a Set of this set's own, made again only when one came or went (a set kept is never changed).)
  if (flipped || tv.out === null) tv.out = new Set(tv.folded);
  const folded = tv.out;
  // (The whole space's: every box but the own files, made here; and in both, the boxes the comets drawn are on.)
  // (Some box still loses ticks: one whose end is ahead.)
  if (bad) { top = -Infinity; for (const r of recs.values()) if (r.end > top) top = r.end; }
  tv.top = top;
  const decaying = tick !== null && top > now;
  const drawn = whole ? (folded.size ? new Set(wholeList) : null) : new Drawn(tv, gen, now, lit, held, on);
  if (whole && drawn) for (const at of on) drawn.add(at);
  H.kept = whole ? null : drawn;
  return { procs: P, dim, boxes: drawn, lit, ticks: null, next: null, most: mostOf(T), decaying, own: null, packed: !whole && o.places === "packed",
    matches: matched, found, folded, held, gray: whole, lens, alertLit,
    // ((LAYOUT-2C3) Narrowed by a chip's lens alone: no search, comet count or tracked terminal (tree.js keeps its quick
    // index through such layouts only).)
    lensOnly: lens !== null && !searched && count === null && track === null };
}
