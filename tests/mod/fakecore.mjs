// A fake comet-core for the stub's exec: it answers the commands of
// contract.md, in its JSON, and refuses anything else the way the real one
// does (an error line with code bad_args, exit code 1), so a call the mod
// makes that the engine wouldn't take fails here too.
//   next --space ID [--after SEQ [--run RUN]] [--wait SECONDS] [--unfold PATH]...
//        a picture newer than SEQ (waits for one, up to the wait: 20 s unless
//        given, then the current one, made then), the folded folders named by
//        --unfold listed with their files instead (`inside[PATH]`, else as many
//        untouched files as the folded entry counts); the engine keeps nothing
//        of them between calls. `errors.next` = {code, message, help, delay}:
//        that error instead (after DELAY ms: io comes after the wait, as the
//        engine's does), in the engine's words (ENGINE_WORDS). (M3, E6's run id) `run`: the run every picture
//        carries (serve's start; a test changes it for a serve started again; null, the default: an engine
//        before E6, its pictures with none), a --run that isn't the newest picture's answered as if no --after
//        (the newest at once); `noRun`: an engine before E6 (it refuses --run as any unknown option).
//        Each picture says space.open (the space opened by open, until close) and space.depth (how
//        many folders deep its deepest file is, counted from the space's folder: `depth[ID]` when a
//        test sets it, null for a home or / space; else worked out from the picture and `inside`).
//   next ... --changes                               ((MD) E10, changes-protocol.md and e10-notes.md "The JSON") each
//        picture built once per seq per series (space, run, --unfold list: changesKey), every entry with `v` (the seq
//        of the series' first picture with that sent form); with --after SEQ of the run (--run; an engine with no runs:
//        none) SEQ built in the window (CHANGES_WINDOW_MS, CHANGES_PICTURES): kind "changes" ({set, gone} for files and
//        outside, files_n, outside_n, digest); else the whole picture with v. `changes`: true (the default), "refuse"
//        (an engine before E10: it refuses --changes as any unknown option), "ignore" (one that takes it and answers as
//        without it: no v) or "whole" (whole pictures with v only); `changesBad`: a seq whose changes answer is spoilt
//        (the digest a step off), to check the fall back (true: every one). ((SHOW-M, changes-protocol.md "Processes as
//        changes") procs too: a series' picture sends them by started then id, each with v (kept while its form without
//        places, skipped and last30 is the one before and its last30 the one before moved by the whole seconds between
//        the two pictures' `at`); a changes answer's procs are {set (newer v, or places since), gone (ids)}, with procs_n,
//        and the digest has the procs' `p:id\0v` parts; an id twice is no base; the smaller rule counts the three lists.)
//   open [--space ID] | close --space ID             the open monitors (contract.md ~17:05): every
//        answer {kind: "open", spaces: [{id, name, since, unseen}]} after the change; without serve
//        (no_engine) none of them; `noOpen`: a comet-core before them (it refuses them as any unknown
//        command).
//   seen --space ID                                  the owner looked
//   track --space mac [--terminal T on|off]          (FTop, contract.md E7) the terminals Whole Mac records:
//        {kind: "track", space: "mac", terminals: [T...]} after the change; `noTrack`: an engine before it.
//        ((FP) Its refusals as E7c's engine words them: half a change (a terminal without on|off, or on|off without
//        one) and a terminal that isn't an address (1 to 256 of letters, digits and . _ : -) bad_args, a 65th bad_args,
//        `noMac`: no Whole Mac here (one of Herdr's own spaces has the id mac: no_space, nothing changed); `trackWhy`:
//        every answer's why as E7d's engine gives it (null, the default, or a sentence such as a save that failed,
//        status's track_why; undefined: none, as E7c's engine). `noTrack` refuses `open --space mac` too (no_space: it
//        knows no space mac).)
//        The space `mac` ("Whole Mac") is one open and close take as any space Herdr has.
//        ((FW) `next --space mac` answers Whole Mac's own pictures, as E7's engine makes them: folder /, every
//        path relative to / (Users/owner/.npm/x), /'s top level listed with every folder folded (MAC_TOP, why
//        home), no outside, and only what the tracked terminals' processes did: `macDid(T, {procs, files,
//        alerts})` records it while T is tracked (dropped else, as the engine drops an untracked program's
//        events) and makes a newer picture; what was recorded stays after `off` (the record, until close).
//        With no terminal tracked it has no procs. `noTrack`: no Whole Mac at all (no_space, as before E7).)
//   always [ID on|off]                               the spaces watched all the time
//   settings | settings trail N | settings kind KIND on|off
//        | settings trail-style lines|dots | box-life SECONDS|never | places fixed|packed | rank busiest|recent
//        | grid-motion on|off   (the comets pass: the answer carries all five; `noView`: an engine before them)
//        | settings show KEY on|off   ((SHOW-M, show-contract.md §2) the six engine switches, SHOW_KEYS: every answer
//        carries `show` (core.settings.show, each true or false) and `show_why` (core.showWhy, each null or a sentence:
//        SHOW_WHY_LINUX for others on Linux); a key that isn't one or a word that isn't on|off refused in the engine's
//        words (SHOW_WORDS), nothing changed. Every picture and changes answer carries `show` (the picture's own when a
//        test gives one, else the core's as it is when it's sent) and `held` (the picture's own, else zeros).)
//   ls PATH                                          ((T2) E8's one level of a folder: {kind: "ls", path, entries: [{name,
//        dir}], more, why}: `dirs[PATH]` (a test's; none: an empty folder), at most 2,000 entries (`more` the rest), `lsWhy[PATH]`
//        a refusal's words (a protected folder: no entries); `noLs`: an engine before E8 (it refuses ls as any unknown command).
//        Every ls asked is in `lsCalls`. ((T2b) `ls PATH [--space ID]`, as E8's engine: an unknown ID no_space; a folder in
//        one of macOS's protected ones (under `home`: Desktop, Documents, Downloads, Pictures, Movies, Music, Library,
//        .Trash; another user's home; /Volumes) refused with LS_PROTECTED unless --space names a space whose folder
//        (`folders[ID]`, a test's) is inside that protected folder; every --space asked is in `lsSpaces`.)
//        ((T2) Each picture's space carries `home` and `tmp` (E8: absolute folders) unless
//        the picture has them or a test sets `home`/`tmp` to null: an engine before E8.)
//        ((R2F-c) Every picture as E9 sends it (e9Picture): a folded folder's entry the folder's own state only (`listed`:
//        those listed themselves), at most TOUCHED touched entries (files_left, outside_left); `e8`: an engine before E9.)
//   doctor | version
// MODE: "ok"; "no_engine" (serve isn't running: next and seen fail with
// no_engine, the rest work: they edit files); "missing" (no comet-core:
// exec can't start it, Herdr's words); "unrunnable" (it's there but can't be
// run: Permission denied); "garbled" (it prints no JSON). `old`: a comet-core
// built before --unfold (it refuses the option, as any unknown one).
// `sleep[CMD]` = ms: a slow comet-core, doing nothing for that long first; past
// the exec's timeout Herdr stops it (the stub's exec), and it then does nothing.
import { hostError } from "./stub.mjs";

export const KINDS = [
  { kind: "close", name: "exact changes", on: false, installed: true, rate: null, cost: "about 14% of one core" },
  { kind: "write", name: "every write", on: false, installed: false, rate: null, cost: "about 10% of one core" },
  { kind: "readdir", name: "folder listings", on: false, installed: false, rate: null, cost: "a little" },
  { kind: "stat", name: "file details", on: false, installed: false, rate: null, cost: "a great many events" },
];

// ((SHOW-M, show-contract.md §2) The engine's Show switches in its answers' order (settings.rs SHOW_KEYS at show-engine
// f912a6c), its words for a bad key or value, Linux's note for Other accounts' programs, and a picture's held-back counts
// when it gives none.)
// ((MOD-2C4c) And devices, last (engine-2c1 3c39cc2 settings.rs SHOW_KEYS).)
// ((MERGE-2M2c1) No values: engine-2c1's six (settings.rs SHOW_KEYS, SHOW_HOLDS at ENG-2C6 on), its refusal in its words.)
export const SHOW_KEYS = ["library", "repeats", "backups", "shells", "others", "devices"];
export const SHOW_WORDS = {
  key: k => `Show's switches are library, repeats, backups, shells, others and devices, not ${k}`,
  on: v => `a Show switch is on or off, not ${v}`,
};
export const SHOW_WHY_LINUX = "Linux's watcher leaves other accounts out in the kernel; seeing them needs its wide mode, which comes with the Linux port";
export const showOff = () => Object.fromEntries(SHOW_KEYS.map(k => [k, false]));
// ((MERGE-2M2c1, ENG-2C6's item 4) Five held keys: the folders opened while Watch › File details is off, last.)
export const HELD_NONE = () => ({ others: 0, backups: 0, idle: 0, devices: 0, details: 0 });
// ((MERGE-2M2c1, ENG-2C6's item 5) Every settings answer's `not_watched`: engine-2c1's doctor.rs NOT_WATCHED, in its order
// (core.notWatched: a test's own list, or null for an answer without one).)
export const NOT_WATCHED_ITEMS = ["a file's times set (touch on a file that's there: utimensat)", "a link's target read (readlink)", "a check that a file can be read or run (access)",
  "a folder entered (cd)", "a lookup of a path that isn't there", "the shell's search through PATH", "what the shell typed and how it read it (alias, function, builtin: its hook comes in round 3)",
  "pipes and sockets made without a path", "connections", "signals", "exit codes", "a program's environment", "what programs print", "a file's extended attributes, flags or ACL changed (xattr, chflags, chmod +a)"];

// The engine's own words for next's errors (comet-core's serve.rs at 2ef559a).
export const ENGINE_WORDS = {
  listing: { code: "io", message: "comet is still listing the space's folder", help: "ask again in a moment" },
  herdr: { code: "io", message: "comet-core hasn't read Herdr's spaces yet", help: "is Herdr running? `comet-core doctor` says what's missing" },
  other_machine: { code: "other_machine", message: "this space is on another machine: comet watches this machine only" },
  running: { code: "running", message: "another comet-core serve reads the watcher's pipes", help: "one serve at a time: stop the other one first" },
};

// ((FW) Whole Mac's listing of / as E7's engine makes it (listing.rs: the home folder or / lists one level, every folder
// folded and not counted, `why` home): made-up but Mac-like.)
export const MAC_TOP = ["Applications", "Library", "System", "Users", "bin", "opt", "private", "sbin", "usr"]
  .map(path => ({ path, folder: true, folded: true, why: ["home"], score: 0 }));
const depthOf = p => String(p ?? "").split("/").filter(Boolean).length;
const parentOf = p => { const s = String(p), i = s.lastIndexOf("/"); return i < 0 ? "" : s.slice(0, i); };

// ((T2b) E8's ls.rs words for a protected folder, and the protected folder P is in (null: none), as a Mac has them.)
export const LS_PROTECTED = "one of macOS's protected folders (Desktop, Documents, Downloads, Pictures, Movies, Music, Library, the Trash, another user's home, another volume) or in one: comet lists it only for a space whose folder is inside it";
export function protectedOf(P, home) {
  for (const d of ["Desktop", "Documents", "Downloads", "Pictures", "Movies", "Music", "Library", ".Trash"]) { const g = `${home}/${d}`; if (P === g || P.startsWith(`${g}/`)) return g; }
  const m = /^\/(Users|Volumes)\/[^/]+/.exec(P);
  if (m && m[0] !== home && !home.startsWith(`${m[0]}/`)) return m[0];
  return null;
}

// ((R2F-c) E9's picture rules (e9-notes.md, comet-core picture.rs at engine-e9) with E9b's (the lead, Dec 12 ~00:15,
// e9b-briefing.md): a folded folder's entry is the folder's own state only, and a picture sends at most TOUCHED touched
// entries, `files` and `outside` together, none touched over WINDOW_MS before its `at` (the longest History, 30 min, plus
// the longest Row life, 5 min) but the always-sent ones (sensitive, alerted, each circle's newest); `files_left` and
// `outside_left` count only those the cap left out.)
export const TOUCHED = 4000, WINDOW_MS = 35 * 60 * 1000;
// ((MD, E10) How far back a changes answer goes: the series' pictures built in the last minute, the newest 600.)
export const CHANGES_WINDOW_MS = 60 * 1000, CHANGES_PICTURES = 600;
// ((SHOW-M8, changes-protocol.md's last section) The badge's line (serve.rs LAG_SHOWN_MS; the mod has none of its own),
// how long the lag stays over it before lag_s counts (LAG_RISE), and the soonest a waiting caller is answered for the lag
// after its ask (LAG_TICK).)
export const LAG_LINE_MS = 2000, LAG_RISE_MS = 200, LAG_TICK_MS = 500;
// ((MD) The contract's digest, worked out apart from the mod's changes.js: FNV-1a 32 over the UTF-16 code units of
// `L:path\0v`, XORed over every entry (L "f" files, "o" outside), 8 hex digits.)
export function fnv1a(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
// ((SHOW-M, changes-protocol.md "Processes as changes") And every proc of PROCS: FNV-1a 32 over `p:id\0v`.)
export function digestOf(files, outside, procs = []) {
  let d = 0;
  for (const [L, list] of [["f", files], ["o", outside]]) for (const e of list ?? []) if (e && typeof e.path === "string") d = (d ^ fnv1a(`${L}:${e.path}\u0000${e.v}`)) >>> 0;
  for (const e of procs ?? []) if (e && typeof e.id === "string") d = (d ^ fnv1a(`p:${e.id}\u0000${e.v}`)) >>> 0;
  return d.toString(16).padStart(8, "0");
}
// ((SHOW-M, "Processes as changes") A whole picture's procs order (the engine's, picture.rs): by `started`, then by id as
// JavaScript's < compares strings (a test's proc with no `started` as 0); a proc's form for its v (all but places,
// skipped, last30 and v); last30 moved K whole seconds on (its first K counts gone, K zeros at its end; K >= 30: zeros).)
export const procOrder = (a, b) => { const x = Number.isFinite(a?.started) ? a.started : 0, y = Number.isFinite(b?.started) ? b.started : 0; return x - y || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); };
export const procForm = e => { const { places: _p, skipped: _s, last30: _l, v: _v, ...rest } = e; return JSON.stringify(rest); };
export function moved30(l, k) {
  if (!l || typeof l !== "object" || !(k > 0)) return l;
  const on = a => Array.isArray(a) ? (k >= a.length ? a.map(() => 0) : [...a.slice(k), ...new Array(k).fill(0)]) : a;
  return { ...l, read: on(l.read), written: on(l.written) };
}
// ((MD) A series' key: the space, the run and the --unfold list as E10 keys it (each trimmed of its trailing "/", sorted, once).)
export const changesKey = (space, run, unfold) => JSON.stringify([space, run ?? null, [...new Set((unfold ?? []).map(p => String(p).replace(/\/+$/, "")))].sort()]);
// ((M8, E10c) What a picture carries from outside its record's lists, as Engine::look counts it (the space: always, open,
// name, folder...; unseen, the alerts, missed, hidden reads; each process's terminal, tab and agent): time alone none (a
// test's "the same picture again", pushed later with its times moved on, is the same).
// ((SHOW-M) And the Show switches it was built with and its held-back counts: a switch changed counts a new seq
// (engine.rs set_settings marks every watched space changed), as `held` changing does.)
// (The procs by id: a series' picture has them in the engine's order, the test's picture in its own.)
export const headOf = pic => JSON.stringify([pic?.space ?? null, pic?.unseen ?? null, (pic?.alerts ?? []).map(a => [a?.path ?? null, a?.kind ?? null, a?.proc ?? null]),
  pic?.missed ?? null, pic?.hidden_reads ?? null, (Array.isArray(pic?.procs) ? pic.procs : []).map(x => [x?.id ?? null, x?.terminal ?? null, x?.tab ?? null, x?.agent ?? null]).sort((a, b) => String(a[0]) < String(b[0]) ? -1 : String(a[0]) > String(b[0]) ? 1 : 0),
  pic?.show ?? null, pic?.held ?? null]);
// ((SHOW-M6, changes-protocol.md "Per-kind times in a file's who rows") Entry E's who rows as the engine sends them: each
// with its kinds' newest times last ({kind: ms}); a row a check built without them gets its own kind at its time, and
// the newest row its entry's deletion (a delete counts as its own kind). In place, as v is.
// ((SHOW-M7, the review of SHOW-M6, finding 1) A check's row of kind "gone" (a program that only deleted the file) goes
// as the engine sends it: its kind "write" (the engine counts a delete as a write in a row's kind), its times the deletion
// alone: [id, "write", n, T, {gone: T}].)
// ((SHOW-M7, the contract's amendment) A row whose only kind is its own at its time goes with no kinds object, as the
// engine sends it; every other row, and a delete-only one always, with the object.)
// ((MERGE-2M2c1, ENG-2C8/2C9: changes-protocol.md "A circle's runs, told apart") Then the run that made its newest touch (a
// key; null when not known), then, only when some kind's newest touch was another run's, an object of those kinds' runs:
// [ID, DID, COUNT, LAST, {kinds}?, RUN, {kind runs}?]. A check's row may give its run and kind runs after its kinds (or at
// w[4] with none); one with none gets RUNOF(its id): its circle's run's key (runKeys: the circle's id), null with no circle.)
const kindsAt = w => w[4] !== null && typeof w[4] === "object" && !Array.isArray(w[4]);
const rowParts = w => { const has = kindsAt(w); return { kinds: has ? w[4] : null, run: w[has ? 5 : 4], kr: w[has ? 6 : 5] }; };
function rowPut(w, kinds, run, kr, runOf) {
  w.length = 4;
  if (kinds) w.push(kinds);
  w.push(run === undefined ? runOf(w[0]) ?? null : run);
  if (kr !== null && typeof kr === "object" && !Array.isArray(kr) && Object.keys(kr).length) w.push(kr);
}
export function whoKinds(e, runOf = () => null) {
  const who = Array.isArray(e?.who) ? e.who : null;
  if (!who || !who.length) return e;
  let newest = null;
  for (const w of who) {
    if (!Array.isArray(w) || typeof w[1] !== "string") continue;
    let { kinds, run, kr } = rowParts(w);
    if (w[1] === "gone" && !kinds) { w[1] = "write"; kinds = Number.isFinite(w[3]) ? { gone: w[3] } : {}; }
    else if (kinds) { const ks = Object.keys(kinds); if (ks.length === 1 && ks[0] === w[1] && kinds[w[1]] === w[3]) kinds = null; }
    rowPut(w, kinds, run, kr, runOf);
    if (!newest || (Number(w[3]) || 0) >= (Number(newest[3]) || 0)) newest = w;
  }
  if (newest && typeof e.gone === "number") {
    let { kinds, run, kr } = rowParts(newest);
    if (!(Number(kinds ? kinds.gone : undefined) >= e.gone)) {
      if (!kinds) kinds = Number.isFinite(newest[3]) ? { [newest[1]]: newest[3] } : {};
      kinds.gone = e.gone;
      rowPut(newest, kinds, run, kr, runOf);
    }
  }
  return e;
}
// ((MERGE-2M2c1, ENG-2C8/2C9) A circle's run key: the fake names a circle's one run by the circle's id. Keys are names,
// never times (a family root's id is its run's key in the engine too), and so each row keeps its run from picture to
// picture whatever a check's process's pid or start (a helper may give the same process a new pid each picture).
// ((CLOSE-RUNS) A check's circle may name its run's key itself (`runKey`: another run of the same circle, as the engine
// keys each run of a circle apart).
export const runKeyOf = p => typeof p?.runKey === "string" ? p.runKey : typeof p?.id === "string" ? p.id : null;
// Picture PIC's procs with their `runs`, as engine-2c1 (16305cde on) sends them, in place: a circle a check gave none (its
// `count` over 0) lists its one shown run ({key, up?, started, ended?, argc, argv, exe?, real?, script?}: its own fields,
// `up` its parent circle's key); a record (`count` 0) its own run not shown ({key, up?, ended?, argc, argv: its first two
// words, shown: false}); then every run a sent row names that no circle lists goes in that row's circle, not shown (a
// check's own runs). Returns the run of each circle id, for whoKinds.)
export function runKeys(pic) {
  const procs = Array.isArray(pic?.procs) ? pic.procs : [], byId = new Map();
  for (const p of procs) if (p && typeof p === "object" && typeof p.id === "string") byId.set(p.id, p);
  const keyOf = new Map([...byId].map(([id, p]) => [id, runKeyOf(p)]));
  for (const p of byId.values()) {
    if (Array.isArray(p.runs)) continue;
    const key = keyOf.get(p.id);
    if (key === null) continue;
    const up = typeof p.parent === "string" ? keyOf.get(p.parent) ?? null : null, argv = Array.isArray(p.argv) ? p.argv : [], argc = Number.isFinite(Number(p.argc)) ? Number(p.argc) : argv.length;
    const own = (Number(p.count) || 0) > 0
      ? { key, ...(up ? { up } : {}), ...(p.started != null && Number.isFinite(Number(p.started)) ? { started: Number(p.started) } : {}), ...(p.ended != null && p.running === false ? { ended: p.ended } : {}), argc, argv: [...argv], ...Object.fromEntries(["exe", "real", "script"].filter(k => typeof p[k] === "string").map(k => [k, p[k]])) }
      : { key, ...(up ? { up } : {}), ...(p.ended != null ? { ended: p.ended } : {}), argc, argv: argv.slice(0, 2), shown: false };
    p.runs = [own];
  }
  const runOf = id => keyOf.get(id) ?? null;
  const listed = new Set();
  for (const p of byId.values()) for (const r of Array.isArray(p.runs) ? p.runs : []) if (r && typeof r.key === "string") listed.add(r.key);
  for (const k of ["files", "outside"]) for (const e of Array.isArray(pic?.[k]) ? pic[k] : []) for (const w of Array.isArray(e?.who) ? e.who : []) {
    if (!Array.isArray(w)) continue;
    const { run, kr } = rowParts(w), names = [run, ...(kr && typeof kr === "object" ? Object.values(kr) : [])];
    for (const key of names) {
      if (typeof key !== "string" || listed.has(key)) continue;
      const c = byId.get(w[0]);
      if (!c) continue;
      (c.runs ??= []).push({ key, argc: 0, argv: [], shown: false });
      listed.add(key);
    }
  }
  return runOf;
}
// ((MEM-2C3) Answer X (a whole picture or a changes answer of built picture B) as an engine before processes as changes
// sent it: B's procs whole, without v; a changes answer without procs_n, its digest of files and outside alone.)
export function oldShape(x, B) {
  if (!x || typeof x !== "object") return x;
  const procs = (Array.isArray(B?.procs) ? B.procs : []).map(e => { if (!e || typeof e !== "object") return e; const { v: _v, ...r } = e; return r; });
  if (x.kind !== "changes") return { ...x, procs };
  const { procs_n: _n, ...r } = x;
  return { ...r, procs, digest: digestOf(B.files, B.outside) };
}
/** ((MD) One series of E10's, pure (the fake engine's, and the checks' that drive the Book without a world): build(pic,
 * made) gives each entry of whole picture PIC (as sent; changed in place) its v (a path's sent form the same as in the
 * picture built before it: its v kept, else PIC's seq), once per seq (a seq built again: the first build); changes(after,
 * seq, spoil) the changes answer of picture SEQ against picture AFTER (null when AFTER isn't built in the window, or a
 * picture is one no series can key: an entry without a path, a path twice). WINDOW: [ms, pictures]. */
export function changesSeries(window = [CHANGES_WINDOW_MS, CHANGES_PICTURES]) {
  // ((SHOW-M) forms[2]: the procs' (id -> {form, l30, v}); at: the picture built last's `at`.)
  const S = { built: new Map(), order: [], forms: [new Map(), new Map(), new Map()], at: null };
  return {
    S,
    build(pic, made = 0) {
      const B0 = S.built.get(pic.seq);
      if (B0) return B0.pic;
      let bad = false;
      // ((MERGE-2M2c1) Its circles' runs and its rows' runs, as engine-2c1 sends them (runKeys, whoKinds).)
      const runOf = runKeys(pic);
      ["files", "outside"].forEach((k, li) => {
        const was = S.forms[li], now = new Map();
        if (!Array.isArray(pic[k])) pic[k] = [];
        for (const e of pic[k]) {
          if (!e || typeof e !== "object" || typeof e.path !== "string" || now.has(e.path)) { bad = true; if (e && typeof e === "object") e.v = pic.seq; continue; }
          delete e.v;
          whoKinds(e, runOf);
          const form = JSON.stringify(e), w = was.get(e.path), v = w && w.form === form ? w.v : pic.seq;
          now.set(e.path, { form, v });
          e.v = v;
        }
        S.forms[li] = now;
      });
      // ((SHOW-M, changes-protocol.md "Processes as changes") The procs in the engine's order, each with v: kept while its
      // form (all but places, skipped and last30) is the one before and its last30 is the one before moved by the whole
      // seconds between the two pictures' `at` (any proc's new when that's negative); an id twice: no base for changes.)
      if (!Array.isArray(pic.procs)) pic.procs = [];
      pic.procs.sort(procOrder);
      const sec = t => Math.floor(Number(t) / 1000), k = S.at === null || !Number.isFinite(Number(pic.at)) ? 0 : sec(pic.at) - sec(S.at), wasP = S.forms[2], nowP = new Map();
      for (const e of pic.procs) {
        if (!e || typeof e !== "object" || typeof e.id !== "string" || nowP.has(e.id)) { bad = true; if (e && typeof e === "object") e.v = pic.seq; continue; }
        delete e.v;
        const form = procForm(e), l30 = JSON.stringify(e.last30 ?? null), w = wasP.get(e.id);
        const v = w && w.form === form && k >= 0 && JSON.stringify(moved30(w.l30, k) ?? null) === l30 ? w.v : pic.seq;
        nowP.set(e.id, { form, l30: e.last30 ?? null, v });
        e.v = v;
      }
      S.forms[2] = nowP;
      S.at = Number.isFinite(Number(pic.at)) ? Number(pic.at) : S.at;
      S.built.set(pic.seq, { pic, made, bad });
      S.order.push(pic.seq);
      // (The window: the newest picture always, the others while made in the last minute and among the newest 600.)
      while (S.order.length > 1 && (S.order.length > window[1] || made - S.built.get(S.order[0]).made > window[0])) S.built.delete(S.order.shift());
      return pic;
    },
    changes(after, seq, spoil = false) {
      const A = S.built.get(Number(after)), B = S.built.get(Number(seq));
      if (!A || !B || A.bad || B.bad) return null;
      const out = {};
      for (const k of ["files", "outside"]) {
        const set = [], gone = [], now = new Set();
        for (const e of B.pic[k]) { now.add(e.path); if (e.v > Number(after)) set.push(e); }
        for (const e of A.pic[k]) if (!now.has(e.path)) gone.push(e.path);
        out[k] = { set, gone };
      }
      // ((SHOW-M, "Processes as changes") set: each proc whose v is newer than AFTER and each with places since it (places
      // not empty or skipped not 0) whatever its v, whole, in the whole picture's order; gone: the ids AFTER sent that SEQ
      // doesn't.)
      { const set = [], gone = [], now = new Set();
        for (const e of B.pic.procs) { now.add(e.id); if (e.v > Number(after) || (Array.isArray(e.places) && e.places.length > 0) || (Number(e.skipped) || 0) !== 0) set.push(e); }
        for (const e of A.pic.procs ?? []) if (e && !now.has(e.id)) gone.push(e.id);
        out.procs = { set, gone }; }
      const { kind: _k, files: _f, outside: _o, procs: _p, ...head } = B.pic;
      let digest = digestOf(B.pic.files, B.pic.outside, B.pic.procs);
      // (A spoilt answer, to check the mod's fall back: the digest a step off.)
      if (spoil) digest = ((parseInt(digest, 16) ^ 1) >>> 0).toString(16).padStart(8, "0");
      return JSON.parse(JSON.stringify({ kind: "changes", ...head, after: Number(after), files: out.files, outside: out.outside, procs: out.procs, files_n: B.pic.files.length, outside_n: B.pic.outside.length, procs_n: B.pic.procs.length, digest }));
    },
  };
}
// A touched entry: one with a touch (`did`) or crossed out (`gone`), not a folded folder's own, not the untouched listing.
export const touchedOf = e => Boolean(e) && typeof e.path === "string" && !e.folded && (e.did != null || e.gone != null);
const under = (p, d) => typeof p === "string" && p.startsWith(`${d}/`);
/** Picture PIC (a test's, or E8's real ones) as E9's engine sends it, PIC itself changed and returned:
 * - a folded folder's entry with entries under it in PIC (its touched files: E8 summed their touches into it) loses its
 *   did, last, score and who unless LISTED (paths) has it (the folder itself listed, readdir: a test says so); a fold
 *   with nothing under it keeps its own (the folder's own listing, as E9 sends it); (E9b) a fold's own touch over
 *   WINDOW_MS before AT is dropped too;
 * - the budget at AT (PIC's `at` when absent): sensitive and alerted entries and (E9b) each circle's newest touched entry
 *   (by its `who` times; (M6) only one whose newest touch is inside the window) always, then crossed-out ones (the newest delete first), then the others whose `last` is at most
 *   WINDOW_MS before AT (the newest first; one with no `last`, a test's shorthand, after them), TOUCHED in all, ties the
 *   space's first, then PIC's order. One left out: a file inside a fold, an outside file and a crossed-out file or folder
 *   have no entry ((M6, E9b) a crossed-out folder left out takes everything under it but the entries kept anyway; a
 *   crossed-out folder is a touched entry only when it was listed itself); any other file or folder of a folder shown open is sent untouched (did, last, score and who dropped);
 *   (E9b) only those the cap left out are counted, once, in files_left or outside_left (a touch past the window drops
 *   uncounted). Trails, places, a circle's files and its `at` name only what's sent with its touch. */
export function e9Picture(pic, { listed = new Set(), at = pic?.at } = {}) {
  if (!pic || typeof pic !== "object") return pic;
  const files = Array.isArray(pic.files) ? pic.files : [], outside = Array.isArray(pic.outside) ? pic.outside : [];
  const folds = files.filter(e => e?.folded && typeof e.path === "string");
  for (const f of folds) if (!listed.has(f.path) && files.some(x => under(x?.path, f.path))) for (const k of ["did", "last", "score", "who"]) delete f[k];
  for (const f of folds) if (Number.isFinite(at) && Number.isFinite(f.last) && at - f.last > WINDOW_MS) for (const k of ["did", "last", "score", "who"]) delete f[k];
  const alerted = new Set((pic.alerts ?? []).map(a => a?.path).filter(p => typeof p === "string"));
  // ((M6, E9b's item 6) A crossed-out folder is a touched entry only when it was listed itself (readdir: its own did):
  // a folder's delete is no touch, so an unlisted deleted folder is sent with the open listing, never cut or counted.)
  const touched = e => touchedOf(e) && !(e.folder && e.did == null);
  const all = [];
  files.forEach((e, i) => { if (touched(e)) all.push({ e, out: false, i }); });
  outside.forEach((e, i) => { if (touched(e)) all.push({ e, out: true, i }); });
  const tie = (a, b) => Number(a.out) - Number(b.out) || a.i - b.i;
  // ((E9b) Each circle's newest touched entry, by its `who` time (else the entry's last), always sent.)
  const newest = new Map();
  for (const x of all) for (const w of Array.isArray(x.e.who) ? x.e.who : []) {
    if (!Array.isArray(w) || typeof w[0] !== "string") continue;
    const t = Number.isFinite(w[3]) ? w[3] : Number.isFinite(x.e.last) ? x.e.last : -Infinity, b = newest.get(w[0]);
    if (!b || t > b.t || (t === b.t && tie(x, b.x) < 0)) newest.set(w[0], { t, x });
  }
  // ((M6, E9b's rule: e9b-notes.md "Decisions") Only a circle whose newest touch is inside the window is protected: one
  // whose newest touch is older keeps nothing (E9b's replay of the scene 36 minutes on sends none of them).)
  const inWindow = t => !(Number.isFinite(at) && Number.isFinite(t) && at - t > WINDOW_MS);
  const mine = new Set((pic.procs ?? []).map(pr => newest.get(pr?.id)).filter(b => b && inWindow(b.t)).map(b => b.x));
  const firm = x => x.e.sensitive || alerted.has(x.e.path) || mine.has(x);
  const always = all.filter(firm), rest = all.filter(x => !firm(x));
  const goneT = e => typeof e.gone === "number" ? e.gone : Number.isFinite(e.last) ? e.last : -Infinity;
  const gone = rest.filter(x => x.e.gone != null).sort((a, b) => goneT(b.e) - goneT(a.e) || tie(a, b));
  const old = x => Number.isFinite(at) && Number.isFinite(x.e.last) && at - x.e.last > WINDOW_MS;
  const lastT = e => Number.isFinite(e.last) ? e.last : -Infinity;
  const others = rest.filter(x => x.e.gone == null && !old(x)).sort((a, b) => lastT(b.e) - lastT(a.e) || tie(a, b));
  const kept = new Set(always.map(x => x.e));
  for (const x of [...gone, ...others]) { if (kept.size >= TOUCHED) break; kept.add(x.e); }
  const left = new Set();
  let filesLeft = 0, outsideLeft = 0;
  // ((E9b) Counted: only those the cap left out (a touch past the window is dropped uncounted).)
  for (const x of all) if (!kept.has(x.e)) { left.add(x.e.path); if (x.e.gone == null && old(x)) continue; if (x.out) outsideLeft++; else filesLeft++; }
  if (left.size) {
    const inFold = p => folds.some(f => under(p, f.path));
    // ((M6, E9b's item 6) A crossed-out folder the cap left out isn't sent, nor anything under it (its crossed-out files
    // and folders, a folded one's own entry, an untouched one) but the touched entries the picture keeps anyway
    // (sensitive, alerted, a circle's newest, one ranked before it), each an entry of its own at its exact path.)
    const cut = files.filter(e => e?.folder && e.gone != null && left.has(e.path)).map(e => e.path);
    const underCut = p => cut.length > 0 && cut.some(d => under(p, d));
    pic.files = files.filter(e => {
      if (e && underCut(e.path)) return kept.has(e);
      if (!e || !left.has(e.path) || e.folded) return true;
      if (e.gone != null || inFold(e.path)) return false;
      for (const k of ["did", "last", "score", "who"]) delete e[k];
      return true;
    });
    pic.outside = outside.filter(e => !(e && left.has(e.path) && !e.folded));
    for (const pr of pic.procs ?? []) {
      if (!pr || typeof pr !== "object") continue;
      if (Array.isArray(pr.trail)) pr.trail = pr.trail.filter(s => !(Array.isArray(s) && left.has(s[0])));
      if (Array.isArray(pr.places)) pr.places = pr.places.filter(s => !(Array.isArray(s) && left.has(s[0])));
      if (Array.isArray(pr.files)) pr.files = pr.files.filter(f => !left.has(Array.isArray(f) ? f[0] : f));
      if (typeof pr.at === "string" && left.has(pr.at)) pr.at = pr.trail?.length ? pr.trail[pr.trail.length - 1][0] : null;
    }
  }
  pic.files_left = filesLeft;
  pic.outside_left = outsideLeft;
  return pic;
}
// ((M8b, E10d) What a picture shows by time alone (e10d-report.md finding 3): each process's last30 moves on a second at
// each whole second of the picture's clock while a bucket is lit (so at most 30 s after the newest touch), and a process
// that ended leaves its circle's count 5 s after its end. timeDue(P): the picture's clock at its next such moment (null:
// none); timeShift(P, at): P as the engine builds it at AT (its buckets K whole seconds on, the counts of processes ended
// over 5 s before AT one lower), its seq P's + 1.)
const LAST30_N = 30, KEEP_MS = 5000;
const lit30 = pr => [pr?.last30?.read, pr?.last30?.written].some(a => Array.isArray(a) && a.some(v => Number(v) > 0));
export function timeDue(P) {
  const at = Number(P?.at);
  if (!Number.isFinite(at)) return null;
  let due = Infinity;
  for (const pr of P.procs ?? []) {
    if (lit30(pr)) due = Math.min(due, (Math.floor(at / 1000) + 1) * 1000);
    if (Number.isFinite(pr?.ended) && Number(pr.count) > 0 && pr.ended + KEEP_MS >= at) due = Math.min(due, pr.ended + KEEP_MS + 1);
  }
  return Number.isFinite(due) ? due : null;
}
export function timeShift(P, at) {
  const k = Math.min(LAST30_N, Math.floor(at / 1000) - Math.floor(Number(P.at) / 1000)), on = a => Array.isArray(a) ? [...a.slice(Math.min(k, a.length)), ...new Array(Math.min(k, a.length)).fill(0)] : a;
  const procs = (P.procs ?? []).map(pr => {
    const q = { ...pr };
    if (k > 0 && pr.last30) q.last30 = { ...pr.last30, read: on(pr.last30.read), written: on(pr.last30.written) };
    if (Number.isFinite(pr.ended) && Number(pr.count) > 0 && pr.ended + KEEP_MS < at && pr.ended + KEEP_MS >= Number(P.at)) q.count = Number(pr.count) - 1;
    return q;
  });
  return { ...JSON.parse(JSON.stringify({ ...P, procs: [] })), procs: JSON.parse(JSON.stringify(procs)), seq: Number(P.seq) + 1, at };
}
export function fakeCore(host, { spaces = [], always = [], names = {} } = {}) {
  // ((M8b, E10d) When the fake first had each picture (its clock then): where a picture's own clock stands now.)
  const BORN = new WeakMap();
  const line = o => JSON.stringify({ comet: 1, ...o }) + "\n";
  const err = (code, message, help = "") => ({ code: 1, stdout: line({ kind: "error", code, message, help }), stderr: "" });
  const ok = o => ({ code: 0, stdout: line(o), stderr: "" });
  // A program's answer comes after the call, as a real process's would (a macrotask, not at once).
  const later = v => new Promise(r => setImmediate(() => r(v)));
  // MS on the fake clock (a timer of the copy that called: closing the copy drops it, as Herdr drops its execs).
  const onClock = (ms, rec) => new Promise(r => host.timers.push({ at: host.clock + ms, sleep: true, view: null, copy: rec?.view ?? null, fn: r }));
  // The picture as `next --unfold LIST` gives it: each folded folder LIST names is listed with its
  // entries instead (a folded one among them that LIST names too, likewise).
  const unfolded = (pic, list) => {
    const want = new Set(list), out = [];
    const add = entries => {
      for (const e of entries) {
        if (!(e?.folder && e.folded && want.has(e.path))) { out.push(e); continue; }
        out.push({ path: e.path, folder: true, score: e.score ?? 0 });
        add(JSON.parse(JSON.stringify(core.inside[e.path] ?? Array.from({ length: e.count ?? 0 }, (_, i) => ({ path: `${e.path}/file_${String(i).padStart(4, "0")}` })))));
      }
    };
    add(pic.files ?? []);
    pic.files = out;
    return pic;
  };
  const core = {
    mode: "ok", old: false, spaces: new Set(spaces), pictures: [], waiting: [], always: new Set(always), sleep: {}, errors: {},
    settings: { trail: 8, kinds: KINDS.map(k => ({ ...k })), trail_style: "lines", box_life_s: 60, places: "fixed", rank: "busiest", grid_motion: false, show: showOff() },
    // ((SHOW-M) Each Show switch's why (null: it can act here; a sentence: it can't, the row says so): a test sets one.)
    showWhy: Object.fromEntries(SHOW_KEYS.map(k => [k, null])),
    noView: false, calls: [], refused: [], seen: [],
    // What a folded folder holds (PATH: its entries, in the picture's order), for --unfold; and the
    // --unfold list of every next call, in order.
    inside: {}, unfolds: [],
    // The open monitors (id → since), their unseen alerts, the names open answers give them; a test's
    // space.depth for a space (null: a home or / space), and a comet-core before open/close.
    open: new Map(), unseen: {}, names: { mac: "Init", ...names }, depth: {}, noOpen: false,
    // (FTop) The terminals Whole Mac records, in the order they came; an engine before track refuses it.
    tracks: [], noTrack: false, noMac: false, trackWhy: null,
    // ((M3, E6) The run its pictures carry (null: none, an engine before E6); an engine that refuses --run.)
    run: null, noRun: false,
    // ((MOD-2C1, REV-MOD-2C finding 7) An engine from before ENG-LAG4: it refuses --lag-drawn as any unknown option.)
    noLagDrawn: false,
    // ((MEM-2C3) An engine before processes as changes (changesAnswer's oldShape): procs whole in every answer, no v on them.)
    procsWhole: false,
    // ((MD, E10) next --changes: how this engine takes it (true, "refuse", "ignore", "whole"), a seq whose changes answer
    // is spoilt, the series built (changesKey -> {built: seq -> {pic, made}, order, forms}), every changes answer given.)
    changes: true, changesBad: null, series: new Map(), changesGiven: [],
    // ((M8, E10c) The seqs a head change counted (changesAnswer, push), the answers whole since changes weren't smaller.)
    headSeqs: [], notSmaller: [],
    // ((M8) E10's rule for a run of every suite as changes: changes however big (COMET_FAKE_ANY_CHANGES=1; E10c answers
    // those whole).)
    anyChanges: Boolean(process.env.COMET_FAKE_ANY_CHANGES),
    // ((M8b, E10d) Time alone counts a seq (timeDue, timeShift): a call waiting on a quiet space whose newest picture has a
    // lit last30 or a count to drop is answered at that moment with the next seq, built then. On where a check sets it
    // (b2.mjs w4) or with COMET_FAKE_E10D=1 for every suite (15 of 46 have checks that assume time alone counts none, as
    // engines before E10d: m8b-report.md); off, E10c's rule. The seqs counted so, and when (the fake's clock).)
    timeSeqs: Boolean(process.env.COMET_FAKE_E10D), timeCounted: [],
    // ((T2) E8: where the home and temp folders are (made-up, the fixtures' spelling), the folders `ls` lists, refusals.)
    home: "/Users/owner", tmp: "/private/var/folders/00/owner/T", dirs: {}, lsWhy: {}, noLs: false, lsCalls: [], lsSpaces: [], folders: {},
    // ((R2F-c) E9: an engine before it (e8: pictures as the test gives them, E8's), the folded folders listed themselves
    // (readdir: their own did, last, score and who kept).)
    e8: false, listed: new Set(),
    // ((FW) Whole Mac's record: what the tracked terminals' processes did (procs by id, files by path, alerts), its
    // pictures (newest last) and their seq.)
    mac: { procs: new Map(), files: new Map(), alerts: [], pics: [], seq: 0, hidden: 0 },
    // ((FW) What terminal T's processes did, recorded in Whole Mac only while T is tracked (else dropped: false, as the
    // engine drops an untracked program's events); a newer Whole Mac picture is made of it. PROCS: the engine's procs
    // (their `terminal` T); FILES: entries relative to / (each folder on their way listed, as the engine lists them).)
    macDid(T, { procs = [], files = [], alerts = [], hidden = 0, at } = {}) {
      if (!core.tracks.includes(T)) return false;
      const M = core.mac;
      for (const p of procs) M.procs.set(p.id, { ...JSON.parse(JSON.stringify(p)), terminal: T });
      for (const f of files) {
        M.files.set(f.path, { ...(M.files.get(f.path) ?? {}), ...JSON.parse(JSON.stringify(f)) });
        const parts = f.path.split("/");
        for (let i = 1; i < parts.length; i++) { const up = parts.slice(0, i).join("/"); if (!M.files.has(up)) M.files.set(up, { path: up, folder: true, score: 0 }); }
      }
      M.alerts.push(...alerts.map(a => ({ ...a })));
      M.hidden += hidden;
      core.macPicture(at);
      return true;
    },
    // ((FW) A newer Whole Mac picture: /'s top level (MAC_TOP; a top folder the record lists in its place), then the
    // record; the nexts waiting get it.)
    macPicture(at = host.clock) {
      const M = core.mac, rec = [...M.files.values()].map(f => ({ ...f })), have = new Set(rec.map(f => f.path));
      const files = [...MAC_TOP.filter(e => !have.has(e.path)).map(e => ({ ...e })), ...rec].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
      const pic = { seq: ++M.seq, at, space: { id: "mac", name: "Init", folder: "/", always: core.always.has("mac"), agents: [] },
        files, outside: [], procs: [...M.procs.values()].map(p => ({ ...p })), alerts: M.alerts.map(a => ({ ...a })), unseen: M.alerts.length, hidden_reads: M.hidden, missed: 0 };
      M.pics.push(pic);
      for (const w of core.waiting.splice(0)) if (!w.drop) w.answer();
      return pic;
    },
    // A picture the engine has now (in seq order): next calls waiting for a newer one get it.
    push(pic) {
      // ((M8, E10c) A picture of the newest's seq and run that differs from it in anything but its time: the engine counted a
      // new seq (whatever a picture carries changed), answered at once to the calls waiting at that seq.)
      const top = core.pictures[core.pictures.length - 1];
      if (core.changes === true && top && pic && Number(pic.seq) === Number(top.seq) && (pic.run ?? null) === (top.run ?? null) && headOf(pic) !== headOf(top)) { pic = { ...pic, seq: Number(top.seq) + 1 }; core.headSeqs.push(pic.seq); }
      core.pictures.push(pic);
      if (pic && typeof pic === "object") BORN.set(pic, host.clock);
      for (const w of core.waiting.splice(0)) if (!w.drop) w.answer();
    },
    // ((C2) A new picture of SPACE's own (bySpace), the waiting calls answered as push's.)
    pushTo(space, pic) {
      (core.bySpace ??= {})[space] ??= [];
      core.bySpace[space].push(pic);
      for (const w of core.waiting.splice(0)) if (!w.drop) w.answer();
    },
    // The 20 s wait ran out: every waiting next gets the current picture (made now: its `at` is AT, when given).
    timeout(at) { for (const w of core.waiting.splice(0)) if (!w.drop) w.answer(true, at); },
    // ((M3, E6) serve started again: every waiting next ends (its socket closed: io), its pictures count again under RUN.
    // ((M4) And Whole Mac's record begins again, as E7's engine starts one (no procs, files or alerts, its pictures from
    // seq 1); its terminals what track.json last kept (TRACKS when given: a change serve couldn't write never reached the
    // file, E7d's "Whole Mac goes back to the terminals the file last kept"), every track answer's why the new serve's
    // (WHY when given, else null: the file read fine; none still for an engine with none, E7c's).)
    restart(run, o = {}) {
      core.run = run; core.pictures.length = 0; core.series.clear();
      core.mac = { procs: new Map(), files: new Map(), alerts: [], pics: [], seq: 0, hidden: 0 };
      if (Array.isArray(o.tracks)) core.tracks = [...o.tracks];
      if ("why" in o) core.trackWhy = o.why; else if (core.trackWhy !== undefined) core.trackWhy = null;
      for (const w of core.waiting.splice(0)) if (!w.drop) w.fail?.();
    },
    newest() { return core.pictures[core.pictures.length - 1] ?? null; },
    // ((M8b, E10d) When (the fake's clock) picture P shows something new by time alone (timeDue on P's clock, P had since
    // the fake first served or was given it), or null: E10c's rule, an engine before E10 (changes not true), Whole Mac.)
    timeWhen(P, mac = false) {
      if (!core.timeSeqs || core.changes !== true || mac || !P) return null;
      if (!BORN.has(P)) BORN.set(P, host.clock);
      const due = timeDue(P);
      return due === null ? null : BORN.get(P) + (due - Number(P.at));
    },
    // ((M8b, E10d) The moment came for LIST's newest P (still the newest, nothing newer since): the next seq, built at P's
    // clock now, the calls waiting answered.)
    timeTick(list, P, mac = false) {
      if (list[list.length - 1] !== P) return;
      const t = core.timeWhen(P, mac);
      if (t === null || t > host.clock) return;
      const Q = timeShift(P, Number(P.at) + (host.clock - BORN.get(P)));
      BORN.set(Q, host.clock);
      list.push(Q);
      core.timeCounted.push([Q.seq, host.clock]);
      for (const x of core.waiting.splice(0)) if (!x.drop) x.answer();
    },
    // ((MD, E10's rules) Picture P answered to a `next --changes` call with options O (SENT(p, at): the whole picture as
    // sent): the series' picture at P's seq (built once: a later call at that seq gets the same one, `at` too), each entry
    // with v (the seq of the series' first picture with that sent form: a path missing from the picture built before it
    // comes with this seq); kind "changes" against picture O.after when the series built it in the window and O.run is the
    // run (an engine with no runs: any), else whole.
    // ((M8) E10c's rules (e10c-report.md, the E10b review's findings 1-2): what a picture carries from outside its lists
    // changed at a seq already built (the space's always, open or name, unseen, the alerts, missed, a process's terminal,
    // tab or agent...: Engine::look at every tick) counts a new seq: that picture is answered as the next seq, the new head
    // at once (time alone counts none: `at` left out); a picture this very call built at the caller's own seq is no base
    // (its --unfold list changed at an unchanged seq): whole; changes only while set + gone, both lists, are fewer than
    // the whole picture's entries, else whole.)
    changesAnswer(o, sent, p, at) {
      const run = p?.run ?? core.run ?? null, key = changesKey(o.space, run, o.unfold);
      let X = core.series.get(key);
      if (!X) core.series.set(key, X = changesSeries());
      const fresh = !X.S.built.has(p.seq);
      const B = fresh ? X.build(sent(p, at), host.clock) : X.S.built.get(p.seq).pic;
      const has = o.after !== undefined && (run === null || (o.run !== undefined && Number(o.run) === Number(run))) && !(fresh && Number(o.after) === Number(p.seq));
      let a = has && core.changes !== "whole" ? X.changes(o.after, p.seq, core.changesBad === true || (core.changesBad !== null && Number(core.changesBad) === Number(p.seq))) : null;
      // ((SHOW-M) The three lists together, procs as changes too.)
      if (a && !core.anyChanges && a.files.set.length + a.outside.set.length + a.procs.set.length + a.files.gone.length + a.outside.gone.length + a.procs.gone.length >= a.files_n + a.outside_n + a.procs_n) { core.notSmaller.push(p.seq); a = null; }
      // ((SHOW-M4) behind_ms and backlog are the engine's state as it answers, never the built picture's (changes-protocol.md:
      // "they count no seq of their own"): a picture of a seq answered again after comet-core caught up says 0.)
      // ((SHOW-M8) And lag_s, the badge's seconds: core.lagOf.)
      // ((MEM-2C3) An engine before processes as changes (procsWhole: his engine until round 2c's, the gates' old fake,
      // crash/gatev/comet-fake-gatev.py changes_answer): v on files and outside alone; every answer's procs the picture's
      // whole list without v; a changes answer with no procs_n, its digest of files and outside alone.)
      const lag = x0 => { const x = core.procsWhole ? oldShape(x0, B) : x0; return { ...x, ...core.lagOf(p) }; };
      if (!a) return lag(B);
      core.changesGiven.push({ seq: p.seq, after: a.after, set: a.files.set.length + a.outside.set.length, gone: a.files.gone.length + a.outside.gone.length, procsSet: a.procs.set.length, procsGone: a.procs.gone.length });
      return lag(a);
    },
    exec(args, opts, rec) {
      core.calls.push(args);
      // Herdr can't start it (src/mods.rs run_blocking: "cannot run <program>: <the system's reason>").
      if (core.mode === "missing") return later().then(() => { throw hostError("exec", `cannot run ${rec?.command}: No such file or directory (os error 2)`); });
      if (core.mode === "unrunnable") return later().then(() => { throw hostError("exec", `cannot run ${rec?.command}: Permission denied (os error 13)`); });
      // A slow comet-core: nothing for a while; stopped by Herdr meanwhile, it does nothing more. ((TRACK-2Cf, REV-TRACK-2Cb's
      // Low 3) Its copy closed meanwhile, the command still runs to its end, as Herdr runs it on its own thread (v0.1.21
      // mods.rs exec_future), and only its answer is dropped with the copy's tasks (scheduler.rs): a timer of no copy's,
      // its answer kept from a copy closed by then.)
      const nap = core.sleep[args[0]] ?? 0;
      if (nap > 0) {
        const copy = rec?.view ?? null;
        return new Promise(r => host.timers.push({ at: host.clock + nap, sleep: true, view: null, copy: null, fn: () => {
          if (rec?.timedOut) return;
          const a = core.answer(args, opts, rec);
          if (!(copy && host.deadCopies?.has(copy))) r(a);
        } }));
      }
      return core.answer(args, opts, rec);
    },
    answer(args, _opts, rec) {
      if (core.mode === "garbled") return later({ code: 0, stdout: "not json\n", stderr: "" });
      const [cmd, ...rest] = args;
      const refuse = why => { core.refused.push(args); return later(err("bad_args", why, "comet-core --help lists them")); };
      const opts = (allowed, list) => {
        const o = {};
        for (let i = 0; i < list.length; i++) {
          const k = list[i];
          if (!allowed.includes(k)) return null;
          if (i + 1 >= list.length) return null;
          o[k.slice(2)] = list[++i];
        }
        return o;
      };
      if (cmd === "next") {
        const o = { unfold: [] };
        let changes = false;
        for (let i = 0; i < rest.length; i += 2) {
          const k = rest[i], v = rest[i + 1];
          // ((MD, E10) --changes: a flag (no value); an engine before E10 (or before E6) refuses it as any unknown option,
          // the first unknown one in the call's order as the real one does.)
          if (k === "--changes") { if (core.changes === "refuse" || core.noRun) return refuse(`next: unknown option ${k}`); changes = true; i -= 1; continue; }
          // ((SHOW-M8) --lag-drawn N: the badge's seconds the caller drew last, 0 when none.)
          if (!["--space", "--after", "--wait", "--unfold", "--run", "--lag-drawn"].includes(k) || (k === "--unfold" && core.old) || (k === "--run" && core.noRun) || (k === "--lag-drawn" && core.noLagDrawn)) return refuse(`next: unknown option ${k}`);
          if (v === undefined) return refuse(`next: ${k} wants a value`);
          if (k === "--unfold") o.unfold.push(v);
          else if (o[k.slice(2)] !== undefined) return refuse(`next: ${k} given twice`);
          else o[k.slice(2)] = v;
        }
        if (!o.space) return refuse("next needs --space ID");
        if (o.after !== undefined && !/^\d+$/.test(o.after)) return refuse("--after wants a number");
        if (o.wait !== undefined && !/^\d+$/.test(o.wait)) return refuse("--wait wants seconds");
        if (o.run !== undefined && !/^\d+$/.test(o.run)) return refuse("--run wants a number");
        if (o["lag-drawn"] !== undefined && !/^\d+$/.test(o["lag-drawn"])) return refuse("--lag-drawn wants a whole number");
        if (core.mode === "no_engine") return later(err("no_engine", "comet-core serve isn't running", "start it: comet-core serve"));
        if (core.errors.next) { const e = core.errors.next; return (e.delay ? onClock(e.delay, rec) : later()).then(() => err(e.code, e.message, e.help ?? "")); }
        // ((FW) Whole Mac (`mac`): its own pictures, the first made when it's first asked (/'s top level, no procs).)
        const whole = o.space === "mac" && !core.noTrack;
        if (!core.spaces.has(o.space) && !whole) return later(err("no_space", `no space ${o.space} in Herdr`, "`herdr-app ls` lists the spaces and their ids"));
        if (whole && !core.mac.pics.length) core.macPicture();
        // ((C2) A space with pictures of its own (bySpace: several spaces in one view, each tab's polled): those.)
        const list = whole ? core.mac.pics : core.bySpace?.[o.space] ?? core.pictures, newest = () => list[list.length - 1] ?? null;
        core.unfolds.push(o.unfold);
        // ((M3, E6) A picture's run: its own, else the engine's; another run's --after is answered as if none was given.)
        const runIn = p => p?.run ?? core.run ?? null, runNow = runIn(newest());
        const after = o.after === undefined || (o.run !== undefined && runNow !== null && Number(o.run) !== Number(runNow)) ? -1 : Number(o.after);
        // The engine has one picture a space, the newest: it answers that one when it's newer than SEQ.
        const newer = () => { const p = newest(); return p && p.seq > after ? p : null; };
        // ((M8, E10c) What the newest picture carries changed since its seq was built (space.open by open/close, a test's
        // depth...): the engine counted a new seq; the list's newest becomes that seq (a copy: a test's object stays as given).)
        const headMoved = (p, at) => {
          if (!changes || core.changes !== true || whole || !p || p !== newest()) return p;
          const X = core.series.get(changesKey(o.space, runIn(p), o.unfold)), B0 = X?.S.built.get(p.seq);
          if (!B0 || headOf(sent(p, at)) === headOf(B0.pic)) return p;
          const q = { ...p, seq: Number(p.seq) + 1 };
          list[list.length - 1] = q; core.headSeqs.push(q.seq);
          return q;
        };
        // ((M8) A real engine's recorded answers (answerOf(options, picture): its line for that ask, parsed), in place of the
        // fake's own: tests/mod/merge-r2d.mjs section d.)
        const answer = (p, at) => {
          const x = typeof core.answerOf === "function" ? core.answerOf({ ...o, changes }, p) : null;
          if (x) return ok(x);
          return changes && core.changes !== "ignore" ? ok(core.changesAnswer(o, sent, headMoved(p, at), at)) : ok(sent(p, at));
        };
        const sent = (p, at) => {
          const pic = unfolded(JSON.parse(JSON.stringify(p)), o.unfold);
          // ((R2F-c) As E9's engine sends it (e9Picture: a fold's own state only, the budget, files_left and outside_left),
          // unless the engine is older (e8).)
          if (!core.e8) e9Picture(pic, { listed: core.listed, at: at === undefined ? pic.at : at });
          // (An older comet-core, before open: no space.open or space.depth.)
          if (!core.noOpen && pic.space) pic.space = { ...pic.space, open: core.open.has(o.space), depth: o.space in core.depth ? core.depth[o.space] : depthIn(p) };
          // ((T2) E8's real places of ~ and $TMPDIR, unless the picture says or the engine is older (null).)
          if (pic.space && core.home && !("home" in pic.space)) pic.space.home = core.home;
          if (pic.space && core.tmp && !("tmp" in pic.space)) pic.space.tmp = core.tmp;
          // ((SHOW-M, show-contract.md §3) The switches it was built with (its own when the test gives them, else the
          // core's now) and what's held back (its own, else zeros), on every picture, Whole Mac's too.)
          pic.show = { ...showOff(), ...(p.show && typeof p.show === "object" ? p.show : core.settings.show) };
          pic.held = { ...HELD_NONE(), ...(p.held && typeof p.held === "object" ? p.held : {}) };
          // ((SHOW-M2, part ENG-LAG) How far behind comet-core's record is (behind_ms) and what waits (backlog), on every
          // picture and changes answer: the test's picture's own, else the core's (core.behind, core.backlog: 0 at first).)
          // ((SHOW-M8) And lag_s, the badge's seconds (core.lagOf).)
          Object.assign(pic, core.lagOf(p));
          // ((SHOW-M6) Its files' who rows with their kinds' times, as the engine sends them (whoKinds), on every answer.)
          // ((MERGE-2M2c1) And each row's run, each circle's runs (runKeys).)
          const runOf = runKeys(pic);
          for (const l of [pic.files, pic.outside]) for (const e of Array.isArray(l) ? l : []) whoKinds(e, runOf);
          return { kind: "picture", ...pic, ...(runIn(p) === null ? {} : { run: runIn(p) }), ...(at === undefined ? {} : { at }) };
        };
        const now = newer();
        if (now) return later(answer(now));
        // ((FXJ) No wait (--wait 0, the monitor asking for the current picture at once): serve answers at its next pass,
        // the current picture made now.)
        // ((M3) FW's Whole Mac answers from its own list: newest(), not the space pictures'.)
        if (o.wait !== undefined && Number(o.wait) === 0 && newest()) return later(answer(newest(), host.clock));
        return new Promise(resolve => {
          // ((SHOW-M8) A --changes call: what it drew (lag), answered for the lag alone by lagCheck.)
          const drawn = Number(o["lag-drawn"] ?? 0) >= 2 ? Number(o["lag-drawn"]) : 0;
          const w = { view: rec?.view, rec, task: rec?.task ?? rec?.view ?? null, space: o.space, drop: false, done: false, lag: changes && core.changes === true && !whole ? { drawn, asked: host.clock, soon: false } : null, answer: (late, at) => {
            if (w.done) return;
            const p = newer() ?? (late ? newest() : null);
            if (p) { w.done = true; resolve(answer(p, late ? at : undefined)); } else core.waiting.push(w);
          }, fail: () => { if (!w.done) { w.done = true; resolve(err("io", "comet-core serve's socket closed", "ask again in a moment")); } } };
          core.waiting.push(w);
          if (w.lag) core.lagCheck();
          // ((M8b, E10d) Time alone: at the newest picture's next moment (timeDue on its own clock, from when the fake had
          // it), the next seq built then, every waiting call answered.)
          const tw = core.timeWhen(newest(), whole);
          if (tw !== null) onClock(Math.max(1, tw - host.clock), rec).then(() => { if (!w.done && !w.drop) core.timeTick(list, newest(), whole); });
          // The wait runs out: the current picture, made now.
          const wait = o.wait === undefined ? 20 : Number(o.wait);
          onClock(wait * 1000, rec).then(() => {
            if (w.done || w.drop) return;
            const i = core.waiting.indexOf(w);
            if (i >= 0) core.waiting.splice(i, 1);
            w.answer(true, host.clock);
          });
        });
      }
      if (cmd === "open" || cmd === "close") {
        if (core.noOpen) return refuse(`no such command: ${cmd}`);
        let o = null;
        if (!(cmd === "open" && rest.length === 0)) { o = opts(["--space"], rest); if (!o || !o.space) return refuse(`${cmd} needs --space ID`); }
        if (core.mode === "no_engine") return later(err("no_engine", "comet-core serve isn't running", "start it: comet-core serve"));
        if (o) {
          if (!core.spaces.has(o.space) && (o.space !== "mac" || core.noTrack)) return later(err("no_space", `no space ${o.space} in Herdr`, "`herdr-app ls` lists the spaces and their ids"));
          if (cmd === "open") { if (!core.open.has(o.space)) core.open.set(o.space, host.clock); }
          else {
            core.open.delete(o.space);
            // (serve answers the nexts waiting for the space first, their picture saying space.open false, then close.)
            for (const w of core.waiting.splice(0)) if (!w.drop) { if (w.space === o.space) w.answer(true); else core.waiting.push(w); }
            // ((TRACK-2Cc) Whole Mac closed and not watched all the time forgets its record, as serve's close_space has the
            // engine forget a space's (core/src/serve.rs); the terminals it tracks stay (track.json): opened again, it records
            // them from then on, its seq going on.)
            if (o.space === "mac" && !core.always.has("mac")) core.mac = { procs: new Map(), files: new Map(), alerts: [], pics: [], seq: core.mac.seq, hidden: 0 };
          }
        }
        // ((TRACK-2Cf) As serve's open_list answers: each open space's `always`, then the spaces watched all the time that
        // aren't open (Herdr's, and Whole Mac's, comet-core's own), `since` null: a view's comet.open then says which are.)
        const listed = [...core.open].map(([id, since]) => ({ id, name: core.names[id] ?? id, since, unseen: core.unseen[id] ?? 0, always: core.always.has(id) }));
        for (const id of core.always) if (!core.open.has(id) && (core.spaces.has(id) || (id === "mac" && !core.noTrack && !core.noMac))) listed.push({ id, name: core.names[id] ?? id, since: null, unseen: core.unseen[id] ?? 0, always: true });
        return later(ok({ kind: "open", spaces: listed }));
      }
      if (cmd === "track") {
        if (core.noTrack) return refuse("no such command: track");
        const usage = "comet-core track --space mac [--terminal T on|off]", bad = (why, help) => { core.refused.push(args); return later(err("bad_args", why, help)); };
        if (rest[0] !== "--space" || !rest[1]) return bad(usage, "");
        // ((FP) Half a change, as the engine's command line refuses it (its usage); a terminal on the socket the same.)
        if (rest.length !== 2 && !(rest.length === 5 && rest[2] === "--terminal" && rest[3] && ["on", "off"].includes(rest[4]))) return bad(usage, "");
        if (rest[1] !== "mac") return bad("only Init tracks terminals: --space mac", "a space of Herdr's records its own terminals");
        if (rest.length === 5 && !/^[A-Za-z0-9._:-]{1,256}$/.test(rest[3])) return bad("not a terminal's address", "a terminal as `hc ls --json` names it (its address: letters, digits and . _ : -)");
        if (core.mode === "no_engine") return later(err("no_engine", "comet-core serve isn't running", "start it: comet-core serve"));
        if (core.noMac) return later(err("no_space", "no Init here: one of Herdr's own spaces has the id mac", "Init stands aside for it, and that space records its own terminals"));
        if (rest.length === 5) {
          const t = rest[3];
          if (rest[4] === "on" && !core.tracks.includes(t) && core.tracks.length >= 64) return bad("Init tracks 64 terminals at most", "stop tracking one first: comet-core track --space mac --terminal T off");
          core.tracks = core.tracks.filter(x => x !== t); if (rest[4] === "on") core.tracks.push(t);
        }
        return later(ok({ kind: "track", space: "mac", terminals: [...core.tracks], ...(core.trackWhy !== undefined ? { why: core.trackWhy } : {}) }));
      }
      if (cmd === "seen") {
        const o = opts(["--space"], rest);
        if (!o || !o.space) return refuse("seen needs --space ID");
        if (core.mode === "no_engine") return later(err("no_engine", "comet-core serve isn't running"));
        core.seen.push(o.space);
        return later(ok({ kind: "seen", space: o.space }));
      }
      if (cmd === "always") {
        if (rest.length === 0) return later(ok({ kind: "always", spaces: [...core.always] }));
        if (rest.length !== 2 || !["on", "off"].includes(rest[1])) return refuse("always ID on|off");
        if (core.mode === "no_engine") return later(err("no_engine", "comet-core serve isn't running", "start it: comet-core serve"));
        if (rest[1] === "on") core.always.add(rest[0]); else core.always.delete(rest[0]);
        return later(ok({ kind: "always", spaces: [...core.always] }));
      }
      if (cmd === "settings") {
        // (The five view settings unless a test says the engine is older (noView): it answers without them.)
        const s = core.settings, view = () => core.noView ? {} : { trail_style: s.trail_style, box_life_s: s.box_life_s, places: s.places, rank: s.rank, grid_motion: s.grid_motion };
        // ((Merge 5) why: carried only when a test sets core.why, null or a sentence, as a newer engine does.)
        // ((SHOW-M) The six Show switches and their whys, in SHOW_KEYS' order, as SHOW-E's engine answers.)
        const show = () => ({ show: Object.fromEntries(SHOW_KEYS.map(k => [k, s.show?.[k] === true])), show_why: Object.fromEntries(SHOW_KEYS.map(k => [k, core.showWhy?.[k] ?? null])) });
        // ((MERGE-2M2c1, ENG-2C6's item 5) And not_watched: the engine's list (core.notWatched: a test's own; null: none).)
        const notWatched = () => core.notWatched === null ? {} : { not_watched: [...(core.notWatched ?? NOT_WATCHED_ITEMS)] };
        const answer = () => later(ok({ kind: "settings", trail: s.trail, kinds: s.kinds.map(k => ({ ...k })), ...view(), ...show(), ...notWatched(), ...(core.why !== undefined ? { why: core.why } : {}) }));
        if (rest.length === 0) return answer();
        // ((SHOW-M) settings show KEY on|off: that key alone; a key or a word the engine doesn't take refused in its words.)
        if (rest[0] === "show" && rest.length === 3) {
          if (!SHOW_KEYS.includes(rest[1])) { core.refused.push(args); return later(err("bad_args", SHOW_WORDS.key(rest[1]))); }
          if (!["on", "off"].includes(rest[2])) { core.refused.push(args); return later(err("bad_args", SHOW_WORDS.on(rest[2]))); }
          s.show = { ...showOff(), ...s.show, [rest[1]]: rest[2] === "on" };
          core.showChanges = (core.showChanges ?? 0) + 1;
          return answer();
        }
        // (The comets pass's five, contract.md: refused as unknown by an engine before them.)
        const VIEW = { "trail-style": ["trail_style", { lines: "lines", dots: "dots" }], places: ["places", { fixed: "fixed", packed: "packed" }],
          rank: ["rank", { busiest: "busiest", recent: "recent" }], "grid-motion": ["grid_motion", { on: true, off: false }] };
        if (!core.noView && rest.length === 2 && VIEW[rest[0]]) {
          const [field, values] = VIEW[rest[0]];
          if (!(rest[1] in values)) return refuse(`settings ${rest[0]} ${Object.keys(values).join("|")}`);
          s[field] = values[rest[1]];
          return answer();
        }
        if (!core.noView && rest.length === 2 && rest[0] === "box-life") {
          if (rest[1] === "never") { s.box_life_s = null; return answer(); }
          if (!/^\d+$/.test(rest[1]) || Number(rest[1]) < 10 || Number(rest[1]) > 3600) return refuse("the box life is 10 to 3600 seconds, or never");
          s.box_life_s = Number(rest[1]);
          return answer();
        }
        if (rest[0] === "trail" && rest.length === 2) {
          if (!/^\d+$/.test(rest[1]) || Number(rest[1]) < 2 || Number(rest[1]) > 50) return refuse("the trail is 2 to 50 files");
          s.trail = Number(rest[1]);
          return answer();
        }
        if (rest[0] === "kind" && rest.length === 3 && ["on", "off"].includes(rest[2])) {
          const k = s.kinds.find(x => x.kind === rest[1]);
          if (!k) return refuse(`no kind ${rest[1]}`);
          if (rest[2] === "on" && !k.installed) return later(err("not_installed", `${k.name}'s watcher isn't installed`));
          k.on = rest[2] === "on";
          return answer();
        }
        return refuse("settings [trail N | kind KIND on|off]");
      }
      if (cmd === "ls") {
        if (core.noLs) return refuse("no such command: ls");
        const sp = rest.length === 3 && rest[1] === "--space" ? rest[2] : null;
        if ((rest.length !== 1 && sp === null) || !String(rest[0]).startsWith("/")) return refuse("ls PATH [--space ID]: a folder's absolute path");
        const P = rest[0];
        core.lsCalls.push(P);
        core.lsSpaces.push(sp);
        if (sp !== null && !core.spaces.has(sp) && (sp !== "mac" || core.noTrack)) return later(err("no_space", `no space ${sp} in Herdr`, "`herdr-app ls` lists the spaces and their ids"));
        const guard = protectedOf(P, core.home), mine = sp !== null ? core.folders[sp] : undefined;
        if (guard && !(typeof mine === "string" && (mine === guard || mine.startsWith(`${guard}/`))))
          return later(ok({ kind: "ls", path: P, entries: [], more: 0, why: LS_PROTECTED }));
        const why = core.lsWhy[P] ?? null, all = why ? [] : (core.dirs[P] ?? []).map(x => ({ name: x.name, dir: Boolean(x.dir) }));
        return later(ok({ kind: "ls", path: P, entries: all.slice(0, 2000), more: Math.max(0, all.length - 2000), why }));
      }
      if (cmd === "doctor" && rest.length === 0) return later(ok({ kind: "doctor", checks: [] }));
      if (cmd === "version" && rest.length === 0) return later(ok({ kind: "version", version: "0.1.0" }));
      return refuse(`no such command: ${cmd}`);
    },
  };
  // The deepest file of picture P and of the folders `inside` holds: how many folders deep it is (a folded
  // folder's files at least as deep as the folder itself).
  function depthIn(p) {
    let d = 0;
    for (const f of [...(p.files ?? []), ...Object.values(core.inside).flat()]) {
      if (!f?.path) continue;
      d = Math.max(d, f.folder ? (f.folded ? depthOf(f.path) : 0) : depthOf(parentOf(f.path)));
    }
    return d;
  }
  // ((SHOW-M8, changes-protocol.md "The badge's seconds come from the engine") How far behind the fake is (core.behind, ms:
  // a test sets it) and the badge's seconds every answer carries: lag_s = floor(behind / 1000) once behind has been over
  // the 2,000 line for LAG_RISE_MS, else 0 (lagSNow). A --changes call waiting at an unchanged seq is answered for the lag
  // alone (lagCheck: the current picture again, as a wait running out answers it) as soon as lag_s differs from the
  // --lag-drawn it sent (under 2 reads as 0), at once when lag_s is 0, else LAG_TICK_MS after it asked at the soonest; no
  // record of who was told what. lagAnswers: every such answer (its time, the seq, lag_s, what the caller drew).
  let behindNow = 0;
  core.overAt = null;
  core.lagAnswers = [];
  Object.defineProperty(core, "behind", {
    enumerable: true,
    get: () => behindNow,
    set: v => {
      const n = Number(v) || 0, was = behindNow;
      behindNow = n;
      if (n >= LAG_LINE_MS && !(was >= LAG_LINE_MS)) { core.overAt = host.clock; onClock(LAG_RISE_MS, null).then(() => core.lagCheck()); }
      if (n < LAG_LINE_MS) core.overAt = null;
      core.lagCheck();
    },
  });
  core.lagSNow = () => behindNow >= LAG_LINE_MS && core.overAt !== null && host.clock - core.overAt >= LAG_RISE_MS ? Math.floor(behindNow / 1000) : 0;
  core.lagCheck = () => {
    const s = core.lagSNow();
    for (const w of [...core.waiting]) {
      if (!w.lag || w.done || w.drop || s === w.lag.drawn) continue;
      if (s !== 0 && host.clock < w.lag.asked + LAG_TICK_MS) { if (!w.lag.soon) { w.lag.soon = true; onClock(w.lag.asked + LAG_TICK_MS - host.clock, null).then(() => { w.lag.soon = false; core.lagCheck(); }); } continue; }
      const i = core.waiting.indexOf(w);
      if (i >= 0) core.waiting.splice(i, 1);
      core.lagAnswers.push({ at: host.clock, s, drawn: w.lag.drawn, view: w.task ?? null });
      w.answer(true, host.clock);
    }
  };
  // ((SHOW-M8) The lag fields of an answer for picture P: a test's picture that carries its own behind_ms has its own
  // (its lag_s, else that behind_ms's seconds from the line), else the fake's state now.)
  core.lagOf = p => {
    const own = Number.isFinite(p?.behind_ms);
    return { behind_ms: own ? p.behind_ms : behindNow, backlog: Number.isFinite(p?.backlog) ? p.backlog : Number(core.backlog) || 0,
      lag_s: own ? (Number.isInteger(p.lag_s) ? p.lag_s : p.behind_ms >= LAG_LINE_MS ? Math.floor(p.behind_ms / 1000) : 0) : core.lagSNow() };
  };
  host.core = core;
  return core;
}
