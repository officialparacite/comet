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
import { rests, agentShells, wrappers, tries } from "./comets.js";
// ((SHOW-M) The wrapper rule.)
import { wrapperOf, shellOf, byIdOf } from "./comets.js";

// (LAG) How many programs' names keep the hue their circle had last.
export const NAMES_KEPT = 256;
export class Hues {
  constructor(palette = PALETTE) {
    this.palette = palette;
    this.of = new Map();                         // a circle's id → its hue (an index into the palette)
    this.byName = new Map();                     // a program's name → the hue its circle had last
    this.users = palette.map(() => 0);           // how many circles have each hue now
    this.freed = palette.map(() => -Infinity);   // when each hue was last freed (an order, not a time)
    this.last = new Map();                       // a circle gone → the hue it had (while no other circle took it)
    this.clock = 0;
  }
  copy() {
    const h = new Hues(this.palette);
    h.of = new Map(this.of); h.byName = new Map(this.byName); h.users = [...this.users]; h.freed = [...this.freed]; h.clock = this.clock;
    h.last = new Map(this.last);
    // ((SHOW-M) Settings › Show › Wrappers as the monitor last read it (main.js render).)
    h.wrappersOn = this.wrappersOn;
    return h;
  }
  // Picture PIC's circles at NOW: the ones gone free their hues, then each one on the map keeps its hue or
  // takes one, in the engine's order. Every process on the map gets `hue` (its color).
  take(pic, now, T = tries(null), wrappersOn = this.wrappersOn === true) {
    const live = new Set();
    // (A circle: a process that touched a file, `at`, still on the map.)
    // ((SHOW-M, show-contract.md §4.4) With Shells and idle terminals on (the picture's own show.shells) no shell is skipped:
    // each `shell: true` entry running has its hue, an idle one's too.)
    const showShells = pic?.show?.shells === true, shells = showShells ? new Set() : agentShells(pic?.procs);
    for (const pr of pic?.procs ?? []) if (!pr.outside && pr.at && !shells.has(pr.id) && (pr.running || (pr.ended != null && now - pr.ended < KEEP_MS))) live.add(pr.id);
    if (showShells) for (const pr of pic?.procs ?? []) if (pr.shell === true && !pr.outside && pr.running) live.add(pr.id);
    // ((SHOW-M, §4.5) With Settings › Show › Wrappers on (WRAPPERSON: shared comet.show.wrappers, the monitor's this.wrappersOn
    // unless given) each running wrapper (no
    // `at`, no files, not an agent, not a terminal's shell: those are Shells') has its hue.)
    if (wrappersOn) { const byId = byIdOf(pic?.procs); for (const pr of pic?.procs ?? []) if (pr.running && !pr.outside && wrapperOf(pr, { shells: showShells, wrappers: false }, byId) && !shellOf(pr)) live.add(pr.id); }
    // (And the agents and shells resting in the strip, which may have touched nothing themselves: comets.js rests.)
    if (T.rest) for (const id of rests(pic, now).keys()) live.add(id);
    // (The wrappers switch off: node, bun and sh get comets, so hues.)
    if (!T.wrappers) for (const id of wrappers(pic).keys()) live.add(id);
    for (const [id, h] of this.of) {
      if (live.has(id)) continue;
      this.of.delete(id);
      this.last.set(id, h);
      if (--this.users[h] === 0) this.freed[h] = ++this.clock;
    }
    for (const pr of pic?.procs ?? []) {
      if (!live.has(pr.id)) continue;
      let h = this.of.get(pr.id);
      if (h == null) {
        h = this.pick(pr.name); this.of.set(pr.id, h); this.users[h]++;
        // (The ones gone with this hue can't show it any more: it's this circle's now.)
        for (const [id, x] of this.last) if (x === h) this.last.delete(id);
      }
      // (LAG: the newest NAMES_KEPT names, so a long session's one-off names (a build's scripts, test binaries) don't pile up.)
      this.byName.delete(pr.name);
      this.byName.set(pr.name, h);
      if (this.byName.size > NAMES_KEPT) this.byName.delete(this.byName.keys().next().value);
    }
    // Every process's color now: a circle's its hue; one gone the hue it had while no other circle has taken it
    // (its boxes keep its color as they fade), else none.
    for (const pr of pic?.procs ?? []) {
      const h = this.of.get(pr.id) ?? this.last.get(pr.id);
      if (h != null && (live.has(pr.id) || this.users[h] === 0)) pr.hue = this.palette[h]; else delete pr.hue;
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
// A process's color: its hue; from outside the space gray; one without a hue (gone, its hue taken) dim.
export const procColor = pr => pr?.outside ? GRAY : pr?.hue ?? DIM;
// The color of the process that touched E last (its `who` row with the newest time; BY_ID the picture's
// processes by id): a box takes it (look.js touchColor). Null when none is known.
export function lastBy(e, byId) {
  let best = null;
  for (const w of e?.who ?? []) if (Array.isArray(w) && (!best || (Number(w[3]) || 0) > (Number(best[3]) || 0))) best = w;
  const pr = best ? byId.get(best[0]) : null;
  return pr ? procColor(pr) : null;
}
