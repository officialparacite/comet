// The comets' look (the owner, Dec 10 2026, of mockup-comets.png: "looks sick. I like how the trails look and the
// way the comets look"): each process a comet, its head the process. Plain math: no Herdr calls. ((B2-X) Round 2's
// tree draws each comet as a head and a cable from the prism (flow.js, flowdraw.js); the boxes' tails, dots, launch
// arcs and name places went with boxes mode. What stays is what the flow and the Inspectors use:)
// - Size shows the generation: an agent or a terminal's shell is big, the commands it runs smaller, their
//   helpers smaller still, down to a minimum (the mockup's HEAD_R).
// - The cable's width (Cable width, comet.try.width) and its glow.
// - A family: a comet, the comets it came from and the ones it started (the folded tree: wrappers have none).
import { U } from "./look.js";

export const HEAD_R = [12 * U, 8 * U, 6 * U], MIN_R = 5 * U;
/** A head's radius and a tail's width at the head for generation G (0 an agent or a terminal's shell). */
export const headR = g => g < HEAD_R.length ? HEAD_R[Math.max(0, g)] : Math.max(MIN_R, HEAD_R[2] - (g - 2) * U);
// A name pill's text padded PILL_X.
export const PILL_X = 8 * U;
// What a comet outside the lit family keeps: its head, its name.
export const DIM_HEAD = 0.3, DIM_NAME = 0.35;

// (T1) Thin trails ((G1) Trail width "thin", the default; the owner, Dec 10 2026: "thick line trails don't look good.
// let's have the simple bright thin line"): a tail is one line along its curve, THIN_W px on screen at any zoom (a
// launch arc is ARC_W, the Inspector's lines 1 px: both thinner), drawn as strokes end to end (Herdr strokes one color
// a path, so the brightness steps from one to the next).
export const THIN_W = 2;
// (G1) Trail width, one choice in shared comet.try.width (the owner, Dec 10 2026: "A person can't have both at the same
// time so the setting should be like I can only choose one"), the tree's Cable width: "thin", the line THIN_W px on
// screen; "thick", the same line THICK_W px (2.5 times). Anything else (missing, the boxes' old tapered, or the old thin
// and thick switches) reads as WIDTH. widthOf reads comet.try's value or a tries() one; lineW: the line's width on screen.
export const THICK_W = 2.5 * THIN_W;
export const WIDTHS = ["thin", "thick"], WIDTH = "thin";
export const widthOf = t => t && typeof t === "object" && WIDTHS.includes(t.width) ? t.width : WIDTH;
export const lineW = t => widthOf(t) === "thick" ? THICK_W : THIN_W;
// (U1) The glow round a tail (mockup-comets.png's blurred copies 1.65, 2.4 and 3.4 times as wide at 0.18, 0.09 and 0.05).
// (G1) Made visible (the owner: "it should actually make a visual difference"), for every Trail width: two layers, so
// it reads soft rather than as a second line, each at GLOW_O of the brightness of the part it's round. The bands: each
// band's two rings GLOW_W and GLOW_W2 times as wide, under the bands. The line (draw.js): each piece's two strokes
// HALO px wider than the line on screen (12 and 7 round a thin one), and their round joins, under the line.
export const GLOW_O = 0.22, HALO = [10, 5];

// ---------------------------------------------------------------- the folded tree

// A program's name as the comet's own-files rule compares it: no leading dot, lower case, a trailing "-cli" or
// version dropped ("kiro-cli" and "Kiro" both "kiro").
export const plain = s => String(s ?? "").replace(/^\./, "").toLowerCase().replace(/[-_ ]?(cli)?[-_ ]?v?\d[\d.]*$/, "").replace(/-cli$/, "");
// ((SHOW-M, show-contract.md §4.4-4.5; words.js's process Inspector, History's skip, hues.js) A wrapper: a process that only
// runs others (no `at`, no files of its own, not an agent). Today's one rule split in two: a terminal's shell (no parent and
// a terminal, or `shell: true`) folds while Shells and idle terminals is off (FOLD.shells: the picture's show.shells), every
// other wrapper while Settings › Show › Wrappers is off (FOLD.wrappers: shared comet.show.wrappers).)
// ((SHOW-M4, BASH-T's bug 4) An agent's process: Herdr's agent for its terminal (`agent`, from `hc ls`), not its name alone.
// Kiro CLI 3.10 runs as chat-cli-3.10.0, bun and node, none named kiro, each a root when it started before serve: the
// rule "named after its agent" gave Kiro no comet, its roots taken for terminal shells. An agent's process named after it
// is the agent, as before (the topmost so named); else the topmost process carrying the agent that isn't a shell (SHELLS),
// the earliest started of its terminal's (agentIds). An agent's other roots aren't its terminal's shell (shellOf): they're
// its wrappers, and hang under it (folded, words.js inspectSpace: leadOf).)
const SHELLS = new Set(["zsh", "bash", "sh", "fish", "dash", "ksh", "tcsh", "csh", "nu", "elvish", "xonsh", "login"]);
export const shellName = pr => SHELLS.has(plain(String(pr?.name ?? "").replace(/^-/, "")));
export const shellOf = pr => Boolean(pr) && (pr.shell === true || (pr.parent == null && Boolean(pr.terminal) && !(pr.agent && !shellName(pr))));
/** Whether PR is a wrapper (FOLD: the switches, foldOf). BYID: its picture's processes by id (byIdOf), so an agent is known
 * by its terminal's agent; without it, by its name alone. */
export const wrapperOf = (pr, fold = null, byId = null) => Boolean(pr) && !pr.at && !(Array.isArray(pr.files) && pr.files.length > 0) && !(pr.agent && (byId ? agentIds(byId).ids.has(pr.id) : plain(pr.name) === plain(pr.agent)))
  && !(shellOf(pr) ? fold?.shells === true : fold?.wrappers === true);
// (Processes PROCS by id, kept while the list is the same array: a picture's.)
const BY_ID = new WeakMap();
export const byIdOf = procs => { if (!Array.isArray(procs)) return new Map(); let m = BY_ID.get(procs); if (!m || m.len !== procs.length) { BY_ID.set(procs, m = new Map(procs.map(p => [p?.id, p]))); m.len = procs.length; } return m; };
// (The agents of BYID (a picture's processes by id): ids, the agent processes; lead, by `terminal\0agent`, the agent its
// unparented processes hang under where it was known by its terminal alone. Kept while BYID is the same Map.)
const AGENTS = new WeakMap();
const leadKey = p => `${p.terminal ?? ""}\u0000${p.agent}`;
export function agentIds(byId) {
  let A = AGENTS.get(byId);
  if (A && A.n === byId.size) return A;
  const ids = new Set(), lead = new Map(), named = new Set();
  // (A running one before an ended one (an ended command of the terminal's from before the agent carries its agent too), then
  // the earliest started.)
  const earlier = (a, b) => (a.running ? 0 : 1) - (b.running ? 0 : 1) || (Number(a.started) || 0) - (Number(b.started) || 0) || (a.id < b.id ? -1 : 1);
  for (const p of byId.values()) {
    if (!p || !p.agent || typeof p.id !== "string") continue;
    const k = leadKey(p), own = plain(p.name) === plain(p.agent);
    let top = true;
    for (let up = byId.get(p.parent), n = 0; up && n < 512; up = byId.get(up.parent), n++) if (up.agent === p.agent && (own ? plain(up.name) === plain(p.agent) : !shellName(up))) { top = false; break; }
    if (!top) continue;
    if (own) { ids.add(p.id); named.add(k); if (!lead.has(k) || earlier(p, lead.get(k)) < 0 || plain(lead.get(k).name) !== plain(p.agent)) lead.set(k, p); continue; }
    if (shellName(p)) continue;
    const b = lead.get(k);
    if (!b || (plain(b.name) !== plain(p.agent) && earlier(p, b) < 0)) lead.set(k, p);
  }
  // (A terminal's lead, for leadOf, only where its agent was known by its terminal alone: an agent named after it keeps its
  // family as its parents say, as before.)
  const leads = new Map();
  for (const [k, p] of lead) if (!named.has(k)) { ids.add(p.id); leads.set(k, p.id); }
  A = { ids, lead: leads, n: byId.size };
  AGENTS.set(byId, A);
  return A;
}
/** The agent process PR hangs under when its family has no parent known (a root of an agent's terminal that isn't the
 * agent itself: Kiro CLI 3.10's bun and node), where the agent was known by its terminal alone; else null.
 * ((SHOW-M5, the review of SHOW-M3/M4's finding 1) Never for a shell (the terminal's zsh is Kiro's parent when Kiro started
 * after comet-core: the two hung under each other and the Inspector's walk from its roots reached neither, nor anything
 * Kiro ran), nor a lead of PR's own family (the agent below PR: the same two-cycle).) */
export const leadOf = (pr, byId) => {
  if (!pr?.agent || shellName(pr)) return null;
  const id = agentIds(byId).lead.get(leadKey(pr));
  if (!id || id === pr.id) return null;
  for (let up = byId.get(byId.get(id)?.parent), n = 0; up && n < 512; up = byId.get(up.parent), n++) if (up.id === pr.id) return null;
  return id;
};
/** Picture PIC's folding switches: {shells (its own show.shells), wrappers (WRAPPERS: shared comet.show.wrappers)}. */
export const foldOf = (pic, wrappers = false) => ({ shells: pic?.show?.shells === true, wrappers: wrappers === true });
/** Whether process PR is an agent (the topmost of its family named after it) or a terminal's shell (the root of
 * a terminal's tree with no agent): a big comet (generation 0) that rests at the map's left when idle. */
export function isRoot(pr, byId) {
  if (!pr) return false;
  // ((SHOW-M, show-contract.md §4.4) A terminal's shell flagged by Shells and idle terminals: a big head (generation 0).)
  if (pr.shell === true) return true;
  // ((SHOW-M4) An agent's process: agentIds, by its terminal's agent.)
  if (pr.agent) return agentIds(byId).ids.has(pr.id);
  return pr.parent == null && Boolean(pr.terminal);
}
// ---------------------------------------------------------------- the Try switches

// The owner's "Try" section (Dec 10 2026, ~04:40): look choices still open, in shared comet.try (each a boolean,
// a missing key on): wrappers (off: node, bun, sh get comets of their own), family (off: pointing or picking dims
// nothing), rest (off: idle agents stay on their last file). ((M8) own (programs' own files folded) went: in tree mode
// they're rows like any others (the owner's rule), and the switch did nothing there.)
// (U1) glow: a soft glow round each cable (GLOW_O and HALO); the one switch off at first (TRY_OFF: on f2000 at fit it
// took a new picture's render past 15 ms in Herdr's engine), on only once switched on.
// (G1) Not a switch: comet.try.width, the Trail width (widthOf: thin or thick), in tries()'s `width`.
// (UX1) rings: a thick ring round every comet's head in its hue (draw.js circleEl), on at first.
// ((B2-X) The boxes' launch arcs, sizes by generation and lines from the Inspector went with boxes mode.)
export const TRY = ["wrappers", "family", "rest", "glow", "rings"];
export const TRY_OFF = ["glow"];
/** Whether Try switch K is on in shared comet.try's value T: a missing key on, but TRY_OFF's off. */
export const tryOn = (t, k) => { const v = t && typeof t === "object" ? t[k] : undefined; return TRY_OFF.includes(k) ? v === true : v !== false; };
/** The Try switches in shared comet.try's value V, each on or off, and (G1) its Trail width (`width`, widthOf). */
export const tries = v => ({ ...Object.fromEntries(TRY.map(k => [k, tryOn(v, k)])), width: widthOf(v) });
/** With the wrappers switch off: each running wrapper of PIC (touched no file itself; not an agent, a terminal's
 * shell or an agent's own shell; not from outside) that has a descendant with a file → that descendant's last
 * file (the newest one's): the wrapper's comet sits there, without a tail. id → path. */
export function wrappers(pic) {
  const procs = pic?.procs ?? [], byId = new Map(procs.map(p => [p.id, p])), kids = new Map(), shells = agentShells(procs), out = new Map();
  for (const p of procs) if (p.parent != null) (kids.get(p.parent) ?? kids.set(p.parent, []).get(p.parent)).push(p);
  const newest = p => Math.max(-Infinity, ...(p.trail ?? []).map(x => x[1]));
  for (const p of procs) {
    if (!p.running || p.at || p.outside || isRoot(p, byId) || shells.has(p.id)) continue;
    let best = null;
    for (const stack = [...(kids.get(p.id) ?? [])], seen = new Set(); stack.length;) {
      const k = stack.pop();
      if (seen.has(k.id) || seen.size > 4096) continue;
      seen.add(k.id);
      if (k.at && !k.outside && (!best || newest(k) > newest(best))) best = k;
      stack.push(...(kids.get(k.id) ?? []));
    }
    if (best) out.set(p.id, best.at);
  }
  return out;
}

// ---------------------------------------------------------------- where agents rest

// The strip left of the project's frame where idle agents and terminals' shells rest (the mockup's 96 px), and
// how long an agent goes without touching a file before it rests there (the owner's answer, Dec 10: 3 s).
export const REST_MS = 3000;
// A path in the space itself (the project's, not outside: ~, $TMPDIR, /...).
const inSpace = p => typeof p === "string" && p !== "" && !/^[~$/]/.test(p);
/** The agents' own terminal shells of PROCS (the root of each terminal an agent runs in, above the agent): no
 * comet, the agent stands for it. A Set of ids. */
export function agentShells(procs) {
  const byId = new Map((procs ?? []).map(p => [p.id, p])), out = new Set();
  for (const p of procs ?? []) if (p.agent && isRoot(p, byId))
    for (let u = byId.get(p.parent), n = 0; u && n < 512; u = byId.get(u.parent), n++) if (u.parent == null && u.terminal) out.add(u.id);
  return out;
}
/**
 * The agents and terminals' shells of picture PIC (running, not from outside) whose processes touched something in
 * the space, at NOW: id → {path: the file it rests level with (its own last one in the space, else its family's
 * newest), idle: true once it has touched nothing itself for REST_MS (or never has): it rests in the strip}. A
 * root whose family touched nothing in the space isn't here: no resting comet.
 */
export function rests(pic, now) {
  const procs = pic?.procs ?? [], byId = new Map(procs.map(p => [p.id, p])), newest = new Map(), out = new Map();
  const rootOf = pr => { for (let p = pr, n = 0; p && n < 512; p = byId.get(p.parent), n++) if (isRoot(p, byId)) return p; return null; };
  for (const pr of procs) {
    if (pr.outside) continue;
    const r = rootOf(pr);
    if (!r) continue;
    for (const [path, t] of pr.trail ?? []) if (inSpace(path) && !(newest.get(r.id)?.t >= t)) newest.set(r.id, { path, t });
  }
  for (const [id, f] of newest) {
    const r = byId.get(id);
    if (!r.running || r.outside) continue;
    const own = (r.trail ?? []).filter(([p]) => inSpace(p)).reduce((a, x) => !a || x[1] > a[1] ? x : a, null);
    const last = Math.max(-Infinity, ...(r.trail ?? []).map(x => x[1]));
    out.set(id, { path: own?.[0] ?? f.path, idle: !r.at || now - last >= REST_MS });
  }
  return out;
}

/**
 * The folded tree over the comets shown (IDS: a Set of process ids): each one's nearest shown ancestor (`up`, or
 * null) and its generation (`gen`: 0 for an agent or a terminal's shell, else one more than its `up`'s, 1 when
 * none is shown). Wrappers (no comet: they touched no file themselves) are skipped over.
 */
export function folded(procs, ids) {
  const byId = new Map((procs ?? []).map(p => [p.id, p])), up = new Map(), gen = new Map();
  for (const id of ids) {
    let a = byId.get(byId.get(id)?.parent), seen = 0, last = byId.get(id);
    while (a && !ids.has(a.id) && seen++ < 512) { last = a; a = byId.get(a.parent); }
    // ((SHOW-M4) A family with no parent known in an agent's terminal comes from the agent (Kiro's node and the tool shells
    // under it), unless it's the agent.)
    if (!(a && ids.has(a.id))) { const l = isRoot(byId.get(id), byId) ? null : leadOf(last, byId); a = l !== null && ids.has(l) ? byId.get(l) : null; }
    up.set(id, a && ids.has(a.id) ? a.id : null);
  }
  const genOf = (id, depth = 0) => {
    if (gen.has(id)) return gen.get(id);
    const pr = byId.get(id), u = up.get(id);
    const g = isRoot(pr, byId) ? 0 : u != null && depth < 512 ? genOf(u, depth + 1) + 1 : 1;
    gen.set(id, g);
    return g;
  };
  for (const id of ids) genOf(id);
  return { up, gen, byId };
}
/** Comet FOCUS's family among CIRCLES ([{id, up}]): itself, the ones it came from, the ones it started (and
 * theirs). Null focus: null (everything lit). */
export function familyOf(circles, focus) {
  if (focus == null) return null;
  const by = new Map(circles.map(c => [c.id, c]));
  if (!by.has(focus)) return null;
  const fam = new Set([focus]);
  for (let u = by.get(focus).up, n = 0; u != null && by.has(u) && n < 512; u = by.get(u).up, n++) fam.add(u);
  const kids = new Map();
  for (const c of circles) if (c.up != null) (kids.get(c.up) ?? kids.set(c.up, []).get(c.up)).push(c.id);
  const stack = [focus];
  while (stack.length) for (const k of kids.get(stack.pop()) ?? []) if (!fam.has(k)) { fam.add(k); stack.push(k); }
  return fam;
}


