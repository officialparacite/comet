// (H2, round 2: contract.md "Dec 11 2026, round 2", History; the spec's video 24) History per comet view, in memory.
// Every process that touched a file moves below its Inspector's line when it ends (or leaves the picture), every file
// when its row's life runs out (shared comet.rowlife after its last touch, the tree's own rule) and it isn't on the
// tree any more; each stays the History setting's time after it moved (shared comet.history: off | 10 s ... 30 min,
// off by default), newest first. Each space of a view keeps its own (main.js hands over every picture of each:
// take), a clear (the 🧹) forgets what moved before it, and caps keep a long build from filling memory. A history
// process keeps its files at that moment (those it touched in its last row life before it ended: the moment column
// and the tree's lights read them); a history file keeps who touched it (hover lights and words). Pure: no Herdr calls.
import { timesOf, foldedTimes, kindsDone, ownCount, alarmOf, alarmAt, alarmBy, movedAway, markRow, unlistedOf } from "./lens.js";
import { movedTimes } from "./changes.js";
import { ago, num, ROWLIFE_MOST, secsOf, historyStep, HISTORY_STEPS as STEPS } from "./look.js";
// ((ROWLIFE-2C) Row life's floor: a change never brings dead rows back, nor takes a let-go row back (rowlife.js).)
import { endOf, floorOf, ruleAt } from "./rowlife.js";

export const HISTORY = "comet.history", ROW_LIFE = "comet.rowlife";
// The History setting's steps (seconds; 0 is off) and its default; Row life's default (T2's setting, seconds).
// ((MERGE-2M2c1, DESIGN-2C's C1) History is off by default (was 5 min) until comet-core keeps it: a settings file with no
// comet.history reads off here, in Settings (chips.js HISTORY) and in History.take's keep; a saved value still wins.)
// ((MOD-2C6) Its steps and its parser look.js's, shared with Settings (chips.js).)
export const HISTORY_STEPS = STEPS, HISTORY_DEFAULT = 0, ROW_LIFE_DEFAULT = 10;
// Caps: a history process's files kept (the rest counted), a space's history processes and files, the view's paths in
// all (each process's files and every file; past it the oldest go first). ((CRASH, Dec 12 2026) The view's paths in all
// 6,000 (was 20,000) and a process's 600 (was 2,000): History is a view's biggest keep in the VM every mod of Herdr's
// window shares (a layout and a pane over 3 busy spaces). A process past 600 files keeps its newest 600 (alerts first)
// and counts the rest, so its words and counts read as before; in a long busy build the oldest rows go sooner.)
export const HIST_PATHS = 600, HIST_PROCS = 1000, HIST_FILES = 2000, HIST_TOTAL = 6000;
// ((SHARE-2Cd, for the checks) History's index updates given a change log: from it (log), or not (bulk).)
export const HIST_LOGS = { log: 0, bulk: 0 };
// ((CRASH3, the crash-fix2 review's L4) comet-core sends a process's newest 50 files (core/src/picture.rs PROC_FILES), so
// HIST_PATHS never binds with its pictures, and CRASH2's paths past it (HIST_REACH) never existed in the app: taken out.)
// The kinds a row shows, left to right (files.js FILES_KINDS).
export const HIST_KINDS = ["read", "write", "new", "gone"];

/** The History setting in seconds (0: off): look.js historyStep, the one parser (a step, its nearest for any other value). */
export const historyOf = historyStep;
/** Row life in seconds (at least 1). */
// ((SHOW-M2) Halves too: Row life's steps are 0.5 s to 10 s.)
export const rowLifeOf = v => Math.max(0.5, secsOf(v && typeof v === "object" ? v.s ?? v.value : v, ROW_LIFE_DEFAULT) || ROW_LIFE_DEFAULT);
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

// One kind done once (most of a build's files), shared by every row that has it.
const ONCE = Object.freeze({ read: Object.freeze([Object.freeze({ k: "read", n: 1 })]), write: Object.freeze([Object.freeze({ k: "write", n: 1 })]), new: Object.freeze([Object.freeze({ k: "new", n: 1 })]),
  // ((MOD-2C4e, the review of MOD-2C4d's issue 6) One details read (a stat), said "details read 1\u00d7".)
  details: Object.freeze([Object.freeze({ k: "read", n: 1, details: true })]) });
/** Process PR's files at moment WHEN (ms): those it touched in the LIFE ms before (its row life), each {path, kinds
 * [{k, n}], at, sens}, alerts first, then the newest first; at most HIST_PATHS ({files, more}). BYPATH: the picture's
 * entry of each path (the newest of a path in its files, then its outside: recsIndex, logIndex, liveFiles).
 * (A build's 3,600 files at a hover: one pass, no arrays per file, and the order by a native sort of numbers (each key
 * the file's place in the order and its index): Herdr's engine calls a sort's comparator slowly.) */
export function filesAt(pr, byPath, when, life, floor = -Infinity) {
  const list = Array.isArray(pr?.files) ? pr.files : [], from = Math.max(Number.isFinite(when) && Number.isFinite(life) ? when - life : -Infinity, floor);
  // (First its order alone, from each file's own time in the process's list (the engine's: its last touch of it), alerts
  // first: no objects yet; then the HIST_PATHS first in that order made whole.)
  const pick = [], es = [], ats = [];
  // ((ALERT-2Cd, the lead's call: History's triangle belongs to the alert touch itself) AL: whether its own touch of the
  // file in this moment's window alerted (lens.js alarmBy): cat's moment shows .env's triangle, ls's and the prompt's (a
  // details read) never, nor one whose content read came before the window.)
  const al = [];
  let top = -Infinity;
  for (let i = 0; i < list.length; i++) {
    const f = list[i], path = Array.isArray(f) ? f[0] : null;
    // ((MOD-2C4) The space's own folder's entry is at "": a path as any.)
    if (typeof path !== "string" || (!path && byPath.get(path)?.folder !== true)) continue;
    const at = Number.isFinite(f[2]) ? f[2] : -Infinity;
    if (at > -Infinity && at < from) continue;
    // ((SHOW-M2) A late touch's entry as it really happened.)
    const be = byPath.get(path);
    const e = typeof be?.real === "number" ? realOf(be) : be;
    pick.push(i); es.push(e); ats.push(at); al.push(e?.sensitive === true && alarmBy(e, pr.id, from, at));
    if (at > top) top = at;
  }
  const n = pick.length, keys = new Float64Array(n), SPAN = 1e11, B = 16384, order = new Array(n);
  if (n <= B) {
    // ((MOD-2C4d, the review's issue 1) Alerts first: (ALERT-2Cd) the files its touch alerted (AL).)
    for (let j = 0; j < n; j++) { const age = ats[j] === -Infinity ? SPAN : Math.min(SPAN, Math.max(0, Math.round(top - ats[j]))); keys[j] = ((al[j] ? 0 : SPAN + 1) + age) * B + j; }
    keys.sort();
    for (let j = 0; j < n; j++) order[j] = keys[j] % B;
  } else {
    for (let j = 0; j < n; j++) order[j] = j;
    order.sort((a, b) => (Number(al[b]) - Number(al[a])) || (ats[b] - ats[a]) || a - b);
  }
  const keep = Math.min(n, HIST_PATHS), out = new Array(keep);
  for (let q = 0; q < keep; q++) {
    const j = order[q], f = list[pick[j]], path = f[0], e = es[j], who = Array.isArray(e?.who) ? e.who : null;
    // ((SHOW-M4, the review of SHOW-M2's finding 8) A late touch's time from its real `who` rows (its list's time is its
    // arrival, which they could only raise); none of them its own: the earlier of the two.)
    const late = typeof e?.real === "number";
    // ((MOD-2C4e, the review of MOD-2C4d's issue 6) CONTENT: whether one of its reads read more than the details (files.js
    // kindsOf's rule): none, its reads are said "details read".)
    let at = late ? -Infinity : ats[j], r = 0, wr = 0, nw = 0, mine = false, mark = false, content = false;
    if (who) for (let k = 0; k < who.length; k++) {
      const w = who[k];
      if (!Array.isArray(w) || w[0] !== pr.id) continue;
      mine = true;
      // ((MOD-2C4d, issue 11) Its row the move's mark: the old name moved away by it.)
      if (markRow(w)) mark = true;
      // ((SHOW-M7, the review of SHOW-M6, finding 3) The row's own kind only when it's one of its kinds (ownCount: rm's
      // delete-only row wrote nothing), each other kind it did once, as the files list counts them.)
      const c = ownCount(w), o = timesOf(w);
      if (w[1] === "read") { r += c; if (c > 0 && (o === null || o.read !== undefined || o.details === undefined)) content = true; } else if (w[1] === "write") wr += c; else if (w[1] === "new") nw += c;
      // ((MOD-2C4d, issue 6) A details read a read, once, as files.js kindsOf counts it.)
      if (o !== null) for (const q0 in o) { const q = q0 === "details" ? (o.read === undefined ? "read" : null) : q0; if (q !== null && q !== w[1] && Number.isFinite(Number(o[q0]))) { if (q === "read") { r += 1; if (q0 === "read") content = true; } else if (q === "write") wr += 1; else if (q === "new") nw += 1; } }
      if (Number.isFinite(w[3]) && w[3] > at) at = w[3];
    }
    if (!mine) { const c = Math.max(1, Number(f[1]) || 1); if (e?.did === "write") wr = c; else if (e?.did === "new") nw = c; else { r = c; content = true; } }
    if (late && at === -Infinity) at = Math.min(ats[j], e.real);
    // (Deleted by it: gone, and its own last touch is the file's last. One kind done once: a shared list.)
    const gone = Boolean(e?.gone && lastOf(e) !== null && at >= lastOf(e));
    let kinds = !gone && r + wr + nw === 1 ? ONCE[r ? (content ? "read" : "details") : wr ? "write" : "new"] : null;
    if (!kinds) {
      kinds = [];
      if (r) kinds.push(content ? { k: "read", n: r } : { k: "read", n: r, details: true });
      if (wr) kinds.push({ k: "write", n: wr });
      if (nw) kinds.push({ k: "new", n: nw });
      if (gone) kinds.push(mark && movedAway(e) ? { k: "gone", n: 1, moved: true } : { k: "gone", n: 1 });
    }
    out[q] = { path, kinds, at: at > -Infinity ? at : null, sens: al[j] };
    // ((MOD-2C4) A folder's own entry: its name written with its slash.)
    if (e?.folder && (!e.folded || unlistedOf(e))) out[q].dir = true;
    // ((SHOW-M2, the review's finding 4) A library read half bright in the moment column too (halves.js momentEl).)
    if (e?.library === true && !e.sensitive) out[q].lib = true;
  }
  return { files: out, more: n - keep };
}
// A process's words: its name and count, its command line (the hint bar's), when it started.
// ((TRACK-2C) And its terminal (null: none known), so a tracked view's history half keeps the tracked terminal's alone.)
const procBits = pr => ({ id: pr.id, name: String(pr.name ?? ""), count: Math.max(1, Number(pr.count) || 1), started: Number.isFinite(pr.started) ? pr.started : null,
  cmd: Array.isArray(pr.argv) && pr.argv.length ? pr.argv.map(String).join(" ") : String(pr.name ?? ""), terminal: typeof pr.terminal === "string" && pr.terminal ? pr.terminal : null });
/** A history process: PR ended at END (ms), its files then (filesAt: those whose rows were alive at END, under the rule
 * then, LIFE and FLOOR: rowlife.js ruleAt), its colour from COLOR(id) (main.js: its hue). */
export function procEntry(pr, end, byPath, life, color, floor = -Infinity) {
  const { files, more } = filesAt(pr, byPath, end, life, floor);
  return { ...procBits(pr), ended: end, files, more, color: typeof color === "function" ? color(pr.id) ?? null : null };
}
// (A history process's paths toward HIST_TOTAL: its files.)
const pathsOf = h => h.files.length;
/** A history file: entry E last touched at LAST, its row's life out at MOVED; who touched it ([{id, k, n, at, name}],
 * oldest first), its kinds, its last toucher's colour (COLOR(id)), NAMES(id): a process's name. */
export function fileEntry(e, last, moved, color, names) {
  const who = [], n = { read: 0, write: 0, new: 0, gone: 0 }, kb = {};
  let by = null, byAt = -Infinity;
  for (const w of Array.isArray(e.who) ? e.who : []) {
    if (!Array.isArray(w) || typeof w[0] !== "string") continue;
    const k = w[1] in n ? w[1] : "read", c = Math.max(1, Number(w[2]) || 0), at = Number.isFinite(w[3]) ? w[3] : null;
    // ((SHOW-M7, the review of SHOW-M6, finding 3) The row's own kind counted only when it's one of its kinds (ownCount:
    // rm's delete-only row wrote nothing).)
    n[k] += ownCount(w);
    // ((SHOW-M6, changes-protocol.md "Per-kind times in a file's who rows") Each other kind the program did counted once
    // (it did it at least once; its count is the row's), and its kinds' times kept for the history half's lens (t).)
    // ((MOD-2C4d, issue 6) Kept with its details read folded into its read (History's lens and words read `t`'s kinds).)
    // ((MOD-2C4e, the review of MOD-2C4d's issue 6) A row whose read was its details alone (a stat) keeps `details`, so
    // History's words say "read the details of" (fileWords).)
    const o = foldedTimes(w), raw = timesOf(w), det = raw !== null && raw.details !== undefined && raw.read === undefined;
    if (o !== null) for (const x in o) if (x !== k && x !== "gone" && x in n && Number.isFinite(Number(o[x]))) n[x] += 1;
    who.push({ id: w[0], k, n: c, at, name: typeof names === "function" ? names(w[0]) ?? null : null, ...(o !== null ? { t: o } : {}), ...(markRow(w) ? { moved: true } : {}), ...(det ? { details: true } : {}) });
    if ((at ?? -Infinity) >= byAt) { byAt = at ?? -Infinity; by = w[0]; }
    // (Each kind in the colour of the process that did it last: (SHOW-M7, finding 3) each at its own newest time.)
    kindsDone(w, (q, t) => { if (q in n && q !== "gone" && (!kb[q] || t >= kb[q].at)) kb[q] = { id: w[0], at: t }; }, false);
  }
  if (!who.length && e.did in n) n[e.did] = 1;
  if (e.gone) n.gone = 1;
  who.sort((a, b) => (a.at ?? -Infinity) - (b.at ?? -Infinity));
  // ((MOD-2C4d, issue 11) A move's old name: its ✕ said "moved away".)
  const away = movedAway(e);
  const col = id => id && typeof color === "function" ? color(id) ?? null : null;
  // ((SHOW-M) A library read's entry (Library reads on) stays half bright below the line too: lib.)
  // ((MOD-2C4, TRUTH-2C's finding 1) A folder's own entry kept as a file's: dir, its name written with its slash.)
  // ((MOD-2C4d, the review's issue 1) Its triangle by lens.js alarmOf: a stat of .env is kept as the details read it was.)
  // ((ALERT-2Cd) History.take keeps it only while the touch that alerted is inside History's window (h.tm).)
  return { path: e.path, last, moved, kinds: kindsList(n).map(x => ({ ...x, c: col(kb[x.k]?.id), ...(x.k === "gone" && away ? { moved: true } : {}) })), who, by, sens: alarmOf(e), color: col(by), ...(e.library === true && !e.sensitive ? { lib: true } : {}),
    ...(e.folder && !e.folded ? { dir: true } : {}) };
}

/** ((TRACK-2C) History file H (fileEntry's) as a narrowed view's target touched it (main.js histNarrow): WHO its kept touches
 * (H's own who rows), GONE whether its deletion is theirs; its kinds counted from those as fileEntry counts them, each in
 * the colour (COLOR(id)) of the one of them who did it last, its colour and `by` its newest toucher's, its time their
 * newest (never later than H's), its triangle only while one of them did more than read its details (alarmOf's rule). */
export function histFileThrough(h, who, gone, color) {
  const n = { read: 0, write: 0, new: 0, gone: 0 }, kb = {};
  let by = null, byAt = -Infinity;
  for (const w of who) {
    const k = w.k in n ? w.k : "read", o = w.t && typeof w.t === "object" ? w.t : null, at = Number.isFinite(w.at) ? w.at : -Infinity;
    n[k] += o === null || Number.isFinite(Number(o[k])) ? Math.max(1, Number(w.n) || 0) : 0;
    if (o !== null) for (const x in o) if (x !== k && x !== "gone" && x in n && Number.isFinite(Number(o[x]))) n[x] += 1;
    if (at >= byAt) { byAt = at; by = w.id; }
    if (o !== null) { for (const x in o) if (x in n && x !== "gone") { const tx = Number(o[x]); if (Number.isFinite(tx) && (!kb[x] || tx >= kb[x].at)) kb[x] = { id: w.id, at: tx }; } }
    else if (k !== "gone" && (!kb[k] || at >= kb[k].at)) kb[k] = { id: w.id, at };
  }
  if (gone) n.gone = 1;
  const col = id => id && typeof color === "function" ? color(id) ?? null : null, moved = (h.kinds ?? []).some(x => x.k === "gone" && x.moved);
  return { ...h, who, kinds: kindsList(n).map(x => ({ ...x, c: col(kb[x.k]?.id), ...(x.k === "gone" && moved ? { moved: true } : {}) })), by,
    sens: Boolean(h.sens) && (gone || who.some(w => w.details !== true)), color: col(by), last: Number.isFinite(byAt) && Number.isFinite(h.last) ? Math.min(byAt, h.last) : h.last };
}

// ((SHOW-M2, part ENG-LAG) A late touch's entry (changes.js: `last` its arrival, `real` its own time, its `who` times moved
// by the same delay) as it really happened: History and the moment column keep real times.)
export const realOf = e => {
  // ((SHOW-M5, the review's finding 7) One known only by its delete (no `last`): its delete's time.)
  const cur = typeof e?.last === "number" ? e.last : typeof e?.gone === "number" ? e.gone : null;
  if (typeof e?.real !== "number" || cur === null) return e;
  const d = cur - e.real;
  // ((SHOW-M4) A late delete's time back too.)
  return { ...e, ...(typeof e.last === "number" ? { last: e.real } : {}), ...(typeof e.gone === "number" ? { gone: e.gone - d } : {}), who: Array.isArray(e.who) ? e.who.map(w => Array.isArray(w) && typeof w[3] === "number" ? [w[0], w[1], w[2], w[3] - d, ...movedTimes(w, -d)] : w) : e.who };
};
// ((SHOW-M5, finding 4) A process's real end: a late one's moved `ended` is its arrival (changes.js lateProc).)
export const realEnd = pr => Number.isFinite(pr?.real_ended) ? pr.real_ended : pr?.ended;
// ((SHOW-M, show-contract.md §5) LOST: how many processes and files History's caps let go (HIST_PROCS, HIST_FILES,
// HIST_TOTAL; not those that aged out), since the space's history was last cleared: each Inspector's "+N older let go".)
// ((SHOW-M2, the review's finding 1) GONE: what the caps let go, by key (a process's id, a file's path), each with the time
// it was let go at (its end, its move): an entry counts once, whatever its time shares with others (a build's entries tie
// in about half), and take() never takes one back while its time is the same (nothing changed since: the picture still
// sends it); one touched again since is a new row, let go and counted anew. A key older than the History setting goes
// (no take would take its entry: lostAge); GONE_LO: the oldest time held, so the age-out looks only when one is due.)
// ((SHOW-M4, the review of SHOW-M2's finding 2) A file's key time is its touch (its entry's `last`: a late touch's arrival),
// not its move, which moved with Row life (each ‹ or › counted every let-go file still in the picture again); it moves at
// most Row life's longest after its touch, so a key is kept History plus ROWLIFE_MOST.)
// ((SHOW-M5, the review of SHOW-M3/M4's findings 2, 3 and 5; the lead's calls) crash-fix3's structure (c385477, CRASH2 and
// CRASH3), so the merge takes one: each key map kept in let-go order (a key let go again moves to its end) with GONE_LO
// the oldest time held, the age-out walking each from its start (no queue beside the keys: it had doubled their memory).
// SHOW-M4's rules on it: a file keyed by its touch, kept History plus GONE_PAST.
// A longer History setting no longer starts the count afresh (show-contract §5: a cut keeps its count): a key past its
// time stays while the picture still has its entry at that time (stillIn: a take would take it back and the cap count it
// again), and goes once the entry has left.)
// ((MOD-2C3d, REV-MOD-2C3c finding 4) took: when the space was taken last (or cleared): History.forget.)
// ((ALERT-2Cd) tri: each history file drawn with its triangle, by path, and the move of the touch that alerted (History.take);
// tmLo: the earliest of them, so prune looks only when one can have aged out.)
const newSpace = () => ({ procs: new Map(), files: new Map(), live: new Map(), names: new Map(), cleared: -Infinity, by: null, ix: null, loF: Infinity, loP: Infinity, tri: new Map(), tmLo: Infinity, xs: null, lost: { procs: 0, files: 0 }, gone: { procs: new Map(), files: new Map() }, goneLo: Infinity, held: { procs: new Map(), files: new Map() }, heldAt: -Infinity, ends: null, took: -Infinity });
// (Space S's let-go count and keys forgotten: the 🧹, History off.)
const lostReset = S => { S.lost = { procs: 0, files: 0 }; S.gone = { procs: new Map(), files: new Map() }; S.goneLo = Infinity; S.held = { procs: new Map(), files: new Map() }; };
// (How long a let-go key is kept past the History setting: a file's move comes at most Row life's longest after its touch;
// how often the keys held past it are looked at again.)
const GONE_PAST = ROWLIFE_MOST * 1000, HELD_EVERY = 2000;
// ((MOD-2C3e, REV-MOD-2C3d finding 2) The longest History step in ms: History.forget keeps a spent state's 🧹 time and
// let-go keys that long and GONE_PAST.)
const HISTORY_MOST = HISTORY_STEPS[HISTORY_STEPS.length - 1] * 1000;
// (Entry K of WHICH let go at T by a cap: counted unless it was let go at that time already.)
function letGo(S, which, k, t) {
  const m = S.gone[which];
  if (m.get(k) === t || S.held[which].get(k) === t) return;
  S.lost[which]++;
  m.delete(k);
  m.set(k, t);
  S.held[which].delete(k);
  if (t < S.goneLo) S.goneLo = t;
}
// (Whether K of WHICH was let go at T: its key, in time or held.)
const wentAt = (S, which, k, t) => S.gone[which].get(k) === t || S.held[which].get(k) === t;
// (Whether the picture taken last still has key K of WHICH at time T: a file's entry touched then (its records, S.ix), a
// process ended then (S.ends, from take's look at the processes).) ((SHOW-M6, the review of SHOW-M5, finding 2) A file by
// its record's own `last`, which every record carries (crash-fix3's keep no entry), and a background space's records
// through the shared index it takes them from (S.six, crash-fix3's SpaceIndex: its S.ix.recs) when it has none of its own.
export const stillIn = (S, which, k, t) => {
  if (which !== "files") return S.ends?.get(k) === t;
  const r = (S.ix ?? S.six?.S?.ix ?? null)?.recs?.get(k);
  return r !== undefined && r.last === t;
};
// (The keys whose time is KEEP and GONE_PAST ms or more before NOW let go: their entries can't be taken again, unless the
// picture still has them at that time: those are held (S.held) while it does, looked at again every HELD_EVERY ms, so the
// let-go maps are walked from their start only up to their first young key.)
function lostAge(S, now, keep) {
  // ((MOD-2C1, REV-MOD-2C finding 2) A space with no index of its own or shared (a background space whose poll ended, its
  // S.six let go) can't say which entries its picture still has: its let-go keys stay as they are until a take brings an
  // index again. Let go now, a poll started again would take those entries back and count them twice.)
  if (S.ix == null && S.six == null) return;
  const end = keep + GONE_PAST;
  if (now - S.heldAt >= HELD_EVERY) {
    S.heldAt = now;
    for (const w of ["procs", "files"]) for (const [k, t] of S.held[w]) if (!stillIn(S, w, k, t)) S.held[w].delete(k);
  }
  if (!(now - S.goneLo >= end)) return;
  let lo = Infinity;
  for (const w of ["procs", "files"]) {
    const m = S.gone[w];
    for (const [k, t] of m) {
      if (now - t < end) { if (t < lo) lo = t; break; }
      m.delete(k);
      if (stillIn(S, w, k, t)) S.held[w].set(k, t);
    }
  }
  S.goneLo = lo;
}

// ((SPEED-2b) The entries index of a space's history, kept from take to take (S.ix): a record per path of the picture
// taken last ({p, e, last, ok, pend, alv, g}: its entry, its last touch, whether it's a touched file the history keeps,
// still in its row life at the last look, on the tree then), the records in that picture's order (the engine keeps its
// entries' order: most are found by a step along it, the rest by path), the take's clock and settings. A take looks only
// at what can have changed since: an entry whose last touch or kind of file changed, one whose row life ran out since,
// one on the tree before when the tree may have changed; everything when a setting, the clear, the clock going back or
// a cap's prune says so (full). The records stand in for the picture's paths index too.)
const lastIn = e => { const L = e.last; return typeof L === "number" && L - L === 0 ? L : typeof e.gone === "number" ? e.gone : null; };
// (What a take must look at again whatever changed: FULL, every entry (the first take, a setting, the clear, the clock
// going back, a cap's prune, the tree's answer of another kind, the tree's answer changed unless it's the row life's
// own); whether the entries on the tree at the last look are asked again.)
function ixHead(S, now, life, keep, o) {
  const was = S.ix;
  // (The tree's answer, alive(path): unchanged while it's the same as the take before's (aliveKey), none past the row
  // life when the tree's own rule is the history's (aliveLife: its layout of this picture at this clock, H2's alive).)
  const aliveKey = o.alive ? o.aliveKey ?? null : null, aliveLife = Boolean(o.alive && o.aliveLife);
  const full = !was || was.full || was.life !== life || was.floor !== floorOf(o.floor) || was.keep !== keep || was.cleared !== S.cleared || now < was.now || Boolean(was.alive) !== Boolean(o.alive)
    || (Boolean(o.alive) && !aliveLife && (aliveKey === null || aliveKey !== was.aliveKey));
  return { full, aliveRedo: !full && aliveLife, next: { now, life, floor: floorOf(o.floor), keep, cleared: S.cleared, alive: Boolean(o.alive), aliveKey, full: false } };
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
// the takes after). ((CRASH2, Dec 13 2026) A record keeps its entry's place in the picture (li: files 0, outside 1; i),
// never the entry: the take reads the entry from the picture in hand, so no record keeps a picture alive after its take
// (f135b06 to fd83063 kept each space's newest picture's entries, per view). O.pos: each candidate's place (its list's
// i, or -1 - i in outside), for a shared index (SpaceIndex).)
function ixPass(S, pic, now, life, keep, o) {
  const was = S.ix, { full, aliveRedo, next } = ixHead(S, now, life, keep, o), log = o.log ?? null;
  const ix = Object.assign(next, { recs: was?.recs ?? new Map(), order: [[], []], gen: (was?.gen ?? 0) + 1, hk: was?.hk ?? [], hv: was?.hv ?? [], alv: was?.alv ?? new Set(),
    lid: log?.ix ?? null, ln: log?.n ?? null, bulk: full });
  const recs = ix.recs, gen = ix.gen, cand = [], lists = [pic.files ?? [], pic.outside ?? []], T = log?.recs ?? null, pos = o.pos ?? null;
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
        if (r === undefined) { r = { p, li, i, t: null, last: undefined, ok: false, pend: false, alv: false, moved: 0, g: 0, c: 0 }; recs.set(p, r); }
      }
      const dup = r.g === gen;
      if (!dup) { r.g = gen; seen++; }
      r.li = li; r.i = i;
      if (T !== null) { if (r.t === null || r.t.e !== e) r.t = T.get(p) ?? null; } else if (r.t !== null) r.t = null;
      ord[ord.length] = r;
      // (lastIn and okIn, written out: this runs for every entry of every picture.)
      const L = e.last, last = typeof L === "number" && L - L === 0 ? L : typeof e.gone === "number" ? e.gone : null;
      const ok = last !== null && !(e.folder && e.folded) && Boolean(e.did || e.gone || e.sensitive || (Array.isArray(e.who) && e.who.length));
      if (full || dup || last !== r.last || ok !== r.ok || (r.pend && last + life <= now) || (r.alv && aliveRedo)) {
        r.last = last; r.ok = ok;
        if (ok) { cand.push(r, e); if (pos !== null) pos.push(li ? -1 - i : i); }
        else { r.pend = false; if (r.alv) { r.alv = false; ix.alv.delete(r); } }
      }
    }
  }
  // (The paths gone from the picture: their records.)
  if (seen < recs.size) for (const [p, r] of recs) if (r.g !== gen) { recs.delete(p); ix.alv.delete(r); }
  // (What came due meanwhile the pass looked at itself.)
  while (ix.hk.length && ix.hk[0] <= now) heapPop(ix);
  // ((SHOW-M7, the review of SHOW-M6, finding 9) Shown again with an index of its own: the shared one let go (S.six: a
  // background space's SpaceIndex, crash-fix3's), so it keeps none of that index's records alive.)
  S.ix = ix; S.six = null;
  return cand;
}
// The take's entries to look at from the visible set's log alone (O.log: this picture's, the next after the one the
// take before had, or that one again): the entries the log names, those whose row life ran out since (the heap), those
// on the tree at the last look when it's asked again; in the picture's order (each record's place in the index's).
// Null when the log can't say (none, another index, a gap, a path twice, or a full look due).
function ixLog(S, now, life, keep, o) {
  const was = S.ix, log = o.log ?? null;
  if (was && log) HIST_LOGS[log.dup || was.lid !== log.ix || !(log.n === was.ln + 1 || log.n === was.ln) ? "bulk" : "log"]++;
  if (!was || !log || log.dup || was.lid !== log.ix || !(log.n === was.ln + 1 || log.n === was.ln)) return null;
  const { full, aliveRedo, next } = ixHead(S, now, life, keep, o);
  if (full) return null;
  const ix = Object.assign(next, { recs: was.recs, order: null, gen: was.gen + 1, hk: was.hk, hv: was.hv, alv: was.alv, lid: log.ix, ln: log.n });
  const recs = ix.recs, gen = ix.gen, list = [];
  const want = r => { if (r.c !== gen && r.t !== null && r.ok) { r.c = gen; list.push(r); } };
  if (log.n !== was.ln) {
    for (const p of log.gone) { const r = recs.get(p); if (r !== undefined) { recs.delete(p); ix.alv.delete(r); } }
    for (const t of log.changed) {
      const p = t.p, e = t.e;
      let r = recs.get(p);
      if (r === undefined) { r = { p, li: 0, i: -1, t, last: undefined, ok: false, pend: false, alv: false, moved: 0, g: 0, c: 0 }; recs.set(p, r); }
      r.t = t;
      const L = e.last, last = typeof L === "number" && L - L === 0 ? L : typeof e.gone === "number" ? e.gone : null;
      const ok = last !== null && !(e.folder && e.folded) && Boolean(e.did || e.gone || e.sensitive || (Array.isArray(e.who) && e.who.length));
      r.last = last; r.ok = ok;
      if (ok) want(r);
      else { r.pend = false; if (r.alv) { r.alv = false; ix.alv.delete(r); } }
    }
  }
  while (ix.hk.length && ix.hk[0] <= now) { const r = heapPop(ix); if (r.pend && r.moved <= now && recs.get(r.p) === r) want(r); }
  if (aliveRedo) for (const r of ix.alv) want(r);
  const ord = list.length > 1 ? byPlace(list) : list;
  const cand = new Array(2 * ord.length);
  for (let i = 0; i < ord.length; i++) { const r = ord[i]; cand[2 * i] = r; cand[2 * i + 1] = r.t.e; }
  S.ix = ix; S.six = null;
  return cand;
}
// ((SPEED-3) Records LIST in the picture's order (each one's place, t.k: a whole number, one per path): as they are when
// they're in it already (the log's own are: the visible set looks at them in that order), else by a native sort of number
// keys (the place, then the index: Herdr's engine calls a comparator slowly), the comparator's when a place isn't one.)
function byPlace(list) {
  const n = list.length;
  let sorted = true;
  for (let i = 1; i < n; i++) if (list[i - 1].t.k > list[i].t.k) { sorted = false; break; }
  if (sorted) return list;
  if (n >= 1048576) return list.sort((a, b) => a.t.k - b.t.k);
  const keys = new Float64Array(n);
  for (let i = 0; i < n; i++) { const k = list[i].t.k; if (!Number.isInteger(k) || k < 0 || k >= 2 ** 32) return list.sort((a, b) => a.t.k - b.t.k); keys[i] = k * 1048576 + i; }
  keys.sort();
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = list[keys[i] % 1048576];
  return out;
}
// (The picture's entries by path for filesAt, the newest of a path's entries as indexOf's: the records' (from the log:
// the index's, current, and the plain folders it leaves out).) ((CRASH2) Each record's entry read from PIC at its place.)
const entryAt = (pic, li, i) => (li ? pic.outside : pic.files)[i];
const recsIndex = (recs, pic) => ({ get: p => { const r = recs.get(p); return r === undefined ? undefined : entryAt(pic, r.li, r.i); } });
function logIndex(log) {
  let F = null;
  return { get: p => { const t = log.recs.get(p); if (t !== undefined) return t.e; if (F === null) { F = new Map(); for (const e of log.folders) F.set(e.path, e); } return F.get(p); } };
}
// ((MD) Each process's files as a process's own `files` list is ([path, count, its last touch], each kind's counts summed),
// from every entry's `who` (halves.js whoFiles' rule: ((MOD-2C4)) a folder's own entry too, not an engine's fold unless it was listed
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
  // ((MOD-2C4) A folder's own entry with no touch (a plain folder: no row, the log's folders, treevis.js plainOf) not.)
  if (!Array.isArray(who) || (e.folded && !e.did) || (e.folder && !e.folded && lastOf(e) === null)) return;
  const ids = [];
  // ((SHOW-M4, finding 8) A late touch's `who` times are its arrival's: its real ones, for "and N more"'s window.)
  const d = typeof e.real === "number" && typeof e.last === "number" ? e.last - e.real : 0;
  for (const w of who) {
    if (!Array.isArray(w)) continue;
    W.any = true;
    if (typeof w[0] !== "string") continue;
    let m = W.by.get(w[0]);
    if (!m) W.by.set(w[0], m = new Map());
    const t = Number.isFinite(w[3]) ? w[3] - d : -Infinity, n = Math.max(1, Number(w[2]) || 1), f = m.get(p);
    if (f) { f[1] += n; if (t > f[2]) f[2] = t; } else { m.set(p, [p, n, t]); ids.push(w[0]); }
  }
  if (ids.length) { const had = sum ? W.ids.get(p) : undefined; W.ids.set(p, had ? [...had, ...ids] : ids); }
}
// ((CRASH2) Each process's files from every entry's `who` for a take with no log (a background space's), whoIndex's rule
// made once: only what whoMore and whoCount read, each file's last touch by the process (a Float64Array a process), and
// not kept past the take (f135b06 to fd83063 kept whoIndex's whole index of every background space, rebuilt at every take
// anyway: ~2 MB of node's heap a busy space and view).)
function whoTimes(pic) {
  const by = new Map();
  let any = false;
  for (const l of [pic.files, pic.outside]) if (Array.isArray(l)) for (const e of l) {
    const p = e?.path, who = e?.who;
    if (typeof p !== "string" || !Array.isArray(who) || (e.folded && !e.did) || (e.folder && !e.folded && lastOf(e) === null)) continue;
    // ((MERGE-2M: SHOW-M4's finding 8 in crash-fix's whoTimes) A late touch's `who` times are its arrival's: its real ones,
    // for "and N more"'s window, as whoSee takes them.)
    const d = typeof e.real === "number" && typeof e.last === "number" ? e.last - e.real : 0;
    for (const w of who) {
      if (!Array.isArray(w)) continue;
      any = true;
      if (typeof w[0] !== "string") continue;
      let m = by.get(w[0]);
      if (!m) by.set(w[0], m = new Map());
      const t = Number.isFinite(w[3]) ? w[3] - d : -Infinity, f = m.get(p);
      if (f === undefined || t > f) m.set(p, t);
    }
  }
  const out = new Map();
  for (const [id, m] of by) out.set(id, Float64Array.from(m.values()));
  return { any, by: out };
}
// (A process's files in an index: whoIndex's (a Map of [path, count, last]) or whoTimes' (each one's last touch).)
const filesIn = m => m === undefined || m === null ? 0 : m instanceof Map ? m.size : m.length;
// (History entry H of process PR (made from its own list: the engine's newest 50, each of them named) counting every file
// it touched in its last LIFE ms before END (filesAt's window), from the index: the ones not named are its `more`.)
function whoMore(h, W, pr, end, life, floor = -Infinity) {
  const m = W.any ? W.by.get(pr.id) : null;
  if (!filesIn(m)) return h;
  const from = Math.max(Number.isFinite(end) && Number.isFinite(life) ? end - life : -Infinity, floor);
  let n = 0;
  if (m instanceof Map) { for (const f of m.values()) if (!(f[2] > -Infinity && f[2] < from)) n++; }
  else for (let i = 0; i < m.length; i++) { const t = m[i]; if (!(t > -Infinity && t < from)) n++; }
  if (n > h.files.length + (h.more ?? 0)) h.more = n - h.files.length;
  return h;
}
// (The index's count of PR's files (its own list's length when it names none), for the check whether an entry is made again.)
function whoCount(W, pr) {
  const m = W.any ? W.by.get(pr.id) : null, n = filesIn(m);
  return n ? n : Array.isArray(pr.files) ? pr.files.length : 0;
}
// (A history file set: the lowest row-life end of the space's files, for prune.)
const fileSet = (S, p, h) => { S.files.set(p, h); if (h.moved < S.loF) S.loF = h.moved; };
// ((CRASH2, the review's M3) A space's process names (fileEntry's `who` names), past NAMES_MOST: only those something can
// still name kept: the picture's processes and its entries' touchers (a file moving below the line later is one of its
// entries, its touchers among them, or a newer touch, whose process the picture lists then), the running ones, the history
// processes and the history files' touchers. fd83063 kept every process id a space ever showed, for the view's life.)
export const NAMES_MOST = 4 * HIST_PROCS;
function pruneNames(S, pic) {
  const keep = new Set(S.live.keys());
  for (const id of S.procs.keys()) keep.add(id);
  for (const pr of Array.isArray(pic.procs) ? pic.procs : []) if (pr && typeof pr.id === "string") keep.add(pr.id);
  for (const l of [pic.files, pic.outside]) if (Array.isArray(l)) for (const e of l) if (Array.isArray(e?.who)) for (const w of e.who) if (Array.isArray(w) && typeof w[0] === "string") keep.add(w[0]);
  for (const h of S.files.values()) for (const w of h.who ?? []) if (typeof w?.id === "string") keep.add(w.id);
  for (const id of S.names.keys()) if (!keep.has(id)) S.names.delete(id);
}
// ((SPEED-3) History.rows' order: the newest (T) first, then by id or path. Herdr's engine calls a sort's comparator slowly
// (2,000 rows: ~1.6 ms): sorted natively by number keys (the age from the newest, then the place in OUT), then each run of
// rows of one time by the comparator; the comparator alone when a time isn't a whole number, the ages are too far apart for
// the keys, or a run has an id or path twice (its order is the comparator's own then).)
const ROWS_CMP = t => (a, b) => t(b) - t(a) || (String(a.id ?? a.path) < String(b.id ?? b.path) ? -1 : 1);
// (The order before patched by at most PATCH_MOST entries (and a quarter of its rows), else sorted afresh (a binary search
// and a splice each: past that the sort is as quick).) ((CRASH, Dec 12 2026) So a memo more than JOURNAL_KEEP (patchRows'
// 4 x most at its largest) entries behind is never patched, and the journal keeps only what a memo can still read: the
// entries before every patchable memo's place are cut (trimJournal), and past JOURNAL_WEIGHT entries and files held the
// journal starts afresh (the memos sort afresh). f135b06 kept up to 20,000 entries, each holding the process or file entry
// set or let go (a process with up to 2,000 files): tens of MB in the one VM every mod of Herdr's window shares.)
const PATCH_MOST = 160, JOURNAL_KEEP = 4 * PATCH_MOST, JOURNAL_WEIGHT = HIST_TOTAL;
// (What a journal entry's history entry holds: itself, its files and its touchers.)
const weightOf = h => h === undefined || h === null ? 0 : 1 + (Array.isArray(h.files) ? h.files.length : 0) + (Array.isArray(h.who) ? h.who.length : 0);
// ((CRASH) A running process's own files' entries in the picture it was last seen in: all procEntry reads of that picture
// when the process leaves the pictures without an end. f135b06 kept the whole picture (up to ~870 KB of JSON) per space.)
function liveFiles(pr, byPath) {
  const m = new Map();
  for (const f of Array.isArray(pr?.files) ? pr.files : []) { const p = Array.isArray(f) ? f[0] : null; if (typeof p === "string" && !m.has(p)) { const e = byPath.get(p); if (e) m.set(p, e); } }
  return m;
}
// ((CRASH2) What procEntry and whoMore read of a running process (procBits, its own files), not the picture's whole entry
// (its places, trail and last30 too).)
const liveProc = pr => ({ id: pr.id, name: pr.name, count: pr.count, started: pr.started, argv: pr.argv, files: pr.files });
// (Whether two rows of ROWS have one time and one name: their order is then the comparator's own, never patched.)
function twins(rows, t) {
  for (let i = 1; i < rows.length; i++) { const a = rows[i - 1], b = rows[i]; if (t(a) === t(b) && String(a.id ?? a.path) === String(b.id ?? b.path)) return true; }
  return false;
}
// (ROWS (sorted, no twins) with the journal JR's changes from FROM on for WHICH of SPACES: the entries let go taken out, those
// set put in at their places (a native copy, a binary search and a splice each). Null when there are too many, or one would
// be a twin: sorted afresh then.)
function patchRows(rows, jr, from, which, spaces, t) {
  const most = Math.max(16, Math.min(PATCH_MOST, rows.length >> 2));
  if (jr.length - from > 4 * most) return null;
  const ids = new Set(spaces ?? []), add = new Map(), del = new Set();
  for (let i = from; i < jr.length; i++) {
    const j = jr[i];
    if (j.w !== which || !ids.has(j.id)) continue;
    if (j.old !== undefined) { if (add.has(j.old)) add.delete(j.old); else del.add(j.old); }
    if (j.neu !== undefined) add.set(j.neu, j.id);
  }
  if (del.size + add.size > most) return null;
  const rel = (a, b) => { const d = t(b) - t(a); if (d !== 0) return d; const x = String(a.id ?? a.path), y = String(b.id ?? b.path); return x < y ? -1 : x > y ? 1 : 0; };
  const place = (a, h) => { let lo = 0, hi = a.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (rel(a[mid], h) < 0) lo = mid + 1; else hi = mid; } return lo; };
  const out = rows.slice();
  for (const h of del) { let i = place(out, h); if (out[i] !== h) i = out.indexOf(h); if (i >= 0) out.splice(i, 1); }
  for (const [h, id] of add) {
    if (h.space !== id) Object.assign(h, { space: id });
    const i = place(out, h);
    if (i < out.length && rel(out[i], h) === 0) return null;
    out.splice(i, 0, h);
  }
  return out;
}
function sortRows(out, t) {
  const n = out.length, cmp = ROWS_CMP(t);
  if (n < 48 || n >= 65536) return out.sort(cmp);
  const ts = new Float64Array(n);
  let hi = -Infinity, lo = Infinity;
  for (let i = 0; i < n; i++) { const v = t(out[i]); if (!Number.isInteger(v)) return out.sort(cmp); ts[i] = v; if (v > hi) hi = v; if (v < lo) lo = v; }
  if (hi - lo >= 2 ** 36) return out.sort(cmp);
  const keys = new Float64Array(n);
  for (let i = 0; i < n; i++) keys[i] = (hi - ts[i]) * 65536 + i;
  keys.sort();
  const s = new Array(n);
  for (let i = 0; i < n; i++) s[i] = out[keys[i] % 65536];
  for (let i = 0; i < n;) {
    const v = t(s[i]);
    let j = i + 1;
    while (j < n && t(s[j]) === v) j++;
    if (j - i > 1) {
      const run = s.slice(i, j), names = new Set(run.map(h => String(h.id ?? h.path)));
      if (names.size < run.length) return out.sort(cmp);
      run.sort(cmp);
      for (let q = 0; q < run.length; q++) s[i + q] = run[q];
    }
    i = j;
  }
  return s;
}

// ((SHOW-M4) A let-go entry's key time: a process's end; a file's touch (a late touch's arrival: its entry's `t`).)
const keyTime = (w, h) => w === "procs" ? h.ended : h.t ?? h.last;

// ((CRASH2, Dec 13 2026) A background space's index, shared by every comet view's History that takes its pictures from the
// space's one poll (main.js bgLoop, polls.js): its records made once a picture (feed: ixPass and whoTimes) instead of once
// a view, each view's rows made from it (History.take's O.index). A view that took the picture fed before takes the
// feed's candidates, what changed since (as its own index would have found them); any other (its first take, a gap, its
// clear, a cap's prune) looks at every touched entry, as a full pass does. It keeps no entry (each candidate's place in
// the picture) and no heap of row-life ends (only ixLog, a shown space's, reads one).)
let SIX = 0;
export class SpaceIndex {
  constructor() { this.id = ++SIX; this.S = { ix: null, cleared: -Infinity }; this.n = undefined; this.fed = 0; this.F = null; }
  /** Picture PIC (N: its answer's number in the poll: fed once, by the first view to take it) at NOW, with LIFE and KEEP
   * (ms) and O.floor (Row life's floor); returns {seq (this index's feeds), full, cr (the candidates' records), cp (their
   * places), W}. */
  feed(pic, n, now, life, keep, o) {
    if (n !== undefined && n === this.n && this.F !== null) return this.F;
    // ((ROWLIFE-2C2, the review's finding B) Row life's floor too: a floor moved with Row life back at its value (two clicks
    // between polls) looks at every entry again, as a shown space's does (ixHead).)
    const cp = [], cand = ixPass(this.S, pic, now, life, keep, { floor: o.floor, pos: cp }), cr = new Array(cp.length);
    for (let k = 0; k < cp.length; k++) cr[k] = cand[2 * k];
    this.n = n;
    return this.F = { seq: ++this.fed, full: this.S.ix.bulk, cr, cp, W: whoTimes(pic) };
  }
  /** Feed F's candidates as take's pairs: each record and its entry in PIC. */
  pairs(F, pic) {
    const out = new Array(2 * F.cr.length);
    for (let k = 0; k < F.cr.length; k++) { const c = F.cp[k]; out[2 * k] = F.cr[k]; out[2 * k + 1] = c < 0 ? pic.outside[-1 - c] : pic.files[c]; }
    return out;
  }
  /** Every touched entry of PIC with its record, in the picture's order (a full pass's candidates). */
  all(pic) {
    const recs = this.S.ix.recs, out = [];
    for (const list of [pic.files ?? [], pic.outside ?? []]) for (let i = 0, n = list.length; i < n; i++) {
      const e = list[i];
      if (!e || typeof e.path !== "string") continue;
      const r = recs.get(e.path);
      if (r === undefined) continue;
      const L = e.last, last = typeof L === "number" && L - L === 0 ? L : typeof e.gone === "number" ? e.gone : null;
      if (last !== null && !(e.folder && e.folded) && Boolean(e.did || e.gone || e.sensitive || (Array.isArray(e.who) && e.who.length))) out.push(r, e);
    }
    return out;
  }
  /** The picture's entries by path for filesAt (the records', read from PIC). */
  byPath(pic) { return recsIndex(this.S.ix.recs, pic); }
}

/** A comet view's history: by space id, its processes and files below the line. */
export class History {
  constructor() { this.by = new Map(); this.rev = 0; this.jr = []; this.jw = 0; }
  // ((SPEED-3) Every process or file entry set below the line or let go, in order ({id: its space, w: procs | files, old,
  // neu}), so rows() patches the order it gave last instead of sorting every entry again; a new journal (jr) when a
  // whole space is cleared or dropped, or it grows long: the next rows() sort afresh.) ((CRASH) Trimmed to what a memo
  // can still read, and weighed (jw: entries and files held), as JOURNAL_KEEP says.)
  jot(id, w, old, neu) {
    this.jr.push({ id, w, old, neu });
    this.jw += weightOf(old) + weightOf(neu);
    if (this.jr.length > 2 * JOURNAL_KEEP || this.jw > JOURNAL_WEIGHT) this.trimJournal();
  }
  jotAll() { this.jr = []; this.jw = 0; if (this.memo) for (const m of this.memo.values()) m.jr = null; }
  // ((CRASH) The entries no memo can read cut, in place (the journal is the same array, each memo's place moved with it):
  // those before the place of every memo still within JOURNAL_KEEP of the end, all of them when none is; a memo farther
  // behind lets go of the journal (it sorts afresh, as patchRows would have said anyway).)
  trimJournal() {
    const J = this.jr, M = this.memo, far = J.length - JOURNAL_KEEP;
    let cut = J.length;
    if (M) for (const m of M.values()) if (m.jr === J) { if (m.jpos < far) m.jr = null; else if (m.jpos < cut) cut = m.jpos; }
    if (cut > 0) {
      J.splice(0, cut);
      if (M) for (const m of M.values()) if (m.jr === J) m.jpos -= cut;
      let w = 0;
      for (const j of J) w += weightOf(j.old) + weightOf(j.neu);
      this.jw = w;
    }
    if (this.jw > JOURNAL_WEIGHT) this.jotAll();
  }
  space(id) { let S = this.by.get(id); if (!S) this.by.set(id, S = newSpace()); return S; }
  /** Picture PIC of space SPACE at NOW (ms). O: keep (s, the History setting; 0: nothing kept), life (s, Row life),
   * color(id) (a process's colour), skip(pr) (not a process to keep), alive(path) (on the tree now: the shown space's
   * layout). ((ALERT-2Cb, the owner: "It does not have to wait for me to view") No alerts: an alert's file moves below
   * the line and goes at the History setting, the caps and the 🧹 as any other, seen or not.) Whether anything below the
   * line changed. */
  take(space, pic, now, o = {}) {
    if (space == null || !pic) return false;
    const keep = Math.max(0, Number(o.keep ?? HISTORY_DEFAULT)) * 1000, life = rowLifeOf(o.life) * 1000, S = this.space(space);
    const shown = o.shown instanceof Set ? o.shown : Array.isArray(o.shown) ? new Set(o.shown) : null, polled = o.polled instanceof Set ? o.polled : Array.isArray(o.polled) ? new Set(o.polled) : null;
    S.took = now;
    if (!keep) { const had = S.procs.size + S.files.size; if (had) this.jotAll(); S.procs.clear(); S.files.clear(); S.live.clear(); S.by = null; S.ix = null; S.six = null; S.who = null; S.xs = null; S.loF = S.loP = Infinity; lostReset(S); S.ends = null; if (had) this.rev++; this.forget(now, keep, shown, polled); return had > 0; }
    let changed = false, cand, byPath, W;
    // ((CRASH2) A background space's picture from the space's one poll (main.js bgLoop): its index shared by every view
    // that takes the picture (O.index, fed once an answer, O.n), this view's own let go; the feed's candidates when this
    // view took the picture fed before, with no clear or cap's prune since (S.xs), else every touched entry.)
    const X = o.index instanceof SpaceIndex && !o.log && !o.alive ? o.index : null;
    if (X !== null) {
      const F = X.feed(pic, o.n, now, life, keep, o), was = S.xs;
      cand = F.full || (was !== null && was.id === X.id && was.seq === F.seq - 1 && was.cleared === S.cleared) ? X.pairs(F, pic) : X.all(pic);
      byPath = X.byPath(pic); W = F.W;
      // ((MERGE-2M, SHOW-M6's merge note 1) The shared index kept on S, so stillIn finds this space's records (S.six).)
      S.ix = null; S.six = X; S.who = null; S.xs = { id: X.id, seq: F.seq, cleared: S.cleared };
    } else {
      S.xs = null;
      // ((SPEED-2b) The picture's entries first, against their records (ixPass): which to look at again; the records are
      // the paths index the processes' files read (the newest entry of a path, as indexOf's).)
      // ((SPEED-2b) From the visible set's log when it can say (ixLog), else from the picture itself (ixPass).)
      cand = ixLog(S, now, life, keep, o);
      if (cand !== null) byPath = logIndex(o.log);
      else { cand = ixPass(S, pic, now, life, keep, o); byPath = recsIndex(S.ix.recs, pic); }
      // ((MD) Each process's files from every entry's `who`, kept along the log (whoIndex): an ended process counts every
      // file it touched, not the engine's newest 50 (its own `files`).) ((CRASH2) With no log (a background space), made
      // for this take alone (whoTimes).)
      W = o.log ? whoIndex(S, pic, o.log) : whoTimes(pic);
      if (!o.log) S.who = null;
    }
    // ((CRASH2) A shared index keeps no heap of row-life ends: only ixLog reads it.)
    // ((SHOW-M2) The processes' ends seen in this take, for stillIn (S.ends).)
    const ix = X !== null ? X.S.ix : S.ix, heap = X === null, seen = new Set(), ends = S.ends = new Map();
    // ((ROWLIFE-2C2, the review's findings C and E) The rule now and Row life's changes (O.steps: rowlife.js stepsOf): an
    // ended process's files by the rule at its end (ruleAt), a file's move at its real death (endOf).)
    // ((MOD-2C3, REV-ROWLIFE2 finding 3) Its changes read once a take, and only when an entry needs the rule at a moment
    // (O.steps: a list, or main.js's reader).)
    let steps;
    const R = { rowlife: life / 1000, floor: o.floor, get steps() { return (steps ??= typeof o.steps === "function" ? o.steps() : o.steps); } };
    for (const pr of Array.isArray(pic.procs) ? pic.procs : []) {
      if (!pr || typeof pr.id !== "string") continue;
      // ((SHOW-M5) Each ended process's end in this picture: a let-go key is kept while its process is still here (stillIn).)
      if (!pr.running && Number.isFinite(realEnd(pr))) ends.set(pr.id, realEnd(pr));
      if (pr.name != null && (S.names.has(pr.id) || touchedProc(pr))) S.names.set(pr.id, String(pr.name));
      if (!touchedProc(pr) || o.skip?.(pr)) continue;
      seen.add(pr.id);
      if (pr.running) { S.live.set(pr.id, { pr: liveProc(pr), ix: liveFiles(pr, byPath), seen: now }); continue; }
      S.live.delete(pr.id);
      const end = Number.isFinite(realEnd(pr)) ? realEnd(pr) : now, was = S.procs.get(pr.id), n = whoCount(W, pr);
      // ((SHOW-M2) One a cap let go at this end stays let go.)
      if (end <= S.cleared || now - end >= keep || (was && was.ended === end && was.n === n) || wentAt(S, "procs", pr.id, end)) continue;
      const E = ruleAt(end, R), h = whoMore(procEntry(pr, end, byPath, E.life, o.color, E.floor), W, pr, end, E.life, E.floor);
      h.n = n;
      this.jot(space, "procs", was, h);
      S.procs.set(pr.id, h);
      if (end < S.loP) S.loP = end;
      changed = true;
    }
    // (A running one gone from the picture without an end: ended when it was last seen, its files as then.)
    for (const [id, s] of S.live) if (!seen.has(id)) {
      S.live.delete(id);
      if (s.seen > S.cleared && now - s.seen < keep) { const E = ruleAt(s.seen, R), h = whoMore(procEntry(s.pr, s.seen, s.ix, E.life, o.color, E.floor), W, s.pr, s.seen, E.life, E.floor); this.jot(space, "procs", S.procs.get(id), h); S.procs.set(id, h); if (s.seen < S.loP) S.loP = s.seen; changed = true; }
    }
    // (The entries looked at again, in the picture's order: each by the rule every take had for every entry.)
    for (let c = 0; c < cand.length; c += 2) {
      const r = cand[c], e = cand[c + 1], p = r.p, last = lastIn(e);
      const moved = endOf(last, R), was = S.files.get(p);
      r.moved = moved; r.pend = moved > now;
      if (r.pend && !ix.bulk && heap) heapPush(ix, moved, r);
      const alv = !r.pend && Boolean(o.alive?.(p));
      if (alv !== r.alv) { r.alv = alv; if (alv) ix.alv.add(r); else ix.alv.delete(r); }
      if (moved > now || alv) { if (was) { this.jot(space, "files", was, undefined); S.files.delete(p); changed = true; } continue; }
      // ((SHOW-M2) One a cap let go at this touch stays let go. ((SHOW-M4) By its touch, which Row life doesn't move.))
      if (moved <= S.cleared || now - moved >= keep || (was && (was.t ?? was.last) === last) || wentAt(S, "files", p, last)) continue;
      // ((SHOW-M2, part ENG-LAG) A late touch (changes.js: its entry's `last` its arrival, `real` its own time) moves below
      // the line its Row life after its arrival and keeps its real time there (t: the arrival, for the look above).)
      const real = typeof e.real === "number" && e.real - e.real === 0 ? e.real : last;
      const eR = real !== last ? realOf(e) : e, h = fileEntry(eR, real, moved, o.color, id => S.names.get(id) ?? null);
      if (real !== last) h.t = last;
      // ((ALERT-2Cd, the lead's call: History's triangle belongs to the alert touch itself) The triangle only while the touch
      // that alerted (lens.js alarmAt: cat's read, not a later ls -la or prompt stat) is inside History's window as any row
      // is: moved below the line after the 🧹 (S.cleared), younger than the History setting (TM, its move, kept in S.tri:
      // prune takes the triangle off once it's older), and not let go by a cap since (a key of this path at its time or
      // later).)
      if (h.sens) {
        // (By the entry's own times, as its row's move and its key: a late touch's arrival.)
        const ta = alarmAt(e), tm = ta > -Infinity ? endOf(ta, R) : -Infinity, g = S.gone.files.get(p) ?? S.held.files.get(p);
        if (tm > S.cleared && now - tm < keep && !(g >= ta)) { S.tri.set(p, tm); if (tm < S.tmLo) S.tmLo = tm; } else h.sens = false;
      }
      this.jot(space, "files", was, h);
      fileSet(S, p, h);
      changed = true;
    }
    // ((SPEED-2b) A look at every entry makes the heap of row-life ends once, at its end (Floyd's).)
    if (ix.bulk && heap) {
      const K = [], V = [];
      for (const r of ix.recs.values()) if (r.ok && r.pend) { K.push(r.moved); V.push(r); }
      ix.hk = K; ix.hv = V; ix.bulk = false;
      for (let i = (K.length >> 1) - 1; i >= 0; i--) heapDown(ix, i);
    }
    if (this.prune(now, keep, shown)) changed = true;
    this.forget(now, keep, shown, polled);
    if (S.names.size > (S.namesMost ?? NAMES_MOST)) { pruneNames(S, pic); S.namesMost = Math.max(NAMES_MOST, 2 * S.names.size); }
    if (changed) { S.by = null; this.rev++; }
    return changed;
  }
  /** Everything older than KEEP ms dropped, then the caps (the oldest first). Whether anything went. ((SPEED-2b) A space's
   * processes and files looked through only when the oldest of them (loP, loF: never later than it) can have aged out.)
   * ((SHOW-M2) What a cap lets go is counted by its key and never taken back (letGo, GONE).) */
  prune(now, keep, shown = null) {
    let gone = false, total = 0;
    for (const [sid, S] of this.by) {
      // ((SHOW-M2) The let-go keys past the History setting forgotten.)
      lostAge(S, now, keep);
      if (now - S.loP >= keep) {
        let lo = Infinity;
        for (const [id, h] of S.procs) { if (now - h.ended >= keep) { this.jot(sid, "procs", h, undefined); S.procs.delete(id); gone = true; } else if (h.ended < lo) lo = h.ended; }
        S.loP = lo;
      }
      if (now - S.loF >= keep) {
        let lo = Infinity;
        for (const [p, h] of S.files) { if (now - h.moved >= keep) { this.jot(sid, "files", h, undefined); S.files.delete(p); gone = true; } else if (h.moved < lo) lo = h.moved; }
        S.loF = lo;
      }
      // ((ALERT-2Cd) A history file whose alert touch has aged out (its move older than the History setting) loses its
      // triangle while its row stays for its newer touch; a row gone or made since without one is let go of here.)
      if (now - S.tmLo >= keep) {
        let lo = Infinity;
        for (const [p, tm] of S.tri) {
          const h = S.files.get(p);
          if (!h?.sens) { S.tri.delete(p); continue; }
          if (now - tm >= keep) { const h2 = { ...h, sens: false }; this.jot(sid, "files", h, h2); S.files.set(p, h2); S.tri.delete(p); gone = true; } else if (tm < lo) lo = tm;
        }
        S.tmLo = lo;
      }
      for (const [m, cap, t, w] of [[S.procs, HIST_PROCS, h => h.ended, "procs"], [S.files, HIST_FILES, h => h.moved, "files"]]) if (m.size > cap) {
        // ((SHOW-M2) Each counted once by its key (letGo) and never taken back: no look at every entry again after it (SPEED-2b
        // had one, as every take had looked at every entry and taken the let-go ones back while there was room).)
        for (const [k, h] of [...m].sort((a, b) => t(a[1]) - t(b[1])).slice(0, m.size - cap)) { this.jot(sid, w, h, undefined); m.delete(k); letGo(S, w, k, keyTime(w, h)); }
        gone = true;
      }
      for (const h of S.procs.values()) total += pathsOf(h);
      total += S.files.size;
    }
    if (total > HIST_TOTAL) {
      // ((SHOW-M5, crash-fix3's structure: CRASH2, the lead's call on the crash-fix2 review's L9) Past the view's paths in all,
      // the background spaces' entries go first (the spaces the view shows, SHOWN, last), and each space keeps its own share:
      // the one holding the most loses its oldest first. Each let-go entry counted per space by its key (letGo, keyTime).)
      const per = [];
      for (const [sid, S] of this.by) {
        const list = [];
        for (const [k, h] of S.procs) list.push([h.ended, S.procs, k, pathsOf(h), "procs", h]);
        for (const [k, h] of S.files) list.push([h.moved, S.files, k, 1, "files", h]);
        if (!list.length) continue;
        list.sort((a, b) => a[0] - b[0]);
        let n = 0;
        for (const x of list) n += x[3];
        per.push({ sid, S, list, i: 0, n, shown: Boolean(shown?.has?.(sid)) });
      }
      while (total > HIST_TOTAL) {
        let q = null;
        for (const x of per) if (x.i < x.list.length && (q === null || (x.shown !== q.shown ? !x.shown : x.n > q.n))) q = x;
        if (q === null) break;
        const [, m, k, n, w, h] = q.list[q.i++];
        this.jot(q.sid, w, h, undefined); m.delete(k); total -= n; q.n -= n; letGo(q.S, w, k, keyTime(w, h));
      }
      gone = true;
    }
    if (gone) for (const S of this.by.values()) S.by = null;
    return gone;
  }
  /** ((MOD-2C3d, REV-MOD-2C3c finding 4) The spaces neither SHOWN nor POLLED (the view's background polls; both given,
   * else none) whose state is spent let go: nothing of theirs below the line, and not taken
   * (or cleared) for KEEP ms (the History setting) and GONE_PAST. Kept, each space ever taken held a state for the
   * window's life: one closed while shown its whole index (his: 4,139 records, 1.36 MB of node heap). ((MOD-2C3e,
   * REV-MOD-2C3d finding 2) In two steps. At KEEP and GONE_PAST its index goes (S.ix, S.six, S.who, S.xs, S.ends, S.by),
   * the heavy part: lostAge keeps the let-go keys while a space has none, and its next take builds one afresh. The rest,
   * its 🧹 time (cleared) and let-go keys among it, goes at HISTORY_MOST (the longest step, 30 min) and GONE_PAST, or at
   * KEEP's when the setting is longer (the first test): everything it holds is then older than anything a take keeps
   * under any setting up to that. Let go at KEEP's (ef22bc0b), History raised, or turned off and on again, took back what
   * the 🧹 had cleared, and the entries the caps had let go.) Whether any state went. */
  forget(now, keep, shown, polled) {
    if (!shown || !polled) return false;
    let gone = false;
    for (const [sid, S] of this.by) {
      const age = now - S.took;
      if (shown.has(sid) || polled.has(sid) || S.procs.size || S.files.size || age < keep + GONE_PAST) continue;
      if (age >= HISTORY_MOST + GONE_PAST) { this.by.delete(sid); gone = true; }
      else { S.ix = null; S.six = null; S.who = null; S.xs = null; S.ends = null; S.by = null; }
    }
    if (gone) { this.rev++; this.jotAll(); }
    return gone;
  }
  /** History processes of SPACES (ids), newest first ({...entry, space}). */
  procs(spaces) { return this.rows(spaces, "procs", h => h.ended); }
  /** History files of SPACES, newest touch first ({...entry, space}). */
  files(spaces) { return this.rows(spaces, "files", h => h.last); }
  rows(spaces, which, t) {
    // ((SPEED-3) The same answer while nothing below the lines changed (rev) for the same spaces: its sort isn't redone for
    // each reader of a picture (the files stage's describe, the commit's, the ticking ages, the 🧹's look); after a change,
    // the answer before patched by the journal (jr: what was set and let go since), a new array (readers keep copies by it).)
    const key = `${which}\u0000${(spaces ?? []).join("\u0001")}`, M = this.memo ??= new Map(), m = M.get(key);
    if (m !== undefined && m.rev === this.rev) return m.out;
    let sorted = m !== undefined && m.jr === this.jr && m.ok ? patchRows(m.out, this.jr, m.jpos, which, spaces, t) : null, ok = true;
    if (sorted === null) {
      const out = [];
      for (const id of spaces ?? []) { const S = this.by.get(id); if (S) for (const h of S[which].values()) out.push(h.space === id ? h : Object.assign(h, { space: id })); }
      sorted = sortRows(out, t);
      ok = !twins(sorted, t);
    }
    if (M.size >= 16 && m === undefined) M.clear();
    M.set(key, { rev: this.rev, out: sorted, jr: this.jr, jpos: this.jr.length, ok });
    // ((CRASH) What every memo has read, cut.)
    if (this.jr.length > 64) this.trimJournal();
    return sorted;
  }
  /** ((SHOW-M, show-contract.md §5) How many WHICH ("procs" | "files") History's caps let go in space SPACE since its
   * history was last cleared: the one reader of the drop counts (main.js histDropped sums the view's spaces). */
  droppedOf(space, which) { return this.by.get(space)?.lost?.[which] ?? 0; }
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
      if (!S.by) {
        S.by = new Map();
        const add = (p, id) => { const l = S.by.get(p); if (l) l.push(id); else S.by.set(p, [id]); };
        for (const h of S.procs.values()) for (const f of h.files) add(f.path, h.id);
      }
      out.push(...(S.by.get(path) ?? []));
    }
    return out;
  }
  /** The 🧹: SPACES' history forgotten at NOW (what moved before it never comes back). */
  clear(spaces, now) {
    let had = 0;
    this.jotAll();
    for (const s of spaces ?? []) { const S = this.space(s); had += S.procs.size + S.files.size + S.lost.procs + S.lost.files; S.procs.clear(); S.files.clear(); S.by = null; S.cleared = now; S.took = now; lostReset(S); }
    this.rev++;
    return had > 0;
  }
  /** ((CRASH2) The view's copy closed (its history stays for the copy after it, as after a layout switch): what only an
   * open copy's own pictures use let go: each space's who index along that copy's visible-set log and its records' links
   * to that visible set (the next copy's is another one: both made again from its first picture). */
  rest() { for (const S of this.by.values()) { S.who = null; if (S.ix) { S.ix.lid = null; for (const r of S.ix.recs.values()) r.t = null; } S.six = null; } }
  /** ((MOD-2C1, REV-MOD-2C finding 2) Space ID no longer polled by this view (main.js bgSync; rest() for them all): the
   * shared index its pictures came through let go (S.six: a record a path, ~1.35 MB on a busy space in node, kept for the
   * History's life before). Its let-go keys stay as they are (lostAge) until a take brings an index again. */
  unshare(id) { const S = this.by.get(id); if (S) S.six = null; }
  /** Space SPACE dropped (taken out of the view), or every space (the view closed). */
  drop(space) { if (this.by.delete(space)) { this.rev++; this.jotAll(); } }
  dropAll() { if (this.by.size) { this.rev++; this.jotAll(); } this.by.clear(); }
}

// ---- words for the hint bar

// ((MOD-2C4e, the review of MOD-2C4d's issue 6) A read of the details alone (a stat: its kind's `details`) "read the details
// of", as the tree's folder words say "its details read".)
const KIND_VERB = { read: "read", write: "wrote", new: "made", gone: "deleted", moved: "moved", details: "read the details of" };
const base = p => { const s = String(p ?? ""); const t = s.endsWith("/") ? s.slice(0, -1) : s; return t.slice(t.lastIndexOf("/") + 1) || s; };
// One verb for kinds KS ([{k}]): one kind's own, else "touched".
// ((MOD-2C4d, the review's issue 11) A move's old name's ✕ (its kind's `moved`) is "moved", said "moved … away".)
const verbOf = ks => { const set = new Set(ks.map(x => x.moved ? "moved" : x.details ? "details" : x.k)); return set.size === 1 ? KIND_VERB[[...set][0]] ?? "touched" : "touched"; };
const away = verb => verb === "moved" ? " away" : "";
/** A process entry's words: H {name, files, more, ended | live}, NOW, LIFE (s): "rg read main.c and util.c 42 s ago";
 * live: "cargo, live, touched 870 files in its last 10 s (newest x.d)". SHOWN: how a name is written. */
export function procWords(h, now, life, shown = s => s) {
  // ((MOD-2C4) Its binary after its name when the engine names it (words.js binWords: H.bin).)
  const name = shown(h.name) + (h.count > 1 ? ` \u00d7${num(h.count)}` : "") + (typeof h.bin === "string" && h.bin ? ` \u00b7 ${h.bin}` : ""), n = h.files.length + (h.more ?? 0);
  if (!n) return h.live ? `${name}, live: no files in its last ${life} s` : `${name}: no files at its end, ${agoOf(now - h.ended)}`;
  const names = h.files.map(f => shown(base(f.path)));
  const list = n === 1 ? names[0] : n === 2 ? `${names[0]} and ${names[1]}` : `${names[0]}, ${names[1]} and ${num(n - 2)} more`;
  const verb = verbOf(h.files.flatMap(f => f.kinds));
  // ((MOD-2C4) Folders among them: "files and folders".)
  if (h.live) return `${name}, live, ${verb} ${n === 1 ? list : `${num(n)} ${h.files.some(f => f.dir) ? "files and folders" : "files"}`}${away(verb)} in its last ${life} s${n > 1 ? ` (newest ${names[0]})` : ""}`;
  return `${name} ${verb} ${list}${away(verb)} ${agoOf(now - h.ended)}`;
}
/** A file's words from who touched it (WHO [{name, k, at}], oldest first): "kiro wrote util.c 1 min ago; rg read it 42 s
 * ago"; NAME: the file's path. */
export function fileWords(path, who, now, shown = s => s) {
  const by = new Map();
  // ((SHOW-M7, the review of SHOW-M6, finding 3) Each kind the program did (its kinds' times, t, where the row has them):
  // rm's delete-only row "deleted", Kiro's read then edit "touched".)
  for (const w of who ?? []) { const k = w.name ?? w.id; const x = by.get(k) ?? { name: k, ks: [], at: -Infinity }; const t = w.t && typeof w.t === "object" ? Object.keys(w.t).filter(q => KIND_VERB[q] && Number.isFinite(Number(w.t[q]))) : [];
    // ((MOD-2C4d, issue 11) A move's mark (w.moved): the name moved away by it.)
    if (w.moved) x.ks.push({ k: "moved" }); else if (t.length) for (const q of t) x.ks.push(q === "read" && w.details ? { k: q, details: true } : { k: q }); else x.ks.push({ k: w.k }); if ((w.at ?? -Infinity) > x.at) x.at = w.at ?? -Infinity; by.set(k, x); }
  const list = [...by.values()].sort((a, b) => a.at - b.at);
  if (!list.length) return shown(path);
  return list.map((x, i) => { const v = verbOf(x.ks); return `${shown(x.name)} ${v} ${i ? "it" : shown(base(path))}${away(v)}${Number.isFinite(x.at) ? ` ${agoOf(now - x.at)}` : ""}`; }).join("; ");
}
