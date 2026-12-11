// Round 2's last merge (part M6): the joins between the finish parts R2F-a (hovering and history), R2F-b (the list),
// R2F-c (the mod's side of engine E9), R2F-d (a busy picture's own work), R2F-e (the tree-mode bugs B2-Y's checks found)
// and engine E9b, and the lead's small fixes, each checked where the parts meet, on the real merged mod in the strict
// stub. Each section says which join and fails on the merge before its join (or on a planted bug:
// tests/mod/muts-merge-r2b.json). Made-up names only.
//   node tests/mod/merge-r2b.mjs        (MERGE_R2B_ONLY=N: one section; COMET_MOD=<a mod folder>: the planted bugs' copy;
//   MERGE_R2B_REPLAY=<file of JSON lines> | none: the replay's pictures, else core/target/release/comet-core's replay when built)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { world, S, op, opv, text, loadMod, modFile, RIFT, riftSpace } from "./harness.mjs";
import { e9Picture } from "./fakecore.mjs";

const here = dirname(fileURLToPath(import.meta.url)), FIX = join(here, "..", "fixtures");


const ONLY = process.env.MERGE_R2B_ONLY ? Number(process.env.MERGE_R2B_ONLY) : null;
let section = 0, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
const icons = el => walk(el).map(x => (x.ops ?? []).find(o => o[0] === "src")?.[1]).filter(Boolean);
const mod = await loadMod(), main = mod.main, LK = mod.look, PT = mod.point;
const FI = await import(modFile("files")), TRE = await import(modFile("tree")), HI = await import(modFile("history"));
const TRC = await import(modFile("trace")), SC = await import(modFile("screen"));

// ---- made-up places and pictures (R2F-a's shapes): a space "sp" at ~/w/sp, its processes and files -----------------
const T0 = 1_800_000_000_000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const herdrSpace = (id, name, folder, o = {}) => ({ id, index: o.index ?? 1, name, named: true, folder, machine: null, branch: null, active: o.active ?? false, status: null,
  tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF, { active: true });
const proc = (id, name, files, o = {}) => ({ id, name, argv: [name, ...(o.args ?? [])], parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0 - 5000,
  ended: o.ended ?? null, count: 1, at: files.at(-1)?.[0] ?? null, files: files.map(f => [f[0], 1, f[2]]), terminal: o.terminal ?? "t9", pid: o.pid ?? 100 });
const file = (path, who) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who });
const picOf = (at, procs, files, o = {}) => ({ comet: 1, kind: "picture", seq: o.seq ?? 1, at, space: { id: o.id ?? "sp", name: o.name ?? "sp", folder: o.folder ?? SPF, home: HOME, tmp: TMP,
  always: false, open: true }, procs, files, outside: o.outside ?? [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
// rg reads lib/util.c and src/main.c; nvim writes mid/notes.md (a folder between rg's two on the tree).
const scene1 = (at = T0, o = {}) => {
  const rg = proc("rg1", "rg", [["lib/util.c", "read", at - 300], ["src/main.c", "read", at - 200]]), nv = proc("nv1", "nvim", [["mid/notes.md", "write", at - 250]], { pid: 101 });
  return picOf(at, [rg, nv], [file("lib/util.c", [["rg1", "read", 1, at - 300]]), file("mid/notes.md", [["nv1", "write", 1, at - 250]]), file("src/main.c", [["rg1", "read", 1, at - 200]])], o);
};
// (The flow run out: ripples and the rows they hold back done.)
const settle = async (w, most = 300) => { const m = w.monitor(); for (let k = 0; k < most && m.flow?.moving?.(m.flow.now); k++) await w.frame(16); };
const treeWorld = async (o = {}) => {
  main.forgetHistories?.();
  const w = await world({ spaces: o.spaces ?? [SP], pics: o.pics ?? [scene1()], map: "tree", whole: false, pin: false, first: true, history: o.history ?? 300, size: o.size ?? [1800, 1100], ...o.more });
  await w.frame(5);
  await settle(w);
  return w;
};
const dwell = async w => { const m = w.monitor(); await w.frame(PT.POINT_DWELL_MS + 20); for (let i = 0; i < 10 && m.pointWait; i++) await w.frame(PT.POINT_DWELL_MS); };
// A part's box in the list's own px: its left/top and its ancestors' up to (not including) the element STOP.
const absOf = (w, n, stop) => { let x = opv(n, "left") ?? 0, y = opv(n, "top") ?? 0; for (const a of w.ancestors(n)) { if (a === stop) break; x += opv(a, "left") ?? 0; y += opv(a, "top") ?? 0; } return { x, y, w: opv(n, "w"), h: opv(n, "h") }; };
const near = (a, b, d = 0.01) => Math.abs(a - b) <= d;

// ---- 1. (the lead, R2F-a's question 6) C2's joinSpace in a copy with no space shown: a tab's + there does nothing and
// ---- throws nothing (it read this.space.id unguarded); its ✕ either ---------------------------------------------------
if (on()) {
  const BETA = herdrSpace("sp2", "beta", `${HOME}/w/beta`, { index: 2 });
  const w = await treeWorld({ spaces: [SP, BETA], more: { opened: ["sp", "sp2"], claim: true } }), m = w.monitor();
  const plus = () => w.byId("top-tab-join:sp2");
  assert(plus(), "(beta's tab has its + slot)");
  const errs = w.h.errors.length, was = JSON.stringify([...m.joinedBy]);
  m.space = null;
  await w.click("top-tab-join:sp2");
  assert.equal(w.h.errors.length, errs, `a + with no space shown throws nothing (${w.h.errors[errs]?.message ?? ""})`);
  assert.equal(JSON.stringify([...m.joinedBy]), was, "and adds nothing");
  let threw = null;
  S.call(w.root, "event", cx => { try { m.joinSpace("sp2", cx); m.unjoinSpace("sp2", cx); } catch (e) { threw = e; } });
  assert.equal(threw, null, `joinSpace and unjoinSpace with no space: nothing thrown (${threw?.message ?? ""})`);
  pass("(M6, R2F-a's question 6) a tab's + (and ✕) in a copy with no space shown does nothing and throws nothing: C2's joinSpace guards this.space (unjoinSpace finds nothing joined under no space)");
}

// ---- 2. (the lead, R2F-b's answer 6) history.js's counts written by look.js num: Herdr's engine has no Intl, so
// ---- toLocaleString gives "1234" there ---------------------------------------------------------------------------------
if (on()) {
  const real = Number.prototype.toLocaleString;
  Number.prototype.toLocaleString = function () { return String(Number(this)); };
  try {
    const files = Array.from({ length: 1236 }, (_, i) => ({ path: `src/f${i}.rs`, kinds: [{ k: "read", n: 1 }] }));
    const live = HI.procWords({ name: "cargo", count: 1, files, live: true }, T0, 10);
    assert(live.includes("1,236 files"), `a live process's words: 1,236 files (${live.slice(0, 90)})`);
    const ended = HI.procWords({ name: "cargo", count: 1, files, live: false, ended: T0 - 42_000 }, T0, 10);
    assert(ended.includes("1,234 more"), `an ended one's: the first two and 1,234 more (${ended.slice(0, 90)})`);
  } finally { Number.prototype.toLocaleString = real; }
  pass("(M6, R2F-b's answer 6) history's words write big counts as 1,236 and 1,234 more by look.js num, not toLocaleString (Herdr's engine has no Intl)");
}

// ---- 3. (the lead, R2F-b's answer 4; video 33 at 34 s) a busy row's chevron points down while its hover list is open,
// ---- right again when it closes; the row stays folded with its count all along ----------------------------------------
if (on()) {
  const at = T0, deps = Array.from({ length: 60 }, (_, i) => `target/debug/deps/lib${String(i).padStart(3, "0")}.rlib`);
  const cargo = proc("cg1", "cargo", deps.map((p, i) => [p, "write", at - 900 + i * 10]), { pid: 120 });
  const pic = picOf(at, [cargo], deps.map((p, i) => file(p, [["cg1", "write", 1, at - 900 + i * 10]])));
  const w = await treeWorld({ pics: [pic], size: [1800, 1400] }), m = w.monitor();
  const busy = m.L.rows.find(r => r.busy && m.rowBox(r.key));
  assert(busy && busy.busy.count === 60, `(a busy row: ${busy?.key} ${busy?.busy?.count})`);
  const el = () => w.byId(`row:${busy.key}`) ?? w.byId(busy.id);
  const chev = () => icons(el()).filter(s => s === LK.ICON.down || s === LK.ICON.chevron);
  assert.deepEqual(chev(), [LK.ICON.chevron], "closed: its chevron points right");
  const b = m.rowBox(busy.key);
  await w.pointAt({ x: b.x + 30, y: b.y + b.h / 2 });
  await w.frame(5);
  assert(m.list.busyOpen === busy.key && m.list.places().pocket?.key === busy.key, "(the pointer on it: its list open)");
  assert.deepEqual(chev(), [LK.ICON.down], "its list open: the chevron points down");
  assert(m.L.row.get(busy.key)?.busy?.count === 60 && w.byId(`busy:${busy.key}`), "the row still folded, its count drawn");
  await w.leaveCanvas();
  await w.pointAt({ x: m.geo.tree.x + 5, y: m.geo.tree.y + m.geo.tree.h - 5 });
  await w.frame(5);
  assert(m.list.busyOpen !== busy.key, "(off it: closed)");
  assert.deepEqual(chev(), [LK.ICON.chevron], "closed again: right");
  noErrors(w);
  pass("(M6, R2F-b's answer 4) a busy row's chevron points down while its hover list is open (the video's), right when closed; the row stays folded with its count");
}

// ---- 4. (the join of R2F-a and R2F-d) the files Inspector's rows kept from layout to layout (R2F-d's FilesCache) follow
// ---- R2F-a's kinds in their processes' colours: a kind's newest toucher changing, nothing else, makes the row again ---
if (on()) {
  const at = T0, procs = [proc("a1", "rg", [["src/x.c", "read", at - 500]]), proc("b1", "fd", [["src/x.c", "read", at - 400]], { pid: 101 }),
    proc("e1", "ls", [["src/x.c", "read", at - 10]], { pid: 102 })];
  procs[0].hue = "#ff8800"; procs[1].hue = "#00aaff"; procs[2].hue = "#aa44ff";
  // (x.c: rg and fd each read, wrote and made it; ls looked at it last (a stat: no kind colour, but the row's own colour),
  // so the row's last toucher, kinds and counts stay the same while each kind's newest toucher flips from fd to rg.)
  const x = ([ra, rb], [wa, wb], [na, nb]) => file("src/x.c", [["a1", "read", 1, ra], ["b1", "read", 1, rb], ["a1", "write", 1, wa], ["b1", "write", 1, wb],
    ["a1", "new", 1, na], ["b1", "new", 1, nb], ["e1", "stat", 1, at - 10]]);
  const y = () => file("src/y.c", [["a1", "read", 1, at - 450]]);
  const old = [at - 500, at - 400], flip = [at - 300, at - 400];
  const steps = [[old, old, old], [flip, old, old], [flip, flip, old], [flip, flip, flip]];
  const C = new FI.FilesCache();
  let L = null, rowsBefore = null;
  steps.forEach((st, i) => {
    const p = picOf(at + i * 50, procs, [x(...st), y()], { seq: i + 1 });
    L = TRE.treeLayout(p, { now: at + i * 50, before: L });
    const kept = FI.filesRows(L, p, { cache: C }), fresh = FI.filesRows(L, p), k = kept.find(r => r.path === "src/x.c");
    const want = { read: i >= 1 ? "#ff8800" : "#00aaff", write: i >= 2 ? "#ff8800" : "#00aaff", new: i >= 3 ? "#ff8800" : "#00aaff" };
    assert.deepEqual(fresh.find(r => r.path === "src/x.c").kc, want, `(step ${i}: made afresh, each kind's newest toucher's colour)`);
    assert.deepEqual(k.kc, want, `step ${i}: kept from the layout before, the same colours as made afresh (${JSON.stringify(k.kc)})`);
    assert.equal(k.color, "#aa44ff", `(step ${i}: the row's own colour its last toucher's, ls)`);
    assert.deepEqual(kept, fresh, `step ${i}: every row as made afresh`);
    if (rowsBefore) assert(kept.find(r => r.path === "src/y.c") === rowsBefore.find(r => r.path === "src/y.c"), `step ${i}: an unchanged row is the one made before (the cache still works)`);
    rowsBefore = kept;
  });
  pass("(M6, R2F-a with R2F-d) FilesCache's kept rows follow R2F-a's kind colours: each kind's newest toucher changing (kinds, counts and last toucher the same) makes the row again (sameKc), an unchanged row is kept");
}

// ---- 5. (the join of R2F-a and R2F-b) the guides traced in a pointed process's colour lie on R2F-b's guides (8 px in
// ---- at 16 px a level, half the indent below that: screen.js guideIn) at every width, not at the old 15 design px ----
if (on()) {
  for (const [size, tier] of [[[1800, 1100], "wide"], [[1200, 900], "medium"]]) {
    const w = await treeWorld({ size }), m = w.monitor(), R = w.byId("tree-rows");
    assert.equal(m.geo.tier, tier, `(${size[0]} px: ${tier})`);
    await w.hover("insp-proc:rg1");
    await dwell(w);
    assert(m.pointing?.P?.ref === "rg1", `(${tier}: rg pointed at)`);
    const want = SC.guideIn(m.list.geo());
    assert(tier === "wide" ? near(want, 8 * m.geo.text) : want < 8 * m.geo.text, `(${tier}: the guide ${want} px in)`);
    for (const key of ["", "lib", "lib/util.c", "src", "src/main.c"]) {
      const t = kidsOf(w.byId(`trace:row:${key}`)), g = kidsOf(w.byId(`row:${key}`)).slice(0, 2);
      assert.equal(t.length, 2, `${tier}, ${key || "the space"}: its line and stub traced`);
      t.forEach((p, i) => {
        const a = absOf(w, p, R), b = absOf(w, g[i], R);
        assert(near(a.x, b.x) && near(a.w, b.w) && near(a.y, b.y) && near(a.h, b.h), `${tier}, ${key || "the space"} piece ${i} on its guide (${JSON.stringify(a)} vs ${JSON.stringify(b)})`);
      });
    }
    noErrors(w);
  }
  pass("(M6, R2F-a with R2F-b) the traced guides lie on R2F-b's guides (screen.js guideIn: 8 px in at 16 px a level, half the indent below) at wide and medium widths");
}

// ---- 6. (the join of R2F-e and R2F-b) the list's row under the pointer let go when its row leaves the tree (R2F-e's
// ---- rowLetGo) keeps a busy row's hover-list entry while its busy row stays (the entry's own path is no tree row) ------
if (on()) {
  const at = T0, deps = Array.from({ length: 60 }, (_, i) => `target/debug/deps/lib${String(i).padStart(3, "0")}.rlib`);
  const cargo = proc("cg1", "cargo", deps.map((p, i) => [p, "write", at - 900 + i * 10]), { pid: 120 });
  const picN = (seq, t) => picOf(t, [{ ...cargo, files: deps.map((p, i) => [p, 1, t - 900 + i * 10]) }], deps.map((p, i) => file(p, [["cg1", "write", 1, t - 900 + i * 10]])), { seq });
  const w = await treeWorld({ pics: [picN(1, at)], size: [1800, 1400] }), m = w.monitor();
  const busy = m.L.rows.find(r => r.busy && m.rowBox(r.key)), b = m.rowBox(busy.key);
  await w.pointAt({ x: b.x + 30, y: b.y + b.h / 2 });
  await w.frame(5);
  const e = m.list.entryBox(2);
  assert(e && m.list.busyOpen === busy.key, "(its list open, an entry in it)");
  await w.pointAt({ x: e.x + 30, y: e.y + e.h / 2 });
  assert(m.list.hot?.slot === 2 && m.list.hot.parent === busy.key && !m.L.row.has(m.list.hot.key), `(the pointer on entry 2: ${m.list.hot?.hk})`);
  const hk = m.list.hot.hk;
  // (A new picture of the same build: the tree laid out again, the hovers pruned.)
  w.core.push(picN(2, at + 250));
  for (let i = 0; i < 6 && m.pic?.seq !== 2; i++) await w.frame(260);
  assert.equal(m.pic.seq, 2, "(the next picture taken)");
  assert(m.list.hot?.hk === hk && m.list.hot.slot != null, `the entry still under the pointer after the picture (${m.list.hot?.hk ?? "let go"})`);
  S.call(w.root, "event", cx => m.rowLetGo());
  assert(m.list.hot?.hk === hk, "rowLetGo keeps it: its busy row is in the tree");
  // (Its busy row gone from the tree: let go.)
  S.call(w.root, "event", cx => { m.L.row.delete(busy.key); m.rowLetGo(); });
  assert.equal(m.list.hot, null, "its busy row gone: let go");
  noErrors(w);
  pass("(M6, R2F-e with R2F-b) rowLetGo keeps a busy row's hover-list entry under the pointer through a new picture while its busy row stays in the tree, and lets it go with that row");
}

// ---- 7. (the join of R2F-c and E9b) R2F-c's fake engine and E9b's real JSON agree: every saved answer of the engine
// ---- (tests/fixtures/answers, E9b's) and E9b's `comet-core replay ... --every 0.25` of the mac scene (when the engine is
// ---- built: core/target/release) come out of fakecore's e9Picture unchanged (folds' own state, the budget, files_left and
// ---- outside_left); fed through the merged mod in order nothing throws, files_left/outside_left are read, and an engine
// ---- fold weighs its own entries once in the tree (a gray fold's +N = the touched entries under it) ---------------------
const answerSets = () => readdirSync(join(FIX, "answers")).filter(f => f.endsWith(".json")).sort()
  .map(f => [f, JSON.parse(readFileSync(join(FIX, "answers", f), "utf8"))]).filter(([, l]) => Array.isArray(l) && l.length && l.every(p => p && Array.isArray(p.files)));
const replayed = () => {
  const bin = join(here, "..", "..", "core", "target", "release", "comet-core");
  // (MERGE_R2B_REPLAY: a file of the replay's JSON lines, or "none": the saved answers only.)
  if (process.env.MERGE_R2B_REPLAY === "none") return null;
  if (process.env.MERGE_R2B_REPLAY) return readFileSync(process.env.MERGE_R2B_REPLAY, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
  if (!existsSync(bin)) return null;
  const out = execFileSync(bin, ["replay", join(FIX, "mac-scene.jsonl.gz"), "--herdr", join(FIX, "mac-scene.herdr.json"), "--files", join(FIX, "rift-acdc3be.files.json"),
    "--settings", join(FIX, "mac-scene.settings.json"), "--every", "0.25"], { maxBuffer: 1 << 30, encoding: "utf8" });
  return out.split("\n").filter(Boolean).map(l => JSON.parse(l));
};
// (E9b's replay of the scene at the moments ATS, when the engine is built and no MERGE_R2B_REPLAY is given; else null.)
const replayedAt = ats => {
  const bin = join(here, "..", "..", "core", "target", "release", "comet-core");
  if (process.env.MERGE_R2B_REPLAY || !existsSync(bin)) return null;
  const out = execFileSync(bin, ["replay", join(FIX, "mac-scene.jsonl.gz"), "--herdr", join(FIX, "mac-scene.herdr.json"), "--files", join(FIX, "rift-acdc3be.files.json"),
    "--settings", join(FIX, "mac-scene.settings.json"), ...ats.flatMap(t => ["--at", t])], { maxBuffer: 1 << 30, encoding: "utf8" });
  return out.split("\n").filter(Boolean).map(l => JSON.parse(l));
};
const firstDiff = (a, b, at = "") => {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === "object" && typeof b === "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = firstDiff(a[k], b[k], `${at}.${k}`); if (d) return d; }
  }
  return `${at}: ${JSON.stringify(a)?.slice(0, 160)} vs ${JSON.stringify(b)?.slice(0, 160)}`;
};
const touchedUnder = (P, F) => [...P.files, ...(P.outside ?? [])].filter(e => e && !e.folded && typeof e.path === "string" && e.path.startsWith(`${F.path}/`) && (e.did != null || e.gone != null)).length;
if (on()) {
  const sets = answerSets(), rp = replayed();
  if (rp) sets.push(["replay --every 0.25", rp]); else console.log("SKIP: the replay's pictures not checked (MERGE_R2B_REPLAY=none, or no comet-core built in core/target/release): the saved answers are");
  let pics = 0, folds = 0, gray = 0;
  for (const [name, list] of sets) {
    list.forEach((P, i) => {
      pics++;
      assert(Number.isInteger(P.files_left) && P.files_left >= 0 && Number.isInteger(P.outside_left) && P.outside_left >= 0, `${name} ${i}: files_left and outside_left sent (${P.files_left}, ${P.outside_left})`);
      const listed = new Set(P.files.filter(e => e?.folded && e.did != null).map(e => e.path));
      const Q = e9Picture(JSON.parse(JSON.stringify(P)), { listed }), d = firstDiff(Q, P);
      assert.equal(d, null, `${name} ${i}: fakecore's e9Picture changes E9b's real picture (${d})`);
    });
    // (The tree 11 s after the set's last picture: every row dead, an engine fold with touched entries under it a gray
    // row whose +N counts them once, not its own count too.)
    const P = list[list.length - 1], L0 = TRE.treeLayout(P, { rowlife: 10 }), L1 = TRE.treeLayout(P, { now: P.at + 11_000, rowlife: 10, before: L0 });
    for (const F of P.files.filter(e => e?.folded && typeof e.path === "string")) {
      const n = touchedUnder(P, F), r = L1.row.get(F.path);
      if (!n) continue;
      folds++;
      if (r?.gray) { gray++; assert.equal(r.folded, n + (F.did != null ? 1 : 0), `${name}: the fold ${F.path} (count ${F.count}) gray +${r.folded}, its ${n} touched entries once`); }
    }
  }
  assert(pics >= 11 && folds >= 1 && gray >= 1, `(checked ${pics} pictures, ${folds} folds with entries, ${gray} gray)`);
  // (The window: E9b's pictures of the scene's end, 31 and 36 minutes on, against fakecore's e9Picture of the end seen
  // then: the same touched files sent (crossed-out ones aside: the engine forgets them 10 s after their delete), nothing
  // counted; 36 minutes on, past the 35-minute window, no circle keeps its newest file (fakecore kept five, M6).)
  const late = replayedAt(["2026-12-08T12:09:08.707Z", "2026-12-08T12:40:08.707Z", "2026-12-08T12:45:08.707Z"]);
  const touchedOf = (pic, key) => (pic[key] ?? []).filter(e => e && !e.folded && e.did != null && e.gone == null).map(e => e.path).sort();
  if (late) for (const [i, when] of [[1, "31 minutes on"], [2, "36 minutes on"]]) {
    const fake = e9Picture(JSON.parse(JSON.stringify(late[0])), { at: late[i].at });
    for (const key of ["files", "outside"]) assert.deepEqual(touchedOf(fake, key), touchedOf(late[i], key), `${when}, ${key}: fakecore sends the touched entries E9b sends`);
    assert.deepEqual([fake.files_left, fake.outside_left], [late[i].files_left, late[i].outside_left], `${when}: the same counts left out (${late[i].files_left}, ${late[i].outside_left})`);
    if (i === 2) assert(touchedOf(late[2], "files").length === 0 && touchedOf(late[0], "files").length > 1000, `(36 minutes on E9b sends no touched file of the space: ${touchedOf(late[2], "files").length})`);
  }
  else console.log("SKIP: the scene 31 and 36 minutes on not replayed (MERGE_R2B_REPLAY given, or no comet-core built)");
  pass(`(M6, R2F-c with E9b) fakecore's e9Picture leaves E9b's real pictures as they are (${pics} pictures: the saved answers${rp ? ` and the replay's ${rp.length}` : ""}): folds' own state, the budget's files_left and outside_left; an engine fold's gray +N counts its touched entries once (${gray} folds)${late ? "; the 35-minute window as E9b's 31 and 36 minutes on, no circle's newest kept past it" : ""}`);
}

// ---- 8. (the join of R2F-c, R2F-d and E9b) E9b's real pictures in order through the merged monitor: the replay's last
// ---- dozen at the build's peak (or the saved scene's four): nothing throws, each picture taken (the tree, the visible
// ---- set kept, the files Inspector's rows kept), files_left / outside_left as sent, the badge only when something was
// ---- left out, no files Inspector row for an engine fold without its own listing -----------------------------------
if (on()) {
  const rp = replayed(), list = rp ? rp.slice(-12) : answerSets().find(([n]) => n === "mac-scene.json")[1];
  const pic = P => ({ ...JSON.parse(JSON.stringify(P)), comet: 1, kind: "picture" });
  const w = await world({ pics: [pic(list[0])], map: "tree", whole: false, pin: false, first: true, history: 300, size: [1440, 900] });
  await w.frame(5);
  const m = w.monitor();
  let taken = 0;
  for (const P of list.slice(1)) {
    w.core.push(pic(P));
    for (let i = 0; i < 8 && m.pic?.seq !== P.seq; i++) await w.frame(260);
    if (m.pic?.seq === P.seq) taken++;
    noErrors(w);
    assert(m.pic.files_left === P.files_left && m.pic.outside_left === P.outside_left, `seq ${P.seq}: files_left ${m.pic.files_left}, outside_left ${m.pic.outside_left} as sent`);
    const left = FI.leftOf(m.pic);
    assert(P.files_left + P.outside_left > 0 ? left?.n === P.files_left + P.outside_left : left === null, `seq ${P.seq}: the badge's count (${JSON.stringify(left)})`);
    const bare = new Set(P.files.filter(e => e?.folded && e.did == null).map(e => e.path));
    assert(!(m.F?.rows ?? []).some(r => bare.has(r.path)), `seq ${P.seq}: no files Inspector row for an engine fold without its own listing`);
  }
  const seqs = new Set(list.map(P => P.seq));
  assert(taken >= Math.min(seqs.size - 1, 3), `(the pictures taken in order: ${taken} of ${list.length - 1})`);
  assert(m.L?.mode === "tree" && m.L.rows.length > 10 && m.filters?.health?.tv, `the tree laid out (${m.L?.rows?.length} rows), the visible set kept (treevis.js)`);
  noErrors(w);
  pass(`(M6, R2F-c and R2F-d with E9b) E9b's real pictures through the merged monitor in order (${list.length}${rp ? " of the replay's peak" : " saved"}): nothing thrown, files_left and outside_left as sent, the badge only when something was left out, no files row for an engine fold without its own listing`);
}

// ---- 9. (the lead, E9b's item 2 for R2F-c's fakecore) a circle keeps its newest file only while that circle's own `who`
// ---- time is inside the 35-minute window: a cap that bites keeps a circle's newest 34 minutes old and drops (uncounted)
// ---- one whose newest is 36 minutes old -------------------------------------------------------------------------
if (on()) {
  const at = T0, MIN = 60_000, entry = (path, by, t, o = {}) => ({ path, did: "write", last: t, score: 1, who: [[by, "write", 1, t]], ...o });
  // (npm's burst: 4,000 newer files inside the window; "young" wrote one file 34 minutes ago, "aged" one 36 minutes ago.)
  const burst = Array.from({ length: 4000 }, (_, i) => entry(`gen/f${String(i).padStart(4, "0")}.js`, "npm1", at - 60_000 + i));
  const procs = [proc("npm1", "npm", []), proc("young1", "young", [], { pid: 101 }), proc("aged1", "aged", [], { pid: 102 })];
  const P = picOf(at, procs, [...burst, entry("src/young.rs", "young1", at - 34 * MIN), entry("src/aged.rs", "aged1", at - 36 * MIN)]);
  const Q = e9Picture(JSON.parse(JSON.stringify(P))), sent = new Set(Q.files.filter(e => e.did != null).map(e => e.path));
  assert(sent.has("src/young.rs"), "young's newest (34 minutes old, inside the window) sent whatever the cap");
  const aged = Q.files.find(e => e.path === "src/aged.rs");
  assert(!sent.has("src/aged.rs") && aged && !("who" in aged) && !("last" in aged), `aged's newest (36 minutes old) not sent with its touch (listed untouched, as a file of an open folder left out): a circle whose newest touch is past the window keeps nothing (${JSON.stringify(aged)})`);
  assert(sent.has(`gen/f3999.js`) && sent.size === 4000, `(4,000 sent: npm's newest and young's firm, the newest of the burst: ${sent.size})`);
  assert.deepEqual([Q.files_left, Q.outside_left], [1, 0], `only the cap's cut counted (the burst's oldest), not aged's file past the window (${Q.files_left})`);
  // (The window's edge: exactly 35 minutes is inside.)
  const R = e9Picture(JSON.parse(JSON.stringify(picOf(at, procs, [...burst, entry("src/aged.rs", "aged1", at - 35 * MIN)]))));
  assert(R.files.some(e => e.path === "src/aged.rs" && e.did != null), "exactly 35 minutes: still its circle's newest, sent");
  pass("(M6, the lead: fakecore as E9b) a circle keeps its newest file whatever the cap only while its own who time is inside the 35-minute window (34 and 35 minutes kept; 36 dropped, uncounted)");
}

// ---- 10. (the lead, E9b's item 6 for R2F-c's fakecore) a crossed-out folder the cap leaves out isn't sent, nor what it
// ---- held (crossed-out files, an untouched crossed-out folder, a folded one's own entry); the sensitive .env it held
// ---- comes at its exact path; counted: the folder once, each cut entry under it once (E9b's rules_tests
// ---- e9b_a_crossed_out_folder_the_cap_leaves_out_isnt_sent, its scene) --------------------------------------------
if (on()) {
  const at = T0 + 2000, rm = (path, t, o = {}) => ({ path, did: "write", last: t, score: 1, gone: t, who: [["rm1", "write", 1, t]], ...o });
  const gen = Array.from({ length: 5000 }, (_, i) => rm(`gen/f${String(i).padStart(4, "0")}.js`, T0 + 1000 + Math.floor(i / 10)));
  const old = [
    { path: "src/old", folder: true, did: "read", last: T0, score: 1, who: [["rm1", "read", 1, T0]], gone: T0 + 4 },
    rm("src/old/f0.rs", T0 + 1), rm("src/old/.env", T0 + 2, { sensitive: true }), rm("src/old/f1.rs", T0 + 3),
    { path: "src/old/sub", folder: true, score: 0, gone: T0 + 3 },
    { path: "src/old/deps", folder: true, folded: true, why: ["ignored"], count: 9, cells: [9, 0], gone: T0 + 3 },
  ];
  const P = picOf(at, [proc("rm1", "rm", [])], [{ path: "src", folder: true, score: 0 }, { path: "src/a.rs", score: 0 }, ...old, ...gen]);
  const Q = e9Picture(JSON.parse(JSON.stringify(P))), has = p => Q.files.some(e => e.path === p);
  assert(!has("src/old") && !has("src/old/f0.rs") && !has("src/old/f1.rs"), "the cut crossed-out folder and its cut files not sent");
  assert(!has("src/old/sub") && !has("src/old/deps"), "nor what else it held: an untouched crossed-out folder, a folded one's own entry");
  const env = Q.files.find(e => e.path === "src/old/.env");
  assert(env && env.sensitive && env.gone === T0 + 2 && env.did === "write", `its sensitive .env at its exact path, crossed out (${JSON.stringify(env)})`);
  assert(has("src") && has("src/a.rs"), "the open folder's listing sent");
  assert.deepEqual([Q.files_left, Q.outside_left], [1004, 0], `counted once each: src/old, f0, f1 and 1,001 of gen's deletes (${Q.files_left})`);
  assert.equal(Q.files.filter(e => !e.folded && (e.did != null || e.gone != null) && !(e.folder && e.did == null)).length, 4000, "4,000 touched entries sent");
  // (Not cut: an unlisted crossed-out folder is no touched entry: sent with the open listing, never counted.)
  const S2 = e9Picture(JSON.parse(JSON.stringify(picOf(at, [proc("rm1", "rm", [])], [{ path: "src", folder: true, score: 0 }, { path: "src/gone", folder: true, score: 0, gone: T0 }, rm("src/gone/x.rs", T0 - 1)]))));
  assert(S2.files.some(e => e.path === "src/gone" && e.gone === T0) && S2.files_left === 0, "an unlisted crossed-out folder, nothing cut: sent, uncounted");
  pass("(M6, the lead: fakecore as E9b) a crossed-out folder the cap leaves out isn't sent, nor its crossed-out files, an untouched crossed-out folder or a folded one's own entry under it; its sensitive .env at its exact path; counted the folder once and each cut entry once (1,004, E9b's scene); an unlisted crossed-out folder is no touched entry");
}
