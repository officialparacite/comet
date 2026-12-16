// What Herdr shows of the drawn trees, frame by frame (REV-POLISH-2Cc's simulator, brought into the suite by POLISH-2Ce).
// The stub keeps each part's latest tree, not what's on screen: a width or an opacity given a transition is its target
// there, while Herdr's screen moves to it over the transition (gpui-kit motion.rs sample_transition, vendor/gpui-kit/
// crates/base/src/motion.rs:417-500):
// - an element new in a frame (not drawn in the frame before; every one on a pane's first frame back, as Herdr keeps an
//   element's motion only while each frame draws it) takes its target at once;
// - a target changed mid-way starts from the value sampled then, over the new transition's duration (0 ms: a jump);
// - an unchanged target goes on as it was.
// Elements are kept as GPUI keeps their state, by the ids from the root down (one with no id has none of its own: left
// out), so the three life divs a tree row has (the rows', the meters' and the files rows' layers) are three elements.
// Each frame w.draw draws is sampled at the stub's clock; a transition of 1 ms or less is read 1 ms on (what the next
// screen refresh shows).
//   const sim = shown(w);        each w.draw (w.frame) then samples the frame drawn
//   sim.away()                    the pane isn't drawn (another tab, a layout, a zoomed neighbour): every element new next
//                                 (((POLISH-2Cg)) a frame the stub's Herdr draw rule doesn't draw counts as away by itself)
//   sim.at(node, "w")             the value shown now of that node's width ("w") or "opacity"; its target without a frame yet
//   sim.born(node)                the frame it was new in (sim.frames: frames sampled so far)
import { S, opv } from "./harness.mjs";

const H = () => globalThis.__cometHost;
// (Each op's transition, by the op's name: a width's transition is "width".)
const TR = { w: "width", opacity: "opacity" };
const durOf = (n, prop) => Number((n.ops ?? []).filter(o => o[0] === "transition" && o[1] === TR[prop]).at(-1)?.[2]?.duration ?? 0);
const valueAt = (s, t) => (s.d > 0 ? s.from + (s.to - s.from) * Math.min(1, Math.max(0, (t - s.t0) / s.d)) : s.to);

export function shown(w, props = ["w", "opacity"]) {
  const state = new Map(), keyOf = new WeakMap();
  let drawn = new Set(), fresh = true;
  const sim = { frames: 0, away: () => { fresh = true; } };
  // (Each node's key: the ids from the root down to it, its own last; null for a node with no id.)
  const keys = t => {
    const pre = new Map();
    for (const n of t.all) {
      const up = t.parent.get(n), base = up ? pre.get(up) ?? "" : "", id = S.idOf(n);
      const k = id == null ? null : `${base}/${id}`;
      pre.set(n, k ?? base);
      if (k !== null) keyOf.set(n, k);
    }
  };
  const sample = () => {
    const t = H().clock, tr = w.tree(), now = new Set();
    sim.frames++;
    keys(tr);
    for (const n of tr.all) {
      const k = keyOf.get(n);
      if (k == null) continue;
      now.add(k);
      for (const p of props) {
        const to = opv(n, p);
        if (typeof to !== "number") continue;
        const d = durOf(n, p), sk = `${k}#${p}`;
        let s = state.get(sk);
        if (!s || fresh || !drawn.has(k)) { s = { from: to, to, t0: t, d, born: sim.frames }; state.set(sk, s); }
        else if (to !== s.to) { const v = valueAt(s, t); Object.assign(s, { from: d > 0 ? v : to, to, t0: t, d }); }
      }
    }
    for (const sk of [...state.keys()]) if (!now.has(sk.slice(0, sk.lastIndexOf("#")))) state.delete(sk);
    drawn = now;
    fresh = false;
  };
  sim.at = (n, p) => {
    const k = keyOf.get(n), s = k == null ? null : state.get(`${k}#${p}`);
    if (!s || s.to !== opv(n, p)) return opv(n, p);
    return valueAt(s, H().clock + (s.d <= 1 ? 1 : 0));
  };
  sim.born = n => { const k = keyOf.get(n); if (k == null) return null; for (const p of props) { const s = state.get(`${k}#${p}`); if (s) return s.born; } return null; };
  sim.key = n => keyOf.get(n) ?? null;
  const draw0 = w.draw;
  // ((POLISH-2Cg) A frame Herdr's draw rule says doesn't draw the copy (stub.mjs drawnNow: the list it returns says drawn
  // false): nothing of it shown, so every element is new in the next frame that draws it, as after sim.away().)
  w.draw = () => { const out = draw0(); if (out?.drawn === false) { fresh = true; return out; } sample(); return out; };
  return sim;
}
