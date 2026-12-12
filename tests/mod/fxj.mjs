// Travelling comets and bursts joined into the flow (part FXJ of the flow redesign, contract.md "Phase 2" and "Started
// early" FX). ((B2-X) Round 2 removed the travel between folders (F2): the travel's and bursts' sections went with
// travel.js and bursts.js (f2.mjs checks round 2's flow); what's left is the monitor's poll: an answer that is the
// picture shown again lays nothing out.)
//   node tests/mod/fxj.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy, tests/mod/muts-fxj.json)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { world, S, HERE } from "./harness.mjs";

let passed = 0;
// (FXJ_ONLY=N runs the Nth section alone.)
const ONLY = process.env.FXJ_ONLY ? Number(process.env.FXJ_ONLY) : null;
let section = 0;
const on = () => { ++section; return section === ONLY || ONLY === null; };
const pass = s => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${s.slice(0, 80)}"`); passed++; console.log(`PASS: ${s}`); };

// ---- the monitor: the poll's answer that is the picture shown again ----------------------------------------------
const scene = JSON.parse(readFileSync(join(HERE, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const scenePic = i => ({ ...JSON.parse(JSON.stringify(scene[i])), comet: 1, kind: "picture" });
const treeWorld = async (o = {}) => { const w = await world({ pics: [scenePic(scene.length - 1)], ...o }); await w.frame(); return w; };
const nexts = w => w.core.calls.filter(c => c[0] === "next");
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const flowTimers = w => w.h.timers.filter(t => !t.cancelled && /flowWait/.test(String(t.fn))).length;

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
  const l1 = laid, mis0 = m.changesN.misfit, ch0 = m.changesN.changes, wait0 = w.core.waiting.length;
  // ((M8) E10c's rule (e10c-report.md): whatever a picture carries changing (here the space's always, as the mark set from
  // RAM) counts a new seq, so the record's change reaches a --changes caller at once: the next seq, the new space in its
  // head, answered as changes (nothing in the lists changed), while the call waits (no wait running out). With E10's rule
  // (a seq built once, its head too) it never came until the next record change.)
  w.core.push(sp);
  await w.frame(); await w.frame(10);
  assert(wait0 > 0 && laid > l1 && m.seq === nx.seq + 1 && m.pic?.space?.always === sp.space.always, `the same record, its space changed: a new seq at once, taken (seq ${m.seq} after ${nx.seq}, always ${m.pic?.space?.always}, ${laid - l1} layouts)`);
  assert(m.changesN.changes > ch0 && m.changesN.misfit === mis0, `(as changes: ${JSON.stringify(m.changesN)})`);
  // (The same seq asked for other folders (a folder to unfold): taken.)
  const l2 = laid, deep0 = new Set(m.nav.deep), k0 = nexts(w).length, want0 = m.nav.wantDeep;
  // ((M8) The list kept as asked (the picture's folds would take "target" off it again at once: a toggle back, E10c's open
  // case, checked by s3.mjs section 2).)
  m.nav.wantDeep = () => false;
  m.nav.deep.add("target");
  S.call(w.root, "event", () => m.askNow());
  await w.frame(); await w.frame(10);
  const call = nexts(w).slice(k0).find(c => c.includes("--unfold"));
  assert(call && laid > l2, `the same seq asked for other folders: taken (${call?.join(" ")}, ${laid - l2} layouts)`);
  // ((M8) E10c's rule (the E10b review's finding 2): that list's picture, built by this very call at the caller's own seq,
  // is no base: a whole picture at once, no misfit (E10's changes against it were one, and a whole ask after it).)
  assert(m.changesN.misfit === mis0 && nexts(w).slice(k0).filter(c => !c.includes("--after")).length === 0, `(no misfit, no whole ask after it: ${JSON.stringify(m.changesN)}, ${nexts(w).slice(k0).map(c => c.slice(3).join(" ")).join(" | ")})`);
  m.nav.deep = deep0; m.nav.wantDeep = want0;
  m.refresh = rf; m.relayout = rl; m.treeLay = tl;
  noErrors(w);
  pass("an answer that is the picture shown again (a wait ran out with nothing new): nothing laid out or drawn, its clock followed; a new seq taken; (E10c) a changed space a new seq at once, other folders a whole picture at once, no misfit");
}

console.log(`\n${passed} sections passed`);
