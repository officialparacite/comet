// Row life's floor (part ROWLIFE-2C; show-contract.md "Row life never brings dead rows back"; the owner, Dec 13 2026:
// "when I increase it, the dead rows come back again why? It should be increased for living ones and new ones right").
// A change of Row life applies to the rows still alive and to new touches; a row already dead stays dead until it's
// touched again. Lowering it shortens the living rows too: those already past the new length go at once.
// - One floor, shared comet.rowlife.floor (epoch ms), written with the setting by its writers (main.js rowLifeStep, the
//   stepper; settings.js round2Rows, the settings window): at a change at C from L_old, floor = max(floor, C - L_old).
// - A touch at T is alive at NOW iff T is after the floor and NOW - T < Row life. Every reader of Row life asks alive(),
//   endOf() or sinceOf() here, with a layout's L ({rowlife: s, floor: ms}; tree.js puts both on its layouts).
// - A floor later than both a reader's now and the computer's clock (a clock set back) counts as none: a bad clock never
//   blanks the tree. (Not the reader's now alone: a copy whose first picture was an old one runs its pictures' clock
//   behind (main.js now()), and a floor ignored there would bring dead rows back in it.)
// Pure: no Herdr calls (tree.js and tabs.js load it in plain node).
export const FLOOR_KEY = "comet.rowlife.floor";
/** A floor's value: a number of epoch ms, else none (-Infinity). */
export const floorOf = v => (typeof v === "number" && Number.isFinite(v) ? v : -Infinity);
/** The floor a reader at NOW takes from V: none when it's later than NOW and the computer's clock. */
export const floorFor = (v, now) => { const f = floorOf(v); return f <= now || f <= Date.now() ? f : -Infinity; };
/** The floor after a change of Row life at AT (ms) from LIFE_S (s, the setting before it): every touch up to AT - LIFE_S
 * was dead then, and stays dead. */
export function floorAt(floor, at, lifeS) {
  // ((ROWLIFE-2C2, the review's finding A) The floor before it as every reader takes it: one from the future (later than
  // the change's clock and the computer's: a clock set back) is none, so this change's floor replaces it.)
  const f = floorFor(floor, at), c = Number(at) - Number(lifeS) * 1000;
  return Number.isFinite(c) && c > f ? c : f;
}
/** L's Row life in ms: L.rowlife (s), else 10 s. */
export const lifeMs = L => (Number(L?.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000;
/** Whether a touch at T (ms; null: none) is alive at NOW (ms) under L. */
export const alive = (t, now, L) => typeof t === "number" && t > floorFor(L?.floor, now) && lifeMs(L) - (now - t) > 0;
/** When the touch at T stops being alive under L (ms): T plus Row life; for one the floor holds dead, T itself (it was
 * dead by the change that set the floor, at a moment nothing keeps: its touch is the latest moment sure to be no
 * later, so it's never alive again and a let-go row is never taken back). */
export const endOf = (t, L) => (t > floorOf(L?.floor) ? t + lifeMs(L) : t);
/** The earliest touch time alive at NOW under L (ms): NOW less Row life, or the floor when that's later (lens.js
 * lensTouchers' SINCE; a moment's files, history.js filesAt). */
export const sinceOf = (now, L) => Math.max(now - lifeMs(L), floorFor(L?.floor, now));
