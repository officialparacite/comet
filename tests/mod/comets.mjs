// The comets' look (part A1): comets.js's plain math, checked in node. ((B2-X) The boxes' tails, dots, launch arcs and
// their layout went with boxes mode (round 2): what the tree's flow uses stays, heads by generation and the folded tree.)
//   node tests/mod/comets.mjs
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const here = fileURLToPath(new URL(".", import.meta.url));
const mod = `${here}../../mod/mods/comet/`;
const C = await import(`${mod}comets.js`);
const { U } = await import(`${mod}look.js`);
const pass = s => console.log(`PASS: ${s}`);

// Sizes by generation: agents and terminals' shells big, their commands smaller, helpers smaller, a minimum (the
// flow's heads, flow.js).
assert(C.headR(0) > C.headR(1) && C.headR(1) > C.headR(2) && C.headR(2) >= C.headR(3) && C.headR(9) === 5 * U, "heads shrink by generation to 5 px");
pass("sizes by generation: 12, 8, 6 px heads down to 5 (the mockup's)");

// The folded tree: wrappers skipped, generations over the comets shown, the family of a pick.
const procs = [
  { id: "sh", name: "bash", parent: null, agent: "kiro", terminal: "t1" },
  { id: "k", name: "kiro-cli", parent: "sh", agent: "kiro", terminal: "t1" },
  { id: "node", name: "node", parent: "k", agent: "kiro" },
  { id: "bun", name: "bun", parent: "node", agent: "kiro" },
  { id: "s", name: "sh", parent: "bun", agent: "kiro" },
  { id: "cargo", name: "cargo", parent: "s", agent: "kiro" },
  { id: "rustc", name: "rustc", parent: "cargo", agent: "kiro" },
  { id: "z", name: "zsh", parent: null, agent: null, terminal: "t2" },
  { id: "nvim", name: "nvim", parent: "z", agent: null },
];
const shown = new Set(["k", "cargo", "rustc", "z", "nvim"]);
const f = C.folded(procs, shown);
assert.deepEqual(["k", "cargo", "rustc", "z", "nvim"].map(id => f.gen.get(id)), [0, 1, 2, 0, 1], "generations over the folded tree");
assert.equal(f.up.get("cargo"), "k", "cargo hangs from Kiro, past node, bun and sh");
assert(C.isRoot(procs[1], f.byId) && !C.isRoot(procs[0], f.byId) && C.isRoot(procs[7], f.byId), "the agent and a plain terminal's shell are roots; an agent's terminal's shell isn't");
const circles = [...shown].map(id => ({ id, up: f.up.get(id) }));
assert.deepEqual([...C.familyOf(circles, "cargo")].sort(), ["cargo", "k", "rustc"], "cargo's family: where it came from and what it started");
assert.equal(C.familyOf(circles, null), null, "no focus: all lit");
pass("wrappers folded: cargo hangs from Kiro (its node, bun and sh skipped); a family is a comet, its ancestors and its descendants");

console.log("comets: all passed");
