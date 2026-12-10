// Bursts (part FX of the flow redesign, contract.md "Started early"; the owner, Dec 10 2026: "One comet touching all
// file, looks messy. I think we can do 2 types of animation here. like all comets come from one process. or big comet
// comes from there and it hits one file and after hitting it splits into multiple small comets and hits all other
// files. The smaller ones can have dotted trails"; decided "Bursts: fan | split", fan at first, aimed at folders with
// the tree; the reference: manim/s05_bursts.py). Plain logic, no Herdr calls: travel.js queues a burst in its comet's
// turn, plan() says what flies where and when once it's reached, smallAt() where a small comet is at a moment.
// - A burst: a picture where one process touched BURST_AT or more places (its `places` plus `skipped`).
// - Its targets: the deepest shown folder row of each place (the caller's aim(path), flow.js's rule), in the order
//   they were first touched; places on no row (own files, hidden ones) left out; no target, no burst drawn.
// - fan (the default: it says the process touched each place itself): a small comet from the process's exit to every
//   target at once, landing FAN_MS later, dotted trails behind; the comet's head flies to the newest target meanwhile
//   (its cable settles there).
// - split (one place seems to lead to the others): the head goes to the first target (its cable stays there); from
//   that row's input a small comet hops to each other target, landing SPLIT_MS later.
// - Each target's files ripple when its small comet lands (split's first target when the head reaches it).
import { U } from "./look.js";

// Shared state: the Look menu's and Settings › Map's "Bursts" (fan | split; absent: fan).
export const BURSTS_KEY = "comet.bursts", BURSTS = Object.freeze(["fan", "split"]);
export const burstsOf = v => BURSTS.includes(v) ? v : "fan";
export const BURST_AT = 5;
// ms: a fan's small comets from the exit to their rows, a split's hops (s05: 1.2 s and 1.3 s).
export const FAN_MS = 1200, SPLIT_MS = 1300;
// Design px: the dots' step along a small comet's trail (s05 even_points' 11 px), a small comet's head, how far a hop
// bulges left of the rows (s05 flight_path's reach 190).
export const DOT_STEP = 9 * U, SMALL_R = 3.6 * U, HOP_REACH = 152 * U;
// Points kept along each small comet's curve (its dots and head are read off them).
export const SAMPLES = 48;

// Whether PR's picture is a burst: its places (new ones, as travel.js takes them) plus the engine's skipped.
export function isBurst(places, skipped) {
  const n = (Array.isArray(places) ? places.length : 0) + (Number.isFinite(skipped) && skipped > 0 ? skipped : 0);
  return n >= BURST_AT;
}
export const burstMs = mode => burstsOf(mode) === "split" ? SPLIT_MS : FAN_MS;

// A cubic's point at U from A to B through C1, C2.
function cubic(a, c1, c2, b, u) {
  const v = 1 - u;
  return { x: v * v * v * a.x + 3 * v * v * u * c1.x + 3 * v * u * u * c2.x + u * u * u * b.x, y: v * v * v * a.y + 3 * v * v * u * c1.y + 3 * v * u * u * c2.y + u * u * u * b.y };
}
// A cable's curve, leaving A and entering B horizontally (flow.js's reach, real_view.py bez).
export const reach = (ax, bx) => { const span = Math.abs(bx - ax); return Math.min(Math.max(40 * U, span * 0.5), Math.max(24 * U, span * 0.9)); };
export function cableAt(a, b, u) { const d = reach(a.x, b.x); return cubic(a, { x: a.x + d, y: a.y }, { x: b.x - d, y: b.y }, b, u); }
// A hop from one row's input to another's: leaving and arriving from the left, bulging left of the rows (s05).
export function hopAt(a, b, u, r = HOP_REACH) { return cubic(a, { x: a.x - r, y: a.y }, { x: b.x - r, y: b.y }, b, u); }
// The smooth ease the reference flies with (Manim's smooth: a sigmoid, 0 -> 0, 1 -> 1).
export function ease(u) {
  const t = Math.max(0, Math.min(1, u)), s = x => 1 / (1 + Math.exp(-x)), k = 10;
  const e = (s(k * (t - 0.5)) - s(-k / 2)) / (s(k / 2) - s(-k / 2));
  return Math.max(0, Math.min(1, e));
}
// SAMPLES + 1 points along a curve with their running lengths.
function samples(at) {
  const pts = [], len = [0];
  for (let i = 0; i <= SAMPLES; i++) pts.push(at(i / SAMPLES));
  for (let i = 1; i <= SAMPLES; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, len };
}
// The point at length D along sampled points S.
function along(S, d) {
  const { pts, len } = S, end = len[len.length - 1];
  if (d <= 0) return { ...pts[0] };
  if (d >= end) return { ...pts[pts.length - 1] };
  let i = 1;
  while (len[i] < d) i++;
  const f = (d - len[i - 1]) / Math.max(1e-9, len[i] - len[i - 1]);
  return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f };
}

/** Burst B ({id, places: [{path, did, t}] oldest first, skipped}) reached at O.at (ms), drawn as O.mode (fan | split):
 * O.aim(path) -> {key, inp {x, y}} or null (the deepest shown folder row holding PATH), O.exit {x, y} (the process's
 * exit on the prism; fan's small comets leave it). Null when no place has a row. Else {id, mode, at, until, targets
 * [{key, inp, paths, t}] in first-touch order, head {key, inp} (where the head goes: fan the newest, split the first),
 * smalls [{key, from, to, start, end, S (samples)}], lands [{key, at, paths}] (each target's ripple)}. */
export function plan(b, o) {
  const mode = burstsOf(o?.mode), at = Number(o?.at) || 0, aim = typeof o?.aim === "function" ? o.aim : () => null;
  const places = Array.isArray(b?.places) ? b.places : [];
  const targets = [], byKey = new Map();
  let newest = null;
  for (const p of places) {
    const r = p && typeof p.path === "string" ? aim(p.path) : null;
    if (!r || typeof r.key !== "string" || !r.inp || !Number.isFinite(r.inp.x) || !Number.isFinite(r.inp.y)) continue;
    let t = byKey.get(r.key);
    if (!t) { t = { key: r.key, inp: { x: r.inp.x, y: r.inp.y }, paths: [], t: p.t }; byKey.set(r.key, t); targets.push(t); }
    if (!t.paths.includes(p.path)) t.paths.push(p.path);
    newest = t;
  }
  if (!targets.length) return null;
  const smalls = [], lands = [];
  let head, until;
  if (mode === "fan") {
    const exit = o?.exit && Number.isFinite(o.exit.x) && Number.isFinite(o.exit.y) ? o.exit : null;
    head = { key: newest.key, inp: newest.inp };
    until = at + FAN_MS;
    for (const t of targets) {
      if (exit) smalls.push({ key: t.key, from: { ...exit }, to: t.inp, start: at, end: at + FAN_MS, S: samples(u => cableAt(exit, t.inp, u)) });
      lands.push({ key: t.key, at: at + FAN_MS, paths: t.paths });
    }
  } else {
    const first = targets[0];
    head = { key: first.key, inp: first.inp };
    until = targets.length > 1 ? at + SPLIT_MS : at;
    lands.push({ key: first.key, at, paths: first.paths });
    for (const t of targets.slice(1)) {
      smalls.push({ key: t.key, from: first.inp, to: t.inp, start: at, end: at + SPLIT_MS, S: samples(u => hopAt(first.inp, t.inp, u)) });
      lands.push({ key: t.key, at: at + SPLIT_MS, paths: t.paths });
    }
  }
  return { id: b?.id ?? null, mode, at, until, targets, head, smalls, lands };
}

/** Small comet S at NOW: null before it leaves or once it has landed; else its head {x, y}, its eased progress u and its
 * dotted trail's dots (every DOT_STEP along its curve from where it left up to the head, oldest first). */
export function smallAt(s, now) {
  if (!s || !(now >= s.start) || now >= s.end) return null;
  const u = ease((now - s.start) / Math.max(1, s.end - s.start)), S = s.S, end = S.len[S.len.length - 1], d = u * end;
  const head = along(S, d), dots = [];
  for (let k = DOT_STEP; k < d - SMALL_R; k += DOT_STEP) dots.push(along(S, k));
  return { x: head.x, y: head.y, u, dots };
}
// Whether plan P still moves at NOW (a small comet flying), and its landings due by NOW since SINCE.
export const playing = (p, now) => Boolean(p) && now < p.until;
export const landed = (p, since, now) => p ? p.lands.filter(l => l.at > since && l.at <= now) : [];
