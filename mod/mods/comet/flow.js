// The flow in tree mode, round 2 (part F2, contract.md "Dec 11 2026, round 2: the tree from /" and "round 2b: comet on
// any screen"; the spec's videos manim/out/round2/21, 22, 30 and any-screen/32, 35; their rules manim/s21_root.py,
// s32_sizes.py draw_flow and real_view3.py exits_for, draw_cables, chain_points, draw_ripples). No Herdr calls: main.js
// hands it each layout (T2's tree.js L: rows with parent keys, L.root, L.row, L.rowOf) with its picture (take) and the
// place of everything on screen (a geometry source G: L2's monitor.geo and monitor.rowBox(key), or main.js's stand-in
// with the same shape), steps it a frame at a time while it moves (step, moving), and flowdraw.js draws what it keeps.
// - Comets hit the root: a cable per shown process that touched something in the last REST_MS (comets.js, the owner's
//   3 s; one that ended: see below), from its exit on the prism's right face to the join JOIN_IN px
//   before the root `/`'s input (G.rowBox(L.root.key): `/` is pinned at the tree's top, so every cable lands on it). The
//   joined stretch from the join to the input carries beads of each flowing cable's colour; the port at the input is the
//   cable's colour, white when several. Each cable grows from its exit (GROW_MS), its comet's head at its tip until the
//   head reaches its place: ((FIXF-2) the video's, HEAD_U of the way along its own cable, where the cables merge, so
//   heads sharing the input meet in one as real_view3.py draws them). A head whose place moves (a resize, cables coming
//   or going) glides there on W1's spring (canvas.js glideStep's curve), the cable drawn through it.
// - A process that ends: its cable and head fade out over GONE_MS and go (video 21 at 15.8-16.4 s, spec-checklist 79; no
//   dim cable after its end), from when the flow first sees the end, or from when the cable reaches the join if it's still
//   growing then (a process that ran between two pictures, as a quick `rg`: its comet hits the root first, then goes). Its
//   ripples and sparks run on (its rows keep their life: checklist 31); a cable that went doesn't come back while the
//   picture lists its process (went). FF's gate stays: no cable for one that ended over KEEP_MS ago. ((R2F-c) A cable that
//   rests (REST_MS without a touch, its beads stopped) fades out the same way, from its rest's own time ((POLISH-2Cg));
//   its process's next touch draws it again.)
// - The exits in spectrum order top to bottom by hue (SPECTRUM), then the picture's order: centred on the prism's middle
//   (where the beam arrives), EXIT_STEP apart (EXIT_ROOM in all at most); with thin pillars (narrow) from the tree's top,
//   NARROW_STEP apart, so the cables are short there.
// - The ripple: each new touch runs from `/` down the path's rows (the target row's parents, by their keys) to the file in
//   RIPPLE_MS whatever the depth, the same time a level; each row it reaches flashes FLASH_MS; a row not shown yet waits
//   (waits(key)) until the ripple reaches its parent, then glides in (L2 draws it then); the row's own light (its colour,
//   the kind icon) comes as the ripple gets there (lightAt); a folded busy row it runs into pulses PULSE_MS; then a spark
//   leaves the row's output for the second pillar (SPARK_MS, then LAND_MS lit where it lands). A picture's touches are
//   replayed from now in the rhythm they came (REPLAY_MS at most), one ripple a row (the newest).
// - Many touches: at most RIPPLES_PER ripples of one process run at once and RIPPLES_MAX in all (the screen stays
//   readable: past about five of one colour their traces overlap on the guides they share near `/` and no one can tell
//   which file each reaches; and each ripple builds a path a frame); a touch past that gets no ripple and ((MOD-2C4,
//   TRUTH-2C's finding 10) lights with the latest ripple of the touches before it, so rows light in the order they were
//   touched (lightLater); before, it lit at once, ahead of them). A burst (many folders at once) is several ripples at
//   once, up to the cap.
// - ((MOD-2C4, TRUTH-2C's finding 1) A folder's own touch (its listing or details read: no place in the engine) is a touch
//   as a file's: from its entry's `who` rows (folderTouches), its row's ripple, its program's cable.)
// - Follow: the newest ripple's row (newest), for main.js to hand to L2's monitor.followTo.
// (Round 2 removed FXJ's travel between folders (the head stays at the root): flights, trails, jumps, the "−N s" marks and
// the bursts' small comets; see f2-notes.md.)
import { keep } from "./build.js";
import { KEEP_MS, RED, HUES, ROWLIFE_MOST } from "./look.js";
import { headR, folded, REST_MS } from "./comets.js";
import { procColor } from "./hues.js";
// ((SHOW-M5) The chips as toggles: what the lens leaves out fades as the video's, linear, 0.25 s out and 0.15 s back.)
import { LENS_OUT_MS, LENS_IN_MS, timesOf, kindOfKey, timeOfKind, alarmOf, kindsDone, kindTimesOf } from "./lens.js";

// The prism's exits top to bottom by hue (look.js HUES names). White is the beams' (no process has it); a hue not in
// the list (an outsider's gray, a missing hue) goes after them.
export const SPECTRUM = ["pink", "violet", "periwinkle", "sky", "cyan", "green", "lime", "yellow", "amber"];
const SPEC = keep(new Map());
for (const [name, color] of HUES) { const i = SPECTRUM.indexOf(name); if (i >= 0) SPEC.set(color, i); }
export const spectrumOf = color => SPEC.get(color) ?? SPECTRUM.length;
// (W1's glide: canvas.js FOLLOW_SPRING, FRAME_MS.) A head this close to its target (px) and moving less than that a frame
// lands on it exactly.
export const FLOW_SPRING = Object.freeze({ response: 350, damping: 1 });
export const FLOW_FRAME = 16, LAND = 0.05;
const GW = 2 * Math.PI / FLOW_SPRING.response;
// Screen px (s32_sizes.py, real_view3.py): the join before `/`'s input (wide and medium; narrow); the exits' step and
// their spread at most; narrow's, from the tree's top; the room kept at the prism's ends; a cable's control points' reach
// when narrow.
export const JOIN_IN = 40, JOIN_IN_NARROW = 26, EXIT_STEP = 18, EXIT_ROOM = 360, NARROW_STEP = 10, NARROW_ROOM = 200,
  NARROW_TOP = 44, EXIT_PAD = 16, NARROW_BEND = 22;
// Heads: ((FIXF-2, item 74; real_view3.py draw_cables, video real-wide at 4 s) each where the video puts it, the point 80%
// of the way through its own cable's flattened points: for these cubics (cairo's flattening halves u) u = 7/8 at wide and
// medium, 27/32 narrow. Cables into `/`'s input merge there, so their heads meet in one glowing head as the video's (P2's
// first 12 px back from the join, each next 8 px further, stacked three rings; VR6). Their size: headR(generation) x
// HEAD_K by tier, x the text size ((P2, item 5) as small as the videos': a core 3.6 px across its radius at wide and
// medium, 2.6 narrow; a root comet's headR 15 x 0.25 = 3.75, x 0.18 = 2.7).
export const HEAD_U = 0.875, HEAD_U_NARROW = 0.84375;
export const HEAD_K = Object.freeze({ wide: 0.25, medium: 0.25, narrow: 0.18 });
// ms: a cable's growth from its exit; a ripple from `/` to its row (whatever the depth); a row's flash as the ripple
// passes; a folded busy row's pulse; the trace's fade once there; a spark, its light where it lands; touches of one
// picture replayed over REPLAY_MS at most.
export const GROW_MS = 600, RIPPLE_MS = 400, FLASH_MS = 220, PULSE_MS = 350, TRACE_MS = 300, SPARK_MS = 320, LAND_MS = 130,
  REPLAY_MS = 1000;
// ms: an ended process's cable and head fading out, smooth (the lead's "about 0.3 s"; video 21's FadeOut at 15.8-16.4 s).
export const GONE_MS = 300;
// ((MOD-2C4g) ms after a new cable lands within which its program's rows catch up keeping every ripple the cap allows;
// after it, the rows still behind catch up as the order allows (flow.js take: the rhythm shift shrinks).)
export const CATCH_MS = 1000;
// ((MOD-2C6, the lead's call, Dec 14 18:55: Row life counts from the light) How long a touch's light is kept past it (ms):
// Row life's longest, and a second's slack (Flow.lit).
export const LIT_KEEP_MS = ROWLIFE_MOST * 1000 + 1000;
// ((FIX-2Cs, item 4) Older touches' lights kept a path, at most.)
export const LIT_OLD = 8;
const KT4 = [0, 0, 0, 0];
// Ripples at once: of one process, in all.
export const RIPPLES_PER = 5, RIPPLES_MAX = 16;
// ((SHOW-M6) Touches the chips' lens leaves out, held a picture's take for a ripple of their kind turned on mid-flight:
// each process's newest HELD_PER of a picture.)
export const HELD_PER = 2 * RIPPLES_PER;
// ((SHOW-M7) The touch kinds that each keep a lens level of their own (Flow.kl).)
export const LEVEL_KINDS = Object.freeze(["read", "write", "new", "gone"]);
// Beads on the joined stretch: per flowing cable, at most, how many times a second each runs it.
export const BEADS = 3, BEADS_MOST = 8, BEAD_HZ = 0.9;
// ((SHOW-M, show-contract.md §4.2) The cable cap: with the Safety limit on at most CABLES_MOST cables (the newest-touching
// first; a process with an alert and the one pointed at or picked always keep theirs), the rest counted (`capped`: the
// join's +N pill); the Safety limit off, every cable.)
export const CABLES_MOST = 64;

// A cubic from A to B leaving and entering horizontally (real_view.py bez): its control points' reach (BEND, when given).
export const reach = (ax, bx, bend = null) => { if (bend != null) return bend; const span = Math.abs(bx - ax); return Math.min(Math.max(40, span * 0.5), Math.max(24, span * 0.9)); };
export function cubicAt(a, b, u, bend = null) {
  const d = reach(a.x, b.x, bend), c1x = a.x + d, c2x = b.x - d, v = 1 - u;
  return { x: v * v * v * a.x + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u * u * u * b.x, y: v * v * v * a.y + 3 * v * v * u * a.y + 3 * v * u * u * b.y + u * u * u * b.y };
}
// The cubic from A to B (as cubicAt) split at U (de Casteljau): its two halves' points [start, control, control, end], the
// split point S shared. A cable is drawn as its left half while it grows, and as both halves with S moved to its gliding
// head (S's controls moved with it) once grown, so the head never leaves it; exactly the one cubic once the head is there.
export function splitAt(a, b, u, bend = null) {
  const d = reach(a.x, b.x, bend), P1 = { x: a.x + d, y: a.y }, P2 = { x: b.x - d, y: b.y }, l = (p, q) => ({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u });
  const Q0 = l(a, P1), Q1 = l(P1, P2), Q2 = l(P2, b), R0 = l(Q0, Q1), R1 = l(Q1, Q2), S = l(R0, R1);
  return { left: [a, Q0, R0, S], right: [S, R1, Q2, b], S };
}
// The cubic's length (ARC_N straight pieces) and the U whose point is BACK px before its end (along it).
export const ARC_N = 24;
export function arcOf(a, b, bend = null) {
  const acc = [0];
  let p = a;
  for (let i = 1; i <= ARC_N; i++) { const q = cubicAt(a, b, i / ARC_N, bend); acc.push(acc[i - 1] + Math.hypot(q.x - p.x, q.y - p.y)); p = q; }
  return acc;
}
export function uBack(acc, back) {
  const len = acc[acc.length - 1], want = Math.max(0, len - back);
  for (let i = 1; i < acc.length; i++) if (acc[i] >= want) { const s = acc[i] - acc[i - 1]; return (i - 1 + (s > 0 ? (want - acc[i - 1]) / s : 0)) / ARC_N; }
  return 1;
}
// ((SHOW-M, §4.1) Picture PIC's library entries' paths (a Set), or null when it has none to have (Library reads off: its
// show.library false), made once a picture.)
const LIBS = new WeakMap();
export function libPaths(pic) {
  if (pic?.show?.library !== true) return null;
  let s = LIBS.get(pic);
  if (s) return s;
  s = new Set();
  for (const list of [pic.files, pic.outside]) for (const e of Array.isArray(list) ? list : []) if (e?.library === true && typeof e.path === "string") s.add(e.path);
  LIBS.set(pic, s);
  return s;
}
// ((MOD-2C4c, changes-protocol.md "The truth check's engine findings" 1) A place's kind: a details read (`[path, "details", T]`)
// a read, as its who row's (lens.js timesOf): its ripple a read's, shown under 👁.)
export const placeDid = d => d === "details" ? "read" : d ?? null;
// Process PR's last touch ({path, t, did}): the newest of its places since the picture before and its trail's last.
export function lastTouch(pr) {
  let best = null;
  const tr = Array.isArray(pr?.trail) ? pr.trail[pr.trail.length - 1] : null;
  if (Array.isArray(tr) && typeof tr[0] === "string" && Number.isFinite(tr[1])) best = { path: tr[0], t: tr[1], did: null };
  const pl = Array.isArray(pr?.places) ? pr.places[pr.places.length - 1] : null;
  if (Array.isArray(pl) && typeof pl[0] === "string" && Number.isFinite(pl[2]) && (!best || pl[2] >= best.t)) best = { path: pl[0], t: pl[2], did: placeDid(pl[1]) };
  return best;
}
// Process PR's touches new since the picture at AFTER (ms, or null: none known): its `places` when the picture has them,
// else its trail's steps after AFTER.
// ((SHOW-M5) Whether lens LENS (lens.js; null: everything) shows a touch of kind DID at PATH: its kind on, or an alert's
// file while ⚠ is on.) ((ALERT-2Cd) DET: the touch is a details read (a place's `details`), which ⚠ doesn't show: the tree
// under ⚠ with 👁 off sees an alert's file without its details reads (lens.js seeAlarm), so it starts no ripple there.)
// ((TRACK-2C) A narrowed view's own lens (lens.js narrowLens, CHIPS false) leaves no kind out: only the chips do.)
export const lensShows = (lens, did, path, det = false) => !lens || lens.chips === false || (typeof did === "string" && lens.kinds.has(did)) || (!det && lens.alert && typeof path === "string" && lens.alerts.has(path));
// ((SHOW-M6) Touch T into OUT, a process's held touches of a picture: its newest HELD_PER by time, oldest first.)
export function heldKeep(out, t) {
  if (out.length >= HELD_PER && t.t <= out[0].t) return;
  let i = out.length;
  while (i > 0 && out[i - 1].t > t.t) i--;
  out.splice(i, 0, t);
  if (out.length > HELD_PER) out.shift();
}
export function newTouches(pr, after) {
  // ((ALERT-2Cd) DET: a details read's (placeDid takes it as a read).)
  if (Array.isArray(pr?.places)) return pr.places.filter(p => Array.isArray(p) && typeof p[0] === "string" && Number.isFinite(p[2])).map(p => ({ path: p[0], did: placeDid(p[1]), t: p[2], det: p[1] === "details" }));
  if (after == null || !Array.isArray(pr?.trail)) return [];
  return pr.trail.filter(p => Array.isArray(p) && typeof p[0] === "string" && Number.isFinite(p[1]) && p[1] > after).map(p => ({ path: p[0], did: null, t: p[1] }));
}
// ((MOD-2C4, TRUTH-2C's finding 1) The folders' own touches of picture PIC by process id (Map id -> [{path, did, t}], each
// process's newest touch of each folder; the newest of a who row's kinds, a removal its newest toucher's "gone"): a
// folder's listing or details read is no place and no trail step in the engine (core space.rs folder_read: "No trail step,
// no place"), so its row's ripple and its program's cable come from its entry's `who` rows. Made once a picture.)
const FOLDERS = new WeakMap();
const KIND_RANK = Object.freeze({ read: 1, write: 2, new: 3, gone: 4 });
export function folderTouches(pic) {
  if (!pic || typeof pic !== "object") return null;
  let m = FOLDERS.get(pic);
  if (m !== undefined) return m;
  m = null;
  for (const list of [pic.files, pic.outside]) for (const e of Array.isArray(list) ? list : []) {
    if (!e || typeof e.path !== "string" || !e.folder || e.folded || !Array.isArray(e.who) || !(Number.isFinite(e.last) || typeof e.gone === "number")) continue;
    let last = null;
    for (const w of e.who) {
      if (!Array.isArray(w) || typeof w[0] !== "string") continue;
      let did = typeof w[1] === "string" ? w[1] : null, t = Number(w[3]);
      // ((MOD-2C4c) A details read its read: lens.js timesOf.)
      const o = timesOf(w);
      if (o) for (const k0 in o) { const k = kindOfKey(o, k0); if (k === null) continue; const at = timeOfKind(o, k); if (Number.isFinite(at) && KIND_RANK[k] !== undefined && (at > t || !Number.isFinite(t) || (at === t && KIND_RANK[k] > (KIND_RANK[did] ?? 0)))) { t = at; did = k; } }
      if (!Number.isFinite(t)) continue;
      // ((ALERT-2Cd) A read that was its details alone (ls -la ~ stat'ing ~/.ssh): DET, as a place's.)
      const d = o && did === "read" && o.details !== undefined ? Number(o.details) : NaN;
      const x = { path: e.path, did, t, id: w[0], det: d === t && !(Number(o.read) >= d) };
      (m ??= new Map()).has(w[0]) ? m.get(w[0]).push(x) : m.set(w[0], [x]);
      if (!last || t >= last.t) last = x;
    }
    // (Its removal (the entry's `gone`, the engine's way before a folder's removal was a touch): its newest toucher's.)
    if (last && typeof e.gone === "number" && e.gone > last.t) m.get(last.id).push({ path: e.path, did: "gone", t: e.gone, id: last.id });
  }
  FOLDERS.set(pic, m);
  return m;
}
// ((MOD-2C4b) Picture PIC's folder touches as times by "id\0path" (each process's newest of each folder), for the next
// picture's new ones (Flow.take: the picture before held it as new or newer: no new touch). Made once a picture.)
const FOLDER_TIMES = new WeakMap();
export function folderTouchTimes(pic) {
  if (!pic || typeof pic !== "object") return null;
  let m = FOLDER_TIMES.get(pic);
  if (m !== undefined) return m;
  m = new Map();
  const ft = folderTouches(pic);
  if (ft) for (const l of ft.values()) for (const x of l) { const k = `${x.id}\u0000${x.path}`, had = m.get(k); if (had === undefined || x.t > had) m.set(k, x.t); }
  FOLDER_TIMES.set(pic, m);
  return m;
}
// ((MOD-2C4) Process ID's newest folder touch in picture PIC ({path, did, t}), or null.)
export function lastFolderTouch(pic, id) {
  const l = folderTouches(pic)?.get(id);
  if (!l) return null;
  let b = null;
  for (const x of l) if (!b || x.t > b.t) b = x;
  return b;
}
// One axis of the spring's step over T ms (canvas.js glideStep's): the offset from the target and the speed after it.
const springAxis = (p, to, u, t) => { const e = Math.exp(-GW * t), d = p - to, b = u + GW * d; return { d: (d + b * t) * e, u: (u - GW * b * t) * e }; };
// Smooth in and out (a cable's growth).
export const smooth = u => { const v = Math.max(0, Math.min(1, u)); return v * v * (3 - 2 * v); };
// A box's middle left (a row's input), middle right (its output), its middle height.
export const inpOf = b => ({ x: b.x, y: b.y + b.h / 2 });
export const outOf = b => ({ x: b.x + b.w, y: b.y + b.h / 2 });
// Where a folder row's guide runs down (its children's), px: L2's box.guide when it gives one, else under its chevron.
export const guideOf = (b, geo) => Number.isFinite(b?.guide) ? b.guide : b.x + Math.min(8 * (geo?.text ?? 1), (geo?.indent ?? 16) / 2);
// The deepest row holding PATH in layout L: T2's own rule when the layout has it (L.where: its row, else the deepest row
// on its way, else its tree's root; T2 knows the picture's spellings, ~/… and $TMPDIR/…); else L.rowOf (exact path -> row
// key, a folder's with or without its last slash) and its nearest folder that has a row; or null.
export function rowFor(L, path) {
  if (typeof L?.where === "function" && typeof path === "string") { const r = L.where(path); if (r && r.key != null) return r; }
  const rowOf = L?.rowOf instanceof Map ? L.rowOf : null, row = L?.row instanceof Map ? L.row : null;
  if (!rowOf || !row || typeof path !== "string") return null;
  for (let p = path; p; ) {
    const k = rowOf.get(p) ?? rowOf.get(`${p}/`);
    if (k != null && row.has(k)) return row.get(k);
    const i = p.lastIndexOf("/");
    if (i <= 0) break;
    p = p.slice(0, i);
  }
  return null;
}
// The root row of layout L (T2's L.root; before T2, the `/` row, else the first row).
export const rootOf = L => L?.root && L.root.key != null ? L.root : L?.row instanceof Map && L.row.get("/") ? L.row.get("/") : L?.rows?.[0] ?? null;
// ((FIX-2Ce, item 1) Whether Sets A and B hold the same ids.)
export function sameIds(a, b) {
  if (a === b) return true;
  if (!(a instanceof Set) || !(b instanceof Set) || a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}
// ((FIX-2Cm, item 3; the lead's rule, Dec 17: an effect is never drawn before its cause, and no cause's effect waits longer
// than it must) A ripple's parts: each process whose touch of the row it stands for lights its part of the row (its look,
// eye or pencil) at its own cause, no sooner and no later. ARR_OF: the ripple's first light (its `first`: the earliest part
// still to come when it replaced another on its way; else its own arrival); OWN_AT: its own process's part's (`own` when that
// isn't the first: a process whose ripple replaced another process's lights at its own arrival, not at that one's); ALSO_AT:
// a touch it stands for (its `at`: no sooner than the ripple carrying it arrives and that process's cable lands); LAST_OF:
// the last of them, the row's whole light from it (lightAt, lightWaits).)
export const arrOf = r => r.first ?? r.start + RIPPLE_MS;
// ((FIX-2Cp, item 2) Two batches' start (a part's `t0`) as one: the earlier; unknown (undefined or null) when either is.)
export const minT0 = (a, b) => a == null || b == null ? undefined : Math.min(a, b);
export const ownAt = r => r.own ?? arrOf(r);
export const alsoAt = (r, a) => a.at ?? arrOf(r);
// ((FIX-2Cs, items 1-3) When a touch at T lights, of a process whose parts of a row still to come are PARTS (Flow.partsOf):
// the latest of those whose batch reaches back to it (its `t0` no later than T; unknown: every touch), null once it has lit.)
export function partLit(parts, t) {
  if (parts === null) return null;
  let at = null;
  for (const p of parts) if (!(p.t0 > t) && !(at >= p.at)) at = p.at;
  return at;
}
export function lastOf(r) {
  let t = ownAt(r);
  if (r.also) for (const a of r.also) { const x = alsoAt(r, a); if (x > t) t = x; }
  return t;
}
// The rows from the root down to ROW (their keys, the root first): its parents by key; the root put first when the
// chain stands alone (a space's folder row not joined yet).
export function chainOf(L, row) {
  const root = rootOf(L), byKey = L?.row instanceof Map ? L.row : null;
  if (!row || !root || !byKey) return null;
  const keys = [];
  for (let r = row, n = 0; r && n < 256; n++) { keys.push(r.key); if (r.key === root.key) break; r = r.parent != null ? byKey.get(r.parent) ?? null : null; }
  if (keys[keys.length - 1] !== root.key) keys.push(root.key);
  return keys.reverse();
}

export class Flow {
  constructor() {
    // ((SHOW-M7) Each touch kind's lens level ({kFrom, kAt, kTo}, set when the lens moves; none: 1).) ((SHOW-M8) The space
    // of the layout taken last (sid: undefined before the first, and once cleared): a new one starts each level at its
    // target (take).)
    this.kl = {};
    this.sid = undefined;
    // Each cable's head by process id: {x, y, ux, uy (px a ms), to {x, y}, at (its last step), landed}.
    this.heads = new Map();
    // The cables top to bottom ({id, pr, color, running, at, gen, up, born, g (its growth 0..1), grown, exit, bend, acc,
    // u (its head's place along it), to, r, head, drawn}), kept by id (byId) so their built paths are; the joined stretch
    // ({x, y, inp, ids, colors}, null with no cable). ((FIX-2Cv5, item 1) No firm one waits for a seat any more (wire): byId
    // holds the cables drawn alone.)
    this.cables = [];
    this.byId = new Map();
    this.circleOf = new Map();
    // (The processes whose cables went after they ended: none again while the picture lists them, unless they run again.)
    this.went = new Set();
    // ((FIX-2Cv, item 3) The processes the cap left out (wire: its +N, drawn or not), each with its newest touch then: one
    // with no touch since gets no cable later ((FIX-2Cv2, item 3) running or ended).)
    this.capOut = new Map();
    // ((FIX-2Cv6, item 4) Each process's newest touch a cable of its, drawn whole, carried (wire): the touches after it lit
    // with no cable drawn.)
    this.carried = new Map();
    // ((FIX-2Cv7, item 1) When the flow first saw each listed process ended (wire's clock then): a cable's fade starts there.)
    this.endSeen = new Map();
    this.join = null;
    // The ripples ({key, chain (row keys, the root first), n (levels), by, color, did, start, busy}) and their sparks
    // ({key, by, color, start}).
    this.ripples = [];
    this.sparks = [];
    // ((SHOW-M6) The touches the chips' lens left out while their ripples would still run (hold, unhold).)
    this.held = [];
    // Rows not shown yet: key -> when each shows (its ripple at its parent); the rows the layout before had (known).
    this.waiting = new Map();
    // ((MOD-2C4) Rows whose light comes with an earlier touch's ripple (a touch past the caps: lightLater): key -> when.)
    this.lights = new Map();
    // ((MOD-2C6, the lead's call, Dec 14 18:55) Each path's touch whose row's light came after the take: path -> {t: the
    // touch's time, at: its light} (litSet), kept LIT_KEEP_MS past its light; RELIT: the paths set since the layout took
    // them last (takeRelit). A row's Row life counts from its light (litOf), so a row that waited for its cable (up to
    // about a second) lives its whole Row life lit, its chips and the files Inspector with it.)
    this.lit = new Map();
    // ((FIX-2Cs, item 4; the lead's rule, Dec 17: each part of a row lives its own Row life from its own light) The lights of a
    // path's older touches (path -> [{t, at}] by T, the newest LIT_OLD): a touch a ripple carried for another process, the one
    // a newer touch's light replaced in LIT, each read by litOf for that touch, so each kind (each part of the row: its icon,
    // the chip counting it) lives from its own light, and the row as long as its longest part (litRowOf).)
    this.litOld = new Map();
    this.relit = new Set();
    this.known = new Set();
    this.L = null;
    this.pic = null;
    this.picAt = null;
    // ((MOD-2C4e) Whether the picture taken last was the view's first of its space (take).)
    this.first = true;
    // ((FIX-2Ce, item 1; FIX-2Ca's choices 1 and 2 replaced) The turn of the flow, judged against the last drawn frame: the
    // processes the take of the layout that frame drew showed (DRAWN_IDS) and what narrowed it (DRAWN_TK: lens.js
    // narrowLens's target, the tracked terminal and the search's text; null for nothing), set when a frame draws the layout
    // taken last (drew); undefined until one has, and once the flow is cleared. TAKE_IDS, TAKE_TK: the last take's. TURN:
    // the last take's turn, null when it was none: {fresh: the processes shown now that the last drawn frame didn't show,
    // stay: those it showed that stay} (take).)
    this.drawnIds = undefined;
    this.drawnTk = undefined;
    this.takeIds = undefined;
    this.takeTk = undefined;
    this.turn = null;
    // ((FIX-2Ce, item 1) What a take no frame has drawn yet let go of for a process the last drawn frame showed (its cable
    // and head, its ripples, sparks and held touches: a narrowing typed and taken back between two frames), kept until a
    // frame draws, so a take that shows that process again finds it as it was drawn (take: unpark; drew lets it go).)
    this.parked = new Map();
    this.parkedR = null;
    // ((FIX-2Ci, item 1) The lights a narrowing's ripple handed on since the last drawn frame (hand): row key -> Set of ids.)
    this.handed = null;
    // ((FIX-2Ci, item 4) The touches unpark gave back to the take under way (take: BACK).)
    this.backT = null;
    // ((FIX-2Cm, item 1) The lights a hand-over replaced since the last drawn frame (hand): path -> {t, at} as it was.)
    // ((FIX-2Cp, item 3) {r: that light, by: the process it was the touch of, t: the touch whose light replaced it}, kept past
    // a frame while still the path's, for that process's return (take).)
    this.litWas = null;
    // ((FIX-2Cs, item 3) Rows whose light a growing cable's touch holds a picture before its place (row key -> Map id -> the
    // touch's time): that process's later ripple there lights at its own arrival (ripple).)
    this.ahead = null;
    // ((FIX-2Ce, item 1) The processes whose touch makes each row wait (WAIT_BY: key -> Set of ids, beside `waiting`) or
    // holds its light (LIGHT_BY, beside `lights`), so a turn lets go only of what no process it keeps holds.)
    this.waitBy = new Map();
    this.lightBy = new Map();
    // ((FIX-2Ce, item 1) The rows of the layout the last drawn frame drew (drew), beside KNOWN (the last take's): a row a
    // take no frame drew left out and the next one has again was never gone from the screen, so it isn't new there.)
    this.drawnKnown = null;
    this.now = 0;
    // The geometry source ({geo, rowBox(key)}: L2's, or main.js's stand-in) and the places it gave last (gsig).
    this.G = null;
    this.gsig = null;
    this.ctx = null;
    this.changed = false;
    this.shown = false;
    // ((SHOW-M) How many cables the cap left undrawn at the last wiring (0: none).) ((FIX-2Cv7, item 1) And when the first of
    // them stops being counted (its rest or end plus GONE_MS: wire's capTill), step's count due then.)
    this.capped = 0;
    this.capTill = Infinity;
  }
  // Nothing drawn (boxes mode, no picture).
  clear() {
    this.heads.clear(); this.cables = []; this.byId.clear(); this.circleOf.clear(); this.join = null; this.ripples = []; this.sparks = []; this.held = [];
    this.waiting.clear(); this.lights.clear(); this.known = new Set(); this.L = null; this.ctx = null; this.gsig = null;
    this.lit.clear(); this.relit.clear(); this.litOld.clear();
    this.kl = {}; this.sid = undefined;
    this.drawnIds = undefined; this.drawnTk = undefined; this.takeIds = undefined; this.takeTk = undefined; this.turn = null;
    this.parked.clear(); this.parkedR = null; this.waitBy.clear(); this.lightBy.clear(); this.drawnKnown = null; this.handed = null; this.backT = null; this.litWas = null; this.drawnAt = undefined;
    // ((FIX-2Cv7, item 6; REV-FIX-2Cv6's Nit 11) And what the old view's cables carried: a process both views list, held back
    // in the new one with no touch since, was left uncounted for touches its cable carried in the old one.)
    this.capOut.clear(); this.endSeen.clear(); this.freshRows = null; this.carried.clear();
    this.ahead = null;
    this.epoch = (this.epoch ?? 0) + 1;
  }
  // ((COUNTS-2C, REV-MERGE-2M2e's finding 3) Another space shown, or the shown one's picture gone (main.js follow, fail):
  // the layout taken and the picture it was of let go with the rest (clear), so nothing holds the old space's layout and
  // the next picture is this view's first, as in a flow made afresh (its touches lit and counted at once, its rows'
  // Row life from their touches: no light of the old space's view read for the paths nested spaces share).
  letGo() { this.clear(); this.took = null; this.pic = null; this.picAt = null; }
  /** Layout L (tree mode, T2's rows) of picture PIC at NOW (the monitor's clock): its cables into the root and the new
   * touches' ripples (rows new in L on their way waiting for them) and sparks. O: {visible: the visible set (procs: Set
   * of shown ids, dim: Set), else L's; G: the geometry source ({geo, rowBox}), else the one given before; ((SHOW-M)
   * cap: the most cables drawn (CABLES_MOST with the Safety limit on; absent: every one), keep: the ids that always keep
   * theirs (the one pointed at, the one picked)}. */
  take(L, pic, now, o = {}) {
    // ((FIX-2Cs, item 5) EPOCH: a take or a clear since (main.js litMerge keeps its answers within one).)
    this.epoch = (this.epoch ?? 0) + 1;
    if (!L || L.mode !== "tree" || !pic) { this.clear(); if (L && L.mode === "tree") L.circles = []; return; }
    // (The heads where they are now on their old targets, the waits run out by now.)
    this.step(now);
    if (o.G) this.G = o.G;
    this.L = L;
    // ((FIX-2Cs, item 3) The AHEAD marks whose lights have passed let go.)
    if (this.ahead?.size) for (const [k, a] of this.ahead) { if (!(this.lights.get(k) > now)) { this.ahead.delete(k); continue; } const by = this.lightBy.get(k); for (const id of [...a.keys()]) if (!by?.has(id)) a.delete(id); if (!a.size) this.ahead.delete(k); }
    const V = o.visible ?? L.visible ?? null, shown = V?.procs instanceof Set ? V.procs : null, dim = V?.dim instanceof Set ? V.dim : null;
    const procs = (pic.procs ?? []).filter(pr => pr && typeof pr.id === "string" && !pr.outside && (!shown || shown.has(pr.id)) && !dim?.has(pr.id));
    const ids = new Set(procs.map(p => p.id)), { up, gen } = folded(pic.procs, ids);
    // ((MOD-2C4d, the review's issue 1) Red ripples: the alerts' files and the project's alerts by lens.js alarmOf (a stat of
    // .env ripples in its toucher's colour).)
    // ((ALERT-2Cc, the lead's rule, Dec 15) Only while the file is drawn as an alert (tree.js L.alarms: a touch of it that's
    // more than a details read living), so a later ls -la or prompt stat of a file that alerted earlier ripples in its
    // toucher's colour; a process's red ring (and its cable kept under the cap) while a file one of its alerts names is.)
    const sens = L.alarms instanceof Set ? L.alarms : new Set([...(pic.alerts ?? []).map(a => a?.path), ...(pic.files ?? []).filter(f => alarmOf(f)).map(f => f.path)].filter(p => typeof p === "string"));
    const alarmed = new Set((pic.alerts ?? []).filter(a => typeof a?.proc === "string" && sens.has(a.path)).map(a => a.proc));
    const cap = Number.isFinite(o.cap) && o.cap >= 0 ? Math.floor(o.cap) : Infinity, keepIds = o.keep instanceof Set ? o.keep : new Set();
    // ((SHOW-M5) The chips' lens (tree.js L.lens, L.bright): the cables of the processes it leaves out fade to nothing and
    // keep their places (the video's: every cable's exit is worked out, the left-out ones drawn at 0), the ripples and
    // sparks of a kind turned off fade out, and only the touches it shows start new ones.) ((SHOW-M6, V4: r3v4_frame.py
    // fades each kind's ripples with the kind, from where they are) A ripple's lens level goes as a cable's: linear from
    // where it is, LENS_OUT_MS to nothing and LENS_IN_MS back (a kind turned off and on again comes back from where its
    // fade was); the touches it left out ripple mid-flight once their kind is turned on (unhold).)
    // ((TRACK-2C) A narrowed view's own lens (lens.js narrowLens) fades nothing unless the chips narrow too: CHIPSON.)
    const lens = L.lens ?? null, chipsOn = Boolean(lens) && lens.chips !== false, bright = chipsOn && L.bright instanceof Set ? L.bright : null;
    // ((SHOW-M8, the review of SHOW-M7's finding 4) The flow's first layout of a space (the monitor opened, another space
    // shown, the flow cleared): each touch kind's level starts at its target, as a new cable starts at its own (wire), so
    // a space shown with chips kept on holds the first picture's left-out touches instead of rippling them from full.)
    const sid = pic.space?.id ?? null, spaceNew = this.sid !== sid;
    if (this.sid !== sid) {
      this.sid = sid;
      this.kl = {};
      for (const k of LEVEL_KINDS) { const to = lensShows(lens, k, null) ? 1 : 0; this.kl[k] = { kFrom: to, kAt: now, kTo: to }; }
    }
    const lensMoved = (lens?.key ?? null) !== (this.lens?.key ?? null) || Boolean(lens && lens.alerts !== this.lens?.alerts);
    if (lensMoved) {
      for (const r of [...this.ripples, ...this.sparks]) {
        const to = lensShows(lens, r.did, r.path, r.det) ? 1 : 0;
        if ((r.kTo ?? 1) !== to) { r.kFrom = this.lensAt(r, now); r.kAt = now; r.kTo = to; this.changed = true; }
      }
      // ((SHOW-M7, the review of SHOW-M6, finding 5: V4 draws a kind's ripples at one level, r3v4_view.py) Each touch
      // kind's own level, from where it is: a ripple starting during its kind's fade starts at it.)
      for (const k of LEVEL_KINDS) {
        const K = this.kl[k] ??= { kFrom: 1, kAt: now, kTo: 1 }, to = lensShows(lens, k, null) ? 1 : 0;
        if (K.kTo !== to) { K.kFrom = this.lensAt(K, now); K.kAt = now; K.kTo = to; }
      }
    }
    this.lens = lens;
    // ((FIX-2Ce, item 1; the lead's call, Dec 16 18:31, replacing FIX-2Ca's choices 1 and 2: the flow's own order (the cable
    // lands, `/` lights, the ripple runs, then the row lights) is never drawn backwards, since comet is a visual debugger and
    // an effect drawn before its cause is untrue) A TURN: what narrows the view changed (its start, its end: untracked, the
    // search cleared; one target for another: the tracked terminal changed straight, a search changed) and the processes it
    // shows (SEEN: the visible set's) aren't those the last drawn frame showed, both judged against that frame (drew), so a
    // middle state no frame drew (fast typing) is no change, and a keystroke that shows the same processes is no turn at all.
    // At a turn each process goes by what the last drawn frame showed of it:
    // - FRESH, one it didn't show (coming back, or the new target's): drawn as it stands, as FIX-2Ca drew every process: its
    //   cable made grown, its head at its place (wire, place), this picture's touches rippling drawn only (`mid`: no row
    //   waits for them, no light held), so its rows light at once (FIX-2Ca, REV-TRACK-2C's Low 8: they came back a second
    //   late, their cables growing again);
    // - STAY, one it showed that stays in view: its order as ever: a growing cable grows on, its ripples on their way go on
    //   holding their rows, its rows light when they arrive (REV-FIX-2Ca's probes 91, 92 and 94: FIX-2Ca lit them 0.4-1 s
    //   early, ahead of their ripples and cables);
    // - one it showed that leaves takes its look with it: what it held let go (its ripples end at once below, the waits and
    //   lights only it held go: waitBy, lightBy), and a row both a staying and a leaving one touched is drawn at once in the
    //   staying one's look, lit only once that one's own light has come (main.js turnLooks; (FIX-2Ca, item 3) rg's look on
    //   src/shared.rs for 1.9 s after T3 -> T1).
    // A view's first take of a space is no turn (SPACE_NEW, and none before a frame has drawn).
    const tk = lens?.procs ? lens.target ?? null : null;
    const seen = shown ?? new Set((pic.procs ?? []).map(pr => pr?.id).filter(id => typeof id === "string"));
    let turn = null;
    if (!spaceNew && this.drawnIds !== undefined && tk !== this.drawnTk && !sameIds(seen, this.drawnIds)) {
      const freshIds = new Set(), stay = new Set();
      for (const id of seen) (this.drawnIds.has(id) ? stay : freshIds).add(id);
      turn = { fresh: freshIds, stay };
    }
    this.takeIds = seen; this.takeTk = tk; this.turn = turn;
    // ((FIX-2Ce, item 1) What a take since the last drawn frame let go of, back first (another space: let go for good); the
    // filter below and the wiring let go of it again for a process this take doesn't show either.)
    if (spaceNew) { this.parked.clear(); this.parkedR = null; this.litWas = null; this.ahead = null; } else this.unpark(now);
    // ((FIX-2Cp, item 3; REV-FIX-2Cm's issue 4, probe 102) A process back at a turn (FRESH) has the lights a hand-over took from
    // its touches put back (hand's LIT_WAS), while each path's light is still the one handed and its own is kept (LIT_KEEP_MS):
    // its touches live their Row life from their own lights, as had the view never been narrowed. The rest kept while still
    // the path's, let go once a newer touch's light or the keeping's end replaced them.)
    if (this.litWas?.size) for (const [p, x] of [...this.litWas]) {
      const cur = this.lit.get(p), still = cur !== undefined && cur.t === x.t && x.r.at + LIT_KEEP_MS >= now;
      if (still && !(turn !== null && turn.fresh.has(x.by))) continue;
      if (still) { this.lit.set(p, x.r); this.relit.add(p); }
      this.litWas.delete(p);
    }
    // ((TRACK-2C) A narrowed view (L.lens with its target, lens.js narrowLens): the ripples, sparks and held touches of a
    // process outside its target end at once, as its cable does, so nothing of it moves on the tree from the layout the
    // narrowing starts with.) ((FIX-2Ce, item 1) Those of a process the last drawn frame showed parked till a frame draws.)
    // ((FIX-2Ce) The held touches by their own process: each held entry is a picture's list of them, so the filter kept every
    // one before (an entry has no `pr`), and a chip turned on in a narrowed view rippled another process's held touch.)
    if (lens?.procs) {
      const P = lens.procs, mine = r => !r.by || P.has(r.by), seenThen = id => this.drawnIds?.has(id) === true;
      if (this.ripples.some(r => !mine(r)) || this.sparks.some(r => !mine(r))) {
        // ((FIX-2Ci, item 1; REV-FIX-2Ce's issue 1) A ripple of a process the narrowing leaves out hands the row's light on to
        // the touches it stood for of the processes the view shows (hand), so their row waits for them as it waited.)
        // ((FIX-2Cm, item 3) Each at its own part's light.)
        for (const r of this.ripples) if (!mine(r) && !r.mid && r.also && lastOf(r) > now) for (const a of r.also) if (P.has(a.id) && alsoAt(r, a) > now) this.hand(r.key, a, alsoAt(r, a), now, r.by);
        const out = this.ripples.filter(r => !mine(r) && seenThen(r.by)), outS = this.sparks.filter(r => !mine(r) && seenThen(r.by));
        if (out.length || outS.length) { const R = this.parkedR ??= { ripples: [], sparks: [], held: [] }; R.ripples.push(...out); R.sparks.push(...outS); }
        this.ripples = this.ripples.filter(mine); this.sparks = this.sparks.filter(mine); this.changed = true;
      }
      if (this.held.length) {
        const kept = [];
        for (const b of this.held) {
          const list = b.list.filter(t => !t.pr || P.has(t.pr.id)), gone = b.list.filter(t => t.pr && !P.has(t.pr.id) && seenThen(t.pr.id));
          if (gone.length) (this.parkedR ??= { ripples: [], sparks: [], held: [] }).held.push({ ...b, list: gone });
          if (list.length) kept.push(list.length === b.list.length ? b : { ...b, list });
        }
        this.held = kept;
      }
    }
    this.ctx = { procs, up, gen, order: new Map(procs.map((p, i) => [p.id, i])), alarmed, sens, listed: new Set((pic.procs ?? []).map(p => p?.id)), cap, keepIds, bright: chipsOn ? bright ?? new Set() : null, pic, turn };
    // (The rows new in this layout: not shown yet, so a ripple's way may make them wait.) ((FIX-2Ce, item 1) Nor a row the
    // last drawn frame drew (DRAWN_KNOWN): one a take no frame drew left out was never gone from the screen; its waits and
    // lights kept till a frame draws without it (drew).)
    const rows = Array.isArray(L.rows) ? L.rows : [], fresh = new Set(), dk = this.drawnKnown;
    for (const r of rows) if (!this.known.has(r.key) && !(dk !== null && dk.has(r.key))) fresh.add(r.key);
    // ((FIX-2Cv7, item 4) Kept for main.js flowTake, which lets those rows' last-drawn records go.)
    this.freshRows = fresh;
    this.known = new Set(rows.map(r => r.key));
    for (const k of [...this.waiting.keys()]) if (!this.known.has(k) && !(dk !== null && dk.has(k))) { this.waiting.delete(k); this.waitBy.delete(k); }
    for (const k of [...this.lights.keys()]) if (!this.known.has(k) && !(dk !== null && dk.has(k))) { this.lights.delete(k); this.lightBy.delete(k); }
    this.wire(now);
    // ((M1) Every shown process, cable or not, for the process Inspector's list (words.js inspectSpace); the heads alone are
    // L.circles.)
    L.comets = (pic.procs ?? []).filter(pr => pr && typeof pr.id === "string" && (!shown || shown.has(pr.id)))
      .map(pr => ({ id: pr.id, pr, color: procColor(pr), dim: Boolean(dim?.has(pr.id)), behind: null }));
    if (lensMoved && this.held.length) this.unhold(now);
    // ((FIX-2Ci, item 4; REV-FIX-2Ce's issue 4, probe 92) The touches a picture taken under a narrowing no frame drew left out
    // for a process the last drawn frame showed (BACK: unpark gave them back, each with its take's clock and first touch, b0
    // and z0): those of a process this take shows go their way now, in that picture's rhythm, as had the narrowing never been
    // typed; the others are parked again till a frame draws. Before, such a picture's touches were never read: "x" typed, a
    // picture, "x" taken back, all between two frames, lit ssh's new src/n1.rs at once, with no ripple.)
    const back = this.backT;
    this.backT = null;
    let backs = null;
    // ((FIX-2Cm, item 2; REV-FIX-2Ci's issue 2, probe 86) Parked again only while it could still ripple (REST_MS: see drops an
    // older one), so while no frame draws (a hidden window, a screen that's off, the narrowing changed from elsewhere) they
    // don't pile up take after take: 93 of ssh's touches after 60 s, the oldest 60 s old, each holding its picture's process.)
    if (back) for (const t of back) { if (ids.has(t.pr.id)) (backs ??= []).push(t); else if (this.drawnIds?.has(t.pr.id) && now - t.t <= REST_MS) ((this.parkedR ??= { ripples: [], sparks: [], held: [] }).touches ??= []).push(t); }
    const newPic = pic !== this.pic;
    if (newPic || backs) {
      const after = this.picAt, was = this.pic;
      // ((MOD-2C4e) The view's first picture of a space (comet opened, another space shown, the flow cleared): what it finds,
      // its touches made before the view showed them: its cables grow as they come but nothing waits for them, and the
      // files Inspector and the chips list and count it at once (main.js filesFollow, counts: `first`). From the next
      // picture on a new cable's touches wait for it to land and they follow the rows (round 2's videos all start at rest).)
      if (newPic) {
        this.first = was == null || spaceNew;
        this.pic = pic;
        this.picAt = Number.isFinite(pic.at) ? pic.at : now;
      }
      // (Each row's newest touch since the picture before, within REST_MS, in the order they came.)
      // ((SHOW-M, show-contract.md §4.1) A library read (Library reads on: its entry's `library`) runs no ripple, takes no
      // slot of RIPPLES_PER or RIPPLES_MAX and is never followed: its row lights at once, as a touch past the caps does. The
      // engine puts none in `places`; one in a trail without places (or anywhere) is left out here too.)
      const libs = libPaths(pic);
      const last = new Map(), hid = lens ? [] : null, fl = lens ? new Map() : null;
      // ((FIX-2Ci, item 1; REV-FIX-2Ce's issue 1) ALSO (ALSO_F for FL): each row's newest touch by each other process that its
      // one ripple, the newest touch's, stands for (row key -> process id -> that touch).)
      const also = new Map(), alsoF = lens ? new Map() : null;
      // ((FIX-2Cp, item 2) OLDEST: each row's oldest touch in this take by each process (row key -> id -> its time), the start
      // of the batch its part of the row stands for (a part's `t0`: flow.js touchLit).)
      const oldest = new Map(), t0Of = (k, id) => oldest.get(k)?.get(id);
      const absorb = (A, k, x) => { let m = A.get(k); if (!m) A.set(k, m = new Map()); const h = m.get(x.pr.id); if (!h || x.t > h.t) m.set(x.pr.id, x); };
      // ((MOD-2C4) Each folder's own touch since the picture before (its who rows: folderTouches), as a place.)
      // ((MOD-2C4b, the PC's replay of truth 01) "Since" by what the picture before held, not by its `at`: the engine sends a
      // touch in the picture after the one it happened before (eza's at 869-876 ms came at 1,000, after the picture at
      // 900), so its time can be older than that `at`, and such folders lit at once, before their ripples and before the
      // files touched ahead of them (as places, those wait).)
      const FT = newPic ? folderTouches(pic) : null, FT0 = newPic && was && after != null ? folderTouchTimes(was) : null;
      const touchesOf = pr => { const mine = newTouches(pr, after), ft = FT?.get(pr.id); if (ft) for (const t of ft) if (after == null || (FT0 ? !(FT0.get(`${t.id}\u0000${t.path}`) >= t.t) : t.t > after)) mine.push(t); return mine; };
      let first = Infinity;
      const see = (pr, t, out) => {
        if (now - t.t > REST_MS) return;
        if (libs !== null && libs.has(t.path)) return;
        // ((SHOW-M6) One the lens leaves out: held (each process's newest HELD_PER), for its kind turned on mid-flight.)
        // ((SHOW-M7, the review of SHOW-M6, finding 5) Unless its kind is still fading out: it ripples at its kind's
        // level, as V4 draws it (a row's one ripple a touch of a kind on's first: fl).) ((SHOW-M8, finding 4) One whose
        // kind keeps no level (none: an older engine's trail; a word the chips don't know) is held, as before SHOW-M7.)
        const off = lens !== null && !lensShows(lens, t.did, t.path, t.det), K = off && typeof t.did === "string" ? this.kl[t.did] : undefined;
        if (off && !(K && this.lensAt(K, now) > 0)) { if (t.t < first) first = t.t; heldKeep(out, t); return; }
        const row = rowFor(L, t.path), M = off ? fl : last, A = off ? alsoF : also;
        if (!row) return;
        { let o = oldest.get(row.key); if (!o) oldest.set(row.key, o = new Map()); const x = o.get(pr.id); if (x === undefined || t.t < x) o.set(pr.id, t.t); }
        const had = M.get(row.key);
        if (!(had?.t > t.t)) { M.set(row.key, { ...t, pr, row }); if (had && had.pr.id !== pr.id) absorb(A, row.key, had); }
        else if (had.pr.id !== pr.id) absorb(A, row.key, { ...t, pr, row });
      };
      const seeAll = (pr, ts) => { const out = hid ? [] : null; for (const t of ts) see(pr, t, out); if (out?.length) for (const t of out) { t.pr = pr; t.sens = sens.has(t.path); hid.push(t); } };
      // ((FIX-2Cs, item 3) PLACED_BY: a process whose cable still grows (not in the view's first picture, nor fresh at a turn:
      // those are drawn as they stand) -> the paths its touches of this take name (AHEAD below).)
      const placedBy = new Map(), aheadOf = pr => { if (this.first || (turn !== null && !turn.stay.has(pr.id)) || !Array.isArray(pr.files) || !pr.files.length) return false; const c = this.byId.get(pr.id); return Boolean(c) && !c.grown && this.landOf(pr.id, now) > now; };
      // ((FIX-2Cw, item 4; REV-FIX-2Cs's Low, scenes 403grown and 403late; the lead's call, Dec 17) A place whose touch (its
      // path, process and time) the picture before already had (its process's `files`: the touch reached the who rows a picture
      // ahead of its place) and whose row has lit by it (no light of its own still to come: litHas, litOf; a grown cable's such
      // touch lit at once, a growing one's as its cable landed, AHEAD) makes no ripple at all: it ran to a row lit for most of
      // a second, a cause drawn after its effect (his reel: 12 in 80 s, up to 928 ms; a drawn-only one would draw the same).
      // Not in the view's first picture nor for a process fresh at a turn: those are drawn as they stand. One whose own light
      // is still to come (AHEAD's, its cable still growing) ripples as before, lighting it at its own arrival.)
      let had0 = null;
      const litAlready = (pr, ts) => {
        if (this.first || !was || (turn !== null && !turn.stay.has(pr.id)) || !Array.isArray(pr.places) || !pr.places.length) return ts;
        if (had0 === null) { had0 = new Map(); for (const q of was.procs ?? []) if (q && typeof q.id === "string" && Array.isArray(q.files)) had0.set(q.id, q.files); }
        const old = had0.get(pr.id);
        if (!old || !old.length) return ts;
        let m = null, out = null;
        for (let i = 0; i < ts.length; i++) {
          const t = ts[i];
          if (m === null) { m = new Map(); for (const g of old) if (Array.isArray(g) && typeof g[0] === "string") m.set(g[0], Number(g[2])); }
          // ((FIX-2Cw2, item 1; REV-FIX-2Cw's issue 1) By the touch's own light (litHas): litOf answers for a touch with none of its
          // own with an older touch's light still to come on the path, another process's, so a place whose touch had lit at once,
          // or lights with that other ripple, was kept and rippled to a row already drawn lit (his reel: 113 places, 4 rows lit
          // about 925 ms before their ripple) and the merge, which had counted the touch at once, then counted it before its new
          // part lit (the reel probe's EARLY, 6 path-frames).)
          const gone = m.get(t.path) >= t.t && !(this.litHas(t.path, t.t) && this.litOf(t.path, t.t) > now);
          if (gone && out === null) out = ts.slice(0, i);
          else if (!gone && out !== null) out.push(t);
        }
        return out ?? ts;
      };
      // ((FIX-2Cw2, item 4) PLACED: each process's touches this take has places for (AT_ONCE below).)
      const placed = newPic ? new Map() : null;
      if (newPic) for (const pr of procs) { const ts = litAlready(pr, touchesOf(pr)); placed.set(pr.id, ts); if (aheadOf(pr)) placedBy.set(pr.id, new Set(ts.map(t => t.path))); seeAll(pr, ts); }
      // ((FIX-2Ci, item 4) The touches given back, by their process as this picture has it.)
      if (backs) { const by = new Map(); for (const t of backs) { const l = by.get(t.pr.id); if (l) l.push(t); else by.set(t.pr.id, [t]); } for (const [id, ts] of by) seeAll(procs.find(x => x.id === id) ?? ts[0].pr, ts.map(({ pr: _p, ...t }) => t)); }
      // ((FIX-2Ci, item 4) A new picture's touches by a process the last drawn frame showed that this take's narrowing leaves
      // out: parked with this take's clock, till a frame draws (unpark gives them back to the next take).)
      let parked = null;
      if (newPic && lens?.procs && this.drawnIds !== undefined && !spaceNew) for (const pr of pic.procs ?? []) {
        if (!pr || typeof pr.id !== "string" || pr.outside || ids.has(pr.id) || !this.drawnIds.has(pr.id)) continue;
        // ((FIX-2Cm, item 2) Its process by its id alone: the take that gives it back finds the process in its own picture
        // (BACKS: those it shows), so no parked touch holds a picture's process object.)
        for (const t of touchesOf(pr)) if (now - t.t <= REST_MS && !(libs !== null && libs.has(t.path))) (parked ??= []).push({ ...t, pr: { id: pr.id }, b0: now });
      }
      if (fl) for (const [k, t] of fl) if (!last.has(k)) { last.set(k, t); const a = alsoF.get(k); if (a) also.set(k, a); }
      // (T0: the first of this take's own touches, the replay's start; one given back keeps its picture's: b0, z0.)
      const list = [...last.values()].sort((a, b) => a.t - b.t), own = list.find(t => t.b0 === undefined), t0 = own ? own.t : 0;
      if (parked) { const z0 = Math.min(own ? t0 : Infinity, ...parked.map(t => t.t)); for (const t of parked) t.z0 = z0; ((this.parkedR ??= { ripples: [], sparks: [], held: [] }).touches ??= []).push(...parked); }
      // ((MOD-2C4, TRUTH-2C's finding 10) In the order they were touched: a touch past the caps gets no ripple and lights
      // with the latest ripple of the touches before it (lit: the latest light so far), not at once before them (`ls`
      // lit its last two files first, the five before them 0.4-1.2 s later). No row lights later than the last ripple's.)
      // ((MOD-2C4d, the review of mod-2c-truth's issue 9) And shows with it: a new row past the caps (and the new rows on its
      // way) waits to show as long as the newest ripple so far makes its own row wait (shows), so no row shows before the
      // rows touched ahead of it (notes.txt, run.sh and eza's folders were on screen while app.log and README.md, touched
      // before them, waited for their ripples).) ((MOD-2C4e, the review of MOD-2C4d's issue 3) Only the past-cap row itself
      // and the new folders on its way that no ripple made wait: a folder a ripple runs through keeps its own wait, so it
      // unfolds as the ripple front reaches its parent (a new /a/ and /a/b/ waited for the newest rippled row, 267 ms, while
      // the front passed them at 0 and 133).)
      // ((MOD-2C4e, the review of MOD-2C4d's issue 4: round 2's order, video 21's (manim/s21_root.py:520-535), F2's text) A
      // new cable's touches wait for it: the cable grows to `/`'s input first (GROW_MS from its birth: landOf), `/` lights
      // as it lands, then each ripple runs down to its row, from the landing in the rhythm its process's touches came
      // (from its first: f0); a row with no ripple of its own (`/`'s own touch, one past the caps, an alert's) lights and
      // shows no sooner than its cable lands. A grown cable's touches start as before (now, in the picture's rhythm). The
      // files Inspector's rows and the chips' counts follow the rows (main.js filesFollow, counts).)
      // (F0: each process's first touch replayed while its cable grows, kept on its cable from picture to picture, so the
      // touches of the pictures that come while it grows keep the rhythm they came in after the landing, none piled there.)
      let lit = now, shows = now;
      const f0 = new Map();
      for (const t of list) if (!f0.has(t.pr.id)) { const c = this.byId.get(t.pr.id); f0.set(t.pr.id, c && !c.grown ? (c.f0 ??= t.t) : t.t); }
      // (A process's ripples keep the rhythm its touches came in from its last ripple on (its cable's rs, rt: when that
      // ripple starts, its touch's time), so those of the pictures after its cable landed don't catch up with the ones that
      // waited for it (five of one process at once is the cap, and a burst's every touch keeps its ripple): while its last
      // ripple is still to start, this picture's touches are moved on by as much as its first one needs (SH: its shift, by
      // process), GROW_MS at most, keeping their own rhythm.)
      // ((MOD-2C4g, REV-MOD-2C4f's finding 5; the lead's call, Dec 14 09:27) The shift shrinks once the cable has landed.
      // While it grows, the touches keep their rhythm after the ripples that wait for it (SH, as above): the order on
      // screen stays the cable landing, `/`, the ripple, the rows. A process whose first touch after its cable landed finds
      // its ripples still to start (its `cu`: catching up; decided once, at that touch) has each next ripple start as soon as the order allows (never before its process's last one, so
      // no row lights before one touched earlier) and, for CATCH_MS after the landing, as the ripple cap does (fewer than
      // RIPPLES_PER of its process at once: no sooner than its fifth newest one's start plus RIPPLE_MS and TRACE_MS, GROW_MS
      // after its own time at most), so every touch keeps its ripple where its rhythm leaves room (a touch every 200 ms is
      // back at the normal delay about 1.2 s after the landing, every 400 ms 0.6 s); after CATCH_MS, as the order alone
      // allows: a touch the cap then leaves without a ripple lights with its process's latest light (`lit` on its cable),
      // never before it, and shows no sooner than its latest row (`sh`). Caught up (a ripple at its own time): the rule
      // above again. Before, the shift stayed GROW_MS for as long as the program kept touching (1.1 s from touch to light,
      // the files Inspector and the chips with it).)
      const SH = new Map();
      // ((MOD-2C6) The lights kept no longer than any Row life needs them.)
      if (this.lit.size) for (const [p, r] of this.lit) if (r.at + LIT_KEEP_MS < now) this.lit.delete(p);
      if (this.litOld.size) for (const [p, a] of this.litOld) { const k = a.filter(x => x.at + LIT_KEEP_MS >= now); if (!k.length) this.litOld.delete(p); else if (k.length !== a.length) this.litOld.set(p, k); }
      // ((FIX-2Ci, item 1; REV-FIX-2Ce's issue 1: one ripple a row, the newest touch's, so a staying process's touch under a
      // leaving one's had nothing left to wait for at the narrowing's start, and was drawn lit in the key's frame, its cable at
      // 0, 👁 counting it a second later) Each touch the row's ripple stands for (ALSO) is held with it: its process holds
      // the waits the ripple makes on its way, as the ripple's own does, and the ripple holds the row's light for it too
      // (its `also`: pendingBy), so a turn that lets go of the newest toucher hands the light on to a staying one (hand: as
      // the ripple would arrive and no sooner than that one's cable lands), lit when a view never narrowed lights it. With
      // no ripple holding the row: at a turn under a fresh process's (drawn only) its own light so (ARR: when the ripple would
      // arrive); past the caps the newest touch's light, held for it too. At a turn a fresh process's is drawn as it stands.
      // (A view never narrowed lights the row as ever, with its one ripple.)
      const absorbed = (t, rr, arr) => {
        const A = also.get(t.row.key);
        if (!A) return;
        for (const a of A.values()) {
          if (a.pr.id === t.pr.id) continue;
          if (turn !== null && !turn.stay.has(a.pr.id)) { this.litSet(a.path, a.t, now); continue; }
          for (const k of chainOf(L, t.row) ?? [t.row.key]) { const by = this.waitBy.get(k); if (by?.has(t.pr.id) && this.waiting.get(k) > now) by.add(a.pr.id); }
          // ((FIX-2Cm, item 3; REV-FIX-2Ci's issue 3, probe 83) Its part lights as the ripple carrying it arrives and no sooner
          // than its own cable lands (alsoOn's `at`), not with the row's first light: in a view never narrowed rg's eye was drawn
          // on src/plain.rs with ssh's ripple, 200 ms before rg's cable landed; ssh's pencil still lights with ssh's ripple.)
          // ((FIX-2Cs, item 4) Its own light kept for its touch (litOld), so its part lives its Row life from it; a touch lit
          // already (a place the picture sends again) keeps its first light (alert2c 8a: cat's read of .env, sent again with ls's
          // stat, lit red again 2.5 s after its life).)
          if (rr) { if (a.pr.id !== rr.by) { this.alsoOn(rr, { id: a.pr.id, path: a.path, t: a.t, at: Math.max(rr.start + RIPPLE_MS, this.landOf(a.pr.id, now)), t0: t0Of(t.row.key, a.pr.id) }, now); const x = rr.also?.find(q => q.id === a.pr.id); if (x && !rr.mid && !this.litHas(a.path, a.t)) this.litSet(a.path, a.t, alsoAt(rr, x)); } continue; }
          // ((FIX-2Cm, item 3) Past the caps (no ripple: one light a row), the row's light no sooner than its cable lands either.)
          if (arr === null) { const l = this.lights.get(t.row.key), la = this.landOf(a.pr.id, now); if (l > now || la > now) this.lightLater(t.row.key, Math.max(l ?? -Infinity, la), a.pr.id); continue; }
          this.hand(t.row.key, { id: a.pr.id, path: a.path, t: a.t }, arr, now);
        }
      };
      for (const t of list) {
        // ((FIX-2Ca, item 2; FIX-2Ce, item 1) At a turn a fresh process's touch ripples in the picture's rhythm, drawn only:
        // it makes no row wait and holds no light (its row lit as the layout has it), and leaves nothing on its cable for
        // later lights; never over a staying process's ripple on its way to that row (one ripple a row: that one goes on,
        // its row's light with it). A staying one's goes as ever.)
        if (turn !== null && !turn.stay.has(t.pr.id)) {
          const on = this.ripples.find(r => r.key === t.row.key && !r.mid && turn.stay.has(r.by) && lastOf(r) > now), st = (t.b0 ?? now) + Math.min(REPLAY_MS, Math.max(0, t.t - (t.z0 ?? t0)));
          if (!on) this.ripple(t.row, t.pr, t.did, st, null, sens.has(t.path) || Boolean(t.row.sens), t.path, now, t.det, t.t);
          // ((FIX-2Ce, item 3) Its row lit in the turn's frame: its Row life from it (litOf), the files Inspector and the chips
          // with it, not from its touch.)
          this.litSet(t.path, t.t, now);
          // ((FIX-2Ci, item 1) A staying process's touch it stands for lights as the ripple would arrive: the staying one's on
          // its way there, else its own.)
          absorbed(t, on ?? null, on ? null : st + RIPPLE_MS);
          continue;
        }
        const land = this.landOf(t.pr.id, now), sensT = sens.has(t.path) || Boolean(t.row.sens), c = this.byId.get(t.pr.id);
        const base = Math.max((t.b0 ?? now) + Math.min(REPLAY_MS, Math.max(0, t.t - (t.z0 ?? t0))), land + Math.min(REPLAY_MS, Math.max(0, t.t - f0.get(t.pr.id))));
        let shift = SH.get(t.pr.id), start = base;
        if (shift === undefined) { shift = c && Number.isFinite(c.rs) && c.rs > now ? Math.min(GROW_MS, Math.max(0, c.rs + Math.min(REPLAY_MS, Math.max(0, t.t - c.rt)) - base)) : 0; SH.set(t.pr.id, shift); }
        if (c && c.cu === undefined && land <= now) c.cu = shift > 0 && now < c.born + GROW_MS + CATCH_MS;
        if (c?.cu === true) {
          const lo = Math.max(base, Number.isFinite(c.rs) ? c.rs : -Infinity);
          start = now < c.born + GROW_MS + CATCH_MS ? this.catchUp(t.pr.id, t.row.key, lo, base + GROW_MS) : lo;
          // (Caught up: the rule above again, from this touch on (this picture's next ones too, at their own times).)
          if (start <= base) { c.cu = false; SH.set(t.pr.id, 0); }
        } else start += shift;
        if (c) { c.rs = start; c.rt = t.t; }
        if (this.ripple(t.row, t.pr, t.did, start, fresh, sensT, t.path, null, t.det, t.t)) {
          // ((MOD-2C6) Its light: the ripple's arrival (a row touched again before it arrived lights with the first).)
          const rr = this.ripples[this.ripples.length - 1];
          // ((FIX-2Cm, item 3) Its own part's light.) ((FIX-2Cp, item 2) Its batch from this take's oldest touch of the row by
          // its process, or an earlier one's whose light it keeps (ripple's T0).)
          if (!rr.mid) this.litSet(t.path, t.t, ownAt(rr));
          { const b = t0Of(t.row.key, t.pr.id) ?? t.t; rr.t0 = rr.t0 === null ? null : rr.t0 !== undefined && rr.t0 < b ? rr.t0 : b; }
          if (start + RIPPLE_MS > lit) lit = start + RIPPLE_MS;
          const ws = this.waiting.get(t.row.key);
          if (ws != null && ws > shows) shows = ws;
          if (c) { if (!(c.lit >= start + RIPPLE_MS)) c.lit = start + RIPPLE_MS; if (ws != null && !(c.sh >= ws)) c.sh = ws; }
          absorbed(t, rr, null);
          continue;
        }
        // (An alert's row past the caps waits for no ripple, only for its cable. `/`'s own touch (no ripple: every ripple
        // starts there) lights as its ripple would start, the cable landed: `/` lights as the cable lands, the rows after.)
        // ((MOD-2C4g) Nor sooner than its process's own latest light and row, from this picture or one before (a row whose
        // light still waits keeps it: touched again, it lights once, as its first ripple arrives).)
        const isRoot = t.row.key === rootOf(L)?.key, due = sensT || isRoot ? null : this.lightAt(t.row.key, now), mine = Boolean(c) && !sensT && !isRoot && due === null;
        // ((FIX-2Cm, item 7; REV-FIX-2Ce's older finding) A row touched again past the caps before its light came lights as that
        // light comes (DUE), as one touched again before its ripple arrived: re-touched past the caps in every picture, its light
        // was put off picture after picture (the latest ripple of the new picture's touches before it), the tree never lighting
        // it while the files Inspector listed it at its first due.)
        const at0 = isRoot ? start : sensT ? land : Math.max(lit, land, mine && c.lit > now ? c.lit : -Infinity), at = due !== null && due < at0 ? due : at0, sh = sensT || isRoot ? land : Math.max(shows, land, mine && c.sh > now ? c.sh : -Infinity);
        if (at > now) { this.lightLater(t.row.key, at, t.pr.id); this.litSet(t.path, t.t, at); }
        // ((FIX-2Cp, item 4; REV-FIX-2Cm's RVM-2) Its part of a row another process's ripple is on its way to: that ripple stands for
        // it, at its own light (apartKeys, partLooks): once its light passed nothing said the row's parts were apart, and ssh's
        // write past the caps lit at +503 ms waited for rg's ripple, at +1,000.)
        if (at > now) { const R = this.ripples.find(r => r.key === t.row.key && !r.mid && r.by !== t.pr.id && lastOf(r) > now); if (R) this.alsoOn(R, { id: t.pr.id, path: t.path, t: t.t, at, t0: t0Of(t.row.key, t.pr.id) }, now); }
        if (mine && !(c.lit >= at)) c.lit = at;
        if (sh > now && fresh.has(t.row.key)) for (const k of chainOf(L, t.row) ?? [t.row.key]) {
          if (!fresh.has(k)) continue;
          const wk = this.waiting.get(k);
          if (k === t.row.key ? !(wk >= sh) : wk == null) this.waiting.set(k, sh);
          // ((FIX-2Ce, item 1) Its process holds the wait whoever's time it has.)
          if (k === t.row.key || this.waiting.get(k) === sh) this.holdBy(this.waitBy, k, t.pr.id);
        }
        absorbed(t, null, null);
      }
      // ((MOD-2C4g, REV-MOD-2C4f's finding 4) A library read (Library reads on) is no place: by its entry's who rows, a row a
      // growing cable's process read lights and shows as that cable lands (the latest of its readers'), as any row with no
      // ripple of its own, so it isn't lit, listed or counted before (it was at the take, a second before the cable).)
      if (libs !== null && libs.size) for (const ls of [pic.files, pic.outside]) for (const e of Array.isArray(ls) ? ls : []) {
        if (e?.library !== true || !Array.isArray(e.who) || !libs.has(e.path)) continue;
        let land = -Infinity;
        const by = [];
        for (const w of e.who) { const id = w?.[0], t = Number(w?.[3]); if (typeof id === "string" && ids.has(id) && now - t <= REST_MS) { const l = this.landOf(id, now); if (l > land) land = l; if (l > now) by.push(id); } }
        if (land > now) { const row = rowFor(L, e.path); if (row) { this.landRow(L, row, land, fresh, by); this.litSet(e.path, Number(e.last), land); } }
      }
      // ((FIX-2Cs, item 3; REV-FIX-2Cp's Low, his reel's frames 21-22 and 165-166) A touch a picture's entry has (its process's
      // `files`, its who rows) a picture before that process's places do, its cable still growing: its row lights and shows as
      // that cable lands, as any row with no ripple of its own (a library read's above), so it isn't drawn lit, listed or
      // counted before its cause (a just-born rg's read was drawn lit at once, the chips and the files Inspector with it,
      // 626 ms before its cable landed); the ripple its place makes in a picture after lights it at its own arrival (AHEAD:
      // ripple doesn't take that light as one it holds). Touches with no place ever (most of a process's files: his reel's
      // 1,964 in 170 pictures, 127 placed later) are left as they were once its cable has landed.
      if (placedBy.size) {
        let ents = null, olds = null;
        for (const pr of procs) {
          const P = placedBy.get(pr.id);
          if (P === undefined) continue;
          const land = this.landOf(pr.id, now);
          if (olds === null && was) { olds = new Map(); for (const q of was.procs ?? []) if (q && typeof q.id === "string" && Array.isArray(q.files)) olds.set(q.id, q.files); }
          let had = null;
          const old = olds?.get(pr.id);
          for (const f of pr.files) {
            if (!Array.isArray(f) || typeof f[0] !== "string") continue;
            const p = f[0], t = Number(f[2]);
            if (!Number.isFinite(t) || now - t > REST_MS || P.has(p) || (libs !== null && libs.has(p))) continue;
            if (old) { if (had === null) { had = new Map(); for (const g of old) if (Array.isArray(g) && typeof g[0] === "string") had.set(g[0], Number(g[2])); } if (had.get(p) >= t) continue; }
            if (ents === null) { ents = new Map(); for (const ls of [pic.files, pic.outside]) for (const e of Array.isArray(ls) ? ls : []) if (e && typeof e.path === "string") ents.set(e.path, e); }
            let did = null, dt = -Infinity;
            for (const w of ents.get(p)?.who ?? []) if (Array.isArray(w) && w[0] === pr.id) kindsDone(w, (k, tk) => { if (k !== "gone" && tk >= dt) { dt = tk; did = k; } });
            if (lens !== null && !lensShows(lens, did, p)) continue;
            const row = rowFor(L, p);
            if (!row) continue;
            this.landRow(L, row, land, fresh, [pr.id]);
            this.litSet(p, t, land);
            let a = (this.ahead ??= new Map()).get(row.key);
            if (!a) this.ahead.set(row.key, a = new Map());
            a.set(pr.id, t);
          }
        }
      }
      if (hid) for (const t of hid) t.land = this.landOf(t.pr.id, now);
      this.hold(hid, now, list.length ? Math.min(t0, first) : first);
      // (A new row with no ripple of its own shows with its parent, never before it.) ((FIX-2Ce, item 1) Held by its
      // parent's processes.) ((FIX-2Cw6, item 2; REV-FIX-2Cw5's Low) And lit then: its paths' lights kept at this take or still
      // to come, sooner than that wait (a growing cable's touches, lit as it lands: AHEAD above), moved to it (litTo), so the
      // row lives its Row life from the frame that shows it ("a row stays N after it lights") and every count with it. Left at
      // the landing, the rows a busy folder's late ripple opened (Busy folders open) showed with it 1.1 s on, their meters 89%
      // full, and lived 8.9 s of a 10 s Row life (REV-FIX-2Cw5's probe; inv2d 2i).)
      if (this.waiting.size) for (const r of rows) {
        if (!fresh.has(r.key) || r.parent == null) continue;
        const pw = this.waiting.get(r.parent), w = this.waiting.get(r.key);
        if (pw != null && pw > now && !(w >= pw)) {
          this.waiting.set(r.key, pw); for (const id of this.waitBy.get(r.parent) ?? []) this.holdBy(this.waitBy, r.key, id);
          for (const p of r.members ?? []) this.litTo(p, now, pw);
        }
      }
      // ((FIX-2Cw2, item 4; REV-FIX-2Cw's issue 7) AT_ONCE: a touch of a process already drawn (a growing cable's are AHEAD's
      // above) that this take has no place for (its place a picture later, or none: most of a process's files), new since the
      // picture before, whose row lights at once (no wait or light still to come on it): its light kept at this take, so it
      // lives its Row life from the frame that draws it lit, as Settings says ("a row stays N after it lights"), not from its
      // touch, most of a second before (his reel's dropped late places were 600 ms old at their take, at the median). One whose
      // row waits (another process's ripple on its way) lights with that row (main.js litMerge's WHOLE) and keeps litOf's
      // rule. A process fresh at a turn so too, as its touches a ripple carries are (absorbed: the turn's frame). Not in the
      // view's first picture: it's drawn as it stands, its rows living from their touches. Its late place is then a touch whose
      // own light has come: litAlready drops it.)
      if (newPic && !this.first && was) {
        let olds = null, ents = null;
        for (const pr of procs) {
          if (placedBy.has(pr.id) || !Array.isArray(pr.files) || !pr.files.length) continue;
          if (olds === null) { olds = new Map(); for (const q of was.procs ?? []) if (q && typeof q.id === "string" && Array.isArray(q.files)) olds.set(q.id, q.files); }
          const old = olds.get(pr.id), ts = placed.get(pr.id) ?? [];
          let had = null, P = null;
          for (const f of pr.files) {
            if (!Array.isArray(f) || typeof f[0] !== "string") continue;
            const p = f[0], t = Number(f[2]);
            if (!Number.isFinite(t) || !(now > t) || now - t > REST_MS || (libs !== null && libs.has(p))) continue;
            if (old) { if (had === null) { had = new Map(); for (const g of old) if (Array.isArray(g) && typeof g[0] === "string") had.set(g[0], Number(g[2])); } if (had.get(p) >= t) continue; }
            if (P === null) P = new Set(ts.map(x => x.path));
            if (P.has(p) || this.litHas(p, t)) continue;
            const row = rowFor(L, p);
            if (!row || this.waiting.get(row.key) > now || this.lightAt(row.key, now) !== null) continue;
            if (lens !== null) {
              if (ents === null) { ents = new Map(); for (const ls of [pic.files, pic.outside]) for (const e of Array.isArray(ls) ? ls : []) if (e && typeof e.path === "string") ents.set(e.path, e); }
              let did = null, dt = -Infinity;
              for (const w of ents.get(p)?.who ?? []) if (Array.isArray(w) && w[0] === pr.id) kindsDone(w, (k, tk) => { if (k !== "gone" && tk >= dt) { dt = tk; did = k; } });
              if (!lensShows(lens, did, p)) continue;
            }
            this.litSet(p, t, now);
          }
        }
      }
    }
    // ((FIX-2Ca, item 2; FIX-2Ce, item 1) A turn (above): what only processes that don't stay held lets go (the rows not
    // shown yet shown, the lights on their way lit now), their ripples still running drawn on, holding no row; what a
    // staying process holds goes on (its waits, its lights, its ripples on their way: pendingBy, and main.js turnLooks draws
    // the rows they hold in the look the turn leaves them). A wait or a light nothing says who holds lets go, as at FIX-2Ca.)
    if (turn !== null) {
      // ((FIX-2Ce, item 1) One a leaving process held (one the last drawn frame showed) parked till a frame draws, as its
      // ripples are: a take showing it again before then finds it waiting, as drawn.)
      const S = turn.stay, kept = by => { if (!by) return false; let any = false; for (const id of [...by]) { if (S.has(id)) any = true; else by.delete(id); } return any; };
      const park = (w, k, by) => { if (by && [...by].some(id => this.drawnIds?.has(id))) (this.parkedR ??= { ripples: [], sparks: [], held: [] }).waits = [...(this.parkedR.waits ?? []), { w, k, t: (w ? this.waiting : this.lights).get(k), by: new Set(by) }]; };
      for (const k of [...this.waiting.keys()]) { const by = this.waitBy.get(k), was = by ? new Set(by) : null; if (!kept(by)) { park(true, k, was); this.waiting.delete(k); this.waitBy.delete(k); this.shown = true; } }
      for (const k of [...this.lights.keys()]) { const by = this.lightBy.get(k), was = by ? new Set(by) : null; if (!kept(by)) { park(false, k, was); this.lights.delete(k); this.lightBy.delete(k); } }
      for (const r of this.ripples) if (!r.mid && !S.has(r.by)) r.mid = true;
      // ((FIX-2Ci, item 1) A staying ripple stands no more for a fresh process's touch: that one is drawn as it stands.)
      for (const r of this.ripples) if (r.also && !r.mid) { const l = r.also.filter(a => S.has(a.id)); if (l.length !== r.also.length) r.also = l; }
      // ((FIX-2Ce, item 3; REV-FIX-2Ca's issue 3) A row lit at the turn (its own row, live in the turn's layout, no wait or
      // light of a staying process left on it) whose touch's light was still to come (kept: litSet) counts its Row life, and
      // the files Inspector's and the chips' that follow it, from the turn's frame, the frame that lit it: from the light the
      // turn let go of, it ran up to a second long (a returning process's light behind its growing cable; 390 ms in probe 91).
      // Not a row the turn doesn't light (a leaving process's alone, plain or not drawn: its light stays to come, so it counts
      // from the frame that lights it, should that process come back).)
      if (this.lit.size) for (const [p, r] of this.lit) {
        if (!(r.at > now)) continue;
        const k = L?.rowOf instanceof Map ? L.rowOf.get(p) : undefined, row = k === undefined || !(L.row instanceof Map) ? null : L.row.get(k);
        if (row && row.live && !(this.waiting.get(k) > now) && this.lightAt(k, now) === null) { r.at = now; this.relit.add(p); }
      }
      // ((FIX-2Cs, item 4) And an older touch's own light so (litOld).)
      if (this.litOld.size) for (const [p, a] of this.litOld) {
        if (!a.some(x => x.at > now)) continue;
        const k = L?.rowOf instanceof Map ? L.rowOf.get(p) : undefined, row = k === undefined || !(L.row instanceof Map) ? null : L.row.get(k);
        if (row?.live && !(this.waiting.get(k) > now) && this.lightAt(k, now) === null) { for (const x of a) if (x.at > now) x.at = now; this.relit.add(p); }
      }
      this.changed = true;
    }
    this.now = now;
    // ((P4) The layout whose waits are all set: list.js steps its rows' motion only on places made after this.)
    this.took = L;
  }
  // ((FIX-2Ce, item 1) What the takes since the last drawn frame parked (take, wire), back where it was: the cables and heads
  // that aren't there again, the ripples and sparks still running at NOW, the held touches; let go of again by this take
  // for a process it doesn't show either.)
  unpark(now) {
    if (this.parked.size) {
      for (const [id, p] of this.parked) if (!this.byId.has(id)) { this.byId.set(id, p.c); if (p.h) this.heads.set(id, p.h); if (p.k) this.circleOf.set(id, p.k); }
      this.parked.clear();
    }
    const R = this.parkedR;
    if (R === null) return;
    this.parkedR = null;
    const over = Math.max(TRACE_MS, PULSE_MS, FLASH_MS);
    const rs = R.ripples.filter(r => now < r.start + RIPPLE_MS + over), ss = R.sparks.filter(s => now < s.start + SPARK_MS + LAND_MS);
    if (rs.length) { const keys = new Set(this.ripples.map(r => r.key)); this.ripples = [...this.ripples, ...rs.filter(r => !keys.has(r.key))]; this.changed = true; }
    // ((FIX-2Ci, item 1) A ripple back takes back the light it handed on (hand) to the touches it stands for.)
    if (rs.length && this.handed?.size) for (const r of rs) for (const a of r.also ?? []) {
      const h = this.handed.get(r.key);
      if (!h?.delete(a.id)) continue;
      if (!h.size) this.handed.delete(r.key);
      const by = this.lightBy.get(r.key);
      if (by) { by.delete(a.id); if (!by.size) { this.lightBy.delete(r.key); this.lights.delete(r.key); } }
      // ((FIX-2Cm, item 1) And the path's light as it was before the hand-over.)
      const lw = this.litWas?.get(a.path);
      if (lw !== undefined) { this.litWas.delete(a.path); this.lit.set(a.path, lw.r); this.relit.add(a.path); }
    }
    if (ss.length) { const keys = new Set(this.sparks.map(s => s.key)); this.sparks = [...this.sparks, ...ss.filter(s => !keys.has(s.key))]; this.changed = true; }
    if (R.held.length) this.held = [...this.held, ...R.held];
    // ((FIX-2Ci, item 4) A picture's touches parked under a narrowing no frame drew: to this take (take: BACK).)
    if (R.touches?.length) this.backT = R.touches;
    // (The waits and lights a turn let go of for a process that left: back while still to come.)
    if (R.waits) for (const x of R.waits) {
      if (!(x.t > now)) continue;
      const M = x.w ? this.waiting : this.lights, B = x.w ? this.waitBy : this.lightBy;
      if (M.get(x.k) == null) { M.set(x.k, x.t); B.set(x.k, new Set(x.by)); } else for (const id of x.by) this.holdBy(B, x.k, id);
      this.changed = true;
    }
  }
  // ((FIX-2Ce, item 1) Process ID holds row KEY's wait or light (MAP: waitBy or lightBy).)
  holdBy(map, key, id) {
    if (typeof id !== "string") return;
    const s = map.get(key);
    if (s) s.add(id); else map.set(key, new Set([id]));
  }
  // ((FIX-2Ci, item 1) Touch A ({id, path, t}) of another process among those ripple R stands for (its newest).)
  // ((FIX-2Cm, item 3) A.at: its part's light; one still to come at NOW for that process's earlier touch is kept (its newer
  // touch lights with it, as a row touched again before its ripple arrived lights as that one arrives).)
  alsoOn(r, a, now = this.now) {
    const l = r.also ??= [], i = l.findIndex(x => x.id === a.id);
    if (i < 0) l.push(a); else if (!(l[i].t >= a.t)) l[i] = alsoAt(r, l[i]) > now ? { ...a, at: l[i].at, t0: minT0(l[i].t0, a.t0) } : a;
  }
  // ((FIX-2Ci, item 1) Row KEY's light handed on to touch A ({id, path, t}) of a process the view shows, which the ripple
  // that held it stood for (that ripple gone with its own process, or a fresh one's drawn only at a turn): as that ripple
  // would arrive (ARR), and no sooner than A's own cable lands. Kept in HANDED till a frame draws, so a ripple put back
  // before then (unpark) takes its light back.)
  hand(key, a, arr, now, by = null) {
    const at = Math.max(arr, this.landOf(a.id, now));
    if (!(at > now)) return;
    this.lightLater(key, at, a.id);
    // ((FIX-2Cm, item 1; REV-FIX-2Ci's issue 1) Its Row life from that light: the path's kept light is the newest touch's, the
    // leaving one's (litSet keeps no older touch), so the staying touch lived from its own time, up to a second before its row
    // lit (at Row life 0.5 s rg's read of src/plain.rs was never drawn lit). The leaving touch's light kept aside (LIT_WAS)
    // till a frame draws, put back should that ripple be put back (unpark).) ((FIX-2Cp, item 3; REV-FIX-2Cm's issue 4, probe
    // 102) Kept after a frame too, with its process (BY: the leaving ripple's), and put back when that process comes back at a
    // turn while the path's light is still the one handed (take): "rg" typed and cleared after a frame, ssh's write lived its
    // Row life from rg's light, the row lit 200 ms past a view never narrowed.)
    if (Number.isFinite(a.t) && typeof a.path === "string") {
      const r0 = this.lit.get(a.path);
      // ((FIX-2Cs, item 4) The replaced light kept as its own touch's too (litOld), so that touch lives from it whatever comes
      // in between: rg reading the row again while narrowed let the light go before ssh came back, ssh's write then living from
      // its own time (track2c 35c).)
      if (r0 !== undefined && r0.t > a.t && at > a.t) { const W = this.litWas ??= new Map(); if (!W.has(a.path)) W.set(a.path, { r: r0, by, t: a.t }); if (r0.at > r0.t) this.litKeep(a.path, r0.t, r0.at); this.lit.set(a.path, { t: a.t, at }); this.relit.add(a.path); }
      else this.litSet(a.path, a.t, at);
    }
    this.holdBy(this.handed ??= new Map(), key, a.id);
  }
  /** ((FIX-2Ce, item 1) The processes whose light on row KEY is still to come at NOW: their ripples to it on their way, the
   * waits and lights they hold. After a turn's take, the staying processes' alone (main.js turnLooks). */
  pendingBy(key, now = this.now) {
    const out = new Set();
    // ((FIX-2Ci, item 1) A ripple's light is the touches' it stands for too (its `also`).)
    // ((FIX-2Cm, item 3) Each part by its own light.)
    for (const r of this.ripples) if (r.key === key && !r.mid && typeof r.by === "string") { if (ownAt(r) > now) out.add(r.by); if (r.also) for (const a of r.also) if (alsoAt(r, a) > now) out.add(a.id); }
    const w = this.waiting.get(key), l = this.lights.get(key);
    if (w != null && w > now) for (const id of this.waitBy.get(key) ?? []) out.add(id);
    if (l != null && l > now) for (const id of this.lightBy.get(key) ?? []) out.add(id);
    return out;
  }
  /** ((FIX-2Cp, item 2; REV-FIX-2Cm's issue 2, probe 104) Whether process ID's touch of row KEY at T has lit by NOW: no part
   * of ID still to come stands for it (its ripple's own, or a touch a ripple stands for, whose batch reaches back to T: its
   * `t0`, the oldest touch it stands for; none known: every one), nor a light or a wait ID holds there (one time a row: taken
   * as standing for every touch of ID). At a turn a staying process's own touch so is drawn at once for a kind whose drawn
   * part was a leaving process's (main.js turnLooks): its new touch, its ripple on its way, waits. */
  touchLit(key, id, t, now = this.now) {
    for (const r of this.ripples) {
      if (r.key !== key || r.mid) continue;
      if (r.by === id && ownAt(r) > now && !(r.t0 > t)) return false;
      if (r.also) for (const a of r.also) if (a.id === id && alsoAt(r, a) > now && !(a.t0 > t)) return false;
    }
    if (this.lights.get(key) > now && this.lightBy.get(key)?.has(id)) return false;
    if (this.waiting.get(key) > now && this.waitBy.get(key)?.has(id)) return false;
    return true;
  }
  /** ((FIX-2Cs, items 1-3) Process ID's parts of row KEY still to come at NOW ([{at, t0}], null: none), touchLit's: its
   * ripple's own part, a part a ripple carries for it (each with the start of the batch it stands for, `t0`: undefined, every
   * touch), a light or a wait it holds there (every touch). Its touch at T lights at the latest of those standing for it
   * (partLit), so each file folded in a folder, each process's touch of a file, is counted and listed from its own part. */
  partsOf(key, id, now = this.now) {
    let out = null;
    for (const r of this.ripples) {
      if (r.key !== key || r.mid) continue;
      if (r.by === id) { const o = ownAt(r); if (o > now) (out ??= []).push({ at: o, t0: r.t0 }); }
      if (r.also) for (const a of r.also) if (a.id === id) { const x = alsoAt(r, a); if (x > now) (out ??= []).push({ at: x, t0: a.t0 }); }
    }
    const l = this.lights.get(key), w = this.waiting.get(key);
    if (l > now && this.lightBy.get(key)?.has(id)) (out ??= []).push({ at: l, t0: undefined });
    if (w > now && this.waitBy.get(key)?.has(id)) (out ??= []).push({ at: w, t0: undefined });
    return out;
  }
  /** ((FIX-2Cm, item 3) The rows whose parts light apart at NOW (a Set of keys, or null): a ripple on its way whose parts'
   * lights aren't all one, or a row's light kept for another process than its ripple's at another time. Until the last
   * comes, each such row is drawn with the parts whose light has come as they are now and the rest as last drawn (main.js
   * partLooks), the files Inspector and the chips with it. */
  apartKeys(now = this.now) {
    let out = null;
    for (const r of this.ripples) {
      if (r.mid || typeof r.by !== "string" || !(lastOf(r) > now)) continue;
      const o = ownAt(r);
      let apart = false;
      if (r.also) for (const a of r.also) if (alsoAt(r, a) !== o && (alsoAt(r, a) > now || o > now)) { apart = true; break; }
      if (!apart) { const l = this.lights.get(r.key); if (l > now && l !== o) for (const id of this.lightBy.get(r.key) ?? []) if (id !== r.by) { apart = true; break; } }
      if (apart) (out ??= new Set()).add(r.key);
    }
    return out;
  }
  // Row ROW's ripple by process PR (DID: what it did) from START: its way from the root (chainOf), the rows on it not shown
  // yet (FRESH, or waiting already) waiting until it reaches their parents; one a row (the newest); none past the caps
  // (RIPPLES_PER of one process, RIPPLES_MAX in all, at once): the row then lights at once. Whether it got one.
  // ((SHOW-M6) MID: the time its kind was turned on, for one already on its way then (unhold): it fades in from nothing
  // over LENS_IN_MS from MID, makes no row wait and holds no row's light (the rows come back with the tree's own motion).)
  ripple(row, pr, did, start, fresh, sens = false, path = null, mid = null, det = false, tt = null) {
    const chain = chainOf(this.L, row);
    if (!chain || chain.length < 2) return false;
    const was = this.ripples.filter(r => r.key !== row.key), end = r => r.start + RIPPLE_MS + TRACE_MS;
    const at = was.filter(r => r.start < start + RIPPLE_MS && end(r) > start);
    if (at.length >= RIPPLES_MAX || at.filter(r => r.by === pr.id).length >= RIPPLES_PER) return false;
    const n = chain.length - 1, color = sens ? RED : procColor(pr);
    // ((SHOW-M7, the review of SHOW-M6, finding 5) Its level its kind's (one value for all of a kind's ripples, as V4's
    // renderer draws them): at rest 1; during its kind's fade from where the kind is (a mid one too: its kind turned on
    // at MID, from where the kind was); an alert's file while ⚠ is on whole.)
    // ((ALERT-2Cd) A details read (DET) by its kind's level alone: ⚠ doesn't show it.)
    const K = this.kl[did] ?? null, alertOn = Boolean(!det && this.lens?.alert && typeof path === "string" && this.lens.alerts.has(path));
    const lv = !alertOn && K !== null && (K.kTo !== 1 || this.lensAt(K, start) < 1 || mid !== null) ? { kFrom: K.kFrom, kAt: K.kAt, kTo: K.kTo }
      : mid === null ? { kFrom: 1, kAt: start, kTo: 1 } : { kFrom: 0, kAt: mid, kTo: 1 };
    const fading = lv.kTo === 0;
    // ((MOD-2C4e) A row touched again before its ripple arrived lights as that first one arrives (FIRST: the earliest arrival
    // still to come among the ripples this one replaces): one touched every picture (a file written on) lit once, not put
    // off picture after picture, and the files Inspector and the chips that follow its light with it.)
    // ((FIX-2Cm, item 3) One with a part still to come: lastOf. ((FIX-2Cm, item 7; REV-FIX-2Ce's older finding) Or one whose
    // light came since the last drawn frame (SEEN: that frame's clock), never drawn: a row re-touched in every picture whose
    // ripple landed between a frame and the next take stayed unlit, the new ripple holding it as last drawn, picture after
    // picture; it lights as that light, as one touched again before its ripple arrived.)
    const seen = Math.min(this.now, this.drawnAt ?? this.now);
    const old = this.ripples.find(x => x.key === row.key && !x.mid && lastOf(x) > seen), A = start + RIPPLE_MS;
    // ((FIX-2Ci, item 1) The touches the ripple it replaces stood for, that one's own (another process's) among them: this one
    // stands for them now (ALSO, {id, path, t}: pendingBy, and handed on at a narrowing that leaves this one's process out).)
    // ((FIX-2Cm, item 3) Each with its part's light as it had it there (`at`): ssh's write lights with ssh's ripple, which this
    // one replaced on its way.)
    const also = old && !mid ? [...(old.also ?? []).map(a => ({ ...a, at: alsoAt(old, a) })), ...(old.by !== pr.id ? [{ id: old.by, path: old.path, t: old.t, at: ownAt(old), t0: old.t0 }] : [])].filter(a => a.id !== pr.id) : [];
    // ((FIX-2Cp, item 4; REV-FIX-2Cm's RVM-2) And another process's light held on the row with no ripple (a touch past the caps, a
    // hand-over), still to come: its part of the row lights at it, apart from this one's (apartKeys, partLooks), since once that
    // light passed nothing said the row's parts were apart: ssh's write past the caps lit at +404 ms waited for rg's ripple,
    // 100 ms later.)
    if (!mid) { const l = this.lights.get(row.key); if (l > seen) for (const id of this.lightBy.get(row.key) ?? []) if (id !== pr.id && !also.some(a => a.id === id)) also.push({ id, at: l }); }
    // ((FIX-2Cm, item 3; REV-FIX-2Ci's issue 3, probe 87) This process's own part: its earlier touch's light still to come among
    // those OLD stood for (a row touched again before its ripple arrived lights as that first one arrives), else this ripple's
    // arrival. Before, every ripple took OLD's arrival (FIRST), another process's too: in section 20's whole view rg's eye was
    // drawn on src/shared.rs at +436 ms, its ripple replacing ssh's, while rg's cable landed at +620 and its ripple arrived later.)
    // ((FIX-2Cp, item 2) T0: kept with the earlier light it keeps (its batch reaches back to that one's; undefined: unknown,
    // taken as standing for every touch), else this take's (set by take).)
    let own = A, t0;
    if (old) { const ax = old.by === pr.id ? null : old.also?.find(a => a.id === pr.id), mine = old.by === pr.id ? ownAt(old) : ax ? alsoAt(old, ax) : null; if (mine !== null && mine > seen && mine < own) { own = mine; t0 = (old.by === pr.id ? old.t0 : ax.t0) ?? null; } }
    // ((FIX-2Cp, item 3) Or a light this process holds on the row still to come with no ripple (a narrowing's hand-over, a touch
    // past the caps): rg's read of src/plain.rs handed at "rg" typed, rg reading it again before that light came lit 374 ms
    // later than a view never narrowed lights it (its ripple then stands for the first read too).)
    // ((FIX-2Cs, item 3) Not its own touch's light held while its cable grew, a picture before its place (AHEAD): that one
    // lights with this ripple's arrival.)
    if (!mid) { const l = this.lights.get(row.key); if (l > seen && l < own && this.lightBy.get(row.key)?.has(pr.id) && !this.ahead?.get(row.key)?.has(pr.id)) { own = l; t0 = null; } }
    // (FIRST: the row's first light from it, its own part's when it replaced another on its way.)
    let first;
    // ((FIX-2Cp, item 4; REV-FIX-2Cm's issue 6, RVM-4) Its own part's light: lowering it to a carried part's had no effect, every
    // part it carries having its own `at` (alsoAt) and FIRST read through ownAt alone.)
    if (old) first = own;
    const r = { key: row.key, chain, n, by: pr.id, color, did: did ?? null, start, busy: Boolean(row.busy), path, mid: mid !== null || fading, ...lv, ...(first !== undefined ? { first } : {}), ...(own !== (first ?? A) ? { own } : {}),
      ...(det ? { det } : {}), ...(Number.isFinite(tt) ? { t: tt } : {}), ...(also?.length ? { also } : {}), ...(t0 !== undefined ? { t0 } : {}) };
    this.ripples = [...was, r];
    this.sparks = [...this.sparks.filter(s => s.key !== row.key), { key: row.key, by: pr.id, color, start: start + RIPPLE_MS, did: did ?? null, path, ...lv, ...(det ? { det } : {}) }];
    this.changed = true;
    if (mid !== null || fading) return true;
    for (let i = 1; i <= n; i++) {
      const k = chain[i];
      if (!fresh?.has(k) && !this.waiting.has(k)) continue;
      const t = start + RIPPLE_MS * (i - 1) / n, w = this.waiting.get(k);
      if (w == null || t < w) this.waiting.set(k, t);
      // ((FIX-2Ce, item 1) Its process among those that hold the wait.)
      this.holdBy(this.waitBy, k, pr.id);
    }
    return true;
  }
  // ((MOD-2C4g) The start of process ID's next ripple (to row KEY) catching up after its cable landed: LO (no sooner: its
  // last ripple's start, the take's rhythm) when fewer than RIPPLES_PER of its other ripples run at once then (ripple's
  // rule: one that starts within RIPPLE_MS + TRACE_MS before it), else the first time that's so, HI at most (GROW_MS after
  // its own time: a ripple the cap refuses there is refused, as before).)
  // ((MOD-2C4g) Row ROW (no ripple of its own) lighting at LAND, its cable's landing, and showing no sooner when it's new
  // in this layout (FRESH), with the new folders on its way that nothing else made wait.) ((FIX-2Ce, item 1) BY: the
  // processes whose cables it waits for, holding its light and waits.)
  landRow(L, row, land, fresh, by = []) {
    this.lightLater(row.key, land, by);
    if (fresh.has(row.key)) for (const k of chainOf(L, row) ?? [row.key]) {
      if (!fresh.has(k)) continue;
      const wk = this.waiting.get(k);
      if (k === row.key ? !(wk >= land) : wk == null) this.waiting.set(k, land);
      if (k === row.key || this.waiting.get(k) === land) for (const id of by) this.holdBy(this.waitBy, k, id);
    }
  }
  catchUp(id, key, lo, hi) {
    const mine = [];
    for (const r of this.ripples) if (r.by === id && r.key !== key) mine.push(r.start);
    if (mine.length < RIPPLES_PER) return lo;
    mine.sort((a, b) => b - a);
    return Math.max(lo, Math.min(Math.max(lo, hi), mine[RIPPLES_PER - 1] + RIPPLE_MS + TRACE_MS));
  }
  // ((MOD-2C4e) When process ID's cable reaches `/`'s input, seen at NOW: its birth plus GROW_MS while it grows, NOW when it
  // has grown or it has none (no ripple waits for a cable that isn't there), or in the view's first picture (first).)
  landOf(id, now) {
    const c = this.byId.get(id);
    return !this.first && c && !c.grown && Number.isFinite(c.born) ? Math.max(now, c.born + GROW_MS) : now;
  }
  // ((MOD-2C6) Path P's touch at T lights at AT (later): kept unless a newer touch's light is kept already.)
  // ((FIX-2Cs, item 4) An older touch's own light kept beside (litOld), and the one a newer touch's light replaces.)
  litSet(p, t, at) {
    if (typeof p !== "string" || !Number.isFinite(t) || !(at > t)) return;
    const r = this.lit.get(p);
    if (r !== undefined && r.t > t) { this.litKeep(p, t, at); return; }
    if (r !== undefined && r.t < t && r.at > r.t) this.litKeep(p, r.t, r.at);
    this.lit.set(p, { t, at });
    this.relit.add(p);
    this.litN = (this.litN ?? 0) + 1;
  }
  // ((FIX-2Cw6, item 2) Path P's lights kept at NOW or later and sooner than AT, moved to AT: its row shows then (a fresh row
  // taking its parent's wait). One come before this take stays: its row was drawn lit by it.)
  litTo(p, now, at) {
    const r = this.lit.get(p);
    if (r !== undefined && r.at >= now && r.at < at && at > r.t) { this.lit.set(p, { t: r.t, at }); this.relit.add(p); this.litN = (this.litN ?? 0) + 1; }
    const a = this.litOld.size ? this.litOld.get(p) : undefined;
    if (a) for (let i = 0; i < a.length; i++) if (a[i].at >= now && a[i].at < at && at > a[i].t) { a[i] = { t: a[i].t, at }; this.relit.add(p); this.litN = (this.litN ?? 0) + 1; }
  }
  litKeep(p, t, at) {
    let a = this.litOld.get(p);
    if (!a) this.litOld.set(p, a = []);
    if (a.some(q => q.t === t)) return;
    a.push({ t, at }); a.sort((u, v) => u.t - v.t); if (a.length > LIT_OLD) a.shift();
    this.relit.add(p);
  }
  // ((FIX-2Cs, item 4) Whether path P's touch at T has a light kept for it, its own.)
  litHas(p, t) { const r = this.lit.get(p); if (r !== undefined && r.t === t) return true; const a = this.litOld.size ? this.litOld.get(p) : undefined; return Boolean(a && a.some(q => q.t === t)); }
  /** ((MOD-2C6) The time path P's touch at T lives its Row life from: its light when one is kept for that touch (or an
   * older one still to light after it), else T. ((FIX-2Cs, item 4) An older touch than the one LIT keeps by its own light
   * (litOld: that touch's alone; a touch touched again before its light came has its own kept with that light, flow.js
   * ripple's OWN), else T: the nearest older one's would give another process's light to a touch it never lit with.) */
  litOf(p, t) {
    const r = this.lit.get(p);
    if (r !== undefined && t >= r.t) return r.at > t ? r.at : t;
    const a = this.litOld.size ? this.litOld.get(p) : undefined;
    if (a) for (let i = a.length - 1; i >= 0; i--) if (a[i].t === t) return a[i].at > t ? a[i].at : t;
    return t;
  }
  /** ((FIX-2Cs, item 4) The time path P's row (entry E, its newest touch T0) lives its Row life from: its longest part's, the
   * latest light among its kinds' touches past FLOOR (lens.js kindTimesOf); T0's when no older touch keeps a light.
   * ((FIX-2Cw, item 2) A part past the floor by its light, as every reader takes the floor now.) */
  litRowOf(p, e, t0, floor = -Infinity) {
    const l = this.litOf(p, t0);
    if (!this.litOld.size || !this.litOld.has(p)) return l;
    let best = l;
    kindTimesOf(e, KT4);
    for (let j = 0; j < 4; j++) { const t = KT4[j]; if (t > -Infinity && t !== t0) { const x = this.litOf(p, t); if (x > floor && x > best) best = x; } }
    return best;
  }
  /** ((MOD-2C6) The paths whose light was kept since the last call (the layout looks at them again), read once. */
  takeRelit() { if (!this.relit.size) return null; const s = this.relit; this.relit = new Set(); return s; }
  // ((MOD-2C4) Row KEY's light at T (ms, later than now): a touch the caps leave without a ripple lights then, with the
  // ripple of the touch before it, never before it; a ripple of its own later on keeps its own time (lightAt's latest).)
  // ((FIX-2Ce, item 1) BY: the process (an id) or processes (a list) whose touch it is, among those that hold it.)
  lightLater(key, t, by = null) {
    const w = this.lights.get(key);
    if (w == null || t > w) { this.lights.set(key, t); this.changed = true; }
    if (typeof by === "string") this.holdBy(this.lightBy, key, by);
    else if (by) for (const id of by) this.holdBy(this.lightBy, key, id);
  }
  // ((SHOW-M6) The touches the lens left out at the take at NOW (LIST: each process's newest HELD_PER, with pr and sens;
  // T0: the picture's first touch, its replay's start), held while their ripples would still run; the held ones over
  // let go.)
  hold(list, now, t0) {
    const over = Math.max(TRACE_MS, PULSE_MS, FLASH_MS);
    if (this.held.length) this.held = this.held.filter(b => now < b.at + REPLAY_MS + RIPPLE_MS + over);
    if (list?.length) this.held.push({ at: now, t0, list });
  }
  // ((SHOW-M6, V4: r3v4_frame.py draws each kind's ripples from its own touches at their own progress, faded with the kind)
  // The lens moved at NOW: each held touch it shows now ripples from where it would be (its take's replay), fading in
  // from nothing (ripple's MID), one a row (the newest, none where a newer one runs), the newest first through the caps;
  // one whose ripple would be over is let go; the rest stay held.)
  unhold(now) {
    const lens = this.lens, L = this.L, over = Math.max(TRACE_MS, PULSE_MS, FLASH_MS), best = new Map();
    for (const b of this.held) {
      if (now >= b.at + REPLAY_MS + RIPPLE_MS + over) { b.list = []; continue; }
      b.list = b.list.filter(t => {
        if (!lensShows(lens, t.did, t.path, t.det)) return true;
        // ((MOD-2C4e) No earlier than its cable's landing at the take (t.land).)
        const start = Math.max(b.at + Math.min(REPLAY_MS, Math.max(0, t.t - b.t0)), Number.isFinite(t.land) ? t.land : -Infinity);
        if (now >= start + RIPPLE_MS + over) return false;
        const row = rowFor(L, t.path);
        if (row && !(best.get(row.key)?.start >= start)) best.set(row.key, { t, row, start });
        return false;
      });
    }
    this.held = this.held.filter(b => b.list.length);
    // ((SHOW-M7, the review of SHOW-M6, finding 4) None where a ripple of a kind still on runs (V4 draws each kind's
    // ripples on their own: the running one keeps running, not replaced in one frame), nor where a newer one runs.)
    const runs = c => this.ripples.some(r => r.key === c.row.key && (r.start >= c.start || ((r.kTo ?? 1) === 1 && now < r.start + RIPPLE_MS + over)));
    const list = [...best.values()].filter(c => !runs(c)).sort((a, b) => b.start - a.start);
    for (const c of list) this.ripple(c.row, c.t.pr, c.t.did, c.start, null, c.t.sens || Boolean(c.row.sens), c.t.path, now, c.t.det, c.t.t);
  }
  // Which cables there are (at a take): each shown process that touched something within REST_MS (running, or ended under
  // KEEP_MS ago, its cable not gone yet), top to bottom by hue, then the picture's order; kept by id. ((F2c) An ended
  // one's fade starts (ends) now, or when it reaches the join if it's still growing; one fading finishes it, whatever its
  // rest; step drops it after (went).) Their places: place.
  wire(now) {
    const C = this.ctx, live = new Set();
    let cables = [], unwired = 0, till = Infinity;
    for (const id of this.went) if (!C.listed?.has(id)) this.went.delete(id);
    for (const id of this.capOut.keys()) if (!C.listed?.has(id)) this.capOut.delete(id);
    for (const id of this.carried.keys()) if (!C.listed?.has(id)) this.carried.delete(id);
    for (const id of this.endSeen.keys()) if (!C.listed?.has(id)) this.endSeen.delete(id);
    // ((FIX-2Cv6, item 4) Row life (ms) and the floor at or below which no touch lives, as the layout's rows have them.)
    const life = Number(this.L?.rowlife) * 1000, floor = Number.isFinite(this.L?.floor) ? this.L.floor : -Infinity;
    // ((FIX-2Cv7, item 1; REV-FIX-2Cv6's issues 1-2, the lead's call) Whether the cap is on (the Safety limit's setting:
    // main.js flowTake), and when process PR's cable, its newest touch at T, would be gone with no cap at all: its rest
    // (REST_MS on) or its end as the flow saw it (endSeen), whichever came first, plus the fade GONE_MS (step's rest, wire's
    // ends).)
    const capOn = Number.isFinite(C.cap), noCap = (pr, t) => Math.min(t + REST_MS, pr.running ? Infinity : this.endSeen.get(pr.id) ?? -Infinity) + GONE_MS;
    for (const pr of C.procs) {
      if (pr.running) { this.went.delete(pr.id); this.endSeen.delete(pr.id); } else if (!this.endSeen.has(pr.id)) this.endSeen.set(pr.id, now);
      // ((MOD-2C4) Its newest touch, a folder's too (lastFolderTouch: `find` lists and stats folders only).)
      const lt = lastTouch(pr), lf = lastFolderTouch(C.pic, pr.id), last = lf && (!lt || lf.t > lt.t) ? lf : lt;
      let c = this.byId.get(pr.id);
      // ((FIX-2Cv6, item 4; REV-FIX-2Cv4's issue 4, the lead's call: the rows' cause stays accounted) One the cap left out with
      // no touch since, which gets no cable (CAP_OUT, below), counted in the +N while a row it lit with no cable drawn still
      // lives (its newest touch after the newest one a drawn cable of its carried, CARRIED: that touch's light, litOf, plus
      // Row life). Counted only from the wiring that saw a new touch of it to the next, it went from the +N at the first
      // drop: capnum's rustc, its two rows lit in its colour from 2.0 s, had no cable and no +N from 1.80 s, a place free.)
      // ((FIX-2Cv7, item 1; REV-FIX-2Cv6's issues 1-2, the lead's call, Dec 18 05:05) And only while the cap is on and its
      // cable would still be drawn with no cap (NO_CAP: till its rest or end plus the fade), so the pill falls with the
      // cables and goes when he turns the Safety limit off: after fix2ck pill's burst it said "+40 … Safety limit is on"
      // beside an empty map for 6.7 s, all forty rested, and for 6 s after the limit was turned off. The first such end
      // (TILL) is step's next count.)
      if (capOn && !c && last && this.capOut.has(pr.id) && !(last.t > this.capOut.get(pr.id)) && last.t > (this.carried.get(pr.id) ?? -Infinity) && last.t > floor && this.litOf(last.path, last.t) + life > now && now <= noCap(pr, last.t)) { unwired++; till = Math.min(till, noCap(pr, last.t)); }
      // ((R2F-c) Resting: REST_MS without a touch. A drawn cable that rests fades out over GONE_MS, as an ended one's
      // does (from when the flow first sees it: here, or a frame's step), instead of going at once; none is made for a
      // process that rests.)
      const rests = !last || now - last.t > REST_MS;
      if (c?.ends == null) {
        if (rests && !c) continue;
        if (!pr.running && !(pr.ended != null && now - pr.ended < KEEP_MS)) continue;
        if (this.went.has(pr.id)) continue;
      }
      // ((SHOW-M5) Its lens level's target: 1, or 0 while the chips leave its process out (C.bright); a new cable starts at it.)
      const kTo = C.bright === null || C.bright === undefined || C.bright.has(pr.id) ? 1 : 0;
      // ((FIX-2Ca, item 2) One made at a turn (take: the narrowing ended, (item 3) or changed): its process's touches were
      // there already, so it's drawn grown, an ended one's fade from its end, as it would be had the view never been narrowed.)
      // ((FIX-2Ce, item 1) For a fresh process alone (C.turn.fresh: the last drawn frame didn't show it); a staying one's goes
      // as ever (it had none then, or it grows on: the turn keeps it).)
      const back = !c && C.turn != null && C.turn.fresh.has(pr.id);
      // ((FIX-2Ce, item 2; REV-FIX-2Ca's issue 1) A fresh process whose fade has run out by the turn (it ended GONE_MS ago or
      // more): no cable, as had the view never been narrowed, so no slot on the prism (a cable faded out took one in the
      // turn's frame, every other exit spaced for it and moving a frame later, heads gliding: 9 px with one such command, 27
      // with three) and nothing lit or counted for it on the joined stretch or the beam.)
      if (back && !pr.running && Number.isFinite(pr.ended) && now >= pr.ended + GONE_MS) { this.went.add(pr.id); continue; }
      // ((FIX-2Cv, item 3; REV-FIX-2Ck's Low 3, FIX-2Ck's point 3) One the cap left out (CAP_OUT: its newest touch then)
      // that has ended with no touch since gets no cable: its touches rippled from `/` with none and its rows lit, so a
      // cable made later, for a place freed (the recount as a cable drops: step; the next take), grew into `/` after
      // them and faded, an effect drawn before its cause (the review's scene: 101-103 such cables at steps, 27 at takes
      // once those were gone). Nor is it held back any more: the +N leaves it out ((FIX-2Cv6, item 4) once the rows it lit with
      // no cable are dead, above). A touch since (the write it ended with) gets its cable as ever, and waits for it.)
      // ((FIX-2Cv2, item 3; REV-FIX-2Cv's issue 6, the lead's call) A running one the same: a cable only for a touch since.
      // ld held back at its reads got one as a place freed, 0.4 s after they lit, and with its next touch over 3 s away it
      // rested and faded having carried nothing. So the +N counts a running process from a wiring that saw a new touch of
      // it to the next ((FIX-2Cv6, item 4) and on while a row it lit with no cable drawn lives, above).)
      if (!c && this.capOut.has(pr.id) && !(last.t > this.capOut.get(pr.id))) continue;
      if (!c) { c = { id: pr.id, born: back ? now - GROW_MS : now, g: back ? 1 : 0, grown: back, ends: null, cut: null, kFrom: kTo, kAt: now, kTo }; this.byId.set(c.id, c); }
      else if (c.kTo !== kTo) { c.kFrom = this.lensAt(c, now); c.kAt = now; c.kTo = kTo; this.changed = true; }
      Object.assign(c, { pr, color: procColor(pr), running: Boolean(pr.running), at: last ? last.t : c.at, gen: C.gen.get(pr.id) ?? 1, up: C.up.get(pr.id) ?? null });
      c.ends = pr.running && !rests ? null : c.ends ?? (back && Number.isFinite(pr.ended) ? Math.min(now, pr.ended) : Math.max(now, c.born + GROW_MS));
      live.add(c.id);
      cables.push(c);
    }
    // ((SHOW-M, §4.2) The cap: past C.cap cables, those of a process with an alert or pointed at or picked kept, then the
    // newest-touching (ties: the picture's order); the rest not drawn, counted.) ((SHOW-M2, the review's finding 7) Then
    // the ones drawn at the wiring before come before the newest-touching, so a newcomer takes the place of one that rests
    // and goes, never of one drawn (in a storm the newest 64 changed every picture: a fifth vanished and as many grew from
    // `/`'s join); a drawn one the cap cuts fades out over GONE_MS, as a resting one does (cut: when its fade began; still
    // counted in the +N), and an undrawn one is simply not made.) ((FIX-2Cv4, item 5; REV-FIX-2Cv2's Nit) A cut one fading is
    // drawn, so it counts as drawn, not in the +N, and keeps its seat till its fade ends: the cap's order puts it after the
    // ones drawn and before any newcomer.) ((FIX-2Cv5, item 1; the lead's call, Dec 17 23:58) So a newcomer that isn't firm
    // waits for a fade (held back and counted, a cable for a touch since: capOut), while a firm one (an alert's, the one
    // pointed at or picked) never waits: kept first, it's drawn from its first touch's frame and the drawn one it takes the
    // place of fades beside it, 65 drawn for GONE_MS (as at a turn that brings back a firm one), so an alert's red row lights
    // on its ripple. FIX-2Cv4's seats held it, its cable made and its touches with it (landOf), for that fade: the red row
    // lit 300 ms after its cause.)
    // ((FIX-2Cv6, item 4) The ones held back with no touch since whose rows lit with no cable live (above), then those the cap
    // holds back now.)
    this.capped = unwired;
    const fading = new Set(), was = new Set();
    for (const c of this.cables) if (c.cut == null) was.add(c.id);
    const firm = c => C.alarmed.has(c.id) || C.keepIds.has(c.id);
    const seat = c => c.cut == null && was.has(c.id) ? 2 : c.cut != null ? 1 : 0;
    const order = (a, b) => Number(firm(b)) - Number(firm(a)) || seat(b) - seat(a) || (Number(b.at) || 0) - (Number(a.at) || 0) || C.order.get(a.id) - C.order.get(b.id);
    if (cables.length > C.cap) {
      const pick = [...cables].sort(order);
      const kept = new Set(pick.filter(firm).map(c => c.id));
      for (const c of pick) { if (kept.size >= C.cap) break; kept.add(c.id); }
      const out = cables.filter(c => !kept.has(c.id));
      for (const c of out) {
        this.capOut.set(c.id, Number.isFinite(c.at) ? c.at : -Infinity);
        if (c.cut != null || was.has(c.id)) { c.cut ??= Math.max(now, c.born + GROW_MS); c.ends = c.ends != null && c.ends < c.cut ? c.ends : c.cut; fading.add(c.id); }
        else { live.delete(c.id); this.capped++; till = Math.min(till, noCap(c.pr, Number.isFinite(c.at) ? c.at : now)); }
      }
      cables = cables.filter(c => kept.has(c.id) || fading.has(c.id));
    }
    // ((FIX-2Cv7, item 1) The first of those counted to stop being counted (its cable's end with no cap): step counts again then.)
    this.capTill = this.capped > 0 ? till : Infinity;
    // (One the cap let be again: its own fade's rule from now on.) ((FIX-2Cv4, item 2; REV-FIX-2Cv2's Medium) Only once its
    // process touched since its cut (capOut: its newest touch then); else its cut's fade goes on: a recount with a place free
    // (step's, as another cable's fade ended) drew a cable faded to 0.30 at full brightness again in one frame, lit about
    // 1.3 s with nothing new to carry, a cable back with no cause.)
    for (const c of cables) if (c.cut != null && !fading.has(c.id)) {
      if (c.at > (this.capOut.get(c.id) ?? -Infinity)) c.cut = null;
      else { c.ends = c.ends != null && c.ends < c.cut ? c.ends : c.cut; fading.add(c.id); }
    }
    // ((FIX-2Cv6, item 4) What each cable drawn whole carries: its newest touch (a cut one fading carries none after its cut).)
    for (const c of cables) if (c.cut == null && Number.isFinite(c.at) && !(this.carried.get(c.id) >= c.at)) this.carried.set(c.id, c.at);
    cables.sort((a, b) => spectrumOf(a.color) - spectrumOf(b.color) || C.order.get(a.id) - C.order.get(b.id));
    for (const id of [...this.byId.keys()]) if (!live.has(id)) {
      // ((FIX-2Ce, item 1) A cable the last drawn frame drew for a process this take doesn't show: parked till a frame draws
      // (unpark), so a take showing it again before then finds it as it was drawn, not grown anew.)
      if (this.drawnIds?.has(id)) this.parked.set(id, { c: this.byId.get(id), h: this.heads.get(id), k: this.circleOf.get(id) });
      this.byId.delete(id); this.heads.delete(id); this.circleOf.delete(id);
    }
    this.cables = cables;
    this.gsig = null;
    this.place(now);
  }
  /** The geometry source G ({geo, rowBox(key)}) as it is at NOW: the cables placed again when what they hang on moved
   * (the prism, `/`'s row, the tier, the text size). Whether anything moved. */
  geo(G, now = this.now) {
    if (G) this.G = G;
    return this.L ? this.place(now) : false;
  }
  // The cables' places from the geometry (exits, the join, each head's place and size), worked out again only when it
  // changed; L.circles (the heads, draw.js circleEl's fields: no tail, arc or name: words go in the hint bar).
  place(now) {
    const G = this.G, L = this.L, root = rootOf(L), geo = G?.geo ?? null;
    const rb = root && typeof G?.rowBox === "function" ? G.rowBox(root.key) : null, P = geo?.prism ?? null;
    const ok = rb && P && [rb.x, rb.y, rb.h, P.x, P.y, P.w, P.h].every(Number.isFinite);
    const sig = ok ? `${geo.tier}|${P.x},${P.y},${P.w},${P.h}|${rb.x},${rb.y},${rb.h}|${geo.tree?.y}|${geo.text}|${this.cables.map(c => c.id).join(",")}` : "";
    if (sig === this.gsig) return false;
    this.gsig = sig;
    const n = this.cables.length;
    if (!ok || !n) { this.join = null; for (const c of this.cables) { c.exit = null; c.head = null; } if (L) L.circles = []; this.changed = true; return true; }
    const narrow = geo.tier === "narrow", inp = inpOf(rb), J = { x: inp.x - (narrow ? JOIN_IN_NARROW : JOIN_IN), y: inp.y };
    // Exits on the prism's right face: centred on its middle, or from the tree's top when the pillars are thin lines.
    let step, y0;
    if (narrow) { step = n > 1 ? Math.min(NARROW_STEP, NARROW_ROOM / (n - 1)) : 0; y0 = (geo.tree?.y ?? P.y) + NARROW_TOP; }
    else { const room = Math.max(0, Math.min(EXIT_ROOM, P.h - 2 * EXIT_PAD)); step = n > 1 ? Math.min(EXIT_STEP, room / (n - 1)) : 0; y0 = P.y + P.h / 2 - step * (n - 1) / 2; }
    const bend = narrow ? NARROW_BEND : null, ex = P.x + P.w;
    this.cables.forEach((c, i) => { c.exit = { x: ex, y: y0 + step * i }; c.bend = bend; c.acc = arcOf(c.exit, J, bend); c.J = J; });
    const K = (HEAD_K[geo.tier] ?? HEAD_K.wide) * (Number.isFinite(geo.text) ? geo.text : 1);
    this.cables.forEach(c => {
      c.u = narrow ? HEAD_U_NARROW : HEAD_U;
      c.to = cubicAt(c.exit, J, c.u, bend);
      c.r = headR(c.gen) * K;
      c.drawn = null;
      let h = this.heads.get(c.id);
      // ((FIX-2Ca, item 2) A cable drawn grown at once (made at a turn: wire) has its head at its place, landed.)
      if (!h) { h = c.grown ? { x: c.to.x, y: c.to.y, ux: 0, uy: 0, to: c.to, at: now, landed: true } : { x: c.exit.x, y: c.exit.y, ux: 0, uy: 0, to: c.to, at: now, landed: false }; this.heads.set(c.id, h); }
      // (A grown cable's head glides to its new place; a growing one's rides its tip: step.)
      if (h.to.x !== c.to.x || h.to.y !== c.to.y) { h.to = c.to; if (c.grown) { h.landed = false; h.at = now; } }
      c.head = h;
    });
    this.join = { x: J.x, y: J.y, inp, ids: this.cables.map(c => c.id), colors: this.cables.map(c => c.color) };
    const alarmed = this.ctx?.alarmed ?? new Set();
    // ((F2c) A head whose process ended keeps its lit look while it fades (the video's FadeOut): its level, levelOf.)
    L.circles = this.cables.map(c => {
      let k = this.circleOf.get(c.id);
      if (!k) { k = { id: c.id }; this.circleOf.set(c.id, k); }
      return Object.assign(k, { pr: c.pr, x: c.head.x, y: c.head.y, r: c.r, gen: c.gen, color: c.color, hue: c.color, running: c.running || c.ends != null,
        alert: alarmed.has(c.id), count: c.pr.count ?? 1, up: c.up, dim: false, own: null, tail: null, arc: null, name: null, tag: false, rest: false,
        head: true, on: root });
    });
    this.changed = true;
    return true;
  }
  /** The flow at NOW: each growing cable's head at its tip (until its place), each grown one's a step along the spring to
   * its place (landing on it exactly), the waits run out (shown: rows to draw now), what's over dropped, L.circles'
   * places with their heads'. ((F2c) An ended process's cable whose fade has run: gone, the rest placed again.) */
  step(now) {
    // ((R2F-c) A running process's cable whose rest begins (REST_MS since its last touch: its beads stop) fades out from
    // then, once grown, as an ended one's. ((POLISH-2Cg, REV-POLISH-2Ce's Nit 5) From its rest's own time, not this step's:
    // after the frames stop (the pane off screen) a rest that began meanwhile is drawn as far into its fade as it is.)
    for (const c of this.cables) if (c.running && c.ends == null && Number.isFinite(c.at) && now - c.at > REST_MS) { c.ends = Math.max(c.at + REST_MS, c.born + GROW_MS); this.changed = true; }
    if (this.cables.some(c => this.over(c, now))) {
      const gone = this.cables.filter(c => this.over(c, now)), out = new Set(gone.map(c => c.id));
      // ((R2F-c) Only an ended process's cable stays gone while the picture lists it (went); a resting one comes back with
      // its next touch.)
      for (const id of out) { if (!this.byId.get(id)?.running) this.went.add(id); this.byId.delete(id); this.heads.delete(id); this.circleOf.delete(id); }
      this.cables = this.cables.filter(c => !out.has(c.id));
      // ((PC-2Ce) With some cables left undrawn by the cap (capped: the +N pill), the cap worked out again now from the
      // take's processes (wire, as the next take of the same picture would), so the +N counts only what the cap still holds
      // back: worked out at a take alone, the pill stayed beside an empty map until the next picture (PC-2Cd's finding 1:
      // "+11" at 16.6 with no cable).) ((FIX-2Cv7, item 1; REV-FIX-2Cv6's issue 12) Since FIX-2Cv5 none held back takes the
      // place a cable left (a cable only for a touch since), so what this count changes is who the +N counts: the processes
      // whose cables would have gone by now with no cap let go as the drawn ones go (REV-FIX-2Cv6's fixP2, this count gone:
      // "+40" beside an empty map from 4.30 s to the next take), and a cut cable's process counted once its fade is over for
      // a touch the cap held back meanwhile (uncut (b)'s old-1), even with nothing else held back (CUT).)
      if (this.L) { if ((this.capped > 0 || gone.some(c => c.cut != null)) && this.ctx) this.wire(now); else this.place(now); }
    }
    if (this.capped > 0 && now > this.capTill) {
      // ((FIX-2Cv7, item 1; REV-FIX-2Cv6's issue 2) And at the first counted one's end with no cap (capTill: its rest or end
      // plus GONE_MS), a drop or a take then or not: the pill stayed "+1" past ld's rest with every cable drawn, to the next take.)
      if (this.L && this.ctx) this.wire(now); else this.capTill = Infinity;
    }
    for (const c of this.cables) {
      const h = c.head;
      if (!h || !c.exit) continue;
      if (!c.grown) {
        c.g = smooth((now - c.born) / GROW_MS);
        if (c.g >= 1) { c.grown = true; h.x = c.to.x; h.y = c.to.y; h.ux = 0; h.uy = 0; h.landed = true; }
        else { const p = cubicAt(c.exit, c.J, Math.min(c.g, c.u), c.bend); h.x = p.x; h.y = p.y; h.landed = false; }
        h.at = now;
      } else if (h.landed) h.at = now;
      else {
        const t = Math.max(0, now - h.at), ax = springAxis(h.x, h.to.x, h.ux, t), ay = springAxis(h.y, h.to.y, h.uy, t);
        if (Math.hypot(ax.d, ay.d) <= LAND && Math.hypot(ax.u, ay.u) * FLOW_FRAME <= LAND) { h.x = h.to.x; h.y = h.to.y; h.ux = 0; h.uy = 0; h.landed = true; }
        else { h.x = h.to.x + ax.d; h.y = h.to.y + ay.d; h.ux = ax.u; h.uy = ay.u; }
        h.at = now;
      }
    }
    if (this.waiting.size) for (const [k, t] of this.waiting) if (t <= now) { this.waiting.delete(k); this.waitBy.delete(k); this.shown = true; this.changed = true; }
    if (this.lights.size) for (const [k, t] of this.lights) if (t <= now) { this.lights.delete(k); this.lightBy.delete(k); this.changed = true; }
    const over = Math.max(TRACE_MS, PULSE_MS, FLASH_MS);
    // ((FIX-2Cm, item 3) A ripple whose drawing is over with a part still to come leaves that light on its row (lights).)
    for (const r of this.ripples) if (!(now < r.start + RIPPLE_MS + over) && !r.mid && lastOf(r) > now) { if (ownAt(r) > now) this.lightLater(r.key, ownAt(r), r.by); for (const a of r.also ?? []) if (alsoAt(r, a) > now) this.lightLater(r.key, alsoAt(r, a), a.id); }
    this.ripples = this.ripples.filter(r => now < r.start + RIPPLE_MS + over);
    this.sparks = this.sparks.filter(s => now < s.start + SPARK_MS + LAND_MS);
    const L = this.L;
    if (L?.circles) for (const c of L.circles) { const h = this.heads.get(c.id); if (h) { c.x = h.x; c.y = h.y; } }
    this.now = now;
  }
  /** Whether row KEY is not shown yet at NOW: when it shows (its ripple at its parent, ms), or null. L2's rows read it:
   * a waiting row is left out, then glides in. */
  waits(key, now = this.now) { const t = this.waiting.get(key); return t != null && t > now ? t : null; }
  /** ((FIX-2Ca, item 2; FIX-2Ce, item 1) Layout L's rows drawn (main.js listWorld): when it's the layout taken last, the
   * frame a turn is judged against (take) is this one: what its take showed and narrowed to; what the takes before it
   * parked is let go, and the waits and lights of rows it doesn't have. */
  drew(L) {
    if (L !== this.took) return;
    this.drawnIds = this.takeIds; this.drawnTk = this.takeTk; this.drawnKnown = this.known;
    // ((FIX-2Cm, item 7) Its clock: a light that comes after it isn't drawn yet (ripple's OLD).)
    this.drawnAt = this.now;
    // (DRAWN_N: how many frames have drawn the layout taken last, for main.js filesFollow's rows as last drawn.)
    this.drawnN = (this.drawnN ?? 0) + 1;
    if (this.parked.size) this.parked.clear();
    this.parkedR = null;
    this.handed = null;
    // ((FIX-2Cp, item 3) A replaced light no process comes back for (a hand-over under a fresh process's touch) is over.)
    if (this.litWas?.size) for (const [p, x] of this.litWas) if (x.by == null) this.litWas.delete(p);
    const K = this.known;
    if (this.waiting.size) for (const k of [...this.waiting.keys()]) if (!K.has(k)) { this.waiting.delete(k); this.waitBy.delete(k); }
    if (this.lights.size) for (const k of [...this.lights.keys()]) if (!K.has(k)) { this.lights.delete(k); this.lightBy.delete(k); }
  }
  /** When row KEY's light comes (its colour, its kind icon: its ripple arriving, ms), or null when it isn't waiting. */
  lightAt(key, now = this.now) {
    let t = null;
    // ((FIX-2Cm, item 3) Its last part's: the row as last drawn till then, each part lit at its own (main.js partLooks).)
    for (const r of this.ripples) { if (r.key !== key || r.mid) continue; const a = lastOf(r); if (a > now && !(t >= a)) t = a; }
    const w = this.lights.get(key);
    if (w != null && w > now && !(t >= w)) t = w;
    return t;
  }
  // ((M1) FF's name for it.)
  arrives(key) { return this.lightAt(key); }
  /** Every row whose light waits at NOW (key -> when it comes): each ripple's row not reached yet, each row not shown
   * yet (main.js rowWaits: the tree's drawing shows them as before the touch until then). */
  lightWaits(now = this.now) {
    const out = new Map();
    for (const [k, t] of this.waiting) if (t > now) out.set(k, t);
    for (const r of this.ripples) { if (r.mid) continue; const a = lastOf(r); if (a > now && !(out.get(r.key) >= a)) out.set(r.key, a); }
    for (const [k, t] of this.lights) if (t > now && !(out.get(k) >= t)) out.set(k, t);
    return out;
  }
  /** The newest ripple started by NOW (its row is follow's: main.js hands it to monitor.followTo), or null. */
  newest(now = this.now) {
    let best = null;
    for (const r of this.ripples) if (r.start <= now && (!best || r.start >= best.start)) best = r;
    return best;
  }
  // Whether rows that waited show now (the tree's rows drawn again), read once.
  takeShown() { const s = this.shown; this.shown = false; return s; }
  // Whether a step changed what's drawn besides the moving heads (a wiring, a ripple, a wait run out), read once.
  takeChanged() { const c = this.changed; this.changed = false; return c; }
  // (FXJ's travel is gone: nothing's due without frames.)
  due() { return null; }
  // Whether the joined stretch's beads move at NOW: a running cable touching within REST_MS.
  flows(now = this.now) { return this.cables.some(c => c.running && c.grown && now - c.at <= REST_MS && (c.kTo ?? 1) > 0); }
  /** Whether a frame is needed at NOW: a cable growing, a head gliding, a ripple or a spark to come or going on, a row
   * waiting to show, beads on the joined stretch, ((F2c) a cable whose process ended, to fade out and go). */
  moving(now = this.now) {
    for (const c of this.cables) if (c.exit && (!c.grown || !c.head?.landed)) return true;
    if (this.ripples.length || this.sparks.length || this.waiting.size || this.lights.size) return true;
    if (this.cables.some(c => c.ends != null)) return true;
    // ((FIX-2Cv7, item 1) The +N's next count due (capTill) with nothing else moving: frames till then, so step counts again.)
    if (this.capped > 0 && this.capTill < Infinity) return true;
    // ((SHOW-M5) A cable's lens fade going on.)
    if (this.cables.some(c => this.lensAt(c, now) !== (c.kTo ?? 1))) return true;
    return this.flows(now);
  }
  /** (F2c) Cable C's level at NOW: 1, or once its process ended and its fade began (c.ends), down to 0 over GONE_MS.
   * ((SHOW-M5) Times its lens level, lensAt.) */
  level(c, now = this.now) { return (c?.ends == null || now <= c.ends ? 1 : Math.max(0, 1 - smooth((now - c.ends) / GONE_MS))) * this.lensAt(c, now); }
  /** ((SHOW-M5) Cable C's lens level at NOW: from where it was when its target last changed toward it, linear, LENS_OUT_MS
   * from 1 to 0 and LENS_IN_MS back.) */
  lensAt(c, now = this.now) {
    const to = c?.kTo ?? 1, from = c?.kFrom ?? to, t = Math.max(0, now - (c?.kAt ?? now));
    return to >= from ? Math.min(to, from + t / LENS_IN_MS) : Math.max(to, from - t / LENS_OUT_MS);
  }
  /** ((SHOW-M5) Ripple or spark R's lens level at NOW: 1, or fading out over LENS_OUT_MS since its kind was turned off.)
   * ((SHOW-M6, V4: r3v4_frame.py draws a ripple at its kind's level times its program's cable's) Its own lens level
   * (lensAt: out over LENS_OUT_MS, back over LENS_IN_MS, from where it is) times its process's cable's (none: 1). */
  rippleLevel(r, now = this.now) { const c = r ? this.byId.get(r.by) : null; return this.lensAt(r, now) * (c ? this.lensAt(c, now) : 1); }
  /** ((SHOW-M7, job 2: a chip's click fades in its own frame) Lens LENS's targets set at NOW from where each is, before
   * the layout that comes with it: each ripple's and spark's (its kind or ⚠'s file on), each touch kind's own level, each
   * cable's (BRIGHT: the processes the lens shows bright, tree.js L.bright's; null with no lens). The take with that
   * layout finds them set (nothing moves again) and runs the held touches' ripples then (unhold: their rows are its). */
  lensTargets(lens, bright, now) {
    for (const r of [...this.ripples, ...this.sparks]) {
      const to = lensShows(lens, r.did, r.path, r.det) ? 1 : 0;
      if ((r.kTo ?? 1) !== to) { r.kFrom = this.lensAt(r, now); r.kAt = now; r.kTo = to; this.changed = true; }
    }
    for (const k of LEVEL_KINDS) {
      const K = this.kl[k] ??= { kFrom: 1, kAt: now, kTo: 1 }, to = lensShows(lens, k, null) ? 1 : 0;
      if (K.kTo !== to) { K.kFrom = this.lensAt(K, now); K.kAt = now; K.kTo = to; }
    }
    for (const c of this.cables) {
      const to = !lens || bright === null || bright === undefined || bright.has(c.id) ? 1 : 0;
      if (c.kTo !== to) { c.kFrom = this.lensAt(c, now); c.kAt = now; c.kTo = to; this.changed = true; }
    }
  }
  // ((F2c) Process ID's cable and head's level at NOW (1 with no cable); whether cable C's fade has run at NOW.)
  levelOf(id, now = this.now) { const c = this.byId.get(id); return c ? this.level(c, now) : 1; }
  over(c, now = this.now) { return c?.ends != null && now >= c.ends + GONE_MS; }
  // Whether anything flows into the prism (its beam lit), whether sparks reach the second pillar (its beam lit).
  flowing() { return this.cables.length > 0; }
  // ((M1) How FI's slots are lit (main.js slotLit): the process Inspector's while a cable flows, the files Inspector's while
  // sparks arrive at the second pillar.)
  slotLit(which) { return which === "procs" ? this.flowing() : which === "files" ? this.sparking(this.now) : false; }
  sparking(now = this.now) { return this.sparks.some(s => now >= s.start && now < s.start + SPARK_MS + LAND_MS); }
  // Whether cable C reaches the join (grown): the joined stretch and the port are drawn once one does.
  plugged(c) { return Boolean(c?.grown); }
}
