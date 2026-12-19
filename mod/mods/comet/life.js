// The rows' life in tree mode (part LF of the flow redesign's phase 2, contract.md "Phase 2": smooth dimming, the dying
// flicker, the files Inspector following go/gray; the reference: ~/.local/state/comet-dev/manim/real_view.py flick() and
// its rows, s07_life.py's Life). Pure: no Herdr calls; treedraw.js and files.js draw with it, main.js times it.
// - A row's brightness follows its life (its ticks against the most a box holds, as its meter): LIFE_LOW at none left,
//   full at the most. It glides, never steps: each layout gives it the brightness its meter's goal (the ticks a second on)
//   says and a native opacity transition takes it there over LIFE_MS (the second the meters glide over), on a div of its
//   own with a stable id (`life:<key>`) inside the row, holding the row's frame, fill and parts (and inside the meter,
//   its colour), so the pointing part's level on the row's own div multiplies with it. A touch brightens it at once (a
//   rise has no glide: the flash), a sensitive row (red), a gray one and one without ticks stay full.
// - The dying bulb ((FP2) as the reference's flick(): bright "on" moments falling from the row's level to about a third
//   of it over the window, uneven dark blinks between, more of them as it ends): over a row's last FLICKER (min(1.5 s,
//   3 ticks)) its brightness transitions down to DIE_FRAC of its level (not 0: still lit at its end), while nested
//   opacity loops flicker it, each deep (LOOP_LOWS) and eased in and out (dwelling near both ends: on and off, not a
//   sine), of unrelated periods (from its key, 110-330 ms): the first from the window's start, the second from its middle
//   (MID: more blinks as it ends); then it goes (the layout leaves it out: the rows below close up on their springs) or
//   turns gray. Loops only while a row dies, never left in the tree; none while held (the pointer holds the tree's rows:
//   they stay, dimmed) or for a sensitive row.
// - A row's end (ENDS): when its last member's ticks run out (view.js Health.endsAt), a folder row's the last of
//   everything under it; Infinity when the ticks are stopped or nothing it stands for has a known end.
import { div } from "gpui-kit";

// The least brightness of a lit row (its ticks all but gone); full at the most a box holds.
export const LIFE_LOW = 0.45;
// A fall's glide (ms, linear: the meters' second); a rise's (at once: the touch's flash); a row coming back gray.
export const LIFE_MS = 1000, RISE_MS = 0, GRAY_MS = 300;
// The dying window: the last FLICKER_TICKS ticks, FLICKER_MAX ms at the most.
export const FLICKER_MAX = 1500, FLICKER_TICKS = 3;
// ((FP2) Where the dying brightness ends, a share of the row's level (the reference's "on" falls from 0.85 to 0.35 of
// it): the row then goes (Dead boxes go) or turns gray, never fading out first (no empty gap before it goes).)
export const DIE_FRAC = 0.35;
// ((FIX-2Cz3, item 1; the lead's call, with REV-FIX-2Cz's conditions) The dead look: the level a row whose life has run out is
// drawn at, still, where a hold or a layout drawn back keeps it (its bulb's end at its last tick, DIE_FRAC of LIFE_LOW: about
// 0.16), a red row's too.)
export const DEAD_LEVEL = DIE_FRAC * LIFE_LOW;
// The loops ((FP2) the reference's flick(), "a bulb going to die": deep, uneven blinks, not a shimmer nor a sine): LOOPS of
// them, the i-th from 1 down to its own low (LOOP_LOWS[i], by the key) and back, eased in and out (LOOP_EASE: Herdr's
// loop dwells near both ends, so each reads as on and off); their periods unrelated (one in each of LOOPS bands of
// LOOP_MIN to LOOP_MIN + LOOP_SPAN ms, by the key, none near a small multiple of another: RATIOS, within RATIO_NEAR), so
// the blinks never fall into a beat. The first runs the whole window; the next from its middle on (MID: more blinks as
// it ends; a timer redraws the rows then). Measured frame by frame against flick() (30 fps, 200 runs; /tmp sim in
// fp2-notes): mean 0.49 of the level in the first half (flick 0.49), 0.18 in the second (0.24), dark (< 0.2) 23% then 65%
// (40%, 67%); merge-f3's three shallow linear loops going to 0: 0.28 and 0.09, dark 32% then 92% (it "stays dark").
export const LOOP_LOWS = Object.freeze([Object.freeze([0.15, 0.2]), Object.freeze([0.25, 0.3])]), LOOP_EASE = "ease-in-out";
export const LOOP_LOW = 0.15, LOOP_HIGH = 0.3, LOOP_MIN = 110, LOOP_SPAN = 220, LOOPS = 2;
export const RATIOS = Object.freeze([1, 1.5, 2, 2.5, 3]), RATIO_NEAR = 0.04;
// ((FP2) The share of the window after which the next loop joins in, and a timer's slack there (a timer firing a little
// early still counts as the middle).)
export const MID = 0.5, MID_SLACK = 20;
// ((M3) A row that ran out while the pointer held the tree (it stayed, dimmed): its bulb this long once the hold lets go.)
export const LEFTOVER_MS = 600;
// A dying row's div drawn for the first time gets the rest of its way a render later (Herdr takes a new element's first
// value at once, so a target given then would jump).
export const LATER_MS = 60;
// A row's end's layout this long after it (ms): its last tick surely gone by then (a timer can fire a little early).
export const LIFE_PAST = 8;

const clamp01 = v => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1);
/** The dying window's length (ms) for comet.ticks' TICK_S (s a tick; null: stopped, nothing dies). */
export const flickerMs = tickS => (Number.isFinite(tickS) && tickS > 0 ? Math.min(FLICKER_MAX, FLICKER_TICKS * tickS * 1000) : 0);
/** The brightness of a life at FRAC of the most a box holds (0..1). */
export const levelOf = frac => LIFE_LOW + (1 - LIFE_LOW) * clamp01(frac);
/** Whether row R has a life to dim with: ticks known, not sensitive, not gray. */
export const lives = r => Boolean(r) && r.ticks != null && !r.sens && !r.gray;
/** Row R's brightness from its life: its meter's goal (the ticks a second on), else its meter; full without a life.
 * ((POLISH-2Ce) AGED: how old R's layout is, a share of Row life, taken off it: the level a layout made now would give.) */
export function rowLevel(r, aged = 0) {
  if (!lives(r)) return 1;
  const g = Number.isFinite(r.goal) ? r.goal : r.meter;
  return levelOf(Number.isFinite(g) ? g - (aged > 0 ? aged : 0) : 0);
}

// A key's hash (FNV-1a, 32 bits): each row's own loop periods, the same for its row, its meter and its files rows.
function hashOf(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
// Whether period P is near a small multiple (RATIOS) of one in OUT.
const related = (p, out) => out.some(q => RATIOS.some(k => Math.abs(Math.max(p, q) / Math.min(p, q) - k) <= RATIO_NEAR * k));
/** Row KEY's loops: LOOPS periods (ms, LOOP_MIN to LOOP_MIN + LOOP_SPAN, one in each band of it, uneven and unrelated:
 * one near a small multiple of an earlier one moved on by 7 ms steps within its band), the same every time for one key. */
export function loopsOf(key) {
  let h = hashOf(String(key ?? ""));
  const out = [], step = LOOP_SPAN / LOOPS;
  for (let i = 0; i < LOOPS; i++) {
    const lo = LOOP_MIN + Math.ceil(i * step), hi = LOOP_MIN + Math.floor((i + 1) * step), first = lo + Math.round(((h & 0xffff) / 0xffff) * (hi - lo));
    let p = first;
    for (let k = 1; related(p, out) && k <= 2 * Math.ceil(step / 7); k++) p = lo + ((first - lo + 7 * k) % (hi - lo + 1));
    out.push(p);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  }
  return out;
}
/** Row KEY's loops' lows (the i-th within LOOP_LOWS[i], by the key), one per loopsOf period. */
export function lowsOf(key) {
  let h = Math.imul(hashOf(String(key ?? "")) ^ 0x5bd1e995, 0x01000193) >>> 0;
  const out = [];
  for (let i = 0; i < LOOPS; i++) {
    const [lo, hi] = LOOP_LOWS[i];
    out.push(Math.round((lo + ((h & 0xffff) / 0xffff) * (hi - lo)) * 1000) / 1000);
    h = Math.imul(h ^ (h >>> 13), 0x2c1b3c6d) >>> 0;
  }
  return out;
}

/** Each row's end in tree layout L (Map key -> ms): ENDS_AT(path) for its members (Infinity: none known), a folder's the
 * latest of its rows below; worked out once per layout and end function (kept with L). */
const ENDS = new WeakMap();
export function endsOf(L, endsAt) {
  if (!L || !Array.isArray(L.rows) || typeof endsAt !== "function") return null;
  const got = ENDS.get(L);
  if (got && got.fn === endsAt) return got.map;
  const map = new Map(), below = new Map();
  for (let i = L.rows.length - 1; i >= 0; i--) {
    const r = L.rows[i];
    let e = below.get(r.key) ?? -Infinity;
    // ((T2) A tree row's own end, its row life (tree.js: Infinity for gray, listed, the root and a space's row), else its
    // members' ends.)
    if (r.ends !== undefined) { if (r.ends > e) e = r.ends; } else for (const p of r.members ?? []) { const t = endsAt(p); if (t > e) e = t; }
    if (!(e > -Infinity)) e = Infinity;
    map.set(r.key, e);
    if (r.parent != null && e > (below.get(r.parent) ?? -Infinity)) below.set(r.parent, e);
  }
  ENDS.set(L, { fn: endsAt, map });
  return map;
}

/** ((FIX-2Cw5, item 1; REV-FIX-2Cw4's Low) Folder row R's newest light come by U.now that the flow took after R's layout (U.tints:
 * main.js litTints, the latest first, each later than the light R's colour came from): {at, p, by, color, did}, or null. Not a
 * gray row, a red one, one lit by its own touch, nor one no process lights. A row whose end is no time (a space's row, a
 * folder above one: endsOf) takes such a light's end for its level and meter (lifeOf, treedraw.js listMeters), as litEnds
 * gives every other row its; and every folder row its toucher's colour (treedraw.js tintOf). */
export function overOf(u, r) {
  const l = u?.tints?.get?.(r?.key);
  if (!l || r.kind !== "dir" || r.self || r.sens || r.sensIn || r.gray || r.by == null || !Number.isFinite(u.now)) return null;
  // ((FIX-2Cw6, item 1; REV-FIX-2Cw5's Low) DUE: when the row's own colour's light comes (its list's, main.js litTints: its best
  // touch's ripple in flight, or re-lit at the take after the layout read it), else its layout's (bt). Till then the newest light
  // come under it, older ones included (the newest come by the flow now: tree.js comeUnder); from then on one no older than it.)
  const due = Number.isFinite(l.due) ? l.due : r.bt;
  for (const x of l) if (x.at <= u.now) return due > u.now || x.at >= due ? x : null;
  return null;
}
// Whether U holds row R (the pointer on the tree holds its rows; H2's held rows at 0 ticks).
const heldIn = (r, u) => Boolean(r?.held) || (typeof u?.holds === "function" ? Boolean(u.holds(r.key)) : Boolean(u?.holds));
/**
 * Row R's life as drawn now in one layer: {level (its opacity's target), ms (the transition's duration), dying (null, or
 * {left: ms to its end, loops})}. U (main.js lifeUi, one per layer and render): {now (ms, the monitor's clock), ends
 * (endsOf's map), flicker (ms), dead ("go" | "gray"), holds (key -> held, or a boolean: the whole tree held), waits (key
 * -> its pulse hasn't arrived: drawn as before), was (Map key -> {target, ms, end, k}: drawn in this layer's last render, its
 * transition's ms, ((POLISH-2Cf)) the end it was drawn by and the row's key), put (the
 * same for this render), later() (a dying row's div new here: a render LATER_MS on, to start its way down), ((POLISH-2Ce))
 * aged (R's layout's age, a share of Row life, while it's the one drawn on a first frame back: rowLevel's AGED), ((POLISH-2Cf))
 * life (Row life, ms), first (this layer's first render back: a row with no record then is drawn as of now too)}. ID: what the
 * layer keeps it by (default its key; a files Inspector row's, its path: several can stand on one tree row).
 */
export function lifeOf(r, u = null, id = r?.key) {
  // ((POLISH-2Cf) A record drawn by another row (K: a files row's path now on another tree row, a folder it was folded in
  // opened) counts as none: what it stands for changed, its level taken at once, not glided to from the folder's over a
  // second (+0.075 over its life on his reel, after the first frame back's light-aware folder).)
  const had0 = u?.was?.get(id), had = had0 !== undefined && (had0.k === undefined || had0.k === r?.key) ? had0 : undefined, prev = had?.target;
  // ((POLISH-2Cf, REV-POLISH-2Cd's issue 1) TIMED: R's life read by its end (U.ends, the lights the flow took included; U.life,
  // Row life in ms); E1 that end. WAITS: R's light waits (drawn as before its touch); BEFORE: the end it was drawn by before
  // then (its record's, kept while it waits).)
  const timed = lives(r) && u?.life > 0 && Number.isFinite(u?.now), e1 = timed ? u.ends?.get(r.key) : undefined;
  const waits = typeof u?.waits === "function" && Boolean(u.waits(r.key)), before = timed && waits && Number.isFinite(had?.end) ? had.end : undefined;
  const atEnd = (e, ms) => levelOf(Math.max(0, (e - u.now - ms) / u.life));
  // ((POLISH-2Cf, REV-POLISH-2Cd's issue 1) On a layout drawn on a first frame back (U.aged), each row's level from its end
  // now (U.ends: the lights the flow took included), a second on: that layout was laid out before those lights (a row's life
  // counts from its light since MOD-2C6), so its goal less its age was too dim by the way the row's pulse had to go (0.083,
  // a folder 0.165). Not a row whose light waits: that end is its light's, still on its way.) ((POLISH-2Cg, item 7) And on
  // any layout a row whose light came after it (its end by U.ends later than the layout's own, U.ends0): by that end, a
  // second on. It was drawn by its layout's level, counted from its touch, until the next layout counted it from its
  // light: up to 0.077 under its life a second on, then a step up (a second, smaller brightening).)
  // ((FIX-2Cw5, item 1) A row whose end is no time (endsOf: a space's row, a folder above one, kept while it is) by the newest
  // light come after its layout (overOf), as any other row by its lit end: it stayed at its layout's level, its light at
  // the take (flow.js AT_ONCE) never reaching it until the next layout. And a lit row (not one drawn back: AGED) whose light
  // has come as a layout made when that light came draws it: its level a second on from then (FROM), held till the next
  // layout, as a layout's is. Taken a second on from each render's now, it fell from the light on while the layout made 7 ms
  // after the take held it (inv2d 2a at picture 22, 0.0059 apart by +450 ms). One still to come as before.)
  const own = u?.ends0?.get?.(r?.key), lit = Number.isFinite(e1) && Number.isFinite(own) && e1 > own;
  // ((FIX-2Cw6, item 1) Only a light later than the one the row's layout counted its life from: an older one drawn while the row's
  // own is on its way gives it its colour and kind alone (treedraw.js tintOf), its life staying its layout's.)
  const ov0 = timed && !waits && !(u?.aged > 0) && !Number.isFinite(e1) ? overOf(u, r) : null, ov = ov0 !== null && ov0.at > r.bt ? ov0 : null, e1x = ov ? ov.at + u.life : e1;
  const e0 = (u?.aged > 0 || lit || ov !== null) && !waits && Number.isFinite(e1x) ? e1x : undefined;
  const from = !(u?.aged > 0) && Number.isFinite(e0) && Number.isFinite(u?.lnow) && e0 - u.life <= u.now ? Math.max(u.lnow, e0 - u.life) : u?.now;
  const level = Number.isFinite(e0) ? levelOf(Math.max(0, (e0 - from - 1000) / u.life)) : rowLevel(r, u?.aged);
  // ((POLISH-2Cf, REV-POLISH-2Cd's issue 5) FRESH: this layer's first render back after a spell (its record marked back by
  // main.js drawnAgain, or none then: U.first), every div new in Herdr, taking its target at once: the level as of now (NOW0),
  // the level a second on a render later (U.later), as a meter drawn new starts at its life left and runs down from there. Its
  // level a second on at once showed each row up to 0.055 dimmer than its life for the first second back.)
  const fresh = had?.back === true || (prev === undefined && u?.first === true);
  const now0 = !lives(r) ? 1 : Number.isFinite(e0) ? atEnd(e0, 0) : levelOf((Number.isFinite(r.meter) ? r.meter : Number.isFinite(r.goal) ? r.goal : 0) - (u?.aged > 0 ? u.aged : 0));
  let target = fresh ? now0 : level, dying = null, back = false;
  // ((M3) A row that ran out while the pointer held the tree: U.left(key), its bulb's end once the hold let go.)
  const over = typeof u?.left === "function" ? u.left(r.key) : undefined;
  // (Only a row still living on its ticks dies: one at 0 kept by another rule (a comet's own box, a held one) stays dim.)
  // ((M3) A row whose light waits for its comet (FXJ's travel, up to ~2 s behind) or its pulse dies on its ticks all the
  // same, drawn as before: the reference's rows live by their touches' own time; it'd go at once, no bulb, else.)
  if (((lives(r) && r.ticks > 0) || (Number.isFinite(over) && !r.sens)) && !heldIn(r, u) && u?.flicker > 0 && Number.isFinite(u?.now)) {
    const end = Number.isFinite(over) ? over : u.ends?.get(r.key), F = Number.isFinite(over) ? LEFTOVER_MS : u.flicker;
    if (Number.isFinite(end) && end - u.now <= F) {
      // ((FP2) Down to DIE_FRAC of its level (still lit at its end, then it goes or turns gray); the next loop from the
      // window's middle on, a redraw asked for then while only the first runs.)
      const left = Math.max(0, end - u.now), low = DIE_FRAC * level, mid = left - F * (1 - MID);
      const n = mid > MID_SLACK ? 1 : LOOPS;
      dying = { left, loops: loopsOf(r.key).slice(0, n), lows: lowsOf(r.key).slice(0, n) };
      if (n < LOOPS) u.soon?.(mid);
      // ((POLISH-2Cd, REV-POLISH-2Cb's issue 4) A record marked BACK (main.js drawnAgain: the first render back after a spell
      // Herdr drew none of the pane in, its div new there) counts as none: given its low then, the new div took it at once
      // (0.261 where one new then starts at 0.488, its share of the way down by the time left). That start given at once
      // (BACK): a div already drawn since the spell, from its part's last tree (a spell too short for any mark, seen by the
      // root's size told again only after that frame), would else glide to it over the time left.)
      if (prev === undefined || had?.back) { target = low + (level - low) * clamp01(left / F); u.later?.(); back = had?.back === true; } else target = low;
      // ((POLISH-2Cg, item 4) Its life run out on a layout drawn on a first frame back (U.aged): drawn dead, at its bulb's end at
      // once and still (no loops: nothing of a life going on), until its death's layout or the next take lays it out (it goes,
      // or turns gray); the counts leave it out (main.js counts, alertCount, filesDescribe). After a spell longer than Row life
      // the gate's 183 s old tree flickered at its bulbs' ends for 1.1 s on the Cloud Desktop, its files counted live.)
      if (left <= 0 && u.aged > 0 && !Number.isFinite(over)) { dying = null; target = low; back = true; }
    }
  }
  // ((FIX-2Cz, item 7) And so though the pointer holds the tree: on a layout drawn on a first frame back (U.aged) a row whose
  // life has run out is drawn dead, at its bulb's end and still, in its place (the hold keeps the layout), as that layout's
  // counts and files Inspector are as of now (main.js counts, alertCount, filesDescribe). Drawn at its level, it was left
  // out of them while drawn: back from a spell with the pointer resting on the tree, write 4 with six rows drawn alive.)
  if (!dying && u?.aged > 0 && heldIn(r, u) && lives(r) && r.ticks > 0 && Number.isFinite(u?.now) && !Number.isFinite(over)) {
    const end = u.ends?.get(r.key);
    if (Number.isFinite(end) && end <= u.now) { target = DIE_FRAC * level; back = true; }
  }
  // ((FIX-2Cz3, item 1; the lead's call, with REV-FIX-2Cz's conditions) And a red row whose life has run out on such a layout
  // (U.aged: one drawn back, or one a hold drew rows dead on), held or not: drawn dead as every other row is there, at the dead
  // level (DEAD_LEVEL, not a share of its own full level), at once and still. Red has no dimming or bulb (it goes at its life,
  // red to the end), so cat's .env stayed bright red past its end for as long as his wheel or a staged take held the tree,
  // while 👁 and ⚠ read 0 and the files Inspector left it out (main.js counts, alertCount, filesDescribe read that layout as of
  // now). Its own end starts the hold's dead draw (main.js deadOnBack, endNext), a folder above it or not.)
  if (r?.sens && !r.gray && r.ticks > 0 && u?.aged > 0 && Number.isFinite(u?.now)) {
    const end = u.ends?.get(r.key);
    if (Number.isFinite(end) && end <= u.now) { target = DEAD_LEVEL; dying = null; back = true; }
  }
  // ((FIX-2Cz3, item 2; REV-FIX-2Cz's issue 2) A row the pointer's hold keeps after its row has gone from the layout now
  // (point.js heldTree's OUT: `dead`, no light, no red) drawn dead: at the dead level, at once and still, its leftover bulb
  // too (the hold's leftovers, LEFTOVER_MS once the pointer lets go: it's already drawn dead). Drawn by its ticks (none: LIFE_LOW,
  // a living row's last tick), six such rows at 0.45 read as alive while the strip counted write 0 and the files Inspector
  // was empty, for as long as the pointer rested on the tree.)
  if (r?.dead === true) { target = DEAD_LEVEL; dying = null; back = true; }
  // ((POLISH-2Cf, REV-POLISH-2Cd's issue 1) A row waiting for its pulse drawn as before its touch. On a first render back (its
  // record marked back), or while the layout drawn then is drawn (U.aged), by the end it was drawn by before (BEFORE), a second
  // on as a layout's (no end known: its layout's level as of now): its target from before the spell (POLISH-2Cd's hold) was as
  // old as the spell (+0.09 over its life, +0.145 a second on, +0.249 on his reel). Otherwise its target held, as ever.)
  if (!dying && prev !== undefined && waits) target = had?.back || u?.aged > 0 ? (Number.isFinite(before) ? atEnd(before, fresh ? 0 : 1000) : fresh ? now0 : level) : prev;
  // ((FIX-2Cz4, item 1) A row the layout no longer has (U.ends holds every row the layout lays out: GONE, one drawn only as it
  // goes, rowmove.js leaving, its box fading out over LEAVE_MS), by the end it was last drawn by in a layout (its record's,
  // carried while it goes: GONE_END). Past it (a row leaving at its death's layout), drawn dead: at the dead level, at once and
  // still, so it fades out from there. Drawn by its ticks, none left in the layout it came from (LIFE_LOW, a living row's last
  // tick), each row rose from its bulb's end (0.158) to 0.450 as its box began to fade, and stayed brighter than the dead look
  // until ~180 ms past its end, the counts having left it out; a red row faded out from its full red. One still ahead (a
  // living row a filter or a folder's close took away) is drawn as before, and again at its end (UNTIL: treedraw.js listRows
  // asks a render then, rowmove.js soon).)
  const gone = u?.ends instanceof Map && r?.key != null && !u.ends.has(r.key), goneEnd = gone ? had?.end : undefined;
  let until;
  if (Number.isFinite(goneEnd) && Number.isFinite(u?.now)) {
    if (goneEnd <= u.now) { target = DEAD_LEVEL; dying = null; back = true; } else until = goneEnd;
  }
  if (fresh && !dying) { back = true; u?.later?.(); }
  // ((M8c) An unchanged target keeps the transition it was given (kept beside it, was -> put): Herdr samples a running
  // transition with the last render's policy and ends it at once when that says 0 ms, so a fall (LIFE_MS) or a dying
  // row's way down given again at RISE_MS jumped to its end at the next render of the rows. A rise is at once, a fall
  // LIFE_MS, a gray row's way up GRAY_MS, a dying one's the time it has left.)
  const ms = back ? RISE_MS : prev !== undefined && target === prev && Number.isFinite(had.ms) ? had.ms
    : dying ? Math.max(1, Math.round(dying.left)) : prev === undefined || target >= prev ? (r.gray && prev !== undefined && target > prev ? GRAY_MS : RISE_MS) : LIFE_MS;
  // ((POLISH-2Cf) END: the end this target is drawn by, kept while R waits (its life as before its touch; none for a row first
  // drawn while it waits).) ((FIX-2Cz4, item 1) And while it goes (GONE: its last layout's); a red row's own end too (it
  // goes at its life, red to the end), so it's drawn dead as it goes.)
  const redEnd = r?.sens && !r.gray && r.ticks != null && u?.ends instanceof Map ? u.ends.get(r.key) : undefined;
  u?.put?.set(id, { target, ms, end: gone ? goneEnd : waits ? (prev !== undefined ? had?.end : undefined) : Number.isFinite(e1x) ? e1x : Number.isFinite(redEnd) ? redEnd : undefined, k: r?.key });
  return until === undefined ? { level: target, ms, dying } : { level: target, ms, dying, until };
}

/** The life div for LIFE (lifeOf) of row KEY: id `life:<key>`, at 0, 0 of its holder, W x H (or the holder's size), its
 * opacity the life's brightness with a native transition; INNER(el) gives the div holding the row's (or meter's) look
 * (frame, fill, parts) its own styles. Dying: that div inside three nested loops, inside the life div. */
export function lifeEl(key, life, w, h, inner) {
  const at = el => (w == null ? el.absolute().left(0).top(0).size_full() : el.absolute().left(0).top(0).w(w).h(h));
  const fade = el => el.opacity(clamp01(life.level)).transition("opacity", { duration: life.ms, easing: "linear" });
  if (!life.dying) return inner(fade(at(div().id(`life:${key}`))));
  let el = inner(at(div()));
  for (let i = life.dying.loops.length - 1; i >= 0; i--) el = at(div()).loop("opacity", { from: 1, to: life.dying.lows?.[i] ?? LOOP_LOW, period: life.dying.loops[i], easing: LOOP_EASE }).child(el);
  return fade(at(div().id(`life:${key}`))).child(el);
}

/** ((ALERT-2Cc) When the first of tree layout L's alerts stops being drawn as one (ms; Infinity: none): each one's touch
 * plus Row life from its light (L.alarmL: path -> [its time T, its light as the layout knew it, the entry's newest touch
 * T0], tree.js; the later of that and LIT(path, t), a light known since; while none was seen for T, T0's light within
 * SAME_TAKE_MS of it, as tree.js alarmLit takes it). */
const SAME_TAKE_MS = 3000;
export function redNextOf(L, lit = null) {
  const E = redEndsOf(L, lit);
  let at = Infinity;
  if (E !== null) for (const e of E.values()) if (e < at) at = e;
  return at;
}
/** ((FIX-2Cz4, item 2) When each of tree layout L's alerts stops being drawn as one (path -> ms, redNextOf's rule), or null
 * when L draws none: main.js draws a red row plain, and counts its alert out, from then on a layout read as of now (a hold,
 * one drawn back). */
export function redEndsOf(L, lit = null) {
  const A = L?.alarmL;
  if (!(A instanceof Map) || !A.size) return null;
  const life = (Number(L.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000, out = new Map();
  for (const [p, [t, l, t0]] of A) {
    let s = Math.max(lit !== null ? lit(p, t) : t, l);
    if (s === t && lit !== null && t0 !== null && t0 >= t) { const r = lit(p, t0); if (r > t0 && r - t <= SAME_TAKE_MS) s = r; }
    out.set(p, s + life);
  }
  return out;
}
/** The next moment row lives change in layout L for U (lifeOf's): {at (ms, the monitor's clock), death (a row's end:
 * it goes or turns gray, a new layout)} or null (nothing dies: no timer). A row already past its end (left in L by a
 * hold, or until the next layout) is a death now unless held, or unless it was already past its end at U.after (the last
 * death's layout: something else keeps it). */
export function nextLife(L, u) {
  if (!L || !Array.isArray(L.rows) || !(u?.flicker > 0) || !u.ends || !Number.isFinite(u.now)) return null;
  let at = Infinity, death = false;
  for (const r of L.rows) {
    // ((MOD-2C6, the lead's call, Dec 14 18:55) A sensitive row's end too: it goes at its life like any row (red to the end:
    // no dimming, no bulb); ((ALERT-2C) nothing holds it past its life, seen or not.)
    if (!(lives(r) || (r.sens && r.ticks != null && !r.gray)) || !(r.ticks > 0)) continue;
    const end = u.ends.get(r.key);
    // (A row past its end at the last death's layout (U.after) is kept by something else: no layout again for it.)
    // ((FIX-2Cz, item 7) A held row's end counts on a layout drawn back (U.aged): it's drawn dead from there (lifeOf).)
    if (!Number.isFinite(end) || (heldIn(r, u) && !(u.aged > 0)) || end <= (u.after ?? -Infinity)) continue;
    const start = end - u.flicker, t = start > u.now ? start : end > u.now ? end : u.now, d = start <= u.now;
    if (t < at || (t === at && d)) { at = t; death = d; }
  }
  // ((ALERT-2Cc, the lead's rule, Dec 15) An alert's look that ends while its row lives on (a details read of the file
  // since: redNextOf, by U.lit, the lights known now): a layout then, as at a death, so the red row, the folders above it
  // and ⚠ turn plain at that moment; one already due is a layout now, unless the last death's layout (U.after) came after.)
  const rn = redNextOf(L, typeof u.lit === "function" ? u.lit : null);
  if (Number.isFinite(rn) && rn > (u.after ?? -Infinity)) { const t = rn > u.now ? rn : u.now; if (t <= at) { at = t; death = true; } }
  return at < Infinity ? { at, death } : null;
}
