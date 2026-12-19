// ((SHOW-M5) The kind chips as toggles, round 3's V4 (manim/out/round3/v4-chip-toggles.mp4, its renderer r3v4_view.py;
// round3-notes.md item 5 and "V4 approved") Each click on a chip turns its kind on or off, several at once; none on or all
// on shows everything. While the chips narrow, the tree, its follow, the files Inspector and the cables are "the same view
// fed only the touches of the kinds that are on", as the video's renderer feeds them: an entry seen through the lens keeps
// only its touches of the kinds on (its `who` rows of those kinds, its deletion only while deleted is on), so its life and
// its icon come from its newest touch of a kind on; an entry with none of them isn't in that view. ⚠ is a fifth toggle:
// on, every file an alert names is in the view whole (alone: only those) ((ALERT-2Cc) but for its details reads while 👁 is
// off: lensEntry's seeAlarm). The chips keep counting the whole space (V1's
// rule), and History, the counts and everything else read the picture as it is. No Herdr calls: pure, so node runs it.
import { keep } from "./build.js";
export const TOUCH_KINDS = Object.freeze(["read", "write", "new", "gone"]);
export const LENS_KINDS = Object.freeze(["read", "write", "new", "gone", "alert"]);

/** The chips turned on (ON: a list of LENS_KINDS, null or empty: none) as a lens, or null while everything shows: none on,
 * or every touch kind on (each touched file then shows: an alert's file too, it was touched), as the renderer's
 * shown_kinds. ALERTS: the paths the picture's alerts name. */
export function lensOf(on, alerts) {
  if (!Array.isArray(on) || !on.length) return null;
  const kinds = new Set(TOUCH_KINDS.filter(k => on.includes(k)));
  if (kinds.size === TOUCH_KINDS.length) return null;
  const alert = on.includes("alert");
  if (!kinds.size && !alert) return null;
  const paths = alert ? new Set([...(alerts ?? [])].filter(p => typeof p === "string")) : NONE;
  return { kinds, alert, alerts: paths, key: `${TOUCH_KINDS.filter(k => kinds.has(k)).join(",")}${alert ? "+alert" : ""}` };
}
const NONE = new Set();
// The paths picture PIC's alerts name.
export const alertPathsOf = pic => (pic?.alerts ?? []).map(a => a?.path).filter(p => typeof p === "string");

// Each lens key's lens entries, by the entry they were made from (an unchanged entry keeps its lens entry from picture to
// picture, so what keeps records by entry sees it unchanged); NO_ENTRY: none of its touches is of a kind on.
// (Kept with the build's caches (build.js keep): a new build empties this one's.)
const MADE = keep(new Map()), NO_ENTRY = Object.freeze({});
const madeFor = key => { let m = MADE.get(key); if (!m) { if (MADE.size >= 32) MADE.clear(); MADE.set(key, m = new WeakMap()); } return m; };

// ((TRACK-2C; the owner, Dec 16 2026: "comet is a visual debugger", after a view tracking his idle `&3 sleep 10` showed
// other terminals' ssh alerts with all their files, which we had let in: treevis.js `alone`, ALERT-2Cd/2Ce) A narrowed view
// (a tracked terminal, a search: ((TRACK-2Cc) the search narrowing the same way is the lead's call, stated to him without
// objection, not his words)) shows only its target: the processes its visible set shows (P, treevis.js). Its lens
// (narrowLens) carries P, so every reader that takes an entry through the lens sees only P's touches of it (procEntry: its
// `who` rows of P's processes, its deletion only when one of them made it, `last`, `did` and a late touch's `real` from
// those), and only the alerts P's processes raised (pAlerts, pAlertPaths, times). The chips, when they narrow too, see
// that entry through their own lens (BASE: theirs, with ⚠'s files those P's alerts name). CHIPS: whether they do: what only
// the chips do (a program with no row of a kind on dims, its cable fades, a kind's ripples fade: lensLevel, flow.js) acts
// only then. KEY: the chips' key and P's ids. ((TRACK-2Ch, REV-TRACK-2Cc's Low) TARGET: what narrows, the tracked terminal
// and the search's text (treevis.js): a new process of the target changes P, so KEY, and leaves TARGET as it was, which
// is how filesFollow (main.js) tells a change of target.)
const ALL_TOUCH = Object.freeze(new Set(TOUCH_KINDS));
export function narrowLens(lens, procs, pic, target = null) {
  const P = procs instanceof Set ? procs : new Set(procs ?? []);
  const pAlerts = (Array.isArray(pic?.alerts) ? pic.alerts : []).filter(a => a && typeof a === "object" && typeof a.proc === "string" && P.has(a.proc));
  const paths = new Set(pAlerts.map(a => a.path).filter(p => typeof p === "string"));
  const times = new Map();
  for (const a of pAlerts) {
    if (typeof a.path !== "string") continue;
    const v = Number(a.at), was = times.get(a.path);
    if (was === undefined || (Number.isFinite(v) && !(was >= v))) times.set(a.path, Number.isFinite(v) ? v : was ?? NaN);
  }
  const ids = [...P].map(String).sort().join("\u0001");
  const base = lens ? { ...lens, alerts: lens.alert ? paths : NONE } : null;
  return { kinds: lens ? lens.kinds : ALL_TOUCH, alert: lens ? lens.alert : false, alerts: lens?.alert ? paths : NONE, chips: lens !== null, base,
    procs: P, pkey: `p\u0002${ids}`, pAlerts, pAlertPaths: paths, times, key: `${lens ? lens.key : "*"}|${ids}`, target };
}
/** ((TRACK-2C) The alerts picture PIC's view shows through lens LENS: P's alone when it narrows to a target, else all. */
export const alertsThrough = (pic, lens) => lens?.procs ? lens.pAlerts : Array.isArray(pic?.alerts) ? pic.alerts : [];
/** ((TRACK-2C) The paths those alerts name (a Set). */
export const alertPathsThrough = (pic, lens) => lens?.procs ? lens.pAlertPaths : new Set(alertPathsOf(pic));
/** ((TRACK-2C) Entry E as narrowed lens NL's target sees it (P = NL.procs): E itself when every touch of it is P's, a copy
 * with only P's `who` rows (`gone` only when its deletion is a P process's; `last` its newest kept touch; `did` that touch's
 * kind, as see() keeps them; a late touch's `real` moved with it), or null when none is P's: an entry nobody touched (the
 * space's map: tree.js takes it bare, bareEntry) or one with no who rows to say who did is no P process's. */
export function procEntry(e, nl) {
  if (!nl?.procs || !e || typeof e !== "object") return e ?? null;
  let m = PROC_MADE.get(nl.pkey);
  if (m === undefined) { if (PROC_MADE.size >= 32) PROC_MADE.clear(); PROC_MADE.set(nl.pkey, m = new WeakMap()); }
  const had = m.get(e);
  if (had !== undefined) return had === NO_ENTRY ? null : had;
  const out = seeProcs(e, nl.procs);
  m.set(e, out ?? NO_ENTRY);
  return out;
}
const PROC_MADE = keep(new Map());
/** ((TRACK-2C) Entry E with none of its touches: the space's map alone (its path, folder and fold, how many files a fold
 * holds, sensitive or a library's), as a narrowed view's whole space draws a file its target never touched: plain. */
export function bareEntry(e) {
  if (!e || typeof e !== "object") return e ?? null;
  const had = BARE.get(e);
  if (had !== undefined) return had;
  const c = { ...e };
  for (const k of ["who", "last", "did", "gone", "real"]) delete c[k];
  BARE.set(e, c);
  return c;
}
const BARE = new WeakMap();
function seeProcs(e, P) {
  const who = Array.isArray(e.who) ? e.who : null, gone = e.gone !== undefined && e.gone !== null && e.gone !== false;
  if (!who || !who.length) return null;
  let kept = null, all = true, t = -Infinity, did = null, td = -Infinity;
  const kindAt = (k, at) => { if (k !== "gone" && Number.isFinite(at) && (at > td || (at === td && (RANK[k] ?? 0) > (RANK[did] ?? 0)))) { td = at; did = k; } };
  for (let i = 0; i < who.length; i++) {
    const w = who[i];
    if (!Array.isArray(w) || !P.has(w[0])) { all = false; continue; }
    (kept ??= []).push(w);
    const at = Number(w[3]);
    if (Number.isFinite(at) && at >= t) t = at;
    const o = timesOf(w);
    if (o !== null) { for (const k0 in o) { const k = kindOfKey(o, k0); if (k !== null) kindAt(k, timeOfKind(o, k)); } }
    else kindAt(w[1], at);
  }
  const keepGone = gone && P.has(goneBy(e));
  if (all && (!gone || keepGone)) return e;
  if (!kept && !keepGone) return null;
  const c = { ...e, who: kept ?? [] };
  if (!keepGone) delete c.gone;
  const tg = keepGone && typeof e.gone === "number" ? e.gone : -Infinity, last = Math.max(t, tg);
  if (Number.isFinite(last)) c.last = last; else delete c.last;
  if (did !== null) c.did = did; else delete c.did;
  // (A late touch's own time (changes.js: `real`, `last` its arrival) moved by the same delay as the kept touches.)
  if (typeof e.real === "number" && typeof e.last === "number" && Number.isFinite(last)) c.real = last - (e.last - e.real); else delete c.real;
  return c;
}
/** ((TRACK-2C) Who made entry E's deletion: the who row whose kinds say `gone`, the newest; with none saying it, its newest
 * toucher (lensTouchers' rule). Null: none known. */
export function goneBy(e) {
  const who = Array.isArray(e?.who) ? e.who : null;
  if (!who) return null;
  let by = null, at = -Infinity, last = null, lt = -Infinity;
  for (const w of who) {
    if (!Array.isArray(w) || typeof w[0] !== "string") continue;
    const o = timesOf(w), g = o !== null && o.gone !== undefined ? Number(o.gone) : NaN;
    if (Number.isFinite(g) && g >= at) { at = g; by = w[0]; }
    const t = Number(w[3]) || 0;
    if (last === null || t >= lt) { lt = t; last = w[0]; }
  }
  return by ?? last;
}

/** Entry E as lens LENS sees it: E itself when every touch of it is of a kind on (or an alert names it while ⚠ is on),
 * a copy with only those touches (`who` rows of the kinds on; `gone` only while deleted is on; `last` its newest kept
 * touch's time; `did` that touch's kind), or null when none is. A folder (no touch of its own) is itself. ((TRACK-2C) A
 * narrowed lens (narrowLens): its target's touches first (procEntry), then the chips' when they narrow too.) */
export function lensEntry(e, lens) {
  if (!lens || !e || typeof e !== "object") return e ?? null;
  if (lens.procs) { const pe = procEntry(e, lens); return pe === null || lens.base === null ? pe : lensEntry(pe, lens.base); }
  // ((ALERT-2Cc) An alert's file under ⚠: its touches that are more than a details read (seeAlarm: its row lives as long as
  // its alert's look does), whole while 👁 is on too (a details read is a read).)
  if (lens.alert && lens.alerts.has(e.path)) {
    if (lens.kinds.has("read")) return e;
    const had = ALARM_SEEN.get(e);
    if (had !== undefined) return had === NO_ENTRY ? null : had;
    const out = seeAlarm(e);
    ALARM_SEEN.set(e, out ?? NO_ENTRY);
    return out;
  }
  const m = madeFor(lens.key), had = m.get(e);
  if (had !== undefined) return had === NO_ENTRY ? null : had;
  const out = see(e, lens.kinds);
  m.set(e, out ?? NO_ENTRY);
  return out;
}
// ((ALERT-2Cc) Each alert's file's entry seen through ⚠ with 👁 off (seeAlarm), by entry: the same whatever else is on.)
const ALARM_SEEN = new WeakMap();
// ((ALERT-2Cc) Entry E seen through ⚠ with 👁 off: its touches that are more than a details read (alarmAt's), as see() keeps
// a kind's: E itself when none of its who rows has a details read, a copy without them (a row with other kinds too keeps
// those, its count 1 unless its own kind is one, its runs with them; `last` its newest kept touch's time, `did` that
// touch's kind), or null when every touch is a details read. A deletion stays.)
function seeAlarm(e) {
  const who = Array.isArray(e.who) ? e.who : null;
  if (who === null || !who.length) return e;
  let kept = null, all = true, t = -Infinity, own = null, tOwn = -Infinity;
  const ownAt = (k, at) => { if (k !== "gone" && Number.isFinite(at) && (at > tOwn || (at === tOwn && (RANK[k] ?? 0) > (RANK[own] ?? 0)))) { tOwn = at; own = k; } };
  for (let i = 0; i < who.length; i++) {
    const w = who[i];
    if (!Array.isArray(w)) { all = false; continue; }
    const o = timesOf(w);
    if (o === null || o.details === undefined) {
      (kept ??= []).push(w);
      const at = Number(w[3]);
      if (Number.isFinite(at) && at >= t) t = at;
      if (o === null) ownAt(w[1], at); else for (const k in o) ownAt(k, Number(o[k]));
      continue;
    }
    all = false;
    let on = null, tOn = -Infinity, dOn = null;
    for (const k in o) {
      if (k === "details") continue;
      const at = Number(o[k]);
      if (!Number.isFinite(at)) continue;
      (on ??= {})[k] = at;
      ownAt(k, at);
      if (at > tOn || (at === tOn && (RANK[k] ?? 0) > (RANK[dOn] ?? 0))) { tOn = at; dOn = k; }
    }
    if (dOn === null) continue;
    // (Its run: the kind's own (runOfKind); then the runs of its other kinds another run made.)
    const row = [w[0], dOn, dOn === w[1] ? w[2] : 1, tOn, on], ownRun = runOfKind(w, dOn);
    let runs = null;
    for (const k in on) { const r = runOfKind(w, k); if (typeof r === "string" && r !== ownRun) (runs ??= {})[k] = r; }
    row.push(ownRun);
    if (runs !== null) row.push(runs);
    (kept ??= []).push(row);
    if (tOn >= t) t = tOn;
  }
  if (all) return e;
  const gone = e.gone !== undefined && e.gone !== null && e.gone !== false;
  if (!kept && !gone) return null;
  const out = { ...e, who: kept ?? [] }, newest = Math.max(t, typeof e.gone === "number" ? e.gone : -Infinity);
  if (Number.isFinite(newest)) out.last = newest; else delete out.last;
  if (own !== null) out.did = own; else delete out.did;
  return out;
}
function see(e, kinds) {
  const who = Array.isArray(e.who) ? e.who : null, gone = e.gone !== undefined && e.gone !== null && e.gone !== false;
  const keepGone = gone && kinds.has("gone");
  if (!who || !who.length) {
    // (An older shape without `who`, or a folder: its own kind once.)
    const did = typeof e.did === "string" ? e.did : null;
    if (did === null && !gone) return e.folder && !e.folded ? e : null;
    const keepDid = did !== null && kinds.has(did);
    if ((did === null || keepDid) && (!gone || keepGone)) return e;
    if (!keepDid && !keepGone) return null;
    const c = { ...e };
    if (!keepDid) delete c.did;
    if (!keepGone) delete c.gone;
    return c;
  }
  let kept = null, all = true, t = -Infinity, did = null, td = -Infinity;
  // ((SHOW-M7, the review of SHOW-M6, finding 1) The entry's own kind: its newest kept kind that isn't a delete (a deletion
  // alone has none: its ✕ says it), so a folder over it keeps a kind icon as with none on, and a delete-only row never
  // reads "write".)
  const kindAt = (k, at) => { if (k !== "gone" && Number.isFinite(at) && (at > td || (at === td && (RANK[k] ?? 0) > (RANK[did] ?? 0)))) { td = at; did = k; } };
  for (let i = 0; i < who.length; i++) {
    const w = who[i];
    if (!Array.isArray(w)) { all = false; continue; }
    // ((SHOW-M6, changes-protocol.md "Per-kind times in a file's who rows") A row with each kind's newest time (its fifth
    // field) is seen through the kinds on: kept at the newest of their times, its kind the kind on done then (the most of
    // them at a tie), its times only those; whole when every kind it did is on. A row without them: its own kind.)
    // ((SHOW-M7, the review of SHOW-M6, finding 1) Whole only when its own kind is one of its kinds too: the engine counts
    // a delete as a write in a row's kind, so a program that only deleted the file sends [id, "write", 1, T, {gone: T}],
    // kept as its deletion alone. (Finding 2) A partial row's count is the row's only when its kind is the row's own; else
    // 1, as the files list and History count each other kind.)
    const o = timesOf(w);
    if (o !== null) {
      let tOn = -Infinity, dOn = null, out = false;
      for (const k0 in o) {
        const k = kindOfKey(o, k0);
        if (k === null) continue;
        const at = timeOfKind(o, k);
        if (!Number.isFinite(at)) continue;
        if (!kinds.has(k)) { out = true; continue; }
        if (at > tOn || (at === tOn && (RANK[k] ?? 0) > (RANK[dOn] ?? 0))) { tOn = at; dOn = k; }
      }
      if (dOn === null) { all = false; continue; }
      if (!out && Number.isFinite(timeOfKind(o, w[1]))) {
        (kept ??= []).push(w);
        const at = Number(w[3]);
        if (Number.isFinite(at) && at >= t) t = at;
        for (const k0 in o) { const k = kindOfKey(o, k0); if (k !== null) kindAt(k, timeOfKind(o, k)); }
        continue;
      }
      all = false;
      const on = {};
      for (const k0 in o) { const k = kindOfKey(o, k0); if (k !== null && kinds.has(k)) { const at = timeOfKind(o, k); if (Number.isFinite(at)) { on[k] = at; kindAt(k, at); } } }
      // ((MERGE-2M2c1, ENG-2C8's rows; REV-ENG-2C) The partial row keeps who made its touches: the run of its own kind's
      // touch (dOn's kind run, else the row's run), then the runs of the kinds kept that another run made (partRuns).)
      (kept ??= []).push(partRuns([w[0], dOn, dOn === w[1] ? w[2] : 1, tOn, on], w, o));
      if (tOn >= t) t = tOn;
      continue;
    }
    if (!kinds.has(w[1])) { all = false; continue; }
    (kept ??= []).push(w);
    const at = Number(w[3]);
    if (Number.isFinite(at) && at >= t) t = at;
    kindAt(w[1], at);
  }
  if (all && (!gone || keepGone)) return e;
  if (!kept && !keepGone) return null;
  const c = { ...e, who: kept ?? [] };
  if (!keepGone) delete c.gone;
  const tg = keepGone && typeof e.gone === "number" ? e.gone : -Infinity, last = Math.max(t, tg);
  if (Number.isFinite(last)) c.last = last; else delete c.last;
  // (Its own kind: its newest kept kind that isn't a delete; a deletion alone has none (its ✕ says it).)
  if (did !== null) c.did = did; else delete c.did;
  return c;
}

// ((SHOW-M6) A who row's kinds and each one's newest time (the engine's fifth field), or null when it has none: then its
// own kind (w[1]) at its time (w[3]) is all it says. RANK: the most a program did, as the engine orders them.)
// ((MOD-2C4c, changes-protocol.md "The truth check's engine findings" 1) A details read (stat: `{details: T}`, did "read")
// is a read for every count, chip and lens: its time is the read's (the newer of the two when a row has both), so each
// reader of a row's kinds takes it as a read; only a folder's words tell them apart (words.js folderWords reads w[4]).)
// ((MOD-2C4d, the review of mod-2c-truth's issue 6) The object as sent, no copy (a copy for every details row cost the chips'
// counts 4.28 -> 5.43 ms over 8,000 rows): each reader takes its keys through kindOfKey and their times through timeOfKind.)
export const timesOf = w => {
  const o = Array.isArray(w) ? w[4] : null;
  return o === null || typeof o !== "object" || Array.isArray(o) ? null : o;
};
// ((MERGE-2M2c1, ENG-2C8/2C9: changes-protocol.md "A circle's runs, told apart") A who row is [ID, DID, COUNT, LAST], then
// its kinds' times when sent (an object), then the run that made its newest touch (a key, a name: never a time; null when
// not known), then, only when some kind's newest touch was another run's, an object of those kinds' runs. Row W's run
// (null: not known, or a row from before runs) and kind K's run (the kind runs' own, else the row's). A details read folded
// into a read (kindOfKey) takes the run of the newer of the two, as timeOfKind takes its time.)
const runAt = w => w[4] !== null && typeof w[4] === "object" && !Array.isArray(w[4]) ? 5 : 4;
export const runOfRow = w => { if (!Array.isArray(w)) return null; const r = w[runAt(w)]; return typeof r === "string" ? r : null; };
export const kindRunsOf = w => { if (!Array.isArray(w)) return null; const o = w[runAt(w) + 1]; return o !== null && typeof o === "object" && !Array.isArray(o) ? o : null; };
export const runOfKind = (w, k) => { const r = kindRunsOf(w)?.[k]; return typeof r === "string" ? r : runOfRow(w); };
const readKey = o => o.details !== undefined && Number.isFinite(Number(o.details)) && !(Number.isFinite(Number(o.read)) && Number(o.read) >= Number(o.details)) ? "details" : "read";
/** Partial row P ([id, did, count, last, kinds on]) of who row W (its kinds' times O) with W's runs: did's run, then the
 * runs of P's kinds another run made. */
export function partRuns(P, w, o) {
  const of = k => runOfKind(w, k === "read" ? readKey(o) : k), run = of(P[1]);
  let kr = null;
  for (const k in P[4]) { const r = of(k); if (typeof r === "string" && r !== run) (kr ??= {})[k] = r; }
  P.push(run);
  if (kr !== null) P.push(kr);
  return P;
}
/** The kind key K of a per-kind object O (timesOf's) stands for: `details` is a read's, none (null) beside a read's own key
 * (that key says both); any other itself. */
export const kindOfKey = (o, k) => k === "details" ? (o.read === undefined ? "read" : null) : k;
/** Kind K's time in per-kind object O: a read's the newer of its read and its details read; NaN when it has none. */
export const timeOfKind = (o, k) => {
  const v = Number(o[k]);
  if (k !== "read" || o.details === undefined) return v;
  const d = Number(o.details);
  return Number.isFinite(d) && !(Number.isFinite(v) && v >= d) ? d : v;
};
/** Who row W's per-kind object with its details read folded into its read (a copy only when it has one): for what keeps it
 * (History's rows, `t`). */
export const foldedTimes = w => {
  const o = timesOf(w);
  if (o === null || o.details === undefined) return o;
  const out = {};
  for (const k in o) { const q = kindOfKey(o, k); if (q !== null) out[q] = timeOfKind(o, q); }
  return out;
};
// ((MOD-2C4d, the review of mod-2c-truth's issue 1; the lead's ruling, truth2c-fix-plan #9: a details read of a sensitive
// file "shows as a details read and doesn't raise ⚠; reading its content still does") Whether entry E is drawn as an alert
// (red, ⚠, an alert row, a red ripple, History's triangle): an alert names its path (ALERTED: a Set of the paths the
// picture's alerts name, or null), or it's sensitive and one of its touches is more than a details read: a who row with a
// kind other than `details` (a content read, a write, made, gone, a folder's listing), a deletion, or no who rows to say
// (its own `did`). A sensitive entry whose every touch is a details read (ls -la, git status and the prompt stat'ing .env;
// ls -la ~ stat'ing ~/.ssh) is drawn as the details read it is. Its `sensitive` alone still guards the file itself
// (main.js never opens it in $EDITOR). Every reader that draws an alert asks this.
export const alarmOf = (e, alerted = null) => Boolean(e) && ((alerted !== null && alerted.size > 0 && alerted.has(e.path)) || (Boolean(e.sensitive) && !detailsOnly(e)));
// ((ALERT-2Cc, the lead's rule on HANDTEST-2C's finding, Dec 15) An alert's look lives as long as its touch: a file is drawn
// as an alert (its red row, the red folders above it, its red ripple and its process's red ring, the files list's red and
// first place, ⚠'s count) only while one of its touches that is more than a details read lives that kind's Row life from
// its light, as the chips count a kind (tabs.js kindEnds); comet-core keeps its alert in the picture's `alerts` until
// ALERTS_CAP more push it out, so a later ls -la or the prompt's stat of a file that alerted earlier lit its row again
// red. ALARMAT: the time entry E is an alert's from, the newest of its touches alarmOf counts (a who row's kinds other
// than `details`, a row's own kind when it sends no kinds, the last touch of one with no who rows, its deletion) and AT,
// the touch an alert of the picture names (alertTimes: its newest; NaN when it names none's time), no later than the
// entry's last touch (an alert newer than every touch the entry shows counts from that last one, as alarmOf names it);
// -Infinity when there's none (alarmOf's no: every touch a details read, nothing names it). History keeps alarmOf: it's
// the past.)
const lastTouch = e => (Number.isFinite(e?.last) ? e.last : typeof e?.gone === "number" ? e.gone : null);
export function alarmAt(e, at) {
  if (!e || typeof e !== "object") return -Infinity;
  const named = at !== undefined && at !== null, L = lastTouch(e);
  if (!named && !e.sensitive) return -Infinity;
  let t = -Infinity;
  if (named) { const a = Number(at); t = Number.isFinite(a) ? (L === null || a <= L ? a : L) : L ?? -Infinity; }
  if (!e.sensitive) return t;
  const who = Array.isArray(e.who) ? e.who : null;
  let rows = 0;
  if (who !== null) for (let i = 0; i < who.length; i++) {
    const w = who[i];
    if (!Array.isArray(w)) continue;
    rows++;
    const o = w[4];
    let own = o === null || typeof o !== "object" || Array.isArray(o);
    if (!own) {
      let other = false;
      for (const k in o) { if (k === "details") continue; other = true; const v = Number(o[k]); if (Number.isFinite(v)) { if (v > t) t = v; } else own = true; }
      if (!other && o.details === undefined) own = true;
    }
    if (own) { const v = Number(w[3]); if (Number.isFinite(v) && v > t) t = v; }
  }
  if (rows === 0 && L !== null && L > t) t = L;
  if (e.gone !== undefined && e.gone !== null && e.gone !== false) { const g = typeof e.gone === "number" ? e.gone : L; if (g !== null && g > t) t = g; }
  return t;
}
/** ((ALERT-2Cc) When entry E stops being drawn as an alert (ms): alarmAt's touch's Row life from its light (LIT(path, t),
 * else t) as kindEnds ends a kind, that touch past Row life's FLOOR; -Infinity when it's none. ((FIX-2Cw, item 2) Past the
 * floor by its light, as kindEnds reads it now.) */
export const alarmEnd = (e, at, life, floor = -Infinity, lit = null) => { const t = alarmAt(e, at); if (!(t > -Infinity)) return -Infinity; const l = lit !== null ? lit(e.path, t) : t; return l > floor ? l + life : -Infinity; };
/** ((ALERT-2Cd) The lights' rule LIT (main.js litFn; null: none) with an alert's touch at TA lit at TL, its light as it was
 * first seen (tree.js L.alarmK): flow.js keeps a path's newest touch's light alone, so once a later stat has lit, LIT gives
 * cat's read its own time and its toucher would dim (lensTouchers) up to a cable's wait before its red row goes. */
export const keptLit = (lit, ta, tl) => (p, t) => { const l = lit !== null ? lit(p, t) : t; return t === ta && tl > l ? tl : l; };
/** ((ALERT-2Cd, the lead's call: History's triangle belongs to the alert touch itself) Whether process ID's own touch of
 * entry E at FROM (ms) or later is one that alerts (a moment's window has no end of its own: filesAt lists a file by its
 * process's time for it, a touch after the moment too): E sensitive and one of ID's touches then more than a details read
 * (alarmAt's: a who row's kinds other than `details`, a row's own kind when it sends no kinds), or its deletion by ID (its
 * newest toucher, by its rows or AT0, its own time for the file: filesAt's rule) then; an entry with no who rows by
 * alarmOf's rule at AT0 (else its last touch; neither known: in the window); one with none of ID's (comet-core's cap pushed
 * them out) only its deletion by ID, the newest toucher by AT0, then. A moment column's triangle (history.js filesAt): on cat's moment, never on ls's or the prompt's,
 * nor for a read before the moment's window. */
export function alarmBy(e, id, from, at0 = -Infinity) {
  if (!e || typeof e !== "object" || !e.sensitive) return false;
  const inW = v => Number.isFinite(v) && v >= from, who = Array.isArray(e.who) ? e.who : null;
  if (who === null || !who.length) { const t = Number.isFinite(at0) ? at0 : lastTouch(e); return (t === null || inW(t)) && !detailsOnly(e); }
  let mine = Number.isFinite(at0) ? at0 : -Infinity, rows = false;
  for (let i = 0; i < who.length; i++) {
    const w = who[i];
    if (!Array.isArray(w) || w[0] !== id) continue;
    rows = true;
    const at = Number(w[3]), o = w[4];
    if (Number.isFinite(at) && at > mine) mine = at;
    let own = o === null || typeof o !== "object" || Array.isArray(o);
    if (!own) {
      let other = false;
      for (const k in o) { if (k === "details") continue; other = true; const v = Number(o[k]); if (Number.isFinite(v)) { if (inW(v)) return true; } else own = true; }
      if (!other && o.details === undefined) own = true;
    }
    if (own && inW(at)) return true;
  }
  // ((ALERT-2Ce, REV-ALERT-2Cc's finding 2) No row of ID's own (comet-core keeps 5 a file, so a stat'er's can be pushed out
  // while cat's read stays): no triangle but for a deletion by its newest toucher, ID by AT0 (alarmOf's whole-entry rule had
  // given a stat'er before cat's read the triangle; "it's ok if there is no sign").)
  if (!rows) { const L0 = lastTouch(e); return e.gone !== undefined && e.gone !== null && e.gone !== false && Number.isFinite(at0) && L0 !== null && at0 >= L0 && inW(typeof e.gone === "number" ? e.gone : L0); }
  const L = lastTouch(e);
  if (e.gone !== undefined && e.gone !== null && e.gone !== false && L !== null && mine >= L) return inW(typeof e.gone === "number" ? e.gone : L);
  return false;
}
/** ((ALERT-2Cc) The newest touch each path picture PIC's alerts name (Map path -> ms; NaN: an alert naming it sends no time),
 * made once a picture. */
const TIMES = new WeakMap(), NO_TIMES = new Map();
export function alertTimes(pic) {
  const all = Array.isArray(pic?.alerts) ? pic.alerts : null;
  if (all === null || !all.length) return NO_TIMES;
  let m = TIMES.get(pic);
  if (m !== undefined) return m;
  m = new Map();
  for (const a of all) {
    const p = a && typeof a === "object" ? a.path : null;
    if (typeof p !== "string") continue;
    const v = Number(a.at), was = m.get(p);
    if (was === undefined || (Number.isFinite(v) && !(was >= v))) m.set(p, Number.isFinite(v) ? v : was ?? NaN);
  }
  TIMES.set(pic, m);
  return m;
}
/** Whether every touch of entry E is a details read: who rows whose only kind is `details`, no deletion. */
export function detailsOnly(e) {
  const who = Array.isArray(e?.who) ? e.who : null;
  if (who === null || e.gone) return false;
  let any = false;
  for (let i = 0; i < who.length; i++) {
    const w = who[i];
    if (!Array.isArray(w)) continue;
    const o = w[4];
    if (o === null || typeof o !== "object" || Array.isArray(o) || o.details === undefined) return false;
    for (const k in o) if (k !== "details") return false;
    any = true;
  }
  return any;
}
// ((MOD-2C4d, the review of mod-2c-truth's issue 11) Whether entry E's crossing out is a move's (its old name): the who row
// that crossed it out (its newest with a `gone` kind) is the mover's mark, [ID, "write", 0, T, {gone: T}], counting
// nothing (changes-protocol.md "The truth check's engine findings" 2). Every reader says "moved away" for it, never
// "deleted" (words.js folderWords' rule).
export function movedAway(e) {
  if (e?.gone == null || e.gone === false || !Array.isArray(e.who)) return false;
  let w0 = null, t0 = -Infinity;
  for (const w of e.who) { const o = Array.isArray(w) ? w[4] : null; if (o && typeof o === "object" && o.gone !== undefined && Number(o.gone) >= t0) { t0 = Number(o.gone); w0 = w; } }
  return w0 !== null && Number(w0[2]) === 0;
}
// ((MOD-2C4d, the review's issue 12) A folder nobody was seen making (ENG-2C3: `folded: true, why: ["unlisted"], count:
// null`) is a folder's own entry for its words and its slash, as a listed one is; the tree draws it as the engine's fold.)
export const unlistedOf = e => Boolean(e?.folder && e.folded) && Array.isArray(e.why) && e.why.includes("unlisted");
/** Whether who row W is a move's mark (counting nothing, its kinds a `gone` alone). */
export const markRow = w => Array.isArray(w) && Number(w[2]) === 0 && w[4] !== null && typeof w[4] === "object" && w[4].gone !== undefined;
export const RANK = Object.freeze({ read: 1, write: 2, new: 3, gone: 4 });
/** ((SHOW-M7, the review of SHOW-M6, finding 3) The kinds who row W's program did, each at its own newest time, to F(kind,
 * ms): its kinds' times where it has them (a delete-only row, [id, "write", 1, T, {gone: T}], did no write), else its own
 * kind at its time. A deletion is F's too ("gone"); a reader that takes deletions from the entry passes GONE false. */
export function kindsDone(w, f, gone = true) {
  if (!Array.isArray(w)) return;
  const o = timesOf(w);
  // ((MOD-2C4d, issue 6) A details read F's read at its own time: F keeps a kind's newest, so a row with both gives the newer.)
  if (o !== null) { for (const k0 in o) { const k = k0 === "details" ? "read" : k0; if (k === "gone" && !gone) continue; const at = Number(o[k0]); if (Number.isFinite(at) && RANK[k] !== undefined) f(k, at); } return; }
  if (typeof w[1] === "string" && (w[1] !== "gone" || gone)) f(w[1], Number(w[3]) || 0);
}
/** ((FIX-2Cw, item 7; REV-FIX-2Cs's issue 8) Entry E's own kind as its touches say it: its `did` when one of its who rows did
 * that kind (or it has no who rows), else the newest kind its who rows did (a tie by RANK). comet-core's `did` is the most done
 * to the file while watched (core touch.rs Did: "a file written and then read stays written"), with no time, while its who rows
 * are its 5 most recent circles (touch.rs WHO): a file written or made by one process and read since by 5 others kept `did`
 * "write" or "new" with only reads in its who rows (his reel: 25,390 entry-pictures, 61 files outside the space, every one
 * with 5 who rows), so its row drew a pencil, lit by a read's light, while 👁 counted it and ✏ didn't. A narrowed view's entries
 * already take the newest kind of the rows they keep (seeProcs, seeAlarm). */
export function ownKind(e) {
  const d = typeof e?.did === "string" ? e.did : null, who = Array.isArray(e?.who) ? e.who : null;
  if (d === null || d === "read" || who === null || !who.length) return d;
  let has = false, best = null, bt = -Infinity;
  for (const w of who) kindsDone(w, (k, t) => { if (k === d) has = true; else if (k !== "gone" && (t > bt || (t === bt && (RANK[k] ?? 0) > (RANK[best] ?? 0)))) { bt = t; best = k; } }, false);
  return has || best === null ? d : best;
}
/** ((SHOW-M7, finding 3) The touches who row W counts under its own kind: its count when its kind is one of its kinds (or
 * it has no times), else none (a delete-only row's "write"); each other kind it did counts once. */
export const ownCount = w => { const o = timesOf(w); return o === null || Number.isFinite(Number(o[w[1]])) || (w[1] === "read" && Number.isFinite(Number(o.details))) ? Math.max(1, Number(w[2]) || 0) : 0; };
/** ((SHOW-M6, the lead's call on the review of SHOW-M5, finding 3) Entry E's newest time of each kind (read, write, new,
 * gone: its who rows' own times, its deletion; -Infinity for a kind it has none of), into OUT (a 4-slot array): each kind
 * is counted (the chips) and seen (the lens) while its own time is within Row life. */
export function kindTimesOf(e, out) {
  out[0] = out[1] = out[2] = out[3] = -Infinity;
  const who = Array.isArray(e?.who) ? e.who : null;
  if (who !== null && who.length) {
    for (let i = 0; i < who.length; i++) {
      const w = who[i];
      if (!Array.isArray(w)) continue;
      const o = timesOf(w);
      // ((MOD-2C4d, issue 6) A details read in the read's slot: the newer of the two stays.)
      if (o !== null) { for (const k in o) { const j = k === "details" ? 0 : SLOT[k], at = Number(o[k]); if (j !== undefined && Number.isFinite(at) && at > out[j]) out[j] = at; } continue; }
      const j = SLOT[w[1]], at = Number(w[3]);
      if (j !== undefined && Number.isFinite(at) && at > out[j]) out[j] = at;
    }
  } else if (SLOT[e?.did] !== undefined && SLOT[e.did] < 3) {
    // (No who rows: its own kind at its last touch (its deletion's time when it has no other), as the chips always took it.)
    const L = Number.isFinite(Number(e.last)) ? Number(e.last) : typeof e.gone === "number" ? e.gone : null;
    if (L !== null) out[SLOT[e.did]] = L;
  }
  if (typeof e?.gone === "number" && e.gone > out[3]) out[3] = e.gone;
  return out;
}
const SLOT = Object.freeze({ read: 0, write: 1, new: 2, gone: 3 });

/** ((FIX-2Cs, items 1-3; the lead's rule, Dec 17: an effect is never drawn before its cause, no cause's effect waits longer
 * than it must, and every count and list agrees with what's drawn) Entry E as its touches have lit, each process's own: each
 * time in a who row (each kind's, a details read's too) kept while it has lit (LIT_AT(id, t): when process ID's touch at T
 * lights, null once it has: its own part of the row, flow.js partsOf), and each one still to light as B (the entry as it was
 * counted before: its who row of that process) had that kind, or left out. A deletion (E's `gone`) by its toucher's the same.
 * {e, at}: E so (null when nothing of it has lit nor was before), AT when the first touch still to light lights; null when
 * every touch of E has lit (E as it is); undefined when E has no who rows (no process to ask: the row's light then).
 * Before, a file folded in a folder was let go whole at its last toucher's part: an older toucher's touch was counted and
 * listed 200 ms before its own part, and a file whose own touch had lit waited for that process's next batch (up to 994
 * files a frame on his reel, up to 772 ms); a newer toucher's touch let go at the part first seen for the file. */
export function litEntry(e, b, litAt) {
  const who = Array.isArray(e?.who) ? e.who : null;
  if (!who || !who.length) return undefined;
  let rows = null, at = Infinity, changed = false, news = false;
  const bwho = Array.isArray(b?.who) ? b.who : null;
  const before = id => { if (bwho) for (const x of bwho) if (Array.isArray(x) && x[0] === id) return x; return null; };
  // ((FIX-2Cs, item 5) First whether anything of E has lit that B didn't have (NEWS): none, E so is B itself (SAME), made
  // nothing new: the files Inspector lists the row as it listed it last (filesFollow's cost: a held folded file's row made
  // again for every describe).)
  for (let i = 0; i < who.length && !news; i++) {
    const w = who[i];
    if (!Array.isArray(w)) continue;
    const id = w[0], o = timesOf(w);
    let bw;
    const had = (k, t) => { if (bw === undefined) bw = before(id); if (!bw) return false; const bo = timesOf(bw); return bo !== null ? Number(bo[k]) === t : (bw[1] === k || (k === "details" && bw[1] === "read")) && Number(bw[3]) === t; };
    if (o === null) { const t = Number(w[3]) || 0, x = litAt(id, t); if (x === null) { if (!had(w[1], t)) news = true; } else { changed = true; if (x < at) at = x; } continue; }
    for (const k in o) { const t = Number(o[k]); if (!Number.isFinite(t)) continue; const x = litAt(id, t); if (x === null) { if (!had(k, t)) { news = true; break; } } else { changed = true; if (x < at) at = x; } }
  }
  if (!news) {
    if (typeof e.gone === "number") { const by = goneBy(e), x = by === null ? null : litAt(by, e.gone); if (x !== null) { changed = true; if (x < at) at = x; } else if (!(b?.gone === e.gone)) news = true; }
    if (!changed) return null;
    if (!news) return { e: b ?? null, at, same: true };
  }
  at = Infinity; changed = false;
  for (let i = 0; i < who.length; i++) {
    const w = who[i];
    if (!Array.isArray(w)) continue;
    const id = w[0], o = timesOf(w);
    if (o === null) {
      // (One kind at its time.)
      const x = litAt(id, Number(w[3]) || 0);
      if (x === null) { (rows ??= []).push(w); continue; }
      changed = true;
      if (x < at) at = x;
      const bw = before(id);
      if (bw) (rows ??= []).push(bw);
      continue;
    }
    let keep = null, lost = null;
    for (const k in o) {
      const t = Number(o[k]);
      if (!Number.isFinite(t)) continue;
      const x = litAt(id, t);
      if (x === null) (keep ??= {})[k] = t;
      else { if (x < at) at = x; (lost ??= []).push(k); }
    }
    if (lost === null) { (rows ??= []).push(w); continue; }
    changed = true;
    // (The kinds still to light as its who row before had them.)
    const bw = before(id), bo = bw ? timesOf(bw) : null;
    for (const k of lost) {
      const t = bo !== null ? Number(bo[k]) : bw && (bw[1] === k || (k === "details" && bw[1] === "read" && o.read === undefined)) ? Number(bw[3]) : NaN;
      if (Number.isFinite(t)) (keep ??= {})[k] = t;
    }
    if (keep === null) continue;
    let last = -Infinity, did = null, dt = -Infinity;
    for (const k in keep) {
      const t = keep[k];
      if (t > last) last = t;
      const kk = k === "details" ? "read" : k;
      if (kk !== "gone" && (t > dt || (t === dt && (RANK[kk] ?? 0) > (RANK[did] ?? 0)))) { dt = t; did = kk; }
    }
    // (Its count its own kind's while that kind is still its own, else the one before.)
    const ok = w[1] === "read" && o.read === undefined && o.details !== undefined ? "details" : w[1], own = keep[ok] === Number(o[ok]);
    (rows ??= []).push([id, own ? w[1] : did ?? w[1], own ? w[2] : bw ? bw[2] : 1, last, keep, ...w.slice(5)]);
  }
  // (Its deletion by its toucher's light.)
  let gone = e.gone;
  if (typeof gone === "number") {
    const by = goneBy(e), x = by === null ? null : litAt(by, gone);
    if (x !== null) { changed = true; if (x < at) at = x; gone = typeof b?.gone === "number" ? b.gone : undefined; }
  }
  if (!changed) return null;
  if (!rows && gone === undefined) return { e: null, at };
  const c = { ...e, who: rows ?? [] };
  let last = -Infinity, did = null, dt = -Infinity;
  for (const w of c.who) { const t = Number(w[3]); if (Number.isFinite(t) && t > last) last = t; kindsDone(w, (k, tk) => { if (k !== "gone" && (tk > dt || (tk === dt && (RANK[k] ?? 0) > (RANK[did] ?? 0)))) { dt = tk; did = k; } }); }
  if (gone === undefined) delete c.gone; else { c.gone = gone; if (typeof gone === "number" && gone > last) last = gone; }
  if (Number.isFinite(last)) c.last = last; else delete c.last;
  if (did !== null) c.did = did; else if (c.gone === undefined) delete c.did;
  if (typeof e.real === "number" && typeof e.last === "number" && Number.isFinite(last)) c.real = last - (e.last - e.real); else delete c.real;
  return { e: c, at };
}
/** The processes behind lens entry E's touches (its kept `who` rows' ids; a deletion's: the last toucher of ORIG, the
 * entry E was made from) no older than SINCE (ms), added to OUT: the ids a row of E in the tree now owes to them.
 * ((MOD-2C6b, REV-MOD-2C6's Medium) LIT given (the tree's light rule, main.js litFn), an older touch too while its light
 * (LIT(E's path, its time)) is SINCE or later and the touch is past FLOOR (Row life's floor, by the touch): its row lives
 * its Row life from its light, its toucher bright with it.) */
// ((FIX-2Cw, item 2) The touch past FLOOR by its light now (inLife), as kindEnds reads it.)
export function lensTouchers(e, since, out, orig = e, lit = null, floor = -Infinity) {
  for (const w of Array.isArray(e?.who) ? e.who : []) if (Array.isArray(w) && typeof w[0] === "string" && inLife(Number(w[3]) || 0, since, e.path, lit, floor)) out.add(w[0]);
  if (typeof e?.gone === "number" && inLife(e.gone, since, e.path, lit, floor)) {
    let last = null;
    for (const w of Array.isArray(orig?.who) ? orig.who : []) if (Array.isArray(w) && typeof w[0] === "string" && (!last || (Number(w[3]) || 0) >= (Number(last[3]) || 0))) last = w;
    if (last) out.add(last[0]);
  }
  return out;
}
// ((MOD-2C6b) A touch at T within Row life by lensTouchers' rule: SINCE or later, or (LIT given) past FLOOR with its light then.)
// ((FIX-2Cw, item 2) Its light past the floor, as kindEnds reads it now.)
const inLife = (t, since, p, lit, floor) => { if (t >= since) return true; if (lit === null) return false; const l = lit(p, t); return l > floor && l >= since; };

// ((SHOW-M5) How a part the chips leave out dims, as the video's (r3v4_view.py DIM_TO, OUT_T, IN_T): a program with no row of
// a kind on in the tree now to 0.28 in the process Inspector (its live row and its history row), linear, 0.25 s out and
// 0.15 s back; its cable fades out and back the same way (flow.js).)
export const LENS_DIM = 0.28, LENS_OUT_MS = 250, LENS_IN_MS = 150;
export const lensFade = level => ({ duration: level < 1 ? LENS_OUT_MS : LENS_IN_MS, easing: "linear" });
/** The level of process ID in layout L: LENS_DIM while L's lens leaves it out (no row of a kind on in the tree now), else 1.
 * ((TRACK-2C) Only while the chips narrow: a narrowed view's own lens without them dims nothing (its ancestors are V.dim's).) */
export const lensLevel = (L, id) => L?.lens && L.lens.chips !== false && L.bright instanceof Set && !L.bright.has(String(id)) ? LENS_DIM : 1;
