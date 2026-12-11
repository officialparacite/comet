// Travelling comets and bursts (part FX of the flow redesign, contract.md "Started early"): travel.js's queues, speeds,
// jumps, alerts and "−N s", and bursts.js's fan and split plans, on made-up pictures and the fixtures' answers. Pure
// modules: no Herdr, no stub needed (they import look.js only).
//   node tests/mod/fx.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-fx.json)
import assert from "node:assert/strict";
import { obsolete } from "./harness.mjs";
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const HERE = new URL(".", import.meta.url).pathname;
const MOD = process.env.COMET_MOD ?? join(HERE, "..", "..", "mod", "mods", "comet");
const pass = s => console.log(`PASS: ${s}`);
// The mod's files as ES modules in a folder of their own (the mod's files are .js without a package type).
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-fx."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
for (const f of ["look.js", "travel.js", "bursts.js"]) {
  const src = readFileSync(join(MOD, f), "utf8");
  writeFileSync(join(RUN, f.replace(/\.js$/, ".mjs")), src.replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"'));
}
const imp = n => import(pathToFileURL(join(RUN, `${n}.mjs`)).href);
const T = await imp("travel"), B = await imp("bursts"), LK = await imp("look");
const { Travel } = T;

const NOW = 1796731741000;
const pr = (id, places, more = {}) => ({ id, name: id, running: true, places, skipped: 0, ...more });
const pic = (procs, more = {}) => ({ at: NOW, procs, alerts: [], files: [], outside: [], ...more });
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
// Every arrival from FROM to TO in steps of MS (a frame's worth), as the monitor's frames would ask.
function run(tr, from, to, ms = 16) { const out = []; for (let t = from; t <= to; t += ms) out.push(...tr.step(t)); out.push(...tr.step(to)); return out; }

// ---- pure: travel.js and bursts.js import only look.js and each other (no Herdr calls) ----
{
  for (const f of ["travel.js", "bursts.js"]) {
    const src = readFileSync(join(MOD, f), "utf8");
    const from = [...src.matchAll(/from "([^"]+)"/g)].map(m => m[1]);
    assert(from.every(x => ["./look.js", "./bursts.js", "./travel.js"].includes(x)), `${f} imports only comet's pure files (${from.join(", ")})`);
    assert(!/\bherdr\b|gpui|cx\.|notify|spawn\(/.test(src.replace(/^\s*\/\/.*$/gm, "")), `${f} makes no Herdr calls`);
  }
  pass("travel.js and bursts.js are pure: they import look.js (and each other) only");
}

// ---- the settings: Travel speed (Auto | 1 | 2 | 4 | 8, Auto at first) and Bursts (fan | split, fan at first) ----
{
  assert.equal(T.SPEED_KEY, "comet.travel");
  assert.deepEqual([...T.SPEEDS], ["auto", 1, 2, 4, 8]);
  assert.equal(T.speedOf(undefined), "auto");
  for (const v of [1, 2, 4, 8, "auto"]) assert.equal(T.speedOf(v), v);
  for (const v of [3, "2", 0, null, "fast", 16]) assert.equal(T.speedOf(v), "auto", `${v} is no speed`);
  assert.equal(T.speedWord("auto"), "Auto");
  assert.equal(T.speedWord(4), "4 a second");
  assert.equal(B.BURSTS_KEY, "comet.bursts");
  assert.deepEqual([...B.BURSTS], ["fan", "split"]);
  assert.equal(B.burstsOf(undefined), "fan");
  assert.equal(B.burstsOf("split"), "split");
  for (const v of ["spray", 1, null]) assert.equal(B.burstsOf(v), "fan");
  // (The contract's numbers: about 1 s and 2 s behind, 50 queued, 5 places a burst, "−N s" over 2 s; s05's 1.2 s and 1.3 s.)
  assert.deepEqual([T.QUEUE_MAX, T.EASY_MS, T.MOST_MS, T.MARK_MS, B.BURST_AT, B.FAN_MS, B.SPLIT_MS], [50, 1000, 2000, 2000, 5, 1200, 1300]);
  assert.equal(new Travel().speed, "auto");
  assert.equal(new Travel().bursts, "fan");
  pass("settings: Travel speed (comet.travel) Auto at first, 1, 2, 4, 8; Bursts (comet.bursts) fan at first, split");
}

// ---- a queue in order, each place taken off when the comet gets there (2 a second: each flight 500 ms) ----
{
  const tr = new Travel({ speed: 2 });
  tr.take(pic([pr("p", [["src/a.rs", "read", NOW - 300], ["src/b.rs", "write", NOW - 200], ["docs/x.md", "new", NOW - 100]])]), NOW);
  assert.equal(tr.trips.get("p").queue.length, 3);
  assert.deepEqual(tr.step(NOW), [], "nothing reached yet");
  const w = tr.where("p", NOW + 250);
  assert.equal(w.how, "fly");
  assert.equal(w.from, null, "the first flight leaves from its exit");
  assert.equal(w.to.path, "src/a.rs");
  assert(near(w.u, 0.5), `half way after 250 ms (${w.u})`);
  assert(tr.moving(NOW + 250));
  assert.equal(tr.behind("p", NOW + 250), 550, "behind: how long ago its next place happened");
  const a1 = tr.step(NOW + 500);
  assert.deepEqual(a1.map(a => [a.path, a.did, a.at, a.how]), [["src/a.rs", "read", NOW + 500, "fly"]]);
  assert.equal(tr.trips.get("p").queue.length, 2, "taken off on arrival");
  const w2 = tr.where("p", NOW + 750);
  assert.equal(w2.from.path, "src/a.rs");
  assert.equal(w2.to.path, "src/b.rs");
  const rest = run(tr, NOW + 516, NOW + 1600);
  assert.deepEqual(rest.map(a => [a.path, a.at]), [["src/b.rs", NOW + 1000], ["docs/x.md", NOW + 1500]]);
  assert.equal(tr.trips.get("p").queue.length, 0);
  assert.equal(tr.behind("p", NOW + 1600), 0, "nothing queued: not behind");
  const w3 = tr.where("p", NOW + 1600);
  assert.equal(w3.how, "rest");
  assert.equal(w3.to.path, "docs/x.md");
  assert(!tr.moving(NOW + 1600));
  assert.equal(tr.due(NOW + 1600), null);
  pass("queue: places in order, one each 1/speed s, taken off on arrival; the first flight from its exit; at rest after");
}

// ---- a place already taken isn't taken again (an asap picture repeats one) ----
{
  const tr = new Travel({ speed: 8 });
  const p1 = pic([pr("p", [["a", "read", NOW - 50], ["b", "read", NOW - 20]])]);
  tr.take(p1, NOW);
  tr.take(p1, NOW + 10);
  assert.equal(tr.trips.get("p").queue.length, 2, "the same picture twice: nothing more");
  tr.take(pic([pr("p", [["b", "read", NOW - 20], ["c", "read", NOW - 20], ["d", "read", NOW - 10]])]), NOW + 20);
  assert.deepEqual(tr.trips.get("p").queue.map(e => e.path), ["a", "b", "c", "d"], "same ms, another path: taken; same ms and path: not");
  tr.take(pic([pr("p", [["e", "read", NOW - 30]])]), NOW + 30);
  assert.equal(tr.trips.get("p").queue.length, 4, "older than the newest taken: not taken");
  pass("dedupe: a place taken once (older, or the same ms and path) isn't queued again");
}

// ---- Auto: real timing when it can (the gaps between places kept; the head sets off FLY_MS before, or rests) ----
{
  const tr = new Travel();
  tr.take(pic([pr("p", [["a", "read", NOW - 200], ["b", "read", NOW - 150], ["c", "read", NOW - 50]])]), NOW);
  const got = run(tr, NOW, NOW + 600);
  // (Its lag: 200 ms late plus its first flight, FLY_MS: each place 550 ms after it happened.)
  assert.deepEqual(got.map(a => [a.path, a.at - NOW]), [["a", 350], ["b", 400], ["c", 500]], "real gaps, 550 ms behind");
  const tr2 = new Travel();
  tr2.take(pic([pr("p", [["a", "read", NOW - 100], ["b", "read", NOW - 50]])]), NOW);
  tr2.step(NOW + 100);
  tr2.take(pic([pr("p", [["c", "read", NOW + 390]])]), NOW + 395);
  const g2 = run(tr2, NOW + 100, NOW + 900);
  assert.deepEqual(g2.map(a => [a.path, a.at - NOW]), [["a", 350], ["b", 400], ["c", 840]], "a place queued while it travels keeps the comet's lag");
  const r = new Travel();
  r.take(pic([pr("p", [["a", "read", NOW - 100], ["b", "read", NOW - 50]])]), NOW);
  r.step(NOW + 100);
  r.take(pic([pr("p", [["c", "read", NOW + 390]])]), NOW + 395);
  r.step(NOW + 450);
  assert.equal(r.where("p", NOW + 450).how, "rest", "at b until it must set off");
  assert.equal(r.where("p", NOW + 450).to.path, "b");
  assert.equal(r.due(NOW + 450), NOW + 490, "its next moment: setting off FLY_MS before c");
  const f = r.where("p", NOW + 665);
  assert.equal(f.how, "fly");
  assert(near(f.u, 0.5), `half way to c (${f.u})`);
  pass("Auto: real gaps between places, behind by how late its first place came plus one flight; rests, then sets off FLY_MS before");
}

// ---- Auto: faster than real while over EASY_MS behind, never over MOST_MS (older places passed) ----
{
  const tr = new Travel();
  tr.take(pic([pr("p", [["a", "read", NOW - 1600], ["b", "read", NOW - 1500], ["c", "read", NOW - 1400], ["d", "read", NOW - 1300]])]), NOW);
  const got = run(tr, NOW, NOW + 3000, 8);
  assert.equal(got.length, 4);
  const lags = got.map(a => a.at - a.t), gaps = got.slice(1).map((a, i) => a.at - got[i].at);
  assert(lags.every((l, i) => l <= 2000 && l > 1000 && (i === 0 || l < lags[i - 1])) && lags[3] < 1700, `the lag eases back toward 1 s (${lags.map(Math.round)})`);
  assert(gaps.every(g => g < 100), `faster than real: 100 ms apart in real time (${gaps.map(Math.round)})`);
  const late = new Travel();
  late.take(pic([pr("p", [["a", "read", NOW - 5000], ["b", "read", NOW - 4000], ["c", "read", NOW - 1900], ["d", "read", NOW - 1500]])]), NOW);
  const g2 = run(late, NOW, NOW + 3000, 8);
  assert.deepEqual(g2.slice(0, 2).map(a => [a.path, a.at, a.how]), [["a", NOW, "pass"], ["b", NOW, "pass"]], "over 2 s behind: passed at once");
  assert(g2.every(a => a.at - a.t <= 2000 || a.how === "pass"), "never over 2 s behind");
  assert(g2.slice(2).every(a => a.how === "fly"), "the rest flown");
  const one = new Travel();
  one.take(pic([pr("p", [["a", "read", NOW - 5000], ["b", "read", NOW - 1900]])]), NOW);
  one.step(NOW);
  assert(one.behind("p", NOW) <= 2000, `Auto is never over 2 s behind (${one.behind("p", NOW)})`);
  assert.equal(one.mark("p", NOW), null, "so it never shows −N s");
  pass("Auto: faster than real while over 1 s behind (the lag easing back), never over 2 s (older places passed), no −N s");
}

// ---- a fixed speed falls behind: −N s in its Inspector row once over 2 s ----
{
  assert.equal(T.markOf(2000), null);
  assert.equal(T.markOf(2001), "\u22122 s");
  assert.equal(T.markOf(3000), "\u22123 s");
  assert.equal(T.markOf(12600), "\u221213 s");
  const tr = new Travel({ speed: 1 });
  tr.take(pic([pr("p", [["a", "read", NOW - 40], ["b", "read", NOW - 30], ["c", "read", NOW - 20], ["d", "read", NOW - 10]])]), NOW);
  run(tr, NOW, NOW + 2500, 50);
  assert.equal(tr.mark("p", NOW + 2500), "\u22123 s", "c happened 2.52 s ago: −3 s");
  assert.equal(tr.behind("p", NOW + 2500), 2520);
  assert.equal(T.markOf(tr.behind("p", NOW + 2500)), "\u22123 s");
  pass("behind: −N s (a minus sign, whole seconds) once over 2 s; a fixed speed falls behind a fast process");
}

// ---- at most 50 queued: then a jump to the newest, with how many it skipped (a short dashed line, the hint) ----
{
  const tr = new Travel({ speed: 1 });
  for (let i = 0; i < 13; i++) {
    const t = NOW - 1000 + i * 40;
    tr.take(pic([pr("p", [0, 1, 2, 3].map(k => [`d${i}/f${k}`, "read", t + k]))]), NOW + i * 10);
    if (i === 11) assert.equal(tr.trips.get("p").queue.length, 48, "48 queued: no jump yet");
  }
  const q = tr.trips.get("p").queue;
  assert.equal(tr.due(NOW + 120), NOW + 120, "the jump is due at once");
  assert.equal(q.length, 1, "past 50: only the newest left");
  assert.equal(q[0].path, "d12/f3");
  const got = tr.step(NOW + 120);
  const passed = got.filter(a => a.how === "pass"), jump = got.filter(a => a.how === "jump");
  assert.equal(passed.length, 51, "the others told as passed");
  assert.deepEqual(jump.map(a => [a.path, a.skipped, a.at]), [["d12/f3", 51, NOW + 120]], "the jump at once, 51 skipped");
  const w = tr.where("p", NOW + 400);
  assert.deepEqual(w.jump && [w.jump.from, w.jump.to, w.jump.skipped], [null, "d12/f3", 51], "its dashed line");
  assert(tr.moving(NOW + 400));
  tr.step(NOW + 120 + T.JUMP_MS);
  assert.equal(tr.where("p", NOW + 120 + T.JUMP_MS).jump, null, "the line goes after JUMP_MS");
  assert.equal(T.jumpWords(51), "skipped 51 places to catch up");
  assert.equal(T.jumpWords(1), "skipped 1 place to catch up");
  assert.equal(T.jumpWords(1234), "skipped 1,234 places to catch up");
  // (A burst among the places passed counts its places and skipped; Auto after a jump starts afresh.)
  const bu = new Travel({ speed: 1 });
  for (let i = 0; i < 49; i++) bu.take(pic([pr("p", [[`f${i}`, "read", NOW - 900 + i]])]), NOW + i);
  bu.take(pic([pr("p", [0, 1, 2, 3].map(k => [`b${k}`, "read", NOW - 400 + k]), { skipped: 3 })]), NOW + 60);
  bu.take(pic([pr("p", [["last", "read", NOW - 100]])]), NOW + 61);
  assert.deepEqual(bu.step(NOW + 61).filter(a => a.how === "jump").map(a => a.skipped), [49 + 4 + 3], "49 places and a burst of 4 and 3 skipped");
  const au = new Travel();
  for (let i = 0; i < 13; i++) au.take(pic([pr("p", [0, 1, 2, 3].map(k => [`d${i}/f${k}`, "read", NOW - 1000 + i * 40 + k]))]), NOW + i * 10);
  const aj = au.step(NOW + 120).find(a => a.how === "jump");
  assert.equal(aj.path, "d12/f3");
  au.take(pic([pr("p", [["after", "read", NOW + 100]])]), NOW + 130);
  const after = run(au, NOW + 130, NOW + 1200, 4).find(a => a.path === "after");
  assert(near(after.at, NOW + 130 + T.FLY_MS, 1e-3), `Auto after a jump: the next place afresh, one flight after it's known (${after.at - NOW})`);
  // (The engine's own skipped before a small picture's places: a jump into its first, in its turn.)
  const s = new Travel({ speed: 2 });
  s.take(pic([pr("p", [["a", "read", NOW - 20], ["b", "read", NOW - 10]], { skipped: 2 })]), NOW);
  const g = run(s, NOW, NOW + 1100);
  assert.deepEqual(g.map(a => [a.path, a.how, a.skipped, a.at - NOW]), [["a", "jump", 2, 500], ["b", "fly", 0, 1000]]);
  pass("queue: past 50 a jump to the newest at once (51 skipped, the rest told passed, a dashed line JUMP_MS); the engine's skipped a jump in turn");
}

// ---- alerts never wait: told at once, the comet still goes there in its turn ----
{
  const tr = new Travel({ speed: 1 });
  tr.take(pic([pr("cat", [["src/a.rs", "read", NOW - 30], ["src/b.rs", "read", NOW - 20], ["~/.ssh/id_ed25519", "read", NOW - 10]]),
    pr("ed", [[".env", "write", NOW - 5]])], {
    alerts: [{ path: "~/.ssh/id_ed25519", proc: "cat", at: NOW - 10 }], files: [{ path: ".env", sensitive: true }] }), NOW);
  const now = tr.step(NOW);
  assert.deepEqual(now.map(a => [a.id, a.path, a.how, a.at]).sort(), [["cat", "~/.ssh/id_ed25519", "alert", NOW], ["ed", ".env", "alert", NOW]], "the alerts at once");
  const later = run(tr, NOW + 16, NOW + 3100, 50).filter(a => a.id === "cat");
  assert.deepEqual(later.map(a => [a.path, a.how, a.early, a.at - NOW]), [["src/a.rs", "fly", false, 1000], ["src/b.rs", "fly", false, 2000], ["~/.ssh/id_ed25519", "fly", true, 3000]], "and in its turn, early");
  pass("alerts never wait: the picture's alerts and sensitive files told at once; the comet still flies there in its turn (early)");
}

// ---- a burst (5 or more places in one picture, places plus skipped) is one entry; the next place waits for it ----
{
  assert(!B.isBurst([1, 2, 3, 4], 0));
  assert(B.isBurst([1, 2, 3, 4, 5], 0));
  assert(B.isBurst([1, 2, 3], 2));
  assert(!B.isBurst([], 4));
  assert(B.isBurst([], 5));
  const five = [["src/a", "read", NOW - 50], ["src/b", "read", NOW - 40], ["docs/x", "read", NOW - 30], ["docs/y", "write", NOW - 20], ["tests/z", "read", NOW - 10]];
  for (const mode of ["fan", "split"]) {
    const tr = new Travel({ speed: 2, bursts: mode });
    tr.take(pic([pr("rg", five)]), NOW);
    tr.take(pic([pr("rg", [["src/c", "read", NOW + 5]])]), NOW + 10);
    const q = tr.trips.get("rg").queue;
    assert.equal(q.length, 2, `${mode}: the burst one entry, then the place`);
    assert.equal(q[0].burst.places.length, 5);
    const got = run(tr, NOW, NOW + 900);
    const w = tr.where("rg", NOW + 900);
    got.push(...run(tr, NOW + 916, NOW + 3000));
    const ms = mode === "fan" ? B.FAN_MS : B.SPLIT_MS;
    assert.deepEqual(got.map(a => [a.path, a.at - NOW, Boolean(a.burst)]), [[mode === "fan" ? "tests/z" : "src/a", 500, true], ["src/c", 500 + ms + 500, false]],
      `${mode}: the burst in its turn (the head on its ${mode === "fan" ? "newest" : "first"} place), the next place after it`);
    if (mode === "fan") { assert.equal(w.how, "burst"); assert.equal(w.to.path, "tests/z"); assert(near(w.u, 400 / B.FAN_MS), "the head flies to the newest while the fan plays"); }
    else { assert.equal(w.how, "rest"); assert.equal(w.to.path, "src/a", "split: the head stays on the first"); }
  }
  // (Auto: the clock stops while a burst plays: the next place flies after it, not passed.)
  const ab = new Travel({ bursts: "fan" });
  ab.take(pic([pr("rg", five)]), NOW);
  ab.take(pic([pr("rg", [["src/c", "read", NOW + 5]])]), NOW + 10);
  const ag = run(ab, NOW, NOW + 4000, 8);
  assert.equal(ag.length, 2);
  assert(ag[1].at >= ag[0].at + B.FAN_MS && ag[1].how === "fly" && ag[1].at - ag[1].t <= T.MOST_MS, `Auto: after the fan, flown (${ag[1].how}, ${Math.round(ag[1].at - ag[0].at)} ms after)`);
  const sk = new Travel();
  sk.take(pic([pr("git", [["a", "read", NOW - 9], ["b", "read", NOW - 8]], { skipped: 538 })]), NOW);
  assert(sk.trips.get("git").queue[0].burst, "two places and 538 skipped: a burst");
  pass("bursts: 5 or more places (places plus skipped) one entry in its turn; fan's head to the newest, split's to the first; the next place waits");
}

// ---- bursts.js plan: fan (small comets from the exit to every touched folder at once) ----
// (aim: the deepest shown folder row of a path, as flow.js finds it; made-up rows' inputs.)
const ROWS = { src: { key: "src", inp: { x: 400, y: 100 } }, docs: { key: "docs", inp: { x: 400, y: 200 } }, tests: { key: "tests", inp: { x: 380, y: 300 } } };
const aim = path => ROWS[path.split("/")[0]] ?? null;
const PL = [{ path: "src/a", did: "read", t: 1 }, { path: "docs/x", did: "read", t: 2 }, { path: "src/b", did: "read", t: 3 }, { path: "~/.kiro/own", did: "write", t: 4 },
  { path: "tests/z", did: "read", t: 5 }, { path: "docs/y", did: "write", t: 6 }];
const EXIT = { x: 120, y: 180 };
{
  const p = B.plan({ id: "rg", places: PL, skipped: 0 }, { mode: "fan", at: 1000, aim, exit: EXIT });
  assert.deepEqual(p.targets.map(t => [t.key, t.paths]), [["src", ["src/a", "src/b"]], ["docs", ["docs/x", "docs/y"]], ["tests", ["tests/z"]]], "folders in first-touch order, places on no row left out");
  assert.equal(p.mode, "fan");
  assert.equal(p.head.key, "docs", "the head goes to the newest place's folder");
  assert.deepEqual(p.smalls.map(s => [s.key, s.from.x, s.from.y, s.to.x, s.to.y, s.start, s.end]),
    [["src", 120, 180, 400, 100, 1000, 1000 + B.FAN_MS], ["docs", 120, 180, 400, 200, 1000, 1000 + B.FAN_MS], ["tests", 120, 180, 380, 300, 1000, 1000 + B.FAN_MS]], "one from the exit to every folder, at once");
  assert.deepEqual(p.lands.map(l => [l.key, l.at]), [["src", 1000 + B.FAN_MS], ["docs", 1000 + B.FAN_MS], ["tests", 1000 + B.FAN_MS]], "each folder ripples when its small comet lands");
  assert.equal(p.until, 1000 + B.FAN_MS);
  assert.equal(B.plan({ places: [{ path: "~/.kiro/own", t: 1 }], skipped: 9 }, { mode: "fan", at: 0, aim, exit: EXIT }), null, "no place on a row: no burst drawn");
  assert.equal(B.plan({ places: PL }, { at: 0, aim, exit: EXIT }).mode, "fan", "fan when the mode is absent");
  pass("plan fan: small comets from the exit to every touched folder at once (first-touch order), the head to the newest, ripples on landing");
}

// ---- bursts.js plan: split (the head to the first folder, small comets hop from its input to the others) ----
{
  const p = B.plan({ id: "rg", places: PL, skipped: 0 }, { mode: "split", at: 1000, aim, exit: EXIT });
  assert.equal(p.head.key, "src", "the head (and its cable) stays on the first folder");
  assert.deepEqual(p.smalls.map(s => [s.key, s.from.x, s.from.y, s.to.y, s.start, s.end]), [["docs", 400, 100, 200, 1000, 1000 + B.SPLIT_MS], ["tests", 400, 100, 300, 1000, 1000 + B.SPLIT_MS]], "hops from the first folder's input");
  assert.deepEqual(p.lands.map(l => [l.key, l.at]), [["src", 1000], ["docs", 1000 + B.SPLIT_MS], ["tests", 1000 + B.SPLIT_MS]], "the first ripples as the head reaches it");
  assert.equal(p.until, 1000 + B.SPLIT_MS);
  const one = B.plan({ places: [{ path: "src/a", t: 1 }, { path: "src/b", t: 2 }] }, { mode: "split", at: 50, aim, exit: EXIT });
  assert.deepEqual([one.smalls.length, one.until], [0, 50], "one folder: nothing hops");
  assert.equal(B.burstMs("split"), B.SPLIT_MS);
  assert.equal(B.burstMs("fan"), B.FAN_MS);
  assert.equal(B.burstMs(undefined), B.FAN_MS);
  pass("plan split: the head to the first folder (it stays), small comets hop from its input to the others, ripples on landing");
}

// ---- small comets: where at a moment, their dotted trails, the curves ----
{
  const p = B.plan({ places: PL }, { mode: "fan", at: 1000, aim, exit: EXIT });
  const s = p.smalls[2];
  assert.equal(B.smallAt(s, 999), null, "not yet");
  assert.equal(B.smallAt(s, 1000 + B.FAN_MS), null, "landed");
  const a = B.smallAt(s, 1001), m = B.smallAt(s, 1000 + B.FAN_MS / 2), z = B.smallAt(s, 1000 + B.FAN_MS - 1);
  assert(Math.hypot(a.x - EXIT.x, a.y - EXIT.y) < 2, "leaves its exit");
  assert(Math.hypot(z.x - 380, z.y - 300) < 2, "lands on the folder's input");
  assert(near(m.u, 0.5, 1e-9), `eased: half way at half time (${m.u})`);
  assert(a.dots.length === 0 && m.dots.length > 3 && z.dots.length > m.dots.length, `dots behind it grow (${a.dots.length}, ${m.dots.length}, ${z.dots.length})`);
  const gaps = m.dots.slice(1).map((d, i) => Math.hypot(d.x - m.dots[i].x, d.y - m.dots[i].y));
  assert(gaps.every(g => g <= B.DOT_STEP + 1e-6 && g > B.DOT_STEP * 0.8), `a dot every DOT_STEP along the curve (${gaps.map(g => g.toFixed(1))})`);
  const last = m.dots[m.dots.length - 1];
  assert(Math.hypot(last.x - m.x, last.y - m.y) >= B.SMALL_R - 1e-6, "no dot under the head");
  // (A cable's curve leaves and enters horizontally; a hop bulges left of both rows.)
  const c1 = B.cableAt(EXIT, { x: 400, y: 300 }, 0.02), c2 = B.cableAt(EXIT, { x: 400, y: 300 }, 0.98);
  assert(Math.abs(c1.y - EXIT.y) < 1 && c1.x > EXIT.x && Math.abs(c2.y - 300) < 1 && c2.x < 400, "a cable leaves and enters horizontally");
  const h = B.hopAt({ x: 400, y: 100 }, { x: 380, y: 300 }, 0.5);
  assert(h.x < 380 - 50, `a hop bulges left (${h.x})`);
  const sp = B.plan({ places: PL }, { mode: "split", at: 0, aim, exit: EXIT });
  const hm = B.smallAt(sp.smalls[0], B.SPLIT_MS / 2);
  assert(hm.x < 400 - 50, "split's small comets hop (bulging left)");
  assert.equal(B.ease(0), 0); assert.equal(B.ease(1), 1); assert(near(B.ease(0.5), 0.5)); assert(B.ease(0.1) < 0.1 && B.ease(0.9) > 0.9, "smooth at both ends");
  pass("small comets: from where they leave to their row, eased, a dotted trail (a dot each DOT_STEP, none under the head); cables horizontal, hops bulge left");
}

// ---- trips: gone processes dropped, outsiders none, a speed change anchors Auto again, flights bulge left ----
{
  const tr = new Travel({ speed: 1 });
  tr.take(pic([pr("a", [["x", "read", NOW - 10]]), pr("o", [["y", "read", NOW - 10]], { outside: true })]), NOW);
  assert.deepEqual([...tr.trips.keys()], ["a"], "an outsider has no trip");
  tr.take(pic([pr("b", [["z", "read", NOW]])]), NOW + 5);
  assert.deepEqual([...tr.trips.keys()], ["b"], "a process gone from the picture: its trip dropped");
  const sp = new Travel({ speed: 1 });
  sp.take(pic([pr("p", [["a", "read", NOW - 30], ["b", "read", NOW - 20]])]), NOW);
  sp.set({ speed: "auto" }, NOW + 100);
  const got = run(sp, NOW + 100, NOW + 1000);
  assert.deepEqual(got.map(a => [a.path, Math.round(a.at - NOW)]), [["a", 450], ["b", 460]], "Auto from where it is: FLY_MS to its next place, then real gaps");
  sp.set({ bursts: "split" });
  assert.equal(sp.bursts, "split");
  const A = { x: 500, y: 100 }, Bp = { x: 520, y: 400 };
  const f0 = T.flightAt(A, Bp, 0), f1 = T.flightAt(A, Bp, 1), fm = T.flightAt(A, Bp, 0.5);
  assert.deepEqual([f0.x, f0.y, f1.x, f1.y], [500, 100, 520, 400], "a flight from one row's input to the other's");
  assert(fm.x < 500 - 40, `bulging left of the rows (${fm.x})`);
  pass("trips: outsiders none, gone processes dropped; a speed change goes on from where it is; flights from input to input bulge left");
}

// ---- the fixtures' answers (mac-scene: kiro, cargo, rustc ×N, git's temp repos in $TMPDIR, a sensitive read) ----
if (obsolete("fx.mjs: the fixtures' answers through FX's Travel (the travel is gone in round 2: F2's comets hit the root, no flights between folders; travel.js stays as a file for settings.js until B2; E8's exact places changed the scene's counts)")) {
  const answers = JSON.parse(readFileSync(join(HERE, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
  const tr = new Travel();
  const told = [];
  let bursts = 0, places = 0;
  for (const a of answers) {
    for (const p of a.procs) if (!p.outside && (p.places?.length ?? 0)) { places += p.places.length; if (B.isBurst(p.places, p.skipped)) bursts++; }
    tr.take(a, a.at);
    for (const q of tr.trips.values()) assert(q.queue.length <= T.QUEUE_MAX, "never over 50 queued");
    const before = [...tr.trips.values()].map(q => q.queue.length).join();
    tr.take(a, a.at);
    assert.equal([...tr.trips.values()].map(q => q.queue.length).join(), before, "a picture taken twice adds nothing");
    told.push(...run(tr, a.at, a.at + 400, 16));
  }
  const alert = told.find(x => x.how === "alert");
  assert(alert && alert.path.endsWith("/.ssh/id_ed25519") && alert.id.endsWith("/cat"), "the cat's read of the key told at once");
  assert.equal(alert.at, answers[1].at, "as its picture is taken");
  const rustc = told.filter(x => x.burst && x.id.endsWith("/cargo/rustc"));
  assert(rustc.length >= 1 && rustc[0].burst.skipped === 529, `rustc's 21 places and 529 skipped: one burst (${rustc.map(x => x.burst.skipped)})`);
  assert(told.some(x => x.burst && x.burst.places.some(p => p.path.startsWith("$TMPDIR/rift-pins-"))), "git's temp repos: a burst");
  const cargo = told.filter(x => x.id.endsWith("/bash/cargo") && !x.burst);
  assert(cargo.length >= 3 && cargo.every(x => x.path === "target" && x.how === "fly"), `cargo's places travel (${cargo.length})`);
  const end = answers[answers.length - 1].at + 10000;
  run(tr, answers[answers.length - 1].at + 400, end, 50);
  assert([...tr.trips.values()].every(q => q.queue.length === 0), "every place reached in the end");
  assert([...tr.trips.keys()].every(id => tr.behind(id, end) === 0 && tr.mark(id, end) === null));
  assert(!tr.moving(end) && tr.due(end) === null, "nothing moves: no timer");
  pass(`fixtures: mac-scene's ${places} places (${bursts} bursts) queued once, the alert at once, rustc and git bursts, cargo travels, all reached`);
}
