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
import { world, S, text, op, opv, riftSpace, RIFT, loadMod, obsolete2b, showRow } from "./harness.mjs";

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
const mod = await loadMod(), TR = mod.tree, PT = mod.point, V = mod.view, CV = mod.canvas, { tries } = mod.comets;
// The owner's tick settings in the reference renders: a new file lives 2.5 s, a tick each 0.25 s.
const FAST = { start: 10, feed: 5, tick_s: 0.25 };
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], map: "tree", whole: false, pin: false, ...o, shared: { "comet.ticks": FAST, ...(o.shared ?? {}) } }); await w.frame(); return w; };
const near = (a, b, d = 1e-6) => Math.abs(a - b) <= d;
// (A row's spot on the canvas, the pointer brought there.)
// ((L2) Round 2b: a row's spot is on the file list (monitor.rowBox, the map area's px), not the free map's view.)
const spot = (m, k) => { const b = showRow(m, k); return { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }; };
const GROUP = "rift-many-\u2026";
const groupRow = L => L.rows.find(r => r.name === GROUP && r.group > 0) ?? null;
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
  // (The engine installed again the usual way: serve away a while (no_engine: the picture dropped, the map says so), then
  // started again tracking what track.json kept: asked again once its first picture comes, the gap notwithstanding.)
  const n3 = C.calls.length;
  C.mode = "no_engine";
  C.restart(4444, { tracks: ["t5"] });
  for (let i = 0; i < 12 && m.state !== "no_engine"; i++) await w.frame(500);
  assert(m.state === "no_engine" && !m.pic, `(serve away: ${m.state})`);
  C.mode = "ok";
  for (let i = 0; i < 16 && m.run !== 4444; i++) await w.frame(500);
  await w.frame(5); await w.frame(5);
  const asked3 = C.calls.slice(n3).filter(c => c[0] === "track" && c.length === 3);
  assert(m.state === "ok" && m.run === 4444 && asked3.length >= 1 && m.macTerms?.length === 1 && m.macTerms[0] === "t5", `serve back after a gap: track asked again, its list the file's (${m.state}, ${m.run}, ${JSON.stringify(asked3)}, ${JSON.stringify(m.macTerms)})`);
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
  pass("(FP x M3b) serve started again while Whole Mac is shown (E6's run changed): its record begun again is taken at once, comet-core asked again which terminals it records (track, once): a change the old serve couldn't write is gone (t3 offered to record again) and its why with it (the icon gone); a picture of the same run asks nothing; shown again after a restart elsewhere: asked once; serve back after a gap (no_engine, the picture dropped): asked again");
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

// ---- 4. (FP2's pointing by each file's life x FP's group rows that open) a group row's processes, closed or open, are those
// ---- of its folders' files' life now; open, its folders' rows lit with what's in them, a lit folder's group row at UP --
if (on()) {
  const T = V.ticksOf(FAST), H = new V.Health(), base = lastPic(), [pa, pb] = base.procs.filter(p => p.parent === null).slice(0, 2);
  const A = "1@1000/maker", B = "2@1000/checker", files = [1, 2, 3].map(i => `$TMPDIR/job-${i}/out.txt`);
  const pic = (seq, at, who) => ({ ...base, seq, at, files: [], alerts: [], unseen: 0,
    outside: files.map(p => ({ path: p, did: "read", last: Math.max(...who.map(x => x[3])), score: 1, who: copy(who) })),
    procs: [{ ...copy(pa), id: A, name: "maker", parent: null, running: true }, { ...copy(pb), id: B, name: "checker", parent: null, running: true }] });
  const lay = (p, open) => { const vis = V.visibleSet(p, { now: p.at, health: H, ticks: FAST }); return { vis, L: TR.treeLayout(copy(p), { now: p.at, nest: 3, visible: vis, open, tries: tries(null) }) }; };
  // (A made the three jobs' files at first; their life ran out; B read each again: B alone is of their life now.)
  const p1 = pic(1, 1000, [[A, "read", 1, 1000]]);
  lay(p1, {});
  const end = Math.max(...files.map(f => H.endsAt(f, FAST.tick_s))), t2 = end + 2000;
  const p2 = pic(2, t2, [[A, "read", 1, 1000], [B, "read", 1, t2]]);
  const { vis } = lay(p2, {});
  assert(files.every(f => H.since(f) >= end - 1), `(each file lives since its last life ran out: ${files.map(f => H.since(f))})`);
  const since = f => H.since(f), shut = TR.treeLayout(copy(p2), { now: t2, nest: 3, visible: vis, tries: tries(null) });
  const g = shut.rows.find(r => r.group === 3 && r.name.startsWith("job-"));
  assert(g && g.open === false && g.canOpen, `(the three jobs share a group row: ${shut.rows.map(r => r.name)})`);
  const litShut = PT.linked(shut, p2, { kind: "row", ref: g.key }, PT.touchesOf(shut, p2, since));
  assert.deepEqual([...litShut.procs], [B], `closed: the group row lights B alone, not A of an earlier life (${[...litShut.procs]})`);
  assert.deepEqual([...PT.linked(shut, p2, { kind: "row", ref: g.key }, PT.touchesOf(shut, p2)).procs].sort(), [A, B].sort(), "(every toucher without the lives, as merge-f3 lit them)");
  const open = TR.treeLayout(copy(p2), { now: t2, nest: 3, visible: vis, open: { [g.key]: true }, tries: tries(null) }), go = open.row.get(g.key);
  const kids = open.rows.filter(r => r.parent === g.key), Tt = PT.touchesOf(open, p2, since);
  assert(go.open && kids.length === 3 && kids.every(k => k.kind === "dir" && k.depth === go.depth + 1), `(open: its three folders under it: ${kids.map(k => k.name)})`);
  const litOpen = PT.linked(open, p2, { kind: "row", ref: g.key }, Tt), fileRows = files.map(f => open.rowOf.get(f));
  assert(kids.every(k => litOpen.rows.has(k.key)) && fileRows.every(k => k && litOpen.rows.has(k)), "open: the group row lights its folders' rows and what's in them");
  assert.deepEqual([...litOpen.procs], [B], `open: and B alone (${[...litOpen.procs]})`);
  const litB = PT.linked(open, p2, { kind: "proc", ref: B }, Tt), litA = PT.linked(open, p2, { kind: "proc", ref: A }, Tt);
  assert(fileRows.every(k => litB.rows.has(k)) && kids.every(k => litB.rows.has(k.key) || litB.ups.has(k.key)) && litB.ups.has(g.key) && !litB.rows.has(g.key), "B's comet row lights the jobs' rows, the open group row at UP (a lit row's parent folder)");
  assert(litA.rows.size === 0 && litA.paths.size === 0, `A's lights none of them (${[...litA.rows]})`);
  const pt = new PT.Pointing();
  pt.since = since;
  pt.set({ kind: "proc", ref: B }, open, p2, 0);
  assert(pt.fadeAt("row", g.key) === PT.UP && fileRows.every(k => pt.fadeAt("row", k) === 1) && pt.fadeAt("proc", A) === PT.FADED, "so the group row reads UP, the jobs' rows 1, A's comet faded");
  // (The monitor: the scene's group open, the pointer resting on it: what main.js lights is what each file's life links.)
  const w = await treeWorld(), m = w.monitor(), g0 = groupRow(m.L);
  assert(g0, "(the scene's group row)");
  S.setShared(`comet.tree.open.${RIFT}`, { [g0.key]: true });
  S.call(w.root, "event", cx => { m.relayout(); m.refresh({ map: true, insp: true }, cx); });
  await w.frame(5);
  const gr = m.L.row.get(g0.key);
  assert(gr?.open && m.L.rows.some(r => r.parent === g0.key), "(open on the monitor's tree)");
  S.call(w.root, "event", cx => m.canvas.set({ x: gr.x - 60, y: gr.y - 60, z: 1 }, cx, true));
  await w.frame(30);
  await w.pointAt(spot(m, g0.key));
  await w.frame(PT.POINT_DWELL_MS + 20);
  const P = m.pointing?.P, want = PT.linked(m.L, m.pic, { kind: "row", ref: g0.key }, PT.touchesOf(m.L, m.pic, p => m.filters.health.since(p)));
  assert(P?.kind === "row" && P.ref === g0.key, `(resting on the open group row: ${JSON.stringify(P)})`);
  assert.deepEqual([...m.pointing.lit.procs].sort(), [...want.procs].sort(), "its processes: those of its folders' files' life now (Health.since)");
  assert(m.L.rows.filter(r => r.parent === g0.key).every(r => m.pointing.lit.rows.has(r.key)), "its folders' rows lit");
  await w.leaveCanvas();
  await w.frame(PT.POINT_DWELL_MS + 20);
  // (Their life run out, every file of the group read again by another process: resting on the open group row lights that
  // one alone, not the processes of their life before.)
  const inGroup = p => /^\$TMPDIR\/rift-many-/.test(p), before = new Set(), ents = q => [...(q.files ?? []), ...(q.outside ?? [])];
  for (const e of ents(m.pic)) if (inGroup(e.path) && Array.isArray(e.who)) for (const x of e.who) before.add(x[0]);
  const Bm = m.pic.procs.map(p => p.id).find(id => !before.has(id) && ![...before].some(b => b.startsWith(`${id}/`) || id.startsWith(`${b}/`)));
  assert(before.size > 0 && Bm, `(the group's touchers ${[...before].length}, another process ${Bm})`);
  for (let i = 0; i < 80 && [...m.L.rowOf.keys()].some(inGroup); i++) await w.frame(250);
  assert(![...m.L.rowOf.keys()].some(inGroup), "(the group's files gone, their life run out)");
  const back = lastPic(), t = m.now();
  for (const e of ents(back)) if (inGroup(e.path) && !e.folder) { e.who = [...(e.who ?? []), [Bm, "read", 1, t]]; e.last = t; e.did = "read"; delete e.gone; }
  back.seq = m.pic.seq + 1; back.at = t;
  w.core.push(back);
  for (let i = 0; i < 8 && m.pic?.seq !== back.seq; i++) await w.frame(60);
  await w.frame(30);
  const g1 = m.L.row.get(g0.key);
  assert(m.pic.seq === back.seq && g1?.open && m.L.rows.some(r => r.parent === g0.key), "(back on the map, the group open again)");
  S.call(w.root, "event", cx => m.canvas.set({ x: g1.x - 60, y: g1.y - 60, z: 1 }, cx, true));
  await w.frame(30);
  await w.pointAt(spot(m, g0.key));
  await w.frame(PT.POINT_DWELL_MS + 20);
  assert(m.pointing?.P?.ref === g0.key && m.pointing.lit.procs.has(Bm) && ![...before].some(id => m.pointing.lit.procs.has(id)), `resting on it again: the one that read them now alone (${[...(m.pointing?.lit?.procs ?? [])]})`);
  await w.leaveCanvas();
  noErrors(w);
  pass("(FP2 x FP) a group row's processes are those of its folders' files' life now, closed or open: three jobs made by A, their life run out, read again by B: the group row lights B alone (A only without the lives); open, its folders' rows and what's in them lit, B alone; B's comet row lights the jobs' rows with the open group row at UP, A's none; on the monitor, resting on the scene's open group row lights what each file's life links, and once their life ran out and another process read them, that one alone");
}

// ---- 5. (FP2's ease back x FP's Whole Mac cues) resting on a comet row in Whole Mac, then onto the why's icon: the light
// ---- goes at once, its words on the hint line; the Inspector drawn again (a picture, a track answer) keeps both; Whole
// ---- Mac lost under the pointer (an engine before it): the light goes at once ----------------------------------------
if (on()) {
  const WHOLE = JSON.parse(readFileSync(join(here, "fw-whole-mac.json"), "utf8"));
  const w = await macWorld(C => { C.run = 1111; C.trackWhy = UNWRITABLE; }), m = w.monitor(), C = w.core;
  await w.frame(1000);
  await w.click("insp-mac:t1");
  await w.frame(5);
  assert(C.macDid("t1", { procs: WHOLE.procs, files: WHOLE.files.filter(f => f.did), at: WHOLE.at }), "(t1 recorded)");
  await w.frame(5); await w.frame(5);
  const rows = w.ids(x => x.startsWith("insp-proc:"));
  assert(rows.length >= 3 && w.byId("insp-mac-why") && m.L?.mode === "tree", `(t1's programs listed, the why's icon in the head: ${rows.length})`);
  const procOf = x => m.D.procs.find(p => `insp-proc:${p.id}` === x);
  const leaf = rows.find(x => !m.D.procs.some(p => String(p.id).startsWith(`${procOf(x)?.id}/`)) && procOf(x)?.parent) ?? rows[rows.length - 1];
  const ids = m.D.procs.map(p => String(p.id));
  await w.hover(leaf);
  await w.frame(PT.POINT_DWELL_MS + 10);
  const P0 = m.pointing?.P;
  assert(P0?.kind === "proc" && ids.some(i => m.fadeAt("proc", i) === PT.FADED), `resting on a comet row: it lit, others faded (${JSON.stringify(P0)})`);
  // (Onto the why's icon: no rest, the light goes at once.)
  await w.hover(leaf, false);
  await w.hover("insp-mac-why");
  assert(!m.pointing.P && ids.every(i => m.fadeAt("proc", i) === 1), "onto the why's icon: every comet back to 1 at once (no rest)");
  assert(hintNow(w).includes(UNWRITABLE) && /doctor says how to fix it/.test(hintNow(w)), `its words on the hint line: ${hintNow(w)}`);
  // (A picture meanwhile (the Inspector drawn again): its words kept, nothing lit again.)
  C.macPicture();
  await w.frame(5); await w.frame(PT.POINT_DWELL_MS + 10);
  assert(!m.pointing.P && hintNow(w).includes(UNWRITABLE), `a picture meanwhile: nothing lit, its words kept (${hintNow(w)})`);
  await w.hover("insp-mac-why", false);
  // (Back on the row, resting: lit again; a track answer with no why (the Inspector drawn again, the icon gone): still lit.)
  await w.hover(leaf);
  await w.frame(PT.POINT_DWELL_MS + 10);
  assert(m.pointing?.P?.ref === P0.ref, "back on the row: lit again");
  C.trackWhy = null;
  S.call(w.root, "event", cx => m.macAsk(cx));
  await w.frame(5); await w.frame(PT.POINT_DWELL_MS + 10);
  assert(!w.byId("insp-mac-why") && m.pointing?.P?.ref === P0.ref && ids.some(i => m.fadeAt("proc", i) === PT.FADED), "a track answer with no why: the icon gone, the row still lit (no flicker)");
  // (Whole Mac lost under the pointer: an engine from before it installed again, serve started again as it.)
  C.noTrack = true; C.noRun = true;
  C.restart(null);
  for (let i = 0; i < 12 && m.state !== "nomac"; i++) await w.frame(500);
  assert(m.state === "nomac" && w.byId("insp-nomac"), `(Whole Mac lost: its cue: ${m.state})`);
  assert(!m.pointing.P && !m.pointing.on() && ids.every(i => m.fadeAt("proc", i) === 1), "the row gone from under the pointer: its light gone at once");
  noErrors(w);
  pass("(FP2 x FP) Whole Mac's cues with leaving eased back at once: resting on a comet row lights it; onto the why's icon the light goes at once and its words show, kept while a picture draws the Inspector again (nothing lit again); back on the row and resting, lit; a track answer with no why takes the icon away and leaves the row lit; Whole Mac lost under the pointer (an engine before it): the light gone at once, the cue shown");
}

// ---- 6. (FP2's Fit glide x FW's first places x FP's group rows that open) both Inspectors at their first places (pinned
// ---- at the view's sides), the view Fit: a click opening the group row keeps the zoom, then the view glides to the new Fit
// ---- in the part between both panels, Fit kept; closing it glides back ------------------------------------------------
const rowClick = async (w, key) => {
  const m = w.monitor(), c = w.canvasNode(), p = spot(m, key), e = w.canvasEvent(p);
  await w.pointAt(p);
  assert.equal(m.list.hit(p)?.el, `row:${key}`, `${key} under the pointer`);
  w.bubble(c, "on_mouse_down:left", { button: "left", click_count: 1, ...e }); w.bubble(c, "on_click", { click_count: 1, modifiers: {} });
  return w.frame();
};
if (on() && obsolete2b("merge-final.mjs 6: both Inspectors at their first places (pinned at the sides) with Fit between them as a group row opens and closes (no Fit or pinning in tree mode)")) {
  const w = await treeWorld({ first: true, view: "fit", size: [2400, 1100] }), m = w.monitor(), cv = m.canvas;
  for (let i = 0; i < 40 && (cv.glide || cv.fitWait || cv.zooming); i++) await w.frame(50);
  const F = cv.free();
  assert(cv.fitted && m.pinned() && m.filesPinned() && F.x > 0 && F.x + F.w < cv.w - 1, `(both Inspectors pinned at the sides, the view Fit between them: free ${Math.round(F.x)}-${Math.round(F.x + F.w)} of ${cv.w})`);
  const g0 = groupRow(m.L), z0 = cv.v.z, h0 = m.L.h;
  assert(g0 && !g0.open, "(the scene's group row, closed)");
  const glide = async (label, grows) => {
    const want = cv.fitIn(m.L, cv.free());
    assert(grows ? m.L.h > h0 + 100 && want.z < z0 - 0.01 : near(m.L.h, h0, 1) && near(want.z, z0, 1e-3), `(${label}: the tree ${Math.round(h0)} -> ${Math.round(m.L.h)} px, Fit ${want.z.toFixed(3)})`);
    const zA = cv.v.z;
    assert(cv.fitWait && !cv.glide, `${label}: at the click no jump (${zA.toFixed(3)}), the refit waiting`);
    await w.frame(CV.FIT_WAIT_MS + 5);
    assert(cv.glide?.fly && cv.glide.fit, `${label}: then a glide to the new Fit`);
    const zs = [cv.v.z];
    let k = 0;
    for (; k < 60 && cv.glide; k++) { await w.frame(16); zs.push(cv.v.z); assert(cv.fitted, `${label}: Fit kept at every step`); }
    const mid = zs.filter(z => Math.min(zA, want.z) + 0.002 < z && z < Math.max(zA, want.z) - 0.002);
    assert(mid.length >= 3, `${label}: eased, never a jump (${zs.map(z => z.toFixed(3)).join(" ")})`);
    const end = cv.fitIn(m.L, cv.free()), v = cv.v, Fn = cv.free();
    assert(near(v.z, end.z) && near(v.x, end.x) && near(v.y, end.y) && cv.fitted && near(cv.fitted.h, m.L.h), `${label}: on the new Fit at its end, still Fit`);
    const left = (m.L.tree?.x ?? 0) - v.x, right = (m.L.tree ? m.L.tree.x + m.L.tree.w : m.L.w) - v.x;
    assert(left * v.z >= Fn.x - 1 && right * v.z <= Fn.x + Fn.w + 1, `${label}: the tree between both panels (${Math.round(left * v.z)}-${Math.round(right * v.z)} in ${Math.round(Fn.x)}-${Math.round(Fn.x + Fn.w)})`);
    return k;
  };
  await rowClick(w, g0.key);
  assert(m.L.row.get(g0.key)?.open, "(the click opened it)");
  const k1 = await glide("opened", true);
  // (Closed again: back to the Fit it had.)
  await rowClick(w, g0.key);
  assert(!m.L.row.get(g0.key)?.open, "(the second click closed it)");
  const k2 = await glide("closed", false);
  await w.leaveCanvas();
  noErrors(w);
  pass(`(FP2 x FW x FP) both Inspectors at their first places, the view Fit between them: opening the group row keeps the zoom at the click, then ${CV.FIT_WAIT_MS} ms on the view glides to the new Fit (${k1 * 16} ms, eased, Fit kept) with the tree between both pinned panels; closing it glides back the same way (${k2 * 16} ms)`);
}

// ---- 7. (FP2's leave with the Inspectors' rows) the part pointed at gone from under the pointer with a new picture (a
// ---- picked comet's child row whose process went, a files Inspector row whose file went): its light goes at once, as a
// ---- leave (their hovers are dropped as the Inspectors are drawn again, after the new layout's pointing looked) -------
if (on()) {
  const w = await treeWorld(), m = w.monitor(), ents = q => [...(q.files ?? []), ...(q.outside ?? [])];
  const rows = w.ids(x => x.startsWith("insp-proc:"));
  const parent = rows.find(x => m.D.procs.filter(p => String(p.id).startsWith(`${x.slice(10)}/`)).length >= 2);
  assert(parent, `(a comet with children: ${rows.length} rows)`);
  await w.click(parent);
  await w.frame(5);
  const kid = w.ids(x => /^insp-child:/.test(x))[0];
  assert(m.D?.kind === "proc" && kid, `(picked: its Inspector lists its children: ${m.D?.kind})`);
  await w.hover(kid);
  await w.frame(PT.POINT_DWELL_MS + 10);
  const pid = m.pointing?.P?.ref;
  assert(m.pointing?.P?.kind === "proc" && pid && m.pointing.on(), "(resting on a child's row: lit)");
  const mine = id => String(id) === pid || String(id).startsWith(`${pid}/`);
  const pic = lastPic();
  pic.seq = m.pic.seq + 1; pic.at = m.now();
  pic.procs = pic.procs.filter(p => !mine(p.id));
  for (const e of ents(pic)) if (Array.isArray(e.who)) e.who = e.who.filter(x => !mine(x[0]));
  w.core.push(pic);
  for (let i = 0; i < 8 && m.pic?.seq !== pic.seq; i++) await w.frame(60);
  await w.frame(5);
  assert(m.D?.kind === "proc" && !w.byId(kid) && !m.hovers.some(h => h.el === kid), "(its process gone: its row and its hover gone, the comet still picked)");
  assert(!m.pointing.P && !m.pointing.on() && m.L.rows.every(r => m.fadeAt("row", r.key) === 1), `its light gone at once, every row back to 1 (${JSON.stringify(m.pointing.P)})`);
  S.call(w.root, "event", cx => { m.sel = null; m.refresh({ map: true, insp: true, hint: true }, cx); });
  await w.frame(5);
  // (A files Inspector row whose file goes from the map with the next picture.)
  const f = m.F.rows.find(r => !r.sens && w.byId(`files-row:${r.path}`) && ents(m.pic).filter(e => e.path === r.path).length === 1);
  assert(f, "(a files row)");
  await w.hover(`files-row:${f.path}`);
  await w.frame(PT.POINT_DWELL_MS + 10);
  assert(m.pointing?.P?.kind === "file" && m.pointing.P.ref === f.path, "(resting on the files row: lit)");
  const pic2 = lastPic();
  pic2.seq = m.pic.seq + 1; pic2.at = m.now();
  pic2.procs = pic2.procs.filter(p => !mine(p.id));
  pic2.files = pic2.files.filter(e => e.path !== f.path); pic2.outside = pic2.outside.filter(e => e.path !== f.path);
  w.core.push(pic2);
  for (let i = 0; i < 8 && m.pic?.seq !== pic2.seq; i++) await w.frame(60);
  await w.frame(5);
  assert(!w.byId(`files-row:${f.path}`) && !m.pointing.P && !m.pointing.on(), `its file gone: the light gone at once (${JSON.stringify(m.pointing.P)})`);
  noErrors(w);
  pass("(FP2's leave with the Inspectors' rows) the part pointed at gone from under the pointer with a new picture: a picked comet's child row whose process went, a files Inspector row whose file went: the light goes at once, every row back to 1 (their hovers dropped as the Inspectors are drawn again, after the new layout's pointing looked)");
}

console.log(`\n${passed} sections passed`);
