// The search bar's matcher (the comets pass, part RX): the owner's pattern in JS's regex syntax, matched in time
// linear in the text, so no pattern can freeze Herdr. JS's RegExp backtracks: `(\S+\s*)+X` took 112 ms on 18
// characters in Herdr's engine and about four times as long for each two more, and the search runs outside render,
// where Herdr has no time limit. Here the pattern is parsed, built into a Thompson NFA and the text stepped through
// once with the set of states it can be in (no backtracking, no captures: the bar only asks "does it match").
// - Supported, with JS's meaning (no flags but i; no u, no m): literals; `.` (not a line break); classes `[...]`
//   with ranges, negation and escapes; \d \D \w \W \s \S; \t \n \r \f \v \0 \xHH \uHHHH and a \ before any other
//   sign; ^ and $ (the whole text); \b \B; ( ), (?: ) and (?<name> ); |; * + ? {m} {m,} {m,n} and their lazy forms
//   (the same yes or no). A { or } that isn't a count is itself, as in JS.
// - Refused, in a few plain words the hint bar shows while the bar is red: backreferences, lookarounds, a count
//   over MAX_REPEAT, a pattern over MAX_LENGTH characters, one too big once its counts are spelled out, and any
//   other syntax (an escape or a (? it doesn't know, and JS's own syntax errors).
// - Smart case: any case unless the pattern has a capital written as itself (not in an escape; non-ASCII ones
//   count: `\S+test` any case, `Ünit` exactly). Any case compares characters as JS's i flag does (each as its
//   capital, a non-ASCII one never as an ASCII one); a class holds a character when one of its members does so
//   (a class of over CANON_MAX members: when it holds the character, its capital or their lowercase).
// - Each text's answer is kept while the pattern stays (CACHE of them, the oldest dropped), so a new picture only
//   matches new processes. Plain math: no Herdr calls, node runs it as it is.

export const MAX_LENGTH = 200;
export const MAX_REPEAT = 100;
// The NFA's states, once counts are spelled out (`(a{100}){100}` would be 10,000).
export const MAX_STATES = 2000;
export const CACHE = 2000;
const CANON_MAX = 4096;

// A refusal: its message is what the hint bar says.
class Refused extends Error {}
const no = why => { throw new Refused(why); };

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
function inRanges(rs, c) {
  for (let i = 0; i < rs.length; i++) { if (c < rs[i][0]) return false; if (c <= rs[i][1]) return true; }
  return false;
}
const sorted = rs => rs.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const isWord = c => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || c === 95 || (c >= 97 && c <= 122);
// JS's i flag without u (Canonicalize): a code unit as its capital, unless that's more than one unit, or ASCII for a
// non-ASCII one.
const CANON = new Map(), LOWER = new Map();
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
    return { t: "set", neg, lit: sorted(lit), esc: sorted(esc) };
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
// MATCH. Built from the tree, a fresh copy for each repeat a count spells out.
const CHAR = 0, SET = 1, SPLIT = 2, JUMP = 3, ASSERT = 4, MATCH = 5;
const ASSERTS = { "^": 0, "$": 1, b: 2, B: 3 };
function build(tree, fold) {
  const kind = [], arg = [], out1 = [], out2 = [], sets = [];
  const state = (k, a = 0) => {
    if (kind.length >= MAX_STATES) no("comet's search: too many repeats in one pattern");
    kind.push(k); arg.push(a); out1.push(-1); out2.push(-1);
    return kind.length - 1;
  };
  // A fragment: its first state and its loose ends ([state, 1 or 2]), joined later.
  const patch = (ends, to) => { for (const [s, w] of ends) (w === 1 ? out1 : out2)[s] = to; };
  const set = node => {
    const s = { neg: node.neg, lit: node.lit, esc: node.esc, canon: null };
    if (fold && node.lit.length) {
      const size = node.lit.reduce((x, [lo, hi]) => x + hi - lo + 1, 0);
      if (size <= CANON_MAX) { s.canon = new Set(); for (const [lo, hi] of node.lit) for (let c = lo; c <= hi; c++) s.canon.add(canon(c)); }
    }
    sets.push(s);
    return sets.length - 1;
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
// text, stepping the set of states over it once.
class Matcher {
  constructor(source, nfa, fold, need) {
    this.source = source;
    this.ignoreCase = fold;
    this.nfa = nfa;
    // ASCII letters the text must hold, in a row, for any match (lowercase when any case): looked for first, natively.
    this.need = need;
    this.marks = new Int32Array(nfa.kind.length);
    this.gen = 0;
    this.seen = new Map();
  }
  test(text) {
    const t = String(text ?? "");
    const had = this.seen.get(t);
    if (had !== undefined) return had;
    const v = this.run(t);
    if (this.seen.size >= CACHE) this.seen.delete(this.seen.keys().next().value);
    this.seen.set(t, v);
    return v;
  }
  run(t) {
    const { start, kind, arg, out1, out2, sets } = this.nfa, fold = this.ignoreCase, n = t.length, marks = this.marks;
    if (this.need && !(fold ? t.toLowerCase() : t).includes(this.need)) return false;
    if (this.gen > 0x3fffffff) { marks.fill(0); this.gen = 0; }
    let now = [], next = [], gen = ++this.gen, found = false;
    const stack = [];
    const holds = (k, at) => {
      if (k === 0) return at === 0;
      if (k === 1) return at === n;
      const a = at > 0 && isWord(t.charCodeAt(at - 1)), b = at < n && isWord(t.charCodeAt(at));
      return k === 2 ? a !== b : a === b;
    };
    // The states reached from S without reading, at position AT, into LIST.
    const add = (list, s, at) => {
      stack.push(s);
      while (stack.length) {
        const q = stack.pop();
        if (marks[q] === gen) continue;
        marks[q] = gen;
        const k = kind[q];
        if (k === SPLIT) { stack.push(out2[q], out1[q]); }
        else if (k === JUMP) stack.push(out1[q]);
        else if (k === ASSERT) { if (holds(arg[q], at)) stack.push(out1[q]); }
        else if (k === MATCH) found = true;
        else list.push(q);
      }
    };
    for (let at = 0; ; at++) {
      add(now, start, at);
      if (found) return true;
      if (at === n) return false;
      const c = t.charCodeAt(at), up = fold ? canon(c) : c;
      gen = ++this.gen;
      next.length = 0;
      for (let j = 0; j < now.length; j++) {
        const q = now[j];
        if (kind[q] === CHAR ? arg[q] === up : has(sets[arg[q]], c, up, fold)) add(next, out1[q], at + 1);
      }
      if (found) return true;
      const swap = now; now = next; next = swap;
    }
  }
}
function has(s, c, up, fold) {
  let yes = inRanges(s.esc, c);
  if (!yes && s.lit.length) {
    if (!fold) yes = inRanges(s.lit, c);
    else if (s.canon) yes = s.canon.has(up);
    else yes = inRanges(s.lit, c) || inRanges(s.lit, up) || inRanges(s.lit, lower(c)) || inRanges(s.lit, lower(up));
  }
  return s.neg ? !yes : yes;
}

// The matcher for text T, any case or not as FOLD says (smart case left out; for the checks). Throws a refusal.
export function compile(t, fold) {
  if (t.length > MAX_LENGTH) no(`comet's search takes up to ${MAX_LENGTH} characters`);
  const { tree } = parse(t);
  return new Matcher(t, build(tree, fold), fold, needed(tree, fold));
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

// The search bar's text as a matcher: {ok: true, re} (re null: no text), or {ok: false, error} with the words the
// hint bar says. The last few are kept (the bar's text and its last good one take turns), each with its answers.
const MEMO = new Map();
export function search(text) {
  const t = String(text ?? "");
  if (!t) return { ok: true, re: null };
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
