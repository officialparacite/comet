// Part FINAL (round 2's deploy commit): the test gaps part RERUN found that a person would see (rerun-report.md
// section 4), each on comet's fixture scene, each failing on its planted bug (tests/mod/muts-final.json):
//   1. (H2-42) pointing at an ended process's history row after it has left the picture lights its files (from the
//      view's history, point.js H.proc), not none of them.
//   node tests/mod/final.mjs        (FINAL_ONLY=N: one section; COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { world, S, loadMod } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), main = mod.main, { FADED, POINT_DWELL_MS } = mod.point;
const ONLY = process.env.FINAL_ONLY ? Number(process.env.FINAL_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
// (h2.mjs's: the fixture scene's second picture, kiro, cargo, rustc and clang running; git, nvim, cat ... ended.)
const sceneAt = i => ({ ...JSON.parse(JSON.stringify(scene[i])), comet: 1, kind: "picture" });
const GIT = "37301@1796731734002/kiro/bash/git";
const histWorld = async (o = {}) => {
  main.forgetHistories();
  const w = await world({ pics: [sceneAt(1)], history: 300, size: [2200, 1200], ...o });
  await w.frame();
  return w;
};
// (A later picture of the same scene AT ms on, without PROC and its touches: it has left the picture.)
const without = (pic, proc, at) => {
  const p = { ...JSON.parse(JSON.stringify(pic)), seq: 70, at: pic.at + at };
  p.procs = p.procs.filter(x => x.id !== proc);
  for (const list of [p.files, p.outside]) for (const e of list ?? []) if (Array.isArray(e.who)) e.who = e.who.filter(x => x[0] !== proc);
  return p;
};

// ---- 1. (H2-42) an ended process that has left the picture: its history row still lights its files --------------------
if (on(1)) {
  const w = await histWorld(), m = w.monitor();
  const g = m.pic.procs.find(p => p.id === GIT);
  assert(g && !g.running && (g.files?.length ?? 0) > 0, "(git ended, with files)");
  w.core.push(without(m.pic, GIT, 250_000));
  await w.frame(100); await w.frame();
  assert(!m.pic.procs.some(p => p.id === GIT) && w.byId(`insp-hist:${GIT}`), "(git has left the picture; its history row stays)");
  const hp = m.histView().proc(GIT, [m.space.id]), gfiles = new Set((hp?.files ?? []).map(f => f.path ?? f[0]));
  const shown = m.F.hist.filter(h => gfiles.has(h.path));
  assert(shown.length > 0, `(git's files below the files Inspector's line: ${shown.length})`);
  await w.hover(`insp-hist:${GIT}`);
  await w.frame(POINT_DWELL_MS + 20); await w.frame(20);
  assert(m.pointing?.P?.kind === "proc" && m.pointing.P.ref === GIT, "the history row points at git");
  const dark = shown.filter(h => m.fadeAt("file", h.path) !== 1);
  assert(dark.length === 0, `its files lit from the view's history (${dark.length} of ${shown.length} not: ${dark.slice(0, 2).map(h => h.path)})`);
  const other = m.F.hist.filter(h => !gfiles.has(h.path) && !h.sens);
  assert(other.length === 0 || other.some(h => m.fadeAt("file", h.path) === FADED), "the rest faded");
  await w.hover(`insp-hist:${GIT}`, false);
  noErrors(w);
  pass(`(H2-42) pointing at an ended process's history row after it has left the picture: its ${shown.length} files below the line lit from the view's history, the rest faded`);
}

console.log(`final.mjs: ${passed} passed`);
