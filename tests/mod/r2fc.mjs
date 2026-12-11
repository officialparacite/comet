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

// ---- 2. the picture's budget (E9's files_left, outside_left): fakecore sends as E9 does; a small gray +N badge beside the
// ---- files Inspector's count (the strip's below wide), its words in the hint bar; none when nothing was left out -------
if (on()) {
  // (40,000 files made in node_modules (folded: made while watched), 20 to 10 s before the picture; 100 outside, older; an
  // own file touched 31 minutes ago; a sensitive one 40 minutes ago; one crossed out.)
  const at = AT, nm = { path: "node_modules", folder: true, folded: true, why: ["ignored"], count: 40000, cells: [1, 1] };
  const made = Array.from({ length: 40000 }, (_, i) => touch(`node_modules/p${Math.floor(i / 100)}/f${i % 100}.js`, at - 20_000 + Math.floor(i / 4), "new", "p2"));
  const files = [{ path: "src", folder: true }, touch("src/a.rs", at - 31 * 60_000), { ...touch("src/gone.rs", at - 3000, "write"), gone: at - 2000 },
    { ...touch(".env", at - 40 * 60_000), sensitive: true }, nm, ...made];
  const outside = Array.from({ length: 100 }, (_, i) => touch(`~/.npm/_cacache/c${i}`, at - 25_000 + i, "write", "p2"));
  const big = pic(files, outside, { procs: [{ ...procs[0], trail: [["src/a.rs", at - 31 * 60_000], [".env", at - 40 * 60_000]] }, { ...procs[1], trail: [["~/.npm/_cacache/c0", at - 25_000], ["node_modules/p399/f99.js", at - 10_001]] }] });
  const e9 = e9Picture(JSON.parse(JSON.stringify(big)));
  const sentNm = e9.files.filter(e => under(e.path, "node_modules")).length, a = e9.files.find(e => e.path === "src/a.rs");
  assert.equal(e9.files_left, 36003, `files_left: 36,002 of node_modules and src/a.rs (31 minutes old) (${e9.files_left})`);
  assert.equal(e9.outside_left, 100, "outside_left: the 100 older outside files");
  assert(sentNm === TOUCHED - 2 && e9.outside.length === 0, `the newest ${TOUCHED - 2} of node_modules sent, no outside file (${sentNm}, ${e9.outside.length})`);
  assert(e9.files.find(e => e.path === ".env")?.did && e9.files.find(e => e.path === "src/gone.rs")?.gone, "the sensitive one sent whatever its age, the crossed-out one too");
  assert(a && !("did" in a) && !("last" in a) && !("who" in a), "a file of an open folder left out: listed untouched (no did, last, who)");
  assert(!e9.files.some(e => e.path === "node_modules/p0/f0.js"), "a file inside a fold left out: no entry");
  assert.deepEqual(e9.procs[0].trail.map(s => s[0]), [".env"], "trails name only what's sent with its touch");
  assert(e9.files.find(e => e.path === "node_modules")?.count === 40000, `(the fold's own entry stays, its count all: ${HISTORY_MS / 60000} min, ${TOUCHED})`);
  // (The monitor: the files Inspector's count with "+36k" beside it, wide; its words in the hint bar.)
  const w = await world({ pics: [big], map: "tree", whole: false, pin: false, first: true, size: [1800, 1100] });
  await w.frame(5);
  const m = w.monitor();
  assert(m.pic.files_left === 36003 && m.pic.outside_left === 100, `fakecore applies E9's budget (${m.pic.files_left}, ${m.pic.outside_left})`);
  const badge = w.byId("files-left");
  assert(badge && text(badge) === "+36k" && w.ancestors(badge).includes(w.byId("files-head")), `the head's badge "+36k" beside its count (${badge && text(badge)})`);
  await w.hover("files-left");
  const words = "comet-core sends the newest 4,000 touched files; 36,103 older ones aren't shown";
  assert.equal(text(w.byId("hint-text")), words, "its words in the hint bar, the numbers as they are");
  await w.hover("files-left", false);
  noErrors(w);
  // (Below wide the files Inspector is a strip: its count with the badge under it, the same words.)
  const w2 = await world({ pics: [big], map: "tree", whole: false, pin: false, first: true, size: [1440, 900] });
  await w2.frame(5);
  const m2 = w2.monitor(), sb = w2.byId("list-left");
  assert(m2.geo.tier !== "wide" && sb && text(sb) === "+36k" && w2.ancestors(sb).includes(w2.byId("list-strip:files")), `the strip's count with "+36k" under it (${m2.geo.tier}: ${sb && text(sb)})`);
  await w2.hover("list-left");
  assert.equal(text(w2.byId("hint-text")), words, "the strip's badge: the same words");
  await w2.hover("list-left", false);
  noErrors(w2);
  // (Nothing left out: no badge, as with an engine before E9.)
  const w3 = await world({ pics: [lastPic()], map: "tree", whole: false, pin: false, first: true, size: [1800, 1100] });
  await w3.frame(5);
  assert(w3.monitor().pic.files_left === 0 && !w3.byId("files-left") && !w3.byId("list-left"), "nothing left out: no badge");
  noErrors(w3);
  // (Several spaces in one view: the numbers summed, as unseen and missed are: join.js.)
  const J = await import(modFile("join"));
  const j = J.joinPics({ ...pic([touch("a.rs", AT)]), files_left: 3, outside_left: 1 }, [{ id: "sp-b", name: "b", pic: { ...pic([], [], { space: space({ id: "sp-b", folder: `${HOME}/b` }) }), files_left: 2, outside_left: 5 } }]);
  assert(j.files_left === 5 && j.outside_left === 6, `joinPics sums files_left and outside_left (${j.files_left}, ${j.outside_left})`);
  pass("the picture's budget: fakecore sends as E9 does (sensitive and crossed-out always, the newest 4,000, none over 30 minutes old; files_left, outside_left); the files Inspector's count shows a gray \"+36k\" badge (the strip's below wide), its hint \"comet-core sends the newest 4,000 touched files; 36,103 older ones aren't shown\"; none when nothing was left out; several spaces summed");
}

console.log(`r2fc.mjs: ${passed} sections passed`);
