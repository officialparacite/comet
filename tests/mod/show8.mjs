// Part SHOW-M8 (Dec 13 2026): the review of SHOW-M7 (semantic-review/2026-12-13-pr-comet-show-mod7.md), and the badge's
// seconds from the engine (changes-protocol.md's last section). Each section fails on 888bf9e (SHOW-M7's head:
// COMET_MOD=<its mod/mods/comet>) but 7, a guard of chipClick's fallbacks (888bf9e has them; its planted bugs are in
// muts-show8.json):
//    1. (finding 1) below wide a chip's click lights the files strip's chip in its first frame, before the layout's turn;
//    2. (finding 2) a staged picture whose visible set was made before the click begins again with the new chips, so its
//       commit between the click's two turns keeps the click's dims and cables;
//    3. (finding 2) a staged relayout begun before the click is let go, so nothing turns back between the turns;
//    4. (finding 3) a second turn that throws leaves no lensNow: the dims are the drawn tree's;
//    5. (finding 4) the flow's first layout of a space starts each kind's level at its target: the monitor opened on a
//       space whose chips were kept, and moved to such a space, hold the first picture's left-out touches;
//    6. (finding 4) a touch with no kind (an older engine's trail) is held under a lens;
//    7. (finding 5) chipClick's fallbacks: a search, typing, tracking, LiveCounts of a staged picture or of a staged
//       relayout's clock take the click's one-turn path;
//    8. (finding 6) ⚠'s count: the alerts' files sorted out once a picture, only the lives pass a layout;
//    9-13. the badge's seconds from the engine (lag_s): 9 the badge counts 2..10 and back from lag_s alone, each second
//       once, and every --changes call sends --lag-drawn with what the view drew; 10 two views of one space, each
//       answered by what it drew; 11 a hidden view; 12 the badge clears at once when the lag ends in a quiet stretch;
//       13 late copies use behind_ms during the 200 ms rise, when lag_s is still 0.
//   node tests/mod/show8.mjs        (SHOW8_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, opv, loadMod, riftSpace, modFile } from "./harness.mjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
await loadMod();
const RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const ONLY = process.env.SHOW8_ONLY ? Number(process.env.SHOW8_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const H = () => globalThis.__cometHost;
const clone = x => JSON.parse(JSON.stringify(x));
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false };
}
const entry = (path, who, o = {}) => { const top = who.reduce((a, w) => w[3] >= a[3] ? w : a); return { path, did: top[1], last: top[3], score: 1, who, ...o }; };
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: o.space ?? { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [],
    unseen: o.unseen ?? (o.alerts ?? []).length, hidden_reads: 0, missed: 0, ...(o.more ?? {}) };
}
const K = "1@1/kiro", N = "2@1/nvim";
const here = new URL(".", import.meta.url).pathname, SCENE = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const scenePic = (i = SCENE.length - 1) => ({ ...clone(SCENE[i]), comet: 1, kind: "picture" });
const LN = await import(modFile("lens"));
// (The processes' dims as the Inspector draws them now, and the cables' lens targets.)
const dimsOf = m => { const d = m.lensDim(); return new Map((m.L?.comets ?? []).map(c => [c.id, d(c.id)])); };
const cablesOf = m => new Map((m.flow?.cables ?? []).map(c => [c.id, c.kTo ?? 1]));
// (A click's first turn alone, as GPUI delivers it: the press and the click, no frame.)
const clickOnly = (w, id) => { const t = w.tree(), n = w.byId(id, t); if (!n) throw new Error(`nothing drawn with id ${id}`); w.bubble(n, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} }, t); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, t); };
const chip = (w, k) => S.call(w.root, "event", cx => w.monitor().act.chip(k, cx));
// (The scene's monitor at size W x HH, its layouts counted.)
async function sceneWorld(W = 1920, HH = 1080, o = {}) {
  const w = await world({ pics: o.pics ?? [scenePic()], size: [W, HH], ...(o.world ?? {}) }), m = w.monitor();
  await w.frame(5); await w.resize(W, HH); await w.frame(5);
  m.lays = 0;
  const tl = m.treeLay; m.treeLay = (...a) => { m.lays++; return tl.apply(m, a); };
  return { w, m };
}

// ---- 1. Below wide the clicked chip lights in the click's first frame (finding 1, Medium) ------------------------------
if (on(1)) {
  for (const [what, W, HH, props] of [["the own layout at 1440 x 900", 1440, 900, {}], ["a pane 900 px wide", 900, 760, { space: RIFT, dock: true }]]) {
    const { w, m } = await sceneWorld(W, HH, { world: { props } });
    assert(m.geo?.tier && m.geo.tier !== "wide" && w.byId("strip-kind:read") && !w.byId("top-kind:read"), `${what}: (the chips in the files strip: tier ${m.geo?.tier})`);
    const b0 = opv(w.byId("strip-kind:read"), "border_color"), L0 = m.L, n0 = m.lays;
    clickOnly(w, "strip-kind:read");
    await w.frame();
    const b1 = opv(w.byId("strip-kind:read"), "border_color");
    assert(m.clickRest && m.L === L0 && m.lays === n0, `${what}: (the first frame, before the layout's turn)`);
    await S.advance(0); await w.frame();
    const b2 = opv(w.byId("strip-kind:read"), "border_color");
    assert(m.lays === n0 + 1 && !m.clickRest && m.L.lens?.key, `${what}: (the second turn laid it out)`);
    assert(b2 !== b0, `${what}: (lit after the click: ${b0} -> ${b2})`);
    assert.equal(b1, b2, `${what}: the strip's chip lit in the click's first frame, with the dims (888bf9e: ${b0} until the layout's turn)`);
    // (And back off: unlit in its first frame too.)
    clickOnly(w, "strip-kind:read");
    await w.frame();
    assert.equal(opv(w.byId("strip-kind:read"), "border_color"), b0, `${what}: turned off, unlit in its first frame`);
    await S.advance(0); await w.frame();
    noErrors(w);
  }
  pass("1: below wide (the own layout at 1440 px, a 900 px pane) a chip's click lights the files strip's chip in its first frame, with the dims, before the layout's turn; turned off, unlit at once too");
}

// ---- 2. A staged picture between the click's two turns (finding 2, Medium) ---------------------------------------------
if (on(2)) {
  const { w, m } = await sceneWorld(1920, 1080, { pics: [scenePic(SCENE.length - 2)] });
  const next = scenePic(); next.seq = m.pic.seq + 1;
  m.workWas = 50;
  w.core.push(next);
  for (let i = 0; i < 400 && !m.stage?.vis; i++) await S.advance(1);
  assert(m.stage && !m.stage.relay && m.stage.vis && m.pic.seq === next.seq - 1, "(a staged picture, its visible set made with no chip on)");
  chip(w, "read");
  const atClick = dimsOf(m), dimmed = [...atClick.values()].filter(v => v < 1).length;
  assert(m.clickRest && dimmed > 0, `(the click's first turn: ${dimmed} processes dimmed)`);
  // (Herdr runs the due timers before the next frame: the stages go on, 1 ms apart, to the commit.)
  for (let i = 0; i < 400 && m.stage; i++) await S.advance(1);
  assert(m.pic.seq === next.seq && m.clickRest, `(the staged picture committed before the second turn: seq ${m.pic.seq}, second turn ${m.clickRest ? "waiting" : "run"})`);
  const want = m.filters.lens(m.pic)?.key ?? null;
  assert.equal(m.L.lens?.key ?? null, want, `the staged picture laid out with the chips as clicked (888bf9e: ${m.L.lens?.key ?? null}, the old chips)`);
  const now = dimsOf(m), back = [...now].filter(([id, v]) => atClick.has(id) && v !== atClick.get(id));
  assert.deepEqual(back, [], `no process's dim turned back by the commit (888bf9e: ${back.length})`);
  for (const [id, k] of cablesOf(m)) assert.equal(k, m.L.bright.has(id) ? 1 : 0, `${id}'s cable's target the clicked chips' after the commit`);
  await w.frame(); await S.advance(0); await w.frame();
  assert(m.lensNow === null && !m.clickRest && (m.L.lens?.key ?? null) === want, "(the second turn)");
  assert.deepEqual([...dimsOf(m)].filter(([id, v]) => now.has(id) && v !== now.get(id)), [], "the second turn's layout keeps them");
  noErrors(w);
  pass(`2: a staged picture whose visible set was made before a chip's click begins again with the new chips: committed between the turns, its layout has the clicked lens, no dim or cable turns back (${dimmed} dimmed)`);
}

// ---- 3. A staged relayout between the click's two turns (finding 2) ----------------------------------------------------
if (on(3)) {
  const { w, m } = await sceneWorld();
  m.layWas = 50;
  S.call(w.root, "event", cx => m.relaySoon(cx));
  for (let i = 0; i < 400 && !m.stage?.vis; i++) await S.advance(1);
  assert(m.stage?.relay && m.stage.vis, "(a staged relayout, its visible set made with no chip on)");
  const L0 = m.L;
  chip(w, "read");
  const atClick = dimsOf(m), cab = cablesOf(m), dimmed = [...atClick.values()].filter(v => v < 1).length;
  assert(dimmed > 0, `(${dimmed} dimmed at the click)`);
  for (let i = 0; i < 400 && m.stage; i++) await S.advance(1);
  assert(m.clickRest, "(the second turn not run yet)");
  assert(m.L === L0, `the staged relayout made with the old chips let go, not committed (888bf9e: committed, its lens ${m.L.lens?.key ?? null})`);
  assert.deepEqual([...dimsOf(m)].filter(([id, v]) => v !== atClick.get(id)), [], "no dim turned back");
  assert.deepEqual([...cablesOf(m)].filter(([id, k]) => k !== cab.get(id)), [], "no cable's target turned back");
  await w.frame(); await S.advance(0); await w.frame();
  assert(m.lensNow === null && m.L.lens?.key === "read", "(the second turn: the layout with the clicked lens)");
  noErrors(w);
  pass("3: a staged relayout begun before a chip's click is let go at the click (its refresh drawn), so nothing turns back between the turns; the second turn lays it out with the clicked lens");
}

// ---- 4. A second turn that throws (finding 3) ---------------------------------------------------------------------------
if (on(4)) {
  const { w, m } = await sceneWorld();
  const L0 = m.L;
  chip(w, "read");
  await w.frame();
  assert(m.clickRest?.armed && m.lensNow, "(the first frame drawn, the second turn asked for)");
  const lay = m.treeLay;
  m.treeLay = () => { m.treeLay = lay; throw new Error("planted: the layout failed"); };
  await S.advance(0);
  const errs = w.h.errors.splice(0);
  assert(errs.some(e => /planted/.test(String(e?.message))), `(the second turn threw: ${errs.map(e => e?.message)})`);
  assert(m.lensNow === null && !m.clickRest, `lensNow let go before the layout (888bf9e: ${m.lensNow ? "kept" : "gone"})`);
  assert(m.L === L0, "(the tree kept the old chips' rows)");
  await w.frame();
  assert.deepEqual([...dimsOf(m)].filter(([id, v]) => v !== LN.lensLevel(L0, id)), [], "the dims are the drawn tree's (none dimmed: no lens laid out)");
  // (The next change lays out as before.)
  chip(w, "read"); await w.frame(); await S.advance(0); await w.frame();
  assert(m.lensNow === null && m.L !== L0 && (m.L.lens?.key ?? null) === (m.filters.lens(m.pic)?.key ?? null), "the next click lays out as before");
  noErrors(w);
  pass("4: a chip's second turn that throws leaves no lensNow: the dims are the drawn tree's, no layout kept alive; the next click lays out");
}

// ---- 5-6. The kinds' levels at the flow's first layout of a space (finding 4) -------------------------------------------
// (Kiro read src/r.rs and wrote src/w.rs, just before picture SEQ at T.)
const rwPic = (seq, T, o = {}) => picture(seq, T, [proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/w.rs", places: [["src/r.rs", "read", T - 300], ["src/w.rs", "write", T - 200]] })],
  [entry("src/r.rs", [[K, "read", 1, T - 300]]), entry("src/w.rs", [[K, "write", 1, T - 200]])], o);
const flowSays = m => {
  const Fl = m.flow, row = p => m.L?.rowOf?.get(p);
  return { write: Fl.kl.write ? Fl.lensAt(Fl.kl.write, Fl.now) : null, held: Fl.held.flatMap(b => b.list.map(t => `${t.did} ${t.path}`)),
    wRipple: Fl.ripples.some(r => r.path === "src/w.rs" || (row("src/w.rs") !== undefined && r.key === row("src/w.rs"))), rRipple: Fl.ripples.some(r => r.path === "src/r.rs") };
};
if (on(5)) {
  {
    // (5a: the monitor opened on a space whose chips were left on: "Only read" kept in comet.place.)
    const w = await world({ pics: [], history: 300, shared: { [`comet.place.${RIFT}`]: { kinds: ["read"] } } }), m = w.monitor();
    await w.frame(100);
    assert.deepEqual(m.filters.kinds, ["read"], "(the space's chips restored)");
    w.core.push(rwPic(1, H().clock + 50));
    for (let i = 0; i < 20 && m.pic?.seq !== 1; i++) await w.frame(20);
    const s = flowSays(m);
    assert.equal(m.L.lens?.key, "read", "(the first layout under Only read)");
    assert.equal(s.write, 0, `written's level at its target from the first layout (888bf9e: ${s.write}, fading from 1)`);
    assert(s.held.includes("write src/w.rs") && !s.wRipple, `the write left out is held, not rippled (${JSON.stringify(s)})`);
    assert(s.rRipple, "the read ripples");
    noErrors(w);
  }
  {
    // (5b: moved to such a space: rift shown with no chip on, then beta, whose chips were left at Only read.)
    const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
    const w = await world({ spaces: [riftSpace(), BETA], pics: [], history: 300, opened: [RIFT, "sp2"], shared: { "comet.place.sp2": { kinds: ["read"] } } }), m = w.monitor();
    await w.frame(100);
    w.core.push(rwPic(1, H().clock + 50));
    for (let i = 0; i < 20 && m.pic?.seq !== 1; i++) await w.frame(20);
    assert(m.space?.id === RIFT && !m.filters.kinds && flowSays(m).wRipple, "(rift first, no chip on: its write ripples)");
    await w.frame(2000);
    w.core.bySpace = { sp2: [rwPic(1, H().clock + 50, { space: { id: "sp2", name: "beta", folder: BETA.folder } })] };
    S.setShared("comet.mark", { space: "sp2", at: H().clock });
    for (let i = 0; i < 30 && !(m.space?.id === "sp2" && m.pic?.space?.id === "sp2"); i++) await w.frame(20);
    assert(m.space?.id === "sp2" && m.pic?.space?.id === "sp2" && m.L.lens?.key === "read", `(beta shown under its kept Only read: ${m.space?.id} ${m.L?.lens?.key})`);
    const s = flowSays(m);
    assert.equal(s.write, 0, `written's level at its target from beta's first layout (888bf9e: ${s.write})`);
    assert(s.held.includes("write src/w.rs") && !s.wRipple, `beta's write held, not rippled (${JSON.stringify(s)})`);
    noErrors(w);
  }
  pass("5: the flow's first layout of a space starts each kind's level at its target: the monitor opened on a space whose chips were kept, and moved to such a space, hold the first picture's left-out touches");
}
if (on(6)) {
  // (An older engine: no places, a trail; its touches have no kind. Under Only read one is held, as before SHOW-M7.)
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T1 = H().clock + 50;
  w.core.push(rwPic(1, T1));
  for (let i = 0; i < 20 && m.pic?.seq !== 1; i++) await w.frame(20);
  await w.click("top-kind:read");
  await w.frame(600); await w.frame();
  assert.equal(m.L.lens?.key, "read", "(Only read)");
  const T2 = H().clock + 50, p2 = rwPic(2, T2);
  p2.procs[0].trail = [["src/r.rs", T1 - 300], ["src/w.rs", T1 - 200], ["src/t.rs", T2 - 100]];
  delete p2.procs[0].places;
  p2.files.push(entry("src/t.rs", [[K, "write", 1, T2 - 100]]));
  w.core.push(p2);
  for (let i = 0; i < 20 && m.pic?.seq !== 2; i++) await w.frame(20);
  const pr = m.pic.procs.find(p => p.id === K);
  assert(pr && !Array.isArray(pr.places), `(kiro's entry has no places: ${JSON.stringify(pr?.places)})`);
  const Fl = m.flow, held = Fl.held.flatMap(b => b.list.map(t => `${t.did} ${t.path}`)), row = m.L.rowOf.get("src/t.rs");
  assert(held.includes("null src/t.rs"), `the touch with no kind held under Only read (888bf9e: rippled at full level; held ${JSON.stringify(held)})`);
  assert(!Fl.ripples.some(r => r.path === "src/t.rs" || (row !== undefined && r.key === row && r.did === null)), "and not rippled");
  noErrors(w);
  pass("6: a touch with no kind (an older engine's trail, no places) is held under a lens, never rippled at full level");
}

// ---- 7. chipClick's fallbacks: the click's one-turn path (finding 5) -----------------------------------------------------
if (on(7)) {
  const { w, m } = await sceneWorld();
  const oneTurn = async (what, k = "read") => {
    const n0 = m.lays;
    chip(w, k);
    assert(m.lays === n0 + 1 && m.lensNow === null && !m.clickRest, `${what}: the click laid out in its own turn (${m.lays - n0} layouts, second turn ${m.clickRest ? "armed" : "none"})`);
    await w.frame(); await S.advance(0); await w.frame();
  };
  const twoTurns = async (what, k = "read") => {
    const n0 = m.lays;
    chip(w, k);
    assert(m.lays === n0 && m.lensNow && m.clickRest, `${what}: in two turns`);
    await w.frame(); await S.advance(0); await w.frame();
    assert(m.lays > n0 && m.lensNow === null && (m.L.lens?.key ?? null) === (m.filters.lens(m.pic)?.key ?? null), `${what}: (the second turn)`);
  };
  await twoTurns("(no fallback)");
  await twoTurns("(no fallback, back off)");
  // (A search: brightUnder knows no search.)
  S.call(w.root, "event", cx => m.filters.setText("kiro", cx));
  await w.frame(); await w.frame(100);
  assert.equal(m.filters.good, "kiro", "(a search)");
  await oneTurn("a search"); await oneTurn("a search, back off");
  S.call(w.root, "event", cx => m.filters.setText("", cx));
  await w.frame(100);
  // (Typing in the search bar.)
  S.call(w.root, "event", cx => m.filters.focus(cx));
  await w.frame();
  assert(m.filters.typing, "(typing)");
  await oneTurn("typing"); await oneTurn("typing, back off");
  m.filters.typing = false;
  await w.frame();
  // (A terminal tracked.)
  S.setShared("comet.track", { space: m.space.id, terminal: "w1:p1", label: "kiro", at: H().clock });
  await w.frame();
  assert(m.tracked(), "(tracking)");
  await oneTurn("tracking"); await oneTurn("tracking, back off");
  S.setShared("comet.track", null);
  await w.frame(100);
  await twoTurns("(none again)"); await twoTurns("(none again, back off)");
  // (LiveCounts holding a staged picture: its counts stage ran, its commit not yet.)
  const next = scenePic(SCENE.length - 2); next.seq = m.pic.seq + 1;
  m.workWas = 50;
  w.core.push(next);
  for (let i = 0; i < 400 && !(m.stage && !m.stage.relay && m.stage.times.some(t => t[0] === "counts")); i++) await S.advance(1);
  assert(m.stage && m.stage.times.some(t => t[0] === "counts") && m.liveCounts.pic !== m.pic, "(LiveCounts holds the staged picture)");
  await oneTurn("LiveCounts of a staged picture");
  for (let i = 0; i < 400 && m.stage; i++) await S.advance(1);
  await w.frame(100);
  await twoTurns("(back off, the staged picture taken)");
  // (LiveCounts at a staged relayout's clock: its counts stage ran, its commit not yet.)
  m.layWas = 50;
  await S.advance(5);
  S.call(w.root, "event", cx => m.relaySoon(cx));
  for (let i = 0; i < 400 && !(m.stage?.relay && m.stage.times.some(t => t[0] === "counts")); i++) await S.advance(1);
  assert(m.stage?.relay && m.liveCounts.pic === m.pic && m.liveCounts.now !== m.L.now, `(LiveCounts at the staged relayout's clock: ${m.liveCounts.now} vs ${m.L.now})`);
  await oneTurn("LiveCounts at another clock");
  for (let i = 0; i < 400 && m.stage; i++) await S.advance(1);
  noErrors(w);
  pass("7: chipClick's fallbacks take the one-turn path: a search, typing, tracking, LiveCounts holding a staged picture or a staged relayout's clock");
}

// ---- 8. ⚠'s count: the alerts' files sorted out once a picture (finding 6) -----------------------------------------------
const SECRET = "/Users/x/.ssh/id_rsa", SECRET2 = "/Users/x/.aws/credentials", SEEN_LIVE = "/Users/x/.config/gh/hosts.yml", SEEN_OLD = "/Users/x/.netrc";
function alertScene(T, seq, o = {}) {
  const p = rwPic(seq, T);
  p.outside = [entry(SECRET, [[K, "read", 3, T - 90_000]], { sensitive: true }), entry(SECRET2, [[N, "read", 1, T - 60_000]], { sensitive: true }),
    entry(SEEN_LIVE, [[K, "write", 2, T - (o.liveAgo ?? 2000)]], { sensitive: true }), entry(SEEN_OLD, [[N, "read", 1, T - 300_000]], { sensitive: true })];
  p.alerts = [{ path: SEEN_OLD, proc: N, at: T - 300_000 }, { path: SEEN_LIVE, proc: K, at: T - 200_000 }, { path: SECRET, proc: K, at: T - 120_000 },
    { path: SECRET, proc: K, at: T - 100_000 }, { path: SECRET, proc: K, at: T - 90_000 }, { path: SECRET2, proc: N, at: T - 60_000 }];
  p.unseen = o.unseen ?? 4;
  return p;
}
if (on(8)) {
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  w.core.push(alertScene(H().clock + 50, 1));
  for (let i = 0; i < 20 && m.pic?.seq !== 1; i++) await w.frame(20);
  await w.frame();
  const chipN = () => text(w.byId("top-kind:alert"));
  assert.equal(chipN(), "3", "(id_rsa, credentials, hosts.yml)");
  const A0 = m.alertsFor, P0 = A0?.P;
  assert(P0 && P0.unseen instanceof Set && Array.isArray(P0.rest), `(the alerts' files kept with the count: ${JSON.stringify(Object.keys(A0 ?? {}))})`);
  // (A relayout of the same picture, hosts.yml's row still living: the same files, not sorted out again.)
  S.call(w.root, "event", cx => { m.relayout(); m.refresh({ top: true, map: true, insp: true, hint: true }, cx); });
  await w.frame();
  assert(m.alertsFor.L !== A0.L && m.alertsFor.p === A0.p, "(a new layout of the same picture)");
  assert.equal(m.alertsFor.P, P0, "the alerts' files kept for the picture: not sorted out again at a layout");
  assert.equal(chipN(), "3", "the count the same");
  // (hosts.yml's row dies: a death's layout of the same picture counts 2, with the same files.)
  await w.frame(9000); await w.frame(); await w.frame();
  assert(m.alertsFor.p === A0.p && m.alertsFor.P === P0, "(the death's layouts: the same picture, the same files)");
  assert.equal(chipN(), "2", "the lives pass runs at every layout: hosts.yml's row gone, 2");
  // (A new picture, all seen but hosts.yml written again: new files sorted out.)
  w.core.push(alertScene(H().clock + 50, 2, { unseen: 0, liveAgo: 500 }));
  for (let i = 0; i < 20 && m.pic?.seq !== 2; i++) await w.frame(20);
  await w.frame();
  assert(m.alertsFor.P !== P0 && m.alertsFor.P.unseen.size === 0, "a new picture's alerts' files sorted out again");
  assert.equal(chipN(), "1", "all seen: hosts.yml alone, its row living");
  noErrors(w);
  pass("8: ⚠'s count keeps the alerts' files a picture (no sort of every alert at a layout); the lives pass runs at every layout; a new picture's files sorted out again");
}

console.log(`show8: ${passed} passed`);
