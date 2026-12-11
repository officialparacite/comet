// Part FS's checks (the flow redesign, phase 2, started early, Dec 11 2026): Tint (the Look menu beside See-through,
// Settings › Map, shared comet.see.tint, on at first: a light milky wash, white at about 6%, over the see-through fills
// of rows and panels; nothing at 0% see-through). ((B2-X) Its snapping went with round 2b: nothing is arranged.)
// Run: node tests/mod/fs.mjs (COMET_MOD=<a mod folder> checks another copy, as verify.mjs).
import assert from "node:assert/strict";
import { world, picture, text, opv, S } from "./harness.mjs";

const FAM = picture("families");
const pass = what => console.log(`PASS: ${what}`);
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; assert.deepEqual(w.h.twoHovers ?? [], [], "GPUI keeps one hover handler per element"); };

// ---- (FS) Tint, look.js: on at first; over a see-through fill a white wash at TINT_A laid over its own colour (one
// ---- colour, Porter-Duff over); nothing at 0%; off: the see-through alone; a change lets the kept colours go ----
// The fill C at share S with the wash over it, worked out here.
const washOf = (c, s, a0 = 0.06) => {
  if (!(s > 0)) return c;
  const a = (c.length >= 9 ? parseInt(c.slice(7, 9), 16) / 255 : 1) * (1 - s), o = a0 + a * (1 - a0);
  const rgb = [1, 3, 5].map(i => Math.round((255 * a0 + parseInt(c.slice(i, i + 2), 16) * a * (1 - a0)) / o));
  return "#" + rgb.map(x => x.toString(16).padStart(2, "0")).join("") + Math.round(o * 255).toString(16).padStart(2, "0");
};
const plainOf = (c, s) => !(s > 0) ? c : c.slice(0, 7) + Math.round((c.length >= 9 ? parseInt(c.slice(7, 9), 16) / 255 : 1) * (1 - s) * 255).toString(16).padStart(2, "0");
{
  const w = await world({ pics: [FAM], claim: true }), Lk = w.mod.look;
  await w.frame();
  assert.deepEqual([Lk.SEE_TINT, Lk.TINT_A, Lk.TINT_COLOR], ["comet.see.tint", 0.06, "#ffffff"], "the key, white at 6%");
  for (const [v, want] of [[undefined, true], [null, true], [true, true], [false, false], [0, true], ["off", true]]) assert.equal(Lk.tintOf(v), want, `tintOf(${JSON.stringify(v)})`);
  assert.equal(Lk.tinted(), true, "on at first");
  for (const [c, s] of [["#16241c", 0.4], ["#0c1510f0", 0.3], ["#16241c", 0.8], ["#e0b050", 0.1], ["#00000000", 0.5]])
    assert.equal(Lk.see(c, s), washOf(c, s), `${c} at ${s * 100}%: the wash over it`);
  assert.equal(Lk.see("#16241c", 0.4), "#2c39329f", "(by hand: #16241c at alpha 0.6 under white at 6%: alpha 0.624, (255·0.06 + c·0.564) / 0.624)");
  assert.equal(Lk.see("#16241c", 0), "#16241c", "nothing at 0%");
  assert.equal(Lk.setTint(false), true, "off: a change");
  assert.equal(Lk.setTint(false), false, "off again: none");
  assert.equal(Lk.see("#16241c", 0.4), plainOf("#16241c", 0.4), "off: the see-through alone (the kept tinted colour let go)");
  assert.equal(Lk.see("#16241c", 0.4), "#16241c99", "(by hand)");
  Lk.setTint(true);
  assert.equal(Lk.see("#16241c", 0.4), washOf("#16241c", 0.4), "on again: washed");
  pass("(FS) Tint in look.js: comet.see.tint on unless false, white at 6% laid over every see-through fill's own colour as one colour (by hand: #16241c at 40% -> #2c39329f), nothing at 0%; off the see-through alone; a change lets the kept colours go");
}

console.log("fs: all passed");
