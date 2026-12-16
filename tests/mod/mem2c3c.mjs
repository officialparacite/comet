// (Part MEM-2C3c, Dec 16 2026) A closing view runs nothing past Herdr's 250 ms.
// Herdr v0.1.21 gives a copy it closes 250 ms from its close's start (src/window.rs remove_copy: a layout switch drops the
// layout's copies, now + 250 ms) and then cuts whatever of that copy's script still runs (sandbox.rs deadline: its
// application's close_deadline has passed), with the words of a task's 500 ms cut: "error in a promise continuation:
// interrupted". On the Cloud Desktop (m2c3b-t1..t4, the fake engine, his look) close()'s last call, `seen`, read through
// engine.js core, ran 252-304 ms after the close began at all 12 comet -> RAM switches (the fake answered 78-114 ms in, the
// main thread then busy with the switch's frame), and at t4's third Herdr cut it (454.7 s, engine.js core: the answer's
// reading). Once close() settles Herdr lets the copy go and drops its later completions (scheduler.rs readiness), and
// Herdr's exec runs the program to its end whatever becomes of the copy (src/mods.rs run_blocking: no cancel). So:
// 1. close()'s seen is sent and never read, and close() settles within END_WAIT_MS of the fake clock though the engine
//    takes 200 ms to answer (before: when the answer came, 200 ms, then read: its pump and parse); and the copy's own ask
//    in flight, answered while it closes, isn't read either (engine.js core's LIVE; before: its pump and parse ran).
// 2. The engine answering at once: close() settles at once (nothing waited), the engine got its seen, nothing read.
// 3. A docked pane Herdr closed, its space shown nowhere else: its `close --space` the same (sent, unread, bounded).
// 4. A space added to the view (its background poll, polls.js): that poll's ask, answered while the copy closes, isn't
//    read (before: its pump and parse ran in the closing copy).
// The closing copy's reading is seen as pump.js's "answer" pump (engine.js core runs it before each answer's parse):
// nothing else of comet runs once the only view closes.
// Run: node tests/mod/mem2c3c.mjs; MEM2C3C_ONLY=n runs one section.
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, loadMod, riftSpace, modFile, picture as scenePicture, RIFT } from "./harness.mjs";

let passed = 0;
const pass = what => {
  const r = S.refused();
  if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`);
  passed++; console.log(`PASS: ${what}`);
};
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), main = mod.main;
const P = await import(modFile("pump")), E = await import(modFile("engine"));
const ONLY = process.env.MEM2C3C_ONLY ? Number(process.env.MEM2C3C_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const H = () => globalThis.__cometHost;
// (Herdr's 250 ms a close, and the bound this suite holds close() to: room for a busy main thread before Herdr's cut.)
const HERDR_CLOSE_MS = 250, BOUND_MS = 150;
const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
const PANE = { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" };

// Close VIEW (S.closeCopy, as a switch or Herdr's pane close does), the fake clock moved 10 ms a step until close() settles
// (at most 400 ms), AT(t) run once at each step's start (ms into the close). The pumps run meanwhile (pump.js's TEST-ONLY
// trace: [ms into the close, where]), what was sent then, and when close() settled (ms into the close; null: not by 400).
async function closing(w, view, at = null) {
  const t0 = H().clock, n0 = w.h.execs.length, pumps = [];
  let settled = null;
  P.PUMP.trace = { push: where => pumps.push([H().clock - t0, where]) };
  try {
    const q = S.closeCopy(view).then(() => { settled = H().clock - t0; });
    await S.settle();
    for (let t = 0; t <= 400 && settled === null; t += 10) {
      if (at) await at(t);
      await S.advance(10);
      await S.settle();
    }
    await q;
    return { settled, pumps: pumps.map(([, where]) => where), at: pumps, sent: w.h.execs.slice(n0).map(x => x.args.join(" ")) };
  } finally { P.PUMP.trace = null; }
}

// ---- 1. close()'s seen sent, unread, bounded; the copy's own ask answered meanwhile unread ----------------------------
if (on(1)) {
  const pic = scenePicture("scene-rustc-scan");
  const w = await world({ pics: [pic] });
  await w.frame();
  const m = w.monitor();
  assert(m.state === "ok" && m.seq === pic.seq, `1: (drawn: ${m.state} ${m.seq})`);
  await S.settle();
  assert(w.core.waiting.some(x => !x.drop), "1: (its ask in flight: next --after SEQ, waiting on the engine)");
  w.core.sleep.seen = 200;
  // (The space's next picture 30 ms into the close: that ask answered while the copy closes.)
  const r = await closing(w, w.root, async t => { if (t === 30) w.core.push({ ...pic, seq: pic.seq + 1 }); });
  assert(r.sent.includes(`seen --space ${RIFT}`), `1: the engine is sent its seen as the view closes (${r.sent.join("; ")})`);
  assert(r.settled !== null && r.settled <= BOUND_MS, `1: close() settles ${r.settled} ms into the close, the engine 200 ms from answering: at most ${BOUND_MS} (Herdr cuts a closing copy at ${HERDR_CLOSE_MS}; before: when the answer came)`);
  assert(E.END_WAIT_MS <= BOUND_MS - 30, `1: (END_WAIT_MS ${E.END_WAIT_MS}: room under ${BOUND_MS} for the frame a switch draws)`);
  assert(!r.pumps.includes("answer"), `1: the closing copy reads no answer: neither its seen's nor its ask's, answered 30 ms in (pumps: ${r.pumps.join(", ") || "none"}; before: "answer" for each)`);
  noErrors(w);
  pass(`1: close()'s seen sent and never read, close() settled ${r.settled} ms into the close though the engine took 200 ms (Herdr's cut at ${HERDR_CLOSE_MS}); the copy's ask answered meanwhile not read`);
}

// ---- 2. The engine answering at once: no wait, the seen got, nothing read -----------------------------------------------
if (on(2)) {
  const pic = scenePicture("scene-rustc-scan");
  const w = await world({ pics: [pic] });
  await w.frame();
  assert.equal(w.monitor().state, "ok", "2: (drawn)");
  const r = await closing(w, w.root);
  assert.deepEqual(w.core.seen, [RIFT], "2: the engine got its seen");
  assert.equal(r.settled, 0, `2: the engine answering at once, close() settles then: nothing waited on the clock (${r.settled} ms)`);
  assert(!r.pumps.includes("answer"), `2: and its answer isn't read (pumps: ${r.pumps.join(", ") || "none"})`);
  noErrors(w);
  pass("2: the engine answering at once: close() settled with no wait, the seen got, its answer not read");
}

// ---- 3. A docked pane Herdr closed, its space shown nowhere else: close --space sent, unread, bounded -------------------
if (on(3)) {
  const pic = scenePicture("scene-rustc-scan");
  const w = await world({ spaces: [riftSpace()], pics: [pic], panes: [TERM, PANE], focused: FOCUS, claim: false, size: [1800, 1100], opened: [RIFT], history: 0,
    shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } }, "comet.mark": null }, props: { dock: "tok1" } });
  await w.frame();
  await w.resize(1800, 1100);
  await w.frame();
  const m = w.monitor();
  assert(m.form === "pane" && m.space?.id === RIFT, `3: (a docked pane of rift: ${m.form} ${m.space?.id})`);
  w.h.panes = w.h.panes.filter(x => x.pane !== "p50");
  w.core.sleep.close = 200;
  const r = await closing(w, w.root);
  assert(r.sent.includes(`close --space ${RIFT}`), `3: Herdr closed the pane, rift shown nowhere else: the engine is sent close --space (${r.sent.join("; ")})`);
  assert(r.settled !== null && r.settled <= BOUND_MS, `3: close() settles ${r.settled} ms into the close, the engine 200 ms from answering: at most ${BOUND_MS}`);
  assert(!r.pumps.includes("answer"), `3: its answer isn't read (pumps: ${r.pumps.join(", ") || "none"})`);
  noErrors(w);
  pass(`3: a pane Herdr closed, its space shown nowhere else: close --space sent and never read, close() settled ${r.settled} ms in`);
}

// ---- 4. A space added to the view: its background poll's ask, answered while the copy closes, isn't read -------------
if (on(4)) {
  const T = H()?.clock ?? 0;
  const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
  const pic = scenePicture("scene-rustc-scan");
  const w = await world({ spaces: [riftSpace(), BETA], pics: [pic], claim: false, size: [1800, 1100], opened: [RIFT, "sp2"], history: 300 });
  const m = w.monitor();
  const picB = (seq, t) => ({ ...scenePicture("scene-rustc-scan"), seq, at: t, space: { id: "sp2", name: "beta", folder: BETA.folder } });
  w.core.bySpace = { sp2: [picB(1, T + 100)] };
  await w.frame();
  S.call(w.root, "event", cx => m.joinSpace("sp2", cx));
  for (let i = 0; i < 40 && !(m.bg?.get("sp2")?.seq >= 1); i++) { await S.advance(50); await w.frame(); }
  assert(m.bg?.get("sp2")?.seq >= 1, `4: (beta added: its poll took beta's picture: ${m.bg?.get("sp2")?.seq})`);
  await S.settle();
  const waits = () => w.h.execs.filter(x => x.args[0] === "next" && x.args[2] === "sp2").length;
  const b0 = waits();
  w.core.sleep.seen = 200;
  // (Beta's next picture 30 ms into the close: the poll's ask answered while the copy closes; rift's own stays waiting.)
  const r = await closing(w, w.root, async t => { if (t === 30) w.core.pushTo("sp2", picB(2, H().clock)); });
  assert(b0 >= 1, `4: (beta's poll had asked: ${b0})`);
  // (Before the seen's answer (200 ms in): the poll's reading alone.)
  const early = r.at.filter(([t, where]) => where === "answer" && t >= 30 && t < 200);
  assert(early.length === 0, `4: the poll's ask answered 30 ms into the close isn't read (answer pumps at ${early.map(([t]) => t).join(", ")} ms; before: one at 30)`);
  assert(r.settled !== null && r.settled <= BOUND_MS && !r.pumps.includes("answer"), `4: (close() settled ${r.settled} ms in, nothing read: ${r.pumps.join(", ") || "none"})`);
  noErrors(w);
  pass("4: a space added to the view: its poll's ask answered while the copy closes is not read");
}

console.log(`mem2c3c: ${passed} passed`);
process.exit(0);
