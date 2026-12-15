// Part SHOW-M7 (Dec 13 2026): the chips' last two points and Busy folders open's steady frames. Each section fails on
// dd5413b (SHOW-M6's head: COMET_MOD=<its mod/mods/comet>):
//    1. ⚠'s count (the lead's call, by the rule "a chip's count is what that chip alone would show"): ⚠ counts the files
//       it would show, not alerts: ((ALERT-2C, re-aimed: the owner's "It behaves like any other") each file an alert
//       names while its row lives, seen or not, once (two alerts on one file count 1); no unseen part); the count is the
//       files the tree and the files Inspector show with ⚠ alone; the hint bar's ⚠ sentence is the other chips' (no
//       files, no alerts since you last looked);
//    2. a chip's click in two turns (job 2): its own lays nothing out; the process Inspector's dims, the cables' and
//       ripples' fades and each kind's level start in it, from the processes the new lens shows bright worked out from
//       the live files the chips count; the layout a frame on, its bright processes the same, at every chip state;
//    3-12. the review of SHOW-M6 (semantic-review/2026-12-13-pr-comet-show-mod6.md) with the lead's calls: 3 (finding 1)
//       the engine's delete-only row under deleted; 4 (2) a partial row's count; 5 (3) the readers that read did alone;
//       6 (4) a held touch where a ripple of a kind still on runs; 7 (5) a ripple during its kind's fade; 8 (6) all five
//       on is none on; 9 (7) the gray memory's kinds; 10 (8) LiveCounts' heap; 11 (9) S.six let go; 12 (10) movedTimes at
//       its call sites (a guard: dd5413b passes it);
//   node tests/mod/show7.mjs        (SHOW7_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, loadMod, riftSpace, modFile } from "./harness.mjs";
import { changesSeries } from "./fakecore.mjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const call = (w, fn) => S.call(w.root, "event", fn);

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
await loadMod();
const RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const ONLY = process.env.SHOW7_ONLY ? Number(process.env.SHOW7_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const H = () => globalThis.__cometHost;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false };
}
// An entry touched by WHO: [[id, kind, count, t], ...] (its own kind and time its newest's), O on top.
const entry = (path, who, o = {}) => { const top = who.reduce((a, w) => w[3] >= a[3] ? w : a); return { path, did: top[1], last: top[3], score: 1, who, ...o }; };
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [],
    unseen: o.unseen ?? (o.alerts ?? []).length, hidden_reads: 0, missed: 0 };
}
const K = "1@1/kiro", N = "2@1/nvim";
// The scene at T: kiro reads src/a.rs and writes src/b.rs; nvim writes src/c.rs. MORE: entries added.
function scene(T, seq, more = []) {
  const procs = [
    proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/b.rs", places: [["src/a.rs", "read", T - 1000], ["src/b.rs", "write", T - 500]] }),
    proc(N, "nvim", { terminal: "w1:p2", started: T - 300_000, at: "src/c.rs", places: [["src/c.rs", "write", T - 800]] }),
  ];
  const files = [entry("src/a.rs", [[K, "read", 1, T - 1000]]), entry("src/b.rs", [[K, "write", 1, T - 500]]), entry("src/c.rs", [[N, "write", 1, T - 800]]), ...more];
  return picture(seq, T, procs, files);
}
const hintText = w => text(w.byId("hint-text"));

// ---- 1. ⚠'s count: the files it would show, not alerts (the lead's call) -----------------------------------------------
// (Four alerts not seen yet: three on ~/.ssh/id_rsa, past its Row life, one on ~/.aws/credentials; two seen ones before
// them: ~/.config/gh/hosts.yml, written again 2 s ago (its row lives), and ~/.netrc, long gone.)
const SECRET = "/Users/x/.ssh/id_rsa", SECRET2 = "/Users/x/.aws/credentials", SEEN_LIVE = "/Users/x/.config/gh/hosts.yml", SEEN_OLD = "/Users/x/.netrc";
const ALERTISH = new Set([SECRET, SECRET2, SEEN_LIVE, SEEN_OLD]);
function alertScene(T, seq, o = {}) {
  const p = scene(T, seq);
  p.outside = [entry(SECRET, [[K, "read", 3, T - 90_000]], { sensitive: true }), entry(SECRET2, [[N, "read", 1, T - 60_000]], { sensitive: true }),
    entry(SEEN_LIVE, [[K, "write", 2, T - (o.liveAgo ?? 2000)]], { sensitive: true }), entry(SEEN_OLD, [[N, "read", 1, T - 300_000]], { sensitive: true })];
  p.alerts = [{ path: SEEN_OLD, proc: N, at: T - 300_000 }, { path: SEEN_LIVE, proc: K, at: T - 200_000 }, { path: SECRET, proc: K, at: T - 120_000 },
    { path: SECRET, proc: K, at: T - 100_000 }, { path: SECRET, proc: K, at: T - 90_000 }, { path: SECRET2, proc: N, at: T - 60_000 }];
  p.unseen = o.unseen ?? 4;
  return p;
}
if (on(1)) {
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50;
  w.core.push(alertScene(T, 1));
  await w.frame(250); await w.frame(); await w.frame();
  const chip = () => text(w.byId("top-kind:alert"));
  assert.equal(m.pic.unseen, 4, "(four alerts not seen)");
  // ((ALERT-2C) Re-aimed: 031f6248 counted 3, the unseen alerts' files (id_rsa, credentials) past their life among them.)
  assert.equal(chip(), "1", `the ⚠ chip counts 1 file: hosts.yml, whose row lives; id_rsa's and credentials' rows are past their life, unseen or not (031f6248: 3) (${chip()})`);
  // (What ⚠ alone shows: the same files, in the tree and the files Inspector.)
  const alertRows = () => [...m.L.rowOf.keys()].filter(p => ALERTISH.has(p)).sort();
  const fileRows = () => (m.L.rows ?? []).filter(r => r.kind === "file" && !r.gray && r.path !== null);
  await w.click("top-kind:alert");
  assert.deepEqual(m.filters.kinds, ["alert"], "(⚠ on alone)");
  assert.deepEqual(alertRows(), [SEEN_LIVE], `⚠ alone: the tree shows that one file (${alertRows()})`);
  assert.equal(fileRows().length, 1, `and no other file row: the count is what ⚠ alone shows (${fileRows().map(r => r.path)})`);
  const F = (m.F?.rows ?? []).map(r => r.path).filter(p => ALERTISH.has(p));
  assert.deepEqual([...new Set(F)].sort(), [SEEN_LIVE], `the files Inspector lists the same one (${F})`);
  assert.equal(chip(), "1", "(the count the same with ⚠ on)");
  // (The hint bar's ⚠ sentence: the other chips' words; ((ALERT-2C) re-aimed: 031f6248 added "1 file with an alert · 4 alerts
  // since you last looked: …").)
  await w.hover("top-kind:alert");
  const said = hintText(w);
  assert.equal(said, "Only alerts · click a lit chip to turn it off", `the ⚠ sentence is the chips' words alone (${said})`);
  await w.hover("top-kind:alert", false);
  // (9 s on: hosts.yml's row past its Row life: 0 files, the alerts unseen as before.)
  w.core.push(alertScene(T + 9000, 2, { liveAgo: 11_000 }));
  for (let i = 0; i < 40 && m.pic?.seq !== 2; i++) await w.frame(50);
  await w.frame(); await w.frame();
  assert.equal(m.pic.seq, 2, "(the next picture taken)");
  assert(m.pic.unseen === 4, "(the alerts still not seen)");
  assert.equal(chip(), "0", `hosts.yml's row gone: 0 files, four alerts unseen or not (${chip()})`);
  assert.deepEqual(alertRows(), [], `⚠ alone shows none (${alertRows()})`);
  await w.hover("top-kind:alert");
  assert.equal(hintText(w), "Only alerts · click a lit chip to turn it off", `(${hintText(w)})`);
  await w.hover("top-kind:alert", false);
  // (All seen: the same.)
  w.core.push(alertScene(T + 9500, 3, { liveAgo: 11_500, unseen: 0 }));
  for (let i = 0; i < 40 && m.pic?.seq !== 3; i++) await w.frame(50);
  await w.frame(); await w.frame();
  assert.equal(chip(), "0", `all seen and no alert's row living: 0 (${chip()})`);
  assert.deepEqual(alertRows(), [], "⚠ alone shows none of them");
  const TB = await import(modFile("tabs"));
  // (The rule, pure: each alert's file while its row lives, unseen or not, once.)
  const p0 = alertScene(100_000_000, 1), life = 10_000, at = p0.at;
  assert.equal(TB.alertFiles(p0, TB.entryLives(p0, at, life)), 1, "hosts.yml whose row lives, alone: id_rsa's three unseen alerts and credentials' past their rows' life (031f6248: 3)");
  assert.equal(TB.alertFiles({ ...p0, unseen: 0 }, TB.entryLives(p0, at, life)), 1, "all seen: the same, hosts.yml alone");
  assert.equal(TB.alertFiles(p0, TB.entryLives(p0, at + 9000, life)), 0, "and none once its Row life is over, unseen alerts or not");
  assert.equal(TB.alertFiles({ ...p0, alerts: [] }, () => true), 0, "no alerts: 0");
  // (An unseen alert's file whose row lives too (credentials read again 1 s ago): counted once, with hosts.yml.)
  const p1 = alertScene(100_000_000, 1);
  p1.outside[1] = entry(SECRET2, [[N, "read", 2, p1.at - 1000]], { sensitive: true });
  assert.equal(TB.alertFiles(p1, TB.entryLives(p1, at, life)), 2, "an unseen alert's file whose row lives counts once, beside hosts.yml");
  assert.deepEqual(TB.alertPaths(p0).files, [SEEN_OLD, SEEN_LIVE, SECRET, SECRET2], "the alerted files once each, in the alerts' order");
  // (id_rsa read again 1 s ago: its three alerts count once, beside hosts.yml.)
  const p2 = alertScene(100_000_000, 1);
  p2.outside[0] = entry(SECRET, [[K, "read", 4, p2.at - 1000]], { sensitive: true });
  assert.equal(TB.alertFiles(p2, TB.entryLives(p2, at, life)), 2, "a living file's three alerts count once (2 with hosts.yml, not 4)");
  noErrors(w);
  pass("1: (ALERT-2C) ⚠ counts the files it would show, not alerts: each alert's file while its row lives, seen or not, once; the count is what ⚠ alone shows in the tree and the files Inspector; its hint is the chips' words");
}


// ---- 2. A chip's click in two turns (job 2) ---------------------------------------------------------------------------
if (on(2)) {
  const here = new URL(".", import.meta.url).pathname, scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
  const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
  const w = await world({ pics: [lastPic()], size: [2100, 1100] }), m = w.monitor();
  await w.frame(5);
  const LN = await import(modFile("lens")), FLW = await import(modFile("flow"));
  let lays = 0;
  const tl = m.treeLay; m.treeLay = (...a) => { lays++; return tl(...a); };
  const states = [["read"], ["write"], ["read"], ["new"], ["gone"], ["new"], ["write"], ["alert"], ["gone"], ["alert"], ["read"], ["write"], ["new"], ["gone"], ["alert"]];
  let checked = 0;
  for (const [k] of states) {
    const n0 = lays, L0 = m.L;
    S.call(w.root, "event", cx => m.act.chip(k, cx));
    const N = m.lensNow, lens = m.filters.lens(m.pic), now = m.flowNow();
    assert(lays === n0 && m.L === L0, `${k}: the click's own turn lays nothing out (dd5413b: it laid the tree out then, ${lays - n0})`);
    assert(N && N.L === L0 && (N.lens?.key ?? null) === (lens?.key ?? null), `${k}: the click's lens and bright processes, made on the drawn layout (${N && N.lens?.key})`);
    const dim = m.lensDim(), comets = m.L.comets ?? [];
    for (const c of comets) assert.equal(dim(c.id), lens && !N.bright.has(c.id) ? LN.LENS_DIM : 1, `${k}: ${c.id}'s dim at the click`);
    for (const c of m.flow.cables) assert.equal(c.kTo, !lens || N.bright.has(c.id) ? 1 : 0, `${k}: ${c.id}'s cable's fade set at the click`);
    for (const q of ["read", "write", "new", "gone"]) assert.equal(m.flow.kl[q]?.kTo ?? 1, FLW.lensShows(lens, q, null) ? 1 : 0, `${k}: ${q}'s own level set at the click`);
    await w.frame(); await S.advance(0); await w.frame();
    assert(lays === n0 + 1 && m.lensNow === null && (m.L.lens?.key ?? null) === (lens?.key ?? null), `${k}: the layout a frame on (${lays - n0} layouts)`);
    const a = lens ? [...N.bright].sort() : null, b = lens ? [...m.L.bright].sort() : null;
    assert.deepEqual(a, b, `${k} (${lens?.key ?? "none"}): the bright processes worked out at the click are the layout's (${JSON.stringify(a)} vs ${JSON.stringify(b)})`);
    for (const c of comets) assert.equal(m.lensDim()(c.id), dim(c.id), `${k}: ${c.id}'s dim unchanged by the layout`);
    checked += comets.length;
    await w.frame(400);
  }
  assert(checked > 20, `(${checked} dims checked)`);
  noErrors(w);
  pass(`2: a chip's click in two turns over ${states.length} clicks: its own lays nothing out, the dims and the cables' fades start in it from the bright processes worked out from the live files, the layout a frame on gives the same`);
}

// ---- 3-12. The review of SHOW-M6 (semantic-review/2026-12-13-pr-comet-show-mod6.md), with the lead's calls ------------
const RM = "9@1/rm", G = "3@1/git", RG = "5@1/rg", T0 = 1_800_000_000_000;
const LS = await import(modFile("lens")), FI = await import(modFile("files")), HI = await import(modFile("history")), FC = await import("./fakecore.mjs");
const kn = l => (l ?? []).map(x => `${x.k} ${x.n}`).join(", ");
// (rm deleted src/gone.txt, which git made: the engine's delete-only row, its kind "write", its times the deletion alone.)
const eGone = () => ({ path: "out/gone.txt", did: "new", last: T0, gone: T0, score: 1, who: [[RM, "write", 1, T0, { gone: T0 }], [G, "new", 1, T0 - 100, { new: T0 - 100 }]] });
// (Kiro read src/k.rs once and edited it 10 times: one row, its count 11.)
const eK = () => ({ path: "src/k.rs", did: "write", last: T0, score: 1, who: [[K, "write", 11, T0, { read: T0 - 8000, write: T0 }]] });

// ---- 3. A delete-only row under the deleted chip (finding 1, Medium) ---------------------------------------------------
if (on(3)) {
  const onlyGone = LS.lensOf(["gone"], []), readGone = LS.lensOf(["read", "gone"], []);
  const lg = LS.lensEntry(eGone(), onlyGone);
  assert(lg && lg.did === undefined && lg.gone === T0 && lg.who.length === 1 && lg.who[0][0] === RM && lg.who[0][1] === "gone",
    `"Only deleted": rm's row is its deletion alone, the entry no kind of its own (dd5413b: did "write") (${JSON.stringify([lg?.did, lg?.who])})`);
  assert.equal(kn(FI.kindsOf(lg)), "gone 1", "the files list under deleted: deleted 1 only (dd5413b: written 1, deleted 1)");
  // (A program that read the file and then removed it, with read and deleted on: its read and its deletion, no write.)
  const eRG = { path: "src/tmp.txt", did: "write", last: T0, gone: T0, score: 1, who: [[RM, "write", 2, T0, { read: T0 - 50, gone: T0 }]] }, lrg = LS.lensEntry(eRG, readGone);
  assert(lrg !== eRG && lrg.did === "read" && kn(FI.kindsOf(lrg)) === "read 1, gone 1", `read and deleted on: read 1, deleted 1, its kind read (dd5413b: read 1, written 2, deleted 1) (${lrg?.did}: ${kn(FI.kindsOf(lrg))})`);
  // (An older engine's rows, no kinds' times: under deleted alone no row is kept, and the deleter is the entry's newest
  // toucher, at the click as in the layout (LiveCounts.brightUnder, lens.js lensTouchers' ORIG).)
  { const TB = await import(modFile("tabs")), C = new TB.LiveCounts(), eo = { path: "o/x", did: "write", last: T0, gone: T0, score: 1, who: [[RM, "write", 1, T0]] };
    C.take({ files: [eo], outside: [] }, T0 + 10, 10_000, null);
    assert(C.brightUnder(onlyGone, T0 + 10, 10_000).has(RM), "an older engine's deleter is bright under deleted"); }
  // (The fake engine sends that shape: a check's row of kind "gone".)
  const fe = FC.whoKinds({ path: "a", did: "write", last: 5, gone: 5, who: [[RM, "gone", 1, 5]] });
  // ((MERGE-2M2c1, ENG-2C8) Each row then its run: null here, no circle to name it.)
  assert.deepEqual(fe.who[0], [RM, "write", 1, 5, { gone: 5 }, null], "the fake sends a delete-only row as the engine does");
  // ((The contract's amendment) A row whose only kind is its own at its time with no object; others with the object.)
  const f2 = FC.whoKinds({ path: "b", did: "write", last: 9, gone: 9, who: [[K, "read", 1, 3], [N, "write", 2, 7, { write: 7 }], [G, "new", 1, 9, { read: 4, new: 9 }]] });
  assert.deepEqual(f2.who, [[K, "read", 1, 3, null], [N, "write", 2, 7, null], [G, "new", 1, 9, { read: 4, new: 9, gone: 9 }, null]], `single-kind rows with no object, the newest with its deletion (${JSON.stringify(f2.who)})`);
  const f3 = FC.whoKinds({ path: "c", did: "read", last: 8, gone: 8, who: [[K, "read", 1, 8]] });
  assert.deepEqual(f3.who, [[K, "read", 1, 8, { read: 8, gone: 8 }, null]], "a single-kind row given the entry's deletion takes the object");
  // (In the world: the folders over the deleted file under "Only deleted" have no kind icon; the files list and the history
  // half say deleted only.)
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50;
  const p = picture(1, T, [proc(RM, "rm", { started: T - 2000, at: "out/gone.txt", places: [["out/gone.txt", "gone", T - 500]] }), proc(G, "git", { terminal: "w1:p2", started: T - 5000, at: "out/gone.txt" }),
    proc(K, "kiro", { agent: "kiro", terminal: "w1:p3", started: T - 900_000, at: "src/a.rs", places: [["src/a.rs", "read", T - 400]] })],
    [{ path: "out/gone.txt", did: "new", last: T - 500, gone: T - 500, score: 1, who: [[RM, "write", 1, T - 500, { gone: T - 500 }], [G, "new", 1, T - 3000, { new: T - 3000 }]] },
      entry("src/a.rs", [[K, "read", 1, T - 400]])]);
  w.core.push(p);
  await w.frame(250); await w.frame(); await w.frame();
  // (The click's own turn: rm, the deleter, bright under deleted, as the layout a frame on has it.)
  S.call(w.root, "event", cx => m.act.chip("gone", cx));
  assert(m.lensNow?.bright?.has(RM), `the click's bright processes: rm, the deleter (${[...(m.lensNow?.bright ?? [])]})`);
  // ((LAYOUT-2C3, option 1) And the click's third turn, the files Inspector's rows a frame after the tree's.)
  await w.frame(); await S.advance(0); await w.frame(); await S.advance(0); await w.frame();
  assert(m.L.bright?.has(RM), "(and the layout's)");
  assert.deepEqual(m.filters.kinds, ["gone"], "(only deleted on)");
  const row = path => { const k = m.L.rowOf.get(path); return k === undefined ? null : m.L.row.get(k); };
  const gr = row("out/gone.txt"), out = gr && gr.parent != null ? m.L.row.get(gr.parent) : null;
  assert(gr && gr.gone != null, "(its row, deleted)");
  const folders = (m.L.rows ?? []).filter(r => r.kind !== "file" && r.did != null);
  assert(out && out.did == null && !folders.length, `no folder over it takes a kind icon (dd5413b: "write") (${folders.map(r => `${r.name}:${r.did}`)})`);
  const fr = (m.F?.rows ?? []).find(r => r.path === "out/gone.txt");
  assert(fr && kn(fr.kinds) === "gone 1", `the files list says deleted 1 (${kn(fr?.kinds)})`);
  noErrors(w);
  pass("3: the engine's delete-only row ([rm, \"write\", 1, T, {gone: T}]) is its deletion alone under the deleted chip: no folder takes the written icon, the files list says deleted only; read and deleted on, read and deleted; the fake sends that shape");
}

// ---- 4. A partial row's count (finding 2) ------------------------------------------------------------------------------
if (on(4)) {
  const lr = LS.lensEntry(eK(), LS.lensOf(["read"], []));
  assert(lr.who.length === 1 && lr.who[0][1] === "read" && lr.who[0][2] === 1, `"Only read": Kiro's row read once (dd5413b: 11) (${JSON.stringify(lr.who)})`);
  assert.equal(kn(FI.kindsOf(lr)), "read 1", "the files list under read: read 1, as with none on (dd5413b: read 11)");
  assert.equal(kn(FI.kindsOf(eK())), "read 1, write 11", "(none on: read 1, written 11)");
  const lw = LS.lensEntry(eK(), LS.lensOf(["write"], []));
  assert(lw.who[0][1] === "write" && lw.who[0][2] === 11, "under written its own count, 11");
  pass("4: a partial row counts 1 for a kind that isn't the row's own (Kiro read once, edited 10 times: read 1 under Only read, as with none on)");
}

// ---- 5. Readers that read did alone (finding 3) ------------------------------------------------------------------------
if (on(5)) {
  // (The files list, none on: rm wrote nothing.)
  assert.equal(kn(FI.kindsOf(eGone())), "new 1, gone 1", `the files list: git made it, rm deleted it (dd5413b: written 1 too) (${kn(FI.kindsOf(eGone()))})`);
  const fe = HI.fileEntry(eGone(), T0, T0 + 10_000, null, id => id === RM ? "rm" : "git");
  assert.equal(fe.kinds.map(x => `${x.k} ${x.n}`).join(", "), "new 1, gone 1", `History's entry: made and deleted (dd5413b: written 1 too) (${fe.kinds.map(x => `${x.k} ${x.n}`)})`);
  const words = HI.fileWords("out/gone.txt", fe.who, T0 + 1000);
  assert(/rm deleted it/.test(words) || /rm deleted gone\.txt/.test(words), `the history's words: rm deleted it (dd5413b: rm wrote it) (${words})`);
  // (Each kind's colour from its own newest time: Kiro read the file last, rg before.)
  const Z = { ...proc(K, "kiro", { agent: "kiro" }), hue: "#a1a1a1" }, R = { ...proc(RG, "rg"), hue: "#b2b2b2" }, byId = new Map([[K, Z], [RG, R]]);
  const eKR = { path: "src/k.rs", did: "write", last: T0 - 500, score: 1, who: [[K, "write", 2, T0 - 500, { read: T0 - 500, write: T0 - 1000 }], [RG, "read", 1, T0 - 3000, { read: T0 - 3000 }]] };
  const cols = FI.kindColors(eKR, byId);
  assert(cols && cols.read === "#a1a1a1" && cols.write === "#a1a1a1", `read in Kiro's colour (its read is the newest), as its write (dd5413b: rg's) (${JSON.stringify(cols)})`);
  // (The moment column: Kiro's read-then-edited file, both kinds.)
  const pr = { ...proc(K, "kiro", { agent: "kiro" }), files: [["src/k.rs", 11, T0]] };
  const at = HI.filesAt(pr, new Map([["src/k.rs", eK()]]), T0 + 100, 10_000);
  assert.equal(kn(at.files[0]?.kinds), "read 1, write 11", `the moment column: read 1, written 11 (dd5413b: written 11) (${kn(at.files[0]?.kinds)})`);
  // (The tree's kind icons: both kinds, as the files list.)
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50;
  w.core.push(picture(1, T, [proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/k.rs", places: [["src/k.rs", "write", T - 500]] })],
    [{ path: "src/k.rs", did: "write", last: T - 500, score: 1, who: [[K, "write", 3, T - 500, { read: T - 2000, write: T - 500 }]] }]));
  await w.frame(250); await w.frame(); await w.frame();
  const key = m.L.rowOf.get("src/k.rs"), r = key === undefined ? null : m.L.row.get(key), ks = r ? m.list.kindsOf(r) : null;
  assert(ks && ks.map(x => x.k).join() === "write,read", `the tree row's icons: written, then read (dd5413b: one icon) (${JSON.stringify(ks)})`);
  noErrors(w);
  pass("5: the files list, History, its words, the kinds' colours, the moment column and the tree's icons read each kind a program did from its kinds' times: rm's delete-only row wrote nothing, Kiro's read-then-edited file shows both");
}


// ---- 6. A held touch where a ripple of a kind still on runs (finding 4) ------------------------------------------------
const flowWorld = async () => {
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50;
  w.core.push(picture(1, T, [proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/b.rs", places: [["src/b.rs", "read", T - 1000]] })], [entry("src/b.rs", [[K, "read", 1, T - 1000]])]));
  await w.frame(250); await w.frame(); await w.frame();
  const take = async pic => { w.core.push(pic); for (let i = 0; i < 20 && m.pic?.seq !== pic.seq; i++) await w.frame(20); assert.equal(m.pic?.seq, pic.seq, "(the picture taken)"); };
  return { w, m, T, take, Fl: () => m.flow };
};
if (on(6)) {
  const { w, m, T, take, Fl } = await flowWorld();
  await w.click("top-kind:read");
  await w.frame(1500);
  // (Kiro reads src/a.rs and then edits it, in one picture: under Only read the read ripples, the newer write is held.)
  const T2 = H().clock + 50;
  await take(picture(2, T2, [proc(K, "kiro", { agent: "kiro", started: T2 - 900_000, at: "src/a.rs", places: [["src/a.rs", "read", T2 - 30], ["src/a.rs", "write", T2 - 10]] })],
    [{ path: "src/a.rs", did: "write", last: T2 - 10, score: 1, who: [[K, "write", 2, T2 - 10, { read: T2 - 30, write: T2 - 10 }]] }, entry("src/b.rs", [[K, "read", 1, T - 1000]])]));
  const ra = Fl().ripples.find(r => r.path === "src/a.rs" && r.did === "read");
  assert(ra && Fl().held.some(b => b.list.some(t => t.path === "src/a.rs" && t.did === "write")), "(the read ripples, the write held)");
  await w.frame(100);
  await w.click("top-kind:write");
  assert.deepEqual(m.filters.kinds, ["read", "write"], "(written on too)");
  const now = Fl().now;
  assert(Fl().ripples.includes(ra) && Fl().rippleLevel(ra, now) === 1, `written on: the read's running ripple keeps running whole (dd5413b: replaced in that frame by the write's, at 0) (${JSON.stringify(Fl().ripples.map(r => [r.path, r.did, r.mid]))})`);
  assert(!Fl().ripples.some(r => r.mid && r.path === "src/a.rs"), "no mid ripple put in its place");
  noErrors(w);
  pass("6: a held touch makes no ripple where a ripple of a kind still on runs: the running one keeps running whole, as V4 draws each kind's ripples on their own");
}

// ---- 7. A ripple during its kind's fade (finding 5) --------------------------------------------------------------------
if (on(7)) {
  const { w, m, T, take, Fl } = await flowWorld();
  await w.click("top-kind:read");
  await w.frame(1500);
  // (Written turned on at C, a write a picture later: its ripple at written's level, 0 to 1 over 0.15 s from C.)
  await w.click("top-kind:write");
  const C = Fl().kl?.write?.kAt ?? Fl().now;
  const T2 = H().clock + 50;
  await take(picture(2, T2, [proc(K, "kiro", { agent: "kiro", started: T2 - 900_000, at: "src/w.rs", places: [["src/w.rs", "write", T2 - 5]] })],
    [entry("src/w.rs", [[K, "write", 1, T2 - 5]]), entry("src/b.rs", [[K, "read", 1, T - 1000]])]));
  const rw = Fl().ripples.find(r => r.path === "src/w.rs" && r.did === "write"), t1 = Fl().now;
  const want = Math.min(1, (t1 - C) / 150);
  assert(rw && t1 - C < 150 && Math.abs(Fl().rippleLevel(rw, t1) - want) < 0.02 && Fl().rippleLevel(rw, C + 150) === 1,
    `a write during written's fade in starts at written's level (${rw ? Fl().rippleLevel(rw, t1).toFixed(2) : "-"} at ${t1 - C} ms; want ${want.toFixed(2)}; dd5413b: 1)`);
  await w.frame(1200);
  // (Written turned off at C2, a write a picture later: it ripples at written's level fading out (dd5413b: held, none).)
  await w.click("top-kind:write");
  assert.deepEqual(m.filters.kinds, ["read"], "(only read again)");
  const C2 = Fl().kl?.write?.kAt ?? Fl().now, T3 = H().clock + 50;
  // (Kiro read src/w2.rs and then wrote it: shown under read; the write's touch ripples with written's fade.)
  await take(picture(3, T3, [proc(K, "kiro", { agent: "kiro", started: T3 - 900_000, at: "src/w2.rs", places: [["src/w2.rs", "write", T3 - 5]] })],
    [{ path: "src/w2.rs", did: "write", last: T3 - 5, score: 1, who: [[K, "write", 2, T3 - 5, { read: T3 - 8, write: T3 - 5 }]] }, entry("src/b.rs", [[K, "read", 1, T - 1000]])]));
  const rx = Fl().ripples.find(r => r.path === "src/w2.rs" && r.did === "write"), t2 = Fl().now;
  assert(rx && rx.kTo === 0 && t2 - C2 < 250 && Math.abs(Fl().rippleLevel(rx, t2) - (1 - (t2 - C2) / 250)) < 0.02 && Fl().rippleLevel(rx, C2 + 250) === 0,
    `a write during written's fade out ripples at its level, fading out by 0.25 s (dd5413b: held, no ripple) (${rx ? Fl().rippleLevel(rx, t2).toFixed(2) : "none"} at ${t2 - C2} ms)`);
  assert(rx.key === m.L.rowOf.get("src/w2.rs") && rx.mid === true && rx.chain.every(k => Fl().waits(k, t2 + 1) === null), "to its own new row, which waits for nothing (as a mid ripple)");
  // (A lens move with no click (the chips as a space keeps them, a relayout): each kind's level moves from where it is.)
  m.filters.kinds = ["new"];
  m.relayout();
  const t3 = Fl().now;
  assert(Fl().kl.new.kTo === 1 && Fl().kl.new.kAt === t3 && Fl().kl.read.kTo === 0 && Fl().kl.read.kAt === t3, `kinds' levels at a relayout's lens move (${JSON.stringify(Fl().kl)})`);
  noErrors(w);
  pass("7: a ripple that starts during its kind's fade starts at its kind's level (one level a kind, as V4): fading in from where written is, or fading out with it instead of held");
}


// ---- 8. All five on is none on: nothing held past Row life (finding 6, the lead's call) --------------------------------
if (on(8)) {
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50;
  w.core.push(alertScene(T, 1));
  await w.frame(250); await w.frame(); await w.frame();
  const inTree = p => m.L.rowOf.has(p);
  assert(!inTree(SECRET), "(none on: id_rsa past its Row life, no row)");
  for (const k of ["read", "write", "new", "gone", "alert"]) await w.click(`top-kind:${k}`);
  assert.deepEqual(m.filters.kinds, ["read", "write", "new", "gone", "alert"], "(all five on)");
  assert(m.L.lens === null && !inTree(SECRET) && !inTree(SECRET2), `all five on: everything shows as with none on, no alert's file held past its Row life (dd5413b: held) (${[...m.L.rowOf.keys()].filter(k => ALERTISH.has(k))})`);
  for (const k of ["read", "write", "new", "gone"]) await w.click(`top-kind:${k}`);
  assert.deepEqual(m.filters.kinds, ["alert"], "(⚠ alone)");
  // ((ALERT-2C) Re-aimed: ⚠ alone holds nothing either (031f6248 held them: SHOW-M6's hold).)
  assert(!inTree(SECRET) && !inTree(SECRET2) && inTree(SEEN_LIVE), `⚠ alone holds no alert's file past its Row life, the live one shown (${[...m.L.rowOf.keys()].filter(k => ALERTISH.has(k))})`);
  noErrors(w);
  pass("8: all five chips on is none on (the lead's call: toggling all on shows all anyway): no unseen alert's file held past Row life; (ALERT-2C) nor with ⚠ alone");
}

// ---- 9. The gray rows' memory keeps every kind shown below a row (finding 7) -------------------------------------------
if (on(9)) {
  const RGI = "5@1/rg", w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T1 = H().clock + 50;
  // (One picture: kiro writes src/sub/w.rs, then rg reads src/x.rs and tests/y.rs: src's newest touch is a read.)
  w.core.push(picture(1, T1, [proc(RGI, "rg", { started: T1 - 1000, at: "tests/y.rs" }), proc(K, "kiro", { agent: "kiro", started: T1 - 900_000, at: "src/sub/w.rs" })],
    [entry("src/sub/w.rs", [[K, "write", 1, T1 - 40]]), entry("src/x.rs", [[RGI, "read", 1, T1 - 30]]), entry("tests/y.rs", [[RGI, "read", 1, T1 - 20]])]));
  await w.frame(250); await w.frame(); await w.frame();
  // (A second later the engine adds nvim's older write of tests/y.rs (its last touch still rg's read): tests remembers
  // written too.)
  const T1b = H().clock + 50;
  w.core.push(picture(2, T1b, [proc(RGI, "rg", { started: T1 - 1000, at: "tests/y.rs" }), proc(K, "kiro", { agent: "kiro", started: T1 - 900_000, at: "src/sub/w.rs" }), proc(N, "nvim", { terminal: "w1:p2", started: T1 - 5000 })],
    [entry("src/sub/w.rs", [[K, "write", 1, T1 - 40]]), entry("src/x.rs", [[RGI, "read", 1, T1 - 30]]), entry("tests/y.rs", [[N, "write", 1, T1 - 25], [RGI, "read", 1, T1 - 20]])]));
  for (let i = 0; i < 20 && m.pic?.seq !== 2; i++) await w.frame(20);
  await w.frame(15_000);
  const T2 = H().clock + 50;
  w.core.push(picture(3, T2, [proc(RGI, "rg", { started: T1 - 1000, running: false, ended: T1, at: "tests/y.rs" }), proc(K, "kiro", { agent: "kiro", started: T2 - 900_000, at: "mods/m.js" })],
    [entry("src/sub/w.rs", [[K, "write", 1, T1 - 40]]), entry("src/x.rs", [[RGI, "read", 1, T1 - 30]]), entry("tests/y.rs", [[N, "write", 1, T1 - 25], [RGI, "read", 1, T1 - 20]]), entry("mods/m.js", [[K, "write", 1, T2 - 10]])]));
  for (let i = 0; i < 20 && m.pic?.seq !== 3; i++) await w.frame(20);
  await w.frame(250);
  const grays = () => (m.L.rows ?? []).filter(r => r.gray).map(r => r.name.replace(/\/$/, "")).sort();
  assert(grays().includes("src") && grays().includes("tests"), `(none on: src and tests gray: ${grays()})`);
  await w.click("top-kind:write");
  assert(grays().includes("src") && grays().includes("tests"), `"Only written": src gray (kiro wrote src/sub/w.rs, a level below) and tests (nvim's older write) (dd5413b: neither) (${grays()})`);
  await w.click("top-kind:write"); await w.click("top-kind:read");
  assert(grays().includes("src") && grays().includes("tests"), `"Only read": both (rg read in each) (${grays()})`);
  await w.click("top-kind:read"); await w.click("top-kind:new");
  assert(!grays().includes("src") && !grays().includes("tests"), `"Only new": neither (nothing made below them; a folder whose kinds went unknown shows under every chip) (${grays()})`);
  noErrors(w);
  pass("9: a remembered first-level row keeps every kind shown below it, not only its newest entry's: a write followed by a newer read keeps src gray under Only written, as the video's written state; a write the engine adds at an older time too");
}

// ---- 10. LiveCounts: no object a heap item, an unchanged kind's end not pushed again (finding 8) -----------------------
if (on(10)) {
  const TB = await import(modFile("tabs"));
  const life = 10_000, lc = new TB.LiveCounts(), C = "2@1/cargo";
  let now = 1_800_000_000_000, n = 0;
  const ents = new Map();
  // (300 files, each read once 6 s before; 100 of them written again every 100 ms for 5 s: their reads don't move.)
  for (let i = 0; i < 300; i++) ents.set(`t/f${i}`, { path: `t/f${i}`, did: "write", last: now - 5000, score: 1, who: [[C, "write", 1, now - 5000, { read: now - 6000, write: now - 5000 }]] });
  const read0 = now - 6000;
  lc.take({ files: [...ents.values()], outside: [] }, now, life, { ix: 1, n, dup: false, changed: [], gone: [] });
  let most = 0;
  for (let s2 = 0; s2 < 50; s2++) {
    now += 100; n++;
    const changed = [];
    for (let k = 0; k < 100; k++) {
      const p = `t/f${(s2 * 100 + k) % 300}`, e = { path: p, did: "write", last: now - 5, score: 1, who: [[C, "write", 2 + s2, now - 5, { read: read0, write: now - 5 }]] };
      ents.set(p, e); changed.push({ p, e });
    }
    const pic = { files: [...ents.values()], outside: [] }, k = lc.take(pic, now, life, { ix: 1, n, dup: false, changed, gone: [] });
    assert.deepEqual(k, TB.liveKindCounts(pic, now, life), `picture ${s2}: the counts kept are the counts afresh`);
    most = Math.max(most, lc.hk.length);
  }
  assert(lc.hx && lc.hj && !lc.hv, "the heap in parallel arrays (no object an item)");
  assert(most <= 300 + 50 * 100 + 300, `the reads' ends never pushed again: at most ${most} items (dd5413b: about 2 a change)`);
  pass(`10: LiveCounts pushes a kind's end only when it changed, into parallel arrays (no object an item): ${most} items at most over 50 pictures of 100 writes, the counts the same as afresh at each`);
}

// ---- 11. A space shown again lets its shared index go (finding 9) ------------------------------------------------------
if (on(11)) {
  const Hst = new HI.History(), sp = "sp-a", T = 1_800_000_000_000;
  const S = Hst.space(sp), shared = { S: { ix: { recs: new Map([["src/a.rs", { last: T - 1000 }]]) } } };
  S.six = shared;
  const pic = { seq: 1, at: T, space: { id: sp, name: "a", folder: "/x/a" }, procs: [], files: [entry("src/a.rs", [[K, "read", 1, T - 1000]])], outside: [], alerts: [], unseen: 0 };
  Hst.take(sp, pic, T, { keep: 300, life: 10 });
  assert(S.ix && S.six === null, `shown again (an index of its own): the shared one let go (dd5413b: kept) (${S.six === shared ? "kept" : S.six})`);
  S.six = shared;
  Hst.take(sp, pic, T + 100, { keep: 0, life: 10 });
  assert(S.six === null, "History off: let go too");
  pass("11: a space shown again (an index of its own) or History turned off lets the shared index go (S.six), so it keeps none of its records alive");
}

// ---- 12. movedTimes at its two call sites (finding 10) -----------------------------------------------------------------
if (on(12)) {
  const CH = await import(modFile("changes")), key = CH.unfoldKey([]), clone = x => JSON.parse(JSON.stringify(x));
  const X = changesSeries(), base = Date.now(), t = base - 25_000;
  // (A Book's first picture while comet-core is 30 s behind: Kiro read src/a.rs and then wrote it 25 s ago, late.)
  const p1 = { ...picture(1, base, [proc(K, "kiro", { agent: "kiro", started: base - 100_000, at: "src/a.rs" })],
    [{ path: "src/a.rs", did: "write", last: t, score: 1, who: [[K, "write", 2, t, { read: t - 100, write: t }]] }]), run: 1 };
  const B = new CH.Book(CH.lateStore()), pic = B.whole({ ...clone(X.build(clone(p1), p1.at)), kind: "picture", behind_ms: 30_000 }, key);
  B.warm(1e9);
  const e = pic.files.find(x => x.path === "src/a.rs"), d = e.last - t;
  assert(e.real === t && d >= 24_000, `(a late copy timed by its arrival: ${d} ms on)`);
  assert(e.who[0][3] === t + d && e.who[0][4]?.read === t - 100 + d && e.who[0][4]?.write === t + d, `the Book's late copy: its kinds' times moved with it, so "Only read" shows the late read (${JSON.stringify(e.who[0])})`);
  const r = HI.realOf(e);
  assert(r.who[0][3] === t && r.who[0][4]?.read === t - 100 && r.who[0][4]?.write === t, `realOf: its kinds' real times again (${JSON.stringify(r.who[0])})`);
  pass("12: movedTimes at both call sites: the Book's late copy moves each kind's time with its arrival, realOf takes them back");
}


// ---- 13. The tree's kept rows written in place (job 3, tree.js rowFill) --------------------------------------------------
if (on(13)) {
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50, life = 10_000;
  // (src/a.rs read 9 s ago dies first; src/b.rs and src/c.rs stay. (A row's y is its tree's world place: list.js places
  // the rows.))
  w.core.push(picture(1, T, [proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/c.rs" })],
    [entry("src/a.rs", [[K, "read", 1, T - 9000]]), entry("src/b.rs", [[K, "read", 1, T - 2000]]), entry("src/c.rs", [[K, "read", 1, T - 1000]])]));
  await w.frame(250); await w.frame(); await w.frame();
  const row = p => (m.L.rows ?? []).find(r => r.kind === "file" && r.name === p.slice(p.lastIndexOf("/") + 1)) ?? null;
  const b0 = row("src/b.rs");
  assert(b0 && row("src/a.rs"), "(a.rs's and b.rs's rows)");
  b0.cut = "kept cut";
  await w.frame(1500); await w.frame();
  const b1 = row("src/b.rs");
  assert(!row("src/a.rs"), "(a.rs's row died)");
  assert(b1 === b0 && b1.live, "b.rs's row kept (the same object, written in place)");
  assert.equal(b1.cut, "kept cut", "(its cut kept while its width and name hold)");
  const w1 = b1.w;
  // (A long name comes: the tree is wider, every row's width with it: a kept row's cut let go.)
  const T2 = H().clock + 50;
  w.core.push(picture(2, T2, [proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/c.rs" })],
    [entry("src/b.rs", [[K, "read", 1, T - 2000]]), entry("src/c.rs", [[K, "read", 1, T - 1000]]), entry("src/a-much-longer-file-name-than-the-rest-of-them.rs", [[K, "read", 1, T2 - 10]])]));
  for (let i = 0; i < 20 && m.pic?.seq !== 2; i++) await w.frame(20);
  const b2 = row("src/b.rs");
  assert(b2 === b0 && b2.w !== w1 && b2.cut === undefined, `the tree wider: b.rs's row kept, its width ${w1} -> ${b2?.w}, its cut let go (${b2?.cut})`);
  // (A chain row split by a second thing in its folder: the same key, its new name.)
  const T3 = H().clock + 50;
  w.core.push(picture(3, T3, [proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "lib/deep/one.rs" })], [entry("lib/deep/one.rs", [[K, "read", 1, T3 - 100]])]));
  for (let i = 0; i < 20 && m.pic?.seq !== 3; i++) await w.frame(20);
  const chain = (m.L.rows ?? []).find(r => r.name === "lib/deep");
  assert(chain, `(lib/deep one chain row: ${(m.L.rows ?? []).map(r => r.name)})`);
  const T4 = H().clock + 50;
  w.core.push(picture(4, T4, [proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "lib/two.rs" })], [entry("lib/deep/one.rs", [[K, "read", 1, T3 - 100]]), entry("lib/two.rs", [[K, "read", 1, T4 - 10]])]));
  for (let i = 0; i < 20 && m.pic?.seq !== 4; i++) await w.frame(20);
  const split = m.L.row.get(chain.key);
  assert(split === chain && split.name === "deep", `split: the same row, named deep now (${split?.name})`);
  // (A folder closed by hand: a file new inside it joins its members.)
  call(w, cx => m.toggleRow(split, cx));
  await w.frame(); await w.frame();
  const shut = m.L.row.get(chain.key);
  assert(shut?.closed && shut.members?.includes("lib/deep/one.rs"), `(closed by hand, its file a member: ${JSON.stringify(shut?.members)})`);
  const T5 = H().clock + 50;
  w.core.push(picture(5, T5, [proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "lib/deep/three.rs" })], [entry("lib/deep/one.rs", [[K, "read", 1, T3 - 100]]), entry("lib/two.rs", [[K, "read", 1, T4 - 10]]), entry("lib/deep/three.rs", [[K, "read", 1, T5 - 10]])]));
  for (let i = 0; i < 20 && m.pic?.seq !== 5; i++) await w.frame(20);
  const shut2 = m.L.row.get(chain.key);
  assert(shut2 === shut && shut2.members?.includes("lib/deep/three.rs"), `a file new inside it joins its members (${JSON.stringify(shut2?.members)})`);
  noErrors(w);
  pass("13: the tree's kept rows written in place: a kept row stays the same object through a death's layout, keeps its cut while its width holds and lets it go when the tree widens, takes its new name when its chain splits, its new members when closed by hand");
}

// ---- 14. (MOD-2C1) ⚠'s count follows a row's death with no new picture ----------------------------------------------------
if (on(14)) {
  // (Section 1's first picture: ⚠ counts 1 ((ALERT-2C) re-aimed from 3: no unseen part), hosts.yml's row living (written
  // 2 s before it). No new picture comes; past its Row life by the clock alone hosts.yml's row dies (a death's layout of
  // the same picture), and ⚠ counts 0 (031f6248: 2, the unseen alerts' files kept). REV-MOD-2C
  // finding 9's fix lets the ⚠ memo go whole at a new picture, so section 1's second picture no longer shows a count kept
  // for good (SM7-9); a relayout of the same picture does.)
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50;
  w.core.push(alertScene(T, 1));
  await w.frame(250); await w.frame(); await w.frame();
  const chip = () => text(w.byId("top-kind:alert"));
  assert.equal(chip(), "1", `(⚠ counts 1: ${chip()})`);
  for (let i = 0; i < 24 && chip() !== "0"; i++) await w.frame(500);
  assert.equal(m.pic?.seq, 1, "(no new picture meanwhile)");
  assert.equal(chip(), "0", `hosts.yml's row past its Row life with no new picture: ⚠ counts 0, four alerts unseen (${chip()})`);
  noErrors(w);
  pass("14: ⚠'s count follows a row's death with no new picture (a death's layout of the same picture)");
}

console.log(`show7: ${passed} passed`);
