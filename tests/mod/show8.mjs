// Part SHOW-M8 (Dec 13 2026): the review of SHOW-M7 (semantic-review/2026-12-13-pr-comet-show-mod7.md), and the badge's
// seconds from the engine (changes-protocol.md's last section). Each section fails on 888bf9e (SHOW-M7's head:
// COMET_MOD=<its mod/mods/comet>) but 7 and 14, guards (888bf9e has chipClick's fallbacks, and drew a new picture's lag
// with its commit by behind_ms; their planted bugs are in muts-show8.json):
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
//       13 late copies use behind_ms during the 200 ms rise, when lag_s is still 0; 14 a new picture's own lag_s drawn
//       in its commit's frame; 15 with frames 16 ms apart, one answer for the lag a badge change (the loop asks once the
//       bar drew them).
//   16. ((MERGE-2M) the lead's call on SHOW-M8's question) a view shown again after a hidden spell asks comet-core at once,
//       so its badge says comet-core's seconds within an answer, not the hidden spell's (fails on 72a4f4c). ((MOD-2C2) 16d
//       with a costly picture's pace ahead; 16e a docked pane shown again by its tab and by its layout (fails on f238fa4).)
//   18. ((MOD-2C2, REV-MOD-2C1 finding 4) fail() and follow() let go of ⚠'s memo with the picture (fails on f238fa4).
//   19. ((FIX-2Cy5, the continuation's step 2) a chip's click after a staged picture's counts stage draws the click's lens's
//       layout and its counts (the files head's, the strip's) from its first frame to the staged commit (fails on 5e8a2875).
//   20. ((FIX-2Cy6, item 1; REV-FIX-2Cy5's Low 1) a second chip click after the first click's one turn in a stage (the
//       stage marked to begin again, or begun again before its counts stage) takes its two turns: no layout in its own turn,
//       its chip and dims in its first frame, as on 07b961eb (fails on c7633d40: its one turn, the whole layout first).
//   node tests/mod/show8.mjs        (SHOW8_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, opv, loadMod, riftSpace, modFile, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();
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
  for (const [what, W, HH, props] of [["the own layout at 1440 x 900", 1440, 900, {}], ["a pane 900 px wide", 900, 760, { dock: "tokS" }]]) {
    const { w, m } = await sceneWorld(W, HH, { world: { props, shared: props.dock ? { "comet.panes": { tokS: { pane: "pS", beside: null, point: RIFT } } } : {} } });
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
  // (A staged picture whose counts stage ran, its commit not yet. ((FIX-2Cy5, item 1) The drawn layout's live counts stay
  // the drawn picture's until its commit (main.js countsStage: LiveCounts held the staged picture from its counts stage
  // before). ((FIX-2Cy5, the continuation's step 2) The click still takes its one turn there (main.js chipClick: the
  // stage's countsRan), so its counts land in its first frame, as before item 1 (19 judges them as drawn); the staged
  // picture begins again with the new chips (stage.again).)
  const next = scenePic(SCENE.length - 2); next.seq = m.pic.seq + 1;
  m.workWas = 50;
  w.core.push(next);
  for (let i = 0; i < 400 && !(m.stage && !m.stage.relay && m.stage.times.some(t => t[0] === "counts")); i++) await S.advance(1);
  assert(m.stage && m.stage.times.some(t => t[0] === "counts") && m.liveCounts.pic === m.pic && m.liveCounts.now === m.L.now, "(a staged picture's counts stage ran: the drawn live counts still the drawn picture's)");
  await oneTurn("a staged picture's counts stage ran");
  for (let i = 0; i < 400 && m.stage; i++) await S.advance(1);
  await w.frame(100);
  await twoTurns("(back off, the staged picture taken)");
  // (A staged relayout whose counts stage ran, its commit not yet: likewise, the drawn live counts at the drawn layout's clock,
  // the click's one turn.)
  m.layWas = 50;
  await S.advance(5);
  S.call(w.root, "event", cx => m.relaySoon(cx));
  for (let i = 0; i < 400 && !(m.stage?.relay && m.stage.times.some(t => t[0] === "counts")); i++) await S.advance(1);
  assert(m.stage?.relay && m.liveCounts.pic === m.pic && m.liveCounts.now === m.L.now, `(a staged relayout's counts stage ran: the drawn live counts at the drawn layout's clock: ${m.liveCounts.now} vs ${m.L.now})`);
  await oneTurn("a staged relayout's counts stage ran");
  for (let i = 0; i < 400 && m.stage; i++) await S.advance(1);
  noErrors(w);
  pass("7: chipClick's fallbacks take the one-turn path: a search, typing, tracking, a staged picture's or relayout's counts stage run (which leaves the drawn live counts as they are)");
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
  // ((ALERT-2C) Re-aimed: the files whose rows live, seen or not (031f6248: 3, the unseen alerts' id_rsa and credentials too).)
  assert.equal(chipN(), "1", "(hosts.yml: the one alert's file whose row lives)");
  const A0 = m.alertsFor, P0 = A0?.P;
  assert(P0 && Array.isArray(P0.files) && P0.files.length === 4 && !("unseen" in P0), `(the alerts' files kept with the count: ${JSON.stringify(Object.keys(A0 ?? {}))})`);
  // (A relayout of the same picture, hosts.yml's row still living: the same files, not sorted out again.)
  S.call(w.root, "event", cx => { m.relayout(); m.refresh({ top: true, map: true, insp: true, hint: true }, cx); });
  await w.frame();
  assert(m.alertsFor.L !== A0.L && m.alertsFor.p === A0.p, "(a new layout of the same picture)");
  assert.equal(m.alertsFor.P, P0, "the alerts' files kept for the picture: not sorted out again at a layout");
  assert.equal(chipN(), "1", "the count the same");
  // (hosts.yml's row dies: a death's layout of the same picture counts 0, with the same files.)
  await w.frame(9000); await w.frame(); await w.frame();
  assert(m.alertsFor.p === A0.p && m.alertsFor.P === P0, "(the death's layouts: the same picture, the same files)");
  assert.equal(chipN(), "0", "the lives pass runs at every layout: hosts.yml's row gone, 0");
  // (A new picture, all seen but hosts.yml written again: new files sorted out.)
  w.core.push(alertScene(H().clock + 50, 2, { unseen: 0, liveAgo: 500 }));
  for (let i = 0; i < 20 && m.pic?.seq !== 2; i++) await w.frame(20);
  await w.frame();
  assert(m.alertsFor.P !== P0 && m.alertsFor.P.files.length === 4, "a new picture's alerts' files sorted out again");
  assert.equal(chipN(), "1", "all seen: hosts.yml alone, its row living");
  noErrors(w);
  pass("8: ⚠'s count keeps the alerts' files a picture (no sort of every alert at a layout); the lives pass runs at every layout; a new picture's files sorted out again");
}

// ---- 9-13. The badge's seconds from the engine (changes-protocol.md "The badge's seconds come from the engine") ---------
// (The badge's seconds drawn in tree T, 0 for none; every next call logged with its time, its copy and what that copy drew
// last before it (drawn, set as each copy's frame is drawn).)
const badgeIn = (w, t) => { const b = w.byId("top-behind", t); return b ? Number(text(b).replace(/[^0-9]/g, "")) : 0; };
const lagArg = args => { const i = args.indexOf("--lag-drawn"); return i < 0 ? null : args.slice(i + 1).length ? args[i + 1] : ""; };
async function lagWorld(o = {}) {
  const w = await world({ pics: [], history: 300, ...o }), m = w.monitor();
  await w.frame(100);
  w.core.push(rwPic(1, H().clock + 50));
  for (let i = 0; i < 20 && m.pic?.seq !== 1; i++) await w.frame(20);
  const drawn = new Map(), log = [], ans = w.core.answer.bind(w.core);
  // ((SHOW-M8) A call's copy: the stub's rec.task (crash-fix4's rec.view).)
  w.core.answer = (args, opts, rec) => { const v = rec?.task ?? rec?.view ?? null; if (args[0] === "next") log.push({ at: H().clock, args: [...args], view: v, drew: drawn.get(v) ?? 0 }); return ans(args, opts, rec); };
  const views = [w.root];
  // (A frame of every copy, MS on: each one's badge noted as drawn.)
  // (Calls name their copy (the stub's exec record: the copy's id, viewCopy).)
  const frame = async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); for (const v of views) { S.draw(v); drawn.set(w.h.viewCopy.get(v), badgeIn(w, S.tree(v))); } };
  await frame();
  return { w, m, drawn, log, views, frame };
}
// (The values a list of samples went through, repeats collapsed.)
const runs = xs => xs.filter((x, i) => i === 0 || x !== xs[i - 1]);
// (Every --changes call of copy V asks with --lag-drawn and what V drew last, a whole number; none without --changes.)
function lagCalls(log, v, what) {
  const id = H().viewCopy.get(v), mine = log.filter(c => c.view === id), ch = mine.filter(c => c.args.includes("--changes"));
  assert(ch.length > 3, `${what}: (${ch.length} --changes calls)`);
  for (const c of ch) assert(lagArg(c.args) === String(c.drew), `${what}: a --changes call with --lag-drawn ${lagArg(c.args)}, what it drew last ${c.drew} (888bf9e: none)`);
  for (const c of mine.filter(c => !c.args.includes("--changes"))) assert.equal(lagArg(c.args), null, `${what}: --lag-drawn only with --changes`);
  return ch.length;
}
// (Samples {t, s: the fake's lag_s, b: the badge}: the badge goes through exactly WANT; it never shows seconds the engine
// didn't say within the last second; each of the engine's values shows within 0.8 s of its start.)
function counts(xs, want, what) {
  assert.deepEqual(runs(xs.map(x => x.b)), want, `${what}: the badge's seconds in order, each once`);
  for (const [i, x] of xs.entries()) if (x.b) assert(xs.slice(Math.max(0, i - 10), i + 1).some(y => y.s === x.b), `${what}: ${x.b} s at ${i} is a lag_s comet-core said within the second before it (888bf9e: behind_ms rounded)`);
  for (let i = 1; i < xs.length; i++) if (xs[i].s !== xs[i - 1].s) {
    const v = xs[i].s, j = xs.findIndex((y, k) => k >= i && y.b === v);
    assert(j >= 0 && xs[j].t - xs[i].t <= 800, `${what}: lag_s ${v} drawn ${j < 0 ? "never" : `${xs[j].t - xs[i].t} ms after it`}`);
  }
}
if (on(9)) {
  const { w, m, log, frame } = await lagWorld();
  const xs = [], sample = () => xs.push({ t: H().clock, s: w.core.lagSNow(), b: badgeIn(w, w.tree()) });
  w.core.behind = 1500; await frame(100); sample();
  // (comet-core falls behind a second a second from 1.9 s to 10.9 s, then catches up as fast, then is caught up.)
  for (let i = 0; i <= 90; i++) { w.core.behind = 1900 + 100 * i; await frame(100); sample(); }
  for (let i = 1; i <= 90; i++) { w.core.behind = 10_900 - 100 * i; await frame(100); sample(); }
  w.core.behind = 0;
  for (let i = 0; i < 10; i++) { await frame(100); sample(); }
  counts(xs, [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 9, 8, 7, 6, 5, 4, 3, 2, 0], "up and back");
  const n = lagCalls(log, w.root, "the layout");
  // (Its sentence says the same seconds.)
  w.core.behind = 7600;
  for (let i = 0; i < 20 && badgeIn(w, w.tree()) !== 7; i++) await frame(50);
  await w.hover("top-behind");
  const said = text(w.byId("hint-text"));
  assert(said.startsWith("comet-core is 7 s behind: what you see happened 7 s or more ago"), `the hint line's words: ${said}`);
  assert(m.lagS() === 7 && m.behindMs() === 7600, "(the monitor keeps lag_s and the raw behind_ms)");
  noErrors(w);
  pass(`9: the badge counts 2, 3, ... 10 and back to 2 from comet-core's lag_s alone, each second once and within 0.8 s, gone once caught up; all ${n} --changes calls send --lag-drawn with what the bar drew last; the hint line says the same seconds`);
}
if (on(10)) {
  const { w, log, views, frame } = await lagWorld();
  S.setShared("comet.panes", { tokS: { pane: "pS", beside: null, point: RIFT } });
  const pane = S.open(w.mod.main.default, { dock: "tokS" });
  views.push(pane);
  for (let i = 0; i < 20 && pane.monitor.pic?.seq !== 1; i++) await frame(20);
  assert.equal(pane.monitor.pic?.seq, 1, "(a pane of the same space, its own loop)");
  const xs = new Map(views.map(v => [v, []])), sample = () => { for (const v of views) xs.get(v).push({ t: H().clock, s: w.core.lagSNow(), b: badgeIn(w, S.tree(v)) }); };
  for (let i = 0; i <= 50; i++) { w.core.behind = 1900 + 100 * i; await frame(100); sample(); }
  for (let i = 1; i <= 50; i++) { w.core.behind = 6900 - 100 * i; await frame(100); sample(); }
  w.core.behind = 0;
  for (let i = 0; i < 10; i++) { await frame(100); sample(); }
  const want = [0, 2, 3, 4, 5, 6, 5, 4, 3, 2, 0];
  counts(xs.get(w.root), want, "the layout");
  counts(xs.get(pane), want, "the pane");
  const a = lagCalls(log, w.root, "the layout"), b = lagCalls(log, pane, "the pane");
  const told = new Set(w.core.lagAnswers.map(x => x.view));
  assert(told.has(w.h.viewCopy.get(w.root)) && told.has(w.h.viewCopy.get(pane)), "each view answered for the lag by what it drew");
  noErrors(w);
  pass(`10: two views of one space (the layout and a pane) each count the badge 2..6 and back once a second, each asking with what it drew (${a} and ${b} --changes calls), answered for the lag by its own`);
}
if (on(11)) {
  {
    // (11a: another copy of the monitor in a hidden window, asking every 2 s with nothing drawn (--lag-drawn 0), while this
    // one counts.)
    const { w, frame } = await lagWorld();
    let other = 0, stop = false;
    const sleep = ms => new Promise(r => w.h.timers.push({ at: w.h.clock + ms, sleep: true, view: null, copy: null, fn: r }));
    (async () => { while (!stop) { other++; await w.core.exec(["next", "--space", RIFT, "--after", String(w.core.pictures.at(-1).seq), "--wait", "20", "--changes", "--lag-drawn", "0"], {}, { view: null }); await sleep(2000); } })();
    const xs = [];
    for (let i = 0; i <= 40; i++) { w.core.behind = 1900 + 100 * i; await frame(100); xs.push({ t: H().clock, s: w.core.lagSNow(), b: badgeIn(w, w.tree()) }); }
    for (let i = 1; i <= 40; i++) { w.core.behind = 5900 - 100 * i; await frame(100); xs.push({ t: H().clock, s: w.core.lagSNow(), b: badgeIn(w, w.tree()) }); }
    stop = true;
    counts(xs, [0, 2, 3, 4, 5, 4, 3, 2, 0], "beside a hidden copy");
    assert(other >= 3 && other <= 6, `(the hidden copy asked every 2 s and some: ${other} calls)`);
    assert(w.core.lagAnswers.some(x => x.view === null && x.drawn === 0), "the hidden copy answered by what it drew (nothing)");
    noErrors(w);
  }
  {
    // (11b: this copy's window hidden for 4 s while the lag goes up: it asks every 2 s and some with what it drew before;
    // shown again, its badge says comet-core's seconds within a second.)
    const { w, m, log, frame } = await lagWorld();
    w.core.behind = 4500;
    for (let i = 0; i < 20 && badgeIn(w, w.tree()) !== 4; i++) await frame(50);
    assert.equal(badgeIn(w, w.tree()), 4, "(4 s behind)");
    w.h.win = { visible: false };
    const from = log.length, t0 = H().clock;
    for (let i = 0; i < 40; i++) { w.core.behind = 4500 + 100 * i; await S.settle(); await S.advance(100); await S.settle(); }
    const hidden = log.slice(from).filter(c => c.args.includes("--changes"));
    assert(hidden.length >= 1 && hidden.length <= 3, `hidden 4 s: asked about every 2 s (${hidden.length} calls)`);
    for (const c of hidden) assert.equal(lagArg(c.args), "4", "each with the seconds drawn before it hid");
    assert(m.lagS() >= 6, `(the answers taken meanwhile: lag_s ${m.lagS()})`);
    w.h.win = { visible: true };
    const t1 = H().clock;
    // (Its first frame draws the seconds taken while hidden; the hidden pace's sleep (2 s) and the tick (0.5 s) bound when
    // comet-core's own come.)
    await frame();
    const first = badgeIn(w, w.tree());
    assert(first >= 6 && first <= w.core.lagSNow(), `shown again, its first frame draws the seconds taken while hidden (${first}; comet-core says ${w.core.lagSNow()})`);
    let ok = null;
    for (let i = 0; i < 60 && ok === null; i++) { await frame(50); if (badgeIn(w, w.tree()) === w.core.lagSNow()) ok = H().clock - t1; }
    assert(ok !== null && ok <= 2600, `then comet-core's seconds (${w.core.lagSNow()}) ${ok === null ? "never" : `${ok} ms on`}, within the hidden pace and the tick (hidden ${t1 - t0} ms)`);
    noErrors(w);
  }
  pass("11: a hidden copy of the monitor asking every 2 s with nothing drawn leaves this one's badge counting each second once; this copy hidden asks every 2 s with the seconds it drew last, shown again draws those taken while hidden, then comet-core's within its hidden pace and the tick");
}
if (on(12)) {
  const { w, m, frame } = await lagWorld();
  w.core.behind = 5200;
  for (let i = 0; i < 20 && badgeIn(w, w.tree()) !== 5; i++) await frame(50);
  assert.equal(badgeIn(w, w.tree()), 5, "(5 s behind)");
  const seq = m.pic.seq, t0 = H().clock;
  w.core.behind = 300;
  let gone = null;
  for (let i = 0; i < 40 && gone === null; i++) { await frame(25); if (!w.byId("top-behind")) gone = H().clock - t0; }
  assert(gone !== null && gone <= 100, `caught up in a quiet stretch: the badge gone ${gone === null ? "after a second still not" : `${gone} ms on`} (888bf9e: kept until the 20 s wait ran out)`);
  assert.equal(m.pic.seq, seq, "(no new picture: told at the same seq)");
  noErrors(w);
  pass("12: comet-core caught up in a quiet stretch: the badge goes at once, told at the same seq (lag_s 0 is answered without waiting)");
}
if (on(13)) {
  // (A touch 25 s old arriving as comet-core falls 30 s behind: in the 200 ms before lag_s counts, no badge, but behind_ms
  // is raw and the touch is a late row from its arrival.)
  const { w, m, frame } = await lagWorld();
  w.core.behind = 30_000;
  const at = H().clock + 50, t = at - 25_000;
  w.core.push(picture(2, at, [proc(K, "kiro", { agent: "kiro", started: t - 60_000, at: "src/late.rs", places: [["src/late.rs", "write", t]] })], [entry("src/late.rs", [[K, "write", 1, t]])]));
  for (let i = 0; i < 20 && m.pic?.seq !== 2; i++) await frame(10);
  assert(m.pic.seq === 2 && H().clock - w.core.overAt < 200, `(picture 2 in the rise: ${H().clock - w.core.overAt} ms over the line)`);
  assert(m.pic.lag_s === 0 && m.pic.behind_ms === 30_000, `(the answer: lag_s ${m.pic.lag_s}, behind_ms ${m.pic.behind_ms})`);
  assert(!w.byId("top-behind"), "no badge while lag_s is 0 (888bf9e: \"30 s\" from behind_ms)");
  const e = m.pic.files.find(f => f.path === "src/late.rs"), k = m.L.rowOf.get("src/late.rs"), r = k === undefined ? null : m.L.row.get(k);
  assert(e && e.real === t && e.last > t && r?.live, `the late touch's copy from behind_ms: a live row timed by its arrival (${e?.real === t}, ${r?.live})`);
  for (let i = 0; i < 20 && !w.byId("top-behind"); i++) await frame(50);
  assert.equal(text(w.byId("top-behind")), "30 s", "then lag_s counts: \"30 s\"");
  noErrors(w);
  pass("13: in the 200 ms before lag_s counts a lag, no badge, while behind_ms is raw: a touch 25 s old is a late row from its arrival; then the badge says 30 s");
}

if (on(14)) {
  // (comet-core behind while pictures keep coming: a new picture carries its own lag_s, drawn in its commit's frame.)
  const { w, m, frame } = await lagWorld();
  w.core.push({ ...rwPic(2, H().clock + 50), behind_ms: 6400, lag_s: 6 });
  for (let i = 0; i < 20 && m.pic?.seq !== 2; i++) await frame(10);
  assert.equal(m.pic.seq, 2, "(picture 2 taken)");
  assert.equal(badgeIn(w, w.tree()), 6, "a new picture's lag_s drawn in its commit's frame");
  w.core.push({ ...rwPic(3, H().clock + 50), behind_ms: 900, lag_s: 0 });
  for (let i = 0; i < 20 && m.pic?.seq !== 3; i++) await frame(10);
  assert(m.pic.seq === 3 && badgeIn(w, w.tree()) === 0, "and one with lag_s 0 clears it in its commit's frame");
  noErrors(w);
  pass("14: while pictures keep coming, each new picture's own lag_s is drawn in its commit's frame, 0 clearing the badge");
}
if (on(15)) {
  // (Frames 16 ms apart, as Herdr draws them: the loop asks once the bar has drawn new seconds, so comet-core tells each
  // badge change once; asked before the frame, it said the old seconds and was told every change twice.)
  const { w } = await lagWorld();
  const vsync = async ms => { for (let t = 0; t < ms; t += 16) { await S.settle(); await S.advance(16); await S.settle(); S.draw(w.root); } };
  const a0 = w.core.lagAnswers.length, bs = [];
  for (let i = 0; i <= 50; i++) { w.core.behind = 1900 + 100 * i; await vsync(100); bs.push(badgeIn(w, w.tree())); }
  const seen = runs(bs), told = w.core.lagAnswers.slice(a0);
  assert.deepEqual(seen, [0, 2, 3, 4, 5, 6], "(the badge counts 2..6)");
  assert(told.length <= seen.length, `one answer for the lag a badge change: ${told.length} answers for ${seen.length - 1} changes (${JSON.stringify(told.map(x => [x.s, x.drawn]))})`);
  noErrors(w);
  pass(`15: with frames 16 ms apart the loop asks once the bar drew new seconds: ${told.length} answers for the lag for ${seen.length - 1} badge changes`);
}

if (on(16)) {
  // ((MERGE-2M, the lead's call on SHOW-M8's question) A view shown again after a hidden spell asks comet-core at once (the
  // first render after it wakes the loop: askNow), so its badge says comet-core's seconds within an answer. 72a4f4c: the
  // hidden pace's sleep and the tick first (16a: ~2.3 s), or, when the lag came back to the seconds drawn before it hid,
  // the call waiting until its --wait ran out (16b: 20 s).)
  const shownAgain = async (w, log, frame, what, show = () => { w.h.win = { visible: true }; }) => {
    const n0 = log.length, t1 = H().clock;
    show();
    await frame();
    let ok = null;
    for (let i = 0; i < 40 && ok === null; i++) { await frame(50); if (badgeIn(w, w.tree()) === w.core.lagSNow()) ok = H().clock - t1; }
    const first = log.slice(n0).find(c => c.args.includes("--changes"));
    assert(first && first.at - t1 <= 100 && first.args[first.args.indexOf("--wait") + 1] === "0", `${what}: shown again, comet-core asked at once (${first ? `${first.at - t1} ms on, --wait ${first.args[first.args.indexOf("--wait") + 1]}` : "no call"})`);
    assert(ok !== null && ok <= 400, `${what}: then the badge says comet-core's ${w.core.lagSNow()} s ${ok === null ? "not within 2 s" : `${ok} ms on`} (72a4f4c: the hidden sleep and the tick first, or the waiting call's --wait)`);
    return ok;
  };
  // ((MOD-2C2, REV-MOD-2C1 finding 7) A pane's off-screen sleeps: the clock at the loop's entry into each (nav.offScreen
  // runs right before it). into(MS): on to MS ms into the next one.)
  const offSleeps = m => {
    const at = [], os = m.nav.offScreen.bind(m.nav);
    m.nav.offScreen = (...x) => { at.push(H().clock); return os(...x); };
    return {
      at,
      async into(ms, what) {
        const n = at.length;
        for (let i = 0; i < 300 && at.length === n; i++) { await S.settle(); await S.advance(10); await S.settle(); }
        assert(at.length > n, `(${what}: the loop entered a new off-screen sleep)`);
        const left = ms - (H().clock - at[at.length - 1]);
        if (left > 0) { await S.settle(); await S.advance(left); await S.settle(); }
        assert.equal(H().clock - at[at.length - 1], ms, `(${what}: ${ms} ms into that sleep)`);
      },
    };
  };
  let a, b;
  {
    // (16a: hidden while the lag rises; shown 0.2 s after a hidden call was answered, the loop in its 2 s sleep.)
    const { w, m, log, frame } = await lagWorld();
    w.core.behind = 4500;
    for (let i = 0; i < 20 && badgeIn(w, w.tree()) !== 4; i++) await frame(50);
    assert.equal(badgeIn(w, w.tree()), 4, "(16a: 4 s behind)");
    w.h.win = { visible: false };
    for (let i = 0; i < 30; i++) { w.core.behind = 4500 + 100 * i; await S.settle(); await S.advance(100); await S.settle(); }
    const n = w.core.lagAnswers.length;
    for (let i = 0; i < 60 && w.core.lagAnswers.length === n; i++) { await S.settle(); await S.advance(50); await S.settle(); }
    assert(w.core.lagAnswers.length > n, "(16a: a hidden call answered for the lag)");
    await S.settle(); await S.advance(200); await S.settle();
    w.core.behind = 9500;
    assert(m.lagS() !== w.core.lagSNow(), `(16a: comet-core's seconds now (${w.core.lagSNow()}) not those taken while hidden (${m.lagS()}))`);
    a = await shownAgain(w, log, frame, "16a");
    noErrors(w);
  }
  let d;
  {
    // (16d: (MOD-2C2, REV-MOD-2C1 finding 6) as 16a, with the pace a costly last picture leaves (paceOn, paceFrom just
    // before the show, its cost the pace's longest): seenAgain skips that wait too, so the call still goes out at once
    // (f238fa4's skip had no check: the stub's stages cost 0 ms, so paceOn was always false here).)
    const { w, m, log, frame } = await lagWorld();
    w.core.behind = 4500;
    for (let i = 0; i < 20 && badgeIn(w, w.tree()) !== 4; i++) await frame(50);
    w.h.win = { visible: false };
    for (let i = 0; i < 30; i++) { w.core.behind = 4500 + 100 * i; await S.settle(); await S.advance(100); await S.settle(); }
    const n = w.core.lagAnswers.length;
    for (let i = 0; i < 60 && w.core.lagAnswers.length === n; i++) { await S.settle(); await S.advance(50); await S.settle(); }
    await S.settle(); await S.advance(200); await S.settle();
    w.core.behind = 9500;
    m.workWas = 5000; m.paceFrom = Date.now(); m.paceOn = true;
    assert(m.paceLeft() >= 200, `(16d: the pace's wait ahead of the next ask: ${m.paceLeft()} ms)`);
    d = await shownAgain(w, log, frame, "16d");
    noErrors(w);
  }
  {
    // (16b: hidden while the lag goes up to 7 s and back to the 4 s drawn before it hid: the hidden call waits, since
    // comet-core's seconds are those it said it drew.)
    const { w, m, log, frame } = await lagWorld();
    w.core.behind = 4500;
    for (let i = 0; i < 20 && badgeIn(w, w.tree()) !== 4; i++) await frame(50);
    w.h.win = { visible: false };
    for (let i = 0; i <= 30; i++) { w.core.behind = 4500 + 100 * i; await S.settle(); await S.advance(100); await S.settle(); }
    for (let i = 0; i < 60 && m.lagS() < 6; i++) { await S.settle(); await S.advance(100); await S.settle(); }
    w.core.behind = 4500;
    for (let i = 0; i < 40; i++) { await S.settle(); await S.advance(100); await S.settle(); }
    assert(m.lagS() >= 6 && w.core.lagSNow() === 4, `(16b: taken while hidden ${m.lagS()} s, comet-core back at ${w.core.lagSNow()} s)`);
    b = await shownAgain(w, log, frame, "16b");
    noErrors(w);
  }
  let c;
  {
    // (16c: (MOD-2C1, REV-MOD-2C finding 6) a docked pane: off screen while the window is hidden, so its loop asks nothing
    // and sleeps 2 s at a time; shown again 0.3 s into such a sleep, counted from the loop's entry into it ((MOD-2C2,
    // REV-MOD-2C1 finding 7) pinned: before, the phase was whatever the fixed clock gave). 57b3d06: that sleep had no wake
    // and no hidden spell marked, so its old badge stayed up to 2 s and an answer.)
    const { w, m, log, frame } = await lagWorld({ props: { dock: "tokS" }, shared: { "comet.panes": { tokS: { pane: "pS", beside: null, point: RIFT } } } });
    const pin = offSleeps(m);
    w.core.behind = 4500;
    for (let i = 0; i < 20 && badgeIn(w, w.tree()) !== 4; i++) await frame(50);
    assert(m.form === "pane" && badgeIn(w, w.tree()) === 4, `(16c: the pane 4 s behind: ${m.form}, ${badgeIn(w, w.tree())})`);
    w.h.win = { visible: false };
    for (let i = 0; i < 30; i++) { w.core.behind = 4500 + 100 * i; await S.settle(); await S.advance(100); await S.settle(); }
    for (let i = 0; i < 40 && !m.nav.away; i++) { await S.settle(); await S.advance(50); await S.settle(); }
    assert(m.nav.away, "(16c: the pane off screen with the window hidden, its loop sleeping)");
    await pin.into(300, "16c");
    w.core.behind = 9500;
    c = await shownAgain(w, log, frame, "16c");
    noErrors(w);
  }
  let e1, e2;
  {
    // (16e: (MOD-2C2, the lead's item 8) a docked pane off screen with the window shown: first another tab of its space
    // shown, then comet's own layout. Each time shown again 0.3 s into an off-screen sleep: its tab again (Herdr renders a
    // copy whose reads changed: window.rs publish_model -> refresh_snapshot_mods, the pane reads spaces() in onScreen;
    // here a notify), then the tabs' layout again (a layout switch writes shared "layout", and every shared write renders
    // every copy: refresh_mods; here a notify too, the stub renders only a shared value's readers). It asks at once both
    // times, and a render while it's still off screen neither asks nor wakes its loop. f238fa4: the spell was marked only
    // while the window was hidden, so it waited out its sleep, up to 2 s.)
    const tabs = first => [{ id: "tb1", index: 1, name: "1", active: first }, { id: "tb2", index: 2, name: "2", active: !first }];
    const panes = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "p9", terminal: "t9", tab: "tb2", title: "zsh", name: null, focused: false, zoomed: false },
      { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
    const { w, m, log, frame } = await lagWorld({ props: { dock: "tok1" }, panes, focused: { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" }, claim: false, shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } });
    const pin = offSleeps(m), notify = () => S.call(w.root, "event", cx => cx.notify());
    const rift = n => log.filter(x => x.args.includes(RIFT)).length - n;
    // (Off screen by SHOW, then the lag up to BEHIND + 3 s in the dark: the pane asks nothing, its badge stays.)
    const away = async (show, behind, what) => {
      show(); notify();
      for (let i = 0; i < 30; i++) { w.core.behind = behind + 100 * i; await S.settle(); await S.advance(100); await S.settle(); }
      for (let i = 0; i < 40 && !m.nav.away; i++) { await S.settle(); await S.advance(50); await S.settle(); }
      assert(m.nav.away, `(${what}: the pane off screen, its loop sleeping)`);
    };
    w.core.behind = 4500;
    for (let i = 0; i < 20 && badgeIn(w, w.tree()) !== 4; i++) await frame(50);
    assert(m.form === "pane" && m.nav.myPane() === "p50" && badgeIn(w, w.tree()) === 4, `(16e: the pane, p50, 4 s behind: ${m.form}, ${m.nav.myPane()}, ${badgeIn(w, w.tree())})`);
    await away(() => { w.h.spaces = [{ ...riftSpace(), tabs: tabs(false) }]; }, 4500, "16e, another tab shown");
    const n0 = rift(0), s0 = pin.at.length;
    notify(); await frame();
    await S.settle(); await S.advance(20); await S.settle();
    assert(rift(n0) === 0 && pin.at.length === s0, `a render while the pane is still off screen neither asks nor wakes its loop (asks ${rift(n0)}, sleeps begun ${pin.at.length - s0})`);
    await pin.into(300, "16e tab");
    w.core.behind = 9500;
    e1 = await shownAgain(w, log, frame, "16e (its tab shown again)", () => { w.h.spaces = [{ ...riftSpace(), tabs: tabs(true) }]; notify(); });
    await away(() => S.setShared("layout", "comet"), 9500, "16e, comet's own layout shown");
    await pin.into(300, "16e layout");
    w.core.behind = 14500;
    e2 = await shownAgain(w, log, frame, "16e (the tabs' layout shown again)", () => { S.setShared("layout", "main"); notify(); });
    noErrors(w);
  }
  let f1;
  {
    // (16f: (MOD-2C3, REV-MOD-2C2 finding 1) 16e's pane with no picture: comet-core stops while the pane is on screen (fail()
    // lets the picture go), another tab is shown, comet-core comes back, and the pane's tab is shown again 0.3 s into an
    // off-screen sleep: it asks at once and draws the new picture. 05a289c: the spell was marked only with a picture, so it
    // waited out its 2 s sleep.)
    const tabs = first => [{ id: "tb1", index: 1, name: "1", active: first }, { id: "tb2", index: 2, name: "2", active: !first }];
    const panes = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "p9", terminal: "t9", tab: "tb2", title: "zsh", name: null, focused: false, zoomed: false },
      { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
    const { w, m, log, frame } = await lagWorld({ props: { dock: "tok1" }, panes, focused: { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" }, claim: false, shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } });
    const pin = offSleeps(m), notify = () => S.call(w.root, "event", cx => cx.notify());
    w.core.mode = "no_engine"; w.core.timeout();
    for (let i = 0; i < 80 && m.pic; i++) await frame(50);
    assert(m.pic === null, `(16f: comet-core stopped, the pane's picture let go: ${m.pic?.seq ?? null}, ${m.state})`);
    w.h.spaces = [{ ...riftSpace(), tabs: tabs(false) }]; notify();
    for (let i = 0; i < 120 && !m.nav.away; i++) await frame(50);
    assert(m.nav.away, "(16f: another tab shown, the pane off screen)");
    w.core.mode = "ok"; w.core.push(rwPic(2, H().clock + 50));
    await pin.into(300, "16f");
    const t1 = H().clock, n0 = log.length;
    w.h.spaces = [{ ...riftSpace(), tabs: tabs(true) }]; notify();
    await frame();
    for (let i = 0; i < 40 && !(Number(m.pic?.seq) >= 2); i++) await frame(50);
    const first = log.slice(n0)[0];
    assert(first && first.at - t1 <= 100, `16f: a pane with no picture shown again by its tab asks at once (${first ? `${first.at - t1} ms on` : "no call"}; 05a289c: 1,700 ms, its sleep's end)`);
    f1 = H().clock - t1;
    assert(Number(m.pic?.seq) >= 2 && f1 <= 500, `16f: and draws comet-core's picture ${f1} ms on`);
    noErrors(w);
  }
  pass(`16: a view shown again after a hidden spell asks comet-core at once (--wait 0): its badge says comet-core's seconds ${a} ms on after a hidden sleep's start, ${b} ms on when the lag came back to the seconds drawn before it hid, ${c} ms on for a docked pane, ${d} ms on with a costly picture's pace ahead, ${e1} and ${e2} ms on for a pane shown again by its tab and by its layout, ${f1} ms on for one with no picture (72a4f4c: the sleep and the tick, or the waiting call's 20 s)`);
}

if (on(17)) {
  // ((MOD-2C1, REV-MOD-2C finding 7) An engine from before ENG-LAG4 refuses --lag-drawn, as any option it doesn't know: the
  // view stops sending that option alone and asks again at once, its pictures as changes on (ENG-LAG4 §6). 57b3d06:
  // refusesChanges took it for a refusal of --changes, and the view ran on whole pictures for the run.)
  const { w, m, log, frame } = await lagWorld();
  const c0 = { ...m.changesN }, n0 = log.length;
  w.core.noLagDrawn = true;
  for (let s = 2; s <= 6; s++) { w.core.push(rwPic(s, H().clock + 50)); for (let i = 0; i < 20 && m.pic?.seq !== s; i++) await frame(50); }
  const calls = log.slice(n0).map(x => x.args), k = calls.findIndex(x => x.includes("--lag-drawn"));
  assert.equal(w.core.refused.filter(x => x.includes("--lag-drawn")).length, 1, `(--lag-drawn refused once: ${JSON.stringify(calls.slice(0, 3))})`);
  assert(k >= 0 && calls.length > k + 3 && calls.slice(k + 1).every(x => x.includes("--changes") && !x.includes("--lag-drawn")), `after a refusal of --lag-drawn the view asks with --changes and without it (${JSON.stringify(calls.slice(k, k + 3))}; 57b3d06: plain asks, no --changes)`);
  assert(m.pic?.seq === 6 && !m.noChanges && (m.changesN.refused ?? 0) === (c0.refused ?? 0), `--changes never taken for refused: its pictures drawn as before (${JSON.stringify(m.changesN)} from ${JSON.stringify(c0)}, drawn ${m.pic?.seq}, noChanges ${m.noChanges})`);
  // ((MOD-2C2, REV-MOD-2C1 finding 5) Then the engine upgraded and started again: a new run that knows --lag-drawn. Its
  // first picture drawn brings the option back, so the badge moves with the lag again, not with pictures only (f238fa4's
  // stageCommit line had no check).)
  const run0 = m.run, n1 = log.length;
  w.core.noLagDrawn = false;
  w.core.restart(run0 === null ? 5 : Number(run0) + 1);
  // (The copy named no run (its engine had none): its ask after seq 6 waits until the 20 s wait runs out, answered then
  // with the new run's newest picture.)
  for (let s = 1; s <= 3; s++) { w.core.push(rwPic(s, H().clock + 50)); for (let i = 0; i < (s === 1 ? 60 : 40) && !(m.pic?.seq === s && m.run !== run0); i++) await frame(s === 1 ? 500 : 50); }
  const calls1 = log.slice(n1).map(x => x.args), j = calls1.findIndex(x => x.includes("--lag-drawn"));
  assert(m.run !== run0 && m.pic?.seq === 3 && !m.noLagDrawn && j >= 0 && calls1.slice(j).every(x => x.includes("--changes") && x.includes("--lag-drawn")), `an engine of another run that knows it: --lag-drawn comes back with its first picture drawn (run ${run0} -> ${m.run}, drawn ${m.pic?.seq}, noLagDrawn ${m.noLagDrawn}, calls ${JSON.stringify(calls1.slice(-2))})`);
  assert.equal(w.core.refused.filter(x => x.includes("--lag-drawn")).length, 1, "(no refusal from the new engine)");
  noErrors(w);
  pass("17: an engine that refuses --lag-drawn: the view stops sending that option and keeps --changes, asked again at once, its pictures as changes on; an engine of another run that knows it gets it back with its first picture");
}

// ---- 18. ⚠'s memo when the picture is let go (MOD-2C2, REV-MOD-2C1 finding 4) -------------------------------------------
if (on(18)) {
  // ((MOD-2C2, REV-MOD-2C1 finding 4) fail() (the engine stopped) and follow() (another space shown) let the picture go: the
  // ⚠ and chips' memos let go of it there too, as at a commit (alertsMoved), and ⚠ counts the drawn picture's alerts'
  // files whatever memo is left (18a: SM8-13, the memo's files reused for any picture, counted another picture's unseen).
  // f238fa4 kept both memos of the picture let go until the bar drew again (the whole spell while the window is hidden),
  // so SM8-13 showed the old unseen count while the engine was down.)
  const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
  const w = await world({ spaces: [riftSpace(), BETA], pics: [], history: 300, opened: [RIFT, "sp2"] }), m = w.monitor();
  await w.frame(100);
  w.core.push(alertScene(H().clock + 50, 1));
  for (let i = 0; i < 20 && m.pic?.seq !== 1; i++) await w.frame(20);
  await w.frame();
  const chipN = () => text(w.byId("top-kind:alert"));
  // ((ALERT-2C) Re-aimed: hosts.yml alone, the one alert's file whose row lives (031f6248: 3, the unseen alerts' files too).)
  assert.equal(chipN(), "1", "(⚠ 1: hosts.yml)");
  const A1 = m.alertsFor;
  // (18a: a new picture whose one alert is on credentials, read again just now, hosts.yml written again with no alert: ⚠ 1.
  // Its memo then left as one of picture 1, as a path that let the picture go without alertsMoved would leave it: ⚠ still
  // counts picture 2's own files, not picture 1's (SM8-13: hosts.yml and credentials, 2).)
  const p2 = alertScene(H().clock + 50, 2, { unseen: 0 });
  p2.outside[1] = entry(SECRET2, [[N, "read", 2, p2.at - 500]], { sensitive: true });
  p2.outside[2] = entry(SEEN_LIVE, [[K, "write", 3, p2.at - 500]]);
  p2.alerts = [{ path: SECRET2, proc: N, at: p2.at - 500 }];
  w.core.push(p2);
  for (let i = 0; i < 20 && m.pic?.seq !== 2; i++) await w.frame(20);
  await w.frame(); await w.frame(1500); await w.frame();
  assert.equal(chipN(), "1", "(picture 2: credentials alone)");
  m.alertsFor = A1;
  assert.equal(m.alertCount(), 1, "⚠ counts the drawn picture's alerts' files, whatever memo is left (SM8-13: picture 1's files, 2)");
  // (Each let-go's memo as it ends, before anything draws.)
  const ends = [];
  for (const name of ["fail", "follow"]) { const f0 = m[name].bind(m); m[name] = (...a) => { const r = f0(...a); ends.push({ name, pic: m.pic ?? null, memo: m.alertsFor ?? null, countsL: m.countsFor?.L }); return r; }; }
  // (18b: the engine stops: its next answer an error that lets the picture go.)
  w.core.mode = "no_engine";
  w.core.timeout();
  for (let i = 0; i < 40 && m.pic; i++) await w.frame(50);
  const f = ends.find(x => x.name === "fail" && x.pic === null);
  assert(f && f.memo === null && f.countsL === undefined, `the engine stopped: fail() lets go of the ⚠ memo with the picture (${f ? `⚠ memo ${f.memo ? `of seq ${f.memo.p?.seq}` : "none"}, counts' layout ${f.countsL === undefined ? "none" : "kept"}` : "no fail"}; f238fa4: picture 2's memo kept until the bar drew again)`);
  assert(!/[1-9]/.test(chipN() ?? ""), `⚠ counts nothing while the engine is down (${JSON.stringify(chipN())})`);
  // (18c: back, then beta marked (nothing of beta's yet): follow() lets rift's picture go.)
  w.core.mode = "ok";
  w.core.push(alertScene(H().clock + 50, 3));
  for (let i = 0; i < 80 && m.pic?.seq !== 3; i++) await w.frame(50);
  await w.frame();
  assert.equal(chipN(), "1", "(the engine back: rift's picture 3, ⚠ 1)");
  w.core.bySpace = { sp2: [] };
  S.setShared("comet.mark", { space: "sp2", at: H().clock });
  for (let i = 0; i < 30 && m.space?.id !== "sp2"; i++) await w.frame(20);
  const g = ends.find(x => x.name === "follow" && x.pic === null);
  assert(m.space?.id === "sp2" && g && g.memo === null && g.countsL === undefined, `another space shown: follow() lets go of the ⚠ memo with the picture (${g ? `⚠ memo ${g.memo ? `of seq ${g.memo.p?.seq}` : "none"}, counts' layout ${g.countsL === undefined ? "none" : "kept"}` : "no follow"}; f238fa4: rift's memo kept until the bar drew again)`);
  assert(!/[1-9]/.test(chipN() ?? ""), `⚠ counts nothing before beta's first picture (${JSON.stringify(chipN())})`);
  noErrors(w);
  pass("18: fail() and follow() let go of ⚠'s and the chips' memos with the picture, and ⚠ counts the drawn picture's own alerts' files whatever memo is left");
}

// ---- 18. ((DOCK-2C2, the review of MOD-2C2's finding 3) A docked pane's own ✕ that leaves it standing (alone in its space's
// ---- only tab: closeMine) lets the picture go and the ⚠ memo with it at once: ⚠ counts nothing, no old picture held ----
if (on(18)) {
  const panes = [{ pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: true, zoomed: false }];
  const w = await world({ pics: [], history: 300, props: { dock: "tok1" }, panes, focused: { space: RIFT, tab: "tb1", pane: "p50", terminal: null, shown: null, agent: null, cwd: "/" },
    claim: false, size: [900, 700], shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } }), m = w.monitor();
  await w.frame(100);
  w.core.push(alertScene(H().clock + 50, 1));
  for (let i = 0; i < 20 && m.pic?.seq !== 1; i++) await w.frame(20);
  await w.frame();
  const pic = m.pic;
  assert(pic && m.alertCount() === 1 && m.alertsFor?.p === pic, `(the pane shows rift, ⚠ counts 1: ${m.alertCount()})`);
  // (What the memo holds the moment closeMine has let the picture go, before any draw.)
  let held;
  const was = m.nav.closeMine;
  m.nav.closeMine = function (...a) { const r = was.apply(this, a); const c = m.alertsFor;
    held = { memo: c == null ? null : c.p === pic ? "the old picture's" : "another", n: m.alertCount(), state: m.state }; return r; };
  w.fire(w.tree().root, "on_mouse_down:left", { button: "left", click_count: 1, modifiers: {} });
  await w.click("top-close");
  await w.frame(10); await w.frame();
  assert(held, "(its ✕ came to closeMine)");
  assert.deepEqual([held.state, held.memo ?? null, held.n, m.pic ?? null], ["lone", null, 0, null], "at once: lone, the ⚠ memo let go (no old picture held), ⚠ counts nothing");
  noErrors(w);
  pass("18: a docked pane's own ✕ that leaves it standing (alone in its space's only tab) lets the ⚠ memo go with the picture at once: no old picture held, ⚠ counts nothing");
}

// ---- 19. ((FIX-2Cy5, the continuation's step 2) A chip's click after a staged picture's counts stage: its counts in its first frame
// (FIX-2Cy5's item 1 left the drawn live counts the drawn picture's while a stage runs, so a click there, which took its one
// turn while LiveCounts held the staged picture (07b961eb: chipClick's fallback), took its two turns and the third: the lit
// chip and the dims in its first frame, its layout a frame on, the files Inspector's head and the strip's count under its lens
// two frames on (1a735907, 5e8a2875: frames 0 and 1 drew 1,662 beside the read lens's 775, frame 1 beside the read lens's
// tree). 7's scene, the own layout at 1920 x 1080 and a pane 900 px wide (the strip's count beside its chips); the next
// picture staged (m.workWas high) until its counts stage has run, each stage gap 20 ms longer (a busy picture's stages take
// real time in the app, so the staged picture the click begins again commits frames after the click's turns); then the read
// chip's click and frames 16 ms apart, the timers due run before each. In every frame from the click's first to the staged
// picture's commit: the layout drawn is the click's lens's, and the files head's count (and the strip's, in the pane) is the
// one the click settles to, as the frame before the commit draws it.)
if (on(19)) {
  const headN = w => { const h = w.byId("files-head-words"), x = h ? /^([0-9,]+) live files?$/.exec(text(h).trim()) : null; return x ? x[1] : h ? text(h).trim() : null; };
  const stripN = w => { const s = w.byId("list-strip:files"), c = s ? (s.kidsResolved ?? s.kids ?? []).find(k => k && typeof k === "object" && (k.kidsResolved ?? k.kids ?? []).some(x => typeof x === "string") && /^[0-9,.kM]+$/.test(text(k).trim())) : null; return c ? text(c).trim() : null; };
  const said = [];
  for (const [what, W, HH, props] of [["the own layout at 1920 x 1080", 1920, 1080, {}], ["a pane 900 px wide", 900, 760, { dock: "tokS" }]]) {
    const { w, m } = await sceneWorld(W, HH, { world: { props, shared: props.dock ? { "comet.panes": { tokS: { pane: "pS", beside: null, point: RIFT } } } : {} } });
    for (let i = 0; i < 40; i++) await w.frame(50);
    const gap = Object.getPrototypeOf(m).stageGap;
    m.stageGap = async function (St, cx, name) { await cx.sleep(20); return gap.call(this, St, cx, name); };
    const next = scenePic(SCENE.length - 2); next.seq = m.pic.seq + 1;
    m.workWas = 50;
    w.core.push(next);
    for (let i = 0; i < 400 && !(m.stage && !m.stage.relay && m.stage.times.some(t => t[0] === "counts")); i++) await S.advance(1);
    assert(m.stage?.times.some(t => t[0] === "counts") && m.pic.seq !== next.seq, `${what}: (a staged picture whose counts stage ran, not committed)`);
    const seq0 = m.pic.seq, t0 = H().clock, before = { head: headN(w), strip: stripN(w) }, frames = [];
    const rec = () => frames.push({ at: H().clock - t0, seq: m.pic?.seq ?? null, lens: (m.L?.lens?.key ?? null) === (m.filters.lens(m.pic)?.key ?? null), head: headN(w), strip: stripN(w) });
    chip(w, "read");
    await w.frame(0); rec();
    for (let i = 0; i < 30 && m.pic?.seq === seq0; i++) { await w.frame(16); rec(); }
    const upTo = frames.filter(f => f.seq === seq0), last = upTo.at(-1) ?? null;
    const off = last ? upTo.filter(f => !f.lens || f.head !== last.head || (props.dock && f.strip !== last.head)) : [];
    assert(upTo.length >= 3 && last.head !== before.head && (!props.dock || before.strip !== last.head) && off.length === 0,
      `${what}: a chip's click after a staged picture's counts stage draws its counts in its first frame (main.js chipClick: the stage's countsRan, its one turn): ${off.length} of ${upTo.length} frames before the staged commit draw the files head${props.dock ? " or the strip" : ""} otherwise than the click's ${last?.head} (before it ${before.head}${props.dock ? `, strip ${before.strip}` : ""}) or the layout not yet the click's lens's${off.length ? ` (first +${off[0].at} ms ${JSON.stringify(off[0])})` : ""}`);
    said.push(`${what} ${before.head} → ${last.head} in all ${upTo.length} frames`);
    delete m.stageGap;
    noErrors(w);
  }
  pass(`19: a chip's click after a staged picture's counts stage draws the click's lens's layout and counts from its first frame to the staged commit (${said.join("; ")})`);
}

// ---- 20. ((FIX-2Cy6, item 1; REV-FIX-2Cy5's Low 1) A second chip click after the first click's one turn in a stage: its two
// turns (c7633d40 kept the stage's countsRan mark through the restart its first click made (relayout(): stage.again, then
// stageAgain), so a second click until the restarted counts stage took its one turn too: in show8's scene 10.3-11.3 ms in
// node, the whole layout before its chip and dims, where 07b961eb took its two, 1.8-2.2 ms first). 19's scene (the own layout
// at 1920 x 1080, each stage gap 20 ms longer); a staged picture or relayout run to its counts stage; the read chip's click
// (its one turn, 7's); frames 16 ms apart, the timers due run before each; then the write chip's click: a frame after the
// first (the stage marked to begin again, a staged relayout not let go yet) and three frames after (a staged picture begun
// again, before its counts stage). Its own turn lays nothing out (its second turn armed); its chip lit and the process
// Inspector's dims in its first frame as its layout's turn leaves them; then its layout with its lens.)
if (on(20)) {
  const drawnDims = w => JSON.stringify(w.tree().all.filter(n => String(S.idOf(n) ?? "").startsWith("insp-kind:")).map(n => [S.idOf(n).slice(10), opv(n, "opacity")]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const chipLook = (w, k) => { const n = w.byId(`top-kind:${k}`); return n ? JSON.stringify(["bg", "border_color", "text_color", "opacity"].map(o => opv(n, o) ?? null)) : null; };
  const said = [];
  for (const [what, kind, after] of [["a staged picture, the second click a frame after the first (the stage marked to begin again)", "pic", 1], ["a staged picture begun again, the second click three frames after the first (before its counts stage)", "pic", 3], ["a staged relayout, the second click a frame after the first (not let go yet)", "relay", 1]]) {
    const { w, m } = await sceneWorld();
    for (let i = 0; i < 40; i++) await w.frame(50);
    const gap = Object.getPrototypeOf(m).stageGap;
    m.stageGap = async function (St, cx, name) { await cx.sleep(20); return gap.call(this, St, cx, name); };
    if (kind === "pic") {
      const next = scenePic(SCENE.length - 2); next.seq = m.pic.seq + 1;
      m.workWas = 50;
      w.core.push(next);
      for (let i = 0; i < 400 && !(m.stage && !m.stage.relay && m.stage.times.some(t => t[0] === "counts")); i++) await S.advance(1);
    } else {
      m.layWas = 50;
      await S.advance(5);
      S.call(w.root, "event", cx => m.relaySoon(cx));
      for (let i = 0; i < 400 && !(m.stage?.relay && m.stage.times.some(t => t[0] === "counts")); i++) await S.advance(1);
    }
    const St = m.stage, seq0 = m.pic.seq;
    assert(St && St.times.some(t => t[0] === "counts") && (kind === "relay") === Boolean(St.relay), `${what}: (the stage's counts stage ran, not committed)`);
    // (The first click: its one turn (7's), the stage marked to begin again.)
    const n0 = m.lays;
    chip(w, "read");
    assert(m.lays === n0 + 1 && !m.clickRest && St.again, `${what}: (the first click's one turn, the stage marked to begin again)`);
    await w.frame(0);
    for (let i = 0; i < after; i++) await w.frame(16);
    const begun = (St.restarts ?? 0) > 0 && !St.again && St.times.filter(t => t[0] === "counts").length === 1;
    assert(m.stage === St && m.pic.seq === seq0 && !m.clickRest && (after === 1 ? St.again : begun), `${what}: (the stage ${after === 1 ? "still marked to begin again" : "begun again, its counts stage not run again yet"}: again ${St.again}, restarts ${St.restarts ?? 0}, ${St.times.map(t => t[0]).join(">")}, seq ${m.pic.seq})`);
    const look0 = chipLook(w, "write"), dims0 = drawnDims(w), n1 = m.lays, t = performance.now();
    chip(w, "write");
    const ms = performance.now() - t;
    assert(m.lays === n1 && m.lensNow && m.clickRest, `${what}: the second click takes its two turns, nothing laid out in its own (c7633d40: its one turn, the stage's countsRan kept: ${m.lays - n1} layouts, second turn ${m.clickRest ? "armed" : "none"}, ${ms.toFixed(1)} ms)`);
    await w.frame(0);
    const look1 = chipLook(w, "write"), dims1 = drawnDims(w);
    // (Its second turn (the layout) and the frames after, up to the staged commit at the latest.)
    for (let i = 0; i < 4 && m.pic.seq === seq0 && (m.clickRest || m.lensNow); i++) await w.frame(16);
    await w.frame(0);
    assert(!m.clickRest && m.lensNow === null && m.pic.seq === seq0 && (m.L.lens?.key ?? null) === (m.filters.lens(m.pic)?.key ?? null), `${what}: (its second turn laid it out with its lens, before the staged commit: seq ${m.pic.seq})`);
    const look2 = chipLook(w, "write"), dims2 = drawnDims(w);
    assert(look1 !== look0 && look1 === look2, `${what}: its chip lit in its first frame (${look0} -> ${look1}, after its layout ${look2})`);
    assert(dims1 === dims2 && dims1 !== dims0, `${what}: the dims in its first frame as its layout leaves them (${dims0.length} -> ${dims1.length} -> ${dims2.length} characters)`);
    // (The stage goes on to its commit with the chips as clicked.)
    for (let i = 0; i < 40 && m.stage; i++) await w.frame(16);
    assert(!m.stage && (m.L.lens?.key ?? null) === (m.filters.lens(m.pic)?.key ?? null), `${what}: (the stage over, the layout with the clicked lens)`);
    said.push(`${what}: ${ms.toFixed(1)} ms`);
    delete m.stageGap;
    noErrors(w);
  }
  pass(`20: a second chip click after the first click's one turn in a stage takes its two turns, its chip and dims in its first frame (${said.join("; ")})`);
}

console.log(`show8: ${passed} passed`);
