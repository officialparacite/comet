// Merge M4 (Dec 11 2026): the build that ships, merge-f3 with the last fixes (FP, FP2), the older lists' survivors (MS)
// and the engine line (E7 to E7d). The checks of what the parts do together (m4-briefing.md's joins):
// - FP's Whole Mac (the track answer's list and why, an engine before Whole Mac) with M3b's run id (E6: a serve started
//   again, a rollback to an engine before E6) in the fake engine and the monitor;
// - (with FP2) FP2's pointing by each file's life now with FP's group rows that open; FP2's ease back at once with FP's
//   Whole Mac cues.
//   node tests/mod/merge-final.mjs   (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-merge-final.json;
//                                    FINAL_ONLY=N: the Nth section alone)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { world, S, text, riftSpace, RIFT } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const copy = x => JSON.parse(JSON.stringify(x));
const lastPic = () => ({ ...copy(scene[scene.length - 1]), comet: 1, kind: "picture" });
let passed = 0, section = 0;
const ONLY = process.env.FINAL_ONLY ? Number(process.env.FINAL_ONLY) : null;
const on = () => ++section === ONLY || ONLY === null;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };

// ---- Whole Mac in the full layout (as fp.mjs's): two spaces, four terminals, the fake engine set up by SET first --------
const SPACES = [
  riftSpace({ tabs: [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }] }),
  { id: "sp2", index: 2, name: "notes", named: true, folder: "/Users/owner/notes", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] },
];
const pane = (id, terminal, tab, title = "zsh") => ({ pane: id, terminal, tab, title, name: null, focused: false, zoomed: false });
const PANES = [pane("p1", "t1", "tb1", "kiro"), pane("p2", "t2", "tb1"), pane("p3", "t3", "tb2", "cargo"), pane("p5", "t5", "tc1", "npm")];
const prog = (key, name, o = {}) => ({ key, name, icon: null, tint: false, tile: null, color: null, shell: false, agent: false, ...o });
const TERMS = [
  { address: "t1", state: "running", status: "working", parent: null, labels: {}, program: prog("kiro", "Kiro", { agent: true }), foreground: { pid: 101, argv: ["kiro"] } },
  { address: "t2", state: "running", status: null, parent: null, labels: {}, program: prog("shell", "zsh", { shell: true }), foreground: { pid: 102, argv: ["-zsh"] } },
  { address: "t3", state: "running", status: null, parent: null, labels: {}, program: prog("program", "cargo"), foreground: { pid: 103, argv: ["cargo", "test"] } },
  { address: "t5", state: "running", status: null, parent: null, labels: {}, program: prog("program", "npm"), foreground: { pid: 105, argv: ["npm", "install"] } },
];
// (Each failure the monitor showed, by its code, in m.failed.)
const macWorld = async (set = () => {}, o = {}) => {
  const w = await world({ spaces: SPACES, pics: [lastPic()], map: "tree", whole: false, size: [2400, 1100], first: true, ...o });
  w.h.panes = copy(PANES);
  w.h.terminals = copy(TERMS);
  set(w.core);
  await w.frame();
  const m = w.monitor(), fail = m.fail.bind(m);
  m.failed = [];
  m.fail = (a, cx) => { m.failed.push(a?.code); return fail(a, cx); };
  await w.click("top-tab-name:mac");
  await w.frame(5);
  return w;
};
const hintNow = w => text(w.byId("comet-hint")) ?? "";
const UNWRITABLE = "track.json can't be written: if serve starts again, Whole Mac goes back to the terminals the file last kept";

// ---- 1. (FP's track list and why x M3b's run) serve started again while Whole Mac is shown: comet-core asked again which
// ---- terminals Whole Mac records and why (a change the old serve couldn't write is gone, its why with it) ---------------
if (on()) {
  const w = await macWorld(C => { C.run = 1111; C.trackWhy = UNWRITABLE; }), m = w.monitor(), C = w.core;
  await w.frame(1000);
  assert(m.state === "ok" && m.pic?.space?.id === "mac" && m.run === 1111, `(Whole Mac's picture of run 1111: ${m.state}, ${m.run})`);
  // (t3 recorded: a change this serve couldn't write to track.json, its answer's why says so.)
  await w.click("insp-mac:t3");
  await w.frame(5); await w.frame(5);
  assert(m.macTerms?.includes("t3") && m.macList().find(r => r.terminal === "t3")?.on && w.byId("insp-mac-why"), "(t3 recorded, the why's icon lit)");
  const tracks0 = C.calls.filter(c => c[0] === "track");
  assert(tracks0.length === 2 && tracks0[0].length === 3 && tracks0[1].length === 6, `(asked once for the list, once for t3's change: the first picture's run only kept: ${JSON.stringify(tracks0)})`);
  const n0 = C.calls.length;
  // (serve started again: Whole Mac's record begun again, its terminals what track.json last kept (none), its why null.)
  C.restart(2222, { tracks: [] });
  for (let i = 0; i < 10 && m.run !== 2222; i++) await w.frame(500);
  await w.frame(5); await w.frame(5);
  assert(m.state === "ok" && m.run === 2222 && m.pic?.space?.id === "mac", `the new run's picture taken (${m.state}, ${m.run})`);
  const asked = C.calls.slice(n0).filter(c => c[0] === "track");
  assert(asked.length === 1 && asked[0].length === 3, `track asked again, once, for the list (${JSON.stringify(asked)})`);
  assert(!w.byId("insp-mac-why") && (m.macWhy ?? null) === null, "the restarted serve's why (null): the icon gone");
  assert(m.macTerms?.length === 0 && !m.macList().find(r => r.terminal === "t3")?.on, `t3 no longer said to be recorded (${JSON.stringify(m.macTerms)})`);
  await w.hover("insp-mac:t3");
  assert(/then records what it runs/.test(hintNow(w)) && !/records cargo/.test(hintNow(w)), `its row offers to record it again: ${hintNow(w)}`);
  await w.hover("insp-mac:t3", false);
  // (A picture of the same run after it: nothing asked.)
  const n1 = C.calls.length;
  C.macPicture();
  await w.frame(5); await w.frame(5);
  assert(!C.calls.slice(n1).some(c => c[0] === "track"), "a picture of the same run: track not asked");
  assert(!m.failed.includes("bad_args") && !m.failed.includes("no_space"), `no failure shown but the cut call's (${m.failed})`);
  // (Another space shown, serve started again meanwhile, then Whole Mac's tab again: asked once, as any showing of it,
  // not once more for its first picture's run.)
  S.setShared("comet.mark", { space: RIFT, at: w.h.clock });
  await w.frame(5); await w.frame(5);
  assert.equal(m.space?.id, RIFT, "(another space shown)");
  C.restart(3333);
  await w.frame(1000);
  const n2 = C.calls.length;
  // (Its first picture after the track list's ask (a slower next): that picture's run only kept.)
  C.sleep.next = 300;
  await w.click("top-tab-name:mac");
  for (let i = 0; i < 10 && !(m.space?.id === "mac" && m.run === 3333); i++) await w.frame(500);
  await w.frame(5); await w.frame(5);
  delete C.sleep.next;
  const asked2 = C.calls.slice(n2).filter(c => c[0] === "track");
  const first = C.calls.slice(n2).findIndex(c => c[0] === "track"), pic1 = C.calls.slice(n2).findIndex(c => c[0] === "next");
  assert(first >= 0 && pic1 >= 0, `(track and next asked: ${JSON.stringify(C.calls.slice(n2))})`);
  assert(m.space?.id === "mac" && m.run === 3333 && asked2.length === 1, `Whole Mac again after a restart: its picture of run 3333, track asked once (${m.run}, ${JSON.stringify(asked2)})`);
  // (macRunOf itself, whichever comes first, the track list or the first picture: a first picture's run kept, nothing
  // asked; the same run nothing; another run (null too) asked again at the Inspector's next draw; another space's
  // picture lets the run go.)
  const asks = [];
  for (const [run, before] of [[7, undefined], [7, 7], [8, 7], [null, 8], [null, null], [9, null]]) {
    m.macAsked = true; m.macRun = before;
    m.macRunOf({ run });
    asks.push(m.macAsked ? "kept" : "asked");
  }
  assert.deepEqual(asks, ["kept", "kept", "asked", "asked", "kept", "asked"], `macRunOf: ${asks}`);
  m.macAsked = true; m.macRun = 7;
  const id = m.space; m.space = { ...id, id: RIFT };
  m.macRunOf({ run: 9 });
  m.space = id;
  assert(m.macAsked && m.macRun === undefined, "another space's picture: nothing asked, the run let go");
  m.macRunOf({ run: 10 });
  assert(m.macAsked && m.macRun === 10, "then Whole Mac's first picture: its run kept, nothing asked");
  noErrors(w);
  pass("(FP x M3b) serve started again while Whole Mac is shown (E6's run changed): its record begun again is taken at once, comet-core asked again which terminals it records (track, once): a change the old serve couldn't write is gone (t3 offered to record again) and its why with it (the icon gone); a picture of the same run asks nothing; shown again after a restart elsewhere: asked once");
}

// ---- 2. (FP's why x M3b's run x FP's --run let go) rolled back to an engine before E6 that has Whole Mac (E7b's: no --run,
// ---- no why in its answers) while Whole Mac shows a why: --run refused and let go, its picture (no run) taken, track asked
// ---- again: the why gone, the terminals what track.json kept --------------------------------------------------------
if (on()) {
  const w = await macWorld(C => { C.run = 1111; C.trackWhy = UNWRITABLE; }), m = w.monitor(), C = w.core;
  await w.frame(1000);
  await w.click("insp-mac:t3");
  await w.frame(5); await w.frame(5);
  assert(m.run === 1111 && m.macTerms?.includes("t3") && w.byId("insp-mac-why"), `(run 1111, t3 recorded, the why's icon lit: ${m.run})`);
  const n0 = C.calls.length;
  // (E7b's engine installed again: serve started again as it, track.json's list (t1 alone), no why in any answer.)
  C.noRun = true;
  C.restart(null, { tracks: ["t1"], why: undefined });
  for (let i = 0; i < 12 && !(m.pic?.space?.id === "mac" && m.run === null && m.pic.seq === 1); i++) await w.frame(500);
  await w.frame(5); await w.frame(5);
  const nexts = C.calls.slice(n0).filter(c => c[0] === "next"), asked = C.calls.slice(n0).filter(c => c[0] === "track");
  assert(m.state === "ok" && m.pic?.space?.id === "mac" && m.run === null, `the older engine's picture taken (${m.state}, run ${m.run})`);
  assert(nexts[0]?.includes("--run") && nexts.slice(1).every(c => !c.includes("--run")), `--run refused once, then asked without it (${JSON.stringify(nexts)})`);
  assert(asked.length === 1 && asked[0].length === 3, `track asked again, once, for the list (${JSON.stringify(asked)})`);
  assert(!w.byId("insp-mac-why") && (m.macWhy ?? null) === null, "its answer has no why: the icon gone");
  assert.deepEqual(m.macTerms, ["t1"], "the terminals what track.json kept");
  assert(!m.failed.includes("bad_args") && !m.failed.includes("no_space"), `no refusal shown (${m.failed})`);
  // (Its next pictures (no run either): nothing asked.)
  const n1 = C.calls.length;
  C.macPicture();
  await w.frame(5); await w.frame(5);
  assert(!C.calls.slice(n1).some(c => c[0] === "track"), "a picture with no run again: track not asked");
  noErrors(w);
  pass("(FP x M3b) rolled back to an engine before E6 that has Whole Mac while Whole Mac shows a why: --run refused once and let go, its picture (no run) taken, track asked again once: no why in its answer (the icon gone), the terminals what track.json kept; its next picture asks nothing");
}

// ---- 3. (FP's two asks x M3b's run) rolled back to an engine before E6 and before Whole Mac while Whole Mac is shown: next's
// ---- --run refused and let go, asked again without it, then no space mac: Whole Mac's cue, asked nothing more ----------
if (on()) {
  const w = await macWorld(C => { C.run = 1111; }), m = w.monitor(), C = w.core;
  await w.frame(1000);
  assert(m.state === "ok" && m.pic?.space?.id === "mac" && m.run === 1111, `(Whole Mac's picture of run 1111: ${m.state}, ${m.run})`);
  const n0 = C.calls.length;
  // (The engine installed before Whole Mac (main's): no --run, no track, no space mac; serve started again as it.)
  C.noRun = true; C.noTrack = true;
  C.restart(null);
  for (let i = 0; i < 12 && m.state !== "nomac"; i++) await w.frame(500);
  const nexts = C.calls.slice(n0).filter(c => c[0] === "next");
  assert.equal(m.state, "nomac", `said: this comet-core has no Whole Mac (${m.state})`);
  assert(w.byId("insp-nomac") && !w.byId("insp-drop") && !m.pic, "the cue in the empty process Inspector, no drop outline, no picture");
  assert(nexts.length >= 2 && nexts[0].includes("--run") && nexts.slice(1).every(c => !c.includes("--run")) && C.refused.some(c => c[0] === "next" && c.includes("--run")), `--run refused once, then asked without it (${JSON.stringify(nexts)})`);
  assert(!m.failed.includes("bad_args") && !m.failed.includes("no_space"), `never "comet-core refused the call" or "no such space" on the way (${m.failed})`);
  const asked = C.calls.length;
  for (let i = 0; i < 6; i++) await w.frame(5000);
  assert.equal(C.calls.length, asked, `nothing more asked (${JSON.stringify(C.calls.slice(asked))})`);
  // (The tab's note gone: the hint line says why and what to install.)
  assert(/Whole Mac needs a newer comet-core/.test(hintNow(w)), `the hint line says what to install: ${hintNow(w)}`);
  noErrors(w);
  pass("(FP x M3b) rolled back to an engine before E6 and before Whole Mac while Whole Mac is shown: the waiting call cut, next's --run refused once and let go, asked again without it, no space mac: Whole Mac's cue (a newer comet-core), never a refusal or no-such-space on the way, nothing more asked");
}

console.log(`\n${passed} sections passed`);
