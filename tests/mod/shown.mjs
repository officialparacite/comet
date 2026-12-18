// What Herdr shows of the drawn trees, frame by frame (REV-POLISH-2Cc's simulator, brought into the suite by POLISH-2Ce).
// The stub keeps each part's latest tree, not what's on screen: a width or an opacity given a transition is its target
// there, while Herdr's screen moves to it over the transition (gpui-kit motion.rs sample_transition, vendor/gpui-kit/
// crates/base/src/motion.rs:417-500):
// - an element new in a frame (not drawn in the frame before; every one on a pane's first frame back, as Herdr keeps an
//   element's motion only while each frame draws it) takes its target at once;
// - a target changed mid-way starts from the value sampled then, over the new transition's duration (0 ms: a jump, and a
//   0 ms transition ends a running one at once even with its target unchanged); an unchanged target goes on as it was;
// - its easing as Herdr's (motion.rs transition_policy: "linear", "ease-in", "ease-in-out", anything else ease-out cubic;
//   animation.rs).
// ((POLISH-2Ch, REV-POLISH-2Ce's Nit 6) And as Herdr keeps motion from frame to frame: GPUI keeps an element's state by its
// id and the state's type (vendor/gpui-pre/src/window.rs with_element_state) and carries to the next frame only the states
// a frame used (Frame::finish, accessed_element_states); a property has one motion at a time, the last given
// (materialize.rs set_motion); a state new in a frame takes its target at once (motion.rs transition_with_status, spring).
// So a property's transition and its spring are two states, and the one a frame doesn't use is gone after it: a
// transition given in the frame its value changes, or after a frame that gave the property a spring or no motion, starts
// at its target, and so does a spring after a frame without one.)
// With O.springs, springs as Herdr runs them (gpui-base motion::spring with damping 1, as screen.js Glide solves them:
// x(s) = to + (c1 + c2 s) e^(-W s), W = 2 pi / response, s in ms; within its epsilon and slow, at its target): the first
// value at once, a new target from the place and the speed sampled then. Without it a spring's target is taken at once.
// Elements are kept as GPUI keeps their state, by the ids from the root down (one with no id has none of its own: left
// out), so the three life divs a tree row has (the rows', the meters' and the files rows' layers) are three elements.
// Each frame w.draw draws is sampled at the stub's clock; a transition of 1 ms or less is read 1 ms on (what the next
// screen refresh shows).
//   const sim = shown(w);        each w.draw (w.frame) then samples the frame drawn
//   shown(w, props, { springs })  springs modelled too (gpui-base motion::spring, damping 1)
//   sim.away()                    the pane isn't drawn (another tab, a layout, a zoomed neighbour): every element new next
//                                 (((POLISH-2Cg)) a frame the stub's Herdr draw rule doesn't draw counts as away by itself;
//                                 ((FIX-2Co)) a hidden window's doesn't: GPUI keeps every element's state through it)
//   sim.at(node, "w")             the value shown now of that node's width ("w") or "opacity"; its target without a frame yet
//   sim.born(node)                the frame it was new in (sim.frames: frames sampled so far)
import { S, opv } from "./harness.mjs";

const H = () => globalThis.__cometHost;
// (Each op's motion, by the op's name: a width's is "width".)
const TR = { w: "width", h: "height", opacity: "opacity", left: "left", top: "top" };
// (Herdr's easings, motion.rs transition_policy and animation.rs.)
const EASE = { linear: p => p, "ease-in": p => p * p * p, "ease-in-out": p => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2) };
const easeOf = name => EASE[name] ?? (p => 1 - (1 - p) ** 3);
// ((POLISH-2Ch) The motion an element gives PROP in its tree now: the last transition or spring of it, or none.)
const motionOf = (n, prop) => {
  const o = (n.ops ?? []).filter(o => (o[0] === "transition" || o[0] === "spring") && o[1] === TR[prop]).at(-1);
  if (!o) return { kind: "none" };
  if (o[0] === "spring") return { kind: "spring", W: 2 * Math.PI / Number(o[2]?.response ?? 250), eps: Number(o[2]?.epsilon ?? 0.001) };
  const a = o[2];
  return { kind: "transition", d: Number(typeof a === "number" ? a : a?.duration ?? 0), ease: easeOf(typeof a === "object" ? a?.easing : undefined) };
};
const springAt = (s, t) => {
  const dt = Math.max(0, t - s.t0), c1 = s.from - s.to, c2 = s.v0 + s.W * c1, e = Math.exp(-s.W * dt), x = s.to + (c1 + c2 * dt) * e, v = e * (c2 - s.W * (c1 + c2 * dt));
  return Math.abs(x - s.to) <= s.eps && Math.abs(v) * 16 <= s.eps ? { x: s.to, v: 0 } : { x, v };
};
const valueAt = (s, t) => (s.W ? springAt(s, t).x : s.d > 0 ? s.from + (s.to - s.from) * s.ease(Math.min(1, Math.max(0, (t - s.t0) / s.d))) : s.to);

export function shown(w, props = ["w", "opacity"], o = {}) {
  const state = new Map(), keyOf = new WeakMap(), springs = o.springs === true;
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
        const mo = motionOf(n, p), sk = `${k}#${p}`, old = state.get(sk), was = old && !fresh && drawn.has(k);
        // (A spring without O.springs: its target at once, as no motion.)
        const kind = mo.kind === "spring" && !springs ? "spring-at-once" : mo.kind;
        // ((POLISH-2Ch) New, or its motion of another kind in the frame before (that state gone, this one new): at its target.)
        if (!was || old.kind !== kind) {
          state.set(sk, { kind, from: to, to, t0: t, d: mo.kind === "transition" ? mo.d : 0, ease: mo.ease ?? EASE.linear, W: kind === "spring" ? mo.W : 0, eps: mo.eps ?? 0, v0: 0, born: was ? old.born : sim.frames });
          continue;
        }
        const s = old;
        if (kind === "transition") {
          // (A 0 ms transition: there at once, a running one ended even with its target unchanged; a new target from the
          // value sampled now over the new duration; an unchanged one goes on with its own.)
          if (!(mo.d > 0)) Object.assign(s, { from: to, to, t0: t, d: 0 });
          else if (to !== s.to) Object.assign(s, { from: valueAt(s, t), to, t0: t, d: mo.d, ease: mo.ease });
        } else if (kind === "spring") {
          // (A new target or response from the place and the speed it has now.)
          if (to !== s.to || mo.W !== s.W) { const at = springAt(s, t); Object.assign(s, { from: at.x, to, t0: t, W: mo.W, eps: mo.eps, v0: at.v }); }
        } else Object.assign(s, { from: to, to, t0: t, d: 0 });
      }
    }
    for (const sk of [...state.keys()]) if (!now.has(sk.slice(0, sk.lastIndexOf("#")))) state.delete(sk);
    drawn = now;
    fresh = false;
  };
  sim.at = (n, p) => {
    const k = keyOf.get(n), s = k == null ? null : state.get(`${k}#${p}`);
    if (!s || s.to !== opv(n, p)) return opv(n, p);
    return valueAt(s, H().clock + (s.kind === "transition" && s.d <= 1 ? 1 : 0));
  };
  sim.born = n => { const k = keyOf.get(n); if (k == null) return null; for (const p of props) { const s = state.get(`${k}#${p}`); if (s) return s.born; } return null; };
  sim.key = n => keyOf.get(n) ?? null;
  const draw0 = w.draw;
  // ((POLISH-2Cg) A frame Herdr's draw rule says doesn't draw the copy (stub.mjs drawnNow: the list it returns says drawn
  // false): nothing of it shown, so every element is new in the next frame that draws it, as after sim.away().) ((FIX-2Co,
  // REV-POLISH-2Cf's Nit 9) Unless the window is hidden (hidden true): GPUI draws no frame then at all, so it keeps every
  // element's state from the last frame drawn (vendor/gpui-pre/src/window.rs take_element_state; Frame::finish runs only in a
  // draw), and the first frame back goes on with each motion from it, a value changed meanwhile moving from where it was.)
  w.draw = () => { const out = draw0(); if (out?.drawn === false) { if (!out.hidden) fresh = true; return out; } sample(); return out; };
  return sim;
}
