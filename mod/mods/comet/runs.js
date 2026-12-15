// ((CLOSE-RUNS, Dec 15 2026; changes-protocol.md parts ENG-2C8 to ENG-2C13) Which run made a touch, and the command it
// belongs to. comet-core puts every run of one program name under one parent in one circle, named by its newest run and
// dated by its earliest shown one, so a circle can't say which of its runs touched a file. Each who row names the key of
// the run that made its newest touch (`pid@ms`: a name, never a time), and each circle lists `runs`: its shown runs
// ({key, up?, started, ended?, argc, argv, exe?, real?, script?}), then the runs no circle shows that a sent row names or
// that started a run listed ({key, up?, ended?, argc, argv: its first two words, "shown": false}); every key in a picture
// has one entry.
// - The run table: each key's entry and the circle that lists it. A Book keeps one from the circles each answer sets and
//   lets go (changes.js Book.hand: pic.delta.procs's set and gone), never built again from every circle of every answer
//   (a busy git circle's entry is 123-317 KB of a changes answer: REV-ENG-2C9's finding 2); a whole picture builds it.
// - The walk (runWalk: a run's top, the command a terminal's shell or an agent started): from the key up through each
//   run's `up` while the picture has an entry for it. It stops at an agent's process (its own top, and so is each tool
//   it runs without a shell), and below a terminal's shell, below another space's family root (an outsider circle with
//   no parent and no `/` in its id: another space's terminal shell, another account's root, a process first seen
//   without its parent), below an agent's tool shell (a shell whose run an agent's process started) and below an agent's
//   process. A key the picture has no entry for is its own top; `up` may be missing (not known), and the walk stops there.
//   So a close kept across an engine restart can reopen at its own command's next touch: the new engine never saw a
//   starter that ended before it started, so the run it started has no `up` and its top sits lower than at the close
//   (the keys still match; `make dev`'s `sh -c './server &'` ended: the server was make's at the close, its own after).
//   ((MERGE-2M2f, REV-CLOSE-RUNS' issue 2: the lead's call, the contract's walk kept for round 2c) And a terminal whose own
//   process is the build has no shell above it: `exec cargo build`, a pane started on a command, or a build already
//   running when comet-core starts (it gives such a process its terminal's family with no parent). The build is then
//   that family's root, taken for the terminal's shell (shellOf, as the contract's `root()`), so each of its steps is its
//   own top: a folder closed during it can reopen at the build's next step (its next rustc).
// - An agent's process: one of this space's agents (comets.js agentIds, by Herdr's agent for its terminal), one whose
//   program (`real`, the file it runs) sits in a folder named exactly `kiro-cli` (AGENT_FOLDERS: Kiro CLI 3.10 runs as
//   chat-cli-3.10.0, node and bun from ~/Library/Application Support/kiro-cli/; never a dot-folder or another folder
//   named after Kiro: the Kiro IDE's language server runs ~/.kiro/extensions/…/bin/java), or one named after an agent
//   (as plain() reads names) that the picture's terminals run or AGENT_PROGRAMS names: another space's circles come with
//   no `agent`.
// - The prompt's own programs (PROMPT_PROGRAMS) by a run's own command line: the program from argv[0]'s last part with a
//   leading `-` dropped (a run entry has no name; `-zsh` is zsh), the subcommand from argv[1]. A first word the engine
//   cut (over 256 characters, ending in `…`) is never one.
import { plain, shellName, shellOf, agentIds, byIdOf } from "./comets.js";

// ((MOD-2C4d, item 4: the lead's call with the owner, "yes I'm aligned with your suggestions") The programs his prompt runs
// on its own never reopen a folder closed by hand: round 2c has no shell hook, so they're known by program and subcommand
// (a program, its first argument; null: any run), and whatever they start (a git starship starts) with them. A typed
// `mise install` or `z foo` reopens as any program does. Their touches are still rows, counted inside the closed folder;
// nothing is hidden. Round 3's shell hook replaces the list. tree.js PROMPT_WORDS: Settings › Map's line.
export const PROMPT_PROGRAMS = Object.freeze([Object.freeze(["starship", null]), Object.freeze(["mise", "hook-env"]), Object.freeze(["zoxide", "add"])]);
// (The folders an agent's program runs from, each by its exact name (Kiro CLI's: no other agent's is known yet; one is
// added here by its exact name when it is), and the agents' programs known by name.)
export const AGENT_FOLDERS = Object.freeze(["kiro-cli"]);
export const AGENT_PROGRAMS = Object.freeze(["kiro-cli"]);
// (How far a walk goes at most: a chain of `up`s that loops never hangs it.)
export const WALK_MOST = 512;
// (TEST-ONLY counts, kept in the app: the runs put in a table (put), whole builds (whole), applied answers (applied).)
export const RUN_LOOKS = { put: 0, whole: 0, applied: 0 };

const lastPart = s => { const t = String(s ?? ""), i = t.lastIndexOf("/"); return i >= 0 ? t.slice(i + 1) : t; };

/** A run table: BY, each key's entry {r: the run, c: the circle listing it}; OF, each circle's keys (by its id); N, its
 * version (one more at every change). */
export class RunTable {
  constructor() { this.by = new Map(); this.of = new Map(); this.n = 0; }
  get size() { return this.by.size; }
  get(key) { return this.by.get(key); }
}
const NONE = new RunTable();
// (Circle C's runs put in table T, its keys kept by its id for the answers after.)
function put(T, c) {
  const list = c && typeof c.id === "string" && Array.isArray(c.runs) ? c.runs : null;
  if (list === null) return;
  const keys = [];
  for (const r of list) if (r && typeof r.key === "string") { T.by.set(r.key, { r, c }); keys.push(r.key); }
  RUN_LOOKS.put += keys.length;
  if (keys.length) T.of.set(c.id, keys);
}
/** The run table of circles PROCS (a picture's), built from every circle's runs, shown or not. */
export function runsWhole(procs) {
  const T = new RunTable();
  RUN_LOOKS.whole++;
  for (const c of Array.isArray(procs) ? procs : []) put(T, c);
  return T;
}
/** Table T (the picture's before) after an answer that set the circles SET and let go of those GONE (ids; BY: the circles
 * now, by id): the runs of every circle in either dropped, then those of each one set added (a run that moved from one
 * circle to another changes both). In place; T. */
export function runsApply(T, by, set, gone) {
  RUN_LOOKS.applied++;
  let n = 0;
  for (const ids of [gone, set]) for (const id of Array.isArray(ids) ? ids : []) {
    const keys = T.of.get(id);
    n++;
    if (!keys) continue;
    for (const k of keys) if (T.by.get(k)?.c?.id === id) T.by.delete(k);
    T.of.delete(id);
  }
  for (const id of Array.isArray(set) ? set : []) put(T, by.get(id));
  if (n) T.n++;
  return T;
}
// (The table a Book made for a picture's procs (by the array: a copy of the picture made with its spread, as treeHalf's,
// has the same), at its version then; and the tables built for pictures no Book marked, or marked before a change.)
const MARK = new WeakMap(), OWN = new WeakMap();
/** (changes.js Book.hand) Table T is the run table of the picture whose procs are PROCS, as it is now. */
export function runsMark(procs, T) { if (Array.isArray(procs) && T instanceof RunTable) MARK.set(procs, { T, n: T.n }); }
/** Picture PIC's run table: its Book's while that's as it was for PIC, else one built from PIC's own circles (once). */
export function runsOf(pic) {
  const procs = pic?.procs;
  if (!Array.isArray(procs)) return NONE;
  const m = MARK.get(procs);
  if (m !== undefined && m.T.n === m.n) return m.T;
  let o = OWN.get(procs);
  if (o === undefined || o.len !== procs.length) { o = { T: runsWhole(procs), len: procs.length }; OWN.set(procs, o); }
  return o.T;
}

/** Whether a program at path REAL (a circle's `real`) is an agent's: a folder on its way named exactly as one of
 * AGENT_FOLDERS (its last part is the file itself). */
export function agentByPath(real) {
  if (typeof real !== "string") return false;
  const parts = real.split("/");
  parts.pop();
  return parts.some(d => AGENT_FOLDERS.includes(d));
}
// (Picture procs' walk context: this space's agents (agentIds), the agents' names as plain() reads them.)
// ((CLOSE-2Cb, REV-MERGE-2M2f's issue 1) A joined view's merged picture names its agents (join.js `agents`: each space's own
// picture's agentIds): its processes can't say, since a circle both pictures have keeps the shown space's outsider entry,
// with no `agent`.)
const CTX = new WeakMap();
/** The walk's context for picture PIC: {ids: this space's agents' circles (a merged picture's: every joined space's),
 * named: the agents' names (plain)}. */
export function walkCtx(pic) {
  const procs = Array.isArray(pic?.procs) ? pic.procs : [];
  let A = CTX.get(procs);
  if (A !== undefined && A.len === procs.length) return A;
  const named = new Set(AGENT_PROGRAMS.map(plain));
  for (const p of procs) { const a = p && typeof p.agent === "string" ? plain(p.agent) : ""; if (a) named.add(a); }
  A = { ids: pic?.agents instanceof Set ? pic.agents : agentIds(byIdOf(procs)).ids, named, len: procs.length };
  CTX.set(procs, A);
  return A;
}
/** Whether circle C is an agent's process (A: walkCtx's): this space's agent, run from an agent's folder, or named after
 * an agent. */
// ((MERGE-2M2f, REV-CLOSE-RUNS' issue 1; CLOSE-2Cb, REV-MERGE-2M2f's issue 1) In a joined view the merged picture keeps the
// shown space's outsider entries for the ids both pictures have (join.js), so an added space's agent chain the shown space
// once saw has no `agent` there: agentIds over the merged processes took that space's build (its parents carrying no
// agent) for its agent, each rustc its own top, and missed an agent known by its terminal alone (aider as python3), whose
// every tool call then walked up to it, one top for the agent's whole session. So a merged picture's agents are each
// space's own (walkCtx); MERGE-2M2f's test in their place (no agent whose parent entry is an outsider's) missed the agent
// whose terminal's shell alone the shown space had seen.)
export function agentCircle(c, A) {
  if (!c || typeof c !== "object") return false;
  if (A.ids.has(c.id) || agentByPath(c.real)) return true;
  const n = plain(typeof c.name === "string" ? c.name : lastPart(c.id));
  return n !== "" && A.named.has(n);
}
/** Whether circle C is a family's root the walk stops below: a terminal's shell (comets.js shellOf), or another space's
 * (an outsider with no parent and no `/` in its id). */
export const rootCircle = c => Boolean(c) && (shellOf(c) || (c.outside === true && c.parent == null && typeof c.id === "string" && !c.id.includes("/")));
/** Whether run U ({r, c}: table T's entry) is an agent's tool shell: a shell whose run an agent's process started. */
export function toolShell(u, T, A) {
  if (!u || !shellName(u.c)) return false;
  const up = u.r?.up;
  return typeof up === "string" && agentCircle(T.get(up)?.c, A);
}
/** Whether run R (a run entry) is one of the prompt's own programs, by its own command line. */
export function promptRun(r) {
  const a = r && Array.isArray(r.argv) ? r.argv : null;
  if (a === null || !a.length) return false;
  const n = lastPart(a[0]).replace(/^-/, "");
  for (const [p, sub] of PROMPT_PROGRAMS) if (n === p && (sub === null || String(a[1] ?? "") === sub)) return true;
  return false;
}
/** Run KEY's walk in table T (A: walkCtx's): {top: its top's key, prompt: whether a run on the way, it and its top
 * included, is one of the prompt's own programs}. */
export function runWalk(key, T, A) {
  let top = key, e = T.get(key), prompt = e !== undefined && promptRun(e.r);
  for (let n = 0; e !== undefined && n < WALK_MOST; n++) {
    const up = e.r?.up;
    if (typeof up !== "string") break;
    const u = T.get(up);
    if (u === undefined || agentCircle(e.c, A) || rootCircle(u.c) || toolShell(u, T, A) || agentCircle(u.c, A)) break;
    top = up;
    e = u;
    if (!prompt && promptRun(u.r)) prompt = true;
  }
  return { top, prompt };
}
