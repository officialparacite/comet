// Row life's floor (part ROWLIFE-2C; show-contract.md "Row life never brings dead rows back"; the owner, Dec 13 2026:
// "when I increase it, the dead rows come back again why? It should be increased for living ones and new ones right").
// A change of Row life applies to the rows still alive and to new touches; a row already dead stays dead until it's
// touched again. Lowering it shortens the living rows too: those already past the new length go at once.
// - One floor, shared comet.rowlife.floor (epoch ms), written with the setting by its writers (main.js rowLifeStep, the
//   stepper; settings.js round2Rows, the settings window): at a change at C from L_old, floor = max(floor, C - L_old).
// - A touch at T is alive at NOW iff T is after the floor and NOW - T < Row life. Every reader of Row life asks alive(),
//   endOf() or sinceOf() here, with a layout's L ({rowlife: s, floor: ms}; tree.js puts both on its layouts).
//   ((FIX-2Cw, item 2; the lead's call, Dec 17, from the words Settings draws: "a row stays N after it lights") Since MOD-2C6 a
//   touch lives from its light (flow.js litOf: when its row lit, up to a second after T), and T here is that light for every
//   reader that knows it (tabs.js kindEnds, tree.js, list.js partAlive, main.js partNext, flow.js litRowOf, lens.js alarmEnd
//   and lensTouchers): the floor compared with the light, so a raise ends nothing still alive by its light, a lowering ends
//   exactly what lit longer ago than the new Row life, and nothing that ended comes back. Compared with the touch's own time,
//   a raise from 1 s to 2 s ended 2 of 4 lit rows at the press (REV-FIX-2Cs's scene 402).)
// - A floor later than both a reader's now and the computer's clock (a clock set back) counts as none: a bad clock never
//   blanks the tree. (Not the reader's now alone: a copy whose first picture was an old one runs its pictures' clock
//   behind (main.js now()), and a floor ignored there would bring dead rows back in it.)
// - ((ROWLIFE-2C2, the review's findings C and E) Row life's changes, shared comet.rowlife.steps (stepsAt; written by both
//   writers first, then the floor, then the value): the rule at any moment E is the one before the first change after E,
//   else the one now (ruleAt). So an ended process's files are those whose rows were alive at its end, and a row's end is
//   when it really died (endOf: History's dates, the 🧹), whatever changes came since.
// Pure: no Herdr calls (tree.js and tabs.js load it in plain node).
export const FLOOR_KEY = "comet.rowlife.floor", STEPS_KEY = "comet.rowlife.steps";
/** A floor's value: a number of epoch ms, else none (-Infinity). */
export const floorOf = v => (typeof v === "number" && Number.isFinite(v) ? v : -Infinity);
/** The floor a reader at NOW takes from V: none when it's later than NOW and the computer's clock. */
export const floorFor = (v, now) => { const f = floorOf(v); return f <= now || f <= Date.now() ? f : -Infinity; };
/** The floor after a change of Row life at AT (ms) from LIFE_S (s, the setting before it): every touch that lit up to
 * AT - LIFE_S was dead then (its light plus the Row life before is no later than AT), and stays dead; every one that lit
 * after it was alive then, or is still to light, and lives on under the new Row life from its light. ((FIX-2Cw, item 2)
 * True as the readers compare the floor with a touch's light; by the touch's own time it ended touches alive by their light.) */
export function floorAt(floor, at, lifeS) {
  // ((ROWLIFE-2C2, the review's finding A) The floor before it as every reader takes it: one from the future (later than
  // the change's clock and the computer's: a clock set back) is none, so this change's floor replaces it.)
  const f = floorFor(floor, at), c = Number(at) - Number(lifeS) * 1000;
  return Number.isFinite(c) && c > f ? c : f;
}
// (Row life's changes: [[C, F, L], ...] oldest first, one a change: at C (epoch ms) from Row life L (s), the floor before
// it F (epoch ms; null: none). STEPS_MOST kept at most (a sweep from 0.5 s to 10 s is 19 clicks, each a change: 256 is a
// dozen sweeps; ~8 KB shared), however old: ((MOD-2C3, REV-ROWLIFE2 finding 2) comet-core keeps each circle's newest ended
// process and sends its sensitive and alerted files past its 35-minute window, so a moment hours old still reads the rule
// at its end; an hour's cut gave such a moment a later change's floor, and its files went with no count. A moment before
// the oldest change of a full list reads that change's Row life and no floor (ruleAt, endOf): floors only rise, so the
// floor then is unknown but no later than the one kept.)
export const STEPS_MOST = 256;
const NO_STEPS = Object.freeze([]);
/** The changes in V a reader at NOW takes: well formed, oldest first, none from the future (later than NOW and the
 * computer's clock: a clock set back, as floorFor). */
export function stepsOf(v, now) {
  if (!Array.isArray(v) || v.length === 0) return NO_STEPS;
  const out = [], top = Math.max(Number(now), Date.now());
  let prev = -Infinity;
  for (const x of v) {
    if (!Array.isArray(x)) continue;
    const c = x[0], f = x[1], l = x[2];
    if (typeof c !== "number" || !(c > prev && c <= top) || !(f === null || (typeof f === "number" && Number.isFinite(f))) || !(typeof l === "number" && l > 0)) continue;
    out.push([c, f, l]); prev = c;
  }
  return out;
}
/** The changes after one at AT (ms) from Row life LIFE_S (s), the shared floor FLOOR before it: STEPS', then this one
 * (STEPS_MOST kept). One no later than the newest kept (more clicks at the same moment, or another copy's clock a little
 * ahead) adds none: the rule before that one stays the rule before both. */
export function stepsAt(steps, at, floor, lifeS) {
  // (A copy: stepsOf may answer its frozen empty list.)
  const c = Number(at), l = Number(lifeS), out = stepsOf(steps, Number.isFinite(c) ? c : Date.now()).slice();
  if (!Number.isFinite(c) || !(l > 0) || (out.length > 0 && out[out.length - 1][0] >= c)) return out;
  const f = floorFor(floor, c);
  out.push([c, Number.isFinite(f) ? f : null, l]);
  return out.slice(-STEPS_MOST);
}
// (The first of steps S later than T (S.length: none).)
const firstAfter = (S, t) => { let lo = 0, hi = S.length; while (lo < hi) { const m = (lo + hi) >> 1; if (S[m][0] <= t) lo = m + 1; else hi = m; } return lo; };
// (The floor before change I of S: none before the oldest change of a full list (STEPS_MOST: older ones were let go).)
const floorBefore = (S, i) => (i === 0 && S.length >= STEPS_MOST ? -Infinity : S[i][1] ?? -Infinity);
/** The rule at moment E under L ({rowlife: s, floor: ms, steps: stepsOf's}): {life, floor} (ms) of the first change after
 * E, else L's own (the one now). */
export function ruleAt(E, L) {
  const S = L?.steps ?? NO_STEPS, i = S.length ? firstAfter(S, E) : 0;
  return i < S.length ? { life: S[i][2] * 1000, floor: floorBefore(S, i) } : { life: lifeMs(L), floor: floorOf(L?.floor) };
}
/** L's Row life in ms: L.rowlife (s), else 10 s. */
export const lifeMs = L => (Number(L?.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000;
/** Whether a touch at T (ms; null: none) is alive at NOW (ms) under L. */
export const alive = (t, now, L) => typeof t === "number" && t > floorFor(L?.floor, now) && lifeMs(L) - (now - t) > 0;
/** When the touch at T stops being alive under L (ms): T plus Row life, or the moment a change killed it (L.steps, the
 * changes since: each span's rule in turn; a lowering's rows past the new length go at the change). For one the floor
 * holds dead with no change kept after it, T itself (it died by the change that set the floor, at a moment nothing
 * keeps: its touch is the latest moment sure to be no later, so it's never alive again and a let-go row is never taken
 * back). ((ROWLIFE-2C2, the review's finding E) With the changes kept, History dates a row by its real death, so it ages
 * out on time and a 🧹 clears it only when it died before.) */
export function endOf(t, L) {
  const S = L?.steps ?? NO_STEPS, n = S.length;
  let i = n ? firstAfter(S, t) : 0, a = t;
  for (;;) {
    const now = i >= n, f = now ? floorOf(L?.floor) : floorBefore(S, i), l = now ? lifeMs(L) : S[i][2] * 1000, b = now ? Infinity : S[i][0];
    if (!(t > f) || t + l <= a) return a;
    if (t + l <= b) return t + l;
    a = b; i++;
  }
}
/** The earliest touch time alive at NOW under L (ms): NOW less Row life, or the floor when that's later (lens.js
 * lensTouchers' SINCE; a moment's files, history.js filesAt). */
export const sinceOf = (now, L) => Math.max(now - lifeMs(L), floorFor(L?.floor, now));
