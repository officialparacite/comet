// The visible set (contract.md, "the comets pass", Dec 10 2026 ~03:45): which comets and boxes the map draws,
// worked out from the picture and the owner's filters, once per picture (never in render). layout.js lays out
// what it says (layout(pic, {visible})). Plain math: no Herdr calls, so node runs it as it is.
// - The search bar: a pattern over each process's name and its command line (rx.js: JS's regex syntax, matched in
//   linear time), smart case (no capital written as itself: any case).
// - The kind chips: read, written, new, deleted. Only those kinds lit, trails only through them, and the
//   processes that did none of them hidden.
// - The comet count: the N first by the `rank` setting (busiest over the last 10 s, running ones first; or the most
//   recently active); the picked comet always; after the search bar and the chips.
// - Where they came from: the ancestors of the shown comets drawn as dim heads. Alerts always show.
// - The touched view (the default, Dead boxes "go"; (GR1) "gray": the whole space, its dead boxes gray): a box shows
//   only while it has ticks left (H1 below), dimming as they go; an alerted file stays until the alert is seen. `places`
//   "fixed" keeps the whole listing's places, "packed" lays out only them.
// - Tracking (contract.md, Dec 10 ~05:45: shared comet.track, RAM's drag of a HEAP row onto its comet button): only the
//   processes of that terminal (the program and everything it runs, later commands in it too), before the other
//   filters; the ones they came from dim, as with the rest. (Alerts and the pick show all the same.)
// - Programs' own files: an outside path one of whose names, without a leading dot, starts with the program's name
//   or its agent's ("-cli" or a version dropped, any case) is folded into that comet's count ("+38"), not a box.
// - (Part H1, contract.md Dec 10 ~17:00: the owner's idea) A box's ticks to live (Health below): a new box starts with
//   60, each touch feeds it 20 more, 180 at most, one taken a second (the slider); at 0 the box dies (the whole space
//   keeps it, dimmed). A box with an unseen alert loses none.
// - (Part H2, the owner, Dec 10 2026 ~18:45: "as long as my mouse is on that it [shouldn't] go away") A box the pointer
//   names (pointedAt: an Inspector row whose hover names it, the box itself on the map) that was on the map at the last
//   set stays there at 0 ticks while it does (`held`); its ticks fall as ever, and with the pointer gone it goes.
// The visible set: null (everything, as before: no health asked for), or { procs, dim: Sets of circle ids; boxes: Set
// of paths drawn (null: all); lit: Set of paths lit (null: all); ticks: Map path → ticks left of every box still alive;
// most: the most a box holds; decaying: some box still loses ticks; own: Map circle id → {count, paths}; packed;
// matches: how many processes the search bar matches (null: no search); held: Set of paths drawn at 0 ticks only
// because the pointer names them (H2); gray: (GR1) the whole space, its dead boxes drawn gray }.

import { search } from "./rx.js";

// The kind chips, in the top bar's order: the box's `did` (new over written over read), and deleted (`gone`).
export const KINDS = ["read", "write", "new", "gone"];
export const KIND_WORDS = { read: "read", write: "written", new: "new", gone: "deleted" };
// The settings' defaults (contract.md: until the engine has them, the monitor uses these).
export const DEFAULTS = { trail_style: "lines", box_life_s: 60, places: "fixed", rank: "busiest", grid_motion: false };
// Busiest: touches over the last BUSY_S seconds of `last30` (one-second buckets, oldest first).
export const BUSY_S = 10;

// ---- (Part H1, the owner, Dec 10 2026 ~17:00: "imagine a character on game whose health is constantly [falling] and he
// constantly has to get something to keep himself alive ... in ticks like in screeps") A box's ticks to live: a new box
// starts with `start` ticks, every touch feeds it `feed` more, up to 3 x start (mostOf); one is taken every `tick_s`
// seconds (the map's slider; null: stopped, nothing dies), and at 0 the box dies (touched again, it's new). Shared
// comet.ticks {start, feed, tick_s}, written only when the owner changes one (comet-core's box_life_s no longer decides
// a box's life). Kept per copy and per space (filter.js keeps one Health; nothing shared per picture), worked out from
// the pictures: each new touch since the picture before, by the box's counts (`who`: each process's touches) and times.
// A space shown again starts from its picture (each box's touches as at its last touch).
// (fix6) Slide the view (Settings › Map; shared comet.slide, the monitor's own, written only on a change): on at
// first; off, the view jumps where following a comet or an Inspector row's place would slide it (Herdr doesn't tell mods
// of macOS's Reduce motion). A missing or bad value: on.
export const SLIDE = "comet.slide";
export const slideOf = v => v !== false;
// (GR1, the owner, Dec 10 2026 ~20:40: "I also want an another option where it arranges the entire space with all
// files/folders but if a file/folder is dead they turn gray") Dead boxes (Settings › Map, the Look menu and the top bar's
// whole-space button, no key; shared comet.dead, the monitor's own, one for every space, written only on a change): "go",
// the touched view (a box at 0 ticks goes; the first value), or "gray", the whole space laid out (every file and folder
// in its place: a box alive as ever, one at 0 ticks or never touched gray with no meter, layout.js keepVisible). A
// missing or bad value: go.
export const DEAD = "comet.dead";
export const DEAD_CHOICES = ["go", "gray"];
export const deadOf = v => v === "gray" ? "gray" : "go";
export const TICKS = "comet.ticks";
export const TICK_DEFAULTS = { start: 60, feed: 20, tick_s: 1 };
// The slider's steps, s a tick, fast to slow (null: stopped); the settings window's for start and feed.
export const TICK_STEPS = [0.25, 0.5, 1, 2, 5, 10, null];
export const START_STEPS = [10, 20, 30, 60, 120, 300, 600];
export const FEED_STEPS = [5, 10, 20, 30, 60];
// The most ticks a box holds.
export const mostOf = T => 3 * T.start;
// comet.ticks as the monitor uses it: each value one of its steps, else the default.
export function ticksOf(v) {
  const o = v && typeof v === "object" ? v : {};
  return { start: START_STEPS.includes(o.start) ? o.start : TICK_DEFAULTS.start, feed: FEED_STEPS.includes(o.feed) ? o.feed : TICK_DEFAULTS.feed,
    tick_s: o.tick_s === null || TICK_STEPS.includes(o.tick_s) ? o.tick_s : TICK_DEFAULTS.tick_s };
}
// The step after TICK going DIR (1: slower, toward stopped; -1: faster, toward 0.25 s); undefined: none further.
export function tickStep(tick, dir) {
  const i = TICK_STEPS.indexOf(tick === undefined ? TICK_DEFAULTS.tick_s : tick);
  return TICK_STEPS[i + (dir > 0 ? 1 : -1)];
}
// A tick written short (the slider's figure) and in words: ¼s ½s 1s 10s ‖ (stopped); "0.25 s", "stopped".
export const tickShort = t => t === null ? "\u2016" : t === 0.25 ? "\u00bcs" : t === 0.5 ? "\u00bds" : `${t}s`;
export const tickWords = t => t === null ? "stopped" : `${t} s`;
// Ticks left of H fed at AT (ms), as of NOW, one taken every TICK s (null: stopped).
export const ticksLeft = (h, at, now, tick) => tick === null ? h : Math.max(0, h - Math.floor(Math.max(0, now - at) / (tick * 1000)));
// N more touches on a box with H ticks left (0: dead, or new), with comet.ticks T.
export const fed = (h, n, T) => n <= 0 ? h : Math.min(mostOf(T), h > 0 ? h + T.feed * n : T.start + T.feed * (n - 1));
// (N1, the owner, Dec 10 2026 ~19:05: "the health drop on nodes don't look smooth") A meter glides: each layout gives it
// the ticks its box will have GLIDE_MS on (Health.exact, not counted in whole ticks), and Herdr's spring moves its width
// there natively (draw.js meter), so it shrinks at about the speed the box loses them.
export const GLIDE_MS = 1000;
// ((FP2) Since when box E (first seen, in one picture) surely lives, from its `who` ([id, did, touches, last]): its processes'
// last touches newest first, the life cut at the first gap longer than a box can live after a touch (mostOf(T) ticks)
// while every process after the gap touched it once (its one touch known: nothing of theirs can bridge the gap); the
// first touch after that gap. -Infinity (every toucher its life's) when no such gap, a toucher there touched more than
// once (an earlier touch of its could bridge it), times are missing, or the ticks are stopped.
export function lifeFrom(e, T) {
  const who = Array.isArray(e?.who) ? e.who.filter(w => Array.isArray(w) && Number.isFinite(w[3])) : [];
  if (!(T?.tick_s > 0) || who.length < 2 || who.length !== e.who.length) return -Infinity;
  const most = mostOf(T) * T.tick_s * 1000, by = [...who].sort((a, b) => b[3] - a[3]);
  let first = by[0][3], once = !(Number(by[0][2]) > 1);
  for (let i = 1; i < by.length; i++) {
    if (once && first - by[i][3] > most) return first;
    first = by[i][3];
    once &&= !(Number(by[i][2]) > 1);
  }
  return -Infinity;
}
// A box's touches as its entry counts them: each process's ([id, did, touches, last] in `who`), or null (no `who`).
function touchesOf(e) {
  if (!Array.isArray(e.who)) return null;
  const by = new Map();
  for (const w of e.who) if (Array.isArray(w) && typeof w[0] === "string") by.set(w[0], Math.max(by.get(w[0]) ?? 0, Number(w[2]) || 0));
  return by;
}
const lastOf = e => Number.isFinite(e.last) ? e.last : typeof e.gone === "number" ? e.gone : null;
export class Health {
  // ((H2) KEPT: the paths the last set drew in the touched view, null in the whole space's.)
  constructor() { this.space = null; this.pic = null; this.boxes = new Map(); this.tick = undefined; this.kept = null; }
  // The clock's speed is TICK from NOW: a change counts every box's ticks as of then, and on from there at the new speed.
  retick(now, tick) {
    if (this.tick !== undefined && tick !== this.tick) {
      for (const st of this.boxes.values()) { const t = Math.max(now, st.at); st.h = ticksLeft(st.h, st.at, t, this.tick); st.at = t; }
    }
    this.tick = tick;
  }
  // Picture PIC's boxes (view.js boxesOf), at NOW, with comet.ticks T: each box's new touches since the picture before
  // (taken once: the same picture again feeds nothing). Another space starts again; a box the picture no longer has is
  // forgotten (back, it starts from its picture).
  take(pic, boxes, now, T) {
    const space = pic?.space?.id ?? null;
    if (space !== this.space) { this.space = space; this.pic = null; this.boxes = new Map(); this.kept = null; }
    this.retick(now, T.tick_s);
    if (pic === this.pic) return;
    this.pic = pic;
    const seen = new Set();
    for (const e of boxes) {
      seen.add(e.path);
      const by = touchesOf(e), last = lastOf(e);
      const st = this.boxes.get(e.path);
      if (!st) {
        if (!e.did && !e.gone) continue;
        const n = by ? [...by.values()].reduce((a, k) => a + k, 0) : 0;
        this.boxes.set(e.path, { h: fed(0, Math.max(1, n), T), at: last ?? now, by: by ?? new Map(), last, from: lifeFrom(e, T) });
        continue;
      }
      let n = 0;
      // ((MOD-2C3c, REV-MOD-2C3b finding 8) The counts kept are its `who`'s now (each the most it has said): the engine
      // keeps a file's newest WHO (5) touchers and forgets the count of one it lets go, so an id that left `who` goes here
      // too. Kept, a box every new process touches (a library each rustc reads) held one id a process for as long as it
      // stayed (soak.mjs 31 at 4036c57: 50,282 ids at 20 minutes, 107,882 at 44, 1,321 in one box; node 22's heap +13 MB
      // in 45 minutes), and a toucher back in `who`, its count started again, fed nothing. A box without `who` (its touch
      // left out by the engine's budget) keeps them.)
      if (by) { for (const [id, k] of by) { const was = st.by.get(id) ?? 0; n += Math.max(0, k - was); if (was > k) by.set(id, was); } st.by = by; }
      else if (last !== null && (st.last === null || last > st.last)) n = 1;
      if (n > 0) {
        const t = Math.max(st.at, last ?? now), left = ticksLeft(st.h, st.at, t, T.tick_s);
        // ((FP2) A touch that brings the box back on the map starts its life again: it lives since the moment the last one
        // ran out, and the processes that touched it only before then aren't of this life (point.js: the reference's rule).)
        if (left <= 0 && T.tick_s > 0) st.from = st.at + st.h * T.tick_s * 1000;
        st.h = fed(left, n, T); st.at = t;
      }
      if (last !== null) st.last = Math.max(st.last ?? last, last);
    }
    for (const p of this.boxes.keys()) if (!seen.has(p)) this.boxes.delete(p);
  }
  // PATH's ticks left at NOW (0: dead or never touched), one taken every TICK s; HELD (an unseen alert): none taken meanwhile.
  level(path, now, tick, held = false) {
    const st = this.boxes.get(path);
    if (!st) return 0;
    if (held) { if (now > st.at) st.at = now; return st.h; }
    return ticksLeft(st.h, st.at, now, tick);
  }
  // ((FP2) Since when PATH's life on the map runs (ms, the pictures' clock): the moment its last life ran out, the touch
  // after it bringing it back; for a box first seen in one picture, what its `who` proves (lifeFrom); -Infinity: all.)
  since(path) { return this.boxes.get(path)?.from ?? -Infinity; }
  // ((LF) When PATH's ticks run out (ms, the pictures' clock), one taken every TICK s: Infinity while stopped (TICK null)
  // or for a path it doesn't know. Reads only.)
  endsAt(path, tick) {
    const st = this.boxes.get(path);
    return !st || !(tick > 0) ? Infinity : st.at + st.h * tick * 1000;
  }
  // (N1) PATH's ticks left at NOW to a fraction of a tick (where its meter is then), one taken every TICK s; 0: dead or
  // never touched. Reads only (an unseen alert's box: level() keeps its clock).
  exact(path, now, tick) {
    const st = this.boxes.get(path);
    if (!st) return 0;
    return tick === null ? st.h : Math.max(0, st.h - Math.max(0, now - st.at) / (tick * 1000));
  }
}

// (H2) The parent folder of PATH ("" none).
const upOf = p => { const i = p.lastIndexOf("/"); return i > 0 ? p.slice(0, i) : ""; };
// (H2) What the pointer names, POINT (main.js pointed(): {procs: the processes of the Inspector's comet rows under it,
// each naming every box its process touched, its row's names among them; paths: a file row's place, a box on the map;
// under: a folder on the map, naming every box in it}), as a test of a box's path (a folded folder named by a file in
// it); null: it names nothing.
export function pointedAt(pic, point) {
  if (!point) return null;
  const named = new Set((point.paths ?? []).filter(p => typeof p === "string" && p));
  for (const id of point.procs ?? []) {
    const pr = (pic?.procs ?? []).find(p => p?.id === id);
    for (const f of pr?.files ?? []) if (Array.isArray(f) && typeof f[0] === "string" && f[0]) named.add(f[0]);
  }
  const under = (point.under ?? []).filter(p => typeof p === "string" && p);
  if (!named.size && !under.length) return null;
  const ups = new Set();
  for (const p of named) for (let q = upOf(p); q && !ups.has(q); q = upOf(q)) ups.add(q);
  return path => named.has(path) || ups.has(path) || under.some(u => path === u || path.startsWith(`${u}/`));
}

// The search bar's text as a pattern: {ok, re} (re null: no text); an invalid or refused one {ok: false, error}, the
// error the hint bar's words. rx.js matches in time linear in the text (JS's RegExp backtracks: a pattern could freeze
// Herdr), each text's answer kept while the pattern stays.
export const pattern = text => search(text);
// A process's command line, as the search bar reads it.
export const cmdline = pr => Array.isArray(pr?.argv) ? pr.argv.join(" ") : "";
export const matches = (re, pr) => !re || re.test(String(pr?.name ?? "")) || re.test(cmdline(pr));

// A program's name as the own-files rule compares it: any case, "-cli" and a trailing version dropped
// ("kiro-cli" kiro, "python3.12" python).
export const progName = n => String(n ?? "").toLowerCase().replace(/-cli$/, "").replace(/[-_.]?\d+(\.\d+)*$/, "");
// Whether PATH (an outside path, as the engine writes it: ~/…, $TMPDIR/…, /…) is the own file of a program
// named one of NAMES (progName'd).
export function ownedBy(path, names) {
  const ns = names.filter(n => n.length >= 2);
  if (!ns.length) return false;
  for (const part of String(path ?? "").split("/")) {
    const p = part.replace(/^\.+/, "").toLowerCase();
    if (p && ns.some(n => p.startsWith(n))) return true;
  }
  return false;
}
// The names a process's own files start with: its program's and its agent's.
export const namesOf = pr => [...new Set([progName(pr?.name), progName(pr?.agent)].filter(Boolean))];

// Each box of the picture (project files, folded folders, outside places): [path, entry].
function boxesOf(pic) {
  const out = [];
  for (const e of pic.files ?? []) if (e && typeof e.path === "string" && (!e.folder || e.folded)) out.push(e);
  for (const e of pic.outside ?? []) if (e && typeof e.path === "string") out.push(e);
  return out;
}
// The kinds a box shows for process ID (null: any process): what it did there, and deleted for the last one to
// touch a deleted box. A box without `who` (an older picture) shows its own `did`.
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
// When a process last did something: its newest file or trail step, else when it started.
function lastActive(pr) {
  let t = -Infinity;
  for (const f of pr.files ?? []) if (Array.isArray(f) && Number.isFinite(f[2])) t = Math.max(t, f[2]);
  for (const s of pr.trail ?? []) if (Array.isArray(s) && Number.isFinite(s[1])) t = Math.max(t, s[1]);
  return Number.isFinite(t) ? t : (pr.started ?? 0);
}
// How busy a process was over the last BUSY_S seconds.
function busy(pr) {
  const r = pr.last30?.read ?? [], w = pr.last30?.written ?? [];
  const sum = a => a.slice(-BUSY_S).reduce((x, v) => x + (Number(v) || 0), 0);
  return sum(r) + sum(w);
}
// The processes in the order the comet count takes them: RANK "busiest" (running ones first, then the busiest
// over the last 10 s, then the most recent) or "recent" (the most recently active first).
export function ranked(procs, rank = "busiest") {
  const key = new Map(procs.map(pr => [pr.id, { b: busy(pr), t: lastActive(pr), r: pr.running ? 1 : 0 }]));
  return [...procs].sort((a, b) => {
    const x = key.get(a.id), y = key.get(b.id);
    if (rank === "recent") return y.t - x.t || y.r - x.r || (a.id < b.id ? -1 : 1);
    return y.r - x.r || y.b - x.b || y.t - x.t || (a.id < b.id ? -1 : 1);
  });
}
// The alerts not seen yet: the newest `unseen` of them (the engine counts what the owner hasn't looked at).
export function unseenAlerts(pic) {
  const all = [...(pic.alerts ?? [])].filter(a => a && typeof a === "object").sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const n = Math.max(0, Math.min(all.length, Number(pic.unseen) || 0));
  return n ? all.slice(-n) : [];
}

// Programs' own files (outside places only; never one with an alert, nor a sensitive one: they stay boxes): {own: Map
// circle id -> {count, paths}, folded: Set of paths}. The Try switch `own` off (shared comet.try; ON false): none
// folded, they're boxes.
// ((Merge 7b, review 6) The processes' files indexed by path once per set, only those paths an outside place has: who
// has each, in the processes' order, so a box's lookup is the index's and not a scan of every process's files (a
// busy build's 90 rustc circles with 50 files each and 110 outside places: ~37 ms a set in Herdr's engine, scanning).)
function ownFiles(pic, procs, byId, on, allAlertPaths) {
  const own = new Map(), folded = new Set();
  const outs = on ? (pic.outside ?? []).filter(e => e && typeof e.path === "string" && !e.sensitive && !allAlertPaths.has(e.path)) : [];
  if (!outs.length) return { own, folded };
  const has = new Map(outs.map(e => [e.path, []]));
  for (const pr of procs) for (const f of pr.files ?? []) {
    const list = Array.isArray(f) ? has.get(f[0]) : undefined;
    if (list && list[list.length - 1] !== pr.id) list.push(pr.id);
  }
  for (const e of outs) {
    const ids = new Set((Array.isArray(e.who) ? e.who : []).map(w => Array.isArray(w) ? w[0] : null).filter(id => byId.has(id)));
    for (const id of has.get(e.path)) ids.add(id);
    let mine = false;
    for (const id of ids) {
      if (!ownedBy(e.path, namesOf(byId.get(id)))) continue;
      mine = true;
      const x = own.get(id) ?? own.set(id, { count: 0, paths: [] }).get(id);
      x.count++;
      x.paths.push(e.path);
    }
    if (mine) folded.add(e.path);
  }
  return { own, folded };
}

/**
 * The visible set for picture PIC.
 * O: { find: the search bar's text (its last good one), kinds: a list of KINDS (absent or all four: all),
 *      count: how many comets (absent: all), rank: "busiest" | "recent", pick: the picked circle's id,
 *      whole: the whole space (true) or the touched view, ticks: comet.ticks (view.js ticksOf), places: "fixed" |
 *      "packed", now: ms, track: the tracked terminal (null: none),
 *      health: the copy's Health for the space (absent: one from this picture alone),
 *      point: what the pointer is on (pointedAt; H2: a box it names, drawn at the last set, stays at 0 ticks) }
 */
export function visibleSet(pic, o = {}) {
  const now = o.now ?? pic.at ?? 0, procs = (pic.procs ?? []).filter(p => p && typeof p.id === "string");
  const byId = new Map(procs.map(p => [p.id, p]));
  // ((Merge 6, review 5) IDS, a Set of process ids, in place of the search: the ones a finished pass matched, standing
  // in while the next pass goes on (filter.js visible()), the rest of the set this picture's.)
  const ids = o.ids instanceof Set ? o.ids : null, { re } = ids ? { re: null } : pattern(o.find), searched = re !== null || ids !== null;
  const track = typeof o.track === "string" && o.track ? o.track : null;
  // ((Merge 7, review 6) The search first, before anything else is made: a pass cut short throws here (rx.js
  // Unfinished), so a tick that goes on with it costs the pass alone. FOUND, what it matched in this picture, is the
  // search's own (before tracking, the chips and the count): it stands in for the search while a pass goes on, so the
  // matches in other terminals come back at once when tracking stops. The count of matches is after tracking.)
  const searchedProcs = ids ? procs.filter(pr => ids.has(pr.id)) : procs.filter(pr => matches(re, pr));
  const found = searched ? new Set(searchedProcs.map(p => p.id)) : null;
  let shownProcs = track === null ? searchedProcs : searchedProcs.filter(pr => pr.terminal === track);
  const matched = searched ? shownProcs.length : null;
  const kinds = Array.isArray(o.kinds) && o.kinds.length && KINDS.some(k => !o.kinds.includes(k)) ? new Set(o.kinds.filter(k => KINDS.includes(k))) : null;
  const count = Number.isInteger(o.count) && o.count >= 1 ? o.count : null;
  const T = ticksOf(o.ticks);
  const whole = Boolean(o.whole), boxes = boxesOf(pic);
  const alerts = pic.alerts ?? [], unseen = unseenAlerts(pic);
  const alertProcs = new Set(alerts.map(a => a?.proc).filter(Boolean)), alertPaths = new Set(unseen.map(a => a?.path).filter(Boolean));
  const allAlertPaths = new Set(alerts.map(a => a?.path).filter(Boolean));
  const { own, folded } = ownFiles(pic, procs, byId, o.own !== false, allAlertPaths);
  // (H1) Each box's ticks, this picture's touches fed.
  const H = o.health instanceof Health ? o.health : new Health();
  H.take(pic, boxes, now, T);

  // The comets: the search bar (above), the chips, then the count; the picked one and those with an alert always.
  if (kinds) shownProcs = shownProcs.filter(pr => boxes.some(e => [...kindsAt(e, pr.id)].some(k => kinds.has(k))));
  if (count !== null) shownProcs = ranked(shownProcs, o.rank === "recent" ? "recent" : "busiest").slice(0, count);
  const P = new Set(shownProcs.map(p => p.id));
  if (o.pick && byId.has(o.pick)) P.add(o.pick);
  for (const id of alertProcs) if (byId.has(id)) P.add(id);
  // Where they came from: their ancestors, dim.
  const dim = new Set();
  for (const id of P) for (let up = byId.get(id)?.parent, k = 0; up && k < 64; up = byId.get(up)?.parent, k++) if (!P.has(up) && byId.has(up)) dim.add(up);
  const narrowed = searched || count !== null || kinds !== null || track !== null;

  // The boxes lit: touched by a shown comet with a kind shown (everything, when nothing narrows); alerted always.
  let lit = null;
  if (narrowed) {
    lit = new Set();
    for (const e of boxes) {
      if (folded.has(e.path)) continue;
      const ok = k => !kinds || kinds.has(k);
      const who = Array.isArray(e.who) ? e.who : null;
      const did = who ? [...P].some(id => [...kindsAt(e, id)].some(ok)) : (!searched && count === null && track === null && [...kindsAt(e, null)].some(ok));
      if (did || allAlertPaths.has(e.path)) lit.add(e.path);
    }
  }
  // The boxes drawn: the whole space (all but the folded own files, each dimmed by its ticks), or those with ticks left
  // (H1: in place of a life by age); an unseen alert's box always, its ticks kept.
  // (DECAYING: some box still loses ticks, so the map is laid out again each second: main.js warm().)
  // ((N1) NEXT: a box losing ticks, its ticks GLIDE_MS on, to a fraction of a tick: where its meter glides to.)
  const ticks = new Map(), next = new Map();
  let drawn = null, decaying = false;
  // (Own files folded into their comet's count too: a comet on one keeps its box drawn.)
  for (const e of boxes) {
    const held = alertPaths.has(e.path), h = H.level(e.path, now, T.tick_s, held);
    if (h > 0) { ticks.set(e.path, h); if (!held && T.tick_s !== null) { decaying = true; next.set(e.path, H.exact(e.path, now + GLIDE_MS, T.tick_s)); } }
    else if (held) ticks.set(e.path, T.start);
  }
  // (A drawn comet keeps the box it's on, its own file too, and a dim one where it came from: ON.)
  const on = new Set();
  for (const id of [...P, ...dim]) { const at = byId.get(id)?.at; if (typeof at === "string") on.add(at); }
  // ((H2) A box the pointer names that was on the map at the last set (H.kept) stays at 0 ticks while it does: HELD.
  // Its ticks fall as ever (nothing fed, nothing kept back); touched meanwhile it lives on them; the pointer gone, the
  // next set leaves it out. Only what's on the map: a box already gone doesn't come back for the pointer.)
  const held = new Set(), names = whole ? null : pointedAt(pic, o.point), before = H.kept ?? null;
  if (!whole) {
    drawn = new Set();
    for (const e of boxes) {
      if (folded.has(e.path)) continue;
      if (alertPaths.has(e.path)) { drawn.add(e.path); continue; }
      if (!e.did && !e.gone) continue;
      if (lit && !lit.has(e.path)) continue;
      if (ticks.has(e.path)) drawn.add(e.path);
      else if (names && before?.has(e.path) && !on.has(e.path) && names(e.path)) { drawn.add(e.path); held.add(e.path); }
    }
  } else if (folded.size) {
    drawn = new Set(boxes.map(e => e.path).filter(p => !folded.has(p)));
  }
  if (drawn) for (const at of on) drawn.add(at);
  H.kept = whole ? null : drawn;
  // ((GR1) GRAY: the whole space is drawn with its dead boxes gray, comet.dead "gray": layout.js keepVisible.)
  return { procs: P, dim, boxes: drawn, lit, ticks, next, most: mostOf(T), decaying, own, packed: !whole && o.places === "packed", matches: matched, found, folded, held, gray: whole };
}
