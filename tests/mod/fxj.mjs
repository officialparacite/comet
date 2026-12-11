// Travelling comets and bursts joined into the flow (part FXJ of the flow redesign, contract.md "Phase 2" and "Started
// early" FX): flow.js with travel.js and bursts.js on made-up tree layouts (the contract's L fields), flowdraw.js's new
// elements under the strict stub, and the monitor's wiring (every picture into the travel, held ones too; the poll's
// --after; the one timer; follow frame by frame; a row's light waiting for its comet; the "−N s" mark).
//   node tests/mod/fxj.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-fxj.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { world, S, MOD, HERE, builderMethods, COMMANDS, op, opv, paintOf, text, obsolete2b } from "./harness.mjs";

let passed = 0;
// (FXJ_ONLY=N runs the Nth section alone: each section checked against the code before this part, one at a time.)
const ONLY = process.env.FXJ_ONLY ? Number(process.env.FXJ_ONLY) : null;
let section = 0;
// ((F2, round 2) Round 2 removed the travel between folders: every comet's head stays at the root, its cable into `/`,
// each touch a ripple from `/` down its path (contract "round 2: the tree from /"). The sections whose rule went say so
// and name the check that replaced it; their code stays for B2 to delete (f2-notes.md "obsolete in round 2").)
const OBSOLETE = new Map([
  [1, "a comet flying to its places in turn (no flights: cables grow from their exits into the root, f2.mjs sections 1 and 3)"],
  [2, "the head flying row to row with its trail (the head stays at the root: f2.mjs section 1)"],
  [3, "a flying comet joining a folder's cable (one join before the root's input: f2.mjs section 1)"],
  [4, "jumps past 50 queued places (no queue: past the ripple caps rows light at once, f2.mjs section 5)"],
  [5, "\"−N s\" behind (no travel, nothing lags: ripples replay a picture's touches within REPLAY_MS)"],
  [6, "fan bursts' small comets (a burst is several ripples at once, up to the caps: f2.mjs section 5)"],
  [7, "split bursts' hops (as 6)"],
  [8, "the trail's, jump line's and small comets' levels (round 2's elements at their level once: f2.mjs section 9)"],
  [9, "the travel given to the flow (none: the picture and its layout given to the flow, f2.mjs section 10)"],
  [10, "a comet resting till its turn: a timer for that moment (nothing is due without frames: f2.mjs section 10)"],
  [11, "follow chasing a flying head (follow hands the newest ripple's row to L2's followTo: f2.mjs section 10)"],
  [12, "a row's light waiting for its comet (it waits for its ripple: f2.mjs section 4, merge-f1.mjs's rowWaits)"],
  [13, "Travel speed and Bursts read, \"−N s\" drawn (no travel: those settings rows go, C2/B2)"],
  [14, "Travel speed and Bursts changed mid-travel (as 13)"],
  [16, "Map: tree after boxes makes a travel (none made)"],
]);
const on = () => { ++section; const why = OBSOLETE.get(section); if (why && process.env.COMET_OBSOLETE !== "run") { console.log(`OBSOLETE in round 2 (F2): section ${section}: ${why}`); return false; } return section === ONLY || ONLY === null; };
const pass = s => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${s.slice(0, 80)}"`); passed++; console.log(`PASS: ${s}`); };
// The mod's files under the strict stub, as harness.mjs loadMod copies them (a copy of this file's own).
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-fxj."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
const STUB = pathToFileURL(join(HERE, "stub.mjs")).href;
for (const f of readdirSync(MOD).filter(f => f.endsWith(".js"))) {
  const src = readFileSync(join(MOD, f), "utf8").replaceAll('"gpui-kit"', JSON.stringify(STUB)).replaceAll('"gpui-base"', JSON.stringify(STUB)).replaceAll('"herdr"', JSON.stringify(STUB));
  writeFileSync(join(RUN, f.replace(/\.js$/, ".mjs")), src.replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"'));
}
const imp = n => import(pathToFileURL(join(RUN, `${n}.mjs`)).href);
const F = await imp("flow"), D = await imp("flowdraw"), T = await imp("travel"), B = await imp("bursts"), LK = await imp("look"), C = await imp("comets");
const { Flow } = F, { Travel } = T, { HUES } = LK;
const hue = n => HUES.find(([k]) => k === n)[1];
S.newHost({ methods: builderMethods(), commands: COMMANDS, spaces: [] });
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

// A made-up tree layout (the contract's L fields), as flow.mjs's: SPEC [key, kind, parent key], one row each top to
// bottom, 34 px apart, indented 25 px a level; the prism left, the second pillar right, spanning the rows.
const TX = 300, RX = 900, ROW_H = 30;
function treeL(spec) {
  const rows = [], row = new Map();
  spec.forEach(([key, kind, parent = null], i) => {
    const depth = parent == null ? 0 : row.get(parent).depth + 1, x = TX + depth * 25, y = 40 + i * 34;
    const r = { id: `row:${key}`, key, path: key, root: "", depth, kind, name: key.split("/").pop() || "space", open: kind === "dir", folded: 0, group: 0,
      members: [key], by: null, did: null, sens: false, ticks: 10, meter: 1, dead: false, parent, x, y, w: RX - x, h: ROW_H,
      inp: { x, y: y + ROW_H / 2 }, out: { x: RX, y: y + ROW_H / 2 }, guideX: parent == null ? null : TX + (depth - 1) * 25 + 8 };
    rows.push(r); row.set(key, r);
  });
  const h = 40 + spec.length * 34 + 40;
  return { mode: "tree", rows, row, rowOf: new Map(rows.map(r => [r.path, r.key])), prism: { x: 40, y: 20, w: 34, h: h - 40, inp: { x: 40, y: h / 2 } },
    pillar: { x: RX + 80, y: 20, w: 34, h: h - 40, out: { x: RX + 114, y: h / 2 } }, circles: [], w: RX + 114, h, tries: C.tries(null) };
}
const SPEC = [["", "dir"], ["src", "dir", ""], ["src/a.rs", "file", "src"], ["src/b.rs", "file", "src"], ["mid", "dir", ""], ["mid/m.rs", "file", "mid"],
  ["tests", "dir", ""], ["tests/t.rs", "file", "tests"], ["docs", "dir", ""], ["docs/x.md", "file", "docs"], ["docs/y.md", "file", "docs"], ["Cargo.toml", "file", ""]];
const NOW = 1796731741000;
const proc = (id, name, color, places, more = {}) => ({ id, name, running: true, hue: color, parent: null, count: 1,
  trail: places.length ? [[places[places.length - 1][0], places[places.length - 1][2]]] : [], places, skipped: 0, ...more });
const pic = (procs, at = NOW, more = {}) => ({ at, seq: 1, procs, alerts: [], files: [], outside: [], ...more });
const walk = (el, out = []) => { const n = el?.node ?? el; if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kidsResolved ?? n.kids ?? []) walk(k, out); return out; };
const paths = el => walk(el).filter(n => n.kind === "path");
const callsOf = n => op(n, "path")?.[1]?.calls ?? [];
// The cable paths of colour COL drawn in EL (cubics), and every other path of that colour (trails: line_to only).
const cablesIn = (el, col) => paths(el).filter(n => paintOf(n)?.color === col && callsOf(n).some(c => c[0] === "cubic_bezier_to"));
const trailsIn = (el, col) => paths(el).filter(n => paintOf(n)?.color === col && !op(n, "path")[1].dash && callsOf(n).every(c => c[0] === "move_to" || c[0] === "line_to") && callsOf(n).length > 1);
const tails = (L, f, now, more = {}) => D.flowTails(L, f, { view: { z: 1 }, now, ...more });
// Steps flow FL from FROM to TO a frame (16 ms) at a time, as the monitor's frames would; then at TO.
function play(fl, from, to, each = null) { for (let t = from; t < to; t += 16) { fl.step(t); each?.(t); } fl.step(to); each?.(to); return to; }

// ---- a picture's places: the comet flies there in its turn (its first flight from its exit along its cable), the row
// lights when it gets there (its ripple and spark start then, not at the picture), the light waiting meanwhile ---------
if (on()) {
  const L = treeL(SPEC), tr = new Travel(), f = new Flow();
  const p1 = pic([proc("a", "cargo", hue("amber"), [["src/a.rs", "read", NOW - 10]])]);
  tr.take(p1, NOW);
  f.take(L, p1, NOW, { travel: tr });
  const c = f.cables.find(x => x.id === "a"), h = f.heads.get("a");
  assert(c && c.key === "src" && c.fly && !c.join, "a cable at once, its comet flying to src (the folder row holding src/a.rs)");
  assert.equal(f.ripples.length + f.sparks.length, 0, "no ripple or spark at the picture: they wait for the comet");
  assert(f.waits(NOW).get("src/a.rs") === Infinity, "src/a.rs's light waits while its comet is on the way");
  assert(f.due(NOW) === tr.due(NOW) && f.due(NOW) != null, "the flow's next moment is the travel's (the monitor's one timer)");
  const w0 = tr.where("a", NOW);
  assert(w0.how === "fly" && !w0.from && near(w0.a - w0.d, T.FLY_MS, 1e-6), `Auto: a comet from rest takes its first flight, FLY_MS (${w0.a - w0.d})`);
  const q = w0.d + (w0.a - w0.d) / 4, mid = w0.d + (w0.a - w0.d) / 2;
  play(f, NOW, q);
  const wq = F.cubicAt(c.exit, c.to, B.ease(0.25));
  assert(B.ease(0.25) < 0.2 && near(h.x, wq.x) && near(h.y, wq.y), "a quarter of the way in time: eased (slow off the mark)");
  play(f, q, mid);
  const want = F.cubicAt(c.exit, c.to, B.ease(0.5));
  assert(near(h.x, want.x) && near(h.y, want.y) && !h.landed, "mid-flight on its cable's curve from its exit, eased");
  const cab = cablesIn(tails(L, f, mid), c.color);
  assert(cab.length === 1 && callsOf(cab[0])[0][1] === c.exit.x && callsOf(cab[0]).at(-1)[1] === h.x && callsOf(cab[0]).at(-1)[2] === h.y, "its cable drawn from its exit to the head, this frame");
  assert.equal(f.ripples.length, 0, "still no ripple mid-flight");
  play(f, mid, w0.a + 8);
  const r = f.ripples.find(x => x.key === "src/a.rs");
  assert(r && r.start === w0.a && r.from === "src" && r.by === "a" && r.color === c.color, `the ripple from when the comet got there, down the guide from src (${r && r.start - w0.a})`);
  assert(f.sparks.some(s => s.key === "src/a.rs" && s.start === w0.a + F.RIPPLE_MS), "its spark once the ripple is over");
  assert(h.landed && h.x === c.to.x && h.y === c.to.y && f.plugged(f.cables[0]), "landed exactly just before src's input, plugged in");
  assert(f.waits(w0.a + 8).has("src/a.rs") && !f.waits(w0.a + F.RIPPLE_MS).has("src/a.rs"), "its light waits for the pulse, then not");
  // (Without a travel, FF's flow as before: the ripple replayed from the picture at once.)
  const g = new Flow(), Lg = treeL(SPEC);
  g.take(Lg, p1, NOW);
  assert(g.ripples.some(x => x.key === "src/a.rs" && x.start === NOW) && !g.cables[0].fly, "(no travel: FF's replay, unchanged)");
  // (An alert's place never waits: its row shows at once, the comet still going there in its turn.)
  const La = treeL(SPEC); La.row.get("Cargo.toml").sens = true;
  const ta = new Travel(), fa = new Flow();
  const pa = pic([proc("c", "cat", hue("cyan"), [["Cargo.toml", "read", NOW - 10]])], NOW, { alerts: [{ path: "Cargo.toml", proc: "c", at: NOW - 10 }] });
  ta.take(pa, NOW); fa.take(La, pa, NOW, { travel: ta });
  assert(fa.cables[0]?.fly && !fa.waits(NOW).has("Cargo.toml"), "an alert's row never waits (the comet flying there all the same)");
  pass("a picture's places: the comet's first flight from its exit along its cable (FLY_MS, eased), its cable redrawn from the exit to the head each frame; the ripple and spark when it gets there, the row's light waiting till its pulse (an alert's never)");
}

// ---- row to row: the head flies from its row's input to the next, bulging left of the tree, its trail fading behind;
// the next file in the same folder: no flight (the head stays), its ripple in its turn ----------------------------------
if (on()) {
  const L = treeL(SPEC), tr = new Travel(), f = new Flow();
  const p1 = pic([proc("a", "cargo", hue("amber"), [["src/a.rs", "read", NOW - 10]])]);
  tr.take(p1, NOW); f.take(L, p1, NOW, { travel: tr });
  let t = play(f, NOW, NOW + 1000);
  const h = f.heads.get("a"), from = { x: h.x, y: h.y };
  assert(h.landed && f.cables[0].key === "src", "(at src)");
  const p2 = pic([proc("a", "cargo", hue("amber"), [["docs/x.md", "write", t - 10]])], t);
  tr.take(p2, t); f.take(L, p2, t, { travel: tr });
  const c = f.cables[0], w = tr.where("a", t);
  assert(c.key === "docs" && c.fly && w.how === "fly" && w.from?.path === "src/a.rs", "flying from src to docs");
  let leftmost = Infinity, trailSeen = 0, order = true;
  t = play(f, t, w.a - 1, now => {
    leftmost = Math.min(leftmost, h.x);
    if (now > w.d + 100 && now < w.a - 30) {
      const el = tails(L, f, now), tr2 = trailsIn(el, c.color);
      trailSeen = Math.max(trailSeen, tr2.length);
      const o = tr2.map(n => paintOf(n).o);
      // (Drawn oldest first: each newer stretch at least as bright.)
      if (o.some((v, i) => i > 0 && v < o[i - 1] - 1e-9)) order = false;
      const cab = cablesIn(el, c.color);
      if (cab.length !== 1 || callsOf(cab[0]).at(-1)[1] !== h.x || callsOf(cab[0]).at(-1)[2] !== h.y) order = false;
    }
  });
  const to = c.to, R = F.reachOf(from, to);
  assert(leftmost < Math.min(from.x, to.x) - 0.25 * R, `the flight bulges left of both rows' inputs (${leftmost} vs ${Math.min(from.x, to.x)})`);
  assert(R < T.FLIGHT_REACH && R >= F.REACH_LEAST && near(R, Math.min(T.FLIGHT_REACH, Math.max(F.REACH_LEAST, F.REACH_K * Math.hypot(to.x - from.x, to.y - from.y)))), "a bulge with the way it goes (s02's reach at most)");
  assert(trailSeen >= 2 && order, `a trail behind it: its stretches, newer ones brighter, the cable to the head each frame (${trailSeen})`);
  {
    const el = tails(L, f, w.a - 40), o = trailsIn(el, c.color).map(n => paintOf(n).o);
    assert(o.length >= 2 && o[0] < o[o.length - 1], `its oldest stretch dimmer than its newest (${o})`);
  }
  t = play(f, t, w.a + 8);
  assert(f.ripples.some(r => r.key === "docs/x.md" && r.start === w.a && r.from === "docs"), "docs/x.md's ripple when it gets there");
  f.ripples = []; f.sparks = [];
  assert(f.heads.get("a").trail.length > 1 && f.moving(t), "landed, its trail still fading: frames go on");
  t = play(f, t, w.a + F.TRAIL_MS + 20);
  assert.equal(trailsIn(tails(L, f, t), c.color).length, 0, "the trail gone TRAIL_MS after it landed");
  assert(!f.heads.get("a").trail.length, "(its places with it)");
  // (Two files in one folder one after the other: one flight to it, none between them.)
  const t1 = play(f, t, t + 3000);
  const p3 = pic([proc("a", "cargo", hue("amber"), [["src/a.rs", "read", t1 - 200], ["src/b.rs", "read", t1 - 100]])], t1);
  tr.take(p3, t1); f.take(L, p3, t1, { travel: tr });
  const flights = new Set();
  let t2 = play(f, t1, t1 + 2500, now => { const hh = f.heads.get("a"); if (hh?.fly) flights.add(`${hh.fly.d}`); });
  assert.equal(flights.size, 1, `one flight to src, none from src/a.rs to src/b.rs (${flights.size})`);
  void t2;
  const r1 = f.ripples.length;
  void r1;
  pass("row to row: the head flies from row to row bulging left of them (a smaller bulge for a short way), its cable redrawn to it and a fading trail behind (gone TRAIL_MS after it lands); the next file in the same folder: no flight");
}

// ---- joins: a flying comet joins the cable plugged into its row's input when it gets there, landing where that join
// puts it (the plugged one makes room then); between layouts a landed cable lives on (its life is a layout's to say) ---
if (on()) {
  const L = treeL(SPEC), tr = new Travel(), f = new Flow();
  const p1 = pic([proc("a", "cargo", hue("amber"), [["src/a.rs", "read", NOW - 10]]), proc("b", "rustc", hue("pink"), [["docs/x.md", "read", NOW - 10]])]);
  tr.take(p1, NOW); f.take(L, p1, NOW, { travel: tr });
  let t = play(f, NOW, NOW + 1000);
  assert(f.joins.length === 0 && f.cables.every(c => !c.fly && c.head.landed), "(two lone cables, landed)");
  const p2 = pic([proc("a", "cargo", hue("amber"), [["src/a.rs", "read", NOW - 10]]), proc("b", "rustc", hue("pink"), [["src/b.rs", "write", t - 10]])], t);
  tr.take(p2, t); f.take(L, p2, t, { travel: tr });
  const b = f.cables.find(c => c.id === "b"), a = f.cables.find(c => c.id === "a"), wb = tr.where("b", t);
  assert(b.fly && b.key === "src" && f.joins.length === 0 && !a.join, "rustc flying to src: no join yet, cargo's head where it was");
  const land = { x: b.to.x, y: b.to.y };
  t = play(f, t, wb.a - 1);
  assert(f.joins.length === 0, "none while it flies");
  t = play(f, t, wb.a + 1);
  assert(f.joins.length === 1 && f.joins[0].key === "src" && b.join && a.join, "it joins when it gets there");
  assert(near(b.head.x, land.x, 1e-6) && near(b.head.y, land.y, 1e-6) && near(b.to.x, land.x, 1e-6), "landing where the join puts it (its place along its cable, worked out as it flew)");
  // (Past REST_MS with nothing new: the cables live on till the next layout says.)
  const later = wb.a + C.REST_MS + 500;
  t = play(f, t, later);
  assert.equal(f.cables.length, 2, "between layouts the cables live on");
  f.take(L, p2, later, { travel: tr });
  assert.equal(f.cables.length, 0, "the next layout: past REST_MS since they got there, gone");
  pass("joins: a flying comet joins the cable plugged into its row's input once there, landing where that join puts it; cables' lives are a layout's to say (between layouts they live on)");
}

// ---- jumps: past 50 queued the comet is put at its newest place at once, along a short dashed line fading over JUMP_MS;
// the places passed light quietly (no ripple); the hint's words say how many it skipped -------------------------------
if (on()) {
  const L = treeL(SPEC), tr = new Travel({ speed: 1 }), f = new Flow();
  const keys = ["src/a.rs", "mid/m.rs", "tests/t.rs", "docs/x.md"];
  let t = NOW, n = 0;
  const first = pic([proc("a", "rustc", hue("pink"), [["src/a.rs", "read", t - 10]])], t);
  tr.take(first, t); f.take(L, first, t, { travel: tr });
  let jumpAt = null, before = null;
  for (let k = 0; k < 40 && jumpAt == null; k++) {
    t += 100;
    const pl = [0, 1].map(i => [keys[(n + i) % keys.length], "read", t - 50 + i]);
    n += 2;
    const p = pic([proc("a", "rustc", hue("pink"), pl)], t);
    const h = f.heads.get("a");
    before = h ? { x: h.x, y: h.y } : null;
    tr.take(p, t); f.take(L, p, t, { travel: tr });
    if (f.jumps.length) jumpAt = t;
  }
  assert(jumpAt != null, "a jump once over 50 queued");
  const atJump = f.ripples.filter(r => r.start === jumpAt);
  assert(atJump.length === 1 && atJump[0].key === tr.trips.get("a").at.path, `at the jump one ripple, its newest place's; the ones passed none (${atJump.length})`);
  const j = f.jumps[0], c = f.cables[0], h = f.heads.get("a");
  assert(near(j.from.x, before.x, 1e-6) && near(j.from.y, before.y, 1e-6) && j.to.x === c.to.x && j.to.y === c.to.y && h.x === c.to.x && h.y === c.to.y && h.landed && !h.fly,
    "the head put at its newest place at once, the line from where it was");
  const J = f.takeJumps();
  assert(J.length === 1 && J[0].name === "rustc" && J[0].skipped >= 50 && f.takeJumps().length === 0, `the hint's jump: its name and how many it skipped (${J[0]?.skipped}), told once`);
  assert.equal(T.jumpWords(J[0].skipped), `skipped ${J[0].skipped} places to catch up`, "(travel.js's words)");
  const dashed = el => paths(el).filter(n => op(n, "path")[1].dash && paintOf(n).color === c.color);
  const d0 = dashed(tails(L, f, jumpAt + 1));
  assert(d0.length === 1 && callsOf(d0[0])[0][1] === j.from.x && callsOf(d0[0]).at(-1)[1] === j.to.x, "a short dashed line from where it was to where it is");
  const d1 = dashed(tails(L, f, jumpAt + F.JUMP_MS / 2));
  assert(d1.length === 1 && paintOf(d1[0]).o < paintOf(d0[0]).o, "fading");
  f.step(jumpAt + F.JUMP_MS + 1);
  assert(dashed(tails(L, f, jumpAt + F.JUMP_MS + 1)).length === 0 && f.jumps.length === 0, "gone after JUMP_MS");
  // (The ones passed: no ripples; the newest place's row its own.)
  assert(f.ripples.length <= 1, `the places passed light quietly: no ripple of their own (${f.ripples.length})`);
  pass("jumps: past 50 queued the head is put at its newest place at once with a short dashed line from where it was, fading over JUMP_MS; the places passed light without ripples; the hint gets the comet's name and how many it skipped");
}

// ---- "−N s": a comet over 2 s behind (a fixed speed) shows it in its process Inspector row (L.comets' behind) ---------
if (on()) {
  const L = treeL(SPEC), tr = new Travel({ speed: 1 }), f = new Flow();
  const p = pic([proc("a", "cargo", hue("amber"), [["src/a.rs", "read", NOW - 40], ["mid/m.rs", "read", NOW - 30], ["tests/t.rs", "read", NOW - 20], ["docs/x.md", "read", NOW - 10]])]);
  tr.take(p, NOW); f.take(L, p, NOW, { travel: tr });
  const row = () => L.comets.find(c => c.id === "a");
  assert.equal(row().behind, null, "at first: not behind");
  play(f, NOW, NOW + 2500);
  assert.equal(row().behind, "\u22123 s", `2.5 s on at one a second: "−3 s" (${row().behind})`);
  play(f, NOW + 2500, NOW + 6000);
  assert.equal(row().behind, null, "caught up: gone");
  const ins = (await imp("words")).inspectSpace({ space: { name: "x" }, procs: [p.procs[0]], alerts: [] }, NOW, { comets: [{ ...row(), behind: "\u22123 s" }] });
  assert.equal(ins.procs[0].behind, "\u22123 s", "the Inspector's row carries it");
  // (Auto never: the same places at Auto.)
  const tr2 = new Travel(), f2 = new Flow(), L2 = treeL(SPEC);
  tr2.take(p, NOW); f2.take(L2, p, NOW, { travel: tr2 });
  let worst = null;
  play(f2, NOW, NOW + 6000, () => { const b = L2.comets[0].behind; if (b) worst = b; });
  assert.equal(worst, null, "Auto is never over 2 s behind: no mark");
  pass("\"−N s\": a comet over 2 s behind at a fixed speed carries it on its process Inspector row (whole seconds), gone once it catches up; never at Auto");
}

// ---- bursts, fan (the default): the head waits, then flies to the newest folder while small comets with dotted trails
// leave its exit for every touched folder at once; each folder's files ripple as its small comet lands -------------------
if (on()) {
  const spec = [["", "dir"], ["f0", "dir", ""], ["f0/x", "file", "f0"], ["f0/y", "file", "f0"], ["f1", "dir", ""], ["f1/x", "file", "f1"],
    ["f2", "dir", ""], ["f2/x", "file", "f2"], ["f2/y", "file", "f2"], ["f2/z", "file", "f2"]];
  const L = treeL(spec), tr = new Travel(), f = new Flow();
  const places = [["f0/x", "read", NOW - 60], ["f0/y", "read", NOW - 50], ["f1/x", "read", NOW - 40], ["f2/x", "read", NOW - 30], ["f2/y", "read", NOW - 20], ["f2/z", "read", NOW - 10]];
  const p = pic([proc("g", "git", hue("pink"), places)]);
  tr.take(p, NOW); f.take(L, p, NOW, { travel: tr });
  assert(!f.cables.length || !f.cables[0].fly, "the head waits for the burst's turn (no flight before it)");
  let t = NOW;
  while (!f.plans.length && t < NOW + 3000) { t += 16; f.step(t); }
  const P = f.plans[0], c = f.cables.find(x => x.id === "g");
  assert(P && P.mode === "fan" && P.by === "g" && P.targets.map(x => x.key).join() === "f0,f1,f2", `a fan of the touched folders in first-touch order (${P?.targets.map(x => x.key)})`);
  assert(P.smalls.length === 3 && P.smalls.every(s => s.from.x === c.exit.x && s.from.y === c.exit.y && s.start === P.at && s.end === P.at + B.FAN_MS), "a small comet each, all leaving its exit at once, landing FAN_MS later");
  const wb = tr.where("g", t);
  assert(wb.how === "burst" && c.fly && c.key === "f2", "meanwhile its head flies to the newest folder, f2");
  const mid = P.at + B.FAN_MS / 2;
  play(f, t, mid);
  const el = tails(L, f, mid), dots = walk(el).filter(n => n.kind === "div" && op(n, "rounded_full") && op(n, "bg")?.[1]?.startsWith?.(c.color.slice(0, 7)));
  // (A small comet's head is drawn with its halo: the halos count them.)
  const small = Math.round(2 * D.SMALL_DOT * 100) / 100, head = Math.round(2 * B.SMALL_R * D.SMALL_HALO * 100) / 100;
  const sizes = dots.map(n => Math.round(opv(n, "size") * 100) / 100);
  assert(sizes.filter(s => s === small).length >= 6 && sizes.filter(s => s === head).length === 3, `mid-burst: round dots behind three small heads (${sizes.filter(s => s === small).length} dots, ${sizes.filter(s => s === head).length} heads)`);
  assert(!f.ripples.some(r => r.start <= mid), "no ripple before they land");
  const lands = f.ripples.filter(r => r.start === P.at + B.FAN_MS).map(r => r.key).sort();
  assert.deepEqual(lands, ["f0/x", "f0/y", "f1/x", "f2/x", "f2/y", "f2/z"], `each folder's files ripple as its small comet lands (${lands})`);
  assert(lands.every(k => f.waits(mid).has(k)), "their lights wait till then");
  t = play(f, mid, P.until + 20);
  assert(f.heads.get("g").landed && f.cables[0].key === "f2" && !f.cables[0].fly, "its head settled on the newest folder");
  const after = walk(tails(L, f, P.until + 20)).filter(n => n.kind === "div" && op(n, "rounded_full") && Math.round(opv(n, "size") * 100) / 100 === head);
  assert(after.length === 0, "landed: no small heads");
  const linger = walk(tails(L, f, P.until + F.LINGER_MS / 2)).filter(n => n.kind === "div" && op(n, "rounded_full") && Math.round(opv(n, "size") * 100) / 100 === small);
  assert(linger.length > 0, "their dotted trails linger a moment, fading");
  t = play(f, t, P.until + F.LINGER_MS + 20);
  assert(f.plans.length === 0, "then gone");
  pass("bursts, fan: the head waits its turn, then flies to the newest folder while small comets with dotted trails leave its exit for every touched folder at once; each folder's files ripple as they land (their lights wait); the trails linger, fading");
}

// ---- bursts, split: the head flies to the first folder; small comets hop from its input to the others -----------------
if (on()) {
  const spec = [["", "dir"], ["f0", "dir", ""], ["f0/x", "file", "f0"], ["f1", "dir", ""], ["f1/x", "file", "f1"], ["f2", "dir", ""], ["f2/x", "file", "f2"], ["f2/y", "file", "f2"]];
  const L = treeL(spec), tr = new Travel({ bursts: "split" }), f = new Flow();
  const places = [["f0/x", "read", NOW - 50], ["f1/x", "read", NOW - 40], ["f2/x", "read", NOW - 30], ["f2/y", "read", NOW - 20], ["f0/x", "write", NOW - 10]];
  const p = pic([proc("g", "git", hue("pink"), places)]);
  tr.take(p, NOW); f.take(L, p, NOW, { travel: tr });
  assert(f.cables[0]?.fly && f.cables[0].key === "f0", "the head flies to the first folder");
  let t = NOW;
  while (!f.plans.length && t < NOW + 3000) { t += 16; f.step(t); }
  const P = f.plans[0], inp = L.row.get("f0").inp;
  assert(P && P.mode === "split" && P.smalls.length === 2 && P.smalls.every(s => s.from.x === inp.x && s.from.y === inp.y && s.end === P.at + B.SPLIT_MS), "small comets hop from its input to the others");
  assert(f.ripples.some(r => r.key === "f0/x" && r.start === P.at) && f.ripples.some(r => r.key === "f2/y" && r.start === P.at + B.SPLIT_MS), "the first folder's files ripple at once, the others' as their small comets land");
  play(f, t, P.until + 20);
  assert(f.cables[0].key === "f0" && f.heads.get("g").landed, "its head stays on the first folder");
  pass("bursts, split: the head flies to the first folder (it stays), small comets hop from its input to the others; the first folder's files ripple at once, the others' as they land");
}

// ---- the pointing hook on every new element: fade("cable", id) and fade("proc", id) dim the trail, the jump's line and
// the small comets alike ((M3) by one level: PT's "cable" and "proc" are one level, so their product dimmed them twice) --
if (on()) {
  const spec = [["", "dir"], ["f0", "dir", ""], ["f0/x", "file", "f0"], ["f1", "dir", ""], ["f1/x", "file", "f1"], ["f2", "dir", ""], ["f2/x", "file", "f2"], ["f2/y", "file", "f2"], ["f2/z", "file", "f2"]];
  const L = treeL(spec), tr = new Travel(), f = new Flow();
  const pk = proc("g", "git", hue("pink"), [["f0/x", "read", NOW - 60], ["f1/x", "read", NOW - 50], ["f2/x", "read", NOW - 40], ["f2/y", "read", NOW - 30], ["f2/z", "read", NOW - 20]]);
  const am = proc("a", "cargo", hue("amber"), [["f0/x", "read", NOW - 10]]);
  tr.take(pic([pk, am]), NOW); f.take(L, pic([pk, am]), NOW, { travel: tr });
  let t = NOW, P = null;
  while (!(P = f.plans[0]) && t < NOW + 3000) { t += 16; f.step(t); }
  const mid = P.at + B.FAN_MS / 2;
  play(f, t, mid);
  // (A trail of the other comet's, made up on its head: as a flight leaves it.)
  const ha = f.heads.get("a");
  ha.trail = [{ x: ha.x - 60, y: ha.y - 40, t: mid - 200 }, { x: ha.x - 30, y: ha.y - 20, t: mid - 100 }, { x: ha.x, y: ha.y, t: mid - 10 }];
  f.jumps.push({ id: "a", color: hue("amber"), from: { x: 100, y: 100 }, to: { x: 300, y: 200 }, at: mid - 10, until: mid - 10 + F.JUMP_MS });
  const fade = (k, r) => (k === "cable" || k === "proc") && r === "a" ? 0.22 : (k === "cable" || k === "proc") && r === "g" ? 0.5 : 1;
  const lit = tails(L, f, mid), faded = tails(L, f, mid, { fade });
  const tA = trailsIn(lit, hue("amber")).map(n => paintOf(n).o), tF = trailsIn(faded, hue("amber")).map(n => paintOf(n).o);
  // ((M3) Each at its process's level once: about 0.22 of its lit brightness (in steps of 1/50), never 0.22 x 0.22.)
  const once = (o, l) => Math.abs(o - l * 0.22) <= 0.021;
  assert(tA.length > 0 && tA.length === tF.length && tF.every((o, i) => once(o, tA[i])), `the trail with its cable's fade, once (${tA} -> ${tF})`);
  const jd = el => paths(el).filter(n => op(n, "path")[1].dash).map(n => paintOf(n).o)[0];
  assert(once(jd(faded), jd(lit)), `the jump's line too (${jd(lit)} -> ${jd(faded)})`);
  const pinkDots = el => walk(el).filter(n => n.kind === "div" && op(n, "rounded_full") && op(n, "bg")?.[1]?.startsWith?.(hue("pink").slice(0, 7))).map(n => parseInt(op(n, "bg")[1].slice(7, 9), 16));
  const dL = pinkDots(lit), dF = pinkDots(faded);
  assert(dL.length > 0 && dL.length === dF.length && dF.every((a, i) => Math.abs(a - dL[i] * 0.5) <= 6), `the small comets and their dots too, at their process's level once (${dL.slice(0, 4)} -> ${dF.slice(0, 4)})`);
  pass("the pointing hook on the new elements: a comet's trail, its jump's line and its small comets at its process's level once (fade(\"cable\", id): one level with \"proc\")");
}

// ---- the monitor: every picture into the travel (held ones during a gesture too), the poll's --after (the call for the
// current picture at once too, without a wait), the one timer, follow frame by frame, a row's light and the "−N s" ------
const scene = JSON.parse(readFileSync(join(HERE, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const scenePic = i => ({ ...JSON.parse(JSON.stringify(scene[i])), comet: 1, kind: "picture" });
const treeWorld = async (o = {}) => { const w = await world({ pics: [scenePic(scene.length - 1)], map: "tree", whole: false, pin: false, ...o }); await w.frame(); return w; };
const nexts = w => w.core.calls.filter(c => c[0] === "next");
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const flowTimers = w => w.h.timers.filter(t => !t.cancelled && /flowWait/.test(String(t.fn))).length;

if (on()) {
  const w = await treeWorld(), m = w.monitor();
  assert(m.travel && m.flow.travel === m.travel && m.travel.trips.size > 0, "tree mode: the monitor's travel, given to the flow, the picture's places in it");
  const seq = m.seq;
  // (A change of the folders to unfold asks for the current picture at once: it names the picture it has, no wait.)
  const n0 = nexts(w).length;
  S.call(w.root, "event", () => m.askNow());
  await w.frame(); await w.frame(10);
  const asked = nexts(w).slice(n0);
  assert(asked.length >= 1 && asked[0][asked[0].indexOf("--after") + 1] === String(seq) && asked[0][asked[0].indexOf("--wait") + 1] === "0", `the call at once names the picture it has (--after ${seq}) and waits 0 s: ${asked[0]?.join(" ")}`);
  noErrors(w);
}
if (on()) {
  // (A picture held during a gesture: its places in the travel at once, as is a newer one replacing it; the next call
  // names the newest.)
  const w = await treeWorld({ pics: [scenePic(1)] }), m = w.monitor();
  const drag = m.canvas.busy;
  m.canvas.busy = () => true;
  const p2 = scenePic(2), p3 = scenePic(3);
  w.core.push(p2);
  await w.frame(); await w.frame(10);
  assert(m.held?.pic.seq === p2.seq && m.pic.seq === scene[1].seq, "held during the gesture");
  const queued = () => new Set([...m.travel.trips.values()].flatMap(q => [q.at?.path, ...q.queue.flatMap(e => e.burst ? e.burst.places.map(x => x.path) : [e.path])]).filter(Boolean));
  const seen2 = [...m.travel.trips.values()].map(q => q.seenT).reduce((a, b) => Math.max(a, b), -Infinity);
  const want2 = Math.max(...p2.procs.flatMap(pr => (pr.places ?? []).map(x => x[2])));
  assert(seen2 === want2, `the held picture's places taken by the travel at once (${seen2} vs ${want2})`);
  w.core.push(p3);
  await w.frame(); await w.frame(10);
  const want3 = Math.max(...p3.procs.flatMap(pr => (pr.places ?? []).map(x => x[2])));
  const seen3 = [...m.travel.trips.values()].map(q => q.seenT).reduce((a, b) => Math.max(a, b), -Infinity);
  assert(m.held?.pic.seq === p3.seq && seen3 === want3, "a newer one replacing it: its places taken too, none lost");
  void queued;
  const last = nexts(w).at(-1);
  assert.equal(last[last.indexOf("--after") + 1], String(p3.seq), "the loop's next call names the newest held picture (no call made at once again and again)");
  m.canvas.busy = drag;
  noErrors(w);
  pass("the monitor: tree mode's travel given to the flow; every picture into it as it comes, one held during a gesture and the newer one replacing it alike (none of their places lost); every poll names the picture it has (--after), the call for the current picture at once with no wait");
}
if (on()) {
  // (One timer at most while comets fly and bursts play; none when nothing moves; the travel's due moment its one timer.)
  const w = await treeWorld(), m = w.monitor();
  let most = 0;
  for (let k = 0; k < 600 && (flowTimers(w) || m.flow.moving(m.flow.now) || m.flow.due(m.flow.now) != null); k++) { await w.frame(16); most = Math.max(most, flowTimers(w)); }
  assert(most === 1, `one timer at most (${most})`);
  assert(flowTimers(w) === 0 && !m.flow.moving(m.flow.now) && m.flow.due(m.flow.now) === null, "still, nothing due: no timer");
  // (Nothing moving but the travel says when something will (a comet resting till its turn, a hidden one's arrival):
  // the one timer for that moment, none for nothing; the frame then steps the travel.)
  const F0 = m.flow, mv = F0.moving.bind(F0), du = F0.due.bind(F0);
  const at = m.now() + 700;
  F0.moving = () => false;
  F0.due = () => at;
  S.call(w.root, "event", cx => m.flowNext(cx));
  const cb = w.h.timers.filter(t => !t.cancelled && /flowWait/.test(String(t.fn)));
  assert(cb.length === 1 && Math.abs(cb[0].at - (w.h.clock + 700)) <= 17, `resting till its turn: one timer for that moment (${cb[0] && cb[0].at - w.h.clock} ms on)`);
  let stepped = null, drawnTails = 0;
  const st = F0.step.bind(F0), tp = m.mapPart.tails, tsp = tp.set_props.bind(tp);
  F0.step = now => { stepped = now; return st(now); };
  F0.due = () => null;
  // (That frame alone, its draws counted: the timer's own callback run at its time.)
  cb[0].cancelled = true;
  await S.advance(700);
  await w.frame();
  tp.set_props = k => { drawnTails++; return tsp(k); };
  S.call(w.root, "event", cx => cb[0].fn(cx));
  tp.set_props = tsp;
  await w.frame(20);
  assert(stepped != null && stepped >= at - 1 && flowTimers(w) === 0, "then the frame steps the travel; nothing more due: no timer");
  assert.equal(drawnTails, 0, "a frame that changed nothing drawn draws nothing");
  // (A jump told by the flow: the hint line says it, with the comet's name.)
  F0.jumped.push({ id: "x", name: "rustc", skipped: 51 });
  F0.moving = () => true;
  S.call(w.root, "event", cx => m.flowNext(cx));
  await w.frame(20);
  F0.moving = () => false;
  await w.frame(20);
  assert(text(w.byId("comet-hint")).includes("rustc skipped 51 places to catch up"), `the hint line: ${text(w.byId("comet-hint")).slice(0, 80)}`);
  F0.moving = mv; F0.due = du; F0.step = st;
  noErrors(w);
  pass("the timer: one at most while comets fly and bursts play, none once nothing moves or is due; a comet resting till its next place's time: the one timer for that moment, no frames meanwhile");
}

if (on() && obsolete2b("fxj.mjs: follow, frame by frame, the free map's view going with the flying head (tree mode scrolls the list: monitor.followTo)")) {
  // (Follow, frame by frame: the comet followed keeps to the middle of the view while its head flies, not only as a
  // picture comes (FF's and M1's left item).)
  const w = await treeWorld(), m = w.monitor(), cv = m.canvas;
  // (The scene's last picture has every program ended: follow takes the picked comet.)
  m.sel = `circle:${m.flow.cables[0].id}`;
  S.call(w.root, "event", cx => cv.setFollow(true, cx));
  await w.frame(); await w.frame(400);
  const c = cv.aimAt(m.L, Date.now());
  assert(c && c.id === m.flow.cables[0].id, "(a comet followed: the picked one)");
  const here = m.L.row.get(m.flow.byId.get(c.id).key), far = m.L.rows.filter(r => r.kind === "dir" && r.inp).sort((a, b) => Math.abs(b.y - here.y) - Math.abs(a.y - here.y))[0];
  const file = m.L.rows.find(r => r.parent === far.key && r.kind === "file") ?? far;
  const nx = scenePic(scene.length - 1), t0 = m.now();
  nx.seq += 1; nx.at = t0;
  for (const p of nx.procs) { p.places = []; p.skipped = 0; }
  const pr = nx.procs.find(p => p.id === c.id);
  pr.running = true; pr.places = [[file.path, "read", t0 - 5]]; pr.trail = [[file.path, t0 - 5]];
  w.core.push(nx);
  await w.frame(); await w.frame(5);
  const off = () => m.flow.heads.get(c.id)?.fly && m.flow.byId.get(c.id)?.key === far.key;
  for (let k = 0; k < 250 && !off(); k++) await w.frame(16);
  const h = m.flow.heads.get(c.id), goals = new Set(), during = [];
  assert(off(), "its head flies off to a far row");
  const g0 = JSON.stringify(cv.goal());
  for (let k = 0; k < 120 && (h.fly || cv.glide); k++) { await w.frame(16); if (h.fly) { goals.add(JSON.stringify(cv.goal())); during.push(1); } }
  assert(during.length > 3 && [...goals].some(g => g !== g0), `the view's goal moved while the head flew (${goals.size} goals in ${during.length} frames)`);
  const F = cv.free(), z = cv.v.z, sx = (h.x - cv.v.x) * z - F.x, sy = (h.y - cv.v.y) * z - F.y, lo = (1 - 0.5) / 2, hi = (1 + 0.5) / 2;
  assert(sx >= F.w * lo - 2 && sx <= F.w * hi + 2 && sy >= F.h * lo - 2 && sy <= F.h * hi + 2, `landed in the middle of the view (${Math.round(sx)}, ${Math.round(sy)} of ${Math.round(F.w)} x ${Math.round(F.h)})`);
  S.call(w.root, "event", cx => cv.setFollow(false, cx));
  noErrors(w);
  pass("follow, frame by frame: as the followed comet's head flies the view goes with it (its goal moving each frame of the flight), the head landing in the middle; not only as a picture comes");
}
if (on() && obsolete2b("fxj.mjs: a row's light waiting for its comet outside the free map's region, drawn when the view comes to it (no region in tree mode: the list builds the rows around the view)")) {
  // (A row's light waiting for its comet when the row was never drawn before (outside the region): drawn as before (plain)
  // when the view comes to it, lit when the pulse arrives; one still outside then, lit when the view gets there.)
  const w = await treeWorld(), m = w.monitor(), cv = m.canvas;
  for (let k = 0; k < 600 && (flowTimers(w) || m.flow.moving(m.flow.now)); k++) await w.frame(16);
  const rows = m.L.rows.filter(r => r.kind === "file" && !r.sens && r.parent != null);
  const R = rows[rows.length - 1], R2 = rows[rows.length - 2], P = m.flow.cables[0]?.pr ?? m.pic.procs.find(p => p.running);
  const at = async v => { S.call(w.root, "event", cx => cv.set(v, cx, true)); return w.frame(); };
  await at({ x: 0, y: 0, z: 4 });
  assert(!w.byId(R.id) && !w.byId(R2.id), "(both rows outside the region, never drawn there)");
  m.rowsWas.delete(R.key); m.rowsWas.delete(R2.key);
  const nx = scenePic(scene.length - 1), t0 = m.now();
  nx.seq += 1; nx.at = t0;
  for (const p of nx.procs) { p.places = []; p.skipped = 0; }
  const pr = nx.procs.find(p => p.id === P.id);
  pr.running = true; pr.places = [[R.path, "write", t0 - 30], [R2.path, "write", t0 - 20]]; pr.trail = [[R2.path, t0 - 20]];
  w.core.push(nx);
  await w.frame(); await w.frame(5);
  const color = C.tries && m.L.row.get(R.key).color, litOf = col => LK.mix(LK.CARD_STROKE, col, 0.75);
  assert(color && m.flow.waits(m.flow.now).has(R.key) && m.flow.waits(m.flow.now).has(R2.key), "both wait for the comet, lit by the picture");
  await at({ x: R.x - 40, y: R.y - 60, z: 4 });
  // ((M3) A row's frame is in its life div (LF), `life:<key>`, inside the row's own div.)
  const lifeIn = key => { const n = w.byId(`row:${key}`); return (n?.kidsResolved ?? n?.kids ?? []).find(x => S.idOf(x) === `life:${key}`) ?? null; };
  const fr = () => opv(lifeIn(R.key), "border_color");
  assert(w.byId(R.id) && fr() !== litOf(color), `brought into view while it waits: drawn as before (plain): ${fr()}`);
  for (let k = 0; k < 400 && m.flow.waits(m.flow.now).has(R.key); k++) await w.frame(16);
  await w.frame();
  assert.equal(fr(), litOf(color), "lit when its pulse arrives (the world drawn again in the flow's frame)");
  for (let k = 0; k < 400 && m.flow.waits(m.flow.now).has(R2.key); k++) await w.frame(16);
  await at({ x: R2.x - 40, y: R2.y - 60, z: 4 });
  assert.equal(opv(lifeIn(R2.key), "border_color"), litOf(m.L.row.get(R2.key).color), "one still outside when its pulse arrived: lit when the view gets there");
  noErrors(w);
  pass("a row's light waiting for its comet, never drawn before (outside the region): drawn as before when the view comes to it, lit when its pulse arrives; one outside then lit once in view");
}
if (on()) {
  // (Settings: Travel speed and Bursts read from shared comet.travel and comet.bursts (Auto and fan when absent), a change
  // applied to the travel going on; a comet over 2 s behind shows "−N s" in its process Inspector row.)
  const w = await treeWorld(), m = w.monitor();
  assert(m.travel.speed === "auto" && m.travel.bursts === "fan", "Auto and fan at first");
  S.setShared("comet.travel", 1);
  S.setShared("comet.bursts", "split");
  await w.frame(); await w.frame(20);
  assert(m.travel.speed === 1 && m.travel.bursts === "split", `a change taken by the travel (${m.travel.speed}, ${m.travel.bursts})`);
  const nx = scenePic(scene.length - 1), t0 = m.now();
  nx.seq += 1; nx.at = t0;
  const busy = nx.procs.find(p => m.flow.byId.has(p.id)) ?? nx.procs.find(p => !p.outside);
  for (const p of nx.procs) { p.places = []; p.skipped = 0; }
  busy.running = true;
  const fl = m.L.rows.filter(r => r.kind === "file" && !r.sens).slice(0, 4);
  busy.places = fl.map((r, i) => [r.path, "read", t0 - 40 + i * 10]);
  // (Nothing else drawing the Inspector again meanwhile (the once-a-second loop off, its last turn let go by): the flow's
  // frames do as the mark changes.)
  const wm = m.warm.bind(m), tk = m.ticking.bind(m);
  m.warm = () => false; m.ticking = () => false;
  w.core.push(nx);
  await w.frame(); await w.frame(5);
  await w.frame(1100);
  const markNow = () => { const el = w.byId(`insp-proc:${busy.id}`); const mm = (el ? text(el) : "").match(/\u2212\d+ s/); return mm ? mm[0] : null; };
  const m0 = markNow();
  let mark = null;
  for (let k = 0; k < 250 && !mark; k++) { await w.frame(16); const mk = markNow(); if (mk && mk !== m0) mark = mk; }
  assert(mark, `at one a second, a comet over 2 s behind: "−N s" on its Inspector row, kept up between pictures (${m0} -> ${mark})`);
  m.warm = wm; m.ticking = tk;
  S.setShared("comet.travel", null); S.setShared("comet.bursts", null);
  await w.frame(); await w.frame(20);
  assert(m.travel.speed === "auto" && m.travel.bursts === "fan", "cleared: Auto and fan again");
  noErrors(w);
  pass("settings: Travel speed (comet.travel) and Bursts (comet.bursts) read with their defaults (Auto, fan), a change taken by the travel going on; \"−N s\" drawn on the process Inspector row of a comet over 2 s behind");
}

if (on()) {
  // (The lead's CPU run: an answer that is the picture shown again (a 20 s wait ran out, nothing new) lays nothing out and
  // draws nothing again; one asked for other folders, a new seq or a changed space is taken.)
  const w = await treeWorld(), m = w.monitor();
  for (let k = 0; k < 600 && (flowTimers(w) || m.flow.moving(m.flow.now)); k++) await w.frame(16);
  const L0 = m.L, pic0 = m.pic, seq0 = m.seq;
  let refreshed = 0, laid = 0;
  const rf = m.refresh.bind(m), rl = m.relayout.bind(m), tl = m.treeLay.bind(m);
  m.refresh = (what, cx) => { if (what?.map) refreshed++; return rf(what, cx); };
  m.treeLay = (...a) => { laid++; return tl(...a); };
  const n0 = nexts(w).length;
  w.core.timeout();
  await w.frame(); await w.frame(10);
  assert(nexts(w).length > n0 - 1 && m.pic === pic0 && m.L === L0 && m.seq === seq0 && refreshed === 0 && laid === 0, `the wait's answer, the same picture: nothing laid out or drawn (${refreshed} map refreshes, ${laid} layouts)`);
  assert(m.now() >= w.h.clock - 1, "(its clock follows)");
  // (A new seq: taken.)
  const nx = scenePic(scene.length - 1);
  nx.seq += 1;
  w.core.push(nx);
  await w.frame(); await w.frame(10);
  assert(m.seq === nx.seq && laid >= 1 && refreshed >= 1, "a new picture: laid out and drawn");
  // (The same seq with the space changed (closed elsewhere, the mark): taken.)
  const sp = scenePic(scene.length - 1);
  sp.seq = nx.seq; sp.space = { ...sp.space, always: !sp.space?.always };
  const l1 = laid;
  w.core.push(sp);
  w.core.timeout();
  await w.frame(); await w.frame(10);
  assert(laid > l1, "the same seq, its space changed: taken");
  // (The same seq asked for other folders (a folder to unfold): taken.)
  const l2 = laid, deep0 = new Set(m.nav.deep), k0 = nexts(w).length;
  m.nav.deep.add("target");
  S.call(w.root, "event", () => m.askNow());
  await w.frame(); await w.frame(10);
  const call = nexts(w).slice(k0).find(c => c.includes("--unfold"));
  assert(call && laid > l2, `the same seq asked for other folders: taken (${call?.join(" ")}, ${laid - l2} layouts)`);
  m.nav.deep = deep0;
  m.refresh = rf; m.relayout = rl; m.treeLay = tl;
  noErrors(w);
  pass("an answer that is the picture shown again (a wait ran out with nothing new): nothing laid out or drawn, its clock followed; a new seq or a changed space taken as before");
}

if (on()) {
  // (Boxes first, then Map: tree: the travel made then takes the picture shown, its places queued.)
  const w = await world({ pics: [scenePic(scene.length - 1)], map: "boxes", whole: false, pin: false }), m = w.monitor();
  await w.frame();
  assert(!m.travel && m.L.mode !== "tree", "boxes mode: no travel");
  S.setShared("comet.map", "tree");
  await w.frame(); await w.frame(20);
  assert(m.L.mode === "tree" && m.travel && m.travel.trips.size > 0 && m.flow.travel === m.travel, "Map: tree: a travel, the picture shown in it");
  S.setShared("comet.map", "boxes");
  await w.frame(); await w.frame(20);
  assert(m.L.mode !== "tree" && !m.travel, "boxes again: none");
  noErrors(w);
  pass("Map: tree after boxes: a travel made then takes the picture shown (its places queued); boxes again: none");
}

console.log(`\n${passed} sections passed`);
