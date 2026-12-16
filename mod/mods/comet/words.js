// What comet says in words: the hint line's text for whatever the pointer
// is on (DESIGN.md §2: "~/.ssh/id_ed25519 · read 4 s ago by cat (pid 5120),
// which kiro ran · outside rift"), and what the Inspector lists. Plain data
// in, plain data out: no Herdr calls.
import { DIM, RED, ago, clock, num, timeOfDay, baseName, touchColor } from "./look.js";
import { procColor } from "./hues.js";
import { plain, shellOf, wrapperOf, foldOf, isRoot, leadOf } from "./comets.js";
// ((SHOW-M5) A late process's real end (its `ended` moved to its arrival).)
import { realEnd } from "./history.js";
import { movedAway, alertsThrough } from "./lens.js";

export const DID = { read: "read", write: "written", new: "made" };
// A layout's name on screen: the ram layout is CATALYST, as its own strip says (the owner, Dec 10 2026: "The
// project is called CATALYST right. So it should say that instead"); any other as Herdr names it.
export const layoutWord = name => (name === "ram" ? "CATALYST" : String(name ?? ""));
// Control characters (a file name may hold a bell or a newline) drawn as
// their Unicode pictures, so a name stays on one line and shows them.
export const shown = s => String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, ch => ch === "\u007f" ? "\u2421" : String.fromCharCode(0x2400 + ch.charCodeAt(0)));
const said = ms => { const a = ago(ms); return a === "now" ? "just now" : `${a} ago`; };
const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
// How many files a folder holds as comet-core counted them: "2,341 files"; "100,000+ files" (it stopped
// counting there: at least that many); a folder it didn't count (count null: its counting budget ran out).
export const files = it => it?.count == null ? "files not counted" : `${num(it.count)}${it.more ? "+" : ""} ${it.count === 1 && !it.more ? "file" : "files"}`;
// When a box was deleted: its time, or only that it was (a folder's `gone` may be true).
const deleted = (g, now) => typeof g === "number" ? `deleted ${said(now - g)}` : "deleted";

// The picture's circles by id.
export const procsById = pic => new Map((pic?.procs ?? []).map(p => [p.id, p]));
// A circle's ancestors below its terminal's shell, farthest first (kiro › bash).
export function chain(pr, byId) {
  const out = [];
  for (let up = byId.get(pr.parent), n = 0; up && n < 64; up = byId.get(up.parent), n++) out.unshift(up);
  // The terminal's own shell (a circle with no parent) isn't named.
  if (out.length && !out[0].parent) out.shift();
  return out;
}
// Who: "cat (pid 5120), which kiro ran".
export function who(pr, pic, byId = procsById(pic)) {
  if (!pr) return "a process that's gone";
  const base = `${shown(pr.name)} (pid ${pr.pid})`, up = chain(pr, byId);
  if (pr.outside) return `${base}, from outside ${shown(pic?.space?.name ?? "this space")}`;
  if (up.length) return `${base}, which ${shown(up[0].name)} ran${pr.agent ? "" : " in your terminal"}`;
  return pr.agent ? `${base}, in ${shown(pr.agent)}'s terminal` : `${base}, in your terminal`;
}
// ((SHOW-M, §4.7) Another account's process PR in words: its name, its account, its last touch ("read src/main.rs 2 s ago").)
const DID_VERB = { read: "read", write: "wrote", new: "made", gone: "deleted" };
export function accountWords(pr, pic, now) {
  let at = typeof pr?.at === "string" ? pr.at : null, t = null;
  const tr = Array.isArray(pr?.trail) ? pr.trail[pr.trail.length - 1] : null;
  if (Array.isArray(tr) && typeof tr[0] === "string") { at = tr[0]; t = Number(tr[1]); }
  let did = null;
  if (at) for (const e of [...(pic?.files ?? []), ...(pic?.outside ?? [])]) if (e?.path === at) { const w = (e.who ?? []).find(x => Array.isArray(x) && x[0] === pr.id); did = w?.[1] ?? e.did ?? null; if (!Number.isFinite(t)) t = Number(w?.[3] ?? e.last); break; }
  const last = at ? `, ${DID_VERB[did] ?? "touched"} ${shown(at)}${Number.isFinite(t) ? ` ${said(now - t)}` : ""}` : "";
  return `${shown(pr.name)}, run by the account ${shown(pr.account)}${last}`;
}
// ((MOD-2C4, TRUTH-2C's finding 5; MOD-2C4c, ENG-2C4's engine 3c39cc2: changes-protocol.md "The truth check's engine
// findings" 4) The file a process runs, as the engine names it: `exe`, the path it was started by (the Mac; for a `#!`
// script its interpreter as the line names it), `real`, that file through its links (Linux sends this alone), `script`,
// the `#!` script it runs: "/opt/homebrew/bin/eza → …/Cellar/eza/0.23.5/bin/eza" (the folders both start with said once
// as …, when that's more than / or ~), a path once when it's its own real path, the script first ("~/w/run.sh, a script
// run by /usr/bin/env"); null when the picture names none.
const elide = (a, b) => {
  const A = a.split("/"), B = b.split("/");
  let i = 0;
  while (i < A.length - 1 && i < B.length - 1 && A[i] === B[i]) i++;
  // (At least one named folder: "/opt/homebrew" or "~/.local" said once; "/" or "~" alone are no shorter as "…".)
  return i >= 2 && B.slice(0, i).join("/").length > 1 ? `\u2026/${B.slice(i).join("/")}` : b;
};
const pathOf = x => typeof x === "string" && x ? x : null;
export function binWords(pr) {
  const exe = pathOf(pr?.exe), real = pathOf(pr?.real), script = pathOf(pr?.script);
  const bin = exe && real && real !== exe ? `${shown(exe)} \u2192 ${shown(elide(exe, real))}` : exe ?? real ? shown(exe ?? real) : null;
  if (script) return bin ? `${shown(script)}, a script run by ${bin}` : `${shown(script)}, a script`;
  return bin;
}
// ((MOD-2C4c, DESIGN-2C's C5) The same as the process Inspector's "runs" row: its parts in order, a chevron between
// each (draw.js rowOf): the script, the path it was started by, its real file (said as binWords says it); [] when none.
export function binParts(pr) {
  const exe = pathOf(pr?.exe), real = pathOf(pr?.real), script = pathOf(pr?.script), out = [];
  if (script) out.push(shown(script));
  if (exe) out.push(shown(exe));
  if (real && real !== exe) out.push(shown(exe ? elide(exe, real) : real));
  return out;
}
// How many touches a box's record has (its who list), and the latest toucher.
const touches = e => (e?.who ?? []).reduce((a, w) => a + (w[2] ?? 0), 0);
const latest = (e, byId) => byId.get(e?.who?.[0]?.[0]);
// ((MOD-2C4c, changes-protocol.md "The truth check's engine findings" 3) What its newest toucher did to a device's entry E
// (Settings › Show › Devices on): "its details read" when that's all it did ([id, "read", 1, T, {details: T}]), else its
// kind's word ("read", "written", "made"), "deleted" once it's gone.)
export function deviceDid(e) {
  if (e?.gone != null && e.gone !== false) return movedAway(e) ? "moved away" : "deleted";
  const w = Array.isArray(e?.who) ? e.who.find(x => Array.isArray(x)) : null, o = w && w[4] && typeof w[4] === "object" ? w[4] : null;
  if (o && Object.keys(o).length === 1 && o.details !== undefined) return "its details read";
  return DID[w?.[1] ?? e?.did] ?? "touched";
}

// ((MOD-2C4b, the lead's item 5: round 3's V7, "~/projects/ · listed 1 s ago by eza (pid 7311): …") A folder row's own
// touches in words, after its name, as a file's box says them (hintFor, DESIGN.md §2): what its toucher BY (the row's,
// its colour's and icon's; else the newest) did to it, when and who it is ("eza (pid 7311), in your terminal"), then the
// others that touched it, newest first (two, then "+N more"), then its removal when no toucher's kinds hold it. A who
// row's kinds are its kinds' times (its fifth field) where it has them (rm's [id, "write", 1, T, {read, gone}]: "listed
// and removed"), else its own kind. LATE: its row says the real time after (main.js lateWords), so no "ago" here. E: the
// folder's own entry; null when it has no who row.
// ((MOD-2C4c, ENG-2C4's engine 3c39cc2: changes-protocol.md "The truth check's engine findings" 1-2) A listing (kind
// read) and a details read (kind details: [id, "read", 1, T, {details: T}]) said apart; a folder made (new) "made"; a
// move's old name (the mover's mark, [id, "write", 0, T, {gone: T}]: a gone that counts nothing) "moved away", a removal
// (rmdir, rm -r: counted) "removed".)
const FOLDER_DID = { read: "listed", details: "its details read", write: "written", new: "made", gone: "removed" };
const FOLDER_KINDS = ["read", "details", "write", "new", "gone"];
export function folderWords(e, by, pic, now, late = false) {
  const byId = procsById(pic), rows = (Array.isArray(e?.who) ? e.who : []).filter(w => Array.isArray(w) && typeof w[0] === "string");
  if (!rows.length) return null;
  const kindsOf = w => {
    const t = w[4] && typeof w[4] === "object" ? FOLDER_KINDS.filter(k => Number.isFinite(Number(w[4][k]))) : [];
    return t.length ? t : FOLDER_DID[w[1]] ? [w[1]] : [];
  };
  // (A gone row that counts nothing is a move's mark: its name moved away, nothing removed.)
  const word = (w, k) => k === "gone" && Number(w[2]) === 0 ? "moved away" : FOLDER_DID[k];
  // (Each program once: its newest row.)
  const by1 = new Map();
  for (const w of rows) { const had = by1.get(w[0]); if (!had || (Number(w[3]) || 0) > (Number(had[3]) || 0)) by1.set(w[0], w); }
  const list = [...by1.values()].sort((a, b) => (Number(b[3]) || 0) - (Number(a[3]) || 0));
  const first = by1.get(by) ?? list[0], rest = list.filter(w => w !== first);
  const did = w => kindsOf(w).map(k => word(w, k)).join(" and ") || "touched";
  const when = w => late || !Number.isFinite(Number(w[3])) ? "" : ` ${said(now - Number(w[3]))}`;
  const name = w => { const pr = byId.get(w[0]); return pr ? `${shown(pr.name)} (pid ${pr.pid})` : "a process that's gone"; };
  let out = `${did(first)}${when(first)} by ${who(byId.get(first[0]), pic, byId)}`;
  for (const w of rest.slice(0, 2)) out += `; ${did(w)}${when(w)} by ${name(w)}`;
  if (rest.length > 2) out += `; +${num(rest.length - 2)} more`;
  if (e.gone != null && e.gone !== false && !list.some(w => kindsOf(w).includes("gone"))) out += ` \u00b7 ${typeof e.gone === "number" && !late ? `removed ${said(now - e.gone)}` : "removed"}`;
  return out;
}

// The hint line for item IT of layout L (picture PIC, NOW on its clock):
// { text, click } (what a click does).
export function hintFor(it, pic, now) {
  const byId = procsById(pic), space = shown(pic?.space?.name ?? "this space");
  const click = "show in Inspector";
  if (!it) return null;
  if (it.kind === "circle") {
    const pr = it.pr, state = pr.running ? `running ${clock(now - pr.started)}` : `ended ${said(now - (realEnd(pr) ?? now))}`;
    const many = (pr.count ?? 1) > 1 ? ` · ${num(pr.count)} like it` : "";
    // ((SHOW-M, show-contract.md §4.7) Another account's program (Other accounts' programs on): "mdworker_shared, run by the
    // account _spotlight, read src/main.rs 2 s ago"; one of the owner's run as another account (sudo) says it after.)
    if (typeof pr.account === "string" && pr.account && pr.outside) return { text: accountWords(pr, pic, now), click };
    const as = typeof pr.account === "string" && pr.account ? ` · run by the account ${shown(pr.account)}` : "";
    if (pr.idle === true && !pr.at) return { text: `${shown(pr.name)} · ${idleWords(pr, now)}: nothing in its terminal touched a file yet${as}`, click };
    // ((MOD-2C4) Its binary first when the engine names it: "eza · /opt/homebrew/bin/eza → … · pid 7311, in your terminal".)
    const bin = binWords(pr), w = who(pr, pic, byId), base = `${shown(pr.name)} (pid ${pr.pid})`;
    const lead = bin ? `${shown(pr.name)} \u00b7 ${bin} \u00b7 pid ${pr.pid}${w.startsWith(base) ? w.slice(base.length) : ""}` : w;
    return { text: `${lead}${as} · ${state}${many}${pr.at ? ` · on ${shown(pr.at)}` : ""}`, click };
  }
  const e = it.entry ?? {}, path = shown(it.path);
  const last = latest(e, byId), by = e.did && last ? ` by ${who(last, pic, byId)}` : "";
  const when = e.did ? `${DID[e.did] ?? e.did} ${said(now - (e.last ?? now))}${by}` : "not touched while watched";
  const n = touches(e), times = n > 1 ? ` · ${plural(n, "touch", "touches")}` : "";
  // ((MOD-2C4d, issue 11) A move's old name moved away, not deleted.)
  const gone = e.gone ? ` · ${movedAway(e) ? `moved away${typeof e.gone === "number" ? ` ${said(now - e.gone)}` : ""}` : deleted(e.gone, now)}` : "";
  const alert = it.sensitive || e.sensitive ? " · sensitive: reading or writing it is an alert" : "";
  // (H1) What it has left to live: its ticks (layout.js keepVisible).
  // ((H2) At 0, kept on the map while the pointer names it: view.js held.)
  const left = it.held ? ` · ${plural(0, "tick")} left · stays while you point at it` : e.did && Number.isFinite(it.ticks) ? ` · ${plural(Math.ceil(it.ticks), "tick")} left` : "";
  if (it.kind === "file") return { text: `${path} · ${when}${times}${left}${gone}${alert}`, click };
  if (it.kind === "card") return { text: `${path}/ · ${files(it)}${e.did ? ` · ${when}` : ""}${left}${gone}`, click };
  if (it.kind === "folded") {
    const many = it.count == null ? "folded · comet-core didn't count its files" : `${files(it)}, folded`;
    return { text: `${path}/ · ${many}${e.did ? ` · ${when}` : ""}${times}${left}${gone}`, click };
  }
  if (it.kind === "out") {
    const group = it.count ? ` · ${plural(it.count, "file")} in it` : "";
    return { text: `${path}${group} · ${when}${times}${left}${gone}${alert} · outside ${space}`, click };
  }
  // The strip "elsewhere" (a folder entered): a file, a folded folder, or a folder's touched files together.
  if (it.kind === "else") {
    const where = ` · elsewhere in ${space}`;
    if (it.group) return { text: `${path}/ · ${plural(it.touched, "touched file")} in it · ${when}${gone}${where}`, click };
    if (it.folder) return { text: `${path}/ · ${it.count == null ? "folded · comet-core didn't count its files" : `${files(it)}, folded`} · ${when}${times}${gone}${where}`, click };
    return { text: `${path} · ${when}${times}${gone}${alert}${where}`, click };
  }
  return null;
}

// What the Inspector shows for a circle.
export function inspectProc(pr, pic, L, now) {
  const byId = procsById(pic), up = chain(pr, byId), space = pic?.space ?? {};
  const color = procColor(pr);
  const argv = pr.argv ?? [];
  const words = argv.length ? [baseName(argv[0]), ...argv.slice(1)] : [pr.name];
  const more = (pr.argc ?? argv.length) > argv.length ? ` \u2026 (+${num(pr.argc - argv.length)})` : "";
  const tab = pr.tab == null ? null : /^\d+$/.test(String(pr.tab)) ? `tab ${pr.tab}` : shown(pr.tab);
  const rows = [["pid", [String(pr.pid)]]];
  // ((MOD-2C4c, DESIGN-2C's C5; changes-protocol.md "The truth check's engine findings" 4) The file it runs.)
  const runs = binParts(pr);
  if (runs.length) rows.push(["runs", runs]);
  if (up.length) rows.push(["parent", up.map(p => shown(p.name))]);
  if (tab) rows.push(["tab", [shown(space.name ?? ""), tab]]);
  rows.push(["started", [timeOfDay(pr.started)]]);
  if (!pr.running && pr.ended) rows.push(["ended", [`${said(now - realEnd(pr))}`]]);
  const kids = (pic?.procs ?? []).filter(p => p.parent === pr.id)
    .sort((a, b) => Number(b.running) - Number(a.running) || a.started - b.started)
    .map(p => ({ id: p.id, name: shown(p.name), count: p.count ?? 1, running: Boolean(p.running), color: procColor(p) }));
  const files = (pr.files ?? []).map(([path, count, last]) => {
    const it = L?.where?.(path) ?? null, did = it?.did ?? it?.entry?.did ?? null;
    // ((FXJ) In tree mode L.where gives a tree row: its toucher by process id (`by`), its colour as `color`, sensitive as
    // `sens`; a box gives its toucher's colour as `by`. Before, a comet picked in tree mode coloured its files with a
    // process id, which Herdr refuses.)
    const row = String(it?.id ?? "").startsWith("row:");
    // ((M5, the lead's ruling: checklist 58) In tree mode written from where the tree places it (~/…, $TMPDIR/…, /…).)
    const view = L?.places?.abs && L?.places?.show ? L.places.show(L.places.abs(path)) : path;
    return { path, name: shown(view) + (it?.kind === "folded" && !String(path).endsWith("/") ? "/" : ""), count, last, ago: ago(now - last),
      color: (row ? it.sens : it?.sensitive) ? RED : (row ? it.color ?? null : touchColor(it)) ?? DIM, out: it?.kind === "out" || /^[~$/]/.test(String(path)), it };
  });
  return {
    kind: "proc", id: pr.id, title: shown(pr.name), color, running: Boolean(pr.running), count: pr.count ?? 1,
    time: clock((pr.running ? now : (realEnd(pr) ?? now)) - pr.started),
    command: `$ ${words.map(shown).join(" ")}${more}`, rows,
    read: { n: pr.read ?? 0, out: pr.read_out ?? 0 }, written: { n: pr.written ?? 0, out: pr.written_out ?? 0 },
    last30: { read: pr.last30?.read ?? [], written: pr.last30?.written ?? [] },
    children: kids, files, outside: Boolean(pr.outside),
  };
}

// What the Inspector shows for a box: a file, a folder, an outside box.
export function inspectBox(it, pic, now) {
  const byId = procsById(pic), e = it.entry ?? {};
  const color = it.sensitive ? RED : touchColor(it) ?? DIM;
  const rows = [];
  const folder = it.kind === "card" || it.kind === "folded" || (it.kind === "else" && it.folder);
  if (it.kind === "else" && it.group) rows.push(["touched", [`${plural(it.touched, "file")} in it`]]);
  else if (folder) rows.push(["files", [it.count == null ? "not counted" : `${num(it.count)}${it.more ? "+" : ""}`]]);
  else if (it.count) rows.push(["files", [num(it.count)]]);
  if (e.did) rows.push(["last", [`${DID[e.did] ?? e.did} ${said(now - e.last)}`]]);
  const n = touches(e);
  if (n) rows.push(["touched", [`${plural(n, "time")}`]]);
  if (e.gone) rows.push([movedAway(e) ? "moved away" : "deleted", [typeof e.gone === "number" ? said(now - e.gone) : "while watched"]]);
  if (it.sensitive) rows.push(["alert", ["a sensitive file"]]);
  if (it.kind === "out") rows.push(["where", [`outside ${shown(pic?.space?.name ?? "")}`]]);
  if (it.kind === "else") rows.push(["where", [`elsewhere in ${shown(pic?.space?.name ?? "")}`]]);
  const whoRows = (e.who ?? []).map(([id, did, count, last]) => {
    const pr = byId.get(id);
    return { id, name: pr ? shown(pr.name) : "gone", pid: pr?.pid ?? null, did, count, last, ago: ago(now - last),
      color: pr ? procColor(pr) : DIM, word: DID[did] ?? did, known: Boolean(pr) };
  });
  return { kind: it.kind, path: it.path, title: shown(it.kind === "out" ? it.path : baseName(it.path)) + (folder ? "/" : ""),
    full: shown(it.path), color, did: e.did ?? null, rows, who: whoRows, folded: it.kind === "folded" };
}

// The Inspector with nothing picked (contract.md, Dec 10 ~05:10): the comets on screen, the map's and the strip's
// (L's circles), as a family tree: each under the nearest one it came from that's on screen (Kiro, then what it ran,
// indented); at each level the running ones first, then in the order they started. A row: its hue, its name and
// count, how long it has run, and what it's doing now: the kind of its touch of its last file (`at`) and that file.
// ((CUR, the owner's bar: "wrappers folded", always on in tree mode) A process that only runs others: it touched no file
// itself (no place, no file of its own) and isn't an agent (a terminal's or an agent's own shell, the sh round each
// command, node or bun running a tool). In tree mode the process Inspector leaves it out, its children hanging from its
// nearest shown ancestor (as the reference, manim/real_view.py procs(), shows no bash rows).
// ((SHOW-M, show-contract.md §4.4-4.5) Today's one rule split in two: a terminal's shell (an entry with no parent and a
// terminal, or `shell: true` while Shells and idle terminals is on) folds while that switch is off (FOLD.shells: the
// picture's show.shells), every other wrapper while Settings › Show › Wrappers is off (FOLD.wrappers: shared
// comet.show.wrappers); each on, it has its row, its hue and its children under it.)
// (comets.js shellOf, wrapperOf, foldOf: there so hues.js reads them without importing this file.)
export { shellOf, wrapperOf, foldOf };
// ((SHOW-M, §4.4) An idle terminal's entry's words in the Inspector: "idle 12 min", how long its terminal has been open.)
export const idleWords = (pr, now) => `idle ${ago(Math.max(0, now - (Number(pr?.started) || now)))}`;
export function inspectSpace(pic, now, L = null, o = {}) {
  const space = pic?.space ?? {}, byId = procsById(pic);
  // ((M1) In tree mode every shown process (flow.js L.comets), not only those with a cable's head now.)
  // ((CUR) Less the wrappers in tree mode: wrapperOf.)
  // ((SHOW-M) Folding as the picture's own show.shells and comet.show.wrappers (O.wrappers) say.)
  const fold = foldOf(pic, o.wrappers);
  const circles = [...(L?.comets ?? L?.circles ?? []), ...(L?.strip?.circles ?? [])].filter(c => c?.pr && !(L?.mode === "tree" && wrapperOf(c.pr, fold, byId)));
  const on = new Map(circles.map(c => [c.id, c]));
  // ((SHOW-M4, BASH-T's bug 4) A family with no parent known in an agent's terminal under the agent (comets.js leadOf).)
  const upOf = id => {
    let top = id;
    for (let u = byId.get(id)?.parent, n = 0; u && n < 64; u = byId.get(u)?.parent, n++) { if (on.has(u)) return u; if (byId.has(u)) top = u; }
    const l = isRoot(byId.get(id), byId) ? null : leadOf(byId.get(top), byId);
    return l !== null && on.has(l) ? l : null;
  };
  const kids = new Map();
  for (const c of circles) { const u = upOf(c.id); (kids.get(u) ?? kids.set(u, []).get(u)).push(c); }
  const order = list => [...list].sort((a, b) => Number(Boolean(b.pr.running)) - Number(Boolean(a.pr.running)) || (a.pr.started ?? 0) - (b.pr.started ?? 0) || (a.id < b.id ? -1 : 1));
  const rows = [], seen = new Set();
  // ((TRACK-2C) In a narrowed view (L.lens with its target, lens.js narrowLens) a dim row (one the target came from, not
  // the target) names the process and how long it ran, not what it's doing: its file is no part of the target.)
  const narrow = Boolean(L?.lens?.procs);
  const row = (c, depth) => {
    const pr0 = c.pr, pr = narrow && c.dim && pr0.at ? { ...pr0, at: null } : pr0, e = pr.at ? L?.where?.(pr.at)?.entry ?? null : null;
    const mine = (Array.isArray(e?.who) ? e.who : []).find(w => Array.isArray(w) && w[0] === pr.id);
    // ((SHOW-M) An idle terminal's entry reads "idle" where a file would be, its time column how long its terminal has been
    // open (12:00; the hover words "zsh · idle 12 min"); another account's process names it.)
    const idle = pr.idle === true && !pr.at;
    return { id: pr.id, depth, name: shown(pr.name), count: pr.count ?? 1, running: Boolean(pr.running), color: c.color ?? procColor(pr),
      dim: Boolean(c.dim), strip: Boolean(c.strip), time: clock((pr.running ? now : (realEnd(pr) ?? now)) - (pr.started ?? now)),
      did: pr.at ? mine?.[1] ?? e?.did ?? null : null, file: pr.at ? shown(baseName(pr.at)) : idle ? "idle" : null, path: pr.at ?? null,
      ...(idle ? { idle: true } : {}), ...(typeof pr.account === "string" && pr.account ? { account: shown(pr.account) } : {}) };
  };
  const walk = (u, depth) => { for (const c of order(kids.get(u) ?? [])) { if (seen.has(c.id)) continue; seen.add(c.id); rows.push(row(c, depth)); walk(c.id, depth + 1); } };
  walk(null, 0);
  // ((TRACK-2C) A narrowed view's: its target's alerts alone (lens.js alertsThrough).)
  return { kind: "space", title: shown(space.name ?? ""), procs: rows, alerts: alertsThrough(pic, L?.lens).length, unseen: pic?.unseen ?? 0 };
}
