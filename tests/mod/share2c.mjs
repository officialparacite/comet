// (Part SHARE-2C, Dec 15 2026) One Book and one picture per space, shared by every comet view of it (feed.js).
// 1. The same picture in every view: the layout and one, two and three docked panes of one space play a series; at each
//    picture every view's drawn rows, lights, counts and Inspectors' rows are a lone view's of its form (per-view state
//    aside: its clock's receipt `got`); the views ask comet-core once a picture between them, not once each.
// 2. A pane of another space shares nothing: its own Feed, Book, pictures and asks.
// 3. A hidden or slow view never delays a visible one: a pane on another tab and a pane whose stages are slow beside
//    the layout: the layout's pictures drawn as a lone layout's are.
// 4. The Book goes with its last view: panes closed one by one, then the layout: the holders count drops at each close;
//    once none holds it, a collection frees the Book and its picture (WeakRefs).
// 5. CRASH2's shared polls across copies (REV-RENDERCUT-2Cc question 3), with the stub's settle model (on by default):
//    a space added to two panes: no call refused by Herdr's copy rule, no error, no "couldn't draw" note; the pane that
//    made the exec closes: the other's poll goes on at once, not 45 s on. And the views' own loops: the same.
// 6. comet.panes: a pane's record goes with its pane (its ✕, its tab or its space closing: pruned at any copy's start
//    or end and by the loop watch); across many docks and closes the table holds only live panes' records.
// 7. share2c-items.md item 4: one close record per space, judged the same by every copy (truth2c 9d's rule: the
//    first writes); toggleRow writes once per click with several views open; lateCaught trims only stores no live view
//    holds.
// 8-14: answers that no longer fit the Book, a cold picture from the Feed staged, misfits with several views, a cut close,
// wakes, the asker gone, a view joining a whole ask. ((SHARE-2Cd)) 15. A view closing mid-apply (the layout's copy
// ending, a pane's ✕, a cut close) leaves the others drawing; 16. a change log per view of a shared picture (no bulk
// layouts); 18. a switch leaves the Feed, the Book's series table kept; 17 (run last). a hot reload mid-apply: the new
// build's own Feeds. ((MERGE-2M2g)) 19. The layout and a docked pane of one space draw an alert's red, and its end, at the
// same picture (ALERT-2Cc's rule with the Feed's shared picture). ((CHECKS-2Cg)) 19 docks a pane late too; 22. the cap's
// move with the Feed, the moved pane's copy ended by Herdr's close of its pane (the stub's pane.close).
// Each section docks its panes as the app does: a comet.panes {pane, beside, point} record, the pane opened with props
// {dock}. SHARE2C_ONLY=n runs one section.
// ((SHARE-2Ce)) 20. A view that leaves the space (a switch and back, the mark cleared, the hidden path, mid-stage, Herdr
// closing it) lets its change logs of the space's shared pictures go; 21. the staged files rows read their own view's log
// while the views' stages interleave. (19 is MERGE-2M2g's, on mod-2c3.)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import v8 from "node:v8";
import vm from "node:vm";
import { world, S, loadMod, riftSpace, modFile, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

let passed = 0;
const refusedNow = () => S.copyRefused?.() ?? [];
const pass = what => {
  const r = S.refused();
  if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`);
  const c = refusedNow();
  if (c.length) assert.fail(`${c.length} call(s) refused by Herdr's copy rule (first: ${c[0].kind} of a ${c[0].view} of ${c[0].of} from ${c[0].by}), before "${what.slice(0, 80)}"`);
  passed++; console.log(`PASS: ${what}`);
};
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), main = mod.main, RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const FD = await import(modFile("feed")), CH = await import(modFile("changes"));
const ONLY = process.env.SHARE2C_ONLY ? Number(process.env.SHARE2C_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
v8.setFlagsFromString("--expose-gc");
const gc = vm.runInNewContext("gc");
const H = () => globalThis.__cometHost;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: o.count ?? 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: o.read ?? 0, written: o.written ?? 0, read_out: 0, written_out: 0, last30: o.last30 ?? Z30(), outside: o.outside ?? false };
}
const entry = (path, by, did, t, o = {}) => ({ path, did, last: t, score: 1, who: [[by, did, 1, t]], ...o });
const picture = (seq, at, procs, files, o = {}) => ({ comet: 1, kind: "picture", seq, at, space: { id: o.space ?? RIFT, name: o.name ?? "rift", folder: o.folder ?? FOLDER }, procs, files,
  outside: o.outside ?? [], alerts: o.alerts ?? [], unseen: o.unseen ?? 0, hidden_reads: 0, missed: 0 });
// (A series of a busy build: 300 files over 6 folders, read and written by two processes, new and gone files, an alert on a
// sensitive file, rows running out of their life between pictures.)
const K1 = "k@1", K2 = "c@2";
function series(n, t0) {
  const out = [];
  for (let s = 1; s <= n; s++) {
    const at = t0 + s * 700, files = [];
    for (let i = 0; i < 300; i++) {
      const by = i % 3 ? K1 : K2, t = at - ((i * 37 + s * 101) % 9000);
      files.push(entry(`src/m${i % 6}/f${i}.rs`, by, i % 5 ? "read" : "write", t));
    }
    if (s >= 3) files.push(entry(`src/new${s}.rs`, K1, "new", at - 20));
    if (s >= 4) files.push(entry(".env", K2, "read", at - 400, { sensitive: true }));
    const alerts = s >= 4 ? [{ path: ".env", proc: K2, at: at - 400, kind: "read" }] : [];
    out.push(picture(s, at, [proc(K1, "kiro", { agent: "kiro", started: t0 - 60_000, at: "src/m0/f1.rs" }), proc(K2, "cargo", { started: t0 - 30_000, at: "src/m1/f3.rs", running: s < n })],
      files, { alerts, unseen: alerts.length }));
  }
  return out;
}
// (Picture P again as SEQ, 700 ms on, its first N entries touched again: a changes answer, smaller than the whole.)
const again = (p, seq, n) => { const at = p.at + 700; return { ...p, seq, at, files: p.files.map((e, i) => i < n ? { ...e, last: at - 5 - i, who: [[e.who[0][0], e.who[0][1], 1, at - 5 - i]] } : e) }; };
// (Herdr's panes: the owner's terminal and N comet panes beside it in one tab; the records the dock wrote.)
const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
const panesOf = n => [TERM, ...Array.from({ length: n }, (_, i) => ({ pane: `p${50 + i}`, terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }))];
const recsOf = (n, point = RIFT) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`tok${i + 1}`, { pane: `p${50 + i}`, beside: "p1", point }]));
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" };
// A world: the layout (LAYOUT true) and N docked panes of the space, every root drawn at each frame (Herdr draws them all).
async function views(n, { layout = true, o = {} } = {}) {
  const w = await world({ spaces: [riftSpace(), ...(o.spaces ?? [])], pics: [], panes: o.panes ?? panesOf(n), focused: FOCUS, claim: false, size: o.size ?? [1800, 1100], opened: [RIFT, ...(o.opened ?? [])], history: o.history ?? 0,
    shared: { "comet.panes": { ...recsOf(n), ...(o.recs ?? {}) }, ...(o.shared ?? {}) }, props: layout ? {} : { dock: "tok1" } });
  // (Spaces with pictures of their own (the fake's bySpace), before any pane of theirs asks.)
  if (o.bySpace) w.core.bySpace = o.bySpace;
  const roots = [w.root], recs = w.h.shared.get("comet.panes") ?? {};
  // ((CHECKS-2Cg) Each pane's copy is in the pane its record names, so Herdr's close of that pane ends it (stub inPane).)
  if (!layout) S.inPane(w.root, recs.tok1?.pane);
  // (Each pane the world's size, as the world's own root (harness world: resize).)
  for (let i = layout ? 1 : 2; i <= n; i++) { const r = S.open(mod.main.default, { dock: `tok${i}` }, recs[`tok${i}`]?.pane), was = w.root; roots.push(r); w.root = r; await w.frame(); await w.resize(...(o.size ?? [1800, 1100])); w.root = was; }
  w.roots = roots;
  w.mons = () => roots.map(r => r.monitor);
  w.all = async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); for (const r of roots) if (!w.h.dead.has(r)) S.draw(r); await S.settle(); };
  await w.all(50);
  return w;
}
// What a view draws of its picture: its rows (their own fields), their places, the chips' counts and ⚠'s, both
// Inspectors' rows, the circles' hues, the safety step: every field renders read but the clock's receipt (got: when this
// view took it) and the cables' and ripples' times (from that receipt). As JSON, Maps and Sets as sorted lists.
const own = v => JSON.stringify(v, function (k, x) {
  if (typeof x === "function") return undefined;
  if (x instanceof Map) return [...x].sort((a, b) => String(a[0]) < String(b[0]) ? -1 : 1);
  if (x instanceof Set) return [...x].sort();
  return x;
});
const rowOwn = r => Object.fromEntries(Object.entries(r).filter(([k, v]) => typeof v !== "function" && k !== "cut").map(([k, v]) => k === "members" && Array.isArray(v) ? [k, [...v].sort()] : [k, v]));
const look = m => own({
  seq: m.seq, state: m.state, base: m.base, pic: m.pic?.seq, rows: (m.L?.rows ?? []).map(rowOwn), rowOf: m.L?.rowOf, root: m.L?.root?.key ?? null,
  counts: m.counts(), alerts: m.alertCount(), cables: (m.flow?.cables ?? []).map(c => [c.id, c.color, c.running, c.up, c.ends]),
  ripples: (m.flow?.ripples ?? []).map(r => [r.key, r.by, r.color, r.did]), hues: m.hues, D: m.describe(), F: m.filesDescribe(), safe: m.safe?.step ?? 0,
});
const diffOf = (a, b) => { const x = JSON.parse(a), y = JSON.parse(b); return Object.keys(y).filter(k => JSON.stringify(x[k]) !== JSON.stringify(y[k])); };
const nexts = w => w.h.execs.filter(r => r.args?.[0] === "next" && r.args?.[2] === RIFT);
// Plays SERIES in world W (pictures pushed at their times), waiting after each until every view drew it; LOOKS gets each
// view's look at each picture.
async function play(w, pics) {
  const looks = w.mons().map(() => []);
  w.took = w.mons().map(() => []);
  for (const p of pics) {
    w.core.push(p);
    const c0 = H().clock;
    for (let i = 0; i < 60 && !w.mons().every(m => m.pic?.seq === p.seq && !m.staging); i++) { await w.all(10); w.mons().forEach((m, j) => { if (m.pic?.seq === p.seq && w.took[j].length < looks[j].length + 1) w.took[j].push(H().clock - c0); }); }
    w.mons().forEach((m, i) => looks[i].push(look(m)));
  }
  return looks;
}

// ---- 1. The same picture in every view ---------------------------------------------------------------------------------
if (on(1)) {
  const t0 = () => H().clock;
  // (A lone layout and a lone pane of the same sizes, each its own world.)
  const lone = async layout => { const w = await views(layout ? 0 : 1, { layout }); const T = t0(); const l = await play(w, series(6, T)); noErrors(w); return { l: l[0], asks: nexts(w).length }; };
  const L1 = await lone(true), P1 = await lone(false);
  for (const n of [1, 2, 3]) {
    const w = await views(n), T = t0(), x0 = nexts(w).length;
    const looks = await play(w, series(6, T));
    noErrors(w);
    const ms = w.mons();
    looks.forEach((l, i) => {
      const ref = i === 0 ? L1.l : P1.l, what = i === 0 ? "the layout" : `pane ${i}`;
      for (let k = 0; k < ref.length; k++) if (l[k] !== ref[k]) { const d = diffOf(l[k], ref[k]); if (process.env.SHARE2C_DBG) for (const f of d) console.log(f, JSON.stringify(JSON.parse(l[k])[f]).slice(0, 600), "\n  vs", JSON.stringify(JSON.parse(ref[k])[f]).slice(0, 600)); assert.fail(`${n} pane(s): ${what} at picture ${k + 1} differs from a lone ${i === 0 ? "layout" : "pane"}'s in ${d}`); }
    });
    // (One Book for the space: every view's is the Feed's, its holders the views.)
    const F = main.feedsNow().get(RIFT);
    assert(F && ms.every(m => m.book === F.book && m.feed === F) && F.holders.size === n + 1, `(every view holds the space's one Feed and Book: ${F?.holders?.size} holders)`);
    // (The pictures are one object a seq for every view.)
    assert(ms.every(m => m.pic === ms[0].pic), "every view draws the same picture object");
    const asks = nexts(w).length - x0;
    assert(asks <= L1.asks + 2, `the views asked comet-core ${asks} times for the 6 pictures between them (a lone layout ${L1.asks}; one a view before SHARE-2C: ${(n + 1) * L1.asks} or so)`);
    // (Each view drew each picture within a frame or two of the first view that drew it: woken in its own copy, not by
    // its look at the Feed every FEED_POLL_MS.)
    const late = w.took.map(t => t.map((x, k) => x - Math.min(...w.took.map(u => u[k] ?? Infinity))));
    assert(late.every(t => t.every(x => x <= 30)), `every view drew each picture within 30 ms of the first (${JSON.stringify(late)}; by its look at the Feed alone: up to ${FD.FEED_POLL_MS})`);
    S.closeCopy(w.roots.at(-1)); await w.all(10);
  }
  // (And with the Feed off (a Book a view, as before), every view asks for itself: the check above can tell.)
  main.FEED_ON.on = false;
  { const w = await views(2), T = t0(), x0 = nexts(w).length; await play(w, series(6, T)); const asks = nexts(w).length - x0; main.FEED_ON.on = true;
    assert(asks >= 2 * L1.asks, `(with the Feed off, the three views asked ${asks} times: each for itself)`); }
  main.FEED_ON.on = true;
  pass("1: the layout and one, two and three docked panes of one space: at each of 6 pictures every view draws what a lone view of its form draws (rows, their places, counts, ⚠, cables, ripples, hues, both Inspectors' rows, the safety step), from one Feed: one Book, one picture object a seq, asked once between them");
}

// ---- 2. A pane of another space shares nothing ------------------------------------------------------------------------
if (on(2)) {
  const API = { id: "sp2", index: 2, name: "api", named: true, folder: "/Users/owner/work/api", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
  const w = await views(2, { o: { spaces: [API], opened: ["sp2"], recs: { tok2: { pane: "p51", beside: "p1", point: "sp2" } }, bySpace: { sp2: [] } } });
  const [lay, p1, p2] = w.mons();
  const T = H().clock;
  // (api's pictures its own (the fake's bySpace), rift's the rest.)
  w.core.pushTo("sp2", picture(1, T + 700, [proc("a@9", "node", { started: T - 5000, at: "x.js" })], [entry("x.js", "a@9", "read", T + 600)], { space: "sp2", name: "api", folder: API.folder }));
  w.core.push(series(1, T)[0]);
  for (let i = 0; i < 60 && !(lay.pic?.seq === 1 && p1.pic?.seq === 1 && p2.pic?.seq === 1); i++) await w.all(20);
  noErrors(w);
  assert(lay.space.id === RIFT && p1.space.id === RIFT && p2.space.id === "sp2", "(the layout and pane 1 show rift, pane 2 api)");
  assert(lay.feed === p1.feed && p2.feed && p2.feed !== lay.feed && p2.book !== lay.book, "pane 2's Feed and Book are its space's, not rift's");
  assert(p2.pic && p2.pic !== lay.pic && p2.pic.space.id === "sp2" && !p2.pic.files.some(e => lay.pic.files.includes(e)), `pane 2's picture shares no picture or entry object with rift's (${p2.pic?.space?.id} seq ${p2.pic?.seq}, ${p2.pic?.files?.length} files, ${p2.pic?.files?.filter(e => lay.pic.files.includes(e)).length} shared)`);
  const F1 = main.feedsNow().get(RIFT), F2 = main.feedsNow().get("sp2");
  assert(F1.holders.size === 2 && F2.holders.size === 1 && !F2.holders.has(lay) && !F1.holders.has(p2), `each space's Feed held by its own views alone (${F1.holders.size}, ${F2.holders.size})`);
  assert(![...F1.asks.values()].some(a => a.by === p2) && ![...F2.asks.values()].some(a => a.by !== p2), "and no ask of one space's is the other's");
  // (Whole Mac keeps a Book a view: macSeen writes its picture's processes as that view's stopped terminals say.)
  w.h.shared.set("comet.panes", { ...w.h.shared.get("comet.panes"), tok3: { pane: "p52", beside: "p1", point: "mac" } });
  w.h.panes = [...w.h.panes, { pane: "p52", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const vm2 = S.open(mod.main.default, { dock: "tok3" }), mm = vm2.monitor;
  w.roots.push(vm2);
  for (let i = 0; i < 30 && !mm.pic; i++) await w.all(20);
  assert(mm.space?.id === "mac" && mm.feed === null && mm.book && !main.feedsNow().has("mac") && mm.book !== lay.book, `a Whole Mac pane keeps a Book of its own, no Feed (space ${mm.space?.id}, feed ${mm.feed?.id ?? null}, Feeds ${[...main.feedsNow().keys()]})`);
  pass("2: a pane of another space shares nothing: its own Feed, Book, picture and entries, and asks of its own; Whole Mac keeps a Book a view");
}

// ---- 3. A hidden or slow view never delays a visible one --------------------------------------------------------------
if (on(3)) {
  // (The times each picture was drawn in the layout: a lone layout's, and the layout's with a pane on another tab (hidden)
  // and a pane whose every stage takes 400 ms of the clock's (slow: the stub's clock moved inside its stages).)
  const run = async mode => {
    const w = await views(mode ? 2 : 0);
    const ms = w.mons();
    if (mode) {
      // (Pane 1 off screen: its tab not the one shown.)
      w.h.panes = w.h.panes.map(p => p.pane === "p50" ? { ...p, tab: "tb9" } : p);
      // (Pane 2 slow: its stages hold the clock.)
      const m2 = ms[2], sr = m2.stageRun.bind(m2);
      m2.stageRun = (St, name, cx) => { H().clock += 400; return sr(St, name, cx); };
    }
    const T = H().clock, at = [];
    for (const p of series(5, T)) {
      w.core.push(p);
      const c0 = H().clock;
      let i = 0;
      for (; i < 80 && ms[0].pic?.seq !== p.seq; i++) await w.all(10);
      at.push(H().clock - c0);
      await w.all(300);
    }
    noErrors(w);
    return at;
  };
  const alone = await run(false), beside = await run(true);
  assert(beside.every((t, i) => t <= alone[i] + 20), `the layout's pictures drawn ${JSON.stringify(beside)} ms after their answers, a lone layout's ${JSON.stringify(alone)}`);
  pass("3: a pane on another tab and a pane whose stages are slow beside the layout: the layout draws each picture when a lone layout does");
}

// ---- 4. The Book goes with its last view ------------------------------------------------------------------------------
if (on(4)) {
  const w = await views(3), T = H().clock;
  await play(w, series(3, T));
  noErrors(w);
  let F = main.feedsNow().get(RIFT);
  const refs = { book: new WeakRef(F.book), pic: new WeakRef(F.pic), feed: new WeakRef(F) };
  // (Its Book's series table: one user for the four views (the one Book); earlier checks' views may hold it too.)
  const users = () => (CH.sharesNow?.() ?? []).filter(t => t[0] === F.book?.shared?.key || t[0] === tkey).reduce((a, t) => a + t[1], 0), tkey = F.book.shared?.key ?? null;
  const u0 = users();
  // (In a function of its own, so no local of the check's holds a closed copy past it.)
  const closeAll = async () => {
    const out = [F.holders.size], order = [...w.roots.slice(1).reverse(), w.roots[0]];
    while (order.length) { await S.closeCopy(order.shift()); await w.all(10); out.push(main.feedsNow().get(RIFT)?.holders?.size ?? 0); }
    return out;
  };
  const counts = await closeAll();
  assert.deepEqual(counts, [4, 3, 2, 1, 0], "the holders count drops at each close: 4, 3, 2, 1, then none (the Feed gone)");
  assert(!main.feedsNow().has(RIFT) && F.book === null && F.pic === null, "(the Feed let go with its last holder: its Book and picture dropped)");
  assert(tkey && u0 >= 1 && users() === u0 - 1, `its Book's series table left with it: one user fewer (${u0} -> ${users()}; the four views were one user)`);
  F = null;
  // (What the test and the stub keep of the closed copies let go (Herdr drops a closed copy's views), then collections: what
  // still holds the Book or its picture is comet's.)
  (() => {
    const h = w.h, dead = new Set([...w.roots, ...(h.dead ?? [])]);
    w.roots = null; w.mons = null; w.all = null; w.root = null;
    for (const o of [h, w.core]) for (const [k, v] of Object.entries(o)) {
      if (v instanceof Map) { for (const [a, b] of [...v]) if (dead.has(a) || dead.has(b?.view)) v.delete(a); }
      else if (v instanceof Set) { for (const a of [...v]) if (dead.has(a)) v.delete(a); }
      else if (Array.isArray(v) && k !== "spaces" && k !== "panes" && k !== "pictures") v.length = 0;
    }
    h.timers = []; h.keyboard = null; h.curView = null;
  })();
  for (let i = 0; i < 6; i++) { await new Promise(r => setImmediate(r)); gc(); }
  const left = Object.entries(refs).filter(([, r]) => r.deref() !== undefined).map(([k]) => k);
  assert.deepEqual(left, [], `once no view holds it, a collection frees the Feed, its Book and its picture (left: ${left})`);
  pass("4: panes closed one by one, then the layout: the space's Feed's holders 4, 3, 2, 1, 0; with the last, a collection frees its Book and its picture");
}

// ---- 5. Shared polls and loops across copies, the stub's settle model on --------------------------------------------
if (on(5)) {
  assert(S.SETTLE === true, "(the stub's settle model is on by default: a continuation runs in the scope of the copy whose call settled its promise)");
  // (REV-RENDERCUT-2Cc's probe, as a check: two docked panes both poll beta (History 300, beta added to both views); then the
  // pane that made the asks closes.)
  const scene = picture(1, H()?.clock ?? 0, [], []);
  void scene;
  const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
  const w = await world({ spaces: [riftSpace(), BETA], pics: [], props: { dock: "tok1" }, panes: panesOf(2), size: [1800, 1100], claim: false, focused: FOCUS, opened: [RIFT, "sp2"], history: 300,
    shared: { "comet.panes": recsOf(2) } });
  const v2 = S.open(mod.main.default, { dock: "tok2" }), m1 = w.monitor(), m2 = v2.monitor, roots = [w.root, v2];
  const frame = async ms => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); for (const v of roots) if (!w.h.dead.has(v)) S.draw(v); await S.settle(); };
  const T = H().clock;
  w.core.push(picture(1, T + 50, [proc("k@1", "kiro", { started: T - 60_000, at: "src/a.rs" })], [entry("src/a.rs", "k@1", "read", T)]));
  const picB = seq => picture(seq, T + seq * 100, [proc("9101@77", "kiro", { started: T - 5000, at: "src/f0.rs", terminal: "t9" })],
    Array.from({ length: 30 }, (_, k) => entry(`src/f${k}.rs`, "9101@77", "write", T + Math.min(seq, k) * 100)), { space: "sp2", name: "beta", folder: BETA.folder });
  w.core.bySpace = { sp2: [picB(1)] };
  for (let i = 0; i < 20 && !(m1.bg?.get("sp2")?.seq >= 1 && m2.bg?.get("sp2")?.seq >= 1); i++) await frame(60);
  S.call(w.root, "event", cx => m1.joinSpace("sp2", cx)); S.call(v2, "event", cx => m2.joinSpace("sp2", cx)); await frame(60);
  const r0 = refusedNow().length, e0 = w.h.errors.length, bx = () => w.h.execs.filter(r => r.args[0] === "next" && r.args[2] === "sp2").length, x0 = bx();
  const rounds = [], gaps = [];
  for (let k = 2; k <= 9; k++) {
    w.core.pushTo("sp2", picB(k));
    const b1 = () => m1.bg.get("sp2"), b2 = () => m2.bg.get("sp2"), c0 = H().clock, at = [null, null];
    for (let i = 0; i < 100 && !(b1().seq === k && b2().seq === k); i++) { await frame(10); if (at[0] === null && b1().seq === k) at[0] = H().clock - c0; if (at[1] === null && b2().seq === k) at[1] = H().clock - c0; }
    rounds.push(`${b1().seq}/${b2().seq}`);
    gaps.push(Math.abs((at[0] ?? 9e9) - (at[1] ?? 9e9)));
  }
  assert(gaps.every(g => g <= 40), `each of beta's pictures reached the second view within 40 ms of the first (${gaps}: woken in its own copy, not by its ${FD.FEED_POLL_MS} ms look)`);
  const refused = refusedNow().slice(r0), errs = w.h.errors.slice(e0);
  assert.deepEqual(rounds, ["2/2", "3/3", "4/4", "5/5", "6/6", "7/7", "8/8", "9/9"], `(both views took every picture of beta: ${rounds})`);
  assert(refused.length === 0 && errs.length === 0, `a space added to two panes: no call refused by the copy rule (${refused.length}: ${refused.slice(0, 2).map(r => `${r.kind} ${r.view} of ${r.of} by ${r.by}`)}), no error (${errs.length}: ${String(errs[0]?.message ?? "").slice(0, 80)})`);
  assert(![m1.note?.text, m2.note?.text].some(t => /couldn't draw the spaces together/.test(String(t ?? ""))), `no "couldn't draw the spaces together" note (${m1.note?.text} | ${m2.note?.text})`);
  assert(bx() - x0 <= 10, `(the panes asked for beta's 8 pictures ${bx() - x0} times between them)`);
  // (5b. A pane Herdr doesn't draw for a while (its render cut, a screen that's off): its waits on the other's asks go on
  // by its own timer, within a few looks at the poll, its loop's too.)
  const slow = [];
  for (const [skip, k] of [[v2, 10], [v2, 11], [w.root, 12], [w.root, 13]]) {
    w.core.pushTo("sp2", picB(k));
    let tt = 0;
    for (; tt < 5000 && !(m1.bg.get("sp2").seq === k && m2.bg.get("sp2").seq === k); tt += 20) { await S.settle(); await S.advance(20); await S.settle(); for (const v of roots) if (v !== skip && !w.h.dead.has(v)) S.draw(v); await S.settle(); }
    slow.push(tt);
  }
  assert(slow.every(t => t <= 400), `a pane not drawn: both views' polls of beta took each picture within ${JSON.stringify(slow)} ms (by their own timers)`);
  // (Their own space's loops the same: rift's pictures with one root not drawn.)
  const slowL = [];
  let rs = 1;
  for (const skip of [v2, w.root]) {
    for (let j = 0; j < 2; j++) {
      rs++;
      w.core.push(picture(rs, H().clock + 50, [proc("k@1", "kiro", { started: T - 60_000, at: "src/a.rs" })], [entry("src/a.rs", "k@1", "read", T), entry(`src/r${rs}.rs`, "k@1", "write", H().clock)]));
      let tt = 0;
      for (; tt < 5000 && !(m1.pic?.seq === rs && m2.pic?.seq === rs); tt += 20) { await S.settle(); await S.advance(20); await S.settle(); for (const v of roots) if (v !== skip && !w.h.dead.has(v)) S.draw(v); await S.settle(); }
      slowL.push(tt);
    }
  }
  assert(slowL.every(t => t <= 400), `and their own space's loops took each of rift's pictures within ${JSON.stringify(slowL)} ms`);
  // (The pane whose record made the last ask closes; beta's next picture reaches the other at once.)
  const lastBy = [...(main.pollsNow().get("sp2")?.asks?.values() ?? [])].map(a => a.by?.m).find(Boolean) ?? m1;
  const [goV, stay] = lastBy === m2 ? [v2, m1] : [w.root, m2];
  // (A cut ask (its exec settled, its reading never ended): the other view's loop watch leaves it; its own view's ends it.)
  { const P = main.pollsNow().get("sp2"), b1 = m1.bg.get("sp2"), cutA = { by: b1, done: false, settled: H().clock - 5000, waiters: new Set(), end(x) { this.done = true; } };
    P.asks.set("cut-1", cutA);
    S.call(v2, "event", cx => m2.loopCheck(cx));
    const byOther = cutA.done;
    S.call(w.root, "event", cx => m1.loopCheck(cx));
    P.asks.delete("cut-1");
    assert(!byOther && cutA.done, `a cut ask is ended by its own view's loop watch alone (by the other's: ${byOther}; by its own: ${cutA.done})`); }
  // (And pollsCut ends only the caller's own record's asks: its promise settled in its own copy.)
  { const P = main.pollsNow().get("sp2"), mine = { by: m1.bg.get("sp2"), done: false, settled: 0, end() { this.done = true; } }, theirs = { by: m2.bg.get("sp2"), done: false, settled: 0, end() { this.done = true; } };
    P.asks.set("x1", mine); P.asks.set("x2", theirs);
    const n = (await import(modFile("polls"))).pollsCut(P, 1000, 10 ** 13, m1.bg.get("sp2"));
    P.asks.delete("x1"); P.asks.delete("x2");
    assert(n === 1 && mine.done && !theirs.done, `pollsCut from one view's loop watch ends that view's own ask alone (${n}, ${mine.done}, ${theirs.done})`); }
  await S.closeCopy(goV);
  w.core.pushTo("sp2", picB(14));
  let t = 0;
  for (; t < 60_000 && stay.bg.get("sp2")?.seq !== 14; t += 10) await frame(10);
  assert(stay.bg.get("sp2")?.seq === 14 && t <= 40 && !(stay.stuckPolls > 0), `the pane that made the asks closed: the other's poll of beta goes on ${t} ms on (before: 46 s, its record replaced twice), stuckPolls ${stay.stuckPolls ?? 0}`);
  // (And its own loop: rift's next picture reaches it too.)
  rs++;
  w.core.push(picture(rs, H().clock + 50, [proc("k@1", "kiro", { started: T - 60_000, at: "src/b.rs" })], [entry("src/a.rs", "k@1", "read", T), entry("src/b.rs", "k@1", "write", H().clock)]));
  for (t = 0; t < 30_000 && stay.pic?.seq !== rs; t += 10) await frame(10);
  assert(stay.pic?.seq === rs && t <= 40, `and its own space's next picture ${t} ms on (its Feed's ask by the closed pane given up)`);
  assert.equal(refusedNow().length - r0, 0, "(nothing refused through the close)");
  noErrors(w);
  pass("5: with Herdr's settle model on: a space added to two docked panes, both take every picture with no call refused by the copy rule, no error and no \"couldn't draw\" note; the pane that made the asks closes and the other's poll and loop go on within 40 ms (woken by the close: 031f6248, 16 refused and 46 s)");
}

// ---- 6. comet.panes: a record goes with its pane ----------------------------------------------------------------------
if (on(6)) {
  const w = await views(1), H0 = w.h;
  const size = () => Object.keys(H0.shared.get("comet.panes") ?? {}).length;
  const sizes = [];
  let k = 1;
  for (let round = 0; round < 12; round++) {
    // (A dock: Herdr makes the pane, the dock writes its record, its copy opens with props {dock}.)
    const tok = `tokx${++k}`, pane = `p${100 + k}`;
    H0.panes = [...H0.panes, { pane, terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
    H0.shared.set("comet.panes", { ...(H0.shared.get("comet.panes") ?? {}), [tok]: { pane, beside: "p1", point: RIFT } });
    const v = S.open(mod.main.default, { dock: tok });
    w.roots.push(v);
    await w.all(100);
    // (Then it goes: its tab closed (Herdr drops the pane first, then closes its copy), or its space closed (Herdr closes the
    // copy, then drops the pane): in turns.)
    if (round % 2) { H0.panes = H0.panes.filter(p => p.pane !== pane); await S.closeCopy(v); }
    else { await S.closeCopy(v); H0.panes = H0.panes.filter(p => p.pane !== pane); }
    await w.all(LOOP_PRUNE_MS() + 100);
    sizes.push(size());
  }
  // (A record whose pane Herdr dropped after its copy closed: let go at once by the next copy that ends, and by the next
  // that starts.)
  for (const how of ["end", "start"]) {
    const pane = `p${200 + (++k)}`, tok = `tokz${k}`, stale = () => H0.shared.set("comet.panes", { ...(H0.shared.get("comet.panes") ?? {}), [tok]: { pane, beside: "p1", point: RIFT } });
    // (end: the record comes while a copy runs (a pane Herdr dropped meanwhile), the copy ends before its loop watch's next
    // prune; start: it's there as a copy starts.)
    if (how === "start") stale();
    const v = S.open(mod.main.default, { dock: "tok-none" });
    await w.all(50);
    if (how === "end") { stale(); await w.all(10); }
    const had = tok in (H0.shared.get("comet.panes") ?? {});
    if (how === "end") await S.closeCopy(v); else w.roots.push(v);
    await w.all(10);
    assert(how === "end" ? had : !had, `(${how}: the stale record ${had ? "there" : "gone"} before)`);
    assert(!(tok in (H0.shared.get("comet.panes") ?? {})), `a record whose pane Herdr no longer has is let go at once by a copy's ${how} (${JSON.stringify(Object.keys(H0.shared.get("comet.panes") ?? {}))})`);
  }
  // (An empty list from Herdr lets nothing go.)
  const was = H0.panes, rec0 = JSON.stringify(H0.shared.get("comet.panes"));
  H0.panes = [];
  await w.all(LOOP_PRUNE_MS() + 100);
  // (A copy with no record of its own starts and ends meanwhile: its own record's rule (a closing pane's record goes when
  // Herdr no longer lists its pane) has nothing to drop.)
  const v9 = S.open(mod.main.default, { dock: "tok-none" }); await w.all(50); await S.closeCopy(v9); await w.all(10);
  assert.equal(JSON.stringify(H0.shared.get("comet.panes")), rec0, "an empty list from Herdr lets no record go (the loop watch, a copy's start and end)");
  H0.panes = was;
  noErrors(w);
  assert(sizes.every(n => n === 1), `across 12 docks and closes comet.panes holds the live pane's record alone after each (sizes ${sizes}; before: one more a close whose pane Herdr still listed)`);
  assert(H0.shared.get("comet.panes")?.tok1?.pane === "p50", "(the live pane's own record kept)");
  pass("6: a docked pane's comet.panes record goes with its pane however it closes (its tab first or its copy first): across 12 docks and closes the table holds the live pane's alone");
}
function LOOP_PRUNE_MS() { return main.PANES_PRUNE_MS ?? 30_000; }

// ---- 7. share2c-items.md item 4 ----------------------------------------------------------------------------------------
if (on(7)) {
  const w = await views(2), T = H().clock;
  await play(w, series(2, T));
  noErrors(w);
  const [lay, p1, p2] = w.mons(), KEY = `comet.tree.open.${RIFT}`;
  // (a) A folder closed by hand in the layout: one write of the space's open record, its close record (tree.js
  // closeRecord), and every view lays the folder out closed.
  const row = ["src/m2", "src"].map(k => lay.L.row.get(k)).find(r => r?.open) ?? lay.L.rows.find(r => r.open === true);
  assert(row, `(a folder row open in the layout: ${lay.L.rows.slice(0, 8).map(r => `${r.key}:${r.open}`)})`);
  const w0 = (w.h.sharedWrites ?? []).length;
  S.call(w.root, "event", cx => lay.toggleRow(row, cx));
  await w.all(50);
  const writes = (w.h.sharedWrites ?? []).slice(w0).filter(([k]) => k === KEY);
  assert.equal(writes.length, 1, `toggleRow writes the space's open record once a click with three views open (${writes.length})`);
  const rec = w.h.shared.get(KEY)?.[row.key];
  assert(rec && typeof rec === "object", `(its close record: ${JSON.stringify(rec)?.slice(0, 80)})`);
  for (const m of [p1, p2]) m.relayout();
  await w.all(50);
  const shut = m => { const r = m.L?.row?.get(row.key); return r ? r.open === false : null; };
  assert.deepEqual([shut(lay), shut(p1), shut(p2)], [true, true, true], "every view lays the folder out closed by the one record");
  // (b) A touch inside it by a program not in its record: every copy judges it the same (truth2c 9d: the first writes).
  const w1 = (w.h.sharedWrites ?? []).length, at = H().clock + 50;
  const s2 = series(3, T)[2];
  s2.procs.push(proc("z@9", "vim", { started: at - 100, at: `${row.key}/zz.rs` }));
  s2.files.push(entry(`${row.key}/zz.rs`, "z@9", "write", at - 50));
  s2.at = at; s2.seq = 3;
  await play(w, [s2]);
  noErrors(w);
  const after = w.h.shared.get(KEY) ?? {}, reopens = (w.h.sharedWrites ?? []).slice(w1).filter(([k]) => k === KEY);
  const opens = [lay, p1, p2].map(m => m.L?.row?.get(row.key)?.open ?? null);
  assert(opens.every(o => o === opens[0]) && reopens.length <= 1, `a later touch inside it judged the same by every copy (open ${JSON.stringify(opens)}, the record now ${JSON.stringify(after[row.key] ?? null)?.slice(0, 60)}, ${reopens.length} write(s))`);
  // (c) lateCaught lets go of a rested store's pairs only when no live view holds it: rift's store (held by the three
  // views' one Book) keeps its seen through an answer past it; a store no view holds lets go.
  const L = lay.book.late;
  const rested = CH.lateStore();
  for (let i = 0; i < CH.LEFT_MOST + 50; i++) rested.seen.set(`x${i}\u0000${1000 + i}`, 1000 + i);
  rested.newest = 1000 + CH.LEFT_MOST + 49; rested.free = 1100;
  const LATES = globalThis["comet.lates"];
  LATES.set("sp-rested", rested);
  const held0 = L.seen.size; L.free = 0;
  main.lateCaught({ behind_ms: 1, at: 10 ** 13 });
  assert(rested.seen.size < CH.LEFT_MOST + 50 && L.seen.size === held0, `lateCaught trims the store no live view holds (${rested.seen.size}) and not the one the views' shared Book holds (${L.seen.size} of ${held0})`);
  LATES.delete("sp-rested");
  pass("7: item 4: a folder closed by hand with three views open: one write of its close record, every view lays it out closed, a later touch inside it judged the same by every copy; lateCaught trims only stores no live view holds (the views' shared Book's kept)");
}

// ---- 8. Answers that no longer fit the space's Book ---------------------------------------------------------------------
if (on(8)) {
  // (The layout and a pane asking apart: the pane's engine refused --lag-drawn (noLagDrawn), so their asks' words differ
  // and each asks for itself; the first answer moves the Book on, the second is dropped: no misfit, no whole picture.)
  const w = await views(1), [lay, pane] = w.mons(), T = H().clock;
  await play(w, series(1, T));
  pane.noLagDrawn = true; pane.noLagDrawnRun = pane.run;
  // (Picture 2 first: the asks out before the switch end with it; from then the two ask apart.)
  await play(w, series(2, T).slice(1, 2));
  const n0 = nexts(w).length, mis = () => (lay.changesN.misfit ?? 0) + (pane.changesN.misfit ?? 0);
  await w.all(50);
  await play(w, series(3, T).slice(2, 3));
  const wholes = () => nexts(w).slice(n0).filter(r => !r.args.includes("--after")).length;
  if (process.env.SHARE2C_DBG) console.log(JSON.stringify({ execs: nexts(w).slice(n0).map(r => `${r.view?.id}:${r.args.slice(3).join(" ")}`), drops: [lay.feedDrops, pane.feedDrops], takes: [lay.feedTakes, pane.feedTakes], joins: [lay.feedJoins, pane.feedJoins], ch: [lay.changesN, pane.changesN], all: nexts(w).slice(-6).map(r => `${r.view?.id}:${r.args.slice(3).join(" ")}`) }));
  assert(lay.pic.seq === 3 && pane.pic.seq === 3 && mis() === 0 && wholes() === 0 && (lay.feedDrops ?? 0) + (pane.feedDrops ?? 0) >= 1,
    `(a) two asks apart, both answered: one applied, the other dropped (drops ${(lay.feedDrops ?? 0) + (pane.feedDrops ?? 0)}), no misfit (${mis()}), no whole picture asked (${wholes()})`);
  // (a2) The same with a changes answer: the second, changes after the picture the first moved the Book past, dropped.
  const P3a = series(3, T).slice(2, 3)[0], d1 = (lay.feedDrops ?? 0) + (pane.feedDrops ?? 0);
  await play(w, [again(P3a, 4, 40)]);
  assert(lay.pic.seq === 4 && pane.pic.seq === 4 && mis() === 0 && wholes() === 0 && (lay.feedDrops ?? 0) + (pane.feedDrops ?? 0) > d1,
    `(a2) two asks apart answered with changes: the second dropped (${(lay.feedDrops ?? 0) + (pane.feedDrops ?? 0) - d1}), no misfit (${mis()}), no whole picture (${wholes()})`);
  // (b) The first answer's apply in slices (each slice one step, as on a slow engine): the second comes while it goes on,
  // waits for its picture (busy), and takes it.
  const B = lay.book, aj = B.applyJob.bind(B);
  B.applyJob = (a, key) => { const j = aj(a, key), r0 = j.run.bind(j); j.run = ms => r0(ms === Infinity ? ms : 0); return j; };
  const d0 = (lay.feedDrops ?? 0) + (pane.feedDrops ?? 0), b0 = (lay.feedBusies ?? 0) + (pane.feedBusies ?? 0);
  // (Picture 3 with 200 of its entries touched again: a changes answer (smaller than the whole), applied in many slices.)
  const p3 = again(again(P3a, 4, 40), 5, 200);
  const c0 = lay.changesN.changes + pane.changesN.changes;
  await play(w, [p3]);
  assert(lay.changesN.changes + pane.changesN.changes > c0, `(picture 5 came as changes: ${JSON.stringify([lay.changesN, pane.changesN])})`);
  assert(lay.pic.seq === 5 && pane.pic.seq === 5 && mis() === 0 && wholes() === 0 && (lay.feedBusies ?? 0) + (pane.feedBusies ?? 0) > b0,
    `(b) the second answer came while the first was applied in slices: it waited for that picture (drops ${(lay.feedDrops ?? 0) + (pane.feedDrops ?? 0) - d0}), no misfit (${mis()}), no whole picture (${wholes()})`);
  // (c) The pane's loop started again while the layout's apply goes on: the layout's apply is the layout's, let go by no other view.
  let slicing = null;
  B.applyJob = (a, key) => { const j = aj(a, key), r0 = j.run.bind(j); j.run = ms => { const r = r0(ms === Infinity ? ms : 0); if (r === undefined && j.by === lay && slicing === null) { slicing = j; S.call(w.roots[1], "event", cx => pane.loopAgain(cx)); } return r; }; return j; };
  pane.noLagDrawn = false;
  const p4 = again(p3, 6, 150);
  await play(w, [p4]);
  assert(slicing && lay.pic.seq === 6 && pane.pic.seq === 6 && mis() === 0, `(c) another view's loop started again mid-apply: the apply went on (${Boolean(slicing)}, seq ${lay.pic.seq}/${pane.pic.seq}), no misfit (${mis()})`);
  // ((SHARE-2Cb) (d) The pane's loop cut off (cutOff: its loop's job marked cut, Herdr's cut seen) while the layout's apply
  // goes on: the Book is let go only by the view whose apply it is, so the apply goes on, is published and taken by the
  // pane; no misfit, no whole picture asked (main.js cutOff; planted bug SH-37: the Book let go all the same, the layout's
  // apply answered null and a whole picture asked).)
  let cutDuring = null;
  const cm = pane.cutMark.bind(pane), cuts0 = pane.cuts ?? 0;
  B.applyJob = (a, key) => { const j = aj(a, key), r0 = j.run.bind(j); j.run = ms => { const r = r0(ms === Infinity ? ms : 0); if (r === undefined && j.by === lay && cutDuring === null) { cutDuring = j; pane.cutMark = () => ({ ...cm(), loop: true }); S.call(w.roots[1], "event", cx => { try { pane.cutOff(cx); } finally { pane.cutMark = cm; } }); } return r; }; return j; };
  const p5 = again(p4, 7, 150);
  await play(w, [p5]);
  assert(cutDuring && (pane.cuts ?? 0) > cuts0 && lay.pic.seq === 7 && pane.pic.seq === 7 && mis() === 0 && wholes() === 0,
    `(d) another view's loop cut off mid-apply: the apply went on and was taken (cut ${Boolean(cutDuring)}, the pane's cuts ${(pane.cuts ?? 0) - cuts0}, seq ${lay.pic.seq}/${pane.pic.seq}), no misfit (${mis()}), no whole picture asked (${wholes()})`);
  B.applyJob = aj;
  noErrors(w);
  pass("8: answers that no longer fit the space's Book: two asks apart, the second answer dropped (no misfit, no whole picture); one that comes while another view's apply goes on in slices waits for that picture; another view's loop started again mid-apply doesn't let the apply go, nor does another view's loop cut off mid-apply");
}

// ---- 9. A space's first big picture taken from the Feed is staged -----------------------------------------------------
if (on(9)) {
  // (The pane's record and Herdr's pane there from the start, its copy opened later: a dock.)
  const w = await views(0, { o: { recs: recsOf(1), panes: panesOf(1) } }), lay = w.monitor(), T = H().clock;
  const big = picture(1, T + 50, [proc(K1, "kiro", { started: T - 60_000, at: "src/m0/f1.rs" })], Array.from({ length: 1300 }, (_, i) => entry(`src/m${i % 9}/f${i}.rs`, K1, "read", T - (i % 900))));
  w.core.push(big);
  for (let i = 0; i < 80 && lay.pic?.seq !== 1; i++) await w.all(10);
  assert.equal(lay.pic?.seq, 1, "(the layout drew the big picture)");
  // (A pane docked beside it: its first picture the Feed's, laid out cold.)
  const v = S.open(mod.main.default, { dock: "tok1" }), pm = v.monitor;
  let halves = 0, inOne = 0;
  const th = pm.treeHalf.bind(pm), tk = pm.take.bind(pm);
  pm.treeHalf = (...a) => { halves++; return th(...a); };
  pm.take = (...a) => { inOne++; return tk(...a); };
  w.roots.push(v);
  for (let i = 0; i < 120 && pm.pic?.seq !== 1; i++) await w.all(10);
  const COLD = (await import(modFile("stage"))).COLD_TREE_PARTS ?? 4;
  assert(pm.pic?.seq === 1 && (pm.feedTakes ?? 0) >= 1 && inOne === 0 && halves === COLD - 1, `a pane docked beside the layout takes the space's first big picture from the Feed in stages, its cold tree over ${COLD} turns (from the Feed: ${pm.feedTakes ?? 0}, taken in one turn: ${inOne}, parts before the whole: ${halves})`);
  noErrors(w);
  pass("9: a pane docked beside the layout takes the space's first big picture from the Feed in stages, as its asker did (its cold tree over four turns), not in one turn");
}

// ---- 10. A misfit and an ask at once with several views ---------------------------------------------------------------
if (on(10)) {
  const w = await views(2), ms = w.mons(), T = H().clock, two = series(2, T);
  await play(w, two);
  // (a) One changes answer that doesn't check out (its digest wrong): the Book let go once, and one whole picture asked
  // between the three views.
  const n0 = nexts(w).length, mis0 = ms.reduce((a, m) => a + (m.changesN.misfit ?? 0), 0);
  w.core.changesBad = true;
  w.core.push(again(two[1], 3, 60));
  for (let i = 0; i < 60 && ms.reduce((a, m) => a + (m.changesN.misfit ?? 0), 0) === mis0; i++) await w.all(10);
  w.core.changesBad = false;
  for (let i = 0; i < 80 && !ms.every(m => m.pic?.seq === 3); i++) await w.all(10);
  const mis = ms.reduce((a, m) => a + (m.changesN.misfit ?? 0), 0) - mis0, wholes = nexts(w).slice(n0).filter(r => !r.args.includes("--after")).length;
  assert(ms.every(m => m.pic?.seq === 3) && mis === 1 && wholes === 1, `a changes answer that didn't check out: one misfit (${mis}) and one whole picture asked between the three views (${wholes}), every view drew it`);
  // (b) A view that asks at once (askNow: --wait 0) doesn't wait on another view's ask that waits 20 s.
  await w.all(400);
  const k0 = w.h.execs.length;
  S.call(w.roots[2], "event", () => ms[2].askNow());
  await w.all(10);
  const at0 = w.h.execs.slice(k0).filter(r => r.args[0] === "next" && r.args[r.args.indexOf("--wait") + 1] === "0");
  assert(at0.length >= 1, `a view asking at once asks itself (--wait 0), not waiting on the others' 20 s ask (${at0.length})`);
  noErrors(w);
  pass("10: with three views a changes answer that doesn't check out lets the Book go once and one whole picture is asked between them; a view asking at once (--wait 0) asks itself, never waiting on another's 20 s ask");
}

// ---- 11. A view whose close Herdr cut before it left the Feed ----------------------------------------------------------
if (on(11)) {
  // (Its ask in flight stays in the Feed (feedLeave never ran): no other view waits on it; they ask themselves.)
  const w = await views(1), [lay, pane] = w.mons(), T = H().clock;
  await play(w, series(1, T));
  await w.all(50);
  const F = lay.feed, A = [...F.asks.values()].find(a => !a.done);
  assert(A, "(an ask in flight)");
  const asker = A.by, other = asker === lay ? pane : lay;
  // (The asker closed as a cut close leaves it: closed, its execs dropped by Herdr, nothing of close() after the mark.)
  asker.closed = true;
  const copy = w.h.viewCopy.get(asker === lay ? w.roots[0] : w.roots[1]);
  if (copy) w.h.deadCopies.add(copy);
  const k0 = nexts(w).length;
  w.core.push(series(2, T)[1]);
  let t = 0;
  for (; t < 3000 && other.pic?.seq !== 2; t += 10) await w.all(10);
  assert(other.pic?.seq === 2 && t <= 300 && nexts(w).slice(k0).some(r => r.view === w.h.viewCopy.get(other === lay ? w.roots[0] : w.roots[1])), `the other view asked for itself and drew the next picture ${t} ms on (not waiting on the closed view's ask)`);
  // (Put back, so the next world's close of this one's root runs as Herdr's would: a copy whose execs never settle
  // would hang it.)
  asker.closed = false;
  if (copy) w.h.deadCopies.delete(copy);
  pass("11: a view whose close was cut before it left the Feed: its ask in flight is waited on by no other view, which asks itself and draws the next picture at once");
}

// ---- 12. A wake from another copy wakes only a wait on the Feed ------------------------------------------------------
if (on(12)) {
  // (A pane sleeping out its pace after a picture that cost work (30 ms, its pace 200 ms): a wake
  // for its background polls (a poll answer woke its root) doesn't end that sleep: it asks when its pace ends.)
  const w = await views(1), [lay, pane] = w.mons(), T = H().clock;
  for (const m of [lay, pane]) { const sc = m.stageCommit.bind(m); m.stageCommit = (St, cx) => { const r = sc(St, cx); m.workWas = 30; return r; }; }
  await play(w, series(1, T));
  w.core.push(series(2, T)[1]);
  for (let i = 0; i < 300 && !(pane.pic?.seq === 2 && pane.paceOn && pane.paceLeft() > 40); i++) await w.all(1);
  assert(pane.pic?.seq === 2 && pane.paceOn && pane.paceLeft() > 40, `(the pane in its pace's sleep: ${pane.paceOn}, ${pane.paceLeft()} ms left)`);
  const paneCopy = w.h.viewCopy.get(w.roots[1]), k0 = w.h.execs.length, left = pane.paceLeft();
  pane.feedWake();
  await w.all(10); await w.all(10);
  const early = w.h.execs.slice(k0).filter(r => r.args[0] === "next" && r.view === paneCopy);
  assert(early.length === 0 && pane.feedWoken === false, `a wake marked while the pane slept out its pace (${left} ms left) ended no sleep (${early.length} asks within 20 ms; the mark taken: ${pane.feedWoken === false})`);
  noErrors(w);
  pass("12: a wake from another copy wakes only a wait on the Feed: a pane sleeping out its pace isn't woken by it");
}

// ---- 13. The Feed's asker gone or failed while another view waits on its ask -------------------------------------------
if (on(13)) {
  const execsAt = new Map();
  const askerOf = w => { const F = w.mons()[0].feed; return [...F.asks.values()].find(a => !a.done && a.waiters.size) ?? null; };
  const setup = async () => {
    const w = await views(1), T = H().clock;
    const ex = w.core.exec.bind(w.core);
    w.core.exec = (args, opts, rec) => { if (args[0] === "next") execsAt.set(rec, H().clock); return ex(args, opts, rec); };
    await play(w, series(1, T));
    for (let i = 0; i < 60 && !askerOf(w); i++) await w.all(10);
    const A = askerOf(w);
    assert(A, "(an ask in flight with a view waiting on it)");
    return { w, T, A, asker: A.by, other: [...A.waiters][0] };
  };
  // (a) The asker closes: the view that waited on its ask asks itself at once (woken by the close), and draws the next picture.
  {
    const { w, T, asker, other } = await setup();
    const rootOf = m => w.roots[w.mons().indexOf(m)];
    await S.closeCopy(rootOf(asker));
    w.core.push(series(2, T)[1]);
    let t = 0;
    for (; t < 3000 && other.pic?.seq !== 2; t += 10) await w.all(10);
    assert(other.pic?.seq === 2 && t <= 40, `(a) the asker closed: the view waiting on its ask drew the next picture ${t} ms on (woken by the close, not by its ${FD.FEED_POLL_MS} ms look)`);
    noErrors(w);
  }
  // (b) The asker's ask ends in an error: the view waiting on it asks itself at once.
  {
    const { w, asker, other } = await setup();
    const otherCopy = w.h.viewCopy.get(w.roots[w.mons().indexOf(other)]);
    // (The ask in flight given up by its own view (woken: askNow), its next one answered with an error 300 ms on.)
    w.core.errors.next = { code: "io", message: "the disk is busy", delay: 300 };
    S.call(w.roots[w.mons().indexOf(asker)], "event", () => asker.askNow());
    let errAt = null;
    for (let t = 0; t < 1500 && errAt === null; t += 10) { await w.all(10); if (asker.problem || asker.lag) errAt = H().clock; }
    delete w.core.errors.next;
    const mine = [...w.h.execs].filter(r => r.args[0] === "next" && r.view === otherCopy && execsAt.get(r) >= (errAt ?? Infinity) - 10).map(r => execsAt.get(r) - errAt);
    for (let t = 0; t < 200; t += 10) await w.all(10);
    const after = [...w.h.execs].filter(r => r.args[0] === "next" && r.view === otherCopy && execsAt.get(r) >= (errAt ?? Infinity) - 10).map(r => execsAt.get(r) - errAt);
    assert(errAt !== null && after.length >= 1 && after[0] <= 40, `(b) the asker's ask ended in an error: the view waiting on it asked itself ${after[0]} ms on (${JSON.stringify(after)}; given up and woken, not by its look or the asker's next ask: ${mine.length})`);
    noErrors(w);
  }
  pass("13: the Feed's asker closes, or its ask ends in an error, while another view waits on that ask: the other is woken in its own copy at once and asks for itself");
}

// ---- 14. A view that joins leaves the space's whole ask as it stands ---------------------------------------------------
if (on(14)) {
  // ((SHARE-2Cb) The space's Book let go (as a misfit or a cut does: the Feed's next ask a whole picture), then a pane docked:
  // the whole ask is the Feed's, every view's, and the view that joins leaves it as it stands (main.js Monitor's
  // constructor: `if (!this.feed) this.changesWhole = false`). Planted bug SH-24, a new view resetting it: the next ask
  // named a picture the Book no longer holds (changes against nothing: a misfit, then the whole picture asked).)
  const w = await views(1, { o: { panes: panesOf(2), recs: recsOf(2) } }), [lay, pane] = w.mons(), T = H().clock;
  await play(w, series(2, T));
  const F = lay.feed;
  assert(F && pane.feed === F && F.book?.holds && lay.changesWay() === "changes", `(the space's Book holds picture 2, asked as changes: ${lay.changesWay()})`);
  const n0 = nexts(w).length, mis = ms => ms.reduce((s, m) => s + (m.changesN.misfit ?? 0), 0), mis0 = mis([lay, pane]);
  lay.book.clear("a check's misfit"); lay.changesWhole = true;
  const r = S.open(mod.main.default, { dock: "tok2" }), m3 = r.monitor;
  assert(m3 && m3.feed === F, "(the new pane holds the space's Feed)");
  const ways = [lay, pane, m3].map(m => m.changesWay());
  assert(F.whole === true && ways.every(x => x === "whole"), `a view that joins leaves the Feed's whole ask as it stands (whole ${F.whole}; ${ways.join(", ")})`);
  w.roots.push(r);
  { const was = w.root; w.root = r; await w.frame(); await w.resize(1800, 1100); w.root = was; }
  await play(w, series(3, T).slice(2, 3));
  const asked = nexts(w).slice(n0);
  assert(asked.length >= 1 && !asked[0].args.includes("--after") && [lay, pane, m3].every(m => m.pic?.seq === 3) && mis([lay, pane, m3]) === mis0,
    `then the space's next ask is the whole picture (${asked[0] ? asked[0].args.slice(3).join(" ") : "none"}), every view draws picture 3 (${[lay, pane, m3].map(m => m.pic?.seq)}), no misfit (${mis([lay, pane, m3]) - mis0})`);
  noErrors(w);
  pass("14: a view docked while the space's Book was let go leaves the space's whole ask as it stands: the next ask is the whole picture, no misfit");
}

// ---- 15. A view that closes while its apply of the space's Book goes on in slices ---------------------------------------
// ((SHARE-2Cd, REV-SHARE-2C issue 1) The apply is its asker's (job.by), and Herdr never resumes a closed copy's slice. Its
// close() lets it go (main.js: the Book cleared, the Feed's next picture whole, the views waiting woken), and a close Herdr
// cut before that line (closed set, nothing after) is never waited on (feedFits). d310bea0: the other view kept its old
// picture while pictures came, every answer "busy", asked again every 0.5 s for good.)
// Holds the next apply of Book B (by view ONLY when given) mid-way (each slice does nothing) from its first slice on: st.job,
// st.owner.
const holdApply = (B, only = null) => {
  const aj = B.applyJob.bind(B), st = { job: null, owner: null };
  B.applyJob = (a, key) => { const j = aj(a, key), r0 = j.run.bind(j); j.run = ms => { if (ms !== Infinity && st.job === null && j.by && (only === null || j.by === only)) { st.job = j; st.owner = j.by; } if (st.job === j && ms !== Infinity) return undefined; return r0(ms === Infinity ? ms : 0); }; return j; };
  st.undo = () => { B.applyJob = aj; };
  return st;
};
// A copy gone as Herdr's cut close or a hot reload leaves it: no close() (or none past its first line, CLOSED), its execs
// and timers dropped.
const dropCopy = (w, root, closed) => {
  const h = w.h, copy = h.viewCopy.get(root);
  if (closed) root.monitor.closed = true;
  for (const [v, c] of h.viewCopy) if (c === copy) h.dead.add(v);
  h.dead.add(root);
  if (copy) h.deadCopies.add(copy);
  h.timers = h.timers.filter(t => !h.dead.has(t.view) && !h.deadCopies.has(t.copy));
  for (const x of h.core?.waiting ?? []) if (h.dead.has(x.view) || h.deadCopies.has(x.view)) x.drop = true;
  return copy;
};
// World W's views play SERIES (from 9 pictures: 1-3, then 4 as changes held mid-apply), the apply's owner then gone by GO
// (its root, W): the others' pictures, busy waits and asks while pictures 5-9 come, a second apart.
async function closedMidApply(w, go) {
  const T = H().clock, s = series(9, T);
  await play(w, s.slice(0, 3));
  const B = w.mons()[0].book, st = holdApply(B);
  w.core.push(again(s[2], 4, 200));
  for (let i = 0; i < 40 && st.job === null; i++) await w.all(10);
  assert(st.job, "(the apply of picture 4 held mid-way)");
  const at = w.mons().indexOf(st.owner), root = w.roots[at], others = w.mons().filter(m => m !== st.owner), rest = w.roots.filter(r => r !== root);
  const b0 = others.map(m => m.feedBusies ?? 0), mis0 = others.map(m => m.changesN.misfit ?? 0);
  await go(root, w);
  const held = B.job === st.job;
  st.undo();
  w.roots = rest;
  const n0 = nexts(w).length;
  // (As changes of picture 3, each of the one before: a Book let go without its whole ask would name picture 3 and misfit.)
  let p = s[2];
  for (let q = 5; q <= 9; q++) { w.core.push(p = again(p, q, 30)); for (let i = 0; i < 100; i++) await w.all(10); }
  return { owner: at === 0 && w.layoutFirst ? "the layout" : `view ${at}`, others, seqs: others.map(m => m.pic?.seq), busies: others.map((m, i) => (m.feedBusies ?? 0) - b0[i]),
    misfits: others.map((m, i) => (m.changesN.misfit ?? 0) - mis0[i]), asks: nexts(w).length - n0, held, job: B.job === st.job ? "still the gone view's" : B.job ? "another" : "none" };
}
if (on(15)) {
  const say = r => `${r.owner}'s apply held: ${r.held ? "kept" : "let go"} at the close; the others drew seq ${r.seqs.join("/")} (pushed up to 9), busy waits ${r.busies.join("/")}, misfits ${r.misfits.join("/")}, ${r.asks} asks in 5 s; the Book's job: ${r.job}`;
  // (a) The layout's copy ends (the owner's switch to RAM's layout: close() with its 250 ms, then nothing of it runs).
  {
    main.forgetFeeds?.();
    const w = await views(1); w.layoutFirst = true;
    const r = await closedMidApply(w, root => S.closeCopy(root));
    assert(r.owner === "the layout" && !r.held && r.seqs.every(q => q === 9) && r.busies.every(n => n <= 1) && r.misfits.every(n => n === 0) && r.job !== "still the gone view's" && r.asks <= 10, `(a) the layout's copy ended mid-apply: ${say(r)}`);
    noErrors(w);
  }
  // (b) A pane's ✕ while its apply goes on (two panes, the first the asker).
  {
    main.forgetFeeds?.();
    const w = await views(2, { layout: false });
    const r = await closedMidApply(w, root => S.closeCopy(root));
    assert(!r.held && r.seqs.every(q => q === 9) && r.busies.every(n => n <= 1) && r.misfits.every(n => n === 0) && r.job !== "still the gone view's" && r.asks <= 10, `(b) a pane closed by its ✕ mid-apply: ${say(r)}`);
    noErrors(w);
  }
  // (c) A close Herdr cut before it let the apply go (closed, its first line; nothing after it: share2c 11's case): the
  // job stays on the Book, waited on by no view; the next answer misfits once and a whole picture is asked.
  {
    main.forgetFeeds?.();
    const w = await views(1); w.layoutFirst = true;
    let gone = null, copy = null;
    const r = await closedMidApply(w, root => { gone = root.monitor; copy = dropCopy(w, root, true); });
    assert(r.seqs.every(q => q === 9) && r.busies.every(n => n <= 1) && r.misfits.every(n => n <= 1) && r.asks <= 10, `(c) a close cut before it let its apply go: ${say(r)}`);
    noErrors(w);
    // (Put back, so the next world's close of this one's roots runs as Herdr's would.)
    gone.closed = false; w.h.deadCopies.delete(copy);
  }
  // (d) The pane asking apart (its engine refused --lag-drawn: other words, as in 8) has its own answer while the layout's
  // apply goes on, so it waits (busy) for that apply's picture: the layout's close wakes it in its own copy, and it asks
  // at once, not at its wait's next 100 ms look.
  {
    main.forgetFeeds?.();
    const w = await views(1), [lay, pane] = w.mons(), T = H().clock, s = series(9, T), paneCopy = w.h.viewCopy.get(w.roots[1]);
    await play(w, s.slice(0, 2));
    pane.noLagDrawn = true; pane.noLagDrawnRun = pane.run;
    await play(w, s.slice(2, 3));
    await w.all(50);
    const B = lay.book, st = holdApply(B);
    w.core.push(again(s[2], 4, 200));
    for (let i = 0; i < 60 && !(st.job && st.owner === lay && pane.feedWaits && pane.book?.job === st.job); i++) await w.all(10);
    const busy = Boolean(st.job && st.owner === lay && pane.feedWaits);
    const k0 = nexts(w).filter(r => r.view === paneCopy).length;
    await S.closeCopy(w.roots[0]);
    st.undo();
    let t = 0;
    for (; t < 1000 && nexts(w).filter(r => r.view === paneCopy).length === k0; t += 5) { await S.settle(); await S.advance(5); await S.settle(); if (!w.h.dead.has(w.roots[1])) S.draw(w.roots[1]); }
    for (const p of s.slice(4, 6)) { w.core.push(p); for (let i = 0; i < 100; i++) await w.all(10); }
    assert(busy && t <= 40 && pane.pic?.seq === 6, `(d) a pane waiting (busy) on the layout's apply when the layout closed asked ${t} ms on (woken by the close, not its ${FD.FEED_POLL_MS} ms look; busy at the close: ${busy}), then drew seq ${pane.pic?.seq} (pushed up to 6)`);
    noErrors(w);
  }
  pass("15: a view that closes while its apply of the space's Book goes on in slices (the layout's copy ending, a pane's ✕, a close Herdr cut before it let the apply go) leaves the others drawing every picture after it, not frozen on \"busy\"; one waiting on that apply is woken by the close");
}

// ---- 16. A change log per view of a shared picture ----------------------------------------------------------------------
// ((SHARE-2Cd, REV-SHARE-2C issue 2) treevis.js keeps each picture's change log by visible-set index: with one picture
// shared by the layout and a pane, each view's tree index and files rows follow its own log, so their later layouts of a
// picture (keepFading's 1 s relayouts while rows fade) don't go over every entry. d310bea0 kept one log a picture, the last
// view's: the layout's later layouts went the bulk way (19 of 50 in the review's probe).)
if (on(16)) {
  const TR = await import(modFile("tree")), FI = await import(modFile("files")), TB = await import(modFile("tabs")), HI = await import(modFile("history")), TV = await import(modFile("treevis"));
  const runs = {};
  for (const share of [true, false]) {
    main.FEED_ON.on = share;
    main.forgetFeeds?.();
    const w = await views(1, { o: { history: 300 } }), T = H().clock, s = series(14, T);
    // (Warmed on the first 4 pictures, counted over the next 10, each followed by 1.5 s of relayouts while rows fade.)
    await play(w, s.slice(0, 4));
    const t0 = { ...TR.TREE_LOGS }, f0 = { ...FI.FILES_LOGS }, c0 = { ...TB.COUNTS_LOGS }, h0 = { ...HI.HIST_LOGS };
    for (const p of s.slice(4)) { await play(w, [p]); for (let k = 0; k < 6; k++) await w.all(250); }
    noErrors(w);
    // (The pane closed: its log of the shared picture let go (it holds the pane's index's records, which the layout's
    // picture would keep until the space's next one); the layout's kept.)
    if (share) {
      const [lay, pane] = w.mons(), pic = lay.pic, before = [TV.logOf(pic, lay.filters.health), TV.logOf(pic, pane.filters.health)].map(Boolean);
      await S.closeCopy(w.roots[1]);
      const after = [TV.logOf(pic, lay.filters.health), TV.logOf(pic, pane.filters.health)].map(Boolean);
      assert(pane.pic === pic && before.every(Boolean) && after[0] && !after[1], `a pane that closes lets its log of the shared picture go, the layout's kept (before ${before}, after ${after})`);
    }
    runs[share] = { log: TR.TREE_LOGS.log - t0.log, bulk: TR.TREE_LOGS.bulk - t0.bulk, delta: FI.FILES_LOGS.delta - f0.delta, full: FI.FILES_LOGS.full - f0.full, clog: TB.COUNTS_LOGS.log - c0.log, cfresh: TB.COUNTS_LOGS.fresh - c0.fresh, hlog: HI.HIST_LOGS.log - h0.log, hbulk: HI.HIST_LOGS.bulk - h0.bulk, seqs: w.mons().map(m => m.pic?.seq), fed: w.mons().map(m => m.feedTakes ?? 0) };
  }
  main.FEED_ON.on = true;
  main.forgetFeeds?.();
  const [on1, off] = [runs[true], runs[false]], say = r => `tree ${r.log} from a log, ${r.bulk} bulk; files rows ${r.delta} from a log, ${r.full} made again; counts ${r.clog} from a log, ${r.cfresh} afresh; History ${r.hlog} from a log, ${r.hbulk} not; seqs ${r.seqs}, from the Feed ${r.fed}`;
  assert(on1.seqs.every(q => q === 14) && on1.fed.some(n => n > 0) && on1.log >= 20, `(the shared run took pictures from the Feed: ${say(on1)})`);
  assert(on1.bulk === off.bulk && on1.full === off.full && on1.bulk === 0 && on1.cfresh === off.cfresh && on1.hbulk === off.hbulk && on1.hlog > 0 && on1.clog > 0, `with the Feed on, the views' layouts of a shared picture follow their own logs as with a copy each: on: ${say(on1)}; off: ${say(off)}`);
  pass(`16: a picture shared by the layout and a pane keeps a change log per view: their later layouts, files rows, counts and History follow their own (on: ${say(on1)}; off: ${say(off)}); a pane that closes lets its log go`);
}

// ---- 20. A view that leaves the space lets its change logs of the space's shared pictures go -----------------------------
// ((SHARE-2Ce, REV-SHARE-BUSY issue 2) follow() starts the view's Health again (filters.reset), so its index's logs on the
// pictures the space's other views still hold keep records nobody reads: let go there as close() lets them go (main.js
// logsLeave). 414ceac8 kept them: a pane going from a quiet rift to api and back while the layout held rift left one more
// index alive on rift's picture at each round trip, and from the 7th LOGS_MOST (treevis.js) evicted the layout's own log, so
// its later layouts of that picture went the bulk way. (a) Eight round trips while rift is quiet: the layout's log and the
// pane's are kept, and after a collection none of the pane's indexes before is alive (WeakRefs). (b) The mark cleared (the
// layout shows nothing; the pane still rift): the layout's index before keeps no log on rift's picture. (c) The hidden path:
// the pane off screen (comet's own layout shown) keeps an older picture of rift while the layout draws newer ones; the layout
// leaves rift for api: its index before keeps no log on the pane's older picture either. (d) The same when the layout
// closes. (e) The pane leaving mid-stage, its index having taken rift's newest picture before any view drew it: no log of it
// kept there once the layout draws it. (f) Herdr closing rift while both show it: the pane's gone state (a new Health) keeps
// no log on the picture the layout still draws.)
if (on(20)) {
  const TV = await import(modFile("treevis"));
  const API = { id: "sp2", index: 2, name: "api", named: true, folder: "/Users/owner/work/api", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
  const apiPic = T => picture(1, T + 700, [proc("a@9", "node", { started: T - 5000, at: "x.js" })], [entry("x.js", "a@9", "read", T + 600)], { space: "sp2", name: "api", folder: API.folder });
  const twoSpaces = async () => { main.forgetFeeds?.(); const w = await views(1, { o: { spaces: [API], opened: ["sp2"], bySpace: { sp2: [] } } }); w.T = H().clock; await play(w, series(2, w.T)); w.core.pushTo("sp2", apiPic(w.T)); return w; };
  const logs = (pic, ...Hs) => Hs.map(h => Boolean(TV.logOf(pic, h)));
  // (a)
  {
    const w = await twoSpaces(), [lay, pane] = w.mons(), F = lay.feed, pic = F.pic, refs = [];
    const go = async point => {
      w.h.shared.set("comet.panes", { ...w.h.shared.get("comet.panes"), tok1: { pane: "p50", beside: "p1", point } });
      S.call(w.roots[1], "event", cx => pane.follow(cx));
      for (let i = 0; i < 60 && pane.pic?.space?.id !== point; i++) await w.all(20);
    };
    for (let k = 0; k < 8; k++) { refs.push(new WeakRef(pane.filters.health.tv.recs)); await go("sp2"); await go(RIFT); }
    await w.all(50);
    gc(); await new Promise(r => setTimeout(r, 20)); gc();
    const alive = refs.filter(r => r.deref() !== undefined).length, kept = logs(pic, lay.filters.health, pane.filters.health);
    assert(F.pic === pic && lay.pic === pic && pane.pic === pic && pane.feed === F, `(a: rift stayed quiet, both views on its picture: seq ${lay.pic?.seq}/${pane.pic?.seq}, the Feed's ${F.pic === pic ? "the same" : "another"})`);
    assert(alive === 0 && kept.every(Boolean), `(a) a pane going from a quiet rift to api and back 8 times lets its logs of rift's picture go: its indexes before alive after a collection ${alive} of 8 (records ${refs.map(r => r.deref()?.size ?? 0)}); the layout's log ${kept[0] ? "kept" : "evicted"}, the pane's ${kept[1] ? "kept" : "gone"}`);
    noErrors(w);
  }
  // (b)
  {
    const w = await twoSpaces(), [lay, pane] = w.mons(), pic = lay.pic, H0 = lay.filters.health;
    assert(logs(pic, H0, pane.filters.health).every(Boolean), "(b: both views' logs on rift's picture)");
    w.h.shared.set("comet.mark", null);
    S.call(w.roots[0], "event", cx => lay.follow(cx));
    await w.all(50);
    const [old, mine] = logs(pic, H0, pane.filters.health);
    assert(lay.space === null && lay.filters.health !== H0 && pane.pic === pic && !old && mine, `(b) the mark cleared: the layout's index before keeps ${old ? "its" : "no"} log on rift's picture (the layout shows ${lay.space?.id ?? "nothing"}; the pane's log ${mine ? "kept" : "gone"})`);
    noErrors(w);
  }
  // (c), (d)
  for (const leave of ["follow", "close"]) {
    const w = await twoSpaces(), [lay, pane] = w.mons(), T = w.T;
    w.h.shared.set("layout", "comet");
    for (let i = 0; i < 30 && !pane.hidSpell; i++) await w.all(100);
    const old = pane.pic, s = series(4, T);
    for (const p of s.slice(2)) { w.core.push(p); for (let i = 0; i < 100 && lay.pic?.seq !== p.seq; i++) await w.all(20); }
    const H0 = lay.filters.health;
    assert(pane.hidSpell && old?.seq === 2 && pane.pic === old && lay.pic?.seq === 4 && logs(old, H0, pane.filters.health).every(Boolean), `(${leave}: the pane off screen keeps seq ${pane.pic?.seq} (${pane.hidSpell ? "its spell marked" : "no spell"}), the layout drew seq ${lay.pic?.seq}; both views' logs on the older picture: ${logs(old, H0, pane.filters.health)})`);
    if (leave === "follow") {
      w.h.shared.set("comet.mark", { space: "sp2", at: 2 });
      S.call(w.roots[0], "event", cx => lay.follow(cx));
      for (let i = 0; i < 60 && lay.pic?.space?.id !== "sp2"; i++) await w.all(20);
    } else await S.closeCopy(w.roots[0]);
    const [gone, mine] = logs(old, H0, pane.filters.health);
    assert((leave === "close" || lay.pic?.space?.id === "sp2") && pane.pic === old && !gone && mine, `(${leave === "follow" ? "c" : "d"}) the hidden path: the layout that ${leave === "follow" ? "leaves rift for api" : "closes"} while the pane off screen keeps an older picture of rift keeps ${gone ? "its" : "no"} log on that picture (the pane's ${mine ? "kept" : "gone"})`);
    noErrors(w);
  }
  // (e) The pane leaving mid-stage: its index took rift's newest picture (its visible-set stage ran, every take staged), which
  // no view has drawn yet; the layout draws it after.
  {
    const w = await twoSpaces(), [lay, pane] = w.mons(), seen = [];
    for (const m of [lay, pane]) { const sc = m.stageCommit.bind(m); m.stageCommit = (St, cx) => { const r = sc(St, cx); m.workWas = 100; return r; }; m.workWas = 100; }
    const sr = pane.stageRun.bind(pane);
    pane.stageRun = (St, name, cx) => { const r = sr(St, name, cx); seen.push([name, St.pic?.seq]); return r; };
    w.core.push(series(3, w.T)[2]);
    for (let i = 0; i < 300 && !seen.some(([n, q]) => n === "visible" && q === 3); i++) await w.all(1);
    const H0 = pane.filters.health, p3 = H0.pic;
    assert(p3?.seq === 3 && pane.pic?.seq === 2 && lay.pic?.seq === 2 && logs(p3, H0)[0], `(e: the pane's index took seq ${p3?.seq} in its stage; drawn: the pane's ${pane.pic?.seq}, the layout's ${lay.pic?.seq})`);
    w.h.shared.set("comet.panes", { ...w.h.shared.get("comet.panes"), tok1: { pane: "p50", beside: "p1", point: "sp2" } });
    S.call(w.roots[1], "event", cx => pane.follow(cx));
    for (let i = 0; i < 100 && !(lay.pic === p3 && pane.pic?.space?.id === "sp2"); i++) await w.all(20);
    const [gone] = logs(p3, H0);
    assert(lay.pic === p3 && pane.pic?.space?.id === "sp2" && !gone, `(e) a pane leaving mid-stage (its index took rift's newest picture, which no view had drawn) keeps ${gone ? "its" : "no"} log on it (the layout then drew seq ${lay.pic?.seq}; the pane on ${pane.pic?.space?.id})`);
    noErrors(w);
  }
  // (f) Herdr closes rift while the layout and the pane show it: the pane goes to its gone state (follow's SAME way, a new
  // Health), the layout keeps rift's picture.
  {
    const w = await twoSpaces(), [lay, pane] = w.mons(), pic = pane.pic, H0 = pane.filters.health;
    // ((POLISH-2Cg) The pane in api's tab, api the space shown: Herdr's close of rift ends the panes in rift's own tabs, their
    // copies with them, so a pane that outlives rift to show it gone sits in another space, drawn there (stub.mjs drawnNow).)
    w.h.panes = w.h.panes.map(p => p.pane === "p50" ? { ...p, tab: "tc1" } : p);
    w.h.spaces = w.h.spaces.map(s => ({ ...s, active: s.id === "sp2" }));
    w.h.spaces = w.h.spaces.filter(s => s.id !== RIFT);
    for (const r of w.roots) w.h.dirty.add(r);
    for (let i = 0; i < 60 && pane.state !== "gone"; i++) await w.all(20);
    const [gone, kept] = logs(pic, H0, lay.filters.health);
    assert(pane.state === "gone" && pane.filters.health !== H0 && lay.pic === pic && !gone && kept, `(f) Herdr closing rift: the pane (${pane.state}) keeps ${gone ? "its" : "no"} log on the picture the layout still draws (seq ${lay.pic?.seq}; the layout's log ${kept ? "kept" : "gone"})`);
    noErrors(w);
  }
  pass("20: a view that leaves the space lets its change logs of the space's shared pictures go: 8 round trips of a pane while rift is quiet keep no index before alive and both live logs; the mark cleared; the hidden path (a pane off screen keeping an older picture), the layout following away or closing; a pane leaving mid-stage; Herdr closing the space a pane shows");
}

// ---- 21. The staged files rows of a shared picture read their own view's change log -------------------------------------
// ((SHARE-2Ce, REV-SHARE-BUSY issue 3) The staged files rows' cold test (main.js coldFiles) and warm turns (filesWarm) read
// the view's own log of the picture, as the other four sites do. The newest log differs from it only when the other view's
// visible-set stage of the picture ran between this view's own and its files stage: the views' stages interleaved, as in
// Herdr on big pictures (each stage real time, the pane woken at its next frame), and never at the pace of the sections
// before. The layout and a pane share 4 pictures of 3,000 files, every take staged, every root drawn each 1 ms; once with the
// Feed and once without (a Book each). With the Feed: the same cold tests and the same files rows from a log as without (the
// newest log for the cold test: the layout's rows made from nothing over warm turns at every picture), and no call of
// filesRows' own way over more rows than a warm turn makes (WARM_MAX; the newest log for the warm: the warm's cache keyed to
// the other view's log, so all 3,000 rows gone over in one call after it).)
if (on(21)) {
  const FI = await import(modFile("files")), ST = await import(modFile("stage"));
  const big = (n, t0, nf) => Array.from({ length: n }, (_, k) => {
    const s = k + 1, at = t0 + s * 700, files = [];
    for (let i = 0; i < nf; i++) files.push(entry(`src/m${i % 12}/f${i}.rs`, i % 3 ? K1 : K2, i % 5 ? "read" : "write", at - ((i * 37 + s * 101) % 9000)));
    return picture(s, at, [proc(K1, "kiro", { agent: "kiro", started: t0 - 60_000 }), proc(K2, "cargo", { started: t0 - 30_000 })], files);
  });
  const runs = {};
  for (const share of [true, false]) {
    main.FEED_ON.on = share;
    main.forgetFeeds?.();
    const w = await views(1), ms = w.mons(), cold = ms.map(() => 0), order = [];
    // (Every take staged: the work before it counted heavy at each commit, as the stub's turns cost nothing.)
    ms.forEach((m, i) => {
      const cf = m.coldFiles.bind(m), sc = m.stageCommit.bind(m), sr = m.stageRun.bind(m);
      m.coldFiles = p => { const r = cf(p); if (r) cold[i]++; return r; };
      m.stageCommit = (St, cx) => { const r = sc(St, cx); m.workWas = 100; return r; };
      m.stageRun = (St, name, cx) => { order.push([i, name, St.pic?.seq]); return sr(St, name, cx); };
      m.workWas = 100;
    });
    const f0 = { ...FI.FILES_LOGS };
    FI.FILES_LOGS.most = 0;
    for (const p of big(4, H().clock, 3000)) {
      w.core.push(p);
      for (let i = 0; i < 3000 && !ms.every(m => m.pic?.seq === p.seq && !m.staging); i++) await w.all(1);
      for (let k = 0; k < 4; k++) await w.all(250);
    }
    noErrors(w);
    // (Interleaved: a view's visible-set stage of a picture between the other view's and that one's files stage.)
    let mixed = 0;
    for (let a = 0; a < order.length; a++) {
      const [i, n, q] = order[a];
      if (n !== "visible") continue;
      const f = order.findIndex((x, b) => b > a && x[0] === i && x[1] === "files" && x[2] === q);
      if (f > a && order.slice(a + 1, f).some(x => x[0] !== i && x[1] === "visible" && x[2] === q)) mixed++;
    }
    runs[share] = { seqs: ms.map(m => m.pic?.seq), cold, delta: FI.FILES_LOGS.delta - f0.delta, full: FI.FILES_LOGS.full - f0.full, most: FI.FILES_LOGS.most, mixed, fed: ms.map(m => m.feedTakes ?? 0) };
  }
  main.FEED_ON.on = true;
  main.forgetFeeds?.();
  const [on1, off] = [runs[true], runs[false]], say = r => `seqs ${r.seqs}, from the Feed ${r.fed}; cold tests yes ${r.cold}; files rows from a log ${r.delta}, not ${r.full}; the most rows one call of filesRows' own way went over ${r.most}; stages interleaved ${r.mixed}`;
  assert([...on1.seqs, ...off.seqs].every(q => q === 4) && on1.fed.some(n => n > 0) && on1.mixed > 0, `(the shared run took pictures from the Feed, its stages interleaved: on: ${say(on1)})`);
  assert(on1.cold.join() === off.cold.join() && on1.delta === off.delta && on1.full === off.full, `with the Feed on, the staged files rows' cold tests and files rows from a log are a copy each's: on: ${say(on1)}; off: ${say(off)}`);
  assert(on1.most <= ST.WARM_MAX && off.most <= ST.WARM_MAX, `and no call of filesRows' own way goes over more rows than a warm turn makes (${ST.WARM_MAX}): on: ${say(on1)}; off: ${say(off)}`);
  pass(`21: the staged files rows of a shared picture read their own view's log while the views' stages interleave: the same cold tests and files rows from a log as a copy each, no call over more rows than a warm turn (on: ${say(on1)}; off: ${say(off)})`);
}

// ---- 18. A view that switches space leaves its Feed, and the space's Book keeps its series table -------------------------
// ((SHARE-2Cd, REV-SHARE-2C issue 4, for the join with COUNTS-2C) follow() lets the space before go through bookLeave():
// the Feed's holder no more (feedLeave), the Book's series table left only with the space's last view. A Book.leave()
// there (COUNTS-2C's side of the hunk) would leave the shared Book's series table while the layout still holds it, and
// keep the pane among rift's holders.)
if (on(18)) {
  const API = { id: "sp2", index: 2, name: "api", named: true, folder: "/Users/owner/work/api", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
  main.forgetFeeds?.();
  const w = await views(1, { o: { spaces: [API], opened: ["sp2"], bySpace: { sp2: [] } } }), [lay, pane] = w.mons(), T = H().clock;
  await play(w, series(2, T));
  const F = lay.feed, B = lay.book, key = B.shared?.key ?? null, users = () => (CH.sharesNow?.() ?? []).filter(t => t[0] === key).reduce((a, t) => a + t[1], 0), u0 = users();
  assert(F && pane.feed === F && key && u0 >= 1 && F.holders.size === 2, `(the layout and the pane hold rift's Feed, its Book in a series table: ${u0} user(s))`);
  // (The pane pointed at api, as its picker writes it, and its follow run.)
  w.h.shared.set("comet.panes", { ...w.h.shared.get("comet.panes"), tok1: { pane: "p50", beside: "p1", point: "sp2" } });
  w.core.pushTo("sp2", picture(1, T + 700, [proc("a@9", "node", { started: T - 5000, at: "x.js" })], [entry("x.js", "a@9", "read", T + 600)], { space: "sp2", name: "api", folder: API.folder }));
  S.call(w.roots[1], "event", cx => pane.follow(cx));
  await w.all(50);
  for (let i = 0; i < 60 && pane.pic?.space?.id !== "sp2"; i++) await w.all(20);
  assert(pane.space?.id === "sp2" && pane.feed !== F && pane.feed?.id === "sp2", `(the pane followed api: ${pane.space?.id}, its Feed ${pane.feed?.id})`);
  assert(F.holders.size === 1 && F.holders.has(lay) && !F.holders.has(pane), `rift's Feed is held by the layout alone (${F.holders.size}; the pane ${F.holders.has(pane) ? "still" : "no longer"} a holder)`);
  assert(lay.book === B && B.shared !== null && users() === u0, `and its Book keeps its series table while the layout holds it (${B.shared ? "kept" : "left"}; users ${u0} -> ${users()})`);
  await play(w, series(3, T).slice(2, 3));
  assert(lay.pic?.seq === 3, `(the layout drew rift's next picture: ${lay.pic?.seq})`);
  noErrors(w);
  // (b) The pane switching space while its apply of rift's Book goes on (asking apart, as in 8): its loop's stand-down lets
  // that apply go after it left rift's Feed (REV-SHARE-2C issue 3), and the layout takes one whole picture (its next
  // changes answer misfits once on the Book let go, and the whole picture is asked: feed.js's header), not two (the clear
  // kept out of feedLeave, where it cost a second whole picture).
  {
    main.forgetFeeds?.();
    const w2 = await views(1, { o: { spaces: [API], opened: ["sp2"], bySpace: { sp2: [] } } }), [lay2, pane2] = w2.mons(), s2 = series(12, H().clock);
    await play(w2, s2.slice(0, 3));
    pane2.noLagDrawn = true; pane2.noLagDrawnRun = pane2.run;
    const B2 = lay2.book, st = holdApply(B2, pane2);
    let k = 3, p = s2[2];
    for (; k < 9 && st.job === null; k++) { w2.core.push(p = again(p, k + 1, 200)); for (let i = 0; i < 60 && st.job === null; i++) await w2.all(10); }
    assert(st.owner === pane2, `(the pane's apply held mid-way: ${st.owner === pane2 ? "the pane's" : st.owner === lay2 ? "the layout's" : "none"})`);
    const mis0 = lay2.changesN.misfit ?? 0, wh0 = lay2.changesN.whole ?? 0, n0 = nexts(w2).length;
    w2.h.shared.set("comet.panes", { ...w2.h.shared.get("comet.panes"), tok1: { pane: "p50", beside: "p1", point: "sp2" } });
    S.call(w2.roots[1], "event", cx => pane2.follow(cx));
    for (let i = 0; i < 20; i++) await w2.all(10);
    st.undo();
    w2.core.push(p = again(p, k + 2, 30));
    for (let i = 0; i < 150; i++) await w2.all(10);
    const wholes = nexts(w2).slice(n0).filter(r => !r.args.includes("--after")).length, mis = (lay2.changesN.misfit ?? 0) - mis0, wh = (lay2.changesN.whole ?? 0) - wh0;
    assert(pane2.space?.id === "sp2" && lay2.pic?.seq === k + 2 && mis <= 1 && wh === 1 && wholes <= 1, `(b) the pane switched space mid-apply: the layout took ${wh} whole picture(s), ${mis} misfit(s), ${wholes} whole ask(s), and drew seq ${lay2.pic?.seq} (pushed ${k + 2})`);
    noErrors(w2);
  }
  pass("18: a pane that switches space leaves its Feed (rift's held by the layout alone), and rift's Book keeps its series table while the layout holds it (follow() through bookLeave(), as the merge with COUNTS-2C must keep); a switch mid-apply costs the layout one whole picture");
}

// ---- 19. The layout and a docked pane of one space draw an alert's red, and its end, at the same picture -----------------
// ((MERGE-2M2g, the join of ALERT-2Cc..2Ce with SHARE-2C) 1's same-picture check with an alert that begins and ends: cat
// reads cfg/.env (sensitive: an alert), then ls -la stats it while cat's read lives (alert2c 8b's scene). The views share
// the Feed's picture; each keeps its own layout's L.alarms and L.alarmK (the light kept for cat's read once ls's light has
// replaced it in its flow). Frame by frame, both views draw the same picture, .env's row red (its sens, drawn red, in
// L.alarms, ⚠ 1) in the same frames, and plain from the same frame on (ls's details read living, ⚠ 0): at cat's read's
// light plus Row life. A lone layout and a lone pane, each in its own world, draw the same frames.)
if (on(19)) {
  const LK = await import(modFile("look")), LIFE = 2000, ENV = "cfg/.env", KI = "1@1/kiro", CT = "1@1/cat", LS = "1@1/ls";
  const RED = LK.RED.toLowerCase(), SBG = LK.SENS_BG.toLowerCase();
  const walk = (n, out = []) => { if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kids ?? []) walk(k, out); return out; };
  const anyRed = el => Boolean(el) && walk(el).some(x => (x.ops ?? []).some(o => o.slice(1).some(v => typeof v === "string" && (v.toLowerCase().startsWith(RED) || v.toLowerCase() === SBG))));
  const rowOf = (m, p) => { const k = m.L?.rowOf?.get(p); return k === undefined ? null : m.L.row?.get(k) ?? null; };
  // (Picture SEQ at T: kiro ran cat, which read .env at TC, its alert kept in the picture's alerts as comet-core keeps it;
  // LT: ls -la's details read of it then. Places only since the picture before (SINCE), as comet-core sends them.)
  const envPic = (seq, T, TC, LT = null, since = -Infinity) => {
    const pl = list => list.filter(x => !(x[2] < since));
    const procs = [proc(KI, "kiro", { agent: "kiro", started: T - 900_000 }), proc(CT, "cat", { parent: KI, started: TC - 50, at: ENV, places: pl([[ENV, "read", TC]]), argv: ["cat", ENV] })];
    const who = [[CT, "read", 1, TC, { read: TC }]];
    if (LT !== null) { procs.push(proc(LS, "ls", { parent: KI, started: LT - 50, at: ENV, places: pl([[ENV, "details", LT]]), argv: ["ls", "-la", ENV] })); who.push([LS, "read", 1, LT, { details: LT }]); }
    const top = who.reduce((a, x) => x[3] >= a[3] ? x : a);
    return picture(seq, T, procs, [{ path: ENV, did: top[1], last: top[3], score: 1, who, sensitive: true }], { alerts: [{ path: ENV, proc: CT, at: TC }], unseen: 1 });
  };
  // (What view R draws of .env now: its picture, its row living, red (sens, drawn red, in L.alarms), ⚠'s count; and the
  // light cat's read lit at in its flow.)
  const lookOf = (r, TC) => {
    const m = r.monitor, row = rowOf(m, ENV), t = S.tree(r), el = row ? t.all.find(n => S.idOf(n) === `row:${row.key}`) ?? null : null, l = m.flow?.lit?.get(ENV);
    return { seq: m.pic?.seq ?? null, live: Boolean(row?.live), sens: Boolean(row?.sens), red: Boolean(el && anyRed(el)), alarm: Boolean(m.L?.alarms?.has(ENV)), alert: m.alertCount(), t: m.now(), lit: l && l.t === TC ? l.at : null,
      el: Boolean(el), k: m.L?.alarmK?.get?.(ENV) ?? null };
  };
  // (The scene in world W: every frame (16 ms, every root drawn) from picture 1's push, each view's look; then each
  // view's frames, and the pictures each drew.)
  const scene = async w => {
    const roots = w.roots, fr = roots.map(() => []), pics = roots.map(() => []);
    const TC = H().clock + 50;
    const frame = async () => { await w.all(16); roots.forEach((r, i) => { fr[i].push(lookOf(r, TC)); const p = r.monitor.pic; if (p && pics[i].at(-1) !== p) pics[i].push(p); }); };
    w.core.push(envPic(1, TC + 30, TC));
    // (Until every view draws .env red: its ripple arrives about a second after the take, and lights the row.)
    for (let i = 0; i < 150 && !fr.every(f => f.at(-1)?.red === true); i++) await frame();
    for (let i = 0; i < 19; i++) await frame();
    const LT = H().clock;
    w.core.push(envPic(2, LT + 30, TC, LT, TC + 30));
    // (Until every view's .env has been plain 8 frames past the last red frame of any, its row still living.)
    for (let i = 0; i < Math.ceil((LIFE + 2500) / 16); i++) {
      await frame();
      const k = Math.max(...fr.map(f => f.findLastIndex(x => x.red || x.sens || x.alarm)));
      if (k >= 0 && fr[0].length - 1 - k >= 8 && fr.every(f => f.at(-1).live && f.at(-1).seq === 2)) break;
    }
    noErrors(w);
    return { fr, pics };
  };
  // (A view's frames by its own clock, the pictures' (each view takes the Feed's picture in its own copy, a frame or two
  // apart): the light it lit cat's read at; from then on, the frames with .env's row living; the red ones and their
  // pictures; the first frame after the last with any sign of the alert (its end), and the frames after it.)
  const sum = f => {
    const lit = f.map(x => x.lit).find(x => Number.isFinite(x)) ?? null, on = f.filter(x => lit !== null && x.t >= lit && x.live), reds = on.filter(x => x.red);
    const k = f.findLastIndex(x => x.red || x.sens || x.alarm || x.alert !== 0);
    return { lit, on, reds, seqs: [...new Set(reds.map(x => x.seq))].join(), first: reds[0] ?? null, end: k >= 0 ? f[k + 1] ?? null : null, after: k >= 0 ? f.slice(k + 1) : [] };
  };
  main.forgetFeeds?.();
  const lone = async layout => { const w = await views(layout ? 0 : 1, { layout, o: { shared: { "comet.rowlife": LIFE / 1000 } } }); const s = await scene(w); for (const r of w.roots) await S.closeCopy(r); main.forgetFeeds?.(); return sum(s.fr[0]); };
  const L1 = await lone(true), P1 = await lone(false);
  const w = await views(1, { o: { shared: { "comet.rowlife": LIFE / 1000 } } }), [lay, pane] = w.mons();
  const { fr, pics } = await scene(w);
  const F = main.feedsNow().get(RIFT);
  assert(F && lay.feed === F && pane.feed === F && pics[0].length === 2 && pics[1].length === 2 && pics[0].every((p, k) => p === pics[1][k]), `(the layout and the pane took the Feed's two pictures, the same objects: ${pics.map(p => p.map(x => x.seq).join("/")).join(", ")})`);
  const [sl, sp] = fr.map(sum), say = x => x ? Math.round(x.t - (sl.lit ?? 0)) : null;
  for (const [x, what] of [[sl, "the layout"], [sp, "the pane"]]) {
    assert(Number.isFinite(x.lit) && x.reds.length && x.seqs === "1,2", `${what}: .env drawn red at both pictures once cat's read lit (red at pictures ${x.seqs}, ${x.reds.length} frames)`);
    assert(x.on.every(y => y.red === y.sens && y.sens === y.alarm && y.alarm === (y.alert === 1)), `${what}: its row's red, its sens, L.alarms and ⚠'s 1 change in the same frame (${JSON.stringify(x.on.find(y => !(y.red === y.sens && y.sens === y.alarm && y.alarm === (y.alert === 1))))})`);
    assert(x.end && x.end.seq === 2 && x.after.length >= 8 && x.after.every(y => y.live && !y.red && !y.sens && !y.alarm && y.alert === 0 && y.seq === 2), `${what}: its end at picture 2, ls's details read's row living on plain, ⚠ 0 (${JSON.stringify(x.end)})`);
    assert(Math.abs(x.end.t - (x.lit + LIFE)) <= 40, `${what}: plain at cat's read's light plus Row life (${Math.round(x.end.t - x.lit)} ms after its light)`);
  }
  assert(sl.lit === sp.lit && Math.abs(sl.first.t - sp.first.t) <= 16 && Math.abs(sl.end.t - sp.end.t) <= 16, `the layout and the pane light cat's read at one time on the pictures' clock, and draw its red from and to the same frame (lights ${sl.lit === sp.lit ? "equal" : `${sl.lit} / ${sp.lit}`}; red from ${say(sl.first)} / ${say(sp.first)} ms, plain from ${say(sl.end)} / ${say(sp.end)} ms after the layout's light)`);
  for (const [x, l, what] of [[sl, L1, "the layout"], [sp, P1, "the pane"]]) assert(l.lit === x.lit && l.seqs === x.seqs && Math.abs(l.first.t - x.first.t) <= 16 && Math.abs(l.end.t - x.end.t) <= 16,
    `${what} draws .env's red and its end as a lone ${what === "the layout" ? "layout" : "pane"} does (lights ${l.lit === x.lit ? "equal" : `${l.lit} / ${x.lit}`}; red at ${l.seqs} / ${x.seqs}, from ${say(l.first)} / ${say(x.first)} ms, plain from ${say(l.end)} / ${say(x.end)} ms)`);
  for (const r of w.roots) await S.closeCopy(r);
  main.forgetFeeds?.();
  // ((CHECKS-2Cg, REV-MERGE-2M2g's issue 1) A pane docked late, where the views' alarm states differ: the scene above has
  // both views light cat's read at one time, so a view's kept lights leaking into another's drew the same frames. The
  // layout alone draws cat's read red, ls -la's details read comes (the layout's red now rests on the light it kept for
  // cat's read, L.alarmK), then a pane of the space opens and takes the Feed's picture 2. It has no light kept of its own:
  // it lights cat's read from its own first take (tree.js's same-take rule lends it the light of ls's ripple), so its red
  // runs to that light plus Row life, past the layout's end (the probe: 4510 ms after cat's read, the layout's 2446). Its
  // frames, by its own clock, against the same scene with the Feed off (the pane asks for itself, a lone pane's way): as
  // many red frames, as many with ⚠ before its row is drawn, the same end, at its own light plus Row life.)
  const late = async feed => {
    main.forgetFeeds?.();
    main.FEED_ON.on = feed;
    const w = await views(0, { o: { panes: panesOf(1), recs: recsOf(1), shared: { "comet.rowlife": LIFE / 1000 } } });
    const roots = w.roots, fr = [[], []], TC = H().clock + 50;
    const frame = async () => { await w.all(16); roots.forEach((r, i) => fr[i].push(lookOf(r, TC))); };
    w.core.push(envPic(1, TC + 30, TC));
    for (let i = 0; i < 150 && fr[0].at(-1)?.red !== true; i++) await frame();
    for (let i = 0; i < 19; i++) await frame();
    const LT = H().clock;
    w.core.push(envPic(2, LT + 30, TC, LT, TC + 30));
    for (let i = 0; i < 90; i++) await frame();
    const kept = roots[0].monitor.L?.alarmK?.get?.(ENV) ?? null;
    // (The pane opens now, as views() opens one.)
    const r = S.open(main.default, { dock: "tok1" }), was = w.root; roots.push(r); w.root = r; await w.frame(); await w.resize(1800, 1100); w.root = was;
    const lastSign = f => f.findLastIndex(x => x.red || x.sens || x.alarm || x.alert !== 0);
    for (let i = 0; i < Math.ceil((LIFE + 2500) / 16); i++) { await frame(); if (fr[1].length > 20 && fr.every(f => { const k = lastSign(f); return k >= 0 && f.length - 1 - k >= 8; })) break; }
    noErrors(w);
    for (const x of roots) await S.closeCopy(x);
    main.forgetFeeds?.();
    main.FEED_ON.on = true;
    const end = f => { const k = lastSign(f); return k >= 0 ? f[k + 1] ?? null : null; };
    return { TC, kept, lay: end(fr[0]), pane: end(fr[1]), paneK: fr[1].find(x => x.k)?.k ?? null, first: fr[1].find(x => x.seq !== null)?.seq ?? null,
      reds: fr[1].filter(x => x.red).length, noRow: fr[1].filter(x => !x.el && (x.alarm || x.alert)).length };
  };
  const [lf, lo] = [await late(true), await late(false)], ago = (o, x) => x ? Math.round(x.t - o.TC) : null;
  const words = o => `plain ${ago(o, o.pane)} ms after cat's read, ${o.reds} red frames, ⚠ before its row ${o.noRow}, its light ${o.paneK ? Math.round(o.paneK[1] - o.TC) : null}; the layout plain ${ago(o, o.lay)}`;
  assert(lf.first === 2 && lo.first === 2 && lf.kept && lf.lay && lo.lay && Math.abs(ago(lf, lf.lay) - ago(lo, lo.lay)) <= 16, `(the late pane's first picture is 2, the layout kept cat's light and ended its red alike: Feed on: ${words(lf)}; off: ${words(lo)})`);
  assert(lf.pane && lo.pane && Math.abs(ago(lf, lf.pane) - ago(lo, lo.pane)) <= 20, `19 late: a pane docked late ends .env's red as with the Feed off (on: ${words(lf)}; off: ${words(lo)})`);
  assert(lo.reds > 0 && lf.reds === lo.reds && lf.noRow === lo.noRow, `19 late: it draws as many red frames, and ⚠ before its row as many, as with the Feed off (on: ${words(lf)}; off: ${words(lo)})`);
  assert(lf.paneK && Math.abs(lf.pane.t - (lf.paneK[1] + LIFE)) <= 40, `19 late: its red ends at its own light for cat's read plus Row life (${words(lf)})`);
  pass(`19: the layout and a docked pane of one space draw an alert's red, and its end, at the same picture: cat's read of .env red at both pictures (${sl.reds.length} and ${sp.reds.length} frames), plain at picture 2 from the same frame (its light plus Row life: ${say(sl.end)} / ${say(sp.end)} ms), ls's details read living on, as a lone layout and a lone pane draw it; a pane docked late draws its own red and end as with the Feed off (${words(lf)})`);
}

// ---- 22. The cap's move with the Feed: the moved pane's copy ended by Herdr ---------------------------------------------
// ((CHECKS-2Cg, REV-MERGE-2M2g's issue 3) The layout and a pane P1 on rift; P1 moves itself to a new tab of rift (Dock
// where? › New tab): the new pane P2 is recorded with P1's point, the keyboard goes to it (pane.focus shows its tab), and
// P1's pane closes by its id, which ends P1's copy (the stub's pane.close, as Herdr's: close(), then nothing of it runs).
// P1 leaves the Feed and lets its log of the picture go; rift stays open in comet-core (P2 shows it). (a) The layout on
// rift: P2's copy, opened once P1's has ended, takes the Feed's picture at once, with no ask of its own. (b) The layout on
// api (the mark), so P1 was the Feed's only holder: the Feed goes with it, and P2 asks one whole picture. (c) The layout on
// api, P2's copy opened as Herdr opens it, with its new tab, before its record names it: it follows its point once P1's
// dock writes it, P1's pane closed by then, so it starts rift's Feed and asks one whole picture too. Each time the next
// picture is drawn by every view of rift.)
if (on(22)) {
  const TV = await import(modFile("treevis"));
  const API = { id: "sp2", index: 2, name: "api", named: false, folder: "/Users/owner/api", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tb7", index: 1, name: "1", active: true }] };
  const move = async (what, layoutOn, early) => {
    main.forgetFeeds?.();
    const w = await views(1, { o: { spaces: [API], opened: ["sp2"], panes: [...panesOf(1), { pane: "p70", terminal: "t70", tab: "tb7", title: "zsh", name: null, focused: false, zoomed: false }],
      ...(layoutOn ? {} : { bySpace: { sp2: [] }, shared: { "comet.mark": { space: "sp2", at: 1 } } }) } });
    const [lay, p1] = w.mons(), r1 = w.roots[1], T = H().clock, s = series(4, T);
    for (const p of s.slice(0, 3)) { w.core.push(p); for (let i = 0; i < 40; i++) await w.all(10); }
    const F = main.feedsNow().get(RIFT), pic = F?.pic ?? null;
    assert(F && p1.feed === F && p1.pic === pic && pic?.seq === 3 && Boolean(TV.logOf(pic, p1.filters.health)) && (layoutOn ? lay.feed === F && F.holders.size === 2 : lay.space?.id === "sp2" && F.holders.size === 1),
      `(${what}: before the move, P1 and ${layoutOn ? "the layout" : "no other view"} on rift's Feed, at picture ${pic?.seq}: holders ${F?.holders.size}, the layout on ${lay.space?.id === RIFT ? "rift" : lay.space?.id})`);
    // (P1's own move: its menu's New tab row of rift.)
    const was = w.root; w.root = r1;
    w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
    await w.click(await w.viaMore("top-dock"));
    w.h.ran.length = 0;
    const c0 = w.core.calls.length;
    await w.click(`menu-${p1.menu.items.findIndex(x => x.kind === "new" && x.space === RIFT)}`);
    w.root = was;
    const nt = w.h.newTabs?.at(-1) ?? null, tok = w.h.ran.find(x => x.name === "tab.new")?.args?.props?.dock;
    assert(nt && nt.space === RIFT && tok, `(${what}: a new tab of rift asked for, with a dock token: ${JSON.stringify(nt)})`);
    // (P2's copy: as Herdr opens a mod pane, with its props.)
    let r2 = null, x0 = 0;
    // ((POLISH-2Cg) Its first frame and size once Herdr draws it (stub.mjs drawnNow): opened early (22c), its new tab is shown
    // only by the pane.focus that follows, so it's sized then.)
    let sized = false;
    const sizeP2 = async () => { if (sized || !S.drawnNow(r2)) return; sized = true; const w0 = w.root; w.root = r2; await w.frame(); await w.resize(1800, 1100); w.root = w0; };
    const openP2 = async () => { x0 = nexts(w).length; r2 = S.open(main.default, { dock: tok }, nt.pane); w.roots.push(r2); await sizeP2(); };
    if (early) await openP2();
    for (let k = 0; k < 10; k++) { await w.all(20); if (early) await sizeP2(); }
    const rift = w.h.spaces.find(x => x.id === RIFT), recs = w.h.shared.get("comet.panes") ?? {};
    assert.deepEqual(w.h.ran.filter(x => x.name.startsWith("pane.") || x.name.startsWith("tab.")).map(x => [x.name, x.args.pane ?? null]), [["tab.new", null], ["pane.focus", nt.pane], ["pane.close", "p50"]], `${what}: the new tab made, its pane focused, P1's pane closed by its id`);
    assert(rift?.active && rift.tabs.find(t => t.active)?.id === nt.tab && w.h.focused?.pane === nt.pane, `${what}: the new tab shown (Herdr's pane.focus selects its tab and space): ${JSON.stringify(rift?.tabs)}`);
    const rn = recs[tok];
    assert(rn?.pane === nt.pane && rn.beside === null && rn.point === RIFT, `${what}: P2 recorded with P1's point (${JSON.stringify(rn)})`);
    // (Herdr ended P1's copy with its pane.)
    const F1 = main.feedsNow().get(RIFT);
    assert(w.h.dead.has(r1) && p1.closed === true && (w.h.copiesEnded ?? []).some(x => x.pane === "p50"), `${what}: P1's copy ended with its pane (closed ${p1.closed})`);
    assert(!F1?.holders.has(p1) && !TV.logOf(pic, p1.filters.health), `${what}: P1 left rift's Feed and let its log of the picture go`);
    if (early) assert(F1 && F1.holders.size === 1 && F1.holders.has(r2.monitor), `${what}: P2 holds rift's Feed (holders ${F1?.holders.size}; P1's own Feed ${F1 === F ? "kept" : "gone first"})`);
    else if (layoutOn) assert(F1 === F && F1.holders.size === 1 && F1.holders.has(lay), `${what}: the Feed kept by the layout (holders ${F1?.holders.size})`);
    else assert(!F1, `${what}: the Feed gone with its only holder`);
    if (!early) { await openP2(); for (let k = 0; k < 30; k++) await w.all(10); }
    const p2 = r2.monitor, F2 = main.feedsNow().get(RIFT), mine = nexts(w).slice(x0), whole = mine.filter(r => !r.args.includes("--after")).length;
    assert(p2.space?.id === RIFT && !p2.offScreen() && F2 && p2.feed === F2 && p2.pic === F2.pic && p2.pic?.seq === 3, `${what}: P2 on screen shows rift's picture 3, the Feed's (seq ${p2.pic?.seq}, the Feed's ${F2?.pic?.seq}, on screen ${!p2.offScreen()})`);
    if (layoutOn) assert(F2 === F && mine.length === 0, `${what}: P2 took the Feed's picture with no ask of its own (asks ${mine.length}, feedTakes ${p2.feedTakes ?? 0}, the Feed ${F2 === F ? "the same" : "a new one"})`);
    else assert(F2 !== F && F2.holders.size === 1 && whole === 1, `${what}: P2 started rift's Feed and asked one whole picture (asks ${mine.length}, whole ${whole})`);
    // (The next picture: every view of rift draws it.)
    w.core.push(s[3]);
    for (let k = 0; k < 60; k++) await w.all(10);
    assert(p2.pic?.seq === 4 && (!layoutOn || lay.pic?.seq === 4), `${what}: the next picture drawn by P2${layoutOn ? " and the layout" : ""} (seq ${p2.pic?.seq}${layoutOn ? `, ${lay.pic?.seq}` : ""})`);
    assert(!w.core.calls.slice(c0).some(c => c.join(" ") === `close --space ${RIFT}`), `${what}: rift stays open in comet-core (P2 shows it)`);
    noErrors(w);
    for (const r of w.roots) await S.closeCopy(r);
    main.forgetFeeds?.();
    return `${mine.length} ask${mine.length === 1 ? "" : "s"}`;
  };
  const a = await move("22a, the layout on rift", true, false), b = await move("22b, the layout on api", false, false), c = await move("22c, the layout on api, P2's copy at its tab", false, true);
  pass(`22: the cap's move with the Feed: P1's copy ended by Herdr with its pane, it leaves the Feed and its log goes, the new tab shown; P2 takes the Feed's picture (the layout on rift: ${a}) or asks whole once (the layout on api: ${b}; P2 opened at its tab: ${c}), on screen, and draws the next picture`);
}

// ---- 23. The same picture again: the Feed keeps the one its views drew ------------------------------------------------------
// ((CAP-2Cd, MERGE-2M2h's what's left 3) comet-core answers the seq the views drew at a quiet wait's end, for the lag alone, and
// at every --wait 0 ask with nothing new. The Feed took each as a new picture, and the asking view's raw picture with it, while
// the views kept the one they drew: two copies of one picture until the next. The layout and a pane of rift draw picture 3,
// then: (a) a quiet wait's end, (b) asks at once, (c) answers for the lag alone (the badge's seconds up, then gone), (d) whole
// answers (the fake's changes "whole": a whole picture of the seq, its time the series'), (e) no --changes (a whole picture
// built for each ask, its time later: the asker's clock follows it). After each, of every picture the Books handed (WeakRefs), one of seq 3 is alive after
// collections: the Feed's, each view's picture and raw picture; the lag reaches both views. (f) A whole answer of the seq that
// says something else (its unseen count): a new picture, drawn by both views and the Feed's. (g) One asked for other folders,
// of another run, or saying something else at the Feed's own time: not kept. ((FINAL-2C) (e) with every view's clock
// following the later time, the one joining the other's asks too; (h) one built for an ask whose view's clock is more than
// SAME_SLACK_MS behind its time (asleep meanwhile): kept, that view laying it out anew as of then, the other's clock
// following.))
if (on(23)) {
  const handed = [], wasHand = CH.Book.prototype.hand;
  CH.Book.prototype.hand = function (...x) { const p = wasHand.apply(this, x); if (p && typeof p === "object") handed.push(new WeakRef(p)); return p; };
  try {
    main.forgetFeeds?.();
    const w = await views(1), [lay, pane] = w.mons(), T = H().clock, s = series(4, T);
    await play(w, s.slice(0, 3));
    const F = main.feedsNow().get(RIFT);
    assert(F && lay.pic?.seq === 3 && pane.pic === lay.pic && F.pic === lay.pic, `(the layout and the pane draw the Feed's picture 3: ${lay.pic?.seq}, ${pane.pic?.seq})`);
    // (Collections after a few turns: a WeakRef's target is kept to the end of the job that made or read it.)
    const alive = async (seq = 3) => { for (let i = 0; i < 4; i++) { await new Promise(r => setImmediate(r)); gc(); } return handed.map(r => r.deref()).filter(p => p && Number(p.seq) === seq).length; };
    const one = async what => {
      const n = await alive(), Fn = main.feedsNow().get(RIFT);
      const same = Fn?.pic && lay.pic === Fn.pic && pane.pic === Fn.pic && lay.rawPic === Fn.pic && pane.rawPic === Fn.pic && Fn.book?.last === Fn.pic;
      assert(n === 1 && same, `${what}: one picture of seq 3 alive (${n}), the Feed's, each view's and each view's raw one, the Book's handed last (${Boolean(same)}; kept ${(lay.feedKept ?? 0) + (pane.feedKept ?? 0)} times)`);
    };
    const run = async (ms, step = 500) => { for (let t = 0; t < ms; t += step) await w.all(step); };
    // (a) A quiet wait's end: the same seq.
    const g0 = w.core.changesGiven.length;
    await run(25_000, 1000);
    assert(w.core.changesGiven.slice(g0).some(x => x.seq === 3 && x.after === 3 && x.set + x.gone === 0) && lay.pic?.seq === 3, `(a) a quiet wait's end answered seq 3 again, nothing set or gone (${JSON.stringify(w.core.changesGiven.slice(g0))})`);
    await one("(a) a quiet wait's end");
    // (b) Asks at once: --wait 0, nothing new.
    for (const m of [lay, pane]) { S.call(m === lay ? w.roots[0] : w.roots[1], "event", () => m.askNow()); await run(1500, 100); }
    await one("(b) asks at once");
    // (c) The lag alone: the badge's seconds up, at the seq drawn; then gone. Both views read them, the asker's and the other.
    const own = JSON.stringify([F.pic.lag_s, F.pic.behind_ms, F.pic.backlog]);
    w.core.behind = 5000; await run(3000, 100);
    assert.deepEqual([lay.lagS(), pane.lagS(), lay.pic?.seq], [5, 5, 3], "(c) the lag's own answer (seq 3, lag_s 5): both views read 5");
    assert.equal(JSON.stringify([lay.pic.lag_s, lay.pic.behind_ms, lay.pic.backlog]), own, "(c) the lag beside the picture drawn, never written onto it (SHOW-M5's finding 12)");
    // (A view that hadn't drawn it, docked meanwhile: its first take of the Feed's picture reads the newest answer's lag too.)
    {
      const recs0 = w.h.shared.get("comet.panes") ?? {};
      w.h.panes.push({ pane: "p59", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false });
      S.setShared("comet.panes", { ...recs0, tok9: { pane: "p59", beside: "p1", point: RIFT } });
      const r9 = S.open(main.default, { dock: "tok9" }, "p59"), w0 = w.root;
      w.roots.push(r9); w.root = r9; await w.frame(); await w.resize(1800, 1100); w.root = w0;
      const v9 = r9.monitor;
      // (Read at its first take, before any answer of its own.)
      for (let t = 0; t < 600 && v9.pic !== F.pic; t += 20) await w.all(20);
      assert.deepEqual([v9.pic === F.pic, v9.lagS(), v9.asks ?? 0, (v9.feedTakes ?? 0) >= 1], [true, 5, 0, true], `(c) a view that hadn't drawn it takes the Feed's picture with the newest answer's lag, asking nothing (seq ${v9.pic?.seq}, lag_s ${v9.lagS()}, asks out ${v9.asks}, takes ${v9.feedTakes})`);
      await S.closeCopy(r9); w.roots.pop();
      w.h.panes = w.h.panes.filter(p => p.pane !== "p59"); S.setShared("comet.panes", recs0);
      await run(300, 100);
    }
    await one("(c) the lag's own answer");
    w.core.behind = 0; await run(3000, 100);
    assert.deepEqual([lay.lagS(), pane.lagS()], [0, 0], "(c) caught up (seq 3, lag_s 0): both views' badge gone");
    await one("(c) caught up");
    // (d) Whole answers of the seq (with v, the series' time).
    w.core.changes = "whole";
    for (const m of [lay, pane]) { S.call(m === lay ? w.roots[0] : w.roots[1], "event", () => m.askNow()); await run(1500, 100); }
    await run(22_000, 1000);
    await one("(d) whole answers of the seq");
    // (e) No --changes (an engine that refuses it): a whole picture built for each ask, its time later. ((FINAL-2C,
    // REV-CAPD-2C's Low 2) Every view's clock follows that time, the asker's and the one joining its asks: in quiet waits one
    // view asks and the other joins (9297b4e8 moved the asker's clock alone: the joining view stayed 500 ms behind for the
    // whole stretch, where 3abada00 kept both on time).)
    w.core.changes = "refuse";
    for (const m of [lay, pane]) { S.call(m === lay ? w.roots[0] : w.roots[1], "event", () => m.askNow()); await run(1500, 100); }
    // (Both views' clocks half a second behind the engine's: its answers' later time is followed, within samePic's slack.)
    for (const m of [lay, pane]) m.base = Date.now() - 500 - (Date.now() - m.got);
    const behind = () => [lay, pane].map(m => Math.round(Date.now() - m.now()));
    assert.deepEqual(behind(), [500, 500], "(e) (the views' clocks set half a second behind)");
    const j0 = [lay, pane].map(m => m.feedJoins ?? 0);
    await run(45_000, 1000);
    const joins = [lay, pane].map((m, i) => (m.feedJoins ?? 0) - j0[i]);
    assert(lay.noChanges === true || pane.noChanges === true, "(e) --changes refused: asked without it");
    assert(joins.some(n => n > 0), `(e) (in the quiet waits a view joins the other's asks: joins ${joins})`);
    assert(behind().every(x => Math.abs(x) < 200), `(e) every view's clock follows the answers' later time, the asker's and the one joining its asks (behind by ${behind()} ms, layout and pane; joins ${joins})`);
    await one("(e) whole pictures built for each ask");
    // (f) The seq's picture says something else (its unseen count): a new picture for both views, the one before let go.
    const last = w.core.pictures.length - 1;
    w.core.pictures[last] = { ...w.core.pictures[last], unseen: 2 };
    for (const m of [lay, pane]) { S.call(m === lay ? w.roots[0] : w.roots[1], "event", () => m.askNow()); await run(1500, 100); }
    await run(3000, 100);
    assert.deepEqual([lay.pic?.unseen, pane.pic?.unseen], [2, 2], "(f) a whole answer of seq 3 with another unseen count: both views draw it");
    {
      const Fn = main.feedsNow().get(RIFT);
      assert(Fn?.pic?.unseen === 2 && lay.pic === Fn.pic && pane.pic === Fn.pic && lay.rawPic === Fn.pic && pane.rawPic === Fn.pic, "(f) and it's the Feed's picture, each view's and each view's raw one: not kept as the same");
    }
    // (g) The Feed's picture again but asked for other folders (--unfold), or of another run (an engine started again): a new
    // picture, not kept.
    {
      const Fn = main.feedsNow().get(RIFT), A = Fn.pic, like = o => ({ ...A, files: [...A.files], ...o });
      assert.equal(lay.feedKeep(Fn, like({}), ["src/m1"]), null, "(g) the same seq asked for other folders: not kept");
      assert.equal(lay.feedKeep(Fn, like({ run: (Number(A.run) || 0) + 7 }), Fn.meta?.unfolds ?? []), null, "(g) the same seq of another run: not kept");
      assert.equal(lay.feedKeep(Fn, like({ unseen: 9 }), Fn.meta?.unfolds ?? []), null, "(g) the same seq and time saying something else (its unseen count): not kept");
      assert(Fn.pic === A && A.files.length > 0, "(g) the Feed's picture as it was");
    }
    // (h) ((FINAL-2C) The asker's clock more than SAME_SLACK_MS behind the whole picture built for its ask (no --changes, the
    // view asleep meanwhile), the other view's on time: the Feed keeps its picture (one copy, every view's), the asker lays
    // it out anew as of the answer's time, its clock the answer's, and the other view's clock follows too. (dd3b3c4b: the
    // asker's clock moved, its layout left as of 6 s before; 8da5867e: the answer a new picture for the asker while the other
    // view kept the one before: two copies.))
    {
      w.core.changes = "refuse";
      const P0 = lay.pic, L0 = lay.L, k0 = lay.feedKept ?? 0;
      lay.base = Date.now() - 3000 - (Date.now() - lay.got);
      pane.base = Date.now() - (Date.now() - pane.got);
      const t0 = Date.now();
      assert(Math.abs(t0 - lay.now() - 3000) < 50 && Math.abs(t0 - pane.now()) < 50 && L0 && P0 && pane.pic === P0, `(h) (the layout's clock set 3 s behind, the pane's on time: ${Math.round(t0 - lay.now())}, ${Math.round(t0 - pane.now())} ms)`);
      S.call(w.roots[0], "event", () => lay.askNow()); await run(1500, 100);
      const Fn = main.feedsNow().get(RIFT), L = lay.L;
      assert(lay.askAt >= t0 && lay.noChanges === true, `(h) the layout asked itself, without --changes (asked ${lay.askAt - t0} ms on, noChanges ${lay.noChanges})`);
      assert(L !== L0 && L?.now >= t0 && Math.abs(Date.now() - lay.now()) < 200, `(h) laid out as of the answer's time (a new layout: ${L !== L0}; its time ${Math.round(t0 - (L?.now ?? 0))} ms before the ask; the clock ${Math.round(Date.now() - lay.now())} ms behind)`);
      assert(Math.abs(Date.now() - pane.now()) < 200, `(h) the other view's clock follows the answer's time too (${Math.round(Date.now() - pane.now())} ms behind)`);
      // (One copy of the picture shown (seq 3 with unseen 2): (f)'s picture before it stays alive through list.kindsPic, as
      // cap2cd-report.md's what's left 5 says, so it isn't counted here.)
      for (let i = 0; i < 4; i++) { await new Promise(r => setImmediate(r)); gc(); }
      const copies = handed.map(r => r.deref()).filter(p => p && Number(p.seq) === 3 && p.unseen === P0.unseen).length;
      assert(copies === 1 && [lay.pic, pane.pic, lay.rawPic, pane.rawPic].every(p => p === Fn.pic), `(h) one copy of the picture shown alive (${copies}), the Feed's, each view's and each raw one (the pane's ${pane.pic === Fn.pic ? "the Feed's" : "another"})`);
      assert((lay.feedKept ?? 0) === k0 + 1 && Fn.pic === P0, `(h) the answer kept: the Feed's picture still the one both views drew (kept ${(lay.feedKept ?? 0) - k0} times)`);
      // ((FINAL-2C) The Feed's later time stays the latest of its picture's answers: one at the picture's own time after it
      // (a changes answer of the seq, --changes back) keeps it beside the lag.)
      const was = Fn.lag?.at, r = lay.feedKeep(Fn, { ...Fn.pic, files: [...Fn.pic.files] }, Fn.meta?.unfolds ?? []);
      assert(was > Fn.pic.at && r?.pic === Fn.pic && r.lag.at === was, `(h) an answer at the picture's own time after a later one keeps the later time beside the lag (${was} -> ${r?.lag?.at}; the picture's ${Fn.pic.at})`);
    }
    noErrors(w);
    for (const r of w.roots) await S.closeCopy(r);
    main.forgetFeeds?.();
  } finally { CH.Book.prototype.hand = wasHand; }
  pass("23: the same picture again (a quiet wait's end, asks at once, the lag's own answers, whole answers of the seq, a whole picture built for each ask): the Feed keeps the object its views drew, one picture of the seq alive (the Feed's, each view's and its raw one), the lag read by both views; a whole answer of the seq that says something new is a new picture for both and the Feed; every view's clock follows a whole picture's later time, and one built for an ask over 1 s past the asker's clock is kept and laid out anew as of its time");
}

// ---- 24. A view that follows to no space lets go of its space's picture, Health, index and layout ------------------------
// ((CAP-2Cd, REV-MERGE-2M2h's Low 2) A pane emptied (the cap's lone pane, its space closed elsewhere: its record's point
// dropped) and the layout whose mark is cleared follow to no space. Each kept its last picture (rawPic), its Health with its
// index (lifeH, the filters' drawn set) and its layout (the files Inspector's cache) until its copy ended. Then two more
// pictures of the space for the other view: WeakRefs to what the view that left had are gone after collections, and when
// that view isn't drawn again (its tab no longer shown) too. ((FINAL-2C, REV-CAPD-2C's Low 1) With a live comet's moment and
// its row's spread made before the follow: their index and memo held the picture, and the spread's memo the layout, Health
// and index, until the next moment or the pointer left the row (dd3b3c4b, 1d851b47). And a pane moved to api, whose comet
// has kiro's id: the same let go, and no spread of rift's row kept or come out over api's map at its dwell (the follow's
// own refresh ends a spread whose row the view no longer lists, and it lists none until api's picture comes).))
if (on(24)) {
  const NF = 600, API = { id: "sp2", index: 2, name: "api", named: true, folder: "/Users/owner/work/api", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
  for (const who of ["the pane emptied", "the layout's mark cleared", "the pane emptied, then not drawn", "the pane moved to api"]) {
    main.forgetFeeds?.();
    const api = who.endsWith("to api");
    const w = await views(1, api ? { o: { spaces: [API], opened: ["sp2"], bySpace: { sp2: [] } } } : {}), [lay, pane] = w.mons(), T = H().clock;
    if (api) w.core.pushTo("sp2", picture(1, T + 700, [proc(K1, "kiro", { agent: "kiro", started: T - 5000, at: "x.js" })], [entry("x.js", K1, "read", T + 600), entry("y.js", K1, "write", T + 650)], { space: "sp2", name: "api", folder: API.folder }));
    // (Folders of files, and files of the space's own folder: their rows draw their kinds, list.js kindsOf, kept a picture.)
    const s = series(4, T).map(p => ({ ...p, files: [...Array.from({ length: NF }, (_, i) => entry(`src/m${i % 9}/f${i}.rs`, i % 3 ? K1 : K2, i % 5 ? "read" : "write", p.at - (i % 900))),
      ...Array.from({ length: 12 }, (_, i) => ({ ...entry(`top${i}.rs`, K1, "read", p.at - 20 - i), who: [[K1, "read", 1, p.at - 20 - i], [K2, "write", 1, p.at - 40 - i]] }))] }));
    await play(w, s.slice(0, 2));
    const v = who.startsWith("the pane") ? pane : lay, other = v === pane ? lay : pane;
    assert(v.pic?.seq === 2 && v.L && v.filters?.health?.tv && v.list?.kindsPic === v.pic, `(${who}: it draws picture 2, with a layout, its Health's index and its rows' kinds: ${v.list?.kindsPic === v.pic})`);
    // ((FINAL-2C, REV-CAPD-2C's Low 1) What a pointer on kiro's comet row makes: its moment (a live process's files: momentOf,
    // a frame after the pointer lands, holds the picture and its files by path in histIdx) and its spread (spreadHover's
    // record, the places' memo of spreadItems holding the layout and picture), as the view follows (a mark changed by a key,
    // the cap emptying the pane under the pointer).)
    S.call(v === pane ? w.roots[1] : w.roots[0], "event", cx => { v.momentOf(K1); v.spreadHover(K1, `insp-proc:${K1}`, cx); v.spreadItems(K1); });
    assert(v.histIdx?.pic === v.pic && v.spreadMemo?.pic === v.pic && v.spreadMemo?.L === v.L && v.spread?.pid === K1, `(${who}: a moment and a spread of kiro made: ${v.histIdx?.pic === v.pic} ${v.spreadMemo?.L === v.L} ${v.spread?.pid})`);
    // (In a function of its own: no local of the check's holds them.)
    const refs = (() => ({ pic: new WeakRef(v.pic), L: new WeakRef(v.L), H: new WeakRef(v.filters.health), ix: new WeakRef(v.filters.health.tv) }))();
    if (v === pane) w.h.shared.set("comet.panes", { ...w.h.shared.get("comet.panes"), tok1: { pane: "p50", beside: "p1", ...(api ? { point: "sp2" } : {}) } });
    else w.h.shared.set("comet.mark", null);
    S.call(v === pane ? w.roots[1] : w.roots[0], "event", cx => v.follow(cx));
    // (Not drawn from now (its tab no longer shown, say): nothing of its render makes its places or memos again.)
    const drawnRoots = w.roots;
    if (who.endsWith("not drawn")) w.roots = w.roots.filter(r => r.monitor !== v);
    for (let i = 0; i < 20; i++) await w.all(20);
    if (api) {
      for (let i = 0; i < 60 && v.pic?.space?.id !== "sp2"; i++) await w.all(20);
      assert.deepEqual([v.space?.id ?? null, v.pic?.space?.id ?? null, other.space?.id], ["sp2", "sp2", RIFT], `${who}: it draws api, the other view still rift`);
    } else assert.deepEqual([v.space ?? null, v.pic ?? null, other.space?.id], [null, null, RIFT], `${who}: it shows nothing, the other view still rift`);
    // (Past the spread's dwell (SPREAD_DWELL_MS): none kept, none out over the space now shown.)
    for (let i = 0; i < 20; i++) await w.all(20);
    assert(v.spread == null && !v.spreadHot(), `${who}: no spread of rift's comet row kept, none out (${JSON.stringify(v.spread ?? null)}, ${v.spreadHot()?.length ?? null} places spread)`);
    w.core.push(s[2]); for (let i = 0; i < 40 && other.pic?.seq !== 3; i++) await w.all(20);
    w.core.push(s[3]); for (let i = 0; i < 40 && other.pic?.seq !== 4; i++) await w.all(20);
    await w.all(50);
    assert.equal(other.pic?.seq, 4, `${who}: the other view takes two more pictures of rift`);
    for (let i = 0; i < 4; i++) { await new Promise(r => setImmediate(r)); gc(); }
    const left = Object.entries(refs).filter(([, r]) => r.deref() !== undefined).map(([k]) => k);
    assert.deepEqual(left, [], `${who}: its rift picture, layout, Health and index let go (left: ${left})`);
    noErrors(w);
    for (const r of drawnRoots) await S.closeCopy(r);
    main.forgetFeeds?.();
  }
  pass("24: a view that follows to no space (a pane emptied, the layout's mark cleared, a pane emptied and then not drawn) or to another space (a pane moved to api, its comet of kiro's id), a live comet's moment and its row's spread made before, lets go of its space's picture, layout, Health and that Health's index and keeps no spread, none out over api, while the other view takes two more pictures");
}

// ---- 17. A hot reload while a view's apply of the space's Book goes on ---------------------------------------------------
// ((SHARE-2Cd) Herdr swaps a reload's old views out without their close() (watch.rs:571-582) and names every module of the
// new build its own (mod.rs:5536), so the new build's views hold Feeds and Books of their own; the build before's Feeds
// are let go at the new build's first render (feedsTakeOver): nothing of the old apply reaches them. Last: the sections
// before run in this build.)
if (on(17)) {
  const { readdirSync, mkdirSync, copyFileSync } = await import("node:fs"), { join, dirname } = await import("node:path"), { fileURLToPath, pathToFileURL } = await import("node:url");
  main.forgetFeeds?.();
  const w = await views(1), T = H().clock, s = series(9, T);
  await play(w, s.slice(0, 3));
  const B = w.mons()[0].book, F = w.mons()[0].feed, st = holdApply(B);
  w.core.push(again(s[2], 4, 200));
  for (let i = 0; i < 40 && st.job === null; i++) await w.all(10);
  assert(st.job, "(the apply of picture 4 held mid-way)");
  // (The reload: the old copies swapped out, no close(); the new build's own modules.)
  for (const r of w.roots) dropCopy(w, r, false);
  st.undo();
  const dir = dirname(fileURLToPath(modFile("main"))), d = `${dir}-share2cd`;
  mkdirSync(d, { recursive: true });
  for (const f of readdirSync(dir)) if (f.endsWith(".mjs")) copyFileSync(join(dir, f), join(d, f));
  const next = await import(pathToFileURL(join(d, "main.mjs")).href);
  const lay = S.open(next.default, {}), pane = S.open(next.default, { dock: "tok1" });
  // (The world's own list of roots, which its frames draw and its mons() reads.)
  w.roots.splice(0, w.roots.length, lay, pane);
  for (const r of w.roots) S.draw(r);
  await w.all(50);
  const ms = w.mons(), b0 = ms.map(m => m.feedBusies ?? 0);
  for (const p of s.slice(4)) { w.core.push(p); for (let i = 0; i < 100; i++) await w.all(10); }
  const seqs = ms.map(m => m.pic?.seq), busies = ms.map((m, i) => (m.feedBusies ?? 0) - b0[i]);
  assert(seqs.every(q => q === 9) && busies.every(n => n === 0) && ms.every(m => m.book && m.book !== B && m.feed !== F) && F.book === null,
    `a hot reload mid-apply: the new build's views drew seq ${seqs.join("/")} (pushed up to 9), busy waits ${busies.join("/")}, Books of their own (${ms.every(m => m.book && m.book !== B)}); the build before's Feed let go (its Book ${F.book === null ? "dropped" : "kept"}; the held job still on the old Book: ${B.job === st.job})`);
  noErrors(w);
  for (const r of w.roots) await S.closeCopy(r);
  pass("17: a hot reload while a view's apply goes on: the new build's views hold Feeds of their own and draw every picture; the build before's Feed (and the job on its Book) let go at the take-over");
}

console.log(`share2c: ${passed} PASS`);
process.exit(0);
