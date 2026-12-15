// (C2, round 2: contract.md "Dec 11 2026, round 2", "Several spaces in one view"; the spec: manim/out/round2/28-several-
// spaces-in-one-view.mp4) Several spaces in one view, as pure rules: a comet tab's + adds that space's processes to the
// view on the same tree from / (both spaces' folder rows stay; the process Inspector groups processes under thin lines
// with each space's name); the + becomes ✕ to take it out. main.js polls every tab's space in the background (one waiting
// engine call each: their pictures go to monitor.onPicture(space, pic), H2's history) and merges the added spaces' newest
// pictures with the shown one's before the tree is laid out (joinPics).
//
// The merged picture: the shown space's picture with
// - `spaces`: [{id, name, folder, key}] every space in the view, the shown one first; KEY is where its folder sits in the
//   picture's spelling ("" the shown one's: its files are spelled from its folder; an added one's "~/…", "$TMPDIR/…" or
//   "/…", or from the shown folder when it's inside it); tree.js lays a folder row out for each;
// - each added space's files re-spelled that way, in `outside` (one entry a path: a path both have keeps the shown
//   one's entry with both's processes in its `who`), each with `space: <its space's id>`;
// - every process once (pid@start ids are the engine's own, unique across spaces), each with `space`: the first space
//   in the view that lists it (H2 groups the process Inspector by it); ((CLOSE-RUNS) with the runs every space's entry of
//   it lists, by key: mergeRuns);
// - alerts of every space (once each), unseen, missed and hidden reads summed;
// - `space.joined`: [{id, seq, run}] of the added pictures, so a new picture of an added space is a new merged picture;
// - ((CLOSE-2Cb, REV-MERGE-2M2f's issue 1) `agents`: a Set of the agents' circle ids each space's own picture knows
//   (comets.js agentIds over its own processes), for the close rule's walk (runs.js walkCtx). The merged processes can't
//   say: a circle both pictures have keeps the shown space's entry, an outsider's with no `agent`, so an agent known by its
//   terminal alone (aider as python3) that once touched the shown space is no agent there, and an added space's build
//   hanging under such entries looked like its agent.
import { agentIds, byIdOf } from "./comets.js";

// An absolute folder F's spelling in a picture of the space at folder BASE (home HOME, temp TMP): "" for BASE itself, from
// BASE (no "/" first) inside it, "~/…" under the home, "$TMPDIR/…" under the temp folder, else whole.
const under = (p, d) => d && d !== "/" && (p === d || p.startsWith(d.endsWith("/") ? d : `${d}/`));
const rest = (p, d) => p === d ? "" : p.slice(d.length + (d.endsWith("/") ? 0 : 1));
export function spell(abs, base, home, tmp) {
  const p = String(abs ?? "");
  if (!p.startsWith("/")) return p;
  if (base === "/") return p === "/" ? "" : p.slice(1);
  if (under(p, base)) return rest(p, base);
  // (The temp folder is often inside nothing else, but test it first: it's the more exact of the two on Linux's /tmp.)
  if (under(p, tmp)) { const r = rest(p, tmp); return r ? `$TMPDIR/${r}` : "$TMPDIR"; }
  if (under(p, home)) { const r = rest(p, home); return r ? `~/${r}` : "~"; }
  return p;
}
// A path P as a picture of the space at folder FROM spells it, made absolute (HOME, TMP that picture's).
export function absOf(p, from, home, tmp) {
  const s = String(p ?? "");
  if (s.startsWith("/")) return s;
  if (s === "~" || s.startsWith("~/")) return home ? `${home}${s.slice(1)}` : null;
  if (s === "$TMPDIR" || s.startsWith("$TMPDIR/")) return tmp ? `${tmp}${s.slice(7)}` : null;
  if (!from) return null;
  return s ? (from === "/" ? `/${s}` : `${from.replace(/\/$/, "")}/${s}`) : from;
}
const homeOf = pic => typeof pic?.space?.home === "string" ? pic.space.home : null;
const tmpOf = pic => typeof pic?.space?.tmp === "string" ? pic.space.tmp : null;
const whoKey = w => Array.isArray(w) ? `${w[0]}\u0000${w[1]}` : "";
// ((MOD-2C4e, the review of MOD-2C4d's issue 8) Who row W's per-kind times (the engine's fifth field), or null when it has
// none (its own kind at its time is all it says).)
const kindsOfRow = w => { const o = w[4]; return o !== null && typeof o === "object" && !Array.isArray(o) ? o : null; };
// ((MERGE-2M2c1, ENG-2C8's rows) Row W's run (the key after its kinds, or at w[4] with none) and kind K's run (the object
// after the run, else the row's): lens.js runOfRow and runOfKind's rule (join.js imports nothing).)
const runAt = w => kindsOfRow(w) !== null ? 5 : 4;
const runOfRow = w => { const r = w[runAt(w)]; return typeof r === "string" ? r : null; };
const runOfKind = (w, k) => { const o = w[runAt(w) + 1], r = o !== null && typeof o === "object" && !Array.isArray(o) ? o[k] : undefined; return typeof r === "string" ? r : runOfRow(w); };
// Entry B's processes added to entry A's (a copy): who merged by process and kind (counts summed, the newest time; ((MOD-2C4e,
// the review of MOD-2C4d's issue 8) the kinds' times key by key, each kind's newest, a row with none giving its own kind at
// its time, so a content read one space saw merged into a details read another saw stays a read: lens.js alarmOf still
// calls a sensitive file's read an alert once its alert has left the space's list), the newest `last`, its `did`,
// sensitive or gone if either is. ((MERGE-2M2c1, ENG-2C8's rows; REV-ENG-2C) A merged row keeps who made its touches: the
// run of the newer touch (the shown space's at a tie), each kind's run with that kind's time, the kinds whose run isn't the
// row's in an object after it, as the engine sends them; the kinds object goes before the run, never over it.)
function mergeEntry(a, b) {
  const out = { ...a }, who = new Map((Array.isArray(a.who) ? a.who : []).map(w => [whoKey(w), [...w]]));
  for (const w of Array.isArray(b.who) ? b.who : []) {
    const k = whoKey(w), had = who.get(k);
    if (!had) { who.set(k, [...w]); continue; }
    const ka = kindsOfRow(had), kb = Array.isArray(w) ? kindsOfRow(w) : null, newer = (Number(w[3]) || 0) > (Number(had[3]) || 0);
    const run = newer ? runOfRow(w) : runOfRow(had);
    let m = null, kr = null;
    if (ka !== null || kb !== null) {
      m = ka !== null ? { ...ka } : { [had[1]]: Number(had[3]) || 0 };
      const add = kb !== null ? kb : { [w[1]]: Number(w[3]) || 0 }, by = {};
      for (const q in m) by[q] = runOfKind(had, q);
      for (const q in add) { const t = Number(add[q]); if (!(Number(m[q]) >= t)) { m[q] = add[q]; by[q] = runOfKind(w, q); } }
      for (const q in by) if (typeof by[q] === "string" && by[q] !== run) (kr ??= {})[q] = by[q];
    }
    const n = (Number(had[2]) || 0) + (Number(w[2]) || 0), t = Math.max(Number(had[3]) || 0, Number(w[3]) || 0);
    had.length = 2;
    had.push(n, t);
    if (m !== null) had.push(m);
    had.push(run);
    if (kr !== null) had.push(kr);
  }
  out.who = [...who.values()];
  if ((Number(b.last) || 0) > (Number(a.last) || 0)) { out.last = b.last; if (b.did) out.did = b.did; }
  if (b.sensitive) out.sensitive = true;
  if (b.gone) out.gone = true;
  return out;
}
const runOf = p => p?.run ?? null;
// ((CLOSE-RUNS, REV-ENG-2C9's finding 4: changes-protocol.md "The review of ENG-2C9") Process entry A (the merged picture's,
// a copy) with the runs that entry B of the same id lists and A doesn't, by key, after A's own: an outsider circle in one
// space has the id of the family's own circle in another, and each lists the runs its own rows name, so the rows an added
// space brings name runs only its entry lists. A itself when B adds none.
function mergeRuns(a, b) {
  if (!Array.isArray(b?.runs) || !b.runs.length) return a;
  const have = new Set((Array.isArray(a.runs) ? a.runs : []).map(r => r?.key)), more = b.runs.filter(r => r && typeof r.key === "string" && !have.has(r.key));
  return more.length ? { ...a, runs: [...(Array.isArray(a.runs) ? a.runs : []), ...more] } : a;
}
// The view's spaces: SHOWN (the picture shown, raw) and ADDED ([{id, name, pic}] each added space's newest picture, in the
// order they were added; one with no picture yet is in `spaces` with no files). Returns the merged picture (a new object;
// SHOWN itself untouched), or SHOWN when nothing is added.
export function joinPics(shown, added = []) {
  if (!shown || !added.length) return shown;
  const base = shown.space?.folder ?? null, home = homeOf(shown), tmp = tmpOf(shown), id0 = shown.space?.id ?? null;
  const spaces = [{ id: id0, name: shown.space?.name ?? id0, folder: base, key: "" }];
  const files = [...(shown.files ?? [])], outside = [...(shown.outside ?? [])];
  const byPath = new Map(), procs = [], seen = new Set();
  files.forEach((e, i) => { if (e && typeof e.path === "string") byPath.set(e.path, ["files", i]); });
  outside.forEach((e, i) => { if (e && typeof e.path === "string") byPath.set(e.path, ["outside", i]); });
  const lists = { files, outside };
  // ((CLOSE-RUNS, REV-ENG-2C9's finding 4) Each process's place in PROCS by id: an added space's entry of a kept id gives
  // it the runs it lists by key (mergeRuns).)
  const at = new Map();
  for (const p of shown.procs ?? []) { if (!p || seen.has(String(p.id))) continue; seen.add(String(p.id)); at.set(String(p.id), procs.length); procs.push({ ...p, space: id0 }); }
  const agents = new Set(agentIds(byIdOf(shown.procs ?? [])).ids);
  const alerts = [...(shown.alerts ?? [])], alertSeen = new Set(alerts.map(a => `${a?.path}\u0000${a?.proc}\u0000${a?.at}`));
  let unseen = Number(shown.unseen) || 0, missed = Number(shown.missed) || 0, hidden = Number(shown.hidden_reads) || 0;
  // ((R2F-c, E9) The touched entries each picture left out (its budget), summed as the counts above.)
  let filesLeft = Number(shown.files_left) || 0, outsideLeft = Number(shown.outside_left) || 0;
  // ((SHOW-M, show-contract.md §5) What each space holds back (`held`), summed as hidden_reads.)
  const held = heldOf(shown);
  const joined = [];
  for (const a of added) {
    const pic = a?.pic ?? null, sp = pic?.space ?? {}, folder = sp.folder ?? a?.folder ?? null;
    const sid = a?.id ?? sp.id ?? null;
    if (!sid || sid === id0 || spaces.some(s => s.id === sid)) continue;
    spaces.push({ id: sid, name: sp.name ?? a?.name ?? sid, folder, key: folder ? spell(folder, base, home, tmp) : null });
    if (!pic) { joined.push({ id: sid, seq: null, run: null }); continue; }
    joined.push({ id: sid, seq: Number.isFinite(Number(pic.seq)) ? Number(pic.seq) : null, run: runOf(pic) });
    const h = homeOf(pic) ?? home, t = tmpOf(pic) ?? tmp, respell = p => { const x = absOf(p, folder, h, t); return x === null ? null : spell(x, base, home, tmp); };
    for (const e of [...(pic.files ?? []), ...(pic.outside ?? [])]) {
      if (!e || typeof e.path !== "string") continue;
      const path = respell(e.path);
      if (path === null || path === "") continue;
      const at = byPath.get(path);
      if (at) { lists[at[0]][at[1]] = mergeEntry(lists[at[0]][at[1]], e); continue; }
      // (Inside the shown space's folder: one of its own files, spelled from its folder; else outside it.)
      const into = path.startsWith("/") || path.startsWith("~") || path.startsWith("$TMPDIR") ? outside : files;
      into.push({ ...e, path, space: sid });
      byPath.set(path, [into === files ? "files" : "outside", into.length - 1]);
    }
    // ((MOD-2C4g, REV-MOD-2C4f: an added space's touches rippled into the shown space's project row) Its processes' places,
    // trail, files and `at` re-spelled as its files are, so flow.js finds their rows (rowFor: an added space's `b.txt` was
    // the shown space's `b.txt`, or its "" row): their ripples run to the added space's own rows. One that can't be made
    // absolute (no home or temp folder to spell it by) is left out.)
    const at0 = p => { const q = typeof p === "string" ? respell(p) : null; return q === null ? undefined : q; };
    const steps = list => Array.isArray(list) ? list.flatMap(x => { if (!Array.isArray(x) || typeof x[0] !== "string") return [x]; const q = at0(x[0]); return q === undefined ? [] : [[q, ...x.slice(1)]]; }) : list;
    for (const id of agentIds(byIdOf(pic.procs ?? [])).ids) agents.add(id);
    for (const p of pic.procs ?? []) {
      if (!p) continue;
      if (seen.has(String(p.id))) { const i = at.get(String(p.id)); if (i !== undefined) procs[i] = mergeRuns(procs[i], p); continue; }
      seen.add(String(p.id));
      at.set(String(p.id), procs.length);
      procs.push({ ...p, space: sid, places: steps(p.places), trail: steps(p.trail), files: steps(p.files), at: typeof p.at === "string" ? at0(p.at) ?? null : p.at ?? null });
    }
    for (const x of pic.alerts ?? []) {
      const path = x && typeof x.path === "string" ? respell(x.path) : null, k = `${path}\u0000${x?.proc}\u0000${x?.at}`;
      if (path === null || alertSeen.has(k)) continue;
      alertSeen.add(k); alerts.push({ ...x, path });
    }
    unseen += Number(pic.unseen) || 0; missed += Number(pic.missed) || 0; hidden += Number(pic.hidden_reads) || 0;
    filesLeft += Number(pic.files_left) || 0; outsideLeft += Number(pic.outside_left) || 0;
    const ph = heldOf(pic);
    for (const k of HELD_KEYS) held[k] += ph[k];
  }
  return { ...shown, space: { ...shown.space, joined }, spaces, files, outside, procs, alerts, unseen, missed, hidden_reads: hidden, files_left: filesLeft, outside_left: outsideLeft, held, agents };
}
// ((SHOW-M, show-contract.md §3) A picture's held-back counts ({others, backups, idle}: what its space's record holds
// back while their Show switches are off), each a count (a missing or bad one 0). ((MOD-2C4c) And devices' touches.)
// ((MERGE-2M2c1, ENG-2C6's item 4) And the folders opened while Watch › File details is off (held.details).)
export const HELD_KEYS = ["others", "backups", "idle", "devices", "details"];
export const heldOf = pic => Object.fromEntries(HELD_KEYS.map(k => { const v = Number(pic?.held?.[k]); return [k, Number.isFinite(v) && v > 0 ? Math.floor(v) : 0]; }));
// What a tab's + / ✕ shows: "add" (its + on hover), "added" (its ✕), or null (none: the tab shown, Whole Mac, or the
// view shows Whole Mac). JOINED: the ids added to this view.
export const joinMark = (tab, joined, hereMac) => !tab || tab.here || tab.mac || hereMac ? null : joined?.includes(tab.id) ? "added" : "add";
// The spaces to poll in the background: every tab's but the one shown (the view's own loop asks for it) and those comet
// can't ask (another machine's); added ones first, so their pictures come first.
export function pollIds(tabs, here, joined = []) {
  const ids = (tabs ?? []).filter(t => t && t.id && t.id !== here && !t.remote).map(t => t.id);
  return [...joined.filter(id => ids.includes(id)), ...ids.filter(id => !joined.includes(id))];
}
