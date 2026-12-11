// (Part R2F-e's probe) Herdr's own "herdr" module for the mod's copied files (run.sh points their imports here), with
// shared, settings and window counted; in MODE "cached" each answers from what prime() saw (taken in init, outside the
// render), so a render asks Herdr nothing for them. MODE "real" asks Herdr every time, as the mod does.
import * as Hd from "herdr";
import { MODE } from "./case.js";
export * from "herdr";
export const counts = { shared: 0, settings: 0, window: 0 };
const kept = new Map();
let set, win, priming = false;
const cached = () => MODE === "cached" && !priming;
export function shared(k) {
  counts.shared++;
  if (cached() && kept.has(k)) return kept.get(k);
  const v = Hd.shared(k);
  if (priming) kept.set(k, v);
  return v;
}
export function settings() {
  counts.settings++;
  if (cached() && set !== undefined) return set;
  const v = Hd.settings();
  if (priming) set = v;
  return v;
}
export function window() {
  counts.window++;
  if (cached() && win !== undefined) return win;
  const v = Hd.window();
  if (priming) win = v;
  return v;
}
// BUILD run once with every read kept (for MODE "cached").
export function prime(build) { priming = true; try { build(); } finally { priming = false; } }
