// (Part FIX-2Cv, Dec 17 2026) REV-FIX-2Ck's findings on FIX-2Ck's head (4e1d8bee), each judged by what's drawn and each
// failing there:
//   note   (the review's Medium) A new step of the Safety limit ends the last step's note (main.js safeStep): stepped back
//          to off and on again within the note's 6 s, the hint bar never shows "Safety limit off: …" beside the amber
//          "Safety limit on: …" (nor the reverse), the step's words said once; a note about anything else stays.
//          (4e1d8bee: both on the bar for the rest of the note's 6 s.)
//   memo   (the review's Low 2) The meters' memo of their rows' ends as drawn (main.js litEndsLanded) kept by layout in a
//          WeakMap, as its neighbours are: fix2ck meter's scene (the sixth picture's pulses landing, the meters asking),
//          then 30 s with no light on its way and a relayout: every layout asked for and no longer drawn let go after a
//          collection (a WeakRef to each). (4e1d8bee: the newest asked for still reachable, held by this.landedEnds.)
// Run: node tests/mod/fix2cv.mjs   (FIX2CV_ONLY=note,…: some sections)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, loadMod, text, riftSpace, herdrDrawsAll } from "./harness.mjs";

// (Every world draws only what Herdr draws: stub.mjs drawnNow.)
herdrDrawsAll();
const mod = await loadMod(), main = mod.main;
const H = () => globalThis.__cometHost;
const ONLY = process.env.FIX2CV_ONLY ?? null, on = id => ONLY === null || ONLY.split(",").includes(id);
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const count = (s, x) => s.split(x).length - 1;

const HOME = "/Users/owner", TMP = "/private/var/folders/00/owner/T";
const SPH = { id: "sph1c9a7e5b2d4f6081a3c5e7d9b1f2a40", name: "hl", folder: `${HOME}/work/hl` };
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
const PROC = { tab: "1", agent: null, terminal: "t1", skipped: 0, read_out: 0, written_out: 0, outside: false, count: 1 };
// (A process ID with its touches PL ([path, did, t]) as a picture at AT lists it.)
const procOf = (id, pid, name, parent, started, ended, pl, at) => ({ ...PROC, id, pid, name, argv: [name, "build"], argc: 2, parent, running: ended === null || ended > at, started,
  ended: ended !== null && ended <= at ? ended : null, at: pl.at(-1)?.[0] ?? null, trail: pl.map(([p, , t]) => [p, t]), places: pl.map(([p, did, t]) => [p, did, t]),
  files: pl.map(([p, , t]) => [p, 1, t]), read: pl.filter(p => p[1] === "read").length, written: pl.filter(p => p[1] !== "read").length, last30: Z30() });
// (Picture SEQ at AT of space SPH with processes PROCS: its files by their touches, newest toucher first.)
function picOf(seq, at, procs, o = {}) {
  const touched = new Map();
  for (const pr of procs) for (const [p, did, t] of pr.places) { let L = touched.get(p); if (!L) touched.set(p, L = []); L.push([pr.id, did, 1, t]); }
  const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 3), ...(o.sens?.has(path) ? { sensitive: true } : {}) }; });
  return { comet: 1, kind: "picture", seq, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 },
    files, outside: [], procs, alerts: o.alerts ?? [], unseen: (o.alerts ?? []).length, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
}
// (The layout on space SPH at 2016 x 1085, the Safety limit's setting on.)
async function layoutOn(o = {}) {
  main.forgetHistories?.();
  const SP = { id: SPH.id, index: 1, name: SPH.name, named: true, folder: SPH.folder, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-1", index: 1, name: "1", active: true }] };
  const w = await world({ spaces: [SP], pics: [], history: 300, size: o.size ?? [2016, 1085], shared: { "comet.safety": true } });
  await w.frame(5);
  return w;
}

// ---- note: a new step ends the last step's note (the review's Medium) ----
if (on("note")) {
  const w = await layoutOn(), m = w.monitor(), W = main.SAFE_WORDS, NOTE_MS = main.NOTE_MS;
  // (kiro reading docs/d0..d7.md: the tree has docs' row to point at.)
  const at = H().clock, pl = Array.from({ length: 8 }, (_, i) => [`docs/d${i}.md`, "read", at - 800 + i * 50]);
  // (comet-core's pictures every 500 ms, as while a build runs: each one's stages fit, so the limit's own look steps it
  // back (safeTook, safeLook).)
  let seq = 0, fed = -Infinity;
  const feed = () => { if (H().clock - fed < 500) return; fed = H().clock; seq++; w.core.push(picOf(seq, H().clock, [procOf("k-0@1", 100, "kiro", null, at - 60_000, null, pl, H().clock)])); };
  const frame = async ms => { feed(); await w.frame(ms); };
  for (let i = 0; i < 30; i++) await frame(50);
  noErrors(w);
  const bar = () => text(w.byId("comet-hint")), amber = () => Boolean(w.byId("hint-safety")), hintText = () => text(w.byId("hint-text") ?? w.byId("comet-hint"));
  const rel = t0 => H().clock - t0;
  // (What's true now: the step on (m.safe.step) and its words. Each frame for MS ms, 100 ms apart, the bar judged against it:
  // a step on, its words once in amber at the bar's end and no other Safety words anywhere on it; off, no step's words and
  // "Safety limit off" at most once (its note).)
  const untrue = b => {
    const s = m.safe?.step ?? 0, n = W.map(x => count(b, x));
    if (s > 0 ? n[s] !== 1 || !amber() || n.some((k, i) => i !== s && k > 0) : amber() || n[1] || n[2] || n[0] > 1) return `step ${s}: "${W[0].slice(0, 18)}…" ${n[0]} times, step 1's words ${n[1]}, step 2's ${n[2]}, amber ${amber()}`;
    return null;
  };
  const watch = async (ms, t0) => { const off = []; for (let t = 0; t < ms; t += 100) { await frame(100); const e = untrue(bar()); if (e) off.push(`${rel(t0)} ms on: ${e}`); } return off; };
  // (The limit's own rules: three pictures with a stage over SAFE_STAGE_MS step it on (safeTook); a quiet spell steps it
  // back once SAFE_HOLD_MS fit (safeSoon's look).)
  const slow = () => S.call(w.root, "event", cx => { for (let i = 0; i < main.SAFE_RUNS; i++) m.safeTook(45, cx); });
  const quiet = async () => { let t = 0; while (m.safe?.step !== 0 && t < 10_000) { await frame(100); t += 100; } return t; };
  // (a) On by its rules, back to off, on again 1.5 s later: at every frame for the note's 6 s and 1 s more, what the bar says
  // is true (the step's words once, no "Safety limit off" beside them).
  slow(); await w.frame(0);
  assert(m.safe?.step === 1 && amber(), `(note) (stepped on by three slow pictures: step ${m.safe?.step})`);
  const q1 = await quiet(), tOff = H().clock;
  assert(m.safe.step === 0 && count(bar(), W[0]) === 1 && !amber(), `(note) the step back to off said once, as the line's note, no Safety words at its end (after ${q1} ms quiet: ${JSON.stringify(bar().slice(0, 120))})`);
  for (let i = 0; i < 15; i++) await frame(100);
  slow(); await w.frame(0);
  assert(m.safe.step === 1 && rel(tOff) < NOTE_MS, `(note) (on again ${rel(tOff)} ms after the step off: step ${m.safe.step})`);
  const a = await watch(NOTE_MS + 1000, tOff);
  assert.deepEqual(a.slice(0, 3), [], `(note) stepped back on 1.5 s after a step off: at every frame for ${NOTE_MS + 1000} ms the bar says only what's true, the step's words once in amber, never "${W[0]}" beside them (${a.length} frames off)`);
  // (b) On again, back to off, then the second step 2 s later (straight to it, as a share over the limit steps it): the same.
  if (m.safe.step === 0) { slow(); await w.frame(0); }
  const q2 = await quiet(), tOff2 = H().clock;
  assert(m.safe.step === 0 && q2 > 0 && count(bar(), W[0]) === 1, `(note) (off again after ${q2} ms quiet)`);
  for (let i = 0; i < 20; i++) await frame(100);
  S.call(w.root, "event", cx => m.safeStep(2, cx)); await w.frame(0);
  assert(m.safe.step === 2 && rel(tOff2) < NOTE_MS, `(note) (step 2 ${rel(tOff2)} ms after the step off)`);
  const b2 = await watch(NOTE_MS, tOff2);
  assert.deepEqual(b2.slice(0, 3), [], `(note) stepped to 2 within the note's 6 s: at every frame the bar says only what's true, never "${W[0]}" beside step 2's words (${b2.length} frames off)`);
  // (c) The reverse: step 1, then off within 6 s of it: the off note alone, no step's words, at every frame.
  if (m.safe.step === 0) { slow(); await w.frame(0); }
  else { S.call(w.root, "event", cx => m.safeStep(1, cx)); await w.frame(0); }
  const tOn = H().clock;
  const q3 = await quiet();
  assert(m.safe.step === 0 && rel(tOn) < NOTE_MS, `(note) (off ${rel(tOn)} ms after step 1 came on, ${q3} ms quiet)`);
  const c3 = await watch(NOTE_MS - 500, tOn);
  assert(count(bar(), W[0]) <= 1, "(note) (c)");
  assert.deepEqual(c3.slice(0, 3), [], `(note) stepped back to off within 6 s of a step on: at every frame the off note at most once and no step's words (${c3.length} frames off)`);
  // (d) A note about something else (a double-click with no file picked) stays through a step on, drawn whole beside the
  // step's words (the bar is 2016 px wide).
  for (let i = 0; i < 20; i++) await frame(100);
  S.call(w.root, "event", cx => m.edit(cx)); await w.frame(0);
  const other = m.note?.text ?? "";
  assert(other && other !== W[0] && hintText() === other, `(note) (a note said: ${JSON.stringify(other)}, drawn ${JSON.stringify(hintText())})`);
  slow(); await w.frame(0);
  const d4 = [];
  for (let t = 0; t < 1500; t += 100) { await frame(100); const e = untrue(bar()); if (hintText() !== other || e) d4.push(`${JSON.stringify(hintText())} ${e ?? ""}`); }
  assert(m.safe.step === 1, `(note) (step 1 through (d): ${m.safe.step})`);
  assert.deepEqual(d4.slice(0, 3), [], `(note) a step coming on keeps another note: "${other}" drawn whole beside the step's words (${d4.length} frames off)`);
  // (e) The pointer on docs' row as the step goes back to off (a soft note: the row's words win), on again, then the pointer
  // leaves: no "Safety limit off" left to come back.
  const rb = m.rowBox?.("docs");
  assert(rb, `(note) (docs' row drawn: ${Boolean(rb)})`);
  await w.pointAt({ x: rb.x + 40, y: rb.y + rb.h / 2 }); await frame(50);
  const q5 = await quiet(), tOff5 = H().clock, e1 = hintText();
  assert(m.safe.step === 0 && e1.includes("docs") && !count(bar(), W[0]), `(note) the step back to off with a row under the pointer: its words stay (${q5} ms quiet: ${JSON.stringify(e1.slice(0, 100))})`);
  for (let i = 0; i < 10; i++) await frame(100);
  slow(); await w.frame(0);
  await w.leaveCanvas?.(); await frame(50);
  assert(m.safe.step === 1 && rel(tOff5) < NOTE_MS - 1000, `(note) (on again ${rel(tOff5)} ms after the step off, the pointer gone)`);
  const e2 = await watch(NOTE_MS, tOff5);
  assert.deepEqual(e2.slice(0, 3), [], `(note) on again with the pointer on the row, then the pointer gone: at every frame the bar says only what's true, no "${W[0]}" back beside the step's words (${e2.length} frames off)`);
  noErrors(w);
  pass(`(note) the Safety limit back on 1.5 s after a step off, and straight to step 2 2 s after another: at every frame the step's words once in amber, never "Safety limit off" beside them; off within 6 s of a step on: the off note alone; another note kept through a step on; the off note said under the pointer gone at the next step`);
}

// ---- memo: the meters' memo lets go of its layout (the review's Low 2) ----
if (on("memo")) {
  const v8 = (await import("node:v8")).default, vm = (await import("node:vm")).default;
  v8.setFlagsFromString("--expose-gc");
  const gc = vm.runInNewContext("gc"), collect = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); gc(); gc(); };
  const RIFT = riftSpace().id, FOLDER = riftSpace().folder, NV = "2@1/nvim", T0 = 1_800_000_000_000;
  // (fix2ck meter's pictures: nvim writes src/f0..f(n-1).rs, 500 ms apart, the last LAST (100 ms before the picture).)
  const pic = (T, seq, n, last = T - 100) => {
    const touches = Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, last - (n - 1 - i) * 500]);
    const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0 - 300_000, ended: null,
      count: 1, at: touches.at(-1)[0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
      skipped: 0, read: 0, written: n, read_out: 0, written_out: 0, last30: Z30(), outside: false };
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
      files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
  const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
  const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
  const m = w.monitor();
  // (Each layout a meter asked its rows' ends as drawn for (main.js litEndsLanded: a light still on its way under its row),
  // held only by a WeakRef.)
  const asked = [], seenL = new WeakSet(), lel = m.litEndsLanded.bind(m);
  m.litEndsLanded = (L, e) => { if (L && typeof L === "object" && !seenL.has(L)) { seenL.add(L); asked.push(new WeakRef(L)); } return lel(L, e); };
  await w.frame(100);
  for (let k = 1; k <= 5; k++) { w.core.push(pic(H().clock + 50, k, k)); for (let i = 0; i < 10; i++) await w.frame(50); }
  await w.lights(6000);
  for (let i = 0; i < 10; i++) await w.frame(50);
  // (The sixth picture renews src/f0..f5.rs: their pulses travel, the meters ask.)
  const T6 = H().clock + 50;
  w.core.push(pic(T6, 6, 6));
  for (let i = 0; i < 160; i++) await w.frame(16);
  const during = asked.length;
  // (Then 30 s with no new touch (the same touches again in each picture) and a relayout: no light on its way, no ask.)
  for (let k = 7; k <= 12; k++) { w.core.push(pic(H().clock + 50, k, 6, T6 - 100)); for (let i = 0; i < 20; i++) await w.frame(250); }
  S.call(w.root, "event", cx => m.relaySoon(cx));
  for (let i = 0; i < 20; i++) await w.frame(250);
  noErrors(w);
  const drawn = new Set([m.L, m.flow?.L, m.flow?.took].filter(Boolean)), old = asked.filter(r => { const L = r.deref(); return L !== undefined && !drawn.has(L); });
  // (Some may be gone already, by a collection of the engine's own.)
  assert(during >= 1 && !asked.some(r => drawn.has(r.deref())), `(memo) (the scene: ${during} layouts asked for while the sixth picture's pulses landed, none drawn now)`);
  const n = old.length;
  old.length = 0;
  await collect();
  const kept = asked.filter(r => r.deref() !== undefined).length;
  assert.equal(kept, 0, `(memo) 30 s with no light on its way, then a collection: every layout the meters asked their rows' ends for, none drawn now, let go (${kept} of ${asked.length} still reachable, ${n} before the collection: the meters' memo holds its layout)`);
  pass(`(memo) the ${during} layouts the meters asked for while the sixth picture's pulses landed, none drawn after 30 s with no light on its way and a relayout: each let go after a collection (no memo holds a layout)`);
}

console.log(`ALL ${passed} PASS`);
process.exit(0);
