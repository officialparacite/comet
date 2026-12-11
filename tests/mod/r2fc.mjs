// Finish part R2F-c (round 2, Dec 11 2026): the mod's side of engine E9 (e9-notes.md) and the flow's leftovers.
// 1. A folded folder from the engine weighs 1 in the tree (its touched files are entries of their own since E8): a busy
//    row's count and a gray row's +N count each touched file once; the files Inspector lists an engine fold only when the
//    folder itself was listed (readdir); fakecore sends folds as E9 does.
// 2. The picture's budget (files_left, outside_left): a gray +N badge beside the files Inspector's (or strip's) count, its
//    words in the hint bar; fakecore applies E9's budget.
// 3. A cable that rests fades out over GONE_MS as an ended one does; an ended process costs no extra layouts.
// Each section fails on merge-r2 (efa21cc) or on a planted bug (tests/mod/muts-r2fc.json). Made-up names, comet's fixtures.
//   node tests/mod/r2fc.mjs          (R2FC_ONLY=N: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { world, S, text, loadMod, modFile } from "./harness.mjs";
import { e9Picture, TOUCHED, HISTORY_MS } from "./fakecore.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const picAt = i => ({ ...JSON.parse(JSON.stringify(scene[i])), comet: 1, kind: "picture" });
const lastPic = () => picAt(scene.length - 1);
const ONLY = process.env.R2FC_ONLY ? Number(process.env.R2FC_ONLY) : null;
let section = 0, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod();
const TR = mod.tree, FI = mod.files;
mod.screen = await import(modFile("screen"));

// ---- made-up places and pictures (t2.mjs's) ---------------------------------------------------------------------------
const AT = 1_900_000_000_000, HOME = "/Users/owner", TMP = "/private/var/folders/00/owner/T", PROJ = `${HOME}/Repos/proj`;
const space = (o = {}) => ({ id: "sp-proj", name: "proj", folder: PROJ, home: HOME, tmp: TMP, ...o });
const procs = [{ id: "p1", name: "rg", pid: 11, running: true }, { id: "p2", name: "cargo", pid: 12, running: true }];
const touch = (path, t, did = "read", by = "p1", x = {}) => ({ path, did, last: t, who: [[by, did, 1, t]], ...x });
const pic = (files = [], outside = [], o = {}) => ({ seq: o.seq ?? 1, at: o.at ?? AT, space: o.space ?? space(), procs: o.procs ?? procs, alerts: o.alerts ?? [], files, outside, ...o.more });
const lay = (p, o = {}) => TR.treeLayout(p, { now: o.now ?? p.at, ...o });
const WHOLE = { held: new Set(["\u0000none"]) };
const under = (p, d) => p.startsWith(`${d}/`);

// ---- 1. an engine's folded folder weighs 1 (E9: its touched files are entries of their own); the files Inspector lists
// ---- it only when the folder itself was listed; fakecore sends folds as E9 does --------------------------------------
if (on()) {
  // (The scene's end picture as E9 sends it: target {count 1428} with no touch of its own and 1,675 entries under it.)
  const p = e9Picture(lastPic()), tgt = p.files.find(e => e.path === "target");
  const n = p.files.filter(e => under(e.path, "target") && (e.did || e.gone != null)).length;
  assert(tgt?.folded && tgt.count === 1428 && !("did" in tgt) && !("last" in tgt) && !("who" in tgt) && n === 1675, `(E9's target: count 1428, no touch of its own, ${n} entries under it)`);
  for (const V of [null, WHOLE]) {
    const L0 = lay(p, { rowlife: 10, visible: V }), L1 = lay(p, { now: p.at + 11_000, rowlife: 10, before: L0, visible: V });
    const g = L1.row.get("target");
    assert(g?.gray && g.folded === 1675, `${V ? "the whole path" : "the index"}: target gray +1675, each touched file once, not its count again (+${g?.folded})`);
  }
  // (A busy fold: 45 touched files in an engine's fold, the fold listed itself (readdir: its own did) or not.)
  const files = Array.from({ length: 45 }, (_, i) => touch(`gen/out/f${String(i).padStart(2, "0")}.o`, AT - 100 - i, "write", "p2"));
  const fold = (own) => ({ path: "gen/out", folder: true, folded: true, why: ["ignored"], count: 900, cells: [1, 0], ...(own ? { did: "read", last: AT - 50, score: 1, who: [["p1", "read", 1, AT - 50]] } : {}) });
  for (const [own, want] of [[true, 46], [false, 45]]) for (const V of [null, WHOLE]) {
    const L = lay(pic([fold(own), ...files]), { visible: V }), b = L.row.get("gen/out");
    assert(b?.busy && b.busy.count === want && b.folded === want, `${V ? "whole path" : "index"}, ${own ? "listed itself" : "not listed"}: gen/out busy ${want} (${b?.busy?.count}), not its count 900 too`);
  }
  // (The files Inspector: an engine's fold no touched row of its own, unless it was listed itself; a deleted fold none.)
  const rowsOf = (pp, o = {}) => FI.filesRows(lay(pp, o), pp);
  const Fs = rowsOf(p, { rowlife: 3600 });
  assert(Fs.length > 1000 && !Fs.some(r => r.path === "target" || r.path === ".git") && Fs.some(r => under(r.path, "target")), `the scene: no row for the folds target or .git, their files' rows there (${Fs.length})`);
  assert(rowsOf(pic([fold(true), ...files])).some(r => r.path === "gen/out"), "a fold listed itself (its own did): its own row");
  const gone = { ...fold(false), gone: AT - 200 };
  assert(!rowsOf(pic([gone, ...files])).some(r => r.path === "gen/out"), "a fold deleted (gone, no listing of its own): no row of its own, its files have theirs");
  assert(!rowsOf(pic([gone, ...files]), { visible: WHOLE }).some(r => r.path === "gen/out"), "(the whole path too)");
  // (fakecore: a picture pushed with E8's summed fold reaches the monitor as E9 sends it; core.listed keeps a fold's own.)
  const w = await world({ pics: [lastPic()], map: "tree", whole: false, pin: false, first: true });
  await w.frame(5);
  const m = w.monitor(), t2 = m.pic.files.find(e => e.path === "target");
  assert(t2 && !("did" in t2) && !("last" in t2) && m.pic.files_left === 0 && m.pic.outside_left === 0, "fakecore: E9's fold and files_left / outside_left (0)");
  assert(!m.F.rows.some(r => r.path === "target" || r.path === ".git"), "the monitor's files Inspector: no row for the folds");
  noErrors(w);
  pass("an engine's folded folder weighs 1: the scene's gray target +1675 (not 3,103), a busy fold of 45 files 45 (46 listed itself), the index and the whole path alike; the files Inspector lists an engine fold only when the folder itself was listed (readdir), never a deleted one; fakecore sends folds as E9 does");
}

console.log(`r2fc.mjs: ${passed} sections passed`);
