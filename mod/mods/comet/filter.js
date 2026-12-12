// The monitor's filters (part B2 of the comets pass; contract.md Dec 10 ~03:45): the search bar's text, the kind
// chips and the comet count, kept per space in comet.place.<id> (`find`, `kinds`, `count`: each only while it isn't the
// default), (GR1) Dead boxes, go (the touched view) or gray (the whole space, its dead boxes gray), one for every space
// (shared comet.dead, view.js DEAD), and the settings they use (box_life_s, places, rank from `comet-core settings`;
// until the engine has them, view.js DEFAULTS). It hands layout.js the visible set (view.js). (FK) No keys: a click on the
// search bar types there (Esc or Enter leaves it keeping the filter); the kind chips' menu closes with Esc.
// No element is built here: draw.js draws, main.js wires it.
import { shared, setShared } from "herdr";
import { visibleSet, pattern, KINDS, KIND_WORDS, DEFAULTS, Health, TICKS, TICK_STEPS, ticksOf, tickStep, tickWords, mostOf, pointedAt, DEAD, deadOf } from "./view.js";
import { TooSlow, Unfinished } from "./rx.js";
// ((R2F-d) Tree mode's visible set, kept from picture to picture (the same answers for what the tree reads).)
import { treeVisible } from "./treevis.js";
import { placeKey } from "./nav.js";
import { NAME } from "./draw.js";
import { U, asError, num } from "./look.js";

// The comet count's steps: 1 up to MAX_COUNT, then all (null).
export const MAX_COUNT = 20;
// (RX3) An unfinished pass goes on a little later (GO_ON_MS), GO_ON_PASSES times at most (then the pattern is refused as
// too slow: a picture whose texts the answers kept can't all hold never finishes). ((Merge 7) 50 ms, not a frame's 16: a
// pass costs about 20 ms of the UI thread in Herdr's engine, so it was busy more than half the time while one went on.)
// ((Merge 7b) 30 passes, not 64: with the ticks 50 ms apart a pass that never ends is refused after about 2 s again,
// 30 x (50 + ~20 ms), as it was at a frame's 16 ms.)
export const GO_ON_MS = 50;
export const GO_ON_PASSES = 30;
// Shared: ms of the last settings change (contract.md).
export const SETTINGS_AT = "comet.settings.at";
// Shared: the Try switches (contract.md, Dec 10 ~04:40): {arcs, wrappers, family, rest, own, sizes}, a missing key on
// (read in one place, comets.js tries: main.js hands them to visible()).
export const TRY = "comet.try";
// ((Merge 7b) How many characters the hint line has room for at width W with nothing on its right (draw.js hintLine:
// W less its padding, at NAME's 0.6 em a character, look.js fit()), and S shortened in the middle to N characters.)
export const hintChars = W => Math.floor(Math.max(40, W - 64 * U) / (NAME * 0.6));
export function middle(s, n) {
  const c = [...String(s)];
  if (c.length <= n) return c.join("");
  if (n <= 1) return "\u2026";
  const a = Math.ceil((n - 1) / 2);
  return c.slice(0, a).join("") + "\u2026" + c.slice(c.length - (n - 1 - a)).join("");
}

// (GR1) What the hint line says as Dead boxes changes.
export const DEAD_SAID = {
  gray: "Dead boxes gray: the whole space in its places, a dead or untouched box gray",
  go: "Dead boxes go: only the boxes with ticks left show, each goes when they run out",
};
// (H1) S seconds said short: 15 s, 1 min, 2.5 min.
const seconds = S => S < 60 ? `${Math.round(S * 10) / 10} s` : `${Math.round(S / 6) / 10} min`;
// ((R2F-e) The whole-space button on the tree, as T2 lays it out (tree.js: V.gray, comet.dead "gray"): every file and
// folder comet-core lists in the space's folder is a row, touched or not; off, a row shows only for its Row life after
// its last touch (shared comet.rowlife: L.rowlife). LIFE: Row life's seconds.)
export const WHOLE_TREE_SAID = {
  gray: "Whole space: every file and folder in the space's folder is in the tree, touched or not",
  go: life => `Touched only: a row shows for ${seconds(life)} (Row life) after its last touch`,
};
export function wholeTreeWords(whole, space, life) {
  return whole
    ? { text: `Whole space: every file and folder in ${space}'s folder is in the tree, touched or not \u00b7 again: only touched rows, each for ${seconds(life)} (Row life) after its last touch`, click: "touched only" }
    : { text: `Touched only: a row shows for ${seconds(life)} (Row life) after its last touch \u00b7 again: every file and folder in ${space}'s folder, touched or not`, click: "whole space" };
}

export class Filters {
  constructor(m) {
    this.m = m;
    this.find = "";
    // The last text that was a good pattern (an invalid one keeps it: the bar turns red).
    this.good = "";
    this.kinds = null;
    this.count = null;
    this.typing = false;
    this.menu = null;
    this.settings = { ...DEFAULTS };
    // (H1) The boxes' health for the space shown (view.js Health): this copy's own, started again with another space.
    this.health = new Health();
    this.last = null;
    // ((Merge 7) The picture LAST was made from.)
    this.lastPic = null;
    // (RX3) The pass going on over several ticks: {find, space, passes}, null when none; whether its timer waits.
    this.going = null;
    this.ticking = false;
  }
  // (Fix 2) The mark moved (main.js follow()): the search, the kinds, the comet count, the typing and the kinds' menu
  // back to their defaults, before restore() brings the new space's own back (restore() only sets what its place
  // keeps). The settings stay: they're comet-core's, the same in every space; (GR1) so does Dead boxes (comet.dead).
  reset() {
    this.find = "";
    this.good = "";
    this.kinds = null;
    this.count = null;
    this.typing = false;
    this.menu = null;
    this.last = null;
    this.lastPic = null;
    // (H1) A space shown again starts from its picture.
    this.health = new Health();
    // ((Merge 6) A pass going on for the space before goes with it: no picture is laid out till the new space's first,
    // and a stale one would ask for a timer at every refresh meanwhile. A timer already asked for keeps its slot
    // (ticking): it finds nothing going, or the new space's own pass.)
    this.going = null;
  }
  restore() {
    const p = this.m.space ? shared(placeKey(this.m.space.id)) : null;
    if (!p || typeof p !== "object") return;
    if (typeof p.find === "string") { this.find = p.find; if (pattern(p.find).ok) this.good = p.find; }
    if (Array.isArray(p.kinds)) { const k = KINDS.filter(x => p.kinds.includes(x)); this.kinds = k.length && k.length < KINDS.length ? k : null; }
    if (Number.isInteger(p.count) && p.count >= 1) this.count = Math.min(p.count, MAX_COUNT);
  }
  // What comet.place keeps of them: only what isn't the default.
  place() {
    return { ...(this.good && pattern(this.good).ok ? { find: this.good } : {}), ...(this.kinds ? { kinds: [...this.kinds] } : {}),
      ...(this.count !== null ? { count: this.count } : {}) };
  }
  // (GR1) Dead boxes now (shared comet.dead): "go" or "gray"; WHOLE: gray, the whole space laid out.
  dead() { return deadOf(shared(DEAD)); }
  get whole() { return this.dead() === "gray"; }
  bad() { return !pattern(this.find).ok; }
  // The settings the filters use, from a `settings` answer (what it doesn't carry: the defaults).
  took(answer) {
    const a = answer ?? {}, s = { ...DEFAULTS };
    if (a.box_life_s === null || (Number.isFinite(a.box_life_s) && a.box_life_s >= 10 && a.box_life_s <= 3600)) s.box_life_s = a.box_life_s;
    if (a.places === "fixed" || a.places === "packed") s.places = a.places;
    if (a.rank === "busiest" || a.rank === "recent") s.rank = a.rank;
    if (a.trail_style === "lines" || a.trail_style === "dots") s.trail_style = a.trail_style;
    if (typeof a.grid_motion === "boolean") s.grid_motion = a.grid_motion;
    this.settings = s;
  }
  // (main.js readSettings reads `comet-core settings`, as the copy first asks for a picture and again when shared
  // comet.settings.at changes, and hands the answer to took().)
  // The visible set for PIC at NOW (view.js), the picked circle always in it; T the Try switches (comets.js tries: none
  // narrows the set since own files are tree rows, M8).
  // (RX2) One pass of the search over the picture's texts, within rx.js's budget: a pattern past it is refused as too
  // slow for these command lines (rx.js keeps that: the bar red, the reason on the hint line, never kept in
  // comet.place), and the pass made again with the pattern the last visible set was made with (none once that set
  // has gone, as after a moved mark), else with no search.
  // (RX3) Only a text past the budget alone refuses the pattern: a pass past it after other texts is unfinished, the
  // map keeping the set it had (none drawn yet: no search meanwhile) and the pass going on a frame later (goOn()), the
  // answers so far kept. A good pattern another copy refused since (rx.js keeps refusals for every copy) is refused
  // here too.
  // ((Merge 7) TICK: tick() going on with the pass. Any other call while a pass goes on on this picture (a pane's size
  // events lay it out two or three times as it opens; a key; a picture's own layout came first) reuses the pass made
  // before it: no budget spent, the set the map keeps made again from this picture with the filters as they are now.
  // So the pass goes on only with a new picture or a tick, one budget each.)
  visible(pic, now, T, tick = false) {
    const sel = this.m.sel, pick = typeof sel === "string" && sel.startsWith("circle:") ? sel.slice(7) : null;
    // ((L2) Tree mode draws no comet count (the lead, Dec 11: videos 21-28 and 35 show only Row life and the 🧹 at the
    // bottom left): every comet shows there, a count kept from boxes mode left for boxes.)
    const count = this.m.treeOn?.() ? null : this.count;
    // ((R2F-d) The tree's visible set: treevis.js's, from what changed since the picture before. ((M6b) The tree is the
    // only map since B2-X: view.js's visibleSet, afresh, was the boxes'.)
    const set = (find, ids) => treeVisible(pic, { now, find, ids, kinds: this.kinds, count, rank: this.settings.rank, pick,
      whole: this.whole, ticks: this.ticks(), places: this.settings.places, track: this.m.tracked?.()?.terminal ?? null,
      health: this.health, point: this.m.pointed?.() ?? null });
    const g0 = this.going;
    if (!tick && g0 && g0.find === this.good && g0.space === (this.m.space?.id ?? null) && this.lastPic === pic && pattern(this.good).ok) return this.kept(pic, set);
    for (;;) {
      const p = pattern(this.good);
      if (this.good && !p.ok) { this.good = this.fallback(); continue; }
      p.re?.pass();
      try {
        this.last = set(this.good);
        this.lastPic = pic;
        this.drawn = { set: this.last, find: this.good };
        this.going = null;
        return this.last;
      } catch (err) {
        if (err instanceof Unfinished && this.good) {
          const space = this.m.space?.id ?? null, g = this.going, passes = g && g.find === this.good && g.space === space ? g.passes + 1 : 1;
          if (passes > GO_ON_PASSES) { p.re.refuse(); this.good = this.fallback(); continue; }
          this.going = { find: this.good, space, passes };
          // ((Merge 7, review 6) A tick finding this pass still unfinished on the same picture keeps the set as it is: it
          // was made from this picture, and nothing is laid out with it till the pass is done.)
          if (tick && passes > 1 && this.lastPic === pic) return this.last;
          return this.kept(pic, set);
        }
        if (!(err instanceof TooSlow) || !this.good) throw asError(err);
        this.good = this.fallback();
      }
    }
  }
  // (H2) Whether the last set holds a box at 0 ticks (view.js held) that POINT (main.js pointed()) no longer names: the
  // next layout leaves it out.
  letGo(point) {
    const held = this.last?.held;
    if (!held?.size) return false;
    const names = pointedAt(this.lastPic, point);
    return !names || [...held].some(p => !names(p));
  }
  // ((Merge 6, review 5) The set the map keeps while a pass goes on, made from PIC, the processes the drawn set's pattern
  // matched standing in for the search (none drawn: no search), so a new alert, the pick, the touched view and its
  // fades are this picture's; new processes wait for the pass. SET makes a set with the filters.)
  kept(pic, set) {
    const d = this.drawn?.set === this.last ? this.drawn : null;
    this.last = d?.find && d.set?.found ? set("", d.set.found) : set("");
    this.lastPic = pic;
    this.drawn = { set: this.last, find: d?.find && d.set?.found ? d.find : "" };
    return this.last;
  }
  // The pattern to fall back on: the last visible set's, while that set is still the one drawn (none once it has gone).
  fallback() {
    const d = this.drawn;
    return d && d.set === this.last && d.find !== this.good && pattern(d.find).ok ? d.find : "";
  }
  // (RX3) An unfinished pass: one timer at a time, GO_ON_MS later (main.js refresh() asks after every refresh).
  goOn(cx) {
    if (!this.going || this.ticking || this.m.closed) return;
    cx.timer.after(GO_ON_MS, cx => this.tick(cx));
    // ((Merge 6, review 5) Once the timer is asked for: a call that throws leaves the next refresh asking again.)
    this.ticking = true;
  }
  // The pass goes on (no shared state written): not while the monitor is off screen (a picture or coming back goes
  // on), nor once it's closed.
  // ((Merge 6, review 5) The pass alone: still unfinished, nothing is laid out or drawn again (the map's set is this
  // picture's already) and it goes on a frame later; done or refused, the map is laid out with its set and every part
  // drawn again. (RX3's "pattern or mark changed" guard dropped: visible() runs the pattern there is now, and a moved
  // mark leaves nothing going, reset().)
  tick(cx) {
    this.ticking = false;
    const g = this.going, m = this.m;
    if (!g || m.closed || !m.pic) return;
    if (m.offScreen()) return;
    // ((F3, review 7) A gesture going on (a drag, a wheel, the Inspector's edge): the pass waits for its end, these waits
    // not counted among its GO_ON_PASSES, so its end never lays the map out between two steps of the view.)
    // ((S2A, B2-Y's finding) A scroll of the list is a gesture too (main.js gesture()): the pass waits for it to settle.)
    if (m.gesture?.() ?? m.canvas?.busy?.()) { this.goOn(cx); return; }
    // ((S2A) A picture being taken in stages: the pass goes on once it's drawn, not in between (it would begin them again).)
    if (m.staging) { this.goOn(cx); return; }
    const V = this.visible(m.pic, m.now(), m.T, true);
    if (this.going && this.going.find === g.find) { this.goOn(cx); return; }
    // ((FW1) The pass's set may show other comets: follow takes the first of them at once when it does.)
    m.canvas?.reaim?.();
    // ((FIX, item 6) Laid out with its set in stages when the latest layout was heavy, as a timer's relayout (main.js
    // relaySoon); a click or a key stays at once.)
    m.relaySoon(cx, { top: true, map: true, insp: true, hint: true }, V);
  }
  // A change: laid out again, kept, and said. (While typing it's kept as the bar is left: each write of shared state
  // redraws every mod.)
  changed(words, cx) {
    const m = this.m;
    // ((FW1) Which comets show may change: follow takes the first of them at once when they do.)
    m.canvas?.reaim?.();
    m.relayout();
    m.refresh({ top: true, map: true, insp: true, hint: true }, cx);
    if (words) m.say(words, cx);
    if (!this.typing) m.nav.save();
  }
  // ---- the whole-space button: (GR1) Dead boxes go or gray, every space's (comet.dead).
  toggleWhole(cx) { this.setDead(this.whole ? "go" : "gray", cx); }
  // (GR1) Dead boxes set to V (Settings › Map and the Look menu write comet.dead themselves; every copy lays its map out
  // again as its render sees the change, main.js): written only on a change; this copy lays its map out now (the key its
  // render watches taken as it is, so it doesn't do it twice), and says it.
  setDead(v, cx) {
    const to = deadOf(v);
    if (to === this.dead()) return;
    setShared(DEAD, to);
    this.m.deadKey = JSON.stringify(shared(DEAD) ?? null);
    this.changed(this.m.L?.mode === "tree" ? this.wholeTreeSaid(to) : DEAD_SAID[to], cx);
    this.m.lookPart?.set_props?.({ key: this.m.pk });
  }
  // ((R2F-e) The tree's words for the whole-space button: its hint (WHOLE_TREE_SAID, wholeTreeWords) and a click's.)
  treeLife() { const s = Number(this.m.L?.rowlife); return Number.isFinite(s) && s > 0 ? s : 10; }
  wholeTreeSaid(to) { return to === "gray" ? WHOLE_TREE_SAID.gray : WHOLE_TREE_SAID.go(this.treeLife()); }
  wholeTreeHint(space) { return wholeTreeWords(this.whole, space, this.treeLife()); }
  // ---- { }: fewer or more comets (1 up to MAX_COUNT, then all).
  // The comets drawn now (not the dim ones where they came from).
  shownCount() { return (this.m.L?.circles ?? []).filter(c => !c.dim).length; }
  fewer(cx) {
    if (this.count === 1) { this.m.say("1 comet: the fewest", cx); return; }
    // (From all: one fewer than are drawn, so the first { shows a change.)
    this.count = this.count === null ? Math.min(MAX_COUNT, Math.max(1, this.shownCount() - 1)) : Math.max(1, this.count - 1);
    this.changed(`${this.count} ${this.count === 1 ? "comet" : "comets"} at most`, cx);
  }
  more(cx) {
    if (this.count === null) { this.m.say("Every comet shows: the most", cx); return; }
    this.count = this.count >= MAX_COUNT ? null : this.count + 1;
    this.changed(this.count === null ? "Every comet shows" : `${this.count} comets at most`, cx);
  }
  // ---- f and the search bar.
  focus(cx) { this.typing = true; this.m.refresh({ top: true, hint: true }, cx); }
  setText(t, cx) {
    this.find = t;
    const ok = pattern(t).ok;
    if (ok) this.good = t;
    // (An invalid pattern turns the bar red and keeps the last good filter.)
    if (ok) this.changed(null, cx); else this.m.refresh({ top: true, hint: true }, cx);
  }
  // ((CUR) The search field's ✕: the search emptied, every process shown again (typing goes on if it was).)
  clear(cx) { if (this.find) this.setText("", cx); }
  // A key while typing: true when the bar took it.
  typeKey(e, cx) {
    if (!this.typing) return false;
    const k = e?.key, ch = e?.key_char;
    // (Esc or Enter leaves the bar keeping the filter, kept in comet.place now.)
    if (k === "escape" || k === "enter") { this.typing = false; this.m.nav.save(); this.m.refresh({ top: true, hint: true }, cx); return true; }
    if (k === "backspace") { this.setText(this.find.slice(0, -1), cx); return true; }
    if (typeof ch === "string" && ch.length === 1 && !/[\x00-\x1f\x7f]/.test(ch)) { this.setText(this.find + ch, cx); return true; }
    return true;
  }

  // ---- the kind chips: a click shows that kind alone, a second click all; ⌘-click adds or removes it.
  chip(kind, add, cx) {
    if (!KINDS.includes(kind)) return;
    const now = this.kinds ?? [...KINDS];
    let next;
    if (add) next = now.includes(kind) ? now.filter(k => k !== kind) : KINDS.filter(k => now.includes(k) || k === kind);
    else next = this.kinds && this.kinds.length === 1 && this.kinds[0] === kind ? null : [kind];
    this.kinds = next && next.length && next.length < KINDS.length ? next : null;
    const words = this.kinds ? `Only ${this.kinds.map(k => KIND_WORDS[k]).join(", ")}` : "Every kind: read, written, new and deleted";
    this.changed(words, cx);
  }
  shows(kind) { return !this.kinds || this.kinds.includes(kind); }
  // ---- what the top bar draws of them (draw.js filterEls), and the hint line's words for their parts.
  // (RX3) The match count waits while a pass goes on.
  bar() { return { find: this.find, bad: this.bad(), typing: this.typing, matches: this.going ? null : this.last?.matches ?? null, kinds: this.kinds, whole: this.whole }; }
  // (RX3) The hint line's words while a pass goes on.
  goingWords() { return `Still searching the command lines for ${this.good}\u2026`; }
  // ---- (H1) The tick slider (draw.js lifeEl, beside the comet count): how fast boxes' ticks run out, shared comet.ticks'
  // tick_s (view.js TICK_STEPS; written only when it changes, as comet.try). ( slower (toward stopped), ) faster (toward
  // 0.25 s), a click on a notch that step. Every copy lays its map out again (main.js render watches comet.ticks).
  ticks() { return ticksOf(shared(TICKS)); }
  slower(cx) { this.moveTick(1, cx); }
  faster(cx) { this.moveTick(-1, cx); }
  moveTick(dir, cx) {
    const v = tickStep(this.ticks().tick_s, dir);
    if (v === undefined) { this.m.say(dir > 0 ? "The ticks are stopped: no box dies" : `A tick every ${tickWords(TICK_STEPS[0])}: the fastest`, cx); return; }
    this.setTick(v, cx);
  }
  setTick(v, cx) {
    const t = shared(TICKS), now = t && typeof t === "object" ? t : {};
    if (!(v === null || TICK_STEPS.includes(v)) || v === this.ticks().tick_s) return;
    setShared(TICKS, { ...now, tick_s: v });
    this.m.relayout();
    this.m.refresh({ map: true, insp: true, hint: true }, cx);
    this.m.say(v === null ? "The ticks are stopped: no box dies" : `A tick every ${tickWords(v)}: a box nothing touches dies when its ticks run out`, cx);
  }
  typingWords() {
    const p = pattern(this.find);
    // ((Merge 7) Where the hint line has room for little, what the map shows comes right after the pattern, the reason
    // left out. (Merge 7b) A pattern too long for the line is shortened in the middle, so the words about the map stay
    // whole: they come first, the pattern has what's left (the ellipsis at least), and a long last good one is shortened
    // too when the line still has no room for it. When even that leaves no room for them (under ~480 px), the words stay
    // as they are and the line cuts their end, as before. (U1b) The reason only when the words about the map stay whole
    // with it, the pattern and the last good one down to their ellipses at the least: decided by fit, not by
    // FILTER_NARROW (from 900 px to ~1,170 its long words had left no room, and the line cut the map's words).)
    if (p.slow) {
      const n = s => [...s].length, room = hintChars(this.m.winW), reason = `${p.error} \u00b7 `;
      const said = (P, G, why) => `Too slow: ${P} \u00b7 ${why}${this.good ? `the map keeps the last good one (${G})` : "the map shows every process"}`;
      const least = why => n(said("", "", why)) + 1 + (this.good ? 1 : 0);
      const why = least(reason) <= room ? reason : "", words = (P, G) => said(P, G, why);
      const rest = n(words("", "")), all = words(this.find, this.good);
      if (n(all) <= room || rest + 1 + (this.good ? 1 : 0) > room) return all;
      const P = middle(this.find, Math.max(1, room - rest - n(this.good)));
      return words(P, middle(this.good, room - rest - n(P)));
    }
    if (this.bad()) return `Not a pattern yet: ${this.find} \u00b7 ${pattern(this.find).error} \u00b7 the map keeps the last good one${this.good ? ` (${this.good})` : ""}`;
    if (this.going) return `${this.goingWords()} \u00b7 esc or \u23ce leaves the bar, the search kept`;
    const n = this.last?.matches;
    return `Searching names and command lines (no capital: any case)${this.find && n != null ? `: ${n} ${n === 1 ? "process matches" : "processes match"}` : ""} \u00b7 esc or \u23ce leaves the bar, the search kept`;
  }
  hint(it, space) {
    const what = { read: "files read", write: "files written", new: "new files", gone: "deleted files" };
    switch (it.kind) {
      // ((Merge 5) A kept search drawn as its magnifier in a pane: its text first, then how many match (a narrow pane's hint
      // line has room for little else).)
      case "find": return this.typing || this.bad() ? { text: this.typingWords() }
        // ((Merge 6) Its count waits while a pass goes on, as the bar's does: the map's set is still the one before.)
        : it.kept ? { text: `Search: ${this.good}${this.going ? " \u00b7 still searching\u2026" : this.last?.matches != null ? ` \u00b7 ${this.last.matches} ${this.last.matches === 1 ? "process matches" : "processes match"}` : ""} \u00b7 a click opens it`}
        : { text: `Search ${space}'s processes: a pattern over each one's name and command line, no capital for any case${this.good ? ` \u00b7 now: ${this.good}` : ""}`, click: "type in it" };
      // ((CUR) The search field's ✕.)
      case "findClear": return { text: `Clear the search${this.good ? ` (${this.good})` : ""}: every process shows again`, click: "clear it" };
      case "kind": case "kindRow": {
        const alone = this.kinds?.length === 1 && this.kinds[0] === it.what;
        // ((MOTION, item 5) The platform's own spelling of the key the click takes (chips.js: platform or control): \u2318 on
        // macOS, Ctrl elsewhere, as canvas.js hint writes it.)
        const key = this.m?.platform === "macos" ? "\u2318" : "Ctrl";
        // ((P1) The tree's words: rows and processes, not boxes and trails.)
        // ((SHOW-M, show-contract.md §4.1) The 👁 chip counts library rows as reads: how many of them are, said. ((SHOW-M2, the
        // review's finding 2) Counted where the chip counts its reads (tabs.js LiveCounts: the live entries, those in a folded
        // busy folder too), not the tree's rows (a fold has none).)
        const libN = it.what === "read" && this.m?.treeOn?.() ? Math.max(0, Number(this.m?.counts?.()?.lib) || 0) : 0;
        const libs = libN > 0 ? ` \u00b7 ${num(libN)} of them library reads` : "";
        return { text: this.m?.treeOn?.() ? `Only ${what[it.what]}${libs}: their rows in the tree and the processes that did it \u00b7 ${key}-click adds or removes it`
          : `Only ${what[it.what]}: their boxes, the trails through them and the processes that did it \u00b7 ${key}-click adds or removes it`,
          click: alone ? "show every kind" : `${what[it.what]} only` };
      }
      // ((GR1) Dead boxes, go or gray: every space's, as Settings › Map and the Look menu set it; no key.)
      // ((CUR) On the tree map, rows.)
      case "whole": if (this.m.L?.mode === "tree") return this.wholeTreeHint(space);
        return this.whole
        ? { text: `Dead boxes: gray \u00b7 the whole space in its places: a box with ticks left in its color, a dead or untouched one gray \u00b7 again: dead boxes go`, click: "dead boxes go" }
        : { text: `Dead boxes: go \u00b7 a box lives on ticks, fed by each touch, and goes when they run out (the slider sets the clock) \u00b7 again: the whole space, dead boxes gray`, click: "dead boxes gray" };
      // (H1) The tick slider: its words here only (it has none).
      case "life": {
        // ((CUR) On the tree map, rows.)
        const T = this.ticks(), v = it.part === "notch" ? it.what : T.tick_s, here = v === T.tick_s, box = this.m.L?.mode === "tree" ? "row" : "box", boxes = box === "row" ? "rows" : "boxes";
        const what = v === null ? `stopped, no ${box} dies` : `a tick every ${tickWords(v)}, a new ${box} lives ${seconds(T.start * v)}`;
        return { text: `How fast ${boxes} die (the slider's notches) \u00b7 ${here ? "now" : "this step"}: ${what} \u00b7 ticks: ${T.start} new, +${T.feed} a touch, ${mostOf(T)} at most`,
          click: it.part === "notch" && !here ? (v === null ? "stop the ticks" : `a tick every ${tickWords(v)}`) : null };
      }
      case "count": {
        const by = this.settings.rank === "recent" ? "the most recently active" : "the busiest over the last 10 s";
        return { text: `How many comets show: ${this.count === null ? "all" : this.count}, ${by} (the settings window picks) \u00b7 the picked one and those with an alert always \u00b7 \u2039 fewer, \u203a more`,
          click: it.part === "fewerComets" ? "fewer" : it.part === "moreComets" ? "more" : null };
      }
    }
    return null;
  }
  // ---- The chips as a small menu (a click: that kind alone; Esc closes it). ((FK) No key opens it now.)
  // (One menu at a time: the mark's list or "Dock where?" closes as this one opens.)
  openMenu(cx) { this.m.closeMenu(cx); this.menu = {}; this.m.refresh({ top: true, hint: true }, cx); }
  menuKey(e, cx) {
    if (!this.menu) return false;
    if (e?.key !== "escape") return false;
    this.menu = null; this.m.refresh({ top: true, hint: true }, cx);
    return true;
  }
}
