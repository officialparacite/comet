// (Part MEM-2C3c, Dec 16 2026) A closing view runs nothing past Herdr's 250 ms.
// Herdr v0.1.21 gives a copy it closes 250 ms from its close's start (src/window.rs remove_copy: a layout switch drops the
// layout's copies, now + 250 ms) and then cuts whatever of that copy's script still runs (sandbox.rs deadline: its
// application's close_deadline has passed), with the words of a task's 500 ms cut: "error in a promise continuation:
// interrupted". On the Cloud Desktop (m2c3b-t1..t4, the fake engine, his look) close()'s last call, `seen`, read through
// engine.js core, ran 252-304 ms after the close began at all 12 comet -> RAM switches (the fake answered 78-114 ms in, the
// main thread then busy with the switch's frame), and at t4's third Herdr cut it (454.7 s, engine.js core: the answer's
// reading). Once close() settles Herdr lets the copy go and drops its later completions (scheduler.rs readiness), and
// Herdr's exec runs the program to its end whatever becomes of the copy (src/mods.rs run_blocking: no cancel). So:
// 1. close()'s seen is sent and neither read nor waited on: close() settles in its own turn (no time on the fake clock)
//    though the engine takes 200 ms to answer (before: when the answer came, 200 ms, then read: its pump and parse;
//    7d3a002b's wait of at most 100 ms: 100, and on the Cloud Desktop that wait still ended 246-286 ms in, m2c3c-t5).
// 2. The engine answering at once: the same, and the engine got its seen.
// 3. A docked pane Herdr closed, its space shown nowhere else: its `close --space` the same (sent, unread, not waited on).
// 4. The copy's own ask answered after its close() ran, before Herdr lets the copy go (an exec completion queued ahead of
//    Herdr's close loop): not read (engine.js core's LIVE; before: its pump and parse ran in the closing copy).
// 5. A space added to the view: its background poll's ask (polls.js) answered then: not read either.
// 6. (FIX-2Cc, REV-MEM-2C3's Nit) The engine 500 ms from saying a closing view's seen or a pane's close --space: each still
//    lands (coreEnd's limit core's 30 s; e17f69c6's 240 ms stopped them first).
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
// (Herdr's 250 ms a close (src/window.rs remove_copy).)
const HERDR_CLOSE_MS = 250;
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
  const r = await closing(w, w.root);
  assert(r.sent.includes(`seen --space ${RIFT}`), `1: the engine is sent its seen as the view closes (${r.sent.join("; ")})`);
  assert.equal(r.settled, 0, `1: close() settles in its own turn, the engine 200 ms from answering: nothing waited on the clock (${r.settled} ms; before: when the answer came; Herdr cuts a closing copy at ${HERDR_CLOSE_MS})`);
  assert(!r.pumps.includes("answer"), `1: the closing copy reads no answer (pumps: ${r.pumps.join(", ") || "none"}; before: "answer")`);
  noErrors(w);
  pass(`1: close()'s seen sent, neither read nor waited on: close() settled in its own turn though the engine took 200 ms (Herdr's cut at ${HERDR_CLOSE_MS})`);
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
  pass("2: the engine answering at once: close() settled in its own turn, the seen got, its answer not read");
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
  assert.equal(r.settled, 0, `3: close() settles in its own turn, the engine 200 ms from answering (${r.settled} ms; before: 200)`);
  assert(!r.pumps.includes("answer"), `3: its answer isn't read (pumps: ${r.pumps.join(", ") || "none"})`);
  noErrors(w);
  pass("3: a pane Herdr closed, its space shown nowhere else: close --space sent, neither read nor waited on");
}

// ---- 4. The copy's own ask answered after its close() ran, before Herdr lets it go: not read -------------------------
// (Herdr's close loop releases the copy at its first look; an exec completion queued ahead of it still resumes in the
// copy's scope. Here: close() run in the copy's scope (as Herdr's start_close does), the copy not let go yet, then the ask
// answered.)
if (on(4)) {
  const pic = scenePicture("scene-rustc-scan");
  const w = await world({ pics: [pic] });
  await w.frame();
  const m = w.monitor();
  assert(m.state === "ok" && m.seq === pic.seq, `4: (drawn: ${m.state} ${m.seq})`);
  await S.settle();
  assert(w.core.waiting.some(x => !x.drop), "4: (its ask in flight: next --after SEQ, waiting on the engine)");
  const pumps = [];
  P.PUMP.trace = { push: where => pumps.push(where) };
  try {
    S.call(w.root, "event", cx => { w.root.close(cx); });
    await S.settle();
    assert(m.closed, "4: (close() ran)");
    const n = pumps.length;
    w.core.push({ ...pic, seq: pic.seq + 1 });
    await S.settle(); await S.advance(10); await S.settle();
    assert(!pumps.slice(n).includes("answer"), `4: the ask answered after close() ran isn't read (pumps: ${pumps.slice(n).join(", ") || "none"}; before: "answer")`);
  } finally { P.PUMP.trace = null; }
  await S.closeCopy(w.root);
  noErrors(w);
  pass("4: the copy's own ask answered after its close() ran, before Herdr lets it go: not read");
}

// ---- 5. A space added to the view: its background poll's ask answered after close() ran: not read --------------------
if (on(5)) {
  const T = H()?.clock ?? 0;
  const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
  const w = await world({ spaces: [riftSpace(), BETA], pics: [scenePicture("scene-rustc-scan")], claim: false, size: [1800, 1100], opened: [RIFT, "sp2"], history: 300 });
  const m = w.monitor();
  const picB = (seq, t) => ({ ...scenePicture("scene-rustc-scan"), seq, at: t, space: { id: "sp2", name: "beta", folder: BETA.folder } });
  w.core.bySpace = { sp2: [picB(1, T + 100)] };
  await w.frame();
  S.call(w.root, "event", cx => m.joinSpace("sp2", cx));
  for (let i = 0; i < 40 && !(m.bg?.get("sp2")?.seq >= 1); i++) { await S.advance(50); await w.frame(); }
  assert(m.bg?.get("sp2")?.seq >= 1, `5: (beta added: its poll took beta's picture: ${m.bg?.get("sp2")?.seq})`);
  await S.settle();
  const pumps = [];
  P.PUMP.trace = { push: where => pumps.push(where) };
  try {
    S.call(w.root, "event", cx => { w.root.close(cx); });
    await S.settle();
    const n = pumps.length;
    w.core.pushTo("sp2", picB(2, H().clock));
    await S.settle(); await S.advance(10); await S.settle();
    assert(!pumps.slice(n).includes("answer"), `5: beta's poll's ask answered after close() ran isn't read (pumps: ${pumps.slice(n).join(", ") || "none"}; before: "answer")`);
  } finally { P.PUMP.trace = null; }
  await S.closeCopy(w.root);
  noErrors(w);
  pass("5: a space added to the view: its poll's ask answered after close() ran is not read");
}

// ---- 6. A slow comet-core's last calls still land (FIX-2Cc, REV-MEM-2C3's Nit: coreEnd's limit) ----------------------
// (Nothing waits on them now, and Herdr kills the program at its limit, SIGKILL from its spawn (src/mods.rs run_blocking);
// one killed before it has said its line to serve is lost. The fake's sleep is that start.) The engine 500 ms from saying
// a seen and a pane's close --space: each lands (the seen got; rift no longer recorded), close() settled in its own turn.
// On e17f69c6 (coreEnd's 240 ms) both were stopped first: no seen, rift still recorded.
if (on(6)) {
  const bad = [];
  {
    const pic = scenePicture("scene-rustc-scan");
    const w = await world({ pics: [pic] });
    await w.frame();
    w.core.sleep.seen = 500;
    const r = await closing(w, w.root);
    await S.advance(1000); await S.settle();
    if (r.settled !== 0) bad.push(`6: close() settled ${r.settled} ms in`);
    if (!w.core.seen.includes(RIFT)) bad.push(`6: the engine 500 ms from saying it: the seen lost (${JSON.stringify(w.core.seen)})`);
    noErrors(w);
  }
  {
    const pic = scenePicture("scene-rustc-scan");
    const w = await world({ spaces: [riftSpace()], pics: [pic], panes: [TERM, PANE], focused: FOCUS, claim: false, size: [1800, 1100], opened: [RIFT], history: 0,
      shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } }, "comet.mark": null }, props: { dock: "tok1" } });
    await w.frame(); await w.resize(1800, 1100); await w.frame();
    w.h.panes = w.h.panes.filter(x => x.pane !== "p50");
    w.core.sleep.close = 500;
    const r = await closing(w, w.root);
    await S.advance(1000); await S.settle();
    if (!r.sent.includes(`close --space ${RIFT}`)) bad.push(`6: (no close --space sent: ${r.sent.join("; ")})`);
    if (w.core.open.has(RIFT)) bad.push("6: the engine 500 ms from saying a pane's close --space: the close lost, rift still recorded");
    noErrors(w);
  }
  assert(!bad.length, bad.join("; "));
  pass("6: a slow comet-core (500 ms before it says its line): a closing view's seen and a pane's close --space still land, close() settled in its own turn");
}

console.log(`mem2c3c: ${passed} passed`);
process.exit(0);
