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
// - The touched view (the default; `A` the whole space): a box shows only while touched within the box's life
//   (null: always), dimming with age; an alerted file stays until the alert is seen. `places` "fixed" keeps the
//   whole listing's places, "packed" lays out only them.
// - Tracking (contract.md, Dec 10 ~05:45: shared comet.track, RAM's drag of a HEAP row onto its comet button): only the
//   processes of that terminal (the program and everything it runs, later commands in it too), before the other
//   filters; the ones they came from dim, as with the rest. (Alerts and the pick show all the same.)
// - Programs' own files: an outside path one of whose names, without a leading dot, starts with the program's name
//   or its agent's ("-cli" or a version dropped, any case) is folded into that comet's count ("+38"), not a box.
// The visible set: null (everything, as before), or { procs, dim: Sets of circle ids; boxes: Set of paths drawn (null:
// all); lit: Set of paths lit (null: all); fade: Map path → life left (0..1); own: Map circle id → {count, paths};
// packed; matches: how many processes the search bar matches (null: no search) }.

import { search } from "./rx.js";

// The kind chips, in the top bar's order: the box's `did` (new over written over read), and deleted (`gone`).
export const KINDS = ["read", "write", "new", "gone"];
export const KIND_WORDS = { read: "read", write: "written", new: "new", gone: "deleted" };
// The settings' defaults (contract.md: until the engine has them, the monitor uses these).
export const DEFAULTS = { trail_style: "lines", box_life_s: 60, places: "fixed", rank: "busiest", grid_motion: false };
// Busiest: touches over the last BUSY_S seconds of `last30` (one-second buckets, oldest first).
export const BUSY_S = 10;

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
 *      whole: the whole space (true) or the touched view, life: a box's life in s (null: never goes),
 *      places: "fixed" | "packed", now: ms, track: the tracked terminal (null: none) }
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
  const life = o.life === null ? null : Number.isFinite(o.life) && o.life > 0 ? o.life : DEFAULTS.box_life_s;
  const whole = Boolean(o.whole), boxes = boxesOf(pic);
  const alerts = pic.alerts ?? [], unseen = unseenAlerts(pic);
  const alertProcs = new Set(alerts.map(a => a?.proc).filter(Boolean)), alertPaths = new Set(unseen.map(a => a?.path).filter(Boolean));
  const allAlertPaths = new Set(alerts.map(a => a?.path).filter(Boolean));
  const { own, folded } = ownFiles(pic, procs, byId, o.own !== false, allAlertPaths);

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
  if (!narrowed && whole && !folded.size) return null;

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
  // The boxes drawn: the whole space (all but the folded own files), or those touched within their life.
  const fade = new Map();
  let drawn = null;
  if (!whole) {
    drawn = new Set();
    for (const e of boxes) {
      if (folded.has(e.path)) continue;
      if (alertPaths.has(e.path)) { drawn.add(e.path); continue; }
      if (!e.did && !e.gone) continue;
      if (lit && !lit.has(e.path)) continue;
      const age = Math.max(0, now - (e.last ?? (typeof e.gone === "number" ? e.gone : 0)));
      if (life !== null && age >= life * 1000) continue;
      drawn.add(e.path);
      if (life !== null) fade.set(e.path, Math.max(0, 1 - age / (life * 1000)));
    }
  } else if (folded.size) {
    drawn = new Set(boxes.map(e => e.path).filter(p => !folded.has(p)));
  }
  // A drawn comet keeps the box it's on, its own file too (and a dim one where it came from).
  if (drawn) for (const id of [...P, ...dim]) { const at = byId.get(id)?.at; if (typeof at === "string") drawn.add(at); }
  return { procs: P, dim, boxes: drawn, lit, fade, own, packed: !whole && o.places === "packed", matches: matched, found, folded };
}
