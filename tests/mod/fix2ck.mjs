// (Part FIX-2Ck, Dec 17 2026) PC-2Ce's and REV-POLISH-2Cf's findings on the merged head (ececf260), each judged by what's
// drawn and each failing there:
//   flow   (PC-2Ce's Q2) A staged picture's commit gives the flow the commit's own time (main.js stageCommit, relayCommit:
//          this.now()), not the clock when its stages began (St.base). Each stage gap's turn comes STAGE_MS later, as
//          in the real app (Herdr's main thread busy between: on the PC a picture's staging spans 0.1-0.5 s). Every Tails
//          draw (Monitor.flowTailsNow) is judged from FROM s on: the flow's clock never goes back from one draw to the
//          next; a fade is first drawn at level 0.5 or more; no fading cable is drawn brighter than the draw before; no
//          cable goes between two draws while drawn over half bright. (ececf260: the clock back by the staging, cables
//          full and gone in one or two frames, some back at full first: PC-2Cd's finding 2.)
//   pill   (PC-2Ce's Q3) The cable cap's +N pill counted again as cables drop (flow.js step: wire, not place, while the cap
//          holds some back), so it counts only what the cap still holds back and leaves with the last of its cables. A
//          burst of 100 rustc in the layout with the Safety limit's setting on (cap 64), then no picture for 9 s. Every
//          Circles draw after the last take: the pill only while all 64 places are taken (a cap holds nothing back with a
//          place free), never with no cable drawn, its count never up, none 8 s on.
//          (ececf260: "+N" beside an empty map until the next picture: PC-2Cd's "+11" at 16.6.)
// Run: node tests/mod/fix2ck.mjs   (FIX2CK_ONLY=flow,…: some sections; FIX2CK_REEL=<a folder of NNN.json>: the flow on that
// reel instead of the look-alike, e.g. comet-dev's vr/reels/mac-scene-2c-allon, as PC-2Ce's own checks ran)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { world, S, loadMod } from "./harness.mjs";

const mod = await loadMod(), main = mod.main;
const H = () => globalThis.__cometHost;
const ONLY = process.env.FIX2CK_ONLY ?? null, on = id => ONLY === null || ONLY.split(",").includes(id);
const REEL = process.env.FIX2CK_REEL ?? null;
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };

// ---- the look-alike: a busy build, a picture every EVERY ms ----
// (An agent and five cargos running all along, each touching a file of its own folder every picture; and B rustc started
// each picture, each running 300-700 ms, reading a file when it starts and writing one as it ends, listed until LISTED_MS
// after it ended. So at any picture ~10 run and ~100 ended under 5 s ago: past the cable cap's 64 while the Safety limit is
// on (flow.js CABLES_MOST), cables fading every picture.)
const T0 = 1_800_000_000_000, HOME = "/Users/owner", TMP = "/private/var/folders/00/owner/T", EVERY = 100, B = Number(process.env.FIX2CK_B ?? 6), LISTED_MS = 6000;
const SPH = { id: "sph1c9a7e5b2d4f6081a3c5e7d9b1f2a40", name: "hl", folder: `${HOME}/work/hl` };
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
const PROC = { tab: "1", agent: null, terminal: "t1", skipped: 0, read_out: 0, written_out: 0, outside: false, count: 1 };
const rsStart = i => T0 + Math.floor(i / B) * EVERY + (i % B) * Math.floor(EVERY / B), rsLife = i => 300 + (i * 37) % 400;
const rsRead = i => `src/m${i % 6}/f${(i * 5) % 8}.rs`, rsWrite = i => `lib/n${i % 4}/g${(i * 3) % 8}.rs`;
function looks(k) {
  const at = T0 + k * EVERY, procs = [], touched = new Map();
  const touch = (path, id, did, t) => { let L = touched.get(path); if (!L) touched.set(path, L = []); L.push([id, did, 1, t]); };
  const one = (id, pid, name, parent, started, ended, places) => {
    const pl = places.filter(p => p[2] <= at);
    for (const [p, did, t] of pl) touch(p, id, did, t);
    procs.push({ ...PROC, id, pid, name, argv: [name, "build"], argc: 2, parent, running: ended === null || ended > at, started, ended: ended !== null && ended <= at ? ended : null,
      at: pl.at(-1)?.[0] ?? null, trail: pl.map(([p, , t]) => [p, t]), places: pl.map(([p, did, t]) => [p, did, t]), files: pl.map(([p, , t]) => [p, 1, t]),
      read: pl.filter(p => p[1] === "read").length, written: pl.filter(p => p[1] !== "read").length, last30: Z30() });
  };
  one("k-0@1", 100, "kiro", null, T0 - 60_000, null, [...Array(k + 1).keys()].slice(-20).map(j => [`docs/d${j % 8}.md`, "read", T0 + j * EVERY - 40]));
  for (let c = 1; c <= 5; c++) one(`k-${c}@1`, 100 + c, "cargo", "k-0@1", T0 - 50_000, null, [...Array(k + 1).keys()].slice(-20).map(j => [`app/k${c}/a${(j + c) % 8}.rs`, "read", T0 + j * EVERY - 20 * c]));
  for (let i = 0; rsStart(i) <= at; i++) {
    const s = rsStart(i), e = s + rsLife(i);
    if (e <= at && e < at - LISTED_MS) continue;
    one(`rustc-${i}@1`, 1000 + i, "rustc", "k-1@1", s, e, [[rsRead(i), "read", s + 10], [rsWrite(i), "write", e - 10]]);
  }
  const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 3) }; });
  return { comet: 1, kind: "picture", seq: 1000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 },
    files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
}
// (The pill's burst: the agent and three cargos touching every picture until BURST_LAST (1.0 s), and from picture 5 to 9 twenty rustc a
// picture, each running 500 ms, reading a file as it starts and writing one as it ends: 100 ended by 1.5 s, listed 6 s.)
const BURST_LAST = 10;
function burst(k) {
  const at = T0 + k * EVERY, procs = [], touched = new Map();
  const touch = (path, id, did, t) => { let L = touched.get(path); if (!L) touched.set(path, L = []); L.push([id, did, 1, t]); };
  const one = (id, pid, name, parent, started, ended, places) => {
    const pl = places.filter(p => p[2] <= at);
    for (const [p, did, t] of pl) touch(p, id, did, t);
    procs.push({ ...PROC, id, pid, name, argv: [name, "build"], argc: 2, parent, running: ended === null || ended > at, started, ended: ended !== null && ended <= at ? ended : null,
      at: pl.at(-1)?.[0] ?? null, trail: pl.map(([p, , t]) => [p, t]), places: pl.map(([p, did, t]) => [p, did, t]), files: pl.map(([p, , t]) => [p, 1, t]),
      read: pl.filter(p => p[1] === "read").length, written: pl.filter(p => p[1] !== "read").length, last30: Z30() });
  };
  const upTo = j => [...Array(Math.min(k, BURST_LAST) + 1).keys()].slice(-20).map(j);
  one("k-0@1", 100, "kiro", null, T0 - 60_000, null, upTo(j => [`docs/d${j % 8}.md`, "read", T0 + j * EVERY - 40]));
  for (let c = 1; c <= 3; c++) one(`k-${c}@1`, 100 + c, "cargo", "k-0@1", T0 - 50_000, null, upTo(j => [`app/k${c}/a${(j + c) % 8}.rs`, "read", T0 + j * EVERY - 20 * c]));
  for (let i = 0; i < 100; i++) {
    const s = T0 + (5 + Math.floor(i / 20)) * EVERY + (i % 20) * 4, e = s + 500;
    if (s > at || (e <= at && e < at - LISTED_MS)) continue;
    one(`rustc-${i}@1`, 1000 + i, "rustc", "k-1@1", s, e, [[`src/m${i % 6}/f${i % 9}.rs`, "read", s + 10], [`lib/n${i % 4}/g${i % 7}.rs`, "write", e - 10]]);
  }
  const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 3) }; });
  return { comet: 1, kind: "picture", seq: 2000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 },
    files, outside: [], procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
}
// (A reel's pictures moved to the stub's clock, as PC-2Ce's checks moved them.)
const shift = (p, d) => {
  const q = JSON.parse(JSON.stringify(p)), mv = x => typeof x === "number" ? x + d : x;
  q.at = mv(q.at);
  for (const l of [q.files, q.outside]) for (const e of l ?? []) {
    if (typeof e.last === "number") e.last = mv(e.last);
    if (typeof e.gone === "number") e.gone = mv(e.gone);
    for (const x of e.who ?? []) { x[3] = mv(x[3]); if (x[4] && typeof x[4] === "object") for (const k of Object.keys(x[4])) x[4][k] = mv(x[4][k]); }
  }
  for (const pr of q.procs ?? []) {
    for (const k of ["started", "ended"]) if (typeof pr[k] === "number") pr[k] = mv(pr[k]);
    for (const x of pr.trail ?? []) x[1] = mv(x[1]);
    for (const x of pr.places ?? []) x[2] = mv(x[2]);
    for (const x of pr.files ?? []) x[2] = mv(x[2]);
  }
  for (const a of q.alerts ?? []) if (typeof a.at === "number") a.at = mv(a.at);
  return q;
};
// (The pictures a scene feeds, by their time from the first: the reel's, or the look-alike's for MS ms.)
function feed(ms) {
  if (REEL) {
    const pics = readdirSync(REEL).filter(f => /^\d+\.json$/.test(f)).sort().map(f => JSON.parse(readFileSync(join(REEL, f), "utf8")));
    const t0 = pics[0].at;
    return { space: pics[0].space, at: pics.map(p => p.at - t0), pic: (i, d) => shift(pics[i], d - t0) };
  }
  const n = Math.floor(ms / EVERY) + 1;
  return { space: SPH, at: Array.from({ length: n }, (_, i) => i * EVERY), pic: (i, d) => shift(looks(i), d - T0) };
}
// (The layout on the space, 2016 x 1085 as PC-2Cd's pick runs, the Safety limit's setting on: the cable cap applies.)
async function layoutOn(space) {
  main.forgetHistories?.();
  const SP = { id: space.id, index: 1, name: space.name ?? "hl", named: true, folder: space.folder, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-1", index: 1, name: "1", active: true }] };
  const w = await world({ spaces: [SP], pics: [], history: 300, size: [2016, 1085], shared: { "comet.safety": true } });
  await w.frame(5);
  return w;
}

// ---- flow: the flow's clock at a staged commit (PC-2Ce's Q2) ----
if (on("flow")) {
  const FROM = Number(process.env.FIX2CK_FROM ?? (REEL ? 13.0 : 2.0)), TO = Number(process.env.FIX2CK_TO ?? (REEL ? 15.8 : 6.0)), STAGE_MS = Number(process.env.FIX2CK_STAGE_MS ?? 50), NEW_MS = 100;
  const F = feed(TO * 1000), w = await layoutOn(F.space), m = w.monitor();
  const base = H().clock + 100, rel = () => (H().clock - base) / 1000;
  // (The real app's staging: every picture taken in stages (the stub's work is light: the last picture's work held at 50
  // ms, STAGE_WORK_MS's side), each gap's turn STAGE_MS later.)
  // (And every relayout a timer or a setting asks staged too (the last layout's work held at 50 ms: relaySoon), its commit
  // relayCommit.)
  const sg = m.stageGap.bind(m), sc = m.stageCommit.bind(m), rc = m.relayCommit.bind(m);
  let commits = 0, staged = 0, relays = 0;
  m.stageGap = async (St, cx, name) => { await cx.sleep(STAGE_MS); return sg(St, cx, name); };
  m.stageCommit = (St, cx) => { const r = sc(St, cx); commits++; if (St.run !== undefined) staged++; m.workWas = 50; m.layWas = 50; return r; };
  m.relayCommit = (St, cx) => { const r = rc(St, cx); relays++; m.layWas = 50; return r; };
  m.workWas = 50; m.layWas = 50;
  // (Every Tails draw: the flow's now and each cable's level at it, as the part draws them.)
  const draws = [], ft = m.flowTailsNow.bind(m);
  m.flowTailsNow = cx => {
    const el = ft(cx), FL = m.flow, r = rel();
    if (FL && r >= FROM && r <= TO) draws.push({ t: r, now: FL.now, capped: FL.capped ?? 0, cables: (FL.cables ?? []).map(c => ({ id: c.id, ends: c.ends ?? null, born: c.born, l: FL.level(c, FL.now) })) });
    return el;
  };
  // (Two quiet spells with no new picture, as when comet-core waits for a change, each with a relayout asked at its start
  // (a timer's or a setting's: relaySoon), so a staged relayout commits too.)
  const QUIET = REEL ? [] : [[3.0, 3.8], [4.6, 5.4]], quiet = t => QUIET.some(([a, b]) => t >= a && t < b), asked = new Set();
  let next = 0;
  while (rel() <= TO) {
    while (next < F.at.length && F.at[next] / 1000 <= rel()) { if (!quiet(F.at[next] / 1000)) w.core.push(F.pic(next, base)); next++; }
    for (const [a] of QUIET) if (rel() >= a + 0.05 && !asked.has(a)) { asked.add(a); S.call(w.root, "event", cx => m.relaySoon(cx)); }
    await w.frame(16);
  }
  noErrors(w);
  let back = 0, worstBack = 0, low = 0, flash = 0, gone = 0, shown = 0, grown = 0, born = 0;
  const first = new Map(), last = new Map(), seen = new Set(), short = id => String(id).split("/").pop(), ex = { back: [], gone: [], low: [], flash: [], grown: [] };
  const say = (k, s) => { if (ex[k].length < 3) ex[k].push(s); };
  for (let i = 0; i < draws.length; i++) {
    const D = draws[i], P = draws[i - 1];
    if (P && D.now < P.now - 0.5) { back++; worstBack = Math.max(worstBack, P.now - D.now); say("back", `the clock back ${Math.round(P.now - D.now)} ms at ${D.t.toFixed(2)} s`); }
    const here = new Set(D.cables.map(c => c.id));
    // (A cable new since the draw before grows from `/`: first drawn within a frame or two of its birth, not part-grown.)
    if (P) for (const c of D.cables) if (!seen.has(`${c.id}|${c.born}`) && Number.isFinite(c.born)) { born++; if (D.now - c.born > NEW_MS) { grown++; say("grown", `${short(c.id)} first drawn ${Math.round(D.now - c.born)} ms into its growth (${D.t.toFixed(2)} s)`); } }
    for (const c of D.cables) seen.add(`${c.id}|${c.born}`);
    if (P) for (const c of P.cables) if (!here.has(c.id) && c.l > 0.5) { gone++; say("gone", `${short(c.id)} gone between two draws from level ${c.l.toFixed(2)} (${D.t.toFixed(2)} s)`); }
    for (const c of D.cables) {
      if (c.ends == null || !(D.now > c.ends)) continue;
      const k = `${c.id}|${c.ends}`;
      // (A fade begun before the window's first draw is judged from there on, not by where that draw found it.)
      if (!first.has(k)) { first.set(k, c.l); if (P && c.l < 0.5) { low++; say("low", `${short(c.id)} first drawn fading at level ${c.l.toFixed(2)}, ${Math.round(D.now - c.ends)} ms into its fade (${D.t.toFixed(2)} s)`); } }
      const was = last.get(k);
      if (was !== undefined && c.l > was + 0.01) { flash++; say("flash", `${short(c.id)} back up ${was.toFixed(2)} -> ${c.l.toFixed(2)} at ${D.t.toFixed(2)} s`); }
      if (c.l > 0.02 && c.l < 0.98) shown++;
      last.set(k, c.l);
    }
  }
  const what = `${REEL ? "the reel" : "the look-alike"}: ${draws.length} Tails draws ${FROM}-${TO} s, ${commits} commits (${staged} staged) and ${relays} staged relayouts, each gap ${STAGE_MS} ms later, ${first.size} fades drawn (${shown} part-faded cable draws), ${born} cables new`;
  console.log(`(flow) ${what}`);
  for (const k of Object.keys(ex)) for (const e of ex[k]) console.log(`  ${e}`);
  assert(staged >= 10 && relays >= 1 && first.size >= 20 && draws.length >= 100, `(flow) (the scene: ${what})`);
  assert.equal(back, 0, `(flow) the flow's clock never goes back between two Tails draws (${back} times, at most ${Math.round(worstBack)} ms): ${ex.back.join("; ")}`);
  assert.equal(gone, 0, `(flow) no cable goes between two draws while drawn over half bright (${gone} times): ${ex.gone.join("; ")}`);
  assert.equal(low, 0, `(flow) every fade first drawn at level 0.5 or more (${low} of ${first.size} under): ${ex.low.join("; ")}`);
  assert.equal(flash, 0, `(flow) no fading cable drawn brighter than the draw before (${flash} times): ${ex.flash.join("; ")}`);
  assert(born >= 20, `(flow) (cables new in the window: ${born})`);
  assert.equal(grown, 0, `(flow) every new cable first drawn within ${NEW_MS} ms of its birth, growing from \`/\` (${grown} of ${born} later): ${ex.grown.join("; ")}`);
  pass(`(flow) ${what}: the flow's clock never back, every fade first drawn at 0.5 or more and only going down, no cable gone from over half bright, every new cable drawn from its birth`);
}

// ---- pill: the cable cap's +N goes with its cables (PC-2Ce's Q3) ----
if (on("pill")) {
  const w = await layoutOn(SPH), m = w.monitor(), base = H().clock + 100, rel = () => (H().clock - base) / 1000;
  // (Every Circles draw: the pill (drawn while flow.capped is over 0: flowdraw.js capBox) and the cables drawn at it.)
  const draws = [], fc = m.flowCirclesNow.bind(m);
  m.flowCirclesNow = cx => {
    const el = fc(cx), FL = m.flow;
    if (FL) draws.push({ t: rel(), seq: m.pic?.seq ?? null, pill: FL.capped > 0 ? FL.capped : 0, cables: (FL.cables ?? []).filter(c => FL.level(c, FL.now) > 0.001).length, placed: (FL.cables ?? []).length });
    return el;
  };
  let next = 0, lastTake = null, most = 0;
  while (rel() <= BURST_LAST * EVERY / 1000 + 9) {
    while (next <= BURST_LAST && next * EVERY / 1000 <= rel()) { w.core.push(shift(burst(next), base - T0)); next++; }
    if (m.pic && Number(m.pic.seq) === 2000 + BURST_LAST && lastTake === null) lastTake = rel();
    most = Math.max(most, m.flow?.capped ?? 0);
    await w.frame(16);
  }
  noErrors(w);
  const after = draws.filter(d => lastTake !== null && d.t >= lastTake && d.seq === 2000 + BURST_LAST);
  const CAP = mod.flow?.CABLES_MOST ?? 64, free = after.filter(d => d.pill > 0 && d.placed < CAP), empty = after.filter(d => d.pill > 0 && d.cables === 0), up = after.filter((d, i) => i > 0 && d.pill > after[i - 1].pill), late = after.filter(d => d.t >= lastTake + 8 && d.pill > 0);
  const counts = [...new Set(after.map(d => d.pill))].join(" ");
  console.log(`(pill) the burst: at most +${most} while it ran; the last take at ${lastTake?.toFixed(2)} s, then ${after.length} Circles draws, the pill's counts ${counts}`);
  assert(most >= 20 && lastTake !== null && after.length >= 20 && after[0].pill > 0, `(pill) (the scene: the cap held at most ${most} back; the last take at ${lastTake}; ${after.length} draws after it, the first with +${after[0]?.pill})`);
  // (A cap holds a process back only while its places are all taken: the pill with a place free counts one that isn't held.)
  assert.deepEqual(free.slice(0, 3).map(d => `+${d.pill} with ${d.placed} cables at ${d.t.toFixed(2)} s`), [], `(pill) the +N pill drawn only while the cap's ${CAP} places are all taken (${free.length} Circles draws with one free)`);
  assert.deepEqual(empty.slice(0, 3).map(d => `+${d.pill} at ${d.t.toFixed(2)} s`), [], `(pill) never the +N pill with no cable drawn (${empty.length} Circles draws)`);
  assert.deepEqual(up.slice(0, 3).map(d => `+${d.pill} at ${d.t.toFixed(2)} s`), [], `(pill) the pill's count never up with no picture (${up.length} draws)`);
  assert.deepEqual(late.slice(0, 3).map(d => `+${d.pill} at ${d.t.toFixed(2)} s`), [], `(pill) no pill 8 s after the last take (${late.length} draws)`);
  pass(`(pill) a burst the cap held up to ${most} back, then no picture for 9 s: the pill counted ${counts} over ${after.length} Circles draws after the last take, only while the cap's places were all taken, never with no cable drawn, never up, gone with its cables`);
}

console.log(`ALL ${passed} PASS`);
process.exit(0);
