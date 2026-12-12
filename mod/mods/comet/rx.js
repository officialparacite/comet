// The search bar's matcher (the comets pass, parts RX and RX2): the owner's pattern in JS's regex syntax, matched
// with a bounded amount of work, so no pattern can freeze Herdr. JS's RegExp backtracks: `(\S+\s*)+X` took 112 ms
// on 18 characters in Herdr's engine and about four times as long for each two more, and the search runs outside
// render, where Herdr has no time limit. Here the pattern is parsed, built into a Thompson NFA (MAX_STATES at most,
// counted before anything is built), and the text stepped through once by a lazy DFA on top of it, as RE2 does: each
// step from one set of NFA states to the next, per character, worked out once and kept (no backtracking, no
// captures: the bar only asks "does it match").
// - Supported, with JS's meaning (no flags but i; no u, no m): literals; `.` (not a line break); classes `[...]`
//   with ranges, negation and escapes; \d \D \w \W \s \S; \t \n \r \f \v \0 \xHH \uHHHH and a \ before any other
//   sign; ^ and $ (the whole text); \b \B; ( ), (?: ) and (?<name> ); |; * + ? {m} {m,} {m,n} and their lazy forms
//   (the same yes or no). A { or } that isn't a count is itself, as in JS.
// - Refused, in a few plain words the hint bar shows while the bar is red: backreferences, lookarounds, a count
//   over MAX_REPEAT, a pattern over MAX_LENGTH characters, one too big once its counts are spelled out, and any
//   other syntax (an escape or a (? it doesn't know, and JS's own syntax errors). And one that takes too long on
//   the command lines it's matched against: a pass over a picture's texts (one visible set) may cost BUDGET units
//   of work at most (a step through the DFA 1, an NFA state visited while working out a new step VISIT); past it
//   the pass stops at once. (RX3) Past it on one text alone (the pass's first to cost anything), the pattern is
//   refused from then on (TooSlow; search() says so); past it with texts answered before it, the pass is only
//   unfinished (Unfinished): those answers are kept, and the next pass (filter.js, a frame later) goes on from there.
// - Smart case: any case unless the pattern has a capital written as itself (not in an escape; non-ASCII ones
//   count: `\S+test` any case, `Ünit` exactly). Any case compares characters as JS's i flag does (each as its
//   capital, a non-ASCII one never as an ASCII one); a class holds a character when one of its members has the
//   same capital: the character, its capital, that capital's lowercase when it's the same letter, or one of the
//   few odd ones (OTHERS).
// - Each text's answer is kept while the pattern stays (CACHE_CHARS characters of them, the oldest dropped), so a new
//   picture only matches new processes; and so are the DFA's steps (DFA_STATES and FAR_STEPS at most, all dropped
//   when full).
//   Plain math: no Herdr calls, node runs it as it is.
import { keep } from "./build.js";

export const MAX_LENGTH = 200;
export const MAX_REPEAT = 100;
// The NFA's states, once counts are spelled out (`(a{100}){100}` would be 10,000): a count of 100 on one piece
// (`\w{1,100}` is 199 states) with room for a few more pieces. Each new step of the DFA visits up to this many.
export const MAX_STATES = 256;
// The answers kept per matcher, counted in the texts' characters (about 1 MB: QuickJS keeps an ASCII text a byte a
// character).
export const CACHE_CHARS = 1000000;
// ((Merge 6, review 5) And CACHE_ENTRIES answers at most: many short texts would make a Map of hundreds of thousands.)
export const CACHE_ENTRIES = 20000;
// ((Merge 6, review 5) The branches' needed letters are looked for natively, outside the budget: for EITHER_MAX
// branches at most (more: the text is stepped through, and that's counted).)
export const EITHER_MAX = 8;
// The lazy DFA's cache per pattern: its states (each with a step for every ASCII character) and its steps on
// other characters. Full: all dropped, the walk going on from where it is.
export const DFA_STATES = 1024;
export const FAR_STEPS = 16384;
// The work of one pass over the texts (Matcher.pass() starts it), in steps through the DFA; an NFA state visited
// while working out a new step costs VISIT of them (Herdr's engine, QuickJS, on a busy Mac: 0.29 us a step, 1.1 us
// a visit), so a pass costs at most about 50 ms there (about 22 on a quiet Mac). The rustc scene's longest lines
// take the bar's usual patterns under 5,000.
export const VISIT = 4;
export const BUDGET = 170000;
export const TOO_SLOW = "it takes too long on these command lines: comet's search stopped it";

// A refusal: its message is what the hint bar says.
class Refused extends Error {}
const no = why => { throw new Refused(why); };
// A pass past its budget on one text alone: the pattern refused as too slow (filter.js visible() catches it and keeps
// the last good one).
export class TooSlow extends Refused {}
// (RX3) A pass past its budget after answering other texts: not a refusal, only unfinished (filter.js goes on).
export class Unfinished extends Error {}

// ---- characters: code units (as JS without the u flag), ranges [lo, hi] sorted.
const DIGIT = [[48, 57]];
const WORD = [[48, 57], [65, 90], [95, 95], [97, 122]];
const SPACE = [[9, 13], [32, 32], [160, 160], [5760, 5760], [8192, 8202], [8232, 8233], [8239, 8239], [8287, 8287], [12288, 12288], [65279, 65279]];
const BREAKS = [[10, 10], [13, 13], [8232, 8233]];
function complement(rs) {
  const out = [];
  let at = 0;
  for (const [lo, hi] of rs) { if (lo > at) out.push([at, lo - 1]); at = hi + 1; }
  if (at <= 0xffff) out.push([at, 0xffff]);
  return out;
}
// (RX3) Binary search over merged ranges: a class of any size is a few comparisons (step() charges it as one visit).
function inRanges(rs, c) {
  let lo = 0, hi = rs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1, r = rs[mid];
    if (c < r[0]) hi = mid - 1;
    else if (c > r[1]) lo = mid + 1;
    else return true;
  }
  return false;
}
// Sorted, and overlapping or touching ranges merged into one (`[!!!]` is one range, `[\S\S]` eleven).
export function merged(rs) {
  const out = [];
  for (const [lo, hi] of rs.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    const last = out[out.length - 1];
    if (last && lo <= last[1] + 1) { if (hi > last[1]) last[1] = hi; } else out.push([lo, hi]);
  }
  return out;
}
const isWord = c => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || c === 95 || (c >= 97 && c <= 122);
// JS's i flag without u (Canonicalize): a code unit as its capital, unless that's more than one unit, or ASCII for a
// non-ASCII one.
const CANON = keep(new Map()), LOWER = keep(new Map());
export function canon(c) {
  if (c < 128) return c >= 97 && c <= 122 ? c - 32 : c;
  let v = CANON.get(c);
  if (v === undefined) { const u = String.fromCharCode(c).toUpperCase(); v = u.length === 1 && u.charCodeAt(0) >= 128 ? u.charCodeAt(0) : c; CANON.set(c, v); }
  return v;
}
function lower(c) {
  if (c < 128) return c >= 65 && c <= 90 ? c + 32 : c;
  let v = LOWER.get(c);
  if (v === undefined) { const l = String.fromCharCode(c).toLowerCase(); v = l.length === 1 ? l.charCodeAt(0) : c; LOWER.set(c, v); }
  return v;
}
// The members of a case class beside its capital and that capital's lowercase (two code units are the same letter
// under JS's i flag when their capitals are): micro, the Greek letters' symbol forms and final sigma, the title-case
// digraphs, old Cyrillic forms, the long s with a dot. The BMP's 25 (node, every code unit), grouped at load by this
// engine's own capitals.
const ODD = [0xb5, 0x1c5, 0x1c8, 0x1cb, 0x1f2, 0x345, 0x1fbe, 0x3d0, 0x3f5, 0x3d1, 0x3f0, 0x3d6, 0x3f1, 0x3c2, 0x3d5,
  0x1c80, 0x1c81, 0x1c82, 0x1c83, 0x1c84, 0x1c85, 0x1c86, 0x1c87, 0x1c88, 0x1e9b];
export const OTHERS = new Map();
for (const m of ODD) { const up = canon(m); if (m !== up && m !== lower(up)) (OTHERS.get(up) ?? OTHERS.set(up, []).get(up)).push(m); }
// A capital (or a title-case letter): it has a lowercase other than itself.
const isCapital = s => s !== s.toLowerCase();

// ---- the parser: the pattern → a tree of {t: "char", c} | {t: "set", neg, lit, esc} | {t: "assert", k} |
// {t: "cat", items} | {t: "alt", alts} | {t: "rep", a, min, max}. `lit` are a class's own members (any case
// applies), `esc` those of \d \w \s and the rest (no case to them).
function parse(src) {
  const n = src.length;
  let i = 0, capital = false;
  const names = new Set();
  const COUNT = /\{(\d+)(?:(,)(\d*))?\}/y;
  const braced = at => { COUNT.lastIndex = at; return COUNT.exec(src); };
  const hex = (at, len) => { const s = src.slice(at, at + len); return s.length === len && /^[0-9a-fA-F]+$/.test(s) ? parseInt(s, 16) : -1; };
  // One literal character, at i (a surrogate pair's capital counts too).
  const literal = () => {
    const c = src.charCodeAt(i), pair = c >= 0xd800 && c <= 0xdbff && i + 1 < n ? src.slice(i, i + 2) : src[i];
    if (isCapital(pair)) capital = true;
    i++;
    return c;
  };
  // An escape after its \ (i on the letter): {c} or {set}; IN a class or not (\b is backspace in one).
  const escape = inClass => {
    if (i >= n) no("a \\ at the end");
    const e = src[i];
    if (e === "d") { i++; return { set: DIGIT }; }
    if (e === "D") { i++; return { set: complement(DIGIT) }; }
    if (e === "w") { i++; return { set: WORD }; }
    if (e === "W") { i++; return { set: complement(WORD) }; }
    if (e === "s") { i++; return { set: SPACE }; }
    if (e === "S") { i++; return { set: complement(SPACE) }; }
    const plain = { t: 9, n: 10, r: 13, f: 12, v: 11 };
    if (e in plain) { i++; return { c: plain[e] }; }
    if (inClass && e === "b") { i++; return { c: 8 }; }
    if (e === "0") { if (/[0-9]/.test(src[i + 1] ?? "")) no("comet's search has no octal escapes"); i++; return { c: 0 }; }
    if (e === "x") { const v = hex(i + 1, 2); if (v < 0) no("\\x takes two hex digits"); i += 3; return { c: v }; }
    if (e === "u") { const v = hex(i + 1, 4); if (v < 0) no("\\u takes four hex digits"); i += 5; return { c: v }; }
    if (/[1-9]/.test(e)) no(inClass ? "comet's search has no octal escapes" : "comet's search has no backreferences");
    if (e === "k" && !inClass) no("comet's search has no backreferences");
    if (/[A-Za-z0-9]/.test(e)) no(`comet's search doesn't know \\${e}`);
    // A \ before any other sign: that sign (never a capital: it's escaped).
    i++;
    return { c: e.charCodeAt(0) };
  };
  const cls = () => {
    i++;
    let neg = false;
    if (src[i] === "^") { neg = true; i++; }
    const lit = [], esc = [];
    const atom = () => { if (src[i] === "\\") { i++; return escape(true); } return { c: literal() }; };
    for (;;) {
      if (i >= n) no("a [ without its ]");
      if (src[i] === "]") { i++; break; }
      const a = atom();
      if (src[i] === "-" && i + 1 < n && src[i + 1] !== "]") {
        i++;
        const b = atom();
        if (a.set || b.set) no("a range in [ ] goes between two characters");
        if (a.c > b.c) no(`a range out of order: ${String.fromCharCode(a.c)}-${String.fromCharCode(b.c)}`);
        lit.push([a.c, b.c]);
      } else if (a.set) esc.push(...a.set);
      else lit.push([a.c, a.c]);
    }
    // (RX3) Merged, each apart: any case applies to the class's own members, not to \d \w \s and the rest.
    return { t: "set", neg, lit: merged(lit), esc: merged(esc) };
  };
  const group = () => {
    i++;
    if (src[i] === "?") {
      const s = src.slice(i + 1, i + 3);
      if (s[0] === ":") i += 2;
      else if (s[0] === "=" || s[0] === "!" || s === "<=" || s === "<!") no("comet's search has no lookahead or lookbehind");
      else if (s[0] === "<") {
        const m = /[A-Za-z_$][A-Za-z0-9_$]*>/y;
        m.lastIndex = i + 2;
        const hit = m.exec(src);
        if (!hit) no("a group's name: a letter, then letters or digits, then >");
        const name = hit[0].slice(0, -1);
        if (names.has(name)) no(`the group name ${name} twice`);
        names.add(name);
        i = m.lastIndex;
      } else no(`comet's search doesn't know (?${src[i + 1] ?? ""}`);
    }
    const a = alt();
    if (src[i] !== ")") no("a ( without its )");
    i++;
    return a;
  };
  const atom = () => {
    const ch = src[i];
    if (ch === "^" || ch === "$") { i++; return { t: "assert", k: ch }; }
    if (ch === ".") { i++; return { t: "set", neg: true, lit: [], esc: BREAKS }; }
    if (ch === "(") return group();
    if (ch === "[") return cls();
    if (ch === "\\") {
      if (src[i + 1] === "b" || src[i + 1] === "B") { i += 2; return { t: "assert", k: src[i - 1] }; }
      i++;
      const e = escape(false);
      return e.set ? { t: "set", neg: false, lit: [], esc: e.set } : { t: "char", c: e.c };
    }
    if (ch === "*" || ch === "+" || ch === "?" || (ch === "{" && braced(i))) no("nothing to repeat");
    return { t: "char", c: literal() };
  };
  const quantified = a => {
    let min, max;
    const ch = src[i];
    if (ch === "*") { min = 0; max = Infinity; i++; }
    else if (ch === "+") { min = 1; max = Infinity; i++; }
    else if (ch === "?") { min = 0; max = 1; i++; }
    else {
      const m = ch === "{" ? braced(i) : null;
      if (!m) return a;
      min = Number(m[1]); max = m[2] ? (m[3] === "" ? Infinity : Number(m[3])) : min;
      i += m[0].length;
      if (max < min) no(`a count out of order: ${m[0]}`);
      if (min > MAX_REPEAT || (max !== Infinity && max > MAX_REPEAT)) no(`comet's search counts up to ${MAX_REPEAT}`);
    }
    if (a.t === "assert") no("nothing to repeat");
    if (src[i] === "?") i++;
    if (src[i] === "*" || src[i] === "+" || src[i] === "?" || (src[i] === "{" && braced(i))) no("nothing to repeat");
    return { t: "rep", a, min, max };
  };
  function alt() {
    const alts = [cat()];
    while (src[i] === "|") { i++; alts.push(cat()); }
    return alts.length === 1 ? alts[0] : { t: "alt", alts };
  }
  function cat() {
    const items = [];
    while (i < n && src[i] !== "|" && src[i] !== ")") items.push(quantified(atom()));
    return { t: "cat", items };
  }
  const tree = alt();
  if (i < n) no("a ) without its (");
  return { tree, capital };
}

// ---- the NFA: states in arrays; kinds CHAR (a code unit, as canon() under any case), SET, SPLIT, JUMP, ASSERT,
// MATCH. Built from the tree, a fresh copy of the states for each repeat a count spells out (a class's set shared).
const CHAR = 0, SET = 1, SPLIT = 2, JUMP = 3, ASSERT = 4, MATCH = 5;
const ASSERTS = { "^": 0, "$": 1, b: 2, B: 3 };
// The states build() makes for NODE (MATCH aside), counted on the tree, so a pattern too big is refused before
// anything is built.
export function size(node) {
  switch (node.t) {
    case "cat": { let x = 0; for (const it of node.items) x += size(it); return x || 1; }
    case "alt": { let x = node.alts.length - 1; for (const a of node.alts) x += size(a); return x; }
    case "rep": { const a = size(node.a), { min, max } = node; return min * a + (max === Infinity ? a + 1 : (max - min) * (a + 1)) || 1; }
  }
  return 1;
}
function build(tree, fold) {
  if (size(tree) + 1 > MAX_STATES) no("comet's search: too many repeats in one pattern");
  const kind = [], arg = [], out1 = [], out2 = [], sets = [], setOf = new Map();
  const state = (k, a = 0) => {
    if (kind.length >= MAX_STATES) no("comet's search: too many repeats in one pattern");
    kind.push(k); arg.push(a); out1.push(-1); out2.push(-1);
    return kind.length - 1;
  };
  // A fragment: its first state and its loose ends ([state, 1 or 2]), joined later.
  const patch = (ends, to) => { for (const [s, w] of ends) (w === 1 ? out1 : out2)[s] = to; };
  // One set per class node, its copies sharing it.
  const set = node => {
    let at = setOf.get(node);
    if (at === undefined) { at = sets.length; sets.push({ neg: node.neg, lit: node.lit, esc: node.esc }); setOf.set(node, at); }
    return at;
  };
  const frag = node => {
    switch (node.t) {
      case "char": { const s = state(CHAR, fold ? canon(node.c) : node.c); return { start: s, ends: [[s, 1]] }; }
      case "set": { const s = state(SET, set(node)); return { start: s, ends: [[s, 1]] }; }
      case "assert": { const s = state(ASSERT, ASSERTS[node.k]); return { start: s, ends: [[s, 1]] }; }
      case "cat": {
        if (!node.items.length) { const s = state(JUMP); return { start: s, ends: [[s, 1]] }; }
        let f = frag(node.items[0]);
        for (const it of node.items.slice(1)) { const g = frag(it); patch(f.ends, g.start); f = { start: f.start, ends: g.ends }; }
        return f;
      }
      case "alt": {
        const fs = node.alts.map(frag);
        let start = fs[fs.length - 1].start;
        for (let k = fs.length - 2; k >= 0; k--) { const s = state(SPLIT); out1[s] = fs[k].start; out2[s] = start; start = s; }
        return { start, ends: fs.flatMap(f => f.ends) };
      }
      case "rep": {
        const { a, min, max } = node;
        let f = null;
        const join = g => { if (f) { patch(f.ends, g.start); f = { start: f.start, ends: g.ends }; } else f = g; };
        for (let k = 0; k < min; k++) join(frag(a));
        if (max === Infinity) {
          // a* (or the last of min copies looping): a split before a copy, the copy's ends back to the split.
          const g = frag(a), s = state(SPLIT);
          out1[s] = g.start;
          patch(g.ends, s);
          join({ start: s, ends: [[s, 2]] });
        } else {
          for (let k = min; k < max; k++) {
            const g = frag(a), s = state(SPLIT);
            out1[s] = g.start;
            join({ start: s, ends: [...g.ends, [s, 2]] });
          }
        }
        if (!f) { const s = state(JUMP); f = { start: s, ends: [[s, 1]] }; }
        return f;
      }
    }
    throw new Error(`rx: no ${node.t}`);
  };
  const f = frag(tree), m = state(MATCH);
  patch(f.ends, m);
  return { start: f.start, kind: Int8Array.from(kind), arg: Int32Array.from(arg), out1: Int32Array.from(out1), out2: Int32Array.from(out2), sets };
}

// ---- the matcher: {source, ignoreCase, test(text)}, test answering whether the pattern matches anywhere in the
// text, stepping through it once with a lazy DFA. A DFA state: the NFA states waiting for the next character (the
// targets of the last step, sorted), with what the assertions there need to know of the character before (the
// text's start, or whether it was a word character); the start state is added at every place (a match may begin
// anywhere). Its step on a character: the waiting states and the start followed through SPLIT, JUMP and the
// assertions that hold there (^ only at the start, $ never: a character follows; \b \B by the characters on both
// sides), then each state that reads one taken over this character. Steps on ASCII characters in a flat table,
// the rest in a Map; 0 not worked out yet, FOUND a match ends here, DEAD no match from here on (the pattern is
// anchored at ^ and nothing waits), k + 1 the state k.
const FOUND = -1, DEAD = -2, NONE = [];
class Matcher {
  constructor(source, nfa, fold, need, either) {
    this.source = source;
    this.ignoreCase = fold;
    this.nfa = nfa;
    // ASCII letters the text must hold, in a row, for any match (lowercase when any case): looked for first, natively.
    this.need = need;
    // (RX3) Or, for a pattern of top-level branches (test|bench), each branch's: the text must hold one of them.
    this.either = either;
    this.marks = new Int32Array(nfa.kind.length);
    this.gen = 0;
    this.stack = [];
    this.seen = new Map();
    this.chars = 0;
    this.work = 0;
    this.from = 0;
    this.slow = false;
    this.clear();
    this.anchored = anchoredAt(nfa);
  }
  // A pass over a picture's texts starts (filter.js visible()): its budget afresh.
  pass() { this.work = 0; }
  test(text) {
    const t = String(text ?? "");
    const had = this.seen.get(t);
    if (had !== undefined) return had;
    const v = this.run(t);
    // (RX3) Bounded by characters: the oldest dropped till this one fits (one longer than all of it isn't kept).
    if (t.length <= CACHE_CHARS) {
      while (this.seen.size && (this.chars + t.length > CACHE_CHARS || this.seen.size >= CACHE_ENTRIES)) { const old = this.seen.keys().next().value; this.chars -= old.length; this.seen.delete(old); }
      this.seen.set(t, v);
      this.chars += t.length;
    }
    return v;
  }
  // (RX3) Refused as too slow by the one making the passes (filter.js: a pass that never finishes).
  refuse() { this.slow = true; refuseSlow(this.source); }
  // The DFA dropped (a new matcher, or a full one).
  clear() {
    this.states = [];
    this.keys = new Map();
    this.table = new Int32Array(4 * 128);
    this.far = new Map();
  }
  // The DFA state for the waiting states IDS (sorted) after a character of kind AFTER (0 a non-word one, 1 a word
  // one, 2 none: the text's start): its number.
  state(ids, after) {
    const key = after + ":" + ids.join(",");
    let k = this.keys.get(key);
    if (k !== undefined) return k;
    if (this.states.length >= DFA_STATES) this.clear();
    k = this.states.length;
    this.states.push({ ids, after, end: -1 });
    this.keys.set(key, k);
    if ((k + 1) * 128 > this.table.length) { const t = new Int32Array(this.table.length * 2); t.set(this.table); this.table = t; }
    return k;
  }
  // The work done: past the budget the pass stops at once; the pattern too slow for these texts when this text alone
  // took it all (the pass's first to cost anything: FROM, the work before it, 0), else the pass only unfinished.
  spend(w) {
    this.work += w;
    if (this.work > BUDGET) {
      if (this.from > 0) throw new Unfinished("unfinished");
      this.refuse();
      throw new TooSlow(TOO_SLOW);
    }
  }
  // The states that read a character, reached from IDS and the start without reading, where the character before
  // is of kind AFTER and the next a word one or not (NEXT 1 or 0), or the text's end (END 1); null when MATCH is.
  close(ids, after, next, end) {
    const { start, kind, arg, out1, out2 } = this.nfa, marks = this.marks, stack = this.stack;
    if (++this.gen > 0x3fffffff) { marks.fill(0); this.gen = 1; }
    const gen = this.gen, out = [];
    let visits = 0, found = false;
    stack.length = 0;
    stack.push(start);
    for (let j = ids.length - 1; j >= 0; j--) stack.push(ids[j]);
    while (stack.length) {
      const q = stack.pop();
      visits++;
      if (marks[q] === gen) continue;
      marks[q] = gen;
      const k = kind[q];
      if (k === SPLIT) stack.push(out2[q], out1[q]);
      else if (k === JUMP) stack.push(out1[q]);
      else if (k === ASSERT) {
        const a = arg[q], w = after === 1;
        if (a === 0 ? after === 2 : a === 1 ? end === 1 : a === 2 ? w !== (next === 1) : w === (next === 1)) stack.push(out1[q]);
      } else if (k === MATCH) { found = true; break; }
      else out.push(q);
    }
    this.spend(visits * VISIT);
    return found ? null : out;
  }
  // State K's step on character C, worked out and kept.
  step(k, c) {
    let st = this.states[k];
    // (The DFA full: dropped, and this state again in the new one, so it and the next both fit.)
    if (this.states.length >= DFA_STATES) { this.clear(); k = this.state(st.ids, st.after); st = this.states[k]; }
    const { kind, arg, out1, sets } = this.nfa, fold = this.ignoreCase, up = fold ? canon(c) : c;
    const word = isWord(c) ? 1 : 0, list = this.close(st.ids, st.after, word, 0);
    let to = FOUND;
    if (list !== null) {
      if (++this.gen > 0x3fffffff) { this.marks.fill(0); this.gen = 1; }
      const gen = this.gen, marks = this.marks, ids = [];
      for (let j = 0; j < list.length; j++) {
        const q = list[j];
        if (kind[q] === CHAR ? arg[q] === up : has(sets[arg[q]], c, up, fold)) { const t = out1[q]; if (marks[t] !== gen) { marks[t] = gen; ids.push(t); } }
      }
      this.spend(list.length * VISIT);
      ids.sort((x, y) => x - y);
      to = !ids.length && this.anchored ? DEAD : this.state(ids, word);
    }
    if (c < 128) this.table[k * 128 + c] = to < 0 ? to : to + 1;
    else { if (this.far.size >= FAR_STEPS) this.far.clear(); this.far.set(k * 65536 + c, to < 0 ? to : to + 1); }
    return to;
  }
  // Whether the pattern matches where state K ends the text.
  end(k) {
    const st = this.states[k];
    if (st.end < 0) st.end = this.close(st.ids, st.after, 0, 1) === null ? 1 : 0;
    return st.end === 1;
  }
  run(t) {
    const fold = this.ignoreCase, n = t.length;
    if (this.need || this.either) {
      const low = fold ? t.toLowerCase() : t;
      if (this.need && !low.includes(this.need)) return false;
      if (this.either && !this.either.some(s => low.includes(s))) return false;
    }
    this.from = this.work;
    let k = this.state(NONE, 2), at = 0;
    try {
      for (; at < n; at++) {
        const c = t.charCodeAt(at);
        let v = c < 128 ? this.table[k * 128 + c] : this.far.get(k * 65536 + c) ?? 0;
        if (v === 0) v = (v = this.step(k, c)) < 0 ? v : v + 1;
        if (v > 0) { k = v - 1; continue; }
        if (v === FOUND) return true;
        return false;
      }
      return this.end(k);
    } finally {
      this.spend(at);
    }
  }
}
// Whether nothing can match past the text's start: from NFA's start, nothing is reached but through a ^ (any other
// assertion taken as holding).
function anchoredAt(nfa) {
  const { start, kind, arg, out1, out2 } = nfa, seen = new Set(), stack = [start];
  while (stack.length) {
    const q = stack.pop();
    if (seen.has(q)) continue;
    seen.add(q);
    const k = kind[q];
    if (k === SPLIT) stack.push(out2[q], out1[q]);
    else if (k === JUMP) stack.push(out1[q]);
    else if (k === ASSERT) { if (arg[q] !== 0) stack.push(out1[q]); }
    else return false;
  }
  return true;
}
// The pattern texts refused as too slow (the newest SLOW_KEPT): search() answers so from then on.
const SLOW = keep(new Map()), SLOW_KEPT = 64;
function refuseSlow(t) {
  SLOW.delete(t);
  if (SLOW.size >= SLOW_KEPT) SLOW.delete(SLOW.keys().next().value);
  SLOW.set(t, { ok: false, re: null, error: TOO_SLOW, slow: true });
  MEMO.delete(t);
}
// Whether set S holds character C (UP its capital when any case).
function has(s, c, up, fold) {
  let yes = inRanges(s.esc, c) || inRanges(s.lit, c);
  if (!yes && fold && s.lit.length) {
    // (JS's i flag: a member with C's capital. \d \w \s and theirs hold no such other: a non-ASCII character's
    // capital is never an ASCII one.)
    if (up !== c) yes = inRanges(s.lit, up);
    if (!yes) { const l = lower(up); if (l !== up && l !== c && canon(l) === up) yes = inRanges(s.lit, l); }
    if (!yes) { const o = OTHERS.get(up); if (o) for (let j = 0; j < o.length && !yes; j++) yes = o[j] !== c && inRanges(s.lit, o[j]); }
  }
  return s.neg ? !yes : yes;
}

// The matcher for text T, any case or not as FOLD says (smart case left out; for the checks). Throws a refusal.
export function compile(t, fold) {
  if (t.length > MAX_LENGTH) no(`comet's search takes up to ${MAX_LENGTH} characters`);
  const { tree } = parse(t);
  return new Matcher(t, build(tree, fold), fold, needed(tree, fold), eitherOf(tree, fold));
}
// The longest row of plain ASCII characters a match must hold: the pattern's own items one after another, with no
// | above them (an ASCII one is only ever matched by ASCII ones, of either case when any case).
function needed(tree, fold) {
  let best = "", run = "";
  for (const it of tree.t === "cat" ? tree.items : []) {
    if (it.t === "char" && it.c < 128) { run += String.fromCharCode(it.c); if (run.length > best.length) best = run; } else run = "";
  }
  return fold ? best.toLowerCase() : best;
}
// (RX3) A pattern of branches at the top (test|bench, or (?:test|bench) alone): each branch's own needed letters, the
// text holding one of them; null when a branch needs none (then any text may match).
function eitherOf(tree, fold) {
  let t = tree;
  while (t.t === "cat" && t.items.length === 1 && t.items[0].t !== "char") t = t.items[0];
  if (t.t !== "alt" || t.alts.length > EITHER_MAX) return null;
  const out = [];
  for (const a of t.alts) {
    const s = needed(a.t === "cat" ? a : { t: "cat", items: [a] }, fold);
    if (!s) return null;
    out.push(s);
  }
  return out;
}

// The search bar's text as a matcher: {ok: true, re} (re null: no text), or {ok: false, error} with the words the
// hint bar says (slow: true too when a pass found it too slow). The last few are kept (the bar's text and its last
// good one take turns), each with its answers.
const MEMO = keep(new Map());
export function search(text) {
  const t = String(text ?? "");
  if (!t) return { ok: true, re: null };
  const slow = SLOW.get(t);
  if (slow) return slow;
  const had = MEMO.get(t);
  if (had) { MEMO.delete(t); MEMO.set(t, had); return had; }
  let r;
  try {
    // (Over MAX_LENGTH: compile() says so before anything is read.)
    r = { ok: true, re: compile(t, t.length <= MAX_LENGTH && !parse(t).capital) };
  } catch (err) {
    // (Anything else is a fault here: refused too, so a kept pattern can't break every start.)
    r = { ok: false, re: null, error: err instanceof Refused ? err.message : "comet's search couldn't read that" };
  }
  if (MEMO.size >= 4) MEMO.delete(MEMO.keys().next().value);
  MEMO.set(t, r);
  return r;
}
