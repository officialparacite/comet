// Round 2's last merge (part M6): the joins between the finish parts R2F-a (hovering and history), R2F-b (the list),
// R2F-c (the mod's side of engine E9), R2F-d (a busy picture's own work), R2F-e (the tree-mode bugs B2-Y's checks found)
// and engine E9b, and the lead's small fixes, each checked where the parts meet, on the real merged mod in the strict
// stub. Each section says which join and fails on the merge before its join (or on a planted bug:
// tests/mod/muts-merge-r2b.json). Made-up names only.
//   node tests/mod/merge-r2b.mjs        (MERGE_R2B_ONLY=N: one section; COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, op, opv, text, loadMod, modFile, RIFT, riftSpace } from "./harness.mjs";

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
