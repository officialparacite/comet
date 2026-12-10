// The review's fuzzer's shapes for comet's search matcher (rx.js, part RX2), run by verify.mjs in a node of its own:
// its atoms, counts and texts, seeds 7 and 20261211, any case and exactly; every answer JS's RegExp's, and nothing JS
// refuses taken. Prints {answers}; a mismatch fails with the seed and the pattern.
import assert from "node:assert/strict";
const { rx: X } = await (await import("./harness.mjs")).loadMod();
let answers = 0;
for (const FSEED of [7, 20261211]) {
  let seed = FSEED;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x80000000; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const ATOMS = ["a", "b", "A", "B", "_", "-", " ", ".", "\\.", "\\b", "\\B", "^", "$", "\\d", "\\D", "\\w", "\\W", "\\s", "\\S", "[ab]", "[^a]", "[a-c]", "[\\w-]", "[\\b]", "[]", "[^]", "[-a]", "[a-]", "[\\]a]", "]", "}", "{", "x{", "\\n", "\\x41", "\\u0062", "\\0", "[\\s\\d]", "[^\\W]", "\\/", "(?:)", "()", "\u00e9", "\u00c9", "\u017f", "K", "[K]", "\\u212a", "\u00df"];
  const QS = ["", "", "", "*", "+", "?", "*?", "+?", "??", "{2}", "{0,2}", "{1,}", "{0}", "{1,2}?", "{,2}", "{2,1}", "{3"];
  const gen = d => {
    let s = "";
    for (let k = 1 + Math.floor(rnd() * 4); k > 0; k--) s += (d > 0 && rnd() < 0.3 ? pick(["(", "(?:", "(?<n" + Math.floor(rnd() * 3) + ">"]) + gen(d - 1) + (rnd() < 0.3 ? "|" + gen(d - 1) : "") + ")" : pick(ATOMS)) + pick(QS);
    return s;
  };
  const TEXTS = ["", "a", "ab", "aab", "ba", "A", "AB", "a b", "a-b", "a_b", "a\nb", "\n", "ab\r", "1a2", "x{", "]}", "\u00e9", "\u00c9", "\u017f", "s", "S", "K", "k", "\u212a", "\u00df", "ss", "ab.", "a.b", "--", "\u2028a", "aaaa bbbb", "A1_b c-d", "{2}", "a{2}"];
  for (let j = 0; j < 5000; j++) {
    const p = gen(2);
    for (const fold of [false, true]) {
      let js = null, mine = null;
      try { js = new RegExp(p, fold ? "i" : ""); } catch { js = null; }
      try { mine = X.compile(p, fold); } catch { mine = null; }
      assert(!(mine && !js), `(fuzz seed ${FSEED}, pattern ${j}) ${JSON.stringify(p)}: taken, but JS refuses it`);
      if (!mine || !js) continue;
      for (const t of TEXTS) { assert.equal(mine.test(t), js.test(t), `(fuzz seed ${FSEED}, pattern ${j}) ${JSON.stringify(p)}${fold ? " any case" : ""} on ${JSON.stringify(t)}`); answers++; }
    }
  }
}
console.log(JSON.stringify({ answers }));
