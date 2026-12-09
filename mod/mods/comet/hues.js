// A color per process (the owner, Dec 10 2026: "each process should be it's own color"): each circle takes a
// hue of look.js's PALETTE for its whole life, used for its fill or ring, its name and its trail. Kept in the
// monitor while it's open (each copy its own), not in shared state. Plain math: no Herdr calls.
// - a new circle takes the hue a circle of the same program name had last, if that hue is free, else the
//   first free hue;
// - a circle keeps its hue for its whole life (an exec keeps the circle, so it keeps the hue; a fold of one
//   name is one circle, one hue);
// - a hue is freed when its circle goes (off the map: ended over KEEP_MS ago, or gone from the picture);
// - with more circles than hues, the hue freed longest ago is used again.
// Outsiders take none: they stay gray rings (procColor).
import { PALETTE, GRAY, DIM, KEEP_MS } from "./look.js";

export class Hues {
  constructor(palette = PALETTE) {
    this.palette = palette;
    this.of = new Map();                         // a circle's id → its hue (an index into the palette)
    this.byName = new Map();                     // a program's name → the hue its circle had last
    this.users = palette.map(() => 0);           // how many circles have each hue now
    this.freed = palette.map(() => -Infinity);   // when each hue was last freed (an order, not a time)
    this.clock = 0;
  }
  copy() {
    const h = new Hues(this.palette);
    h.of = new Map(this.of); h.byName = new Map(this.byName); h.users = [...this.users]; h.freed = [...this.freed]; h.clock = this.clock;
    return h;
  }
  // Picture PIC's circles at NOW: the ones gone free their hues, then each one on the map keeps its hue or
  // takes one, in the engine's order. Every process on the map gets `hue` (its color).
  take(pic, now) {
    const live = new Set();
    // (A circle: a process that touched a file, `at`, still on the map.)
    for (const pr of pic?.procs ?? []) if (!pr.outside && pr.at && (pr.running || (pr.ended != null && now - pr.ended < KEEP_MS))) live.add(pr.id);
    for (const [id, h] of this.of) {
      if (live.has(id)) continue;
      this.of.delete(id);
      if (--this.users[h] === 0) this.freed[h] = ++this.clock;
    }
    for (const pr of pic?.procs ?? []) {
      if (!live.has(pr.id)) { delete pr.hue; continue; }
      let h = this.of.get(pr.id);
      if (h == null) { h = this.pick(pr.name); this.of.set(pr.id, h); this.users[h]++; }
      this.byName.set(pr.name, h);
      pr.hue = this.palette[h];
    }
  }
  pick(name) {
    const was = this.byName.get(name);
    if (was != null && this.users[was] === 0) return was;
    const free = this.users.indexOf(0);
    if (free >= 0) return free;
    // More circles than hues: of the hues with the fewest circles on them, the one freed longest ago (never
    // freed counts as longest), then the palette's order. (So a second circle on a hue only once every hue has one.)
    let best = 0;
    for (let h = 1; h < this.palette.length; h++)
      if (this.users[h] < this.users[best] || (this.users[h] === this.users[best] && this.freed[h] < this.freed[best])) best = h;
    return best;
  }
}
// A process's color: its hue; from outside the space gray; one off the map (ended, in the Inspector's lists) dim.
export const procColor = pr => pr?.outside ? GRAY : pr?.hue ?? DIM;
