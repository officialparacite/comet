// (Part FIX-2Ck, Dec 17 2026) PC-2Ce's and REV-POLISH-2Cf's findings on the merged head (ececf260), each judged by what's
// drawn and each failing there:
//   flow   (PC-2Ce's Q2) A staged picture's commit gives the flow the commit's own time (main.js stageCommit, relayCommit:
//          this.now()), not the clock when its stages began (St.base). Each stage gap's turn comes STAGE_MS later, as
//          in the real app (Herdr's main thread busy between: on the PC a picture's staging spans 0.1-0.5 s). Every Tails
//          draw (Monitor.flowTailsNow) is judged from FROM s on: the flow's clock never goes back from one draw to the
//          next; a fade is first drawn at level 0.5 or more; no fading cable is drawn brighter than the draw before, nor any
//          cable with no picture since (a relayout's take at its stages' start made a cable resting by then whole again);
//          no cable goes between two draws while drawn over half bright; a new cable is first drawn as it grows from `/`. (ececf260: the clock back by the staging, cables
//          full and gone in one or two frames, some back at full first: PC-2Cd's finding 2.) ((FIX-2Cv) And no take of the
//          flow at a clock earlier than its own (REV-FIX-2Ck's Low 4: a relayout's take 150 or 300 ms early passed).)
//   pill   (PC-2Ce's Q3) The cable cap's +N pill counted again as cables drop (flow.js step: wire, not place, while the cap
//          holds some back), so it counts only what the cap still holds back and leaves with the last of its cables. A
//          burst of 100 rustc in the layout with the Safety limit's setting on (cap 64), then no picture for 9 s. Every
//          Circles draw after the last take: the pill only while all 64 places are taken (a cap holds nothing back with a
//          place free), never with no cable drawn, its count never up, none 8 s on. ((FIX-2Cv6, item 4; the lead's call) Now
//          the held-back runs whose rows lit with no cable still live at every draw, a place free or none drawn, never up,
//          none once those rows are dead: their cause stays accounted.) ((FIX-2Cv7, item 1; the lead's call) And only while
//          their cables would still be drawn with no cap, so the pill falls with the cables, never beside an empty map: (a),
//          and (a2) one more picture in which every run has ended; (c) the Safety limit turned off while it shows: the pill
//          and its words gone from the frame after the change; (d) the pointer on the pill as it falls: its words counting
//          with it at every frame. (9eed961d: "+40" beside an empty map 4.30-11.02 s, and after the limit was off.))
//          (ececf260: "+N" beside an empty map until the next picture: PC-2Cd's "+11" at 16.6.) ((FIX-2Cv3, FIX-2Cv2's what's
//          left 5) And (b) a recount during a cut cable's fade: two alerts' processes take drawn cables' places 200 ms
//          apart, the first cut one's fade ends while the second's goes on, and the pill still counts it, at every Circles
//          draw (FP-3, the pill let go at the first drop, drew no pill for the second's last 200 ms; the burst cuts none).
//          ((FIX-2Cv4, item 5) A cut cable fading now counts as drawn: what the pill counts there is the alert's process
//          waiting for the place its cut frees.) ((FIX-2Cv5, item 1) No firm one waits: each alert's process is drawn at
//          once beside the cut cable fading, so there the pill counts nothing, every touching process drawn.))
//   hint   (PC-2Ce's Q4; his saved rule: hovered text shows in full in the hint bar, a status said once) With the Safety
//          limit stepped on, its words show once, at the hint bar's right end in amber, not again as the line's note (said
//          only for the step back to off: main.js safeStep); hovered words too long for the room left of them take the
//          whole line, the Safety words stepping aside until the pointer leaves (draw.js hintWhole, drawHint's safeAside);
//          words that fit keep the Safety words beside them, and the line's own words decide it (click words included).
//          The layout at 2016 x 1085 over a picture with the files Inspector's eye-off mark (its 225-character words).
//          (ececf260: the words twice, dim left and amber right; the mark's cut at "… Watch › File …": PC-2Cd's findings 4
//          and 5.)
//   meter  (REV-POLISH-2Cf's issue 3) A lit row's meter drawn at its life from its light on, with no jump at the next layout
//          (treedraw.js listMeters: a running meter's end its row's as drawn, main.js litEndsLanded: the lights the flow
//          took after its layout that have landed, a folder by the rows under it). polish2c "lit"'s scene: nvim's build-up
//          of five pictures in a docked pane, then a sixth renewing src/f0..f5.rs, their pulses landing over ~2 s. Every
//          running meter as Herdr shows it (shown.mjs), each 16 ms for 2.6 s, within 1% of its bar from the life its row
//          has as drawn: a file row's by its light-aware end once its pulse has landed (before that it waits, drawn as
//          before), a folder's the latest of its rows' as drawn. (ececf260: f0's meter 18.5% of its bar short from its
//          light until the next layout, then a jump; the review's probe read 23.5%. The review's trial, its end by lifeEnds
//          clamped to now plus Row life: src's meter 5% short while a child's pulse travelled.)
// Run: node tests/mod/fix2ck.mjs   (FIX2CK_ONLY=flow,…: some sections; FIX2CK_REEL=<a folder of NNN.json>: the flow on that
// reel instead of the look-alike, e.g. comet-dev's vr/reels/mac-scene-2c-allon, as PC-2Ce's own checks ran)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { world, S, loadMod, text, opv, modFile, riftSpace, herdrDrawsAll } from "./harness.mjs";

// (Every world draws only what Herdr draws: stub.mjs drawnNow.)
herdrDrawsAll();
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
  const FROM = Number(process.env.FIX2CK_FROM ?? (REEL ? 13.0 : 2.0)), TO = Number(process.env.FIX2CK_TO ?? (REEL ? 15.8 : 9.0)), STAGE_MS = Number(process.env.FIX2CK_STAGE_MS ?? 50), NEW_MS = 100;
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
  // ((FIX-2Cv, REV-FIX-2Ck's Low 4) Every take of the flow (main.js flowTake: a picture's commit or a relayout's) at a clock
  // no earlier than the flow's own. One set back is drawn on from an earlier time (its ripples, lights and fades begun
  // early), and the next frame's step moves the clock on before any draw sees it, so the Tails judges below caught a
  // relayout's stale take only where its base fell just before a rest (4 ms here: 150 or 300 ms early passed).)
  const takeBack = [], fk = m.flowTake.bind(m);
  m.flowTake = (now, vis) => { if (m.flow && Number.isFinite(m.flow.now) && now < m.flow.now - 0.5) takeBack.push(`${Math.round(m.flow.now - now)} ms back at ${rel().toFixed(2)} s`); return fk(now, vis); };
  // (Every Tails draw: the flow's now and each cable's level at it, as the part draws them.)
  const draws = [], ft = m.flowTailsNow.bind(m);
  m.flowTailsNow = cx => {
    const el = ft(cx), FL = m.flow, r = rel();
    if (FL && r >= FROM && r <= TO) draws.push({ t: r, now: FL.now, seq: m.pic?.seq ?? null, capped: FL.capped ?? 0, cables: (FL.cables ?? []).map(c => ({ id: c.id, ends: c.ends ?? null, born: c.born, l: FL.level(c, FL.now) })) });
    return el;
  };
  // (Two quiet spells with no new picture, as when comet-core waits for a change, each with a relayout asked at its start
  // (a timer's or a setting's: relaySoon), so a staged relayout commits too; the second long enough for the running ones to
  // rest (REST_MS after their last touch, its picture's), with one more relayout asked 40 ms before that rest begins, so its
  // stages begin before it and it commits after.)
  const QUIET = REEL ? [] : [[3.0, 3.8], [4.6, 8.6]], quiet = t => QUIET.some(([a, b]) => t >= a && t < b), asked = new Set();
  const ASK = REEL ? [] : [3.05, 4.65, 4.5 - 0.04 + (mod.flow?.REST_MS ?? 3000) / 1000 - 0.04];
  let next = 0;
  while (rel() <= TO) {
    while (next < F.at.length && F.at[next] / 1000 <= rel()) { if (!quiet(F.at[next] / 1000)) w.core.push(F.pic(next, base)); next++; }
    for (const a of ASK) if (rel() >= a && !asked.has(a)) { asked.add(a); S.call(w.root, "event", cx => m.relaySoon(cx)); }
    await w.frame(16);
  }
  noErrors(w);
  let back = 0, worstBack = 0, low = 0, flash = 0, gone = 0, shown = 0, grown = 0, born = 0, up = 0;
  const first = new Map(), last = new Map(), seen = new Set(), short = id => String(id).split("/").pop(), ex = { back: [], gone: [], low: [], flash: [], grown: [], up: [] };
  const say = (k, s) => { if (ex[k].length < 3) ex[k].push(s); };
  for (let i = 0; i < draws.length; i++) {
    const D = draws[i], P = draws[i - 1];
    if (P && D.now < P.now - 0.5) { back++; worstBack = Math.max(worstBack, P.now - D.now); say("back", `the clock back ${Math.round(P.now - D.now)} ms at ${D.t.toFixed(2)} s`); }
    const here = new Set(D.cables.map(c => c.id));
    // (A cable new since the draw before grows from `/`: first drawn within a frame or two of its birth, not part-grown.)
    if (P) for (const c of D.cables) if (!seen.has(`${c.id}|${c.born}`) && Number.isFinite(c.born)) { born++; if (D.now - c.born > NEW_MS) { grown++; say("grown", `${short(c.id)} first drawn ${Math.round(D.now - c.born)} ms into its growth (${D.t.toFixed(2)} s)`); } }
    for (const c of D.cables) seen.add(`${c.id}|${c.born}`);
    // (With no picture since the draw before, no cable brighter: only a touch brings a resting one back.)
    if (P && P.seq === D.seq) { const was = new Map(P.cables.map(c => [c.id, c.l])); for (const c of D.cables) if (was.has(c.id) && c.l > was.get(c.id) + 0.01) { up++; say("up", `${short(c.id)} up ${was.get(c.id).toFixed(2)} -> ${c.l.toFixed(2)} with no picture since (${D.t.toFixed(2)} s)`); } }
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
  assert(staged >= 10 && relays >= 2 && first.size >= 20 && draws.length >= 100, `(flow) (the scene: ${what})`);
  assert.equal(back, 0, `(flow) the flow's clock never goes back between two Tails draws (${back} times, at most ${Math.round(worstBack)} ms): ${ex.back.join("; ")}`);
  assert.deepEqual(takeBack.slice(0, 3), [], `(flow) no take of the flow at a clock earlier than its own (${takeBack.length} takes)`);
  assert.equal(gone, 0, `(flow) no cable goes between two draws while drawn over half bright (${gone} times): ${ex.gone.join("; ")}`);
  assert.equal(low, 0, `(flow) every fade first drawn at level 0.5 or more (${low} of ${first.size} under): ${ex.low.join("; ")}`);
  assert.equal(flash, 0, `(flow) no fading cable drawn brighter than the draw before (${flash} times): ${ex.flash.join("; ")}`);
  assert.equal(up, 0, `(flow) no cable drawn brighter than the draw before with no picture since (${up} times): ${ex.up.join("; ")}`);
  assert(born >= 20, `(flow) (cables new in the window: ${born})`);
  assert.equal(grown, 0, `(flow) every new cable first drawn within ${NEW_MS} ms of its birth, growing from \`/\` (${grown} of ${born} later): ${ex.grown.join("; ")}`);
  pass(`(flow) ${what}: the flow's clock never back, no take behind it, every fade first drawn at 0.5 or more and only going down, no cable gone from over half bright, none brighter with no picture since, every new cable drawn from its birth`);
}

// ---- pill: the cable cap's +N goes with its cables (PC-2Ce's Q3) ----
if (on("pill")) {
  // ((FIX-2Cv7, item 1) Scenes: (a) the burst as before; (a2) one more picture at 1.5 s, in which every run has ended (the
  // held-back ones' cables, with no cap, would fade from that end as the drawn ones' do); (d) as (a), the pointer on the pill
  // from 3 s, its words on the hint line judged by the drawn text at every frame.)
  for (const [label, extra, hover] of [["(a)", null, false], ["(a2)", 15, false], ["(d)", null, true]]) {
  const w = await layoutOn(SPH), m = w.monitor(), base = H().clock + 100, rel = () => (H().clock - base) / 1000;
  const LASTPIC = extra ?? BURST_LAST;
  // (Every Circles draw: the pill (drawn while flow.capped is over 0: flowdraw.js capBox) and the cables drawn at it.)
  // ((FIX-2Cv6, item 4) WANT: the shown processes never drawn (no cable placed at any draw) whose newest touch is still within
  // Row life of its light (flow.js litOf, the light the tree draws a row's life from): those the +N counts now.) ((FIX-2Cv7,
  // item 1; the lead's call, Dec 18 05:05) And whose cable would still be drawn with no cap: running, till its rest (REST_MS
  // from that touch) plus GONE_MS; ended, till its rest or its end, the first, plus GONE_MS, its end as comet first drew a
  // picture of it ended (ENDS: a drawn cable's fade starts at that take).)
  const draws = [], fc = m.flowCirclesNow.bind(m), ever = new Set(), ends = new Map(), REST = 3000, GONE = mod.flow?.GONE_MS ?? 300;
  m.flowCirclesNow = cx => {
    const el = fc(cx), FL = m.flow;
    if (FL) {
      for (const c of FL.cables ?? []) ever.add(c.id);
      for (const p of FL.pic?.procs ?? []) if (!p.running && !ends.has(p.id)) ends.set(p.id, FL.now);
      const life = Number(m.L?.rowlife) * 1000, want = (FL.pic?.procs ?? []).filter(p => {
        if (ever.has(p.id)) return false;
        let n = null;
        for (const [path, t] of p.trail ?? []) if (!(n?.t >= t)) n = { path, t };
        for (const [path, , t] of p.places ?? []) if (!(n?.t >= t)) n = { path, t };
        return n !== null && FL.litOf(n.path, n.t) + life > FL.now && FL.now <= Math.min(n.t + REST, p.running ? Infinity : ends.get(p.id) ?? -Infinity) + GONE;
      }).length;
      draws.push({ t: rel(), seq: m.pic?.seq ?? null, pill: FL.capped > 0 ? FL.capped : 0, cables: (FL.cables ?? []).filter(c => FL.level(c, FL.now) > 0.001).length, placed: (FL.cables ?? []).length, want });
    }
    return el;
  };
  let next = 0, lastTake = null, most = 0, hov = null;
  const words = [];
  while (rel() <= BURST_LAST * EVERY / 1000 + 13) {
    while (next <= BURST_LAST && next * EVERY / 1000 <= rel()) { w.core.push(shift(burst(next), base - T0)); next++; }
    if (extra !== null && next > BURST_LAST && next <= extra && extra * EVERY / 1000 <= rel()) { w.core.push(shift(burst(extra), base - T0)); next = extra + 1; }
    if (m.pic && Number(m.pic.seq) === 2000 + LASTPIC && lastTake === null) lastTake = rel();
    if (hover && hov === null && lastTake !== null && rel() >= 3.0) { hov = rel(); if (w.byId("flow-capped")) await w.hover("flow-capped"); }
    most = Math.max(most, m.flow?.capped ?? 0);
    const t = await w.frame(16);
    if (hov !== null) { const pe = w.byId("flow-capped", t); words.push({ t: rel(), pill: pe ? Number(String(text(pe)).replace(/[^0-9]/g, "")) || 0 : 0, hint: text(w.byId("hint-text", t)) ?? "" }); }
  }
  noErrors(w);
  const after = draws.filter(d => lastTake !== null && d.t >= lastTake && d.seq === 2000 + LASTPIC);
  // ((FIX-2Cv6, item 4; REV-FIX-2Cv4's issue 4, the lead's call) The +N counts a held-back process while a row it lit with no
  // cable drawn lives, a place free or no cable drawn at all: so every draw after the last take counts exactly WANT (a draw's
  // slack where it changes). Before, the pill went with the last of its cables and never showed with a place free (PC-2Cd's
  // "+11" beside an empty map until the next picture), though the held-back runs' rows were still lit with no cable.)
  // ((FIX-2Cv7, item 1; REV-FIX-2Cv6's issue 2, the lead's call) And only while their cables would still be drawn with no cap
  // (WANT), so the pill falls with the cables: every held-back run here rests or ends as the drawn ones do, so never the pill
  // beside an empty map, and none 3.5 s after the last take. 9eed961d said "+40" beside an empty map from 4.30 s to 11.02 s,
  // every one of the forty rested, then +9, +5, +3, +1 to 12.16 s.)
  const odd = after.filter((d, i) => d.pill !== d.want && !(after[i - 1]?.want === d.pill || after[i + 1]?.want === d.pill)), free = after.filter(d => d.pill > 0 && d.placed < (mod.flow?.CABLES_MOST ?? 64)), empty = after.filter(d => d.pill > 0 && d.cables === 0), up = after.filter((d, i) => i > 0 && d.pill > after[i - 1].pill), late = after.filter(d => d.t >= lastTake + 3.5 && d.pill > 0);
  const counts = [...new Set(after.map(d => d.pill))].join(" ");
  console.log(`(pill) ${label} the burst: at most +${most} while it ran; the last take at ${lastTake?.toFixed(2)} s, then ${after.length} Circles draws, the pill's counts ${counts}${extra !== null ? `, gone at ${(after.find(d => !d.pill)?.t ?? NaN).toFixed(2)} s` : ""}`);
  assert(most >= 20 && lastTake !== null && after.length >= 20 && after[0].pill > 0, `(pill) ${label} (the scene: the cap held at most ${most} back; the last take at ${lastTake}; ${after.length} draws after it, the first with +${after[0]?.pill})`);
  // (A cap holds a process back only while its places are all taken: the pill with a place free counts one that isn't held.)
  assert.deepEqual(odd.slice(0, 3).map(d => `+${d.pill} at ${d.t.toFixed(2)} s, with ${d.want} held back whose rows lit with no cable live and whose cables would still be drawn with no cap (${d.placed} cables placed)`), [], `(pill) ${label} the +N counting at every draw after the last take the held-back processes whose rows lit with no cable still live and whose cables would still be drawn with no cap, a place free or not (${odd.length} draws off)`);
  assert.deepEqual(up.slice(0, 3).map(d => `+${d.pill} at ${d.t.toFixed(2)} s`), [], `(pill) ${label} the pill's count never up with no picture (${up.length} draws)`);
  assert.deepEqual(empty.slice(0, 3).map(d => `+${d.pill} at ${d.t.toFixed(2)} s`), [], `(pill) ${label} never the pill beside an empty map, the held-back runs resting or ending as the drawn ones do (${empty.length} draws)`);
  assert.deepEqual(late.slice(0, 3).map(d => `+${d.pill} at ${d.t.toFixed(2)} s`), [], `(pill) ${label} no pill 3.5 s after the last take, every run rested or ended (${late.length} draws)`);
  // ((FIX-2Cv7, item 1) (d) The pill's words with its count at every frame as it falls (a step's count: main.js capSeen), none
  // once it's gone; they had been taken at a refresh alone.)
  if (hover) {
    const say = n => `${n} ${n === 1 ? "cable" : "cables"} not drawn: Settings \u203a Map \u203a Safety limit is on`;
    const badW = words.filter((d, i) => i > 0 && (d.pill ? d.hint !== say(d.pill) : /cables? not drawn/.test(d.hint)) && (words[i - 1].pill ? words[i - 1].hint !== say(words[i - 1].pill) : /cables? not drawn/.test(words[i - 1].hint)));
    console.log(`(pill) (d) the pointer on the pill at ${hov?.toFixed(2)} s: ${words.filter(d => d.pill && d.hint === say(d.pill)).length} frames with its words matching it, ${badW.length} off`);
    assert(words.filter(d => d.pill && d.hint === say(d.pill)).length >= 20 && new Set(words.map(d => d.pill)).size >= 4, `(pill) (d) (the scene: the pill's words drawn with it ${words.filter(d => d.pill && d.hint === say(d.pill)).length} frames, its counts ${[...new Set(words.map(d => d.pill))].join(" ")})`);
    assert.deepEqual(badW.slice(0, 3).map(d => `+${d.pill} with ${JSON.stringify(d.hint.slice(0, 60))} at ${d.t.toFixed(3)} s`), [], `(pill) (d) the pill's words on the hint line counting what the pill counts at every frame as it falls (a frame's slack), and gone with it (${badW.length} frames)`);
  }
  pass(`(pill) ${label} a burst the cap held up to ${most} back${extra !== null ? ", every run ended in a picture at 1.5 s" : ""}, then no picture for 13 s: the pill counted ${counts} over ${after.length} Circles draws after the last take, the held-back runs whose rows lit with no cable lived and whose cables would still be drawn with no cap (${free.length} draws with a place free), never up, falling with the cables, never beside an empty map${hover ? ", its words on the hint line counting with it" : ""}`);
  }
  // ((FIX-2Cv7, item 1; REV-FIX-2Cv6's issue 1) (c) The Safety limit turned off while the pill shows: the same burst, the
  // pointer on the pill 1 s after the last take (its words on the hint line), the limit turned off (comet.safety false, as
  // Settings writes it) 0.2 s later. Herdr draws only the root at a shared write, so the frame of the change may still show
  // the parts as they were; from the frame after it, no pill and no "Safety limit is on" on the hint line, by the drawn text,
  // and none came back; no cable grew meanwhile (no touch came: a held-back process gets one only for a touch since).
  // (9eed961d: "+40" and its words for 6 s after, till the held-back rows died.) And (c2) the same with every layout staged as
  // on the PC (each stage a turn 50 ms on), so the relayout the change asks for takes the flow stages later.)
  for (const staged of [false, true]) {
    const w3 = await layoutOn(SPH), m3 = w3.monitor(), base3 = H().clock + 100, rel3 = () => (H().clock - base3) / 1000, F3 = [];
    if (staged) {
      const sg3 = m3.stageGap.bind(m3), sc3 = m3.stageCommit.bind(m3), rc3 = m3.relayCommit.bind(m3);
      m3.stageGap = async (St, cx, name) => { await cx.sleep(50); return sg3(St, cx, name); };
      m3.stageCommit = (St, cx) => { const r = sc3(St, cx); m3.workWas = 50; m3.layWas = 50; return r; };
      m3.relayCommit = (St, cx) => { const r = rc3(St, cx); m3.layWas = 50; return r; };
      m3.workWas = 50; m3.layWas = 50;
    }
    let next3 = 0, last3 = null, hov3 = null, off3 = null, born3 = null;
    while (rel3() <= BURST_LAST * EVERY / 1000 + 4) {
      while (next3 <= BURST_LAST && next3 * EVERY / 1000 <= rel3()) { w3.core.push(shift(burst(next3), base3 - T0)); next3++; }
      if (m3.pic && Number(m3.pic.seq) === 2000 + BURST_LAST && last3 === null) last3 = rel3();
      if (last3 !== null && hov3 === null && rel3() >= last3 + 1) { hov3 = rel3(); if (w3.byId("flow-capped")) await w3.hover("flow-capped"); }
      if (hov3 !== null && off3 === null && rel3() >= hov3 + 0.2) { S.call(w3.root, "event", () => S.setShared("comet.safety", false)); off3 = rel3(); born3 = new Set((m3.flow?.cables ?? []).map(c => `${c.id}|${c.born}`)); }
      const t = await w3.frame(16);
      if (hov3 !== null) F3.push({ t: rel3(), pill: w3.byId("flow-capped", t) ? text(w3.byId("flow-capped", t)) : null, hint: text(w3.byId("hint-text", t)) ?? "", off: off3 !== null, grew: born3 ? (m3.flow?.cables ?? []).filter(c => !born3.has(`${c.id}|${c.born}`)).map(c => c.id) : [] });
    }
    noErrors(w3);
    const before3 = F3.filter(d => !d.off), after3 = F3.filter(d => d.off), late3 = after3.slice(1);
    const shown3 = before3.filter(d => d.pill && /Safety limit is on/.test(d.hint)).length, bad3 = late3.filter(d => d.pill || /Safety limit is on/.test(d.hint)), grew3 = [...new Set(after3.flatMap(d => d.grew))];
    const c3 = staged ? "(c2)" : "(c)";
    console.log(`(pill) ${c3} the pointer on the pill at ${hov3?.toFixed(2)} s, the limit off at ${off3?.toFixed(2)} s: before it ${shown3} of ${before3.length} frames with the pill and its words; the frame of the change ${after3[0]?.pill ?? "no pill"}; then ${bad3.length} of ${late3.length} frames with the pill or "Safety limit is on"`);
    assert(off3 !== null && shown3 >= 5 && late3.length >= 60, `(pill) ${c3} (the scene: the pill and its words drawn ${shown3} frames before the change; ${late3.length} frames after it)`);
    assert.deepEqual(bad3.slice(0, 3).map(d => `${d.pill ?? "no pill"} and ${JSON.stringify(d.hint.slice(0, 60))} at ${d.t.toFixed(3)} s`), [], `(pill) ${c3} from the frame after the Safety limit is turned off no pill and no "Safety limit is on" on the hint line (${bad3.length} frames)`);
    assert.deepEqual(grew3, [], `(pill) ${c3} no cable grown for a held-back process once the limit is off, with no touch since`);
    pass(`(pill) ${c3} the Safety limit turned off with the pointer on the pill${staged ? ", every layout staged as on the PC" : ""}: the pill and its words gone from the frame after the change, never back, no cable grown for a held-back process with no touch since`);
  }
  // ((FIX-2Cv3, item 3; FIX-2Cv2's what's left 5) (b) A recount during a cut cable's fade: a drawn cable the cap cuts is still
  // counted in the +N while it fades (flow.js wire: cut), so when another cable drops meanwhile and step counts again (wire,
  // not place), the pill still counts it. 62 cargos touching every picture and old-1 and old-2, running, touched once at
  // the start (the oldest touches), fill the cap's 64 places; then cat-a's read of cfg/.env (an alert, so its process keeps
  // a cable) takes old-1's place, and cat-b's 200 ms later takes old-2's; no picture after that. old-1's fade ends while
  // old-2's goes on: the recount there must keep counting old-2. Every Circles draw from the first cut: the pill counts at
  // least the cut cables drawn fading. (FP-3, the pill let go at the first drop, drew none for old-2's last 200 ms; the
  // burst above cuts none, so it couldn't tell.))
  {
    const ENV = "cfg/.env", A = 15, LAST = A + 2, N = 62;
    const cutScene = k => {
      const at = T0 + k * EVERY, procs = [], touched = new Map(), alerts = [];
      const touch = (path, id, did, t) => { let L = touched.get(path); if (!L) touched.set(path, L = []); L.push([id, did, 1, t]); };
      const one = (id, pid, name, started, places) => {
        const pl = places.filter(p => p[2] <= at);
        for (const [p, did, t] of pl) touch(p, id, did, t);
        procs.push({ ...PROC, id, pid, name, argv: [name, "build"], argc: 2, parent: null, running: true, started, ended: null, at: pl.at(-1)?.[0] ?? null, trail: pl.map(([p, , t]) => [p, t]),
          places: pl.map(([p, did, t]) => [p, did, t]), files: pl.map(([p, , t]) => [p, 1, t]), read: pl.length, written: 0, last30: Z30() });
      };
      for (let c = 0; c < N; c++) one(`k-${c}@1`, 100 + c, "cargo", T0 - 50_000, [...Array(k + 1).keys()].slice(-10).map(j => [`app/c${c}/a${j % 4}.rs`, "read", T0 + j * EVERY - 30 + (c % 20)]));
      one("old-1@1", 801, "ld", T0 - 1000, [["old/o1.o", "read", T0 + EVERY - 50]]);
      one("old-2@1", 802, "ld", T0 - 1000, [["old/o2.o", "read", T0 + 2 * EVERY - 50]]);
      for (const [id, k0] of [["cat-a@1", A], ["cat-b@1", LAST]]) {
        if (k < k0) continue;
        const t = T0 + k0 * EVERY - 20;
        one(id, 900 + k0, "cat", t - 10, [[ENV, "read", t]]);
        alerts.push({ path: ENV, proc: id, at: t });
      }
      const files = [...touched].map(([path, who]) => { who.sort((a, b) => b[3] - a[3]); return { path, did: who[0][1], last: who[0][3], who: who.slice(0, 3), ...(path === ENV ? { sensitive: true } : {}) }; });
      return { comet: 1, kind: "picture", seq: 3000 + k, at, run: 7, space: { ...SPH, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 3, depth_all: 3 },
        files, outside: [], procs, alerts, unseen: alerts.length, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
    };
    const w2 = await layoutOn(SPH), m2 = w2.monitor(), base2 = H().clock + 100, rel2 = () => (H().clock - base2) / 1000;
    // ((FIX-2Cv4, item 5; REV-FIX-2Cv2's Nit) A cut cable fading is drawn and counted as drawn, not in the +N.) ((FIX-2Cv5,
    // item 1; the lead's call, Dec 17 23:58) And no firm one waits for its fade: each alert's process is drawn from its
    // picture's take, beside the cut cable fading, so here, every touching process drawn, the +N counts nothing: none, with
    // both cut cables fading and through the recount at old-1's drop, is "N cables not drawn" for a cable drawn. (FIX-2Cv4's
    // wait drew +1 and +2 for cat-a and cat-b, held back with their touches.))
    const D2 = [], fc2 = m2.flowCirclesNow.bind(m2), drawn2 = new Set(), CATS2 = [["cat-a@1", A], ["cat-b@1", LAST]];
    m2.flowCirclesNow = cx => {
      const el = fc2(cx), FL = m2.flow;
      if (FL) {
        const ids = new Set((FL.cables ?? []).map(c => c.id));
        // (WAITS: an alert's process whose picture is taken and whose cable was never drawn; NONE: the shown processes
        // touching within REST_MS with no cable placed, the most "N cables not drawn" can be.)
        D2.push({ t: rel2(), pill: FL.capped > 0 ? FL.capped : 0, placed: (FL.cables ?? []).length, cut: (FL.cables ?? []).filter(c => c.cut != null && FL.level(c, FL.now) > 0.001).map(c => c.id),
          waits: CATS2.filter(([id, k0]) => Number(FL.pic?.seq) >= 3000 + k0 && !ids.has(id) && !drawn2.has(id)).map(([id]) => id),
          none: (FL.pic?.procs ?? []).filter(p => !ids.has(p.id) && Math.max(-Infinity, ...(p.trail ?? []).map(x => x[1])) >= FL.now - 3000).length });
        for (const id of ids) drawn2.add(id);
      }
      return el;
    };
    let k2 = 0;
    while (rel2() <= LAST * EVERY / 1000 + 3) {
      while (k2 <= LAST && k2 * EVERY / 1000 <= rel2()) { w2.core.push(shift(cutScene(k2), base2 - T0)); k2++; }
      await w2.frame(16);
    }
    noErrors(w2);
    const i0 = D2.findIndex(d => d.cut.length > 0), from = i0 < 0 ? [] : D2.slice(i0);
    const both = from.filter(d => d.cut.includes("old-1@1") && d.cut.includes("old-2@1")).length, alone = from.filter((d, i) => d.cut.length === 1 && d.cut[0] === "old-2@1" && from.slice(0, i).some(x => x.cut.includes("old-1@1"))).length;
    const over = from.filter(d => d.pill > d.none), waited = from.filter(d => d.waits.length), CAP2 = mod.flow?.CABLES_MOST ?? 64, free2 = from.filter(d => d.pill > 0 && d.placed < CAP2);
    console.log(`(pill b) ${from.length} Circles draws from the first cut: ${both} with old-1 and old-2 both fading, ${alone} with old-2 fading after old-1's fade ended; the pill's counts ${[...new Set(from.map(d => d.pill))].join(" ")}`);
    assert(i0 >= 0 && both >= 2 && alone >= 3, `(pill b) (the scene: the first cut drawn ${i0 >= 0}; ${both} draws with both cut cables fading, ${alone} with old-2 fading after old-1's fade ended)`);
    assert.deepEqual(waited.slice(0, 3).map(d => `${d.waits.map(x => x.split("@")[0]).join(", ")} not drawn, its picture taken, at ${d.t.toFixed(2)} s`), [], `(pill b) each alert's process drawn from its picture's take, never waiting for the place a cut frees (${waited.length} Circles draws with one waiting)`);
    assert.deepEqual(over.slice(0, 3).map(d => `+${d.pill} with ${d.none} shown processes touching without a cable at ${d.t.toFixed(2)} s`), [], `(pill b) the +N counts no cable drawn, the cut ones fading among them, through the recount at another cable's drop (${over.length} Circles draws over)`);
    assert.deepEqual(free2.slice(0, 3).map(d => `+${d.pill} with ${d.placed} cables at ${d.t.toFixed(2)} s`), [], `(pill b) the +N pill drawn only while the cap's ${CAP2} places are all taken (${free2.length} draws with one free)`);
    pass(`(pill) (b) two alerts' processes taking drawn cables' places 200 ms apart, no picture after: each drawn at once beside the cut cable fading, the pill counting no cable drawn, ${alone} Circles draws of old-2 fading after old-1's fade ended`);
  }
}

// ---- hint: the Safety limit's words once, hovered words whole (PC-2Ce's Q4) ----
if (on("hint")) {
  const w = await layoutOn(SPH), m = w.monitor();
  // (A busy picture whose view holds back what the eye-off mark counts: its words name each, ~200 characters.)
  const P = { ...shift(looks(20), H().clock - (T0 + 20 * EVERY)), hidden_reads: 7098, held: { others: 0, backups: 1, idle: 0, devices: 404, details: 2643 } };
  w.core.push(P);
  for (let i = 0; i < 40; i++) await w.frame(50);
  noErrors(w);
  const W = main.SAFE_WORDS, bar = () => text(w.byId("comet-hint")), hintText = () => text(w.byId("hint-text") ?? w.byId("comet-hint"));
  const count = (s, x) => s.split(x).length - 1, amber = () => Boolean(w.byId("hint-safety"));
  assert(m.pic && Boolean(w.byId("files-held")), `(hint) (the eye-off mark drawn: ${Boolean(w.byId("files-held"))})`);
  // (a) The step on, nothing under the pointer: its words once, at the right end, the line drawn again for them at once.
  S.call(w.root, "event", cx => m.safeStep(2, cx));
  await w.frame(0);
  const a = bar();
  assert(count(a, W[2]) === 1 && amber() && !String(m.note?.text ?? "").startsWith("Safety limit"), `(hint) the step's words on the bar once, at its right end, not said again as a note (${count(a, W[2])} times; hint-safety ${amber()}; the note ${m.note?.text}): ${JSON.stringify(a.slice(0, 160))}`);
  S.call(w.root, "event", cx => m.safeStep(1, cx));
  await w.frame(0);
  assert(count(bar(), W[1]) === 1 && count(bar(), W[2]) === 0 && amber(), `(hint) step 2 to 1: step 1's words once, at the right end (${JSON.stringify(bar().slice(0, 160))})`);
  S.call(w.root, "event", cx => m.safeStep(2, cx));
  await w.frame(0);
  // (b) The eye-off mark hovered (GPUI's order: the mark, then the head it sits in): its words whole, the step's aside.
  const said = m.hintOf?.({ id: "files-held", kind: "files-held" })?.text ?? "";
  await w.hover("files-held"); await w.hover("files-head");
  const bt = hintText();
  assert(said.length > 150 && bt === said && !amber(), `(hint) the eye-off mark's ${said.length}-character words whole on the line, the Safety words aside (${bt.length} drawn: ${JSON.stringify(bt.slice(-50))}; hint-safety ${amber()})`);
  // (c) The pointer leaves: the Safety words back, once.
  await w.hover("files-head", false); await w.hover("files-held", false);
  await w.frame(0);
  assert(amber() && count(bar(), W[2]) === 1, `(hint) the pointer gone: the Safety words back, once (hint-safety ${amber()}; ${count(bar(), W[2])} times)`);
  // (d) A tree row whose words fit beside them: both shown, the row's whole.
  const rb = m.rowBox?.("docs");
  assert(rb, "(hint) (docs' row drawn)");
  await w.pointAt({ x: rb.x + 40, y: rb.y + rb.h / 2 }); await w.frame(50);
  const dt = hintText();
  assert(amber() && dt.includes("docs") && !/\u2026/.test(dt), `(hint) a row's short words and the Safety words both shown (${JSON.stringify(dt)}; hint-safety ${amber()})`);
  await w.leaveCanvas?.(); await w.frame(50);
  // (f) Around the room's edge, with click words at the line's right end: beside the Safety words only words drawn whole
  // there, aside only words that wouldn't be (hintLine's own line at the room left of them, as drawHint gives it).
  const D = await import(modFile("draw")), LK = await import(modFile("look"));
  const sw = m.safeWords(), SB = m.safeBox(), room = m.winW - (LK.textW(sw, SB.size) + SB.pl + SB.pr);
  const textOf = (el, id) => { const f = n => n && typeof n === "object" ? (S.idOf(n) === id ? n : (n.kids ?? []).map(f).find(Boolean) ?? null) : null; return text(f(el)); };
  let beside = 0, aside = 0;
  const off = [];
  for (let n = 120; n <= 280; n += 2) {
    const words = "src/abcdefghij-".repeat(20).slice(0, n), h = { text: words, click: "open it" };
    S.call(w.root, "event", () => { m.H = h; m.hint.set_props({ key: m.pk }); }); await w.frame(0);
    const drawn = hintText(), there = textOf(D.hintLine(h, [], room, false, m.see.panels, m.treeOn()), "hint-text");
    if (amber()) { beside++; if (drawn !== words) off.push(`${n} characters beside them, drawn ${drawn.length}`); }
    else { aside++; if (there === words) off.push(`${n} characters aside though whole beside them`); }
  }
  S.call(w.root, "event", () => { m.H = null; m.showHint(true); }); await w.frame(0);
  assert(beside >= 5 && aside >= 5 && off.length === 0, `(hint) hovered words with click words, 120 to 280 characters: beside the Safety words only when drawn whole there, aside only when they wouldn't be (${beside} beside, ${aside} aside): ${off.slice(0, 3).join("; ")}`);
  // (e) The step back to off, the pointer on docs' row: a soft note (P4), so the row's words stay while it's there; then, the
  // pointer gone, the line says it once.
  await w.pointAt({ x: rb.x + 40, y: rb.y + rb.h / 2 }); await w.frame(50);
  S.call(w.root, "event", cx => m.safeStep(0, cx));
  await w.frame(0);
  const et = hintText();
  assert(et.includes("docs") && count(bar(), W[0]) === 0 && !amber(), `(hint) the step back to off with a row under the pointer: its words stay, the note soft (${JSON.stringify(et)})`);
  await w.leaveCanvas?.(); await w.frame(50);
  assert(count(bar(), W[0]) === 1 && !amber() && m.note?.text === W[0], `(hint) the step back to off said once, as the line's note (${JSON.stringify(bar().slice(0, 120))}; hint-safety ${amber()})`);
  noErrors(w);
  pass(`(hint) the Safety limit's words once at the bar's right end (step 2, step 1, step 2 again), the eye-off mark's ${said.length}-character words whole while hovered with the Safety words aside and back once the pointer left, a short row's words beside them, hovered words with click words beside them only when whole there (${beside} lengths) and aside only when not (${aside}), the step back to off said once`);
}

// ---- meter: a lit row's meter at its life from its light (REV-POLISH-2Cf's issue 3) ----
if (on("meter")) {
  const { shown } = await import("./shown.mjs");
  const RIFT = riftSpace().id, FOLDER = riftSpace().folder, NV = "2@1/nvim";
  // (polish2c "lit"'s pictures: nvim writes src/f0..f(n-1).rs, 500 ms apart, the last 100 ms before the picture.)
  const pic = (T, seq, n) => {
    const touches = Array.from({ length: n }, (_, i) => [`src/f${i}.rs`, T - 100 - (n - 1 - i) * 500]);
    const nvim = { id: NV, pid: 400, name: "nvim", argv: ["nvim"], argc: 1, terminal: "w1:p1", tab: 1, agent: null, parent: null, running: true, started: T0 - 300_000, ended: null,
      count: 1, at: touches.at(-1)[0], trail: touches.map(([p, t]) => [p, t]), files: touches.map(([p, t]) => [p, 1, t]), places: touches.map(([p, t]) => [p, "write", t]),
      skipped: 0, read: 0, written: n, read_out: 0, written_out: 0, last30: Z30(), outside: false };
    return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs: [nvim],
      files: touches.map(([p, t]) => ({ path: p, did: "write", last: t, score: 1, who: [[NV, "write", 1, t]] })), outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
  };
  const PANE_R = { pane: "pR", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
  const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
  const w = await world({ pics: [], history: "off", size: [900, 700], props: { dock: "tokR" }, panes: [TERM, PANE_R], shared: { "comet.panes": { tokR: { pane: "pR", beside: null, point: RIFT } }, layout: "ram" } });
  const m = w.monitor(), sim = shown(w), U = mod.look.U, PAD = mod.tree.ROW_PAD;
  await w.frame(100);
  for (let k = 1; k <= 5; k++) { w.core.push(pic(H().clock + 50, k, k)); for (let i = 0; i < 10; i++) await w.frame(50); }
  await w.lights(6000);
  for (let i = 0; i < 10; i++) await w.frame(50);
  assert(!m.rowsWait?.size, `(meter) (every light landed before the sixth picture: ${m.rowsWait?.size} rows wait)`);
  const before = new Map(m.lifeEnds?.() ?? []);
  w.core.push(pic(H().clock + 50, 6, 6));
  const t0 = H().clock, bad = [], lit = new Set(), kinds = new Set();
  let n = 0, worst = 0, tag = "", waited = 0;
  for (let i = 0; i < 160; i++) {
    await w.frame(16);
    waited = Math.max(waited, m.rowsWait?.size ?? 0);
    const now = m.now(), L = m.L, rows = L?.rows ?? [], life = (Number(L?.rowlife) > 0 ? Number(L.rowlife) : 10) * 1000, ends = m.lifeEnds?.(), z = m.list.geo().text / U, at = m.list.places().at;
    const waits = k => Boolean(m.rowsWait?.has?.(k) || m.lookWait?.has?.(k) || m.redWait?.has?.(k));
    // (Each row's end as drawn: a row whose light waits by its end before the sixth picture, else by its light-aware end;
    // a folder's the latest of its rows' as drawn.)
    const drawnEnd = new Map(), kids = new Map();
    for (const r of rows) if (r.parent != null) { let K = kids.get(r.parent); if (!K) kids.set(r.parent, K = []); K.push(r.key); }
    for (let j = rows.length - 1; j >= 0; j--) {
      const r = rows[j], K = kids.get(r.key);
      drawnEnd.set(r.key, K ? Math.max(...K.map(k => drawnEnd.get(k)).filter(Number.isFinite), -Infinity) : waits(r.key) ? before.get(r.key) : ends?.get(r.key));
    }
    for (const nd of w.tree().all) {
      const id = String(S.idOf(nd) ?? "");
      if (!id.startsWith("meter:") || !id.includes("~list~")) continue;
      const rid = id.slice(6, id.indexOf("~list")), r = rows.find(x => String(x.id) === rid), p = r ? at.get(r.key) : null, e = r ? drawnEnd.get(r.key) : undefined;
      if (!r || !p || waits(r.key) || !Number.isFinite(e) || e - now < 1000) continue;
      if (Number.isFinite(before.get(r.key)) && e > before.get(r.key) + 1) lit.add(r.key);
      kinds.add(kids.has(r.key) ? "folder" : "file");
      n++;
      const hh = opv(nd, "h"), mw = p.w - 2 * PAD * z, v = sim.at(nd, "w"), want = Math.max(hh, mw * Math.min(1, (e - now) / life)), err = (v - want) / mw;
      if (Math.abs(err) > Math.abs(worst)) { worst = err; tag = `+${H().clock - t0} ms ${rid} ${(100 * err).toFixed(1)}%`; }
      if (Math.abs(err) > 0.01) bad.push(`+${H().clock - t0} ms: ${rid} drawn ${v.toFixed(1)} px for ${want.toFixed(1)} (${(100 * err).toFixed(1)}% of its bar; its id's end ${Math.round(Number(id.slice(id.lastIndexOf("~") + 1)) - e)} ms from its end as drawn)`);
    }
  }
  noErrors(w);
  console.log(`(meter) ${n} meter-frames judged, ${lit.size} rows lit by the sixth picture (${waited} waited), the worst ${tag || "none"}`);
  assert(n > 300 && lit.size >= 4 && waited >= 3 && kinds.has("folder") && kinds.has("file"), `(meter) (the scene: ${n} meter-frames, ${lit.size} rows lit, ${waited} waited, kinds ${[...kinds]})`);
  assert.deepEqual(bad.slice(0, 4), [], `(meter) every running meter as Herdr shows it within 1% of its bar from its row's life as drawn (${bad.length} meter-frames off)`);
  pass(`(meter) the sixth picture's ${lit.size} lit rows and their folders: ${n} running meter-frames as Herdr shows them, each 16 ms for 2.6 s, within 1% of their rows' life as drawn (the worst ${tag || "none"}), no jump at the next layout`);
}

console.log(`ALL ${passed} PASS`);
process.exit(0);
