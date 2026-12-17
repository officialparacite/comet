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
import { world, S, text, loadMod, modFile, builderMethods, COMMANDS } from "./harness.mjs";
import { e9Picture, TOUCHED, WINDOW_MS } from "./fakecore.mjs";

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
    // (All dead: its gray row (fold back keeps the space's first level) counts the same, each touched file once.)
    const G1 = lay(pic([fold(own), ...files]), { now: AT + 11_000, before: L, visible: V }), g = G1.row.get("gen/out");
    assert(g?.gray && g.folded === want, `${V ? "whole path" : "index"}, ${own ? "listed itself" : "not listed"}: gray gen/out +${want} (+${g?.folded})`);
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
  const w = await world({ pics: [lastPic()] });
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
  // (40,000 files made in node_modules (folded: made while watched) by cargo, 20 to 10 s before the picture; 100 outside,
  // older; rg's last file touched 31 minutes ago (its newest: E9b sends it always), one 40 minutes ago (past the 35-minute
  // window: dropped, not counted); a sensitive one 40 minutes ago; one crossed out.)
  const at = AT, nm = { path: "node_modules", folder: true, folded: true, why: ["ignored"], count: 40000, cells: [1, 1] };
  const made = Array.from({ length: 40000 }, (_, i) => touch(`node_modules/p${Math.floor(i / 100)}/f${i % 100}.js`, at - 20_000 + Math.floor(i / 4), "new", "p2"));
  const files = [{ path: "src", folder: true }, touch("src/a.rs", at - 31 * 60_000), touch("src/old.rs", at - 40 * 60_000), { ...touch("src/gone.rs", at - 3000, "write", "p2"), gone: at - 2000 },
    { ...touch(".env", at - 40 * 60_000), sensitive: true }, nm, ...made];
  const outside = Array.from({ length: 100 }, (_, i) => touch(`~/.npm/_cacache/c${i}`, at - 25_000 + i, "write", "p2"));
  const big = pic(files, outside, { procs: [{ ...procs[0], trail: [["src/a.rs", at - 31 * 60_000], [".env", at - 40 * 60_000]] }, { ...procs[1], trail: [["~/.npm/_cacache/c0", at - 25_000], ["node_modules/p399/f99.js", at - 10_001]] }] });
  const e9 = e9Picture(JSON.parse(JSON.stringify(big)));
  const sentNm = e9.files.filter(e => under(e.path, "node_modules")).length, a = e9.files.find(e => e.path === "src/a.rs"), o = e9.files.find(e => e.path === "src/old.rs");
  assert.equal(e9.files_left, 36003, `files_left: the 36,003 of node_modules the cap cut (${e9.files_left})`);
  assert.equal(e9.outside_left, 100, "outside_left: the 100 older outside files the cap cut");
  assert(sentNm === TOUCHED - 3 && e9.outside.length === 0, `the newest ${TOUCHED - 3} of node_modules sent, no outside file (${sentNm}, ${e9.outside.length})`);
  assert(e9.files.find(e => e.path === ".env")?.did && e9.files.find(e => e.path === "src/gone.rs")?.gone, "the sensitive one sent whatever its age, the crossed-out one too");
  assert(a?.did === "read", "(E9b) rg's newest file sent always, 31 minutes old (its row, its trail's place)");
  assert(o && !("did" in o) && !("last" in o) && !("who" in o), "a file of an open folder past the window: listed untouched, not counted");
  assert(!e9.files.some(e => e.path === "node_modules/p0/f0.js"), "a file inside a fold left out: no entry");
  assert.deepEqual(e9.procs[0].trail.map(s => s[0]), ["src/a.rs", ".env"], "trails name only what's sent with its touch");
  assert(e9.files.find(e => e.path === "node_modules")?.count === 40000, `(the fold's own entry stays, its count all: ${WINDOW_MS / 60000} min, ${TOUCHED})`);
  // ((E9b) 36 minutes later with nothing new: nothing the cap cut, nothing counted; a fold's own listing aged out.)
  const later = e9Picture({ ...JSON.parse(JSON.stringify(pic(files.slice(0, 5), [], { procs: [] }))), at: at + 36 * 60_000 });
  assert(later.files_left === 0 && later.outside_left === 0, `nothing new 36 minutes on: 0 and 0 (${later.files_left}, ${later.outside_left})`);
  const fl = e9Picture(pic([{ ...nm, did: "read", last: at - 36 * 60_000, who: [["p1", "read", 1, at - 36 * 60_000]] }], [], { procs: [] })).files[0];
  assert(fl && !("did" in fl) && !("last" in fl) && fl.count === 40000, "a fold's own listing past the window: dropped, its count kept");
  // (The monitor: the files Inspector's count with "+36k" beside it, wide; its words in the hint bar.)
  const w = await world({ pics: [big], size: [1800, 1100] });
  await w.frame(5);
  const m = w.monitor();
  assert(m.pic.files_left === 36003 && m.pic.outside_left === 100, `fakecore applies E9's budget (${m.pic.files_left}, ${m.pic.outside_left})`);
  const badge = w.byId("files-left");
  assert(badge && text(badge) === "+36k" && w.ancestors(badge).includes(w.byId("files-head")), `the head's badge "+36k" beside its count (${badge && text(badge)})`);
  await w.hover("files-left");
  const words = "comet-core sends the newest 4,000 touched files; 36,103 older ones aren't shown";
  assert.equal(text(w.byId("hint-text")), words, "its words in the hint bar, the numbers as they are");
  // (A new picture while it's under the pointer (the files Inspector drawn again): its words stay.)
  const again = JSON.parse(JSON.stringify(big)); again.seq = 2; again.at = m.pic.at + 500;
  w.core.push(again);
  for (let i = 0; i < 6 && m.pic?.seq !== 2; i++) await w.frame(100);
  await w.frame();
  assert(m.pic.seq === 2 && text(w.byId("hint-text")) === words, `drawn again under the pointer: its words stay (${text(w.byId("hint-text")).slice(0, 60)})`);
  await w.hover("files-left", false);
  noErrors(w);
  // (With History on (the Inspector's halves): the badge all the same.)
  const wh = await world({ pics: [big], size: [1800, 1100], history: 300 });
  await wh.frame(5);
  assert(wh.monitor().F?.half?.line && text(wh.byId("files-left")) === "+36k", "with History on: the badge too");
  noErrors(wh);
  // (Below wide the files Inspector is a strip: its count with the badge under it, the same words.)
  const w2 = await world({ pics: [big], size: [1440, 900] });
  await w2.frame(5);
  const m2 = w2.monitor(), sb = w2.byId("list-left");
  assert(m2.geo.tier !== "wide" && sb && text(sb) === "+36k" && w2.ancestors(sb).includes(w2.byId("list-strip:files")), `the strip's count with "+36k" under it (${m2.geo.tier}: ${sb && text(sb)})`);
  await w2.hover("list-left");
  assert.equal(text(w2.byId("hint-text")), words, "the strip's badge: the same words");
  await w2.hover("list-left", false);
  noErrors(w2);
  // (Nothing left out: no badge, as with an engine before E9.)
  const w3 = await world({ pics: [lastPic()], size: [1800, 1100] });
  await w3.frame(5);
  assert(w3.monitor().pic.files_left === 0 && !w3.byId("files-left") && !w3.byId("list-left"), "nothing left out: no badge");
  noErrors(w3);
  // (Several spaces in one view: the numbers summed, as unseen and missed are: join.js.)
  const J = await import(modFile("join"));
  const j = J.joinPics({ ...pic([touch("a.rs", AT)]), files_left: 3, outside_left: 1 }, [{ id: "sp-b", name: "b", pic: { ...pic([], [], { space: space({ id: "sp-b", folder: `${HOME}/b` }) }), files_left: 2, outside_left: 5 } }]);
  assert(j.files_left === 5 && j.outside_left === 6, `joinPics sums files_left and outside_left (${j.files_left}, ${j.outside_left})`);
  pass("the picture's budget: fakecore sends as E9 and E9b do (sensitive, alerted and each circle's newest always, then crossed-out, then the newest up to 4,000, none touched over 35 minutes ago; files_left, outside_left counting what the cap cut, a fold's own listing aging out); the files Inspector's count shows a gray \"+36k\" badge (the strip's below wide), its hint \"comet-core sends the newest 4,000 touched files; 36,103 older ones aren't shown\"; none when nothing was left out; several spaces summed");
}

// ---- 3. a cable that rests (REST_MS without a touch, its beads stopped) fades out over GONE_MS as an ended one's does,
// ---- with no picture in between; its next touch draws it again; an ended process costs no extra layouts --------------
if (on()) {
  const F = mod.flow, D = await import(modFile("flowdraw")), C = await import(modFile("comets")), LK = mod.look;
  S.newHost({ methods: builderMethods(), commands: COMMANDS, spaces: [] });
  const amber = LK.HUES.find(([k]) => k === "amber")[1];
  const kidsOf = n => n?.kidsResolved ?? n?.kids ?? [];
  const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
  const op = (n, name) => n?.ops.find(o => o[0] === name) ?? null;
  const cubics = el => walk(el).filter(n => n.kind === "path" && op(n, "path")?.[3]?.color === amber && op(n, "path")[1].calls.some(x => x[0] === "cubic_bezier_to"));
  // (rg, running, read /etc/hosts 100 ms before the picture: its cable grows and flows; T2's layout, a geometry of L2's shape.)
  const rg = t => ({ id: "a", name: "rg", pid: 21, running: true, hue: amber, parent: null, count: 1, trail: [["/etc/hosts", t]], places: [["/etc/hosts", "read", t]] });
  const p0 = pic([], [touch("/etc/hosts", AT - 100, "read", "a")], { procs: [rg(AT - 100)] }), L = lay(p0);
  const place = new Map(L.rows.map((r, i) => [r.key, { x: 420 + r.depth * 16, y: 80 + i * 26, w: 700 - r.depth * 16, h: 22 }]));
  const G = { geo: { tier: "wide", prism: { x: 300, y: 100, w: 38, h: 860 }, pillar: { x: 1160, y: 100, w: 38, h: 860 }, tree: { x: 420, y: 80, w: 700, h: 900 }, rowH: 26, indent: 16, text: 1, scroll: 0 }, rowBox: k => place.get(k) ?? null };
  const f = new F.Flow();
  f.take(L, p0, AT, { G });
  let t = AT;
  const run = until => { while (t + 16 <= until) { t += 16; f.step(t); } };
  run(AT - 100 + C.REST_MS - 20);
  const c = f.byId.get("a");
  assert(c?.grown && f.levelOf("a", t) === 1 && f.flows(t) && f.moving(t), "running, touched 2.9 s ago: its cable grown, at full, its beads flowing (frames)");
  // (Its rest begins: the frame that sees it starts the fade; nothing taken meanwhile. ((POLISH-2Cg, REV-POLISH-2Ce's Nit 5)
  // From the rest's own time (its last touch + REST_MS), whichever frame first sees it: after a spell without frames it's
  // drawn as far into its fade as it is.))
  run(AT - 100 + C.REST_MS + 20);
  const seen = c.ends;
  assert(Number.isFinite(seen) && seen === AT - 100 + C.REST_MS && !f.flows(t) && f.moving(t), `rests: its fade starts at its rest's own time (${seen - (AT - 100 + C.REST_MS)} ms after it), no beads, frames for the fade`);
  run(seen + F.GONE_MS / 2);
  const half = f.levelOf("a", t), paint = cubics(D.flowTails(L, f, { G, now: t })).map(n => op(n, "path")[3].o);
  assert(half > 0.3 && half < 0.7 && paint.length === 1 && paint[0] > 0.3 && paint[0] < 0.7, `half way: its cable half faded, drawn so (${half.toFixed(2)}, ${paint})`);
  run(seen + F.GONE_MS + 16);
  assert(!f.byId.has("a") && !f.cables.length && !cubics(D.flowTails(L, f, { G, now: t })).length && !L.circles.length && !f.moving(t), "faded by GONE_MS: its cable and head gone, no frame asked");
  assert(!f.went.has("a"), "(a running process: not kept gone)");
  // (The same picture taken again (a layout): no cable for a process at rest; its next touch draws it again, growing.)
  f.take(L, p0, t, { G });
  assert(!f.cables.length, "taken again at rest: no cable");
  const t2 = t + 500, p1 = pic([], [touch("/etc/hosts", t2 - 50, "read", "a")], { at: t2, seq: 2, procs: [rg(t2 - 50)] }), L1 = lay(p1, { before: L });
  f.take(L1, p1, t2, { G });
  assert(f.byId.get("a") && !f.byId.get("a").grown && f.byId.get("a").ends == null, "its next touch: its cable drawn again, growing");
  // (A layout while it fades, no new touch: it fades on (not back at full, not gone at once), and goes at its time.)
  { const fz = new F.Flow(), pz = pic([], [touch("/etc/hosts", AT - 100, "read", "a")], { procs: [rg(AT - 100)] });
    fz.take(L, pz, AT, { G });
    let tz = AT;
    while (!(fz.byId.get("a")?.ends != null)) { tz += 16; fz.step(tz); }
    const ez = fz.byId.get("a").ends;
    tz += 100; fz.step(tz);
    fz.take(L, pz, tz, { G });
    assert(fz.byId.get("a")?.ends === ez && fz.levelOf("a", tz) < 1 && fz.levelOf("a", tz) > 0, "a layout mid-fade (no new touch): still fading from where it was");
    tz = ez + F.GONE_MS + 16; fz.step(tz);
    assert(!fz.byId.has("a"), "then gone at its time"); }
  // (A layout that first sees the rest (no frame ran since: its beads stilled, off screen): the cable fades from then, not
  // gone at once.) ((POLISH-2Cg, REV-POLISH-2Ce's Nit 5, the lead's item 5: a cable drawn as of now on the way back) As far into
  // its fade as its rest's own time says: 50 ms into it, drawn and fading; one whose fade ran meanwhile, gone.)
  { const fy = new F.Flow(), py = pic([], [touch("/etc/hosts", AT - 100, "read", "a")], { procs: [rg(AT - 100)] });
    fy.take(L, py, AT, { G });
    for (let ty = AT; ty < AT + 1000; ty += 16) fy.step(ty);
    const ty = AT - 100 + C.REST_MS + 50;
    fy.take(L, py, ty, { G });
    const ly = fy.levelOf("a", ty);
    assert(fy.byId.get("a")?.ends === AT - 100 + C.REST_MS && ly < 1 && ly > 0.5 && fy.moving(ty), `a layout first seeing the rest 50 ms into it: its fade from the rest's time (${ly.toFixed(2)}), not gone at once`);
    const fx = new F.Flow();
    fx.take(L, py, AT, { G });
    for (let tx = AT; tx < AT + 1000; tx += 16) fx.step(tx);
    fx.take(L, py, AT - 100 + C.REST_MS + F.GONE_MS + 50, { G });
    assert(!fx.byId.has("a"), "a layout first seeing the rest after its fade's time: gone"); }
  // (A touch while it fades: back at full.)
  t = t2; run(t2 - 50 + C.REST_MS + 60);
  const cc = f.byId.get("a");
  assert(cc?.ends != null && f.levelOf("a", t) < 1, "(resting again: fading)");
  const t3 = t + 16, p2 = pic([], [touch("/etc/hosts", t3 - 5, "read", "a")], { at: t3, seq: 3, procs: [rg(t3 - 5)] });
  f.take(lay(p2, { before: L1 }), p2, t3, { G });
  assert(f.byId.get("a") === cc && cc.ends == null && f.levelOf("a", t3) === 1, "a touch while it fades: the same cable back at full");
  // (The monitor: an ended process lays nothing out again (lifeWarm: no 6 s of layouts for the old dim cable, none for a
  // cable's rest); its rows dead, nothing else living.)
  const ended = { id: "e1", name: "rg", pid: 31, running: false, ended: AT - 500, started: AT - 20_000, hue: amber, parent: null, count: 1, trail: [["/etc/motd", AT - 12_000]], places: [] };
  const pe = pic([], [touch("/etc/motd", AT - 12_000, "read", "e1")], { procs: [ended] });
  const w = await world({ pics: [pe] });
  await w.frame(5);
  const m = w.monitor();
  let lays = 0;
  const rl = m.relayout.bind(m);
  m.relayout = V => { lays++; return rl(V); };
  assert.equal(m.warm(), false, "an ended process, its rows dead: not warm");
  const now0 = m.now(), none = { procs: [], files: [{ path: "x", last: now0 - 60_000 }], outside: [], alerts: [] };
  assert(m.lifeWarm(now0, { ...none, procs: [{ id: "p", ended: now0 - 1000, running: false }] }) === false && m.lifeWarm(now0, { ...none, files: [{ path: "x", last: now0 - 1000 }] }) === false,
    "lifeWarm: neither an ended process within its KEEP nor a touch within its cable's rest");
  for (let i = 0; i < 7; i++) await w.frame(1000);
  assert.equal(lays, 0, `no layout in the 7 s after its end (${lays})`);
  noErrors(w);
  pass("a cable that rests fades out over GONE_MS from its rest's own time, whichever frame or layout first sees it (half way half faded, drawn so; gone at GONE_MS, no frame after), with no picture in between; taken again at rest no cable; its next touch draws it again; a touch while it fades brings it back; an ended process costs no extra layouts (lifeWarm)");
}

console.log(`r2fc.mjs: ${passed} sections passed`);
