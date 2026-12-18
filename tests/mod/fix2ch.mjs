// (Part FIX-2Ch, Dec 16 2026) REV-FIX-2Cc's issues 1 and 2: Init opened after a close never shows a terminal recorded from
// before that close, unless Init is watched all the time. The owner's rule: "closing comet ends what it watched; closing
// Init forgets the terminals it recorded" (his report: "closing init does not forget the last terminal I was monitoring so
// it opens automatically the last tab I was watching on init even after closing and reopening it"). A view of Init that
// ends sends its offs unread and marks comet.mac for Init's round (nav.js macOff, macRound): a copy that lives on runs it
// about OPEN_ASK_MS on (Nav macLive), and a view coming to Init while it's marked runs it before it opens, asks or draws
// anything of Init (main.js macGated). Each check judges what's drawn at every frame (the running commands' dots under
// the layout's Init Inspector: lit is recorded; a process's row: its file drawn live or dimmed as ended) and what
// comet-core records, while the terminals' programs go on at work (the fake records them only while their terminal is
// recorded, as the engine does):
//   1. (the review's probe 1) comet.mac as c50b7a8d leaves it at a hot reload ({at}, no list), T4 recorded from before; the
//      layout on rift, a docked pane on Init never drawn (its tab hidden); Herdr closes the pane; Init marked (a) 600 ms
//      on, before the round's time: Init's next view runs it first; (b) 2 s on: the layout, living on rift, ran it about
//      1 s after the close;
//   2. (the review's probe 2) the layout and a pane on Init, the layout recording T4, its npm at work; Herdr closes the
//      pane, every off 20 ms (then 300 ms) behind: ((FIX-2Cn) the views living on record T4: nothing asked off, both draw
//      npm at work (TRACK-2Cc's one list stopped it in every view));
//   3. a terminal no view knew (T9, recorded by another client after the pane's last ask, not in comet.mac): a pane on Init
//      closed by Herdr, the layout on rift: off about 1 s on; Init opened 2 s on shows neither;
//   4. the last copy closing: the layout's copy gone (← RAM), the pane on Init the last copy, closed by Herdr (T9 unknown);
//      the layout opened again on Init: its first frames show nothing recorded;
//   5. a mods restart (every copy ended, a new VM, comet-core slow: 100 ms a call), Init marked by RAM since the start: no
//      frame shows T4 or T9 recorded;
//   6. a pinned Init (watched all the time) keeps every terminal: a pane on Init closed by Herdr, and a new VM's start;
//   7. "then records what it's asked to": a terminal let go on Init's next view during its round (one recorded before the
//      close, and another) is asked on after the round's offs and ends recorded, the rest off;
//   8. a terminal let go on Init after a view's end, while another view's round of it is still on its way, is spared by it
//      ((FIX-2Cn) both views docked on Init after the end);
//   9. serve down as a view of Init ends (its offs lost), back 3 s on: the round is run again (Init's next view; a copy
//      living on, ROUND_AGAIN_MS on); and at the layout's own Q;
//  10. a terminal let go on Init again while another round's off of it is on its way: asked on again after it.
//  11. (REV-FIX-2Cc's Nit 4, its revert M3) the layout's Q on Init with Init's list not to be had asks off at once the
//      terminal only comet.mac lists (nav.js macForget);
//  12. (FIX-2Cj, REV-FIX-2Ch's issue 1) a HEAP row let go on Init during a round is drawn recorded only as comet-core says:
//      (a) T5, never recorded, (b) T4, which the rounds turn off as it's let go; its own on failing, no frame lights it,
//      the hint says it couldn't record it, comet.mac lists it as the round leaves it (fails on 708f541f); ((FIX-2Cx, item 6)
//      re-aimed: its on sent once the round has ended, comet.mac listing it as it's sent and naming it nowhere before; (d) T5
//      answered, lit only once comet-core records it);
//  13. (FIX-2Cj, REV-FIX-2Ch's issue 2) serve down as a view of Init ends (its close of Init lost): the round closes Init in
//      comet-core when no view shows its record, after a failed try or with serve back before its first (g), so Init's next
//      view draws nothing read after his close and comet-core lists no Init (a, b, f, g fail on 708f541f); not under a view
//      on Init the whole time (c), nor for a pinned Init (d), nor while the mark shows Init (e) (guards);
//  14. ((FIX-2Cn) a hidden pane on Init records every terminal Init records: another pane's close turns nothing off, and Init's
//      next view draws T4's npm at work from its first picture; FIX-2Ch's first-picture check is 16h's now);
//  15. (FIX-2Cj, REV-FIX-2Ch's last point) the round's closing stamp: a view on Init whose list came from comet-core (a drop's
//      on, answered while T4 was still recorded) before the round ran again asks again at it and draws T4's npm ended
//      (fails without the stamp: REV-FIX-2Ch's MY-3); (FIX-2Cl, REV-FIX-2Cj's issue 3) with track calls 0 ms too, two stamps in
//      one millisecond (fails on 74f42664: comet.mac's stamps compared by equality, one ms apart at best);
//  16. (FIX-2Cl, REV-FIX-2Cj's issue 1, its probe R6; FIX-2Cn) a layout left on Init by a switch keeps Init and what it
//      records: ← RAM, T5 let go on a pane on Init, the pane closed (by Herdr, by its ✕, serve down) or picking rift: the
//      layout back draws its record and T4's work while he was on RAM from its first picture, T5 off, nothing closes Init
//      (a, a2, b, b2, c, h, p, n fail on dc294127); the round as for a close once the mark isn't the one kept (guards);
//  17. (FIX-2Cl, REV-FIX-2Cj's issue 2, its probe R1) the round's race: Init's next view whose round failed owes Init's close
//      and never draws what ran after his close (c, d, e, f, h fail on 74f42664);
//  18. (FIX-2Cl, REV-FIX-2Cj's Nit 4, its RFX-1) the round asks whether a view shows Init just before its close: a view that
//      opened Init while the round's off was on its way keeps it (a guard);
//  19. (FIX-2Cl, REV-FIX-2Cj's Nit 5) ROUND_STALE_MS covers the round's calls (five then; four since FIX-2Cx's item 6): no
//      second round from a copy living on (calls only; fails on 74f42664);
//  20. (FIX-2Cn, the lead's item 2) a mark moved onto Init after a view of Init ended, and a pane on Init that hasn't opened
//      it, are Init's next views in every copy: another copy's round closes Init, the layout arriving draws nothing of
//      before (b, d fail on dc294127); a view that has opened Init counts (c, a guard);
//  21. (FIX-2Cq, REV-FIX-2Cl's Low 1) a click on a running command before the first picture (serve just started; Init's next
//      view waiting after a failed round) or a HEAP row let go there lights its dot from the frame of the answer, and a
//      second click stops it (a, b, c fail on b9a0f193: unlit until the first picture);
//  22. (FIX-2Cq, REV-FIX-2Cl's Nits 5 and 6) the layout back on its view of Init kept through a switch draws what it records
//      from its first frame, before its first picture too: R6, his ✕ on P (serve up, down), P picking rift, FXC-6's scene (P
//      living on, its drop answered while the layout was away) (a, b, b2, p, q fail on b9a0f193);
//  23. (FIX-2Cq, REV-FIX-2Cl's Nit 4) a pane on Init closed by Herdr during the live layout's first comet-core call on Init (its
//      list; its open and list) neither closes Init under it nor stops what it draws (a, b fail on b9a0f193);
// 9 also has (c) serve down at the layout's Q (macForget gets no list: Init's round marked). Each of 1-11 but 6, 8, 10 and
// 11 (guards: 6 of the pin, 8 and 10 of the round's own rules, 11 of macForget's comet.mac offs, which 0ee07d2c has; 8 runs
// to its judgment there since FIX-2Cj) fails on 0ee07d2c (COMET_MOD=<its mod>). (track2c 10q has macForget's list round:
// TK-89's.)
// Run: node tests/mod/fix2ch.mjs (FIX2CH_ONLY=1,3; FIX2CH_31=ask,click; FIX2CH_32=a,b,c; FIX2CH_12=a,...,d; FIX2CH_13=a,...,g; FIX2CH_16=a,b,b2,...; FIX2CH_17=a,...,h,z;
// FIX2CH_20=a,...,d; FIX2CH_21=a,b,c; FIX2CH_22=a,b,b2,p,q; FIX2CH_23=a,b)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, loadMod, riftSpace, RIFT, modFile } from "./harness.mjs";

await loadMod();
const L = await import(modFile("look"));
const ONLY = process.env.FIX2CH_ONLY ? new Set(process.env.FIX2CH_ONLY.split(",").map(Number)) : null;
const on = n => ONLY === null || ONLY.has(n);
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const H = () => globalThis.__cometHost;
const FOLDER = riftSpace().folder;
const START = 1796731733998, T1 = "w1:p1", T3 = "w1:p3", T4 = "w1:p4", T9 = "w1:p9", T5 = "w1:p5", MACID = "mac";
const SSH = "1@1/ssh", SLEEP = "3@1/sleep", NPM = "4@1/npm", MAKE = "9@1/make", RG5 = "5@1/rg", KEY = "~/.ssh/id_ed25519";
const PKG = "Users/owner/app/package.json", MK = "Users/owner/lib/Makefile", RGF = "Users/owner/notes/todo.md";
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100, name, argv: o.argv ?? [name], argc: 1, terminal: o.terminal ?? null, tab: 1, agent: null, parent: o.parent ?? null, running: o.running ?? true,
    started: o.started, ended: o.ended ?? null, count: 1, at: o.at ?? null, trail: [], files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0,
    read_out: 0, written_out: 0, last30: Z30(), outside: false };
}
const row = (id, did, t) => [id, did, 1, t, { [did]: t }];
const entry = (path, who, o = {}) => { const w = [...who].sort((a, b) => a[3] - b[3]); return { path, did: w.at(-1)[1], last: w.at(-1)[3], score: 1, who: w, ...o }; };
// (rift's picture SEQ at T: T1's ssh reads a file, T3's sleep runs.)
function scene(seq, T) {
  const t1 = T - 50, started = T - 60_000;
  const procs = [proc(SSH, "ssh", { terminal: T1, argv: ["ssh", "pc"], started, at: "src/t1.rs", files: [["src/t1.rs", 1, t1]], places: [["src/t1.rs", "read", t1]] }),
    proc(SLEEP, "sleep", { terminal: T3, argv: ["sleep", "10"], started: T - 5000 })];
  return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files: [entry("src/t1.rs", [row(SSH, "read", t1)]), { path: "src", folder: true, score: 1 }],
    outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
}
const TERM = id => ({ pane: `p${id}`, terminal: id === 1 ? T1 : T3, tab: "tb1", title: "zsh", name: null, focused: id === 1, zoomed: false });
const PANE = { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: T1, shown: null, agent: null, cwd: "/" };
const TERMP = (t, n) => ({ pane: `p${n}`, terminal: t, tab: "tb1", title: "zsh", name: null, focused: false, zoomed: false });
const REC = (t, key, argv) => ({ address: t, state: "running", status: null, parent: null, labels: {}, program: { key, name: key, shell: false, agent: false }, foreground: { pid: 100, argv } });
const PANES = [TERM(1), PANE, TERM(3), TERMP(T4, 4), TERMP(T9, 9), TERMP(T5, 5)];
const RECS = [REC(T4, "npm", ["npm", "install"]), REC(T9, "make", ["make", "all"]), REC(T5, "rg", ["rg", "todo"])];
// (Each terminal's program at work: a file read now, recorded by the fake engine only while its terminal is recorded and
// Init is watched: open, or watched all the time (core engine.rs close: a closed space's record goes and it's watched no
// more, its tracked terminals' events dropped until it's opened again; the fake's macDid records whenever they're tracked).)
const WORK = { [T4]: [NPM, "npm", PKG], [T9]: [MAKE, "make", MK], [T5]: [RG5, "rg", RGF] };
function did(w, t) {
  if (!w.core.open.has(MACID) && !w.core.always.has(MACID)) return false;
  const [id, name, path] = WORK[t], now = H().clock;
  return w.core.macDid(t, { procs: [proc(id, name, { terminal: t, argv: [name], started: now - 2000, at: path, files: [[path, 1, now - 5]] })],
    files: [{ path, did: "read", last: now - 5, score: 1, who: [[id, "read", 1, now - 5, { read: now - 5 }]] }] });
}
const work = w => { for (const t of [T4, T9, T5]) did(w, t); };
const byIdIn = (v, id) => S.tree(v).all.find(n => S.idOf(n) === id) ?? null;
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const draws = (w, views) => async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); for (const v of views()) if (!H().dead.has(v)) S.draw(v); await S.settle(); };
// (What view V draws of Init's terminals now: the running commands whose dot is lit (the layout's list under Init's empty
// Inspector: once a comet shows, the Inspector lists the comets instead), and the processes whose row draws its file live
// (not dimmed as ended), by id; ROWS: the running commands drawn.)
function drawn(v) {
  const t = S.tree(v), lit = [], live = [];
  for (const n of t.all) {
    const id = S.idOf(n);
    if (typeof id !== "string") continue;
    if (id.startsWith("insp-mac-dot:")) { const bg = n.ops.find(o => o[0] === "bg"); if (bg && String(bg[1]).toLowerCase() === L.CYAN.toLowerCase()) lit.push(id.slice("insp-mac-dot:".length)); }
    if (id.startsWith("insp-procfile:")) { const c = n.ops.find(o => o[0] === "text_color"); if (c && String(c[1]).toLowerCase() !== L.DIM.toLowerCase()) live.push(id.slice("insp-procfile:".length)); }
  }
  return { lit, live, rows: t.all.map(n => S.idOf(n)).filter(x => typeof x === "string" && x.startsWith("insp-mac:")).length };
}
// (Frames every STEP ms for MS, the programs at work before each, each frame of each view in VIEWS on Init judged: no
// terminal of FROM lit, no process of theirs drawn live. The frames that broke it, at most 3, with what they drew.)
async function watchInit(w, views, ms, step, from, said) {
  const procs = new Set(from.map(t => WORK[t][0])), bad = [];
  let frames = 0, rows = 0;
  for (let t = 0; t < ms; t += step) {
    work(w);
    await draws(w, views)(step);
    for (const v of views()) {
      if (H().dead.has(v) || v.monitor?.space?.id !== MACID) continue;
      frames++;
      const d = drawn(v);
      rows = Math.max(rows, d.rows);
      const lit = d.lit.filter(x => from.includes(x)), live = d.live.filter(x => procs.has(x));
      if ((lit.length || live.length) && bad.length < 3) bad.push(`${said} at ${t + step} ms: lit ${JSON.stringify(lit)}, live ${JSON.stringify(live)}`);
    }
  }
  return { bad, frames, rows };
}
const offsOf = (w, t) => w.core.calls.filter(c => c.join(" ") === `track --space mac --terminal ${t} off`).length;
// (The calls comet-core gets from now, ms after T0: CALLS' push wrapped.)
function callLog(w) {
  const t0 = H().clock, log = [], push = w.core.calls.push.bind(w.core.calls);
  w.core.calls.push = (...a) => { log.push([H().clock - t0, a[0].join(" ")]); return push(...a); };
  return { log, done: () => { w.core.calls.push = push; } };
}
const first = (log, cmd) => log.find(([, c]) => c === cmd)?.[0] ?? null;

// ---- 1. the review's probe 1: a hot reload over c50b7a8d's comet.mac {at}, Herdr closing a hidden pane on Init -----------
if (on(1)) {
  for (const when of ["early", "late"]) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.mac": { at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    const views = () => [w.root];
    // (The pane's tab hidden: Herdr doesn't draw it.)
    await draws(w, views)(10); await draws(w, views)(10); await draws(w, views)(50);
    assert(m.space?.id === RIFT && v.monitor.space?.id === MACID && v.monitor.macTerms === undefined && w.core.tracks.includes(T4), `(1${when}: the layout on rift, the pane on Init never drawn, T4 recorded: ${JSON.stringify({ layout: m.space?.id, pane: v.monitor.space?.id, terms: v.monitor.macTerms, tracks: w.core.tracks })})`);
    const C = callLog(w);
    S.run("pane.close", { pane: "p50" });
    await draws(w, views)();
    assert(H().dead.has(v), `(1${when}: the pane closed)`);
    if (when === "early") {
      // (He marks Init 600 ms on, before the round's time.)
      for (let t = 0; t < 600; t += 50) { work(w); await draws(w, views)(50); }
      S.setShared("comet.mark", { space: MACID, at: Date.now() });
      const seen = await watchInit(w, views, 2500, 25, [T4], "1a: Init marked 600 ms after Herdr closed a hidden pane on it");
      C.done();
      assert(seen.frames > 50, `(1a: the layout drew Init: ${seen.frames} frames)`);
      assert(!seen.bad.length && !w.core.tracks.length && seen.rows >= 2, `1a: Init opened 600 ms after Herdr closed a hidden pane on it (comet.mac as c50b7a8d left it at a hot reload): T4, recorded before that close, never drawn lit or at work, recorded no more, Init empty (its running commands drawn) (${seen.bad.join("; ") || `${seen.rows} rows`}; comet-core records ${JSON.stringify(w.core.tracks)})`);
    } else {
      for (let t = 0; t < 2000; t += 50) { work(w); await draws(w, views)(50); }
      const off = C.log.find(([, c]) => c === `track --space mac --terminal ${T4} off`);
      assert(off && off[0] >= 1000 && off[0] <= 1300 && !w.core.tracks.length, `1b: the layout living on (on rift) turned T4 off about OPEN_ASK_MS after Herdr closed the hidden pane on Init (${JSON.stringify(C.log.filter(([, c]) => c.startsWith("track")))}; comet-core records ${JSON.stringify(w.core.tracks)})`);
      S.setShared("comet.mark", { space: MACID, at: Date.now() });
      const seen = await watchInit(w, views, 1500, 25, [T4], "1b: Init marked 2 s after Herdr closed a hidden pane on it");
      C.done();
      assert(!seen.bad.length && seen.frames > 30 && seen.rows >= 2, `1b: Init opened 2 s on: T4 never drawn lit or at work, Init empty (${seen.bad.join("; ") || `${seen.frames} frames, ${seen.rows} rows`})`);
    }
    noErrors(w);
  }
  pass("1: comet.mac as c50b7a8d leaves it at a hot reload ({at}, no list), Herdr closing a hidden docked pane on Init (the layout on rift): Init opened 600 ms on (its next view runs the round first) or 2 s on (the layout living on ran it ~1 s on) never draws T4 lit or at work, and comet-core records nothing");
}

// ---- 2. the review's probe 2: the other views on Init ask after the offs ------------------------------------------------
if (on(2)) {
  // ((FIX-2Cn) And the pane closed by its own ✕ (nav.js closePane: macForget), 20 ms.)
  for (const [LAG, by] of [[20, "herdr"], [300, "herdr"], [20, "x"]]) {
    // (With a second pane on Init living on (p51), drawn too.)
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [...PANES, { ...PANE, pane: "p51" }], focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 }, tok2: { pane: "p51", beside: "p1", point: MACID, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), v2 = S.open(w.mod.main.default, { dock: "tok2" }, "p51"), m = w.monitor();
    const views = () => [w.root, v, v2];
    const all = draws(w, views);
    await all(10); await all(10);
    // (The layout records T4: its row under Init's empty Inspector clicked; its npm at work.)
    w.h.terminals = RECS;
    S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
    await all(10);
    await w.click(`insp-mac:${T4}`); await all(); await all(10);
    did(w, T4);
    await all(50); await all(50);
    assert(w.core.tracks.includes(T4) && drawn(w.root).live.includes(NPM) && drawn(v2).live.includes(NPM), `(2: the layout records T4, its npm drawn at work there and in the other pane: ${JSON.stringify({ tracks: w.core.tracks, layout: drawn(w.root), pane: drawn(v2) })})`);
    // (Every off LAG ms behind; every other call as fast as before.)
    const ex = w.core.exec.bind(w.core);
    w.core.exec = (args, opts, rec) => args.includes("off")
      ? new Promise(r => H().timers.push({ at: H().clock + LAG, sleep: true, view: null, copy: null, fn: () => r(ex(args, opts, rec)) }))
      : ex(args, opts, rec);
    if (by === "x") S.call(v, "event", cx => v.monitor.nav.close(cx)); else S.run("pane.close", { pane: "p50" });
    await all();
    // ((FIX-2Cn; the lead: "the round turns off only those no live or kept view of Init records") The layout and the other pane
    // live on Init record T4 (its npm at work there): nothing is asked off, and both draw npm at work every frame, its new
    // reads too (TRACK-2Cc's one list turned T4 off in every view here).)
    const bad = [];
    for (let t = 0; t < 1500; t += 10) {
      if (t % 100 === 0) did(w, T4);
      await all(10);
      const d = drawn(w.root), p2 = drawn(v2);
      if ((!d.live.includes(NPM) || !p2.live.includes(NPM)) && bad.length < 3) bad.push(`at ${t + 10} ms: layout ${JSON.stringify(d)}, pane ${JSON.stringify(p2)}`);
    }
    assert(H().dead.has(v) && JSON.stringify(w.core.tracks) === JSON.stringify([T4]) && !offsOf(w, T4) && !bad.length && (m.macTerms ?? []).includes(T4) && (v2.monitor.macTerms ?? []).includes(T4),
      `2: ${by === "x" ? "its ✕ closing" : "Herdr closing"} a pane on Init while the layout and another pane show it (every off ${LAG} ms behind, were one asked): T4, recorded by both views living on, is never asked off, and both draw its npm at work every frame for 1.5 s (${bad.join("; ") || JSON.stringify({ tracks: w.core.tracks, offs: offsOf(w, T4), terms: m.macTerms, paneTerms: v2.monitor.macTerms })})`);
    // (And stays so.)
    for (let t = 0; t < 1000; t += 50) { did(w, T4); await all(50); }
    const d2 = drawn(w.root), q2 = drawn(v2);
    assert(d2.live.includes(NPM) && q2.live.includes(NPM) && JSON.stringify(w.core.tracks) === JSON.stringify([T4]) && !offsOf(w, T4), `2: and 1 s later still (${JSON.stringify({ layout: d2, pane: q2, tracks: w.core.tracks })})`);
    w.core.exec = ex;
    noErrors(w);
  }
  pass("2: Herdr or its ✕ closing a pane on Init while the layout and another pane show it, the layout recording T4: the views living on record T4, so nothing is asked off and both go on drawing its npm at work (FIX-2Cn; TRACK-2Cc's one list turned it off)");
}

// ---- 3. a terminal no view knew --------------------------------------------------------------------------------------
if (on(3)) {
  const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
    shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
  w.h.terminals = RECS;
  const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
  const views = () => [w.root, v];
  const all = draws(w, views);
  await all(10); await all(10); await all(50);
  // (The pane asked Init's list once (none); then another client of comet-core records T9: no view asks again.)
  assert(Array.isArray(v.monitor.macTerms) && !v.monitor.macTerms.length && m.space?.id === RIFT, `(3: the pane on Init knows its list, none: ${JSON.stringify(v.monitor.macTerms)})`);
  w.core.tracks.push(T9);
  for (let t = 0; t < 200; t += 50) { work(w); await all(50); }
  assert(!(v.monitor.macTerms ?? []).includes(T9) && !(w.h.shared.get("comet.mac")?.terms ?? []).includes(T9), `(3: no view knows T9: ${JSON.stringify({ pane: v.monitor.macTerms, mac: w.h.shared.get("comet.mac") })})`);
  const C = callLog(w);
  S.run("pane.close", { pane: "p50" });
  const only = () => [w.root];
  for (let t = 0; t < 2000; t += 50) { work(w); await draws(w, only)(50); }
  const off = C.log.find(([, c]) => c === `track --space mac --terminal ${T9} off`);
  assert(H().dead.has(v) && off && off[0] >= 1000 && off[0] <= 1300 && !w.core.tracks.length, `3: a terminal no view knew (T9), Herdr closing the pane on Init, the layout on rift: turned off about OPEN_ASK_MS on (${JSON.stringify(C.log.filter(([, c]) => c.startsWith("track")))}; comet-core records ${JSON.stringify(w.core.tracks)})`);
  S.setShared("comet.mark", { space: MACID, at: Date.now() });
  const seen = await watchInit(w, only, 1500, 25, [T9], "3: Init marked 2 s on");
  C.done();
  assert(seen.frames > 30, `(3: the layout drew Init: ${seen.frames} frames)`);
  assert(!seen.bad.length && seen.rows >= 2, `3: Init opened 2 s on never draws T9 lit or at work, Init empty (${seen.bad.join("; ") || `${seen.rows} rows`})`);
  noErrors(w);
  pass("3: a terminal no view knew (T9, recorded by another client after the pane's ask), Herdr closing a pane on Init with the layout on rift: turned off about 1 s on by the layout living on; Init opened 2 s on never draws it");
}

// ---- 4. the last copy closing ---------------------------------------------------------------------------------------
if (on(4)) {
  const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
    shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
  w.h.terminals = RECS;
  w.core.tracks.push(T4);
  const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
  const views = () => [w.root, v];
  await draws(w, views)(10); await draws(w, views)(10); await draws(w, views)(50);
  assert(Array.isArray(v.monitor.macTerms) && v.monitor.macTerms.includes(T4), `(4: the pane on Init knows T4: ${JSON.stringify(v.monitor.macTerms)})`);
  w.core.tracks.push(T9);
  // (← RAM: the layout's copy ends at the switch (SWITCH_KEEPS: the mark kept); the pane is the last copy. Herdr closes it.)
  await S.closeCopy(w.root);
  S.run("pane.close", { pane: "p50" });
  for (let t = 0; t < 3000; t += 100) { work(w); await S.settle(); await S.advance(100); await S.settle(); }
  assert(H().dead.has(v) && offsOf(w, T4) >= 1, `(4: no copy left, T4 asked off by the pane's end: ${JSON.stringify(w.core.calls.filter(c => c[0] === "track").map(c => c.join(" ")))})`);
  // (He shows comet's layout again with Init marked: a new copy, Init's next view.)
  S.setShared("comet.mark", { space: MACID, at: Date.now() });
  const L2 = S.open(w.mod.main.default, {});
  const seen = await watchInit(w, () => [L2], 2000, 25, [T4, T9], "4: the layout opened again on Init after the last copy closed");
  assert(L2.monitor.space?.id === MACID && seen.frames > 50, `(4: the new layout copy drew Init: ${seen.frames} frames)`);
  assert(!seen.bad.length && !w.core.tracks.length && seen.rows >= 2, `4: the last copy closed (a pane on Init, T9 unknown to it), the layout opened again on Init: no frame draws T4 or T9 lit or at work, comet-core records nothing, Init empty (${seen.bad.join("; ") || `${seen.rows} rows`}; ${JSON.stringify(w.core.tracks)})`);
  noErrors(w);
  pass("4: the last copy closing (a pane on Init, T9 unknown to it, the layout's copy gone at ← RAM), the layout opened again on Init: no frame draws T4 or T9 recorded or at work, comet-core records nothing");
}

// ---- 5. a mods restart ------------------------------------------------------------------------------------------------
if (on(5)) {
  const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
  const all = draws(w, () => [w.root]), m = w.monitor();
  await all(10); await all(10);
  w.h.terminals = RECS;
  S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
  await all(10);
  await w.click(`insp-mac:${T4}`); await all(); await all(10);
  did(w, T4); await all(50); await all(50);
  assert(w.core.tracks.includes(T4) && drawn(w.root).live.includes(NPM), `(5: the layout on Init records T4, its npm drawn at work: ${JSON.stringify({ tracks: w.core.tracks, drawn: drawn(w.root) })})`);
  w.core.tracks.push(T9);
  // (Every copy ended (Herdr's mods restart), then a new VM: comet-core still records T4 and T9, 100 ms a call.)
  await S.closeCopy(w.root);
  const kept = Object.fromEntries(["comet.mark", "comet.open", "comet.mac"].map(k => [k, w.h.shared.get(k) ?? null])), tracks = [...w.core.tracks];
  const later = H().clock + 60_000;
  // (RAM marks Init since the start.)
  kept["comet.mark"] = { space: MACID, at: later + 1 };
  const w2 = await world({ fresh: true, clock: later, start: false, pics: [scene(1, later)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS, opened: [MACID], shared: kept });
  w2.core.tracks = tracks;
  w2.h.terminals = RECS;
  w2.core.sleep.track = 100; w2.core.sleep.always = 100;
  await S.advance(5);
  const v2 = w2.open();
  const seen = await watchInit(w2, () => [v2], 2500, 25, [T4, T9], "5: a mods restart, Init marked since the start");
  assert(v2.monitor.space?.id === MACID && seen.frames > 50, `(5: the new VM's layout drew Init: ${v2.monitor.space?.id}, ${seen.frames} frames)`);
  assert(!seen.bad.length && !w2.core.tracks.length && seen.rows >= 2, `5: a mods restart, comet-core slow, Init marked since the start: no frame draws T4 or T9 lit or at work, comet-core records nothing, Init empty (${seen.bad.join("; ") || `${seen.rows} rows`}; ${JSON.stringify(w2.core.tracks)})`);
  noErrors(w2);
  // (b) The same start with no view on Init (the mark from before it forgotten), comet-core quick: the new VM's first copy
  // turns them off at once (Nav closeLeft), not a copy that lives on about OPEN_ASK_MS on.
  {
    const later2 = H().clock + 60_000, kept2 = { "comet.mark": { space: MACID, at: 1 }, "comet.mac": { at: 1, terms: [T4] } };
    const w3 = await world({ fresh: true, clock: later2, start: false, pics: [scene(2, later2)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS, opened: [MACID], shared: kept2 });
    w3.core.tracks = [T4, T9];
    await S.advance(5);
    const C = callLog(w3), v3 = w3.open();
    for (let t = 0; t < 1500; t += 50) await draws(w3, () => [v3])(50);
    C.done();
    const at = t => first(C.log, `track --space mac --terminal ${t} off`);
    assert(!v3.monitor.space && at(T4) !== null && at(T4) < 300 && at(T9) !== null && at(T9) < 300 && !w3.core.tracks.length,
      `5b: a new VM's start, no view on Init: its first copy has T4 and T9 turned off at once (${JSON.stringify(C.log.filter(([, c]) => c.startsWith("track")))}; comet-core records ${JSON.stringify(w3.core.tracks)})`);
    noErrors(w3);
  }
  pass("5: a mods restart (every copy ended, a new VM, comet-core 100 ms a call), Init marked since the start: no frame draws T4 or T9 recorded or at work, comet-core records nothing; with no view on Init the new VM's first copy turns them off at once");
}

// ---- 6. a pinned Init keeps every terminal (a guard) -------------------------------------------------------------------
if (on(6)) {
  // (a) Herdr closing a pane on Init while the layout records T4 there, Init watched all the time.
  {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS, always: [MACID],
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    const all = draws(w, () => [w.root, v]);
    await all(10); await all(10);
    w.h.terminals = RECS;
    S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
    await all(10);
    await w.click(`insp-mac:${T4}`); await all(); await all(10);
    did(w, T4); await all(50); await all(50);
    w.core.tracks.push(T9);
    assert(w.core.tracks.includes(T4) && (m.always === true || m.pic?.space?.always === true), `(6a: Init watched all the time, T4 recorded: ${JSON.stringify({ always: m.always, pic: m.pic?.space?.always })})`);
    S.run("pane.close", { pane: "p50" });
    for (let t = 0; t < 2500; t += 50) { work(w); await all(50); }
    const d = drawn(w.root);
    assert(offsOf(w, T4) === 0 && offsOf(w, T9) === 0 && w.core.tracks.includes(T4) && w.core.tracks.includes(T9) && d.live.includes(NPM),
      `6a: Init watched all the time, Herdr closing a pane on it: no terminal asked off, T4 and T9 still recorded, T4's npm drawn at work (${JSON.stringify({ tracks: w.core.tracks, drawn: d, calls: w.core.calls.filter(c => c[0] === "track").map(c => c.join(" ")) })})`);
    noErrors(w);
  }
  // (b) A new VM's start, Init watched all the time, marked since the start.
  {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS, always: [MACID], shared: { "comet.mark": { space: RIFT, at: 1 } } });
    await draws(w, () => [w.root])(10);
    await S.closeCopy(w.root);
    const later = H().clock + 60_000, kept = { "comet.mark": { space: MACID, at: later + 1 }, "comet.mac": { at: 1, terms: [T4] } };
    const w2 = await world({ fresh: true, clock: later, start: false, pics: [scene(1, later)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS, opened: [MACID], always: [MACID], shared: kept });
    w2.core.tracks = [T4, T9];
    w2.h.terminals = RECS;
    await S.advance(5);
    const v2 = w2.open();
    const all2 = draws(w2, () => [v2]);
    for (let t = 0; t < 2500; t += 50) { work(w2); await all2(50); }
    const d = drawn(v2);
    assert(offsOf(w2, T4) === 0 && offsOf(w2, T9) === 0 && w2.core.tracks.length === 2 && d.live.includes(NPM) && d.live.includes(MAKE),
      `6b: a new VM's start with Init watched all the time: nothing asked off, T4 and T9 still recorded, their programs drawn at work (${JSON.stringify({ tracks: w2.core.tracks, drawn: d })})`);
    noErrors(w2);
  }
  pass("6: an Init watched all the time keeps every terminal: Herdr closing a pane on it, and a new VM's start, ask none off; Init shows them recorded");
}

// ---- 7. then records what it's asked to --------------------------------------------------------------------------------
if (on(7)) {
  for (const again of [T4, T5]) {
    // (The layout on rift; a pane on Init that knew T4, closed by Herdr; comet-core slow (150 ms a call). A pane docked on
    // Init at once (Init's next view, the round's time not come), T9 recorded meanwhile by another client: during its round,
    // AGAIN let go on its Inspector.)
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    await draws(w, () => [w.root, v])(10); await draws(w, () => [w.root, v])(10); await draws(w, () => [w.root, v])(50);
    w.core.tracks.push(T9);
    w.core.sleep.track = 150; w.core.sleep.always = 150;
    S.run("pane.close", { pane: "p50" });
    await draws(w, () => [w.root])(50);
    H().panes = [...PANES.filter(p => p.pane !== "p50"), { ...PANE, pane: "p60" }];
    S.setShared("comet.panes", { tok2: { pane: "p60", beside: "p1", point: MACID, at: Date.now() } });
    const v2 = S.open(w.mod.main.default, { dock: "tok2" }, "p60");
    const all = draws(w, () => [w.root, v2]);
    await all(10); await all(10);
    assert(v2.monitor.space?.id === MACID && w.core.tracks.includes(T9), `(7: the new pane shows Init, T9 recorded by another client: ${JSON.stringify({ space: v2.monitor.space?.id, tracks: w.core.tracks })})`);
    // (Let go during the round: RAM's side column dragging AGAIN's HEAP row over the pane's process Inspector.)
    const m = v2.monitor, z = m.zoom || 1, ch = m.chrome(), r = m.dropBox();
    const x = (ch.x + r.x + r.w / 2) * z, y = (ch.top + ch.y + r.y + r.h / 2) * z;
    const ev = (more = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: { x: 0, y: 0, width: 5000, height: 5000 }, modifiers: {}, ...more });
    S.setShared("ram.track.drag", { at: Date.now(), space: RIFT, terminal: again, label: `&${again.slice(-1)} ${WORK[again][1]}` });
    await all();
    w.fire(S.tree(v2).root, "on_window_mouse_move", ev({ pressed_button: "left" })); await all();
    w.fire(S.tree(v2).root, "on_window_mouse_up:left", ev({ button: "left", click_count: 1 })); await all(30);
    S.setShared("ram.track.drag", null);
    for (let t = 0; t < 2500; t += 50) { work(w); await all(50); }
    // (Asked on after the round's offs: the last off before the drop's on.)
    const calls = w.core.calls.map(c => c.join(" ")), onAt = calls.lastIndexOf(`track --space mac --terminal ${again} on`), offLast = Math.max(...[T4, T9].map(t => calls.lastIndexOf(`track --space mac --terminal ${t} off`)));
    assert(onAt > offLast, `7: ${again} let go during Init's round is asked on after the round's offs (the lead's "then records what it's asked to": ${JSON.stringify(calls.filter(c => c.startsWith("track")))})`);
    const want = [again], left = w.core.tracks.filter(t => !want.includes(t));
    assert(w.core.tracks.includes(again) && !left.length && (m.macTerms ?? []).includes(again) && drawn(v2).live.includes(WORK[again][0]),
      `7: ${again === T4 ? "T4 (recorded before the close)" : "T5"} let go on Init's next view during its round: recorded after it (and at work there), the rest off (${JSON.stringify({ tracks: w.core.tracks, terms: m.macTerms, drawn: drawn(v2), calls: w.core.calls.filter(c => c[0] === "track").map(c => c.join(" ")) })})`);
    noErrors(w);
  }
  pass("7: a terminal let go on Init's next view during its round (T4, recorded before the close, or T5) ends recorded and at work there; T9 and the rest off");
}

// ---- 8. a terminal asked on since the close is spared by a round still on its way -----------------------------------------
// (Two views on Init each run their own round of one view's end. ((FIX-2Cn) Both came to Init after it: a pane on Init when it
// ended records every terminal, so its end leaves no round (nav.js macOthers).) Pane q alone on Init (the layout on rift),
// Herdr closes it, and two panes are docked on Init at once (Init's next views, no picture yet): A, whose calls answer at
// once, and B, whose pin is answered 300 ms on, so it lists Init last. T5 is let go on pane A (a) after A's round has ended,
// (b) during it (every track call 100 ms: its on goes after A's round, and A's round ends before the later one lists): the
// later round lists T5 and spares it, never asking it off; T5 recorded and drawn at work in both panes, T4 off. ((FIX-2Cj) A
// guard on 0ee07d2c too, which has no round: there nothing asks T5 off, and the judgment holds as well; at the head it
// guards that a round still on its way spares a terminal asked on since the view's end, FXI-5/6's.)
if (on(8)) {
  for (const when of ["after", "during"]) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const q = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    let views = [w.root, q];
    const all = draws(w, () => views);
    await all(10); await all(10);
    did(w, T4); await all(50); await all(50);
    assert((q.monitor.macTerms ?? []).includes(T4) && drawn(q).live.includes(NPM), `(8${when}: pane q on Init knows T4, its npm at work: ${JSON.stringify({ terms: q.monitor.macTerms, q: drawn(q) })})`);
    // (B's pin 300 ms; (b) every track call 100 ms.)
    let A = null, B = null;
    const ex = w.core.exec.bind(w.core), of = (rec, v) => v && (rec?.task ?? rec?.view) === H().viewCopy.get(v);
    w.core.exec = (args, opts, rec) => of(rec, B) && args[0] === "always" ? new Promise(r => H().timers.push({ at: H().clock + 300, sleep: true, view: null, copy: null, fn: () => r(ex(args, opts, rec)) })) : ex(args, opts, rec);
    if (when === "during") w.core.sleep.track = 100;
    // (Herdr closes pane q; two panes are docked on Init at once.)
    S.run("pane.close", { pane: "p50" });
    await all();
    assert(H().dead.has(q) && w.h.shared.get("comet.mac")?.forget && w.h.shared.get("comet.mac").forget.done !== true, `(8${when}: pane q closed, Init's round marked: ${JSON.stringify(w.h.shared.get("comet.mac"))})`);
    H().panes = [...PANES.filter(p => p.pane !== "p50"), { ...PANE, pane: "p51" }, { ...PANE, pane: "p60" }];
    S.setShared("comet.panes", { tok2: { pane: "p51", beside: "p1", point: MACID, at: Date.now() }, tok3: { pane: "p60", beside: "p1", point: MACID, at: Date.now() } });
    A = S.open(w.mod.main.default, { dock: "tok2" }, "p51");
    B = S.open(w.mod.main.default, { dock: "tok3" }, "p60");
    views = [w.root, A, B];
    if (when === "after") { await all(10); await all(10); await all(30); }
    else { await all(10); await all(20); }
    // ((FIX-2Cj, REV-FIX-2Ch's last point) A's round asked of a mod that has rounds (Monitor.macGated) only: on 0ee07d2c, which has
    // none, this runs to its judgment.)
    const rounds = typeof A.monitor.macGated === "function", aLive = Boolean(A.monitor.macGate?.live), bLive = Boolean(B.monitor.macGate?.live);
    assert(A.monitor.space?.id === MACID && B.monitor.space?.id === MACID && (!rounds || ((when === "after" ? !aLive : aLive) && bLive)), `(8${when}: both new panes show Init; pane A's round ${when === "after" ? "ended" : "on its way"}, B's on its way: ${JSON.stringify({ rounds, aLive, bLive })})`);
    // (T5 let go on pane A: RAM's side column dragging T5's HEAP row over its process Inspector.)
    const m = A.monitor, z = m.zoom || 1, ch = m.chrome(), r = m.dropBox();
    assert(r, `(8${when}: pane A shows Init's drop box)`);
    const x = (ch.x + r.x + r.w / 2) * z, y = (ch.top + ch.y + r.y + r.h / 2) * z;
    const ev = (more = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: { x: 0, y: 0, width: 5000, height: 5000 }, modifiers: {}, ...more });
    S.setShared("ram.track.drag", { at: Date.now(), space: RIFT, terminal: T5, label: "&5 rg" });
    await all();
    w.fire(S.tree(A).root, "on_window_mouse_move", ev({ pressed_button: "left" })); await all();
    w.fire(S.tree(A).root, "on_window_mouse_up:left", ev({ button: "left", click_count: 1 })); await all(20);
    S.setShared("ram.track.drag", null);
    for (let t = 0; t < 2500; t += 50) { work(w); await all(50); }
    w.core.exec = ex;
    const dA = drawn(A), dB = drawn(B), calls = w.core.calls.filter(c => c[0] === "track").map(c => c.join(" "));
    assert(JSON.stringify(w.core.tracks) === JSON.stringify([T5]) && offsOf(w, T5) === 0 && dA.live.includes(RG5) && dB.live.includes(RG5) && !dA.live.includes(NPM) && !dB.live.includes(NPM),
      `8${when}: T5, let go on Init ${when === "after" ? "after" : "during"} one view's round of a view's end while another's was on its way, is spared (never asked off), recorded and drawn at work in both panes on Init, T4 off (${JSON.stringify({ tracks: w.core.tracks, A: dA, B: dB, calls })})`);
    noErrors(w);
  }
  pass("8: a terminal let go on Init after a view's end, while another view's round of that end is still on its way (let go after one round ended, or during it), is spared by it: never asked off, recorded and drawn at work, the rest off");
}

// ---- 9. the engine down at the close ----------------------------------------------------------------------------------
// (serve stopped as Herdr closes a pane on Init (its offs lost, comet-core's track.json still naming T4), back 3 s on: the
// round that got no list is run again. (a) Init marked 200 ms after serve is back (before a copy living on would run it
// again): its next view runs it first; (b) no view on Init: the layout living on runs it again ROUND_AGAIN_MS after the
// failed one. (Init's own close was lost with serve too, so Init stayed open in it, recording T4's programs from serve's
// return until the round: drawn ended.))
if (on(9)) {
  for (const how of ["a", "b"]) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    const all = draws(w, () => [w.root, v]);
    await all(10); await all(10); await all(50);
    assert((v.monitor.macTerms ?? []).includes(T4), `(9${how}: the pane on Init knows T4: ${JSON.stringify(v.monitor.macTerms)})`);
    w.core.mode = "no_engine";
    S.run("pane.close", { pane: "p50" });
    const only = draws(w, () => [w.root]);
    for (let t = 0; t < 3000; t += 100) await only(100);
    assert(H().dead.has(v) && w.core.tracks.includes(T4), `(9${how}: serve down at the close: T4 still in track.json: ${JSON.stringify(w.core.tracks)})`);
    w.core.mode = "ok";
    if (how === "a") {
      for (let t = 0; t < 200; t += 50) { work(w); await only(50); }
      assert(w.h.shared.get("comet.mac")?.forget?.done !== true && w.core.tracks.includes(T4), `(9a: serve back, the round not run again yet: ${JSON.stringify(w.h.shared.get("comet.mac"))})`);
      S.setShared("comet.mark", { space: MACID, at: Date.now() });
      const seen = await watchInit(w, () => [w.root], 2000, 25, [T4], "9a: Init marked as serve is back");
      assert(seen.frames > 50, `(9a: the layout drew Init: ${seen.frames} frames)`);
      assert(!seen.bad.length && !w.core.tracks.length, `9a: serve down as a view of Init ended, back 3 s on, Init opened 200 ms after: no frame draws T4 lit or at work, and comet-core records nothing (${seen.bad.join("; ") || `${seen.frames} frames`}; ${JSON.stringify(w.core.tracks)})`);
    } else {
      for (let t = 0; t < 4000; t += 100) { work(w); await only(100); }
      assert(!w.core.tracks.length && offsOf(w, T4) >= 2, `9b: serve down as a view of Init ended, back 3 s on, no view on Init: within 4 s of its return the layout living on ran the round again, T4 recorded no more (${JSON.stringify({ tracks: w.core.tracks, offs: offsOf(w, T4) })})`);
    }
    noErrors(w);
  }
  // (c) serve down at the layout's own Q on Init (nav.js close, macForget: its offs lost, Init's list not had): the round is
  // marked, and the layout living on runs it once serve is back.
  {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    w.h.terminals = RECS;
    const m = w.monitor(), all = draws(w, () => [w.root]);
    await all(10); await all(10);
    S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
    await all(10);
    await w.click(`insp-mac:${T4}`); await all(); await all(10);
    assert(w.core.tracks.includes(T4) && (m.macTerms ?? []).includes(T4), `(9c: the layout on Init records T4: ${JSON.stringify(w.core.tracks)})`);
    w.core.mode = "no_engine";
    await w.click("top-close");
    for (let t = 0; t < 3000; t += 100) await all(100);
    assert(!m.space && w.core.tracks.includes(T4), `(9c: serve down at the Q: T4 still in track.json: ${JSON.stringify(w.core.tracks)})`);
    w.core.mode = "ok";
    for (let t = 0; t < 4000; t += 100) { work(w); await all(100); }
    assert(!w.core.tracks.length, `9c: serve down at the layout's Q on Init, back 3 s on: within 4 s of its return the layout living on ran Init's round, T4 recorded no more (${JSON.stringify({ tracks: w.core.tracks, offs: offsOf(w, T4), mac: w.h.shared.get("comet.mac") })})`);
    noErrors(w);
  }
  pass("9: serve down as Herdr closed a pane on Init (its offs lost), back 3 s on: the round that got no list is run again, by Init's next view first (opened as serve is back: nothing drawn recorded) or by the layout living on within 4 s (T4 off); and at the layout's own Q, the round marked and run once serve is back");
}

// ---- 10. a terminal asked on again while another round's off of it is on its way (a guard of the round) ------------------
// (Every off 500 ms on its way. Herdr closes pane q on Init; pane A on Init (its pin's word known) runs its round at once
// (T4 off, done ~510 ms); a pane docked on Init at once runs its own, asking the pin first (300 ms), so its list still
// names T4 and its off of T4 lands at ~800 ms; at 600 ms T4 is let go on pane A again: after its offs the later round asks
// T4 on again, so T4 ends recorded.)
if (on(10)) {
  const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [...PANES, { ...PANE, pane: "p51" }], focused: FOCUS,
    shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 }, tok2: { pane: "p51", beside: "p1", point: MACID, at: 1 } } } });
  w.h.terminals = RECS;
  w.core.tracks.push(T4);
  const q = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), A = S.open(w.mod.main.default, { dock: "tok2" }, "p51");
  let views = [w.root, q, A];
  const all = draws(w, () => views);
  await all(10); await all(10);
  did(w, T4); await all(50); await all(50);
  assert(typeof A.monitor.pic?.space?.always === "boolean" && (A.monitor.macTerms ?? []).includes(T4), `(10: pane A on Init knows T4 and its pin's word: ${JSON.stringify(A.monitor.macTerms)})`);
  w.core.sleep.always = 300;
  const ex = w.core.exec.bind(w.core);
  w.core.exec = (args, opts, rec) => args.includes("off")
    ? new Promise(r => H().timers.push({ at: H().clock + 500, sleep: true, view: null, copy: null, fn: () => r(ex(args, opts, rec)) }))
    : ex(args, opts, rec);
  S.run("pane.close", { pane: "p50" });
  await all();
  H().panes = [...PANES.filter(p => p.pane !== "p50"), { ...PANE, pane: "p51" }, { ...PANE, pane: "p60" }];
  S.setShared("comet.panes", { ...w.h.shared.get("comet.panes"), tok3: { pane: "p60", beside: "p1", point: MACID, at: Date.now() } });
  const B = S.open(w.mod.main.default, { dock: "tok3" }, "p60");
  views = [w.root, A, B];
  for (let t = 0; t < 600; t += 20) await all(20);
  const m = A.monitor, z = m.zoom || 1, ch = m.chrome(), r = m.dropBox();
  assert(r, "(10: pane A shows Init's drop box)");
  const x = (ch.x + r.x + r.w / 2) * z, y = (ch.top + ch.y + r.y + r.h / 2) * z;
  const ev = (more = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: { x: 0, y: 0, width: 5000, height: 5000 }, modifiers: {}, ...more });
  S.setShared("ram.track.drag", { at: Date.now(), space: RIFT, terminal: T4, label: "&4 npm" });
  await all();
  w.fire(S.tree(A).root, "on_window_mouse_move", ev({ pressed_button: "left" })); await all();
  w.fire(S.tree(A).root, "on_window_mouse_up:left", ev({ button: "left", click_count: 1 })); await all(20);
  S.setShared("ram.track.drag", null);
  for (let t = 0; t < 2500; t += 50) { work(w); await all(50); }
  w.core.exec = ex;
  const calls = w.core.calls.filter(c => c[0] === "track").map(c => c.join(" "));
  assert(JSON.stringify(w.core.tracks) === JSON.stringify([T4]) && drawn(A).live.includes(NPM) && drawn(B).live.includes(NPM),
    `10: T4 let go on Init again while a later round's off of it was on its way: asked on again after it, recorded and drawn at work in both panes (${JSON.stringify({ tracks: w.core.tracks, A: drawn(A), B: drawn(B), calls })})`);
  noErrors(w);
  pass("10: a terminal let go on Init again while another view's round still had its off on the way: that round asks it on again after its offs, so it ends recorded and drawn at work");
}

// ---- 11. (REV-FIX-2Cc's Nit 4, its revert M3) macForget asks off the terminals comet.mac lists -------------------------
// (A close a living copy runs itself, the layout's Q on Init (nav.js close, macForget), with Init's list not to be had
// (comet-core's answer to it garbled for 1.5 s) and the layout not knowing T9 (its list never came): T9, which comet.mac
// lists (as a view gone without a close, a hot reload's, left it), is asked off from that list, at the close itself: 1.5 s
// on, Init's list still garbled (so no round could list it), comet-core records nothing. Then the list back and Init marked
// again: T9 not drawn lit. Its revert (macForget's known terminals alone) leaves T9 recorded until a round can list it.)
if (on(11)) {
  const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
    shared: { "comet.mark": { space: MACID, at: 1 }, "comet.mac": { at: 1, terms: [T9] } } });
  w.h.terminals = RECS;
  w.core.tracks.push(T9);
  const ex = w.core.exec.bind(w.core);
  let garble = true;
  w.core.exec = (args, opts, rec) => garble && args.join(" ") === "track --space mac" ? (w.core.calls.push(args), Promise.resolve({ code: 0, stdout: "not json\n", stderr: "" })) : ex(args, opts, rec);
  const m = w.monitor(), all = draws(w, () => [w.root]);
  await all(10); await all(10); await all(50);
  assert(m.space?.id === MACID && Array.isArray(m.macTerms) && !m.macTerms.length, `(11: the layout on Init, its list not had: ${JSON.stringify({ space: m.space?.id, terms: m.macTerms })})`);
  await w.click("top-close");
  for (let t = 0; t < 1500; t += 50) await all(50);
  assert(!m.space && !w.h.shared.get("comet.mark"), "(11: the layout's Q: no space, no mark)");
  assert(offsOf(w, T9) >= 1 && !w.core.tracks.length, `11: the layout's Q on Init, Init's list garbled: T9, which only comet.mac listed, asked off at the close; 1.5 s on comet-core records nothing (${JSON.stringify({ tracks: w.core.tracks, calls: w.core.calls.filter(c => c[0] === "track").map(c => c.join(" ")) })})`);
  garble = false;
  S.setShared("comet.mark", { space: MACID, at: Date.now() });
  const seen = await watchInit(w, () => [w.root], 1500, 25, [T9], "11: Init marked again after the layout's Q");
  w.core.exec = ex;
  assert(seen.frames > 30, `(11: the layout drew Init: ${seen.frames} frames)`);
  assert(!w.core.tracks.length && !seen.bad.length && seen.rows >= 2, `11: Init marked again never draws T9 lit or at work (${seen.bad.join("; ") || `${seen.rows} rows`}; ${JSON.stringify(w.core.tracks)})`);
  noErrors(w);
  pass("11: a close a living copy runs (the layout's Q on Init) with Init's list not to be had asks off at once the terminal only comet.mac lists; Init opened again shows it unrecorded");
}

// ---- 12. (FIX-2Cj, REV-FIX-2Ch's issue 1) a HEAP row let go on Init during a round: drawn recorded only as comet-core says --
// (A terminal asked on while Init's round runs is in the round's TERMS (comet.mac's, so a view ending before its answer asks
// it off), and 708f541f's macAsk drew TERMS: lit one call before its own on was answered, and lit for good when that on
// failed. The layout on Init (its terminals idle, so its empty Inspector lists the running commands, a dot each: lit is
// recorded), T4 recorded; Herdr closes a pane W on Init and a pane P is docked on Init at once (Init's next view): both run
// their rounds. (a) The review's probe P3: every track and always call 150 ms, T5 (never recorded) let go on P during its
// round, T5's on answered garbled: no frame of the layout lights T5, P's hint line says it couldn't record it and nothing
// says it records it, comet.mac lists T5, comet-core records nothing. (b) A terminal the round turns off, let go as it does:
// every off 400 ms on its way, ((FIX-2Cn) T9 (recorded by another client before the close, no view knew it: the only kind of
// terminal the rounds turn off here, the layout living on Init recording T4)) let go on P during the rounds' offs, every on
// of T9 from then garbled (so the round's own asking on again too): once the rounds end, no frame of the layout lights T9, P
// says it couldn't record it, comet-core records T4 alone. (The review's three lines, the round's terms its list named, light
// it.) In both comet-core records T4 still: the layout's view records it. ((FIX-2Cr, item 1) (c) b with P's own on answered (garbled)
// 500 ms late, after the layout's round has asked T9 on again: since FIX-2Cr's item 1 takes a failed on out of the round's KEEP
// at once, b's rounds no longer ask T9 on again, and FXJ-2 and FXJ-3 no longer showed there.))
// ((FIX-2Cx, item 6; the lead's call: re-aimed) Until item 6 a drop wrote comet.mac's list, the round's KEEP and the layout's record
// at the click, and the last check read comet.mac as P's round left it: it listed T, asked on since the view's end. The drop now
// waits on P's round before it writes them, just before its on is sent (main.js macTrack), so as P's round leaves comet.mac, T's on
// isn't sent and T isn't listed. FIX-2Cj's rule (comet.mac names each terminal asked on, answered or not, so a view ending before
// the answer asks it off) is judged as it's sent: T's on is sent once P's round has ended, comet.mac lists T and the round's KEEP
// spares it as it's sent, comet.mac names T nowhere (its list, KEEP, the layout's record) from the drop until then, nor after its
// on failed. (d) a with T5's on answered: sent once P's round has ended, listed from then, comet-core records it, P says it
// records it, and no frame of the layout lights it while comet-core doesn't record it. With item 6, b's and c's rounds no longer
// ask T9 on again (P's drop is asked on after P's round, the layout's has ended by then), so FXJ-1..3 and FXI-8 showed nowhere:
// (e) c the other way round (P's pin answered at once, the layout's round's list 300 ms late): P's round ends first, its drop
// is asked on then (answered garbled 500 ms late), and the layout's round, its off of T9 landing after, asks T9 on again (garbled):
// no frame of the layout lights T9 once its round has ended; (f) the same with every on answered: the layout lights T9 only while
// comet-core records it, and comet-core records it at the end. FIX-2Cj's old form, comet.mac as P's round leaves it listing a
// terminal asked on during the round, is 30's now: such an ask comes from a view with no round of its own running.)
if (on(12)) {
  // (FIX2CH_12=a, ..., f: one case alone.)
  for (const how of (process.env.FIX2CH_12 ?? "a,b,c,d,f,e").split(",")) {
    const P2 = { ...PANE, pane: "p60" };
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const W = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    let views = [w.root, W];
    const all = draws(w, () => views);
    await all(10); await all(10);
    S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
    await all(10); await all(50);
    const d0 = drawn(w.root);
    assert(m.space?.id === MACID && d0.rows >= 3 && d0.lit.includes(T4) && !d0.lit.includes(T5) && (W.monitor.macTerms ?? []).includes(T4), `(12${how}: the layout on Init lists the running commands, T4 lit, and the pane on Init knows T4: ${JSON.stringify({ space: m.space?.id, drawn: d0, pane: W.monitor.macTerms })})`);
    // ((b, c) T9 recorded by another client: no view asks again, so none knows it.)
    const asA = how === "a" || how === "d", answered = how === "d" || how === "f";
    if (!asA) w.core.tracks.push(T9);
    const ex = w.core.exec.bind(w.core);
    let garbleT4 = false, offsSent = 0;
    const garbled = args => (w.core.calls.push(args), Promise.resolve({ code: 0, stdout: "not json\n", stderr: "" }));
    if (asA) {
      // ((d) T5's on answered as comet-core does.)
      w.core.sleep.track = 150; w.core.sleep.always = 150;
      w.core.exec = (args, opts, rec) => how === "a" && args.join(" ") === `track --space mac --terminal ${T5} on` ? garbled(args) : ex(args, opts, rec);
    } else {
      // (P, Init's next view, asks the pin first: its round ends well after the layout's.) ((c) P's own on, the first, answered
      // garbled 500 ms late; the rounds' asking on again garbled at once.) ((FIX-2Cx, item 6) (e, f) The other way round: P's pin
      // answered at once and the layout's round's list 300 ms late, so P's round ends first, and P's drop, asked on as it ends, is
      // asked on again by the layout's round after its off: (e) as c, (f) every on answered.)
      const rev = how === "e" || how === "f", root = H().viewCopy.get(w.root);
      w.core.sleep.always = rev ? 0 : 200;
      let first = how === "c" || how === "e", slow = rev;
      const late = args => (w.core.calls.push(args), new Promise(r => H().timers.push({ at: H().clock + 500, sleep: true, view: null, copy: null, fn: () => r({ code: 0, stdout: "not json\n", stderr: "" }) })));
      const after = (ms, args, opts, rec) => new Promise(r => H().timers.push({ at: H().clock + ms, sleep: true, view: null, copy: null, fn: () => r(ex(args, opts, rec)) }));
      w.core.exec = (args, opts, rec) => {
        const c = args.join(" ");
        if (slow && c === "track --space mac" && (rec?.task ?? rec?.view) === root) { slow = false; return after(300, args, opts, rec); }
        if (how !== "f" && garbleT4 && c === `track --space mac --terminal ${T9} on`) return first ? (first = false, late(args)) : garbled(args);
        if (args.includes("off")) { offsSent += args.includes(T9) ? 1 : 0; return after(400, args, opts, rec); }
        return ex(args, opts, rec);
      };
    }
    const t0 = H().clock;
    S.run("pane.close", { pane: "p50" });
    await all();
    assert(H().dead.has(W), `(12${how}: the pane W closed)`);
    // (A pane docked on Init at once: Init's next view.)
    H().panes = [...PANES.filter(p => p.pane !== "p50"), P2];
    S.setShared("comet.panes", { tok2: { pane: "p60", beside: "p1", point: MACID, at: Date.now() } });
    const P = S.open(w.mod.main.default, { dock: "tok2" }, "p60");
    views = [w.root, P];
    await all(10); await all(asA ? 10 : 40);
    const T = asA ? T5 : T9, label = asA ? "&5 rg" : "&9 make";
    // (Let go during the rounds: RAM's side column dragging T's HEAP row over P's process Inspector.)
    const pm = P.monitor, z = pm.zoom || 1, ch = pm.chrome(), r = pm.dropBox();
    assert(r && pm.space?.id === MACID, `(12${how}: P shows Init's drop box)`);
    const x = (ch.x + r.x + r.w / 2) * z, y = (ch.top + ch.y + r.y + r.h / 2) * z;
    const ev = (more = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: { x: 0, y: 0, width: 5000, height: 5000 }, modifiers: {}, ...more });
    const live = { P: Boolean(pm.macGate?.live), layout: Boolean(m.macGate?.live) };
    // (comet.mac as P's round leaves it, once P's own answer to it is taken (macAsk awaits the round first).)
    const macAtEnd = pm.macGate?.p?.then(() => w.h.shared.get("comet.mac") ?? null);
    // ((FIX-2Cx, item 6) Where comet.mac V names T: its list, the round's KEEP, the layout's record. Each on of T as it's sent: when,
    // whether P's round was still running, what comet.mac named then.)
    const names = (v = w.h.shared.get("comet.mac")) => ({ terms: (v?.terms ?? []).includes(T), keep: (v?.forget?.keep ?? []).includes(T), layout: (v?.layout?.terms ?? []).includes(T) });
    const named = v => Object.values(names(v)).some(Boolean);
    const sends = [], early = [], sender = w.core.exec;
    w.core.exec = (args, opts, rec) => { if (args.join(" ") === `track --space mac --terminal ${T} on`) sends.push({ at: H().clock - t0, round: Boolean(pm.macGate?.live), ...names() }); return sender(args, opts, rec); };
    const unsent = what => { if (!sends.length && named() && early.length < 3) early.push(`${what}: ${JSON.stringify(names())}`); };
    garbleT4 = true;
    S.setShared("ram.track.drag", { at: Date.now(), space: RIFT, terminal: T, label });
    await all();
    w.fire(S.tree(P).root, "on_window_mouse_move", ev({ pressed_button: "left" })); await all();
    w.fire(S.tree(P).root, "on_window_mouse_up:left", ev({ button: "left", click_count: 1 }));
    unsent("at the drop");
    await all(10);
    S.setShared("ram.track.drag", null);
    const dropAt = H().clock - t0;
    assert(live.P && live.layout && (asA || (dropAt < 400 && offsSent >= 1 && !offsOf(w, T9))), `(12${how}: let go ${dropAt} ms after the close, while P's round and the layout's ran${!asA ? ", their offs of T9 on their way" : ""}: ${JSON.stringify({ live, sent: offsSent, landed: offsOf(w, T9) })})`);
    // (Every frame for 3 s: the layout's dots, both hint lines.)
    const bad = [], said = [];
    let frames = 0;
    for (let t = 0; t < 3000; t += 10) {
      unsent(`at ${H().clock - t0} ms`);
      await all(10);
      const at = H().clock - t0, d = drawn(w.root);
      frames++;
      unsent(`at ${at} ms`);
      // ((b) T9 was recorded until the rounds' offs landed: judged once the layout's own round has ended. (W's end didn't know
      // T9: the layout's round's off is the first on its way, P's after its pin.)) ((d, f) Lit only while comet-core records it.)
      if (d.lit.includes(T) && (answered ? !w.core.tracks.includes(T) : how === "a" || !m.macGate?.live) && bad.length < 3) bad.push(`at ${at} ms the layout lit ${T} (comet-core records ${JSON.stringify(w.core.tracks)}; its list ${JSON.stringify(m.macTerms)})`);
      for (const [who, v] of [["P", P], ["layout", w.root]]) { const h = text(byIdIn(v, "hint-text")); if (h.includes(answered ? `couldn't record ${label}` : `records ${label} now`) && said.length < 3) said.push(`${who} at ${at} ms: ${h}`); }
    }
    w.core.exec = ex;
    const hint = text(byIdIn(P, "hint-text")), mac = await macAtEnd, end = w.h.shared.get("comet.mac");
    if (answered) {
      assert(frames > 200 && !bad.length && [T4, T].every(t => w.core.tracks.includes(t)) && drawn(w.root).lit.includes(T),
        `12${how}: ${T} let go on Init's next view during its round, its on answered${how === "f" ? " (the layout's round's off of it, landing after, followed by its asking on again)" : ""}: comet-core records it (and T4), the layout draws it lit, and no frame of the layout lit it while comet-core didn't record it (${bad.join("; ") || JSON.stringify({ tracks: w.core.tracks, drawn: drawn(w.root) })})`);
      assert(hint.includes(`records ${label} now`) && !said.length, `12${how}: P's hint line says it records ${label}, and no hint line says it couldn't record it (${JSON.stringify({ hint, said })})`);
    } else {
      assert(frames > 200 && !bad.length && JSON.stringify(w.core.tracks) === JSON.stringify([T4]) && !drawn(w.root).lit.includes(T),
        `12${how}: ${how === "a" ? "T5 (never recorded)" : "T9, which the rounds turned off,"} let go on Init's next view during its round, its own on failing: no frame of the layout on Init draws it recorded (its dot lit), and comet-core records T4 alone, the layout's (${bad.join("; ") || JSON.stringify({ tracks: w.core.tracks, drawn: drawn(w.root) })})`);
      assert(hint.includes(`couldn't record ${label}`) && !said.length, `12${how}: P's hint line says it couldn't record ${label}, and no hint line says it records it (${JSON.stringify({ hint, said })})`);
    }
    // ((e, f) Checked after what's drawn, f before e, so a round that doesn't ask T9 on again shows in f's frames and end: the
    // layout's round asked T9 on again after its off, P's on asked as P's round ended.)
    if (how === "e" || how === "f") assert(sends.length >= 2 && sends[1].at > sends[0].at, `(12${how}: P's round ended first, its drop asked on then, and the layout's round asked T9 on again after its off: ${JSON.stringify(sends)})`);
    // ((FIX-2Cx, item 6; re-aimed: FIX-2Cj's "comet.mac as P's round leaves it still lists T") Not lost, and never listed unsent.)
    const s0 = sends[0];
    assert(s0 && !s0.round && s0.terms && s0.keep && !early.length && mac?.forget?.done === true && !named(mac) && (answered ? names(end).terms : !named(end)),
      `12${how}: ${T}'s on sent once P's round had ended, comet.mac listing it and the round's KEEP sparing it as it's sent (a view ending before its answer asks it off), comet.mac naming it nowhere before (at the drop, in any frame, as P's round left it) ${answered ? "and listing it once comet-core records it" : "nor once its on failed"} (${JSON.stringify({ sends, early, atRoundEnd: mac, end })})`);
    noErrors(w);
  }
  pass("12: a HEAP row let go on Init's next view during its round (T5, never recorded; or T9, which the rounds turned off, every off late), its own on failing: no frame draws it recorded (the layout's dot unlit), the hint says it couldn't record it, comet-core records only the layout's T4; (d) answered: lit only once recorded; its on sent once the round has ended, comet.mac listing it as it's sent and naming it nowhere before; (e, f) the layout's round, ending last, asks it on again: drawn as that answer says");
}

// ---- 13. (FIX-2Cj, REV-FIX-2Ch's issue 2; the lead's call: take the fix) serve down as a view of Init ends: Init closed too -
// (That end's `close --space mac` is lost with its offs, and serve, back, keeps Init open (open.json) recording what its
// terminals run until the round turns them off: Init's next view drew npm's package.json, read after his close, and
// comet-core's own list (RAM's poll) named Init again. A round run after a failed try closes Init in comet-core too, its
// offs done, when no view shows Init's record (nav.js macRound, Nav macUnshown), never for an Init watched all the time.
// Every frame of Init's next view is judged: no package.json drawn anywhere (the map's row, the files Inspector, a
// process's file), npm never at work, T4 never lit. (a) The review's probe P2: the layout on rift (living on) runs the
// round again about 1 s after serve is back, RAM's poll having listed Init again meanwhile (its tab's ✕ drawn: recorded);
// once it has run, the ✕ is gone and comet-core lists no Init; Init marked 3 s on; (b) Init marked 200 ms after serve is
// back: its next view runs the round, closing Init under itself before it opens a fresh one; (c) a guard: the layout on
// Init the whole time (that end closed nothing: the mark shows Init): its own round after the failed try closes nothing,
// its record (package.json) still drawn, ((FIX-2Cn) and turns nothing off: T4 is the layout's, npm at work); (d) a guard:
// Init pinned (watched all the time) after the failed try: the round turns nothing off and closes nothing; (e) a guard: the
// mark on Init with the layout's copy gone (← RAM), a pane on rift living on runs the round: it closes nothing (the mark
// shows Init) ((FIX-2Cn) nor turns the layout's T4 off), and the layout back on Init draws its record, npm at work;
// (f) that round's close failing (serve gone again for it): the round is run again ROUND_AGAIN_MS on and closes Init then;
// (g) serve down only 500 ms at the end, back before the round's first try (so it never fails): the layout living on runs
// it, gets its list and closes Init too; Init marked 3 s on draws nothing of what was recorded since. (a), (b) and (f) fail
// on 708f541f; (g) on 708f541f and on 40231ea1 (a close after a failed try only).)
if (on(13)) {
  const pkgDrawn = v => S.tree(v).all.some(n => String(S.idOf(n) ?? "").includes("package.json") || (n.kids ?? []).some(k => typeof k === "string" && k.includes("package.json")));
  const closes = log => log.filter(([, c]) => c === "close --space mac").length;
  // (RAM's poll (its main.js askComet, every 2 s): comet-core's own list written into comet.open.)
  const ramPoll = w => S.setShared("comet.open", { at: Date.now(), spaces: [...w.core.open.keys()].map(id => ({ id, name: w.core.names?.[id] ?? id, ...(w.core.always.has(id) ? { always: true } : {}) })) });
  // (Init's tab under the pointer draws its ✕ (stop recording) only while comet.open lists Init as recorded: draw.js treeTabs.)
  const tabX = async (w, only) => { await only(10); await w.hover(`top-tab:${MACID}`); await only(10); const x = Boolean(w.byId(`top-tab-x:${MACID}`)); await w.hover(`top-tab:${MACID}`, false); await only(10); return x; };
  // (Init marked: its next view's frames for 2.5 s, the programs at work.)
  async function nextView(w, m, only, said) {
    S.setShared("comet.mark", { space: MACID, at: Date.now() });
    const bad = [];
    let frames = 0;
    for (let t = 0; t < 2500; t += 25) {
      work(w);
      await only(25);
      if (m.space?.id !== MACID) continue;
      frames++;
      const d = drawn(w.root), pkg = pkgDrawn(w.root);
      if ((pkg || d.live.includes(NPM) || d.lit.includes(T4)) && bad.length < 3) bad.push(`at ${t + 25} ms: package.json ${pkg ? "drawn" : "not drawn"}, live ${JSON.stringify(d.live)}, lit ${JSON.stringify(d.lit)}`);
    }
    assert(frames > 50, `(13: the layout drew Init: ${frames} frames)`);
    assert(!bad.length && !w.core.tracks.length && drawn(w.root).rows >= 2,
      `${said}: no frame draws npm's package.json, read after his close, nor npm at work or T4 recorded; Init empty (${bad.join("; ") || JSON.stringify({ tracks: w.core.tracks, rows: drawn(w.root).rows })})`);
  }
  for (const how of (process.env.FIX2CH_13 ?? "a,b,c,d,e,f,g").split(",")) {
    if (how === "e") continue;
    const onInit = how === "c";
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: onInit ? MACID : RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    const all = draws(w, () => [w.root, v]);
    await all(10); await all(10); await all(50);
    if (onInit) { for (let t = 0; t < 500; t += 50) { work(w); await all(50); } }
    assert((v.monitor.macTerms ?? []).includes(T4) && (!onInit || (pkgDrawn(w.root) && drawn(w.root).live.includes(NPM))), `(13${how}: the pane on Init knows T4${onInit ? "; the layout on Init draws npm at work and its package.json" : ""}: ${JSON.stringify({ terms: v.monitor.macTerms, layout: drawn(w.root) })})`);
    // (serve down as Herdr closes the pane on Init: its offs and (but for c) Init's close lost.)
    w.core.mode = "no_engine";
    S.run("pane.close", { pane: "p50" });
    const only = draws(w, () => [w.root]);
    for (let t = 0; t < (how === "g" ? 500 : 3000); t += 100) await only(100);
    const tried = w.h.shared.get("comet.mac")?.forget;
    assert(H().dead.has(v) && w.core.tracks.includes(T4) && w.core.open.has(MACID) && (how === "g" ? tried && !tried.failed && tried.done !== true : tried?.failed), `(13${how}: serve down at the close: T4 still in track.json, Init still open in serve, the round ${how === "g" ? "not tried yet" : "tried and failed"}: ${JSON.stringify({ tracks: w.core.tracks, open: [...w.core.open.keys()], mac: w.h.shared.get("comet.mac") })})`);
    if (how === "d") w.core.always.add(MACID);
    w.core.mode = "ok";
    // ((f) The round's close answered as if serve were down again, once.)
    const ex = w.core.exec.bind(w.core);
    let failOnce = how === "f";
    if (failOnce) w.core.exec = (args, opts, rec) => { if (failOnce && args.join(" ") === "close --space mac") { failOnce = false; const was = w.core.mode; w.core.mode = "no_engine"; const r = ex(args, opts, rec); w.core.mode = was; return r; } return ex(args, opts, rec); };
    const C = callLog(w);
    if (how === "a" || how === "f" || how === "g") {
      ramPoll(w);
      await only(50);
      assert(await tabX(w, only), `(13${how}: RAM's poll lists Init again (still open in serve): its tab's ✕ drawn under the pointer: ${JSON.stringify({ tabs: S.tree(w.root).all.map(n => S.idOf(n)).filter(x => typeof x === "string" && x.startsWith("top-tab")), open: w.h.shared.get("comet.open") })})`);
    }
    if (how === "b") {
      for (let t = 0; t < 200; t += 50) { work(w); await only(50); }
      assert(w.h.shared.get("comet.mac")?.forget?.done !== true, `(13b: serve back 200 ms, the round not run again yet: ${JSON.stringify(w.h.shared.get("comet.mac"))})`);
    } else {
      for (let t = 0; t < (how === "f" ? 7000 : 4000); t += 100) { work(w); await only(100); }
    }
    w.core.exec = ex;
    // ((a), (f) What comet-core holds and the layout's Init tab draws before Init is marked again: judged after the frames.)
    const before = { tracks: [...w.core.tracks], open: [...w.core.open.keys()], closes: closes(C.log), tabX: how === "a" || how === "f" || how === "g" ? await tabX(w, only) : null, comet: w.h.shared.get("comet.open") ?? null };
    if (how === "a" || how === "b" || how === "f" || how === "g") {
      await nextView(w, m, only, `13${how}: Init marked ${how === "b" ? "200 ms after serve is back (its next view runs the round)" : `after the living copy's round${how === "f" ? " (its close failed once, then run again)" : how === "g" ? " (serve back before its first try)" : ""}`}`);
      if (how === "b") assert(closes(C.log) === 1 && C.log.findIndex(([, c]) => c === "close --space mac") < C.log.findIndex(([, c]) => c === "open --space mac"), `13b: Init's next view closed Init before it opened it (${JSON.stringify(C.log.filter(([, c]) => /mac/.test(c)).map(([t, c]) => `${t} ${c}`))})`);
      else assert(!before.tracks.length && !before.open.includes(MACID) && before.closes === (how === "f" ? 2 : 1) && !before.tabX && !(before.comet?.spaces ?? []).some(s => s?.id === MACID),
        `13${how}: serve down as a view of Init ended, back ${how === "g" ? "500 ms" : "3 s"} on: the layout living on ran the round${how === "g" ? "" : " again"}, T4 off, and closed Init in comet-core${how === "f" ? " (its first close failing: again ROUND_AGAIN_MS on)" : ""}, so comet-core's own list (RAM's poll) names no Init, nor comet.open: Init's tab draws no ✕ (${JSON.stringify(before)})`);
    }
    if (how === "c") {
      const d = drawn(w.root);
      // ((FIX-2Cn) T4 is the layout's: its view records it, so the round spares it, as the pane's end did.)
      assert(JSON.stringify(w.core.tracks) === JSON.stringify([T4]) && w.core.open.has(MACID) && !closes(C.log) && pkgDrawn(w.root) && d.live.includes(NPM),
        `13c: the layout on Init the whole time: after the failed try its round turns nothing off (T4 is the layout's) and closes nothing (Init open in comet-core, its record kept: package.json still drawn, npm at work) (${JSON.stringify({ tracks: w.core.tracks, open: [...w.core.open.keys()], closes: closes(C.log), drawn: d })})`);
    }
    if (how === "d") {
      assert(w.core.tracks.includes(T4) && w.core.open.has(MACID) && !closes(C.log) && !C.log.some(([, c]) => c.endsWith(" off")),
        `13d: Init watched all the time after the failed try: the round turns nothing off and closes nothing (${JSON.stringify({ tracks: w.core.tracks, open: [...w.core.open.keys()], calls: C.log.filter(([, c]) => /mac/.test(c)).map(([t, c]) => `${t} ${c}`) })})`);
    }
    C.done();
    noErrors(w);
  }
  // (e) The mark on Init, the layout's copy gone (← RAM: SWITCH_KEEPS keeps the mark), a pane on rift (p70) living on.
  if ((process.env.FIX2CH_13 ?? "e").split(",").includes("e")) {
    const L70 = { ...PANE, pane: "p70" };
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [...PANES, L70], focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 }, tok7: { pane: "p70", beside: "p1", point: RIFT, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), L = S.open(w.mod.main.default, { dock: "tok7" }, "p70"), m = w.monitor();
    let views = [w.root, v, L];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 500; t += 50) { work(w); await all(50); }
    assert(pkgDrawn(w.root) && L.monitor.space?.id === RIFT && (v.monitor.macTerms ?? []).includes(T4), `(13e: the layout on Init draws npm's package.json, the pane p70 shows rift: ${JSON.stringify({ L: L.monitor.space?.id, terms: v.monitor.macTerms })})`);
    await S.closeCopy(w.root);
    views = [v, L];
    w.core.mode = "no_engine";
    S.run("pane.close", { pane: "p50" });
    views = [L];
    for (let t = 0; t < 3000; t += 100) await all(100);
    assert(H().dead.has(v) && w.h.shared.get("comet.mark")?.space === MACID && w.h.shared.get("comet.mac")?.forget?.failed, `(13e: serve down at the close, the mark still on Init, the round tried and failed: ${JSON.stringify(w.h.shared.get("comet.mac"))})`);
    w.core.mode = "ok";
    const C = callLog(w);
    for (let t = 0; t < 4000; t += 100) { work(w); await all(100); }
    assert(JSON.stringify(w.core.tracks) === JSON.stringify([T4]) && w.h.shared.get("comet.mac")?.forget?.done === true, `(13e: the pane on rift ran the round again: T4 spared, the layout's kept view's: ${JSON.stringify({ tracks: w.core.tracks, mac: w.h.shared.get("comet.mac") })})`);
    const shut = { closes: closes(C.log), open: w.core.open.has(MACID) };
    // (Back in the layout: a new copy on Init.)
    const L2 = S.open(w.mod.main.default, {});
    views = [L2, L];
    for (let t = 0; t < 1000; t += 50) await all(50);
    const d = drawn(L2);
    assert(L2.monitor.space?.id === MACID && pkgDrawn(L2) && d.live.includes(NPM) && !shut.closes && shut.open && !closes(C.log),
      `13e: the mark on Init with the layout's copy gone, a pane on rift living on runs the round after the failed try: it closes nothing and turns nothing of the layout's off (its kept view), and the layout back on Init draws its record (package.json), npm at work (${JSON.stringify({ space: L2.monitor.space?.id, drawn: d, shut, closes: closes(C.log) })})`);
    C.done();
    noErrors(w);
  }
  pass("13: serve down as a view of Init ended (that end's close of Init lost), back 3 s or 500 ms on: the round closes Init in comet-core too (no package.json read after his close, npm never at work, in Init's next view, opened after that round or running it itself; comet-core's own list names no Init, Init's tab no ✕), run again when that close fails; not under a view on Init the whole time, nor while the mark shows Init, nor for an Init watched all the time");
}

// ---- 14. a hidden pane on Init keeps every terminal Init records: Init's next view draws them recorded from its first picture --
// (FIX-2Ch: Init's next view takes its terminals as none while its round runs (main.js macGated), so its first picture, drawn
// before its own list comes, shows no terminal recorded (FXI-15). ((FIX-2Cn; the lead: "the round turns off only those no live
// or kept view of Init records") A pane on Init shows Init's whole record, so it records every terminal Init records: its
// being hidden (never drawn, its loop asleep) changes nothing. A pane on Init in a hidden tab, a pane W on Init with T4's npm
// at work; Herdr closes W (Init stays open: the hidden pane shows it), nothing is asked off and no round is marked; Init
// marked 100 ms on: from its first picture the layout draws npm at work, as comet-core records it. (Before, W's end turned
// T4 off, and every frame drew npm ended.) The first picture over a record kept with a terminal off: 16h.)
if (on(14)) {
  const tabs = [{ id: "tb1", index: 1, name: "1", active: true }, { id: "tb2", index: 2, name: "2", active: false }];
  const HID = { ...PANE, pane: "p70", tab: "tb2" };
  const w = await world({ spaces: [riftSpace({ tabs })], pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [...PANES, HID], focused: FOCUS,
    shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 }, tok7: { pane: "p70", beside: "p1", point: MACID, at: 1 } } } });
  w.h.terminals = RECS;
  w.core.tracks.push(T4);
  // ((FIX-2Co) The hidden pane's copy as Herdr runs one: started as he looked at its tab once (stub.mjs openSeen), asleep since.)
  const W = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), V = S.openSeen(w.mod.main.default, { dock: "tok7" }, "p70"), m = w.monitor();
  const all = draws(w, () => [w.root, W]);
  await all(10); await all(10);
  for (let t = 0; t < 500; t += 50) { work(w); await all(50); }
  assert(drawn(W).live.includes(NPM) && V.monitor.space?.id === MACID && !S.drawnNow(V) && m.space?.id === RIFT, `(14: W on Init draws npm at work, the hidden pane on Init not drawn since he looked, the layout on rift: ${JSON.stringify({ W: drawn(W), V: V.monitor.space?.id, layout: m.space?.id })})`);
  S.run("pane.close", { pane: "p50" });
  const only = draws(w, () => [w.root]);
  for (let t = 0; t < 100; t += 50) await only(50);
  assert(H().dead.has(W) && w.core.open.has(MACID) && JSON.stringify(w.core.tracks) === JSON.stringify([T4]) && !offsOf(w, T4) && !(w.h.shared.get("comet.mac")?.forget && w.h.shared.get("comet.mac").forget.done !== true), `(14: W closed, Init still open in comet-core (the hidden pane shows it), T4 still recorded, nothing asked off, no round marked: ${JSON.stringify({ open: [...w.core.open.keys()], tracks: w.core.tracks, mac: w.h.shared.get("comet.mac") })})`);
  S.setShared("comet.mark", { space: MACID, at: Date.now() });
  const bad = [];
  let frames = 0, pics = 0;
  for (let t = 0; t < 1500; t += 25) {
    if (t % 100 === 0) did(w, T4);
    await only(25);
    if (m.space?.id !== MACID) continue;
    frames++;
    if (!m.pic) continue;
    pics++;
    const d = drawn(w.root);
    if (!d.live.includes(NPM) && bad.length < 3) bad.push(`at ${t + 25} ms: live ${JSON.stringify(d.live)}, lit ${JSON.stringify(d.lit)} (its list ${JSON.stringify(m.macTerms)})`);
  }
  assert(frames > 30 && pics > 10, `(14: the layout drew Init's record: ${frames} frames, ${pics} with a picture)`);
  assert(!bad.length && JSON.stringify(w.core.tracks) === JSON.stringify([T4]) && (m.macTerms ?? []).includes(T4), `14: a hidden pane on Init keeps T4 through W's close: Init's next view draws npm at work in every picture from its first, and comet-core records T4 (${bad.join("; ") || JSON.stringify({ tracks: w.core.tracks, terms: m.macTerms })})`);
  noErrors(w);
  pass("14: a hidden pane on Init records every terminal Init records: Herdr closing another pane on Init turns nothing off, and Init's next view draws T4's npm at work from its first picture (FIX-2Cn; before, W's end turned T4 off)");
}

// ---- 15. (FIX-2Cj, REV-FIX-2Ch's last point) the round's closing stamp: a view's list taken from comet-core before it ran --
// (The round stamps comet.mac as it ends (nav.js forgetDone), so every view on Init that didn't run it asks again. A view
// asking while a mark is there runs the round first, but a drop's on or a row's click asks comet-core itself, and its
// answer lists every terminal comet-core records then, those the round will turn off too. ((FIX-2Cn) A view on Init when
// another's ended records every terminal Init records, so the round turns none of its list off: the view whose list goes
// stale is Init's next view, whose own round failed.) He's on RAM, the mark on rift, a pane L on rift living on; serve down
// as Herdr closes W, the only view on Init (its off of T4 lost); L's round fails; he marks Init on RAM and shows comet's
// layout: Init's next view, its round failing too (it owes Init's close, nav.js macOwe). Serve back: T5's row in the layout's
// running commands clicked (its own round not live: its on goes at once): its answer lists T4 too (still recorded), so the
// layout lit T4's dot. L's round, run again, turns T4 off (Init's next view records nothing from before), closes Init and
// stamps comet.mac: the layout asks again and leaves T4 unlit from 300 ms after it, T5 lit. Without the stamp it lit T4 for
// good though comet-core recorded it no more. ((FIX-2Cr, item 2; REV-FIX-2Cq's issue 2) The setup re-aimed: while the round is
// to run, the layout takes from that answer only T5 and what it drew already (main.js macTrack), so T4 is never lit (25a's
// rule); the round's retry, its stamp and the ask after it as before.))
if (on(15)) {
  // ((FIX-2Cl, REV-FIX-2Cj's issue 3, its probe s15zero) And with comet-core's track calls at 0 ms: the stub's clock stands
  // still within a turn, so the round's closing stamp fell in the view's own answer's millisecond and it read it as the stamp
  // it had seen (74f42664). Every write's stamp strictly after the last (nav.js macStamp).)
  for (const LAT of (process.env.FIX2CH_15 ?? "20,0").split(",").filter(x => x !== "e").map(Number)) {
    const L70 = { ...PANE, pane: "p70" };
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [...PANES, L70], focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 }, tok7: { pane: "p70", beside: "p1", point: RIFT, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const W = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), L = S.open(w.mod.main.default, { dock: "tok7" }, "p70");
    let views = [w.root, W, L];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 500; t += 50) { work(w); await all(50); }
    assert(drawn(W).live.includes(NPM) && L.monitor.space?.id === RIFT, `(15: W on Init draws T4's npm at work, L shows rift: ${JSON.stringify({ W: drawn(W), L: L.monitor.space?.id })})`);
    // (← RAM; serve down as Herdr closes W.)
    await S.closeCopy(w.root);
    w.core.mode = "no_engine";
    S.run("pane.close", { pane: "p50" });
    views = [L];
    for (let t = 0; t < 1500; t += 50) await all(50);
    assert(H().dead.has(W) && w.core.tracks.includes(T4) && w.h.shared.get("comet.mac")?.forget?.failed, `(15: serve down at W's close: L's round failed, T4 still tracked: ${JSON.stringify({ tracks: w.core.tracks, mac: w.h.shared.get("comet.mac") })})`);
    // (He marks Init on RAM (its open failing: serve down) and shows comet's layout: Init's next view; its round fails too.)
    S.setShared("comet.mark", { space: MACID, at: Date.now() });
    const L2 = S.open(w.mod.main.default, {}), lm = L2.monitor;
    views = [L2, L];
    for (let t = 0; t < 300; t += 50) await all(50);
    assert(lm.space?.id === MACID && !lm.nav.opened && lm.nav.macOwe === true, `(15: the layout on Init, its round failed, owing Init's close: ${JSON.stringify({ space: lm.space?.id, opened: lm.nav.opened, owe: lm.nav.macOwe, mac: w.h.shared.get("comet.mac") })})`);
    w.core.mode = "ok";
    // (Each track call LAT ms, as comet-core's take some: the stub's clock stands still within a turn, and a round run in the
    // turn of T5's answer stamped comet.mac with that answer's own millisecond.)
    w.core.sleep.track = LAT;
    // (T5's on's own answer, as comet-core gave it: with its calls at 0 ms the round can run in the same turn as that answer.)
    const ex15 = w.core.exec.bind(w.core);
    let onAnswer = null;
    w.core.exec = (args, opts, rec) => { const p = ex15(args, opts, rec); if (args.join(" ") === `track --space mac --terminal ${T5} on`) Promise.resolve(p).then(r => { try { onAnswer = JSON.parse(String(r?.stdout ?? "").trim().split("\n").pop()).terminals ?? null; } catch { onAnswer = null; } }); return p; };
    // (T5's row in the running commands under the layout's empty Inspector, clicked (its click: macPick, then macTrack).)
    S.call(L2, "event", cx => lm.refresh({ insp: true }, cx));
    await all(10);
    assert(S.tree(L2).all.some(x => S.idOf(x) === `insp-mac:${T5}`), `(15: T5's row drawn among the layout's running commands)`);
    S.call(L2, "event", cx => lm.macPick({ terminal: T5, label: "&5 rg" }, cx)); await all(); await all(10);
    // ((FIX-2Cr, item 8; FIX-2Cn's what's left 12) No hand-drawn frame after the click's answer any more: since FIX-2Cq's item 1 the
    // answer draws the Inspector again itself (main.js macTrack), with no picture yet too.)
    work(w); await all(20);
    assert((onAnswer ?? []).includes(T4) && (onAnswer ?? []).includes(T5) && drawn(L2).lit.includes(T5) && !drawn(L2).lit.includes(T4), `(15, ${LAT} ms: T5's on answered with T4 still recorded: its answer lists ${JSON.stringify(onAnswer)}, the layout takes T5 alone from it (the round to run: FIX-2Cr): it lists ${JSON.stringify(lm.macTerms)} and lights ${JSON.stringify(drawn(L2).lit)}; ${JSON.stringify(w.h.shared.get("comet.mac"))})`);
    // (Frames for 6 s: L's round runs again (ROUND_AGAIN_MS after its failed try), then the layout judged from 300 ms after it.)
    let doneAt = null;
    const bad = [];
    for (let t = 0; t < 6000; t += 50) {
      work(w);
      await all(50);
      if (doneAt === null && w.h.shared.get("comet.mac")?.forget?.done === true) doneAt = t;
      if (doneAt === null || t < doneAt + 300) continue;
      const d = drawn(L2);
      // (T5 recorded: its dot lit, or, once its rg's comet shows (the Inspector then lists the comets), rg at work.)
      if ((d.lit.includes(T4) || d.live.includes(NPM) || !(d.lit.includes(T5) || d.live.includes(RG5))) && bad.length < 3) bad.push(`at ${t} ms (the round done at ${doneAt}): lit ${JSON.stringify(d.lit)}, live ${JSON.stringify(d.live)} (the layout lists ${JSON.stringify(lm.macTerms)}; comet-core records ${JSON.stringify(w.core.tracks)})`);
    }
    assert(doneAt !== null && JSON.stringify(w.core.tracks) === JSON.stringify([T5]), `(15, ${LAT} ms: the round ran again after serve's return: T4 off, T5 recorded: ${JSON.stringify({ doneAt, tracks: w.core.tracks })})`);
    assert(!bad.length, `15 (track calls ${LAT} ms): Init's next view whose list came from comet-core (T5's on) before the round ran again asks again at the round's closing stamp: from 300 ms after it, T4 (turned off) unlit and npm never at work, T5 lit or its rg at work (${bad.join("; ")})`);
    w.core.exec = ex15;
    noErrors(w);
  }
  // ((FIX-2Cn) (e) The round's closing stamp in the millisecond of the stale view's own write (REV-FIX-2Cj's issue 3 again, in
  // 15a's scene): comet-core can't be started as the layout comes (its round fails: it waits 10 s), serve back; as L's round
  // asks Init's list, T5's row is clicked on the layout, its on and L's off of T4 each answered 100 ms on in that order (the on
  // lists T4 still), L's close at once: the layout's own write and L's closing stamp fall in one millisecond, and the layout
  // must still ask again (nav.js macStamp: every stamp strictly after the last): from 300 ms after, T4 unlit. (With no picture
  // yet nothing else draws its Inspector again (15a): drawn every 100 ms here, as a hover or its first picture would.)
  // ((FIX-2Cr, item 2) The layout now takes T5 alone from that answer while L's round is to run, so T4 is never lit here and the
  // closing stamp's millisecond no longer changes what it draws (FXT-2 survived it, retired since: muts-fix2cx-retired.json): a
  // guard now.))
  if ((process.env.FIX2CH_15 ?? "e").split(",").includes("e")) {
    const L70 = { ...PANE, pane: "p70" };
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [...PANES, L70], focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 }, tok7: { pane: "p70", beside: "p1", point: RIFT, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const W = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), L = S.open(w.mod.main.default, { dock: "tok7" }, "p70");
    let views = [w.root, W, L];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 500; t += 50) { work(w); await all(50); }
    await S.closeCopy(w.root);
    w.core.mode = "no_engine";
    S.run("pane.close", { pane: "p50" });
    views = [L];
    for (let t = 0; t < 1500; t += 50) await all(50);
    S.setShared("comet.mark", { space: MACID, at: Date.now() });
    w.core.mode = "missing";
    const L2 = S.open(w.mod.main.default, {}), lm = L2.monitor;
    views = [L2, L];
    for (let t = 0; t < 300; t += 50) await all(50);
    assert(lm.space?.id === MACID && !lm.nav.opened && lm.nav.macOwe === true, `(15e: the layout on Init, its round failed (comet-core not to be started), owing Init's close: ${JSON.stringify({ opened: lm.nav.opened, owe: lm.nav.macOwe })})`);
    w.core.mode = "ok";
    S.call(L2, "event", cx => lm.refresh({ insp: true }, cx));
    await all(10);
    const ex = w.core.exec.bind(w.core), ofL = rec => (rec?.task ?? rec?.view) === H().viewCopy.get(L), later = new Set([`track --space mac --terminal ${T5} on`, `track --space mac --terminal ${T4} off`]);
    let armed = true, clicked = null, onAt = null, closeAt = null;
    w.core.exec = (args, opts, rec) => {
      const a = args.join(" ");
      if (armed && ofL(rec) && a === "track --space mac") { armed = false; clicked = H().clock; S.call(L2, "event", cx => lm.macPick({ terminal: T5, label: "&5 rg" }, cx)); }
      if (ofL(rec) && a === "close --space mac" && closeAt === null) closeAt = H().clock;
      return later.has(a) ? new Promise(r => H().timers.push({ at: H().clock + 100, sleep: true, view: null, copy: null, fn: () => { if (a.endsWith(" on")) onAt = H().clock; r(ex(args, opts, rec)); } })) : ex(args, opts, rec);
    };
    let doneAt = null, mine = null;
    const bad = [];
    for (let t = 0; t < 6000; t += 25) {
      work(w);
      if (t % 100 === 0) S.call(L2, "event", cx => lm.refresh({ insp: true }, cx));
      await all(25);
      const mac = w.h.shared.get("comet.mac");
      if (doneAt === null && mac?.forget?.done === true) { doneAt = t; mine = { seen: lm.macSeenAt, mac: mac.at }; }
      if (doneAt === null || t < doneAt + 300) continue;
      const d = drawn(L2);
      if ((d.lit.includes(T4) || d.live.includes(NPM)) && bad.length < 3) bad.push(`at ${t} ms (the round done at ${doneAt}): lit ${JSON.stringify(d.lit)}, live ${JSON.stringify(d.live)} (the layout lists ${JSON.stringify(lm.macTerms)})`);
    }
    w.core.exec = ex;
    // ((dc294127 closes nothing there: the mark counted. The close, when there's one, in that millisecond too.))
    assert(clicked !== null && doneAt !== null && onAt !== null && onAt === clicked + 100 && (closeAt === null || closeAt === onAt) && JSON.stringify(w.core.tracks) === JSON.stringify([T5]), `(15e: the click as L's round asked Init's list, its answer and L's close in one millisecond: ${JSON.stringify({ clicked, onAt, closeAt, doneAt, mine, tracks: w.core.tracks })})`);
    assert(!bad.length, `15e: Init's next view's own write and another copy's closing stamp in one millisecond: it asks again, and from 300 ms after the round T4 is unlit and npm never at work (${bad.join("; ")})`);
    noErrors(w);
  }
  // ((FIX-2Cl, REV-FIX-2Cj's issue 3) Two views' writes of comet.mac in one millisecond (comet-core's calls 0 ms), each read as
  // the other's stamp before (74f42664: every stamp the clock): (b) the layout on Init records T5 (its HEAP row let go there:
  // macTrack) and in the same turn the pane V on Init stops T4 (its row's ✕: macStop), each answer stamped: the layout, V's
  // stamp its own, never asked again and drew T4's npm at work for good; (c) the layout records T5 and in the same turn
  // Herdr closes V. ((FIX-2Cn) V's end spares what the layout's view records, T5 among it as it's asked (nav.js layoutAsked):
  // a guard now; before, V's end turned T5 and T4 off.) From 300 ms after, (b) both views draw rg at work and npm ended; (c)
  // the layout draws both at work.)
  // ((FIX-2Cn) (d) The layout's drop of T5 asked (its track calls 100 ms) and Herdr closing V before its answer: V's end spares
  // T5 as the layout asked it (nav.js layoutAsked), so the layout draws rg at work once it's answered.)
  for (const how of (process.env.FIX2CH_15B ?? "b,c,d").split(",")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [...PANES, { ...PANE, pane: "p51" }], focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok2: { pane: "p51", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const V = S.open(w.mod.main.default, { dock: "tok2" }, "p51"), m = w.monitor();
    let views = [w.root, V];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 500; t += 50) { work(w); await all(50); }
    assert(drawn(V).live.includes(NPM) && drawn(w.root).live.includes(NPM) && (m.macTerms ?? []).includes(T4) && (V.monitor.macTerms ?? []).includes(T4), `(15${how}: the layout and V on Init draw T4's npm at work: ${JSON.stringify({ layout: drawn(w.root), V: drawn(V) })})`);
    const t0 = H().clock;
    if (how === "d") w.core.sleep.track = 100;
    S.call(w.root, "event", cx => m.macTrack({ terminal: T5, label: "&5 rg", space: null, at: Date.now() }, cx));
    if (how === "b") S.call(V, "event", cx => V.monitor.macStop(T4, "&4 npm", cx));
    await all();
    if (how === "c" || how === "d") { S.run("pane.close", { pane: "p51" }); views = [w.root]; await all(); }
    if (how === "d") { for (let t = 0; t < 300; t += 25) { work(w); await all(25); } }
    assert((how === "d" || H().clock === t0) && JSON.stringify([...w.core.tracks].sort()) === JSON.stringify(how === "b" ? [T5] : [T4, T5]), `(15${how}: ${how === "d" ? "the drop asked, V closed before its answer" : "both in one millisecond"}, comet-core records ${how === "b" ? "T5 alone" : "T4 and T5 (the layout's)"}: ${JSON.stringify({ ms: H().clock - t0, tracks: w.core.tracks, mac: w.h.shared.get("comet.mac") })})`);
    const bad = [];
    for (let t = 0; t < (how === "b" || how === "d" ? 1500 : 900); t += 25) {
      work(w);
      await all(25);
      if (t < 300) continue;
      for (const [who, v] of how === "b" ? [["V", V], ["layout", w.root]] : [["layout", w.root]]) {
        const d = drawn(v);
        if ((d.live.includes(NPM) !== (how !== "b") || !d.live.includes(RG5)) && bad.length < 3) bad.push(`${who} at ${H().clock - t0} ms: live ${JSON.stringify(d.live)} (its list ${JSON.stringify(v.monitor.macTerms)}; comet-core records ${JSON.stringify(w.core.tracks)})`);
      }
    }
    assert(!bad.length, `15${how}: ${how === "b" ? "the layout recording T5 and V stopping T4" : how === "d" ? "the layout's drop of T5 asked and Herdr closing V before its answer" : "the layout recording T5 and Herdr closing V on Init"}${how === "d" ? "" : " in one millisecond"}: every view on Init asks again at the other's stamp and from 300 ms on draws ${how === "b" ? "rg at work, npm ended" : "npm and rg at work (the layout's)"} (${bad.join("; ")})`);
    noErrors(w);
  }
  pass("15: the round's closing stamp: Init's next view whose list came from comet-core (a click's on) before the round ran again asks again at it, and leaves the terminal the round turned off unlit, with comet-core's track calls 20 ms or 0 ms, and with its own write in the round's last millisecond (two stamps in one millisecond never read as one); a pane's end in the millisecond of the layout's drop, or before its answer, spares the layout's terminals");
}

// ---- 16. (FIX-2Cl, REV-FIX-2Cj's issue 1, its probe R6; FIX-2Cn) a layout left on Init by a switch keeps Init and what it records --
// (The rules in force: closing comet ends what that view watched; going back to RAM is a switch, not a close (SWITCH_KEEPS: the
// layout's view kept whole, comet-core going on recording what it records); the lead (FIX-2Cn): "Of Init's terminals, the
// round turns off only those no live or kept view of Init records". The layout on Init records T4 (npm reading package.json),
// a pane P on Init knows it too; ← RAM (the layout's copy ends, the mark kept); T5 let go on P (its rg at work: recorded by P
// alone); P closed; no comet copy lives on; npm goes on working while he's on RAM (it reads yarn.lock; in a2 it ends for real
// at 1 s), rg too (notes/later.md, recorded no more); 2 s on the layout shown again: a new copy, on Init, not opened yet. Every
// frame of it judged from its first picture: package.json and yarn.lock drawn (T4's work while he was on RAM, as recorded),
// npm at work (a2: ended, as it really is), rg drawn ended and later.md never drawn (T5 off; in b2 and c what rg read once
// serve was back, before the round turned T5 off, is in the record), comet-core recording T4 alone, nothing closing Init. (a) P closed by Herdr, serve up (the review's R6); (a2) the same, npm ending while he's on RAM; (b) P
// closed by his ✕ (nav.js closePane); (b2) his ✕ on P alone in its tab, which stays, while serve is down (macForget's mark);
// (c) serve down at Herdr's close of P (its off of T5 lost), back 1 s on: the layout's round turns T5 off and spares T4;
// (d) a guard: Init pinned while serve was down: nothing off, rg at work and later.md drawn too; (h) Init's next view a pane
// docked on Init (p60) while the mark is kept there: its round spares T4, turns nothing more off and closes nothing, and the
// layout back, with no round left to run, draws all that from its first picture (FIX-2Cl drew npm at work there for a frame
// before its list ended it); (p) P leaves Init by its own pick (its @ list: rift) instead of closing: T5 stops there too, T4
// goes on (dc294127 kept T5 recorded, the mark showing Init); (s) P stops T4 (its row's ✕) and records it again: stopped for
// every view of Init, so the layout's view no longer records it, and P's close stops it (npm ended, yarn.lock never drawn).
// (n) (this part's rule, not the lead's words) the mark moved onto Init on RAM after the layout's copy ended, so no layout
// copy ever drew Init under it: no layout view of Init, so P's close closes Init and the layout coming is Init's next view
// (nothing of before; FIX-2Cl's stamp rule counted that mark as kept); (n2) the same with serve down at P's close (its close of
// Init lost): the layout's round closes Init before its open. And the round as for a close once the mark isn't the
// one kept (guards): (e) the mark moved off
// Init on RAM (RAM's moveMark, then its initForget; serve up), the layout shown on rift runs the round; (e2) the mark moved
// off Init and back onto it on RAM while serve was down (RAM's close of Init lost): the layout back on Init is Init's next view
// and closes Init before its open; (f) RAM's Clear of the mark while serve was down, serve back: the layout shown with no space
// runs the round, closing Init; in each, Init's next view draws nothing of before (no package.json or yarn.lock, npm and rg
// never at work, T4 unlit). (a), (a2), (b), (b2), (c), (h), (p) and (n) fail on dc294127 (P's end, or the round, turned T4 off:
// yarn.lock never drawn, npm ended; in h npm at work for a frame and then ended; in p rg at work; in n package.json drawn).)
if (on(16)) {
  const LOCK = "Users/owner/app/yarn.lock", LATER = "Users/owner/notes/later.md";
  const fileDrawn = (v, name) => S.tree(v).all.some(n => String(S.idOf(n) ?? "").includes(name) || (n.kids ?? []).some(k => typeof k === "string" && k.includes(name)));
  const closes = log => log.filter(([, c]) => c === "close --space mac").length;
  // (Terminal T's program reading PATH now (RUN false: ended now), recorded only while T is tracked and Init open or pinned.)
  const reads = (w, t, path, run = true) => {
    if (w.core.mode !== "ok" || (!w.core.open.has(MACID) && !w.core.always.has(MACID))) return false;
    const [id, name] = WORK[t], now = H().clock;
    return w.core.macDid(t, { procs: [proc(id, name, { terminal: t, argv: [name], started: now - 2000, at: path, files: [[path, 1, now - 5]], running: run, ended: run ? null : now - 5 })],
      files: [{ path, did: "read", last: now - 5, score: 1, who: [[id, "read", 1, now - 5, { read: now - 5 }]] }] });
  };
  // (RAM's move of the mark as its main.js cometMark runs it at db160f65 (comet.js moveMark, then initForget): FROM closed (no
  // docked pane shows it, not watched all the time; serve down counts as closed), TO opened, comet.open from the answers,
  // then the mark; off Init, Init's terminals turned off after (its list, each one off). TO null: RAM's Clear. Its calls go
  // through the fake comet-core as RAM's own exec would.)
  const ask = async (w, args) => { const r = await w.core.exec(args, {}, null); try { return JSON.parse(String(r?.stdout ?? "").trim().split("\n").pop()); } catch { return null; } };
  async function ramMove(w, from, to) {
    let list = null, mark = null;
    if (from) { const a = await ask(w, ["close", "--space", from]); if (a?.kind === "open") list = a.spaces; }
    if (to) { const a = await ask(w, ["open", "--space", to]); if (a?.kind === "open") list = a.spaces; mark = { space: to, at: Date.now() }; }
    if (list) S.setShared("comet.open", { at: Date.now(), spaces: list.map(s => ({ id: s.id, name: String(s.name ?? ""), ...(s.always ? { always: true } : {}) })) });
    S.setShared("comet.mark", mark);
    if (from === MACID && to !== MACID) { const l = await ask(w, ["track", "--space", MACID]); for (const t of Array.isArray(l?.terminals) ? l.terminals : []) await ask(w, ["track", "--space", MACID, "--terminal", t, "off"]); }
  }
  for (const how of (process.env.FIX2CH_16 ?? "a,a2,b,b2,c,d,h,p,s,n,n2,e,e2,f").split(",")) {
    // ((n2) As n, serve down at P's close (its close of Init lost), back 1 s on: the layout back runs the round, which closes
    // Init before it opens.)
    const nn = how === "n" || how === "n2";
    // ((b2) P alone in its space's only tab (space solo), so his ✕ leaves it standing, showing nothing (nav.js closeMine).)
    const lone = how === "b2", SOLO = { ...riftSpace(), id: "sp5010e0000000000000000000000000aa", index: 2, name: "solo", active: false, tabs: [{ id: "tb9", index: 1, name: "1", active: true }] };
    const w = await world({ ...(lone ? { spaces: [riftSpace(), SOLO] } : {}), pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: lone ? PANES.map(p => p.pane === "p50" ? { ...p, tab: "tb9" } : p) : PANES, focused: FOCUS,
      shared: { "comet.mark": { space: nn ? RIFT : MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    // ((FIX-2Co) P's copy as Herdr runs one (b2: in solo, not shown): started as he looked at its tab once (stub.mjs openSeen).)
    const P = S.openSeen(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    let views = [w.root, P];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 500; t += 50) { reads(w, T4, PKG); await all(50); }
    assert((nn ? m.space?.id === RIFT && fileDrawn(P, "package.json") : m.space?.id === MACID && fileDrawn(w.root, "package.json") && drawn(w.root).live.includes(NPM)) && (P.monitor.macTerms ?? []).includes(T4),
      `(16${how}: the layout on ${nn ? "rift, P on Init draws its package.json" : "Init draws npm at work and its package.json"}, the pane on Init knows T4: ${JSON.stringify({ space: m.space?.id, layout: drawn(w.root), pane: P.monitor.macTerms })})`);
    // (← RAM: the layout's copy ends at the switch, the mark kept.)
    await S.closeCopy(w.root);
    views = [P];
    await all(100);
    // ((n) Init marked on RAM now (open, then the mark): no layout copy draws Init under that mark before P's close.)
    if (nn) { await ramMove(w, RIFT, MACID); await all(); await all(20); }
    // (T5 let go on P (a HEAP row on its process Inspector): recorded by P alone; its rg at work.)
    S.call(P, "event", cx => P.monitor.macTrack({ terminal: T5, label: "&5 rg", space: null, at: Date.now() }, cx));
    await all(); await all(20);
    for (let t = 0; t < 300; t += 50) { reads(w, T4, PKG); reads(w, T5, RGF); await all(50); }
    // ((s) P stops T4 (its row's ✕) and records it again: P's alone from then.)
    if (how === "s") {
      S.call(P, "event", cx => P.monitor.macStop(T4, "&4 npm", cx)); await all(); await all(20);
      S.call(P, "event", cx => P.monitor.macTrack({ terminal: T4, label: "&4 npm", space: null, at: Date.now() }, cx)); await all(); await all(20);
      for (let t = 0; t < 200; t += 50) { reads(w, T4, PKG); reads(w, T5, RGF); await all(50); }
    }
    // ((b2) P's space not shown: P draws nothing, its list says it.)
    assert(JSON.stringify([...w.core.tracks].sort()) === JSON.stringify([T4, T5]) && (lone ? (P.monitor.macTerms ?? []).includes(T5) : drawn(P).live.includes(RG5) && drawn(P).live.includes(NPM)),
      `(16${how}: T5 let go on P, recorded, its rg at work there with npm: ${JSON.stringify({ tracks: w.core.tracks, P: drawn(P), terms: P.monitor.macTerms })})`);
    const down = ["b2", "c", "d", "e2", "f", "n2"].includes(how);
    if (down) w.core.mode = "no_engine";
    if (how === "b" || lone) S.call(P, "event", cx => P.monitor.nav.close(cx));
    else if (how === "p") S.call(P, "event", cx => P.monitor.nav.point(RIFT, "rift", cx));
    else S.run("pane.close", { pane: "p50" });
    views = lone || how === "p" ? [P] : [];
    await all(); await all(10); await all(10);
    const f0 = w.h.shared.get("comet.mac")?.forget;
    // (What comet-core records now is judged with what's drawn, below. (p) P lives on, on rift: no copy ends, so no round is
    // marked (its offs were asked and answered: macForget); (n) P's close closes Init, no view of it left.)
    if (how === "p") assert(!H().dead.has(P) && P.monitor.space?.id === RIFT && w.core.open.has(MACID), `(16p: P picked rift, living on there, Init still open in comet-core: ${JSON.stringify({ space: P.monitor.space?.id, open: [...w.core.open.keys()], mac: w.h.shared.get("comet.mac") })})`);
    else assert((lone ? !H().dead.has(P) && !P.monitor.space : H().dead.has(P)) && w.h.shared.get("comet.mark")?.space === MACID && f0 && f0.done !== true && (nn || w.core.open.has(MACID)),
      `(16${how}: P closed ${how === "b" ? "by its ✕" : lone ? "by its ✕, left standing (alone in its space's only tab), showing nothing," : "by Herdr"}${down ? " while serve was down (its off of T5 lost)" : ""}, ${lone ? "no other" : "no"} comet copy left, the mark kept on Init, Init's round marked, Init still open in comet-core: ${JSON.stringify({ mark: w.h.shared.get("comet.mark"), mac: w.h.shared.get("comet.mac"), open: [...w.core.open.keys()], tracks: w.core.tracks })})`);
    const C = callLog(w);
    let N = null;
    for (let t = 0; t < 2000; t += 100) {
      if (how === "h" && t === 300) {
        // (A pane docked on Init: Init's next view, while the layout's kept mark is on Init.)
        H().panes = [...PANES.filter(p => p.pane !== "p50"), { ...PANE, pane: "p60" }];
        S.setShared("comet.panes", { tok2: { pane: "p60", beside: "p1", point: MACID, at: Date.now() } });
        N = S.open(w.mod.main.default, { dock: "tok2" }, "p60");
        views = [N];
      }
      if (how === "d" && t === 500) w.core.always.add(MACID);
      if (how === "e" && t === 500) await ramMove(w, MACID, RIFT);
      if (how === "e2" && t === 500) await ramMove(w, MACID, RIFT);
      if (how === "e2" && t === 800) await ramMove(w, RIFT, MACID);
      if (how === "f" && t === 500) await ramMove(w, MACID, null);
      // ((b2) Back 1.5 s on, after the round P (standing, showing nothing) tried at 1 s and failed.)
      if (down && t === (lone ? 1500 : 1000)) w.core.mode = "ok";
      // (npm goes on: yarn.lock from 200 ms (a2: and ends at 1 s, as it really does); rg's later.md, recorded no more.)
      reads(w, T4, t < 200 ? PKG : LOCK, !(how === "a2" && t >= 1000));
      reads(w, T5, LATER);
      await all(100);
    }
    if (how === "h") assert(N.monitor.space?.id === MACID && w.h.shared.get("comet.mac")?.forget?.done === true && !closes(C.log), `(16h: the pane docked on Init ran the round, closing nothing: ${JSON.stringify({ space: N.monitor.space?.id, mac: w.h.shared.get("comet.mac"), tracks: w.core.tracks, calls: C.log.filter(([, c]) => /mac/.test(c)).map(([t, c]) => `${t} ${c}`) })})`);
    // (Back in comet's layout: a new copy.)
    const L2 = S.open(w.mod.main.default, {}), lm = L2.monitor;
    views = N ? [L2, N] : [L2];
    if (["a", "a2", "b", "b2", "c", "d", "h", "p"].includes(how)) {
      const bad = [];
      let frames = 0, pics = 0;
      for (let t = 0; t < 1500; t += 25) {
        reads(w, T4, LOCK, how !== "a2");
        reads(w, T5, LATER);
        await all(25);
        if (lm.space?.id !== MACID) continue;
        frames++;
        if (!lm.pic) continue;
        pics++;
        const d = drawn(L2), pkg = fileDrawn(L2, "package.json"), lock = fileDrawn(L2, "yarn.lock"), later = fileDrawn(L2, "later.md");
        // ((b2, c) What rg read once serve was back and before the round turned T5 off (its off lost with serve down at P's
        // close) is in the record: later.md may be drawn there, rg ended all the same.)
        const npm = d.live.includes(NPM) === (how !== "a2"), rg = d.live.includes(RG5) === (how === "d"), laterOk = how === "d" ? later : (how === "b2" || how === "c") || !later;
        if ((!pkg || !lock || !npm || !rg || !laterOk) && bad.length < 3) bad.push(`at ${t + 25} ms: package.json ${pkg ? "drawn" : "-"}, yarn.lock ${lock ? "drawn" : "-"}, later.md ${later ? "drawn" : "-"}, live ${JSON.stringify(d.live)} (its list ${JSON.stringify(lm.macTerms)})`);
      }
      const comet = closes(C.log);
      assert(frames > 30 && pics > 30, `(16${how}: the layout back drew Init's pictures: ${frames} frames, ${pics} with a picture)`);
      assert(!bad.length && !comet && w.core.open.has(MACID) && JSON.stringify([...w.core.tracks].sort()) === JSON.stringify(how === "d" ? [T4, T5] : [T4]),
        `16${how}: a layout left on Init by a switch (← RAM) recording T4, T5 recorded by ${how === "h" ? "P alone (Init's next view a pane docked on Init meanwhile)" : `P alone, P on Init closed ${how === "b" ? "by its ✕" : lone ? "by its ✕ and left standing (alone in its tab)" : "by Herdr"}${down ? ` while serve was down (back ${lone ? "1.5" : "1"} s on)` : ""}`}, no comet copy living on: the layout back on Init draws from its first picture its record (package.json) and npm's work while he was on RAM (yarn.lock), npm ${how === "a2" ? "ended, as it ended" : "at work"}, ${how === "d" ? "Init pinned: rg at work and its later.md too" : how === "b2" || how === "c" ? "rg ended (T5 off)" : "rg ended and its later.md never drawn (T5 off)"}; comet-core records ${how === "d" ? "both" : "T4 alone"}, and nothing closed Init (${bad.join("; ") || JSON.stringify({ closes: comet, open: [...w.core.open.keys()], tracks: w.core.tracks })}; ${JSON.stringify(C.log.filter(([, c]) => /mac/.test(c)).map(([t, c]) => `${t} ${c}`).slice(0, 12))})`);
      if (how === "d") assert(!C.log.some(([, c]) => c.endsWith(" off")), `16d: Init pinned while serve was down: the round turns nothing off (${JSON.stringify(C.log.filter(([, c]) => /mac/.test(c)).map(([t, c]) => `${t} ${c}`))})`);
    } else if (how === "s") {
      // ((s) The layout's view kept (its record, T4 out of it): Init's record kept, T4 and T5 off since P's close.)
      const bad = [];
      let pics = 0;
      for (let t = 0; t < 1500; t += 25) {
        reads(w, T4, LOCK);
        reads(w, T5, LATER);
        await all(25);
        if (lm.space?.id !== MACID || !lm.pic) continue;
        pics++;
        const d = drawn(L2), pkg = fileDrawn(L2, "package.json"), lock = fileDrawn(L2, "yarn.lock"), later = fileDrawn(L2, "later.md");
        if ((!pkg || lock || later || d.live.includes(NPM) || d.live.includes(RG5)) && bad.length < 3) bad.push(`at ${t + 25} ms: package.json ${pkg ? "drawn" : "-"}, yarn.lock ${lock ? "drawn" : "-"}, later.md ${later ? "drawn" : "-"}, live ${JSON.stringify(d.live)} (its list ${JSON.stringify(lm.macTerms)})`);
      }
      assert(pics > 30 && !bad.length && !closes(C.log) && !w.core.tracks.length,
        `16s: P stopped T4 and recorded it again (P's alone from then), then closed: T4 off with T5, the layout back draws its record (package.json) with npm and rg ended and nothing they read after P's close (${bad.join("; ") || JSON.stringify({ pics, closes: closes(C.log), tracks: w.core.tracks })})`);
    } else {
      // (e, f: the layout shown on rift or with no space runs the round; then Init marked. e2, n: the layout back on Init.)
      if (how !== "e2" && !nn) {
        for (let t = 0; t < 2000; t += 100) { reads(w, T4, LOCK); await all(100); }
        assert(lm.space?.id !== MACID && w.h.shared.get("comet.mac")?.forget?.done === true && !w.core.open.has(MACID) && !w.core.tracks.length,
          `16${how}: ${how === "e" ? "the mark moved off Init on RAM" : "RAM's Clear of the mark while serve was down"}: the layout shown ${how === "e" ? "on rift" : "with no space"} ran Init's round as for a close, Init closed in comet-core, T4 and T5 off (${JSON.stringify({ space: lm.space?.id ?? null, mac: w.h.shared.get("comet.mac"), open: [...w.core.open.keys()], tracks: w.core.tracks, calls: C.log.filter(([, c]) => /mac/.test(c)).map(([t, c]) => `${t} ${c}`).slice(0, 12) })})`);
        S.setShared("comet.mark", { space: MACID, at: Date.now() });
      }
      const bad = [];
      let frames = 0;
      for (let t = 0; t < 2500; t += 25) {
        reads(w, T4, LOCK);
        reads(w, T5, LATER);
        await all(25);
        if (lm.space?.id !== MACID) continue;
        frames++;
        const d = drawn(L2), pkg = fileDrawn(L2, "package.json"), lock = fileDrawn(L2, "yarn.lock");
        if ((pkg || lock || d.live.includes(NPM) || d.live.includes(RG5) || d.lit.includes(T4)) && bad.length < 3) bad.push(`at ${t + 25} ms: package.json ${pkg ? "drawn" : "-"}, yarn.lock ${lock ? "drawn" : "-"}, live ${JSON.stringify(d.live)}, lit ${JSON.stringify(d.lit)}`);
      }
      assert(frames > 50, `(16${how}: the layout drew Init: ${frames} frames)`);
      assert(!bad.length && !w.core.tracks.length && drawn(L2).rows >= 2,
        `16${how}: ${how === "e" ? "the mark moved off Init on RAM" : how === "e2" ? "the mark moved off Init and back on RAM while serve was down" : nn ? "the mark moved onto Init on RAM after the layout's copy ended (no layout view of Init under it)" : "RAM's Clear while serve was down"}: Init's next view draws nothing of before (no package.json or yarn.lock, npm and rg never at work, T4 unlit), Init empty (${bad.join("; ") || JSON.stringify({ tracks: w.core.tracks, rows: drawn(L2).rows })})`);
      if (how === "e2" || nn) assert(closes(C.log) >= (nn ? 1 : 2) && C.log.findLastIndex(([, c]) => c === "close --space mac") < C.log.findLastIndex(([, c]) => c === "open --space mac"), `16${how}: the layout back on Init, the mark not the one kept, closed Init before it opened it (${JSON.stringify(C.log.filter(([, c]) => /mac/.test(c)).map(([t, c]) => `${t} ${c}`))})`);
    }
    C.done();
    noErrors(w);
  }
  pass("16: a layout left on Init by a switch (← RAM) keeps Init and what it records: T5 recorded by P alone, P on Init closed (by Herdr or its ✕, serve up or down), Init's next view a pane docked on Init meanwhile, or Init pinned: the layout back draws from its first picture its record and T4's work while he was on RAM (npm at work, or ended as it ended), T5's rg ended (pinned: at work), and nothing closes Init; once the mark isn't the one kept (moved off Init on RAM, off and back, RAM's Clear) the round runs as for a close and Init's next view draws nothing of before");
}

// ---- 17. (FIX-2Cl, REV-FIX-2Cj's issue 2, its probe R1) the round's race: Init's next view never draws what ran after his close --
// (Serve down as Herdr closes a pane W on Init: its offs and Init's close lost. The layout on rift (living on) tries the round
// and fails. A pane N is docked on Init while serve is down (Init's next view, in its own copy): its round fails too. Serve
// back as a new serve (Init still open in it, its record begun again, T4 still tracked), npm reading after.json from then. A
// round that can't finish leaves N owing Init's close: it opens nothing until a round of its own closes Init, or, when
// another copy's round ended the mark (counting N as a view of Init, so closing nothing), it closes Init itself before its
// open. Every frame of N judged: no after.json (read after his close), no package.json, npm never at work, T4 never lit. The
// review's R1_HOW: (a) every call 0 ms, (b) every call 15 ms, (c) opens 300 ms, (d) opens and closes 300 ms (the living
// copy's round then wins: 74f42664 drew after.json from 3,100 ms); the round's own second path, serve back before N's round
// (the same serve, Init's record kept): (e) N's round gets its list garbled once, (f) its close fails once (74f42664 went on to
// open Init in that pass and drew the record serve kept); (h) N's round fails as comet-core can't be started (missing: N
// waits 10 s), so the layout's round surely ends the mark first, and the close N then owes fails once: said, tried again,
// and only then Init opened. (g) The close owed keeps a layout left on Init by a switch (FIX-2Cl's item 1): the layout on
// Init, ← RAM, P on Init closed by Herdr with serve down, the layout back while comet-core can't be started (its round fails,
// it waits 10 s), a pane on rift living on runs the round (the mark kept: no close); the layout, owing the close, closes
// nothing and draws its record (package.json) from its open. (c), (d), (e), (f) and (h) fail on 74f42664; (g) is a guard.
// (z) ((MERGE-2M2l, joining POLISH-2Ce's zoom with this round) As (a), with N's neighbour p1 zoomed from N's failed round until
// 3.5 s after serve is back: behind the zoom N opens nothing while it owes Init's close (main.js: the zoom's opening waits
// for Init's round and the close owed), so once the zoom ends it closes Init first and never draws after.json. Without
// that wait, N opened Init behind the zoom with serve back, skipped the close it owed, and drew the record serve kept.)
if (on(17)) {
  const AFTER = "Users/owner/app/after.json";
  const fileDrawn = (v, name) => S.tree(v).all.some(n => String(S.idOf(n) ?? "").includes(name) || (n.kids ?? []).some(k => typeof k === "string" && k.includes(name)));
  // (T4's npm reading PATH now, recorded only while serve is up, T4 tracked and Init open (or pinned).)
  const reads = (w, path) => {
    if (w.core.mode !== "ok" || !w.core.tracks.includes(T4) || (!w.core.open.has(MACID) && !w.core.always.has(MACID))) return false;
    const now = H().clock;
    return w.core.macDid(T4, { procs: [proc(NPM, "npm", { terminal: T4, argv: ["npm"], started: now - 2000, at: path, files: [[path, 1, now - 5]] })],
      files: [{ path, did: "read", last: now - 5, score: 1, who: [[NPM, "read", 1, now - 5, { read: now - 5 }]] }] });
  };
  for (const how of (process.env.FIX2CH_17 ?? "a,b,c,d,e,f,h,z,g").split(",")) {
    if (how === "g") continue;
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const W = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    let views = [w.root, W];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 500; t += 50) { reads(w, PKG); await all(50); }
    if (how === "b") for (const c of ["always", "track", "open", "close", "next", "seen", "settings"]) w.core.sleep[c] = 15;
    // (Serve down as Herdr closes W: its offs and Init's close lost.)
    w.core.mode = "no_engine";
    S.run("pane.close", { pane: "p50" });
    views = [w.root];
    const late = how === "e" || how === "f";
    for (let t = 0; t < 1500; t += 50) await all(50);
    assert(H().dead.has(W) && w.h.shared.get("comet.mac")?.forget?.failed && w.core.tracks.includes(T4) && w.core.open.has(MACID), `(17${how}: serve down at W's close: the layout's round failed, T4 still tracked, Init still open in serve: ${JSON.stringify({ mac: w.h.shared.get("comet.mac"), tracks: w.core.tracks, open: [...w.core.open.keys()] })})`);
    if (how === "c" || how === "d") w.core.sleep.open = 300;
    if (how === "d") w.core.sleep.close = 300;
    // (N's own calls (its copy, the stub's TASK: stub.mjs viewCopy): (e) its first list garbled, (f) and (h) its first close
    // failing; every close of N's logged with whether the mark was done as it was sent (the close it owes).)
    const ex = w.core.exec.bind(w.core), Ncloses = [];
    let hit = null, N = null;
    const mine = rec => N && (rec?.task ?? rec?.view) === H().viewCopy.get(N);
    w.core.exec = (args, opts, rec) => {
      const a = args.join(" ");
      if (mine(rec) && a === "close --space mac") Ncloses.push({ at: H().clock, done: w.h.shared.get("comet.mac")?.forget?.done === true });
      if (hit === null && mine(rec) && (how === "e" ? a === "track --space mac" : (how === "f" || how === "h") && a === "close --space mac")) {
        hit = H().clock;
        if (how === "e") { w.core.calls.push(args); return Promise.resolve({ code: 0, stdout: "not json\n", stderr: "" }); }
        const was = w.core.mode; w.core.mode = "no_engine"; const r = ex(args, opts, rec); w.core.mode = was; return r;
      }
      return ex(args, opts, rec);
    };
    // ((e, f) Serve back first, the same serve (Init's record kept, npm reading after.json from then).)
    if (late) { w.core.mode = "ok"; for (let t = 0; t < 300; t += 50) { reads(w, AFTER); await all(50); } }
    // ((h) comet-core can't be started as N comes: N's round fails with that, and N waits 10 s.)
    if (how === "h") w.core.mode = "missing";
    // (N: a pane docked on Init in its own copy, Init's next view.)
    H().panes = [...PANES.filter(p => p.pane !== "p50"), { ...PANE, pane: "p60" }];
    S.setShared("comet.panes", { tok2: { pane: "p60", beside: "p1", point: MACID, at: Date.now() } });
    N = S.open(w.mod.main.default, { dock: "tok2" }, "p60");
    views = [w.root, N];
    if (!late) {
      for (let t = 0; t < 500; t += 50) await all(50);
      // ((z) N's round failed, its close owed: p1, its neighbour in tb1 (the tab shown), zoomed, so N is behind it.)
      if (how === "z") {
        assert(N.monitor.nav.macOwe === true && !N.monitor.nav.opened, `(17z: N's round failed with serve down, Init's close owed, Init not opened: ${JSON.stringify({ owe: N.monitor.nav.macOwe, opened: N.monitor.nav.opened })})`);
        H().panes = H().panes.map(p => p.pane === "p1" ? { ...p, zoomed: true } : p);
      }
      // (Serve back as a new serve: Init still open (open.json), its record begun again, T4 still tracked (track.json).)
      w.core.restart(7, { tracks: [...w.core.tracks] });
      w.core.mode = "ok";
    }
    const C = callLog(w), t0 = H().clock, bad = [];
    let frames = 0, zoomOpened = null;
    for (let t = 0; t < (how === "h" ? 18000 : how === "z" ? 9000 : 6000); t += 25) {
      reads(w, AFTER);
      // ((z) The zoom ends 3.5 s after serve is back (N's 3 s wait and the layout's round again, ROUND_AGAIN_MS, both past).)
      if (how === "z" && t === 3500) { zoomOpened = N.monitor.nav.opened; H().panes = H().panes.map(p => p.pane === "p1" ? { ...p, zoomed: false } : p); }
      await all(25);
      if (H().dead.has(N) || N.monitor.space?.id !== MACID || !N.monitor.pic) continue;
      frames++;
      const d = drawn(N), after = fileDrawn(N, "after.json"), pkg = fileDrawn(N, "package.json");
      if ((after || pkg || d.live.includes(NPM) || d.lit.includes(T4)) && bad.length < 3) bad.push(`at ${H().clock - t0} ms: after.json ${after ? "drawn" : "-"}, package.json ${pkg ? "drawn" : "-"}, live ${JSON.stringify(d.live)}, lit ${JSON.stringify(d.lit)}`);
    }
    C.done();
    w.core.exec = ex;
    assert(!bad.length && !w.core.tracks.length && N.monitor.nav.opened,
      `17${how}: Init's next view N (docked on Init ${late ? "as serve came back, its round's " + (how === "e" ? "list garbled" : "close failing") + " once" : `while serve was down${how === "c" ? ", opens 300 ms" : how === "d" ? ", opens and closes 300 ms" : how === "b" ? ", every call 15 ms" : how === "h" ? ", comet-core not to be started as it came, the close it owed failing once" : ""}`}) never draws what npm ran after his close (after.json), nor package.json, npm at work or T4 lit, and ends with Init opened, T4 off (${bad.join("; ") || JSON.stringify({ tracks: w.core.tracks, opened: N.monitor.nav.opened })}; ${JSON.stringify(C.log.filter(([, c]) => /mac\b|^always/.test(c)).map(([t, c]) => `${t} ${c}`).slice(0, 14))})`);
    if (how === "z") assert(zoomOpened === false && w.h.shared.get("comet.mac")?.forget?.done === true, `17z: N behind the zoomed p1, owing Init's close, opened nothing there while serve was back and the layout's round ended the mark (opened behind the zoom: ${zoomOpened}; the mark done: ${w.h.shared.get("comet.mac")?.forget?.done})`);
    assert(frames > 100 && (!["e", "f", "h"].includes(how) || hit !== null) && (how !== "h" || (Ncloses.length >= 2 && Ncloses.every(c => c.done))),
      `(17${how}: N drew Init's pictures: ${frames} frames${["e", "f", "h"].includes(how) ? `; its ${how === "e" ? "list" : "close"} failed once: ${hit !== null}` : ""}${how === "h" ? `; its closes (the one it owes, the mark done by the layout's round): ${JSON.stringify(Ncloses.map(c => ({ at: c.at - t0, done: c.done })))}` : ""})`);
    noErrors(w);
  }
  // (g) The close owed keeps a layout left on Init by a switch.
  if ((process.env.FIX2CH_17 ?? "g").split(",").includes("g")) {
    const L70 = { ...PANE, pane: "p70" };
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [...PANES, L70], focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 }, tok7: { pane: "p70", beside: "p1", point: RIFT, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), L = S.open(w.mod.main.default, { dock: "tok7" }, "p70");
    let views = [w.root, P, L];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 500; t += 50) { reads(w, PKG); await all(50); }
    assert(fileDrawn(w.root, "package.json") && L.monitor.space?.id === RIFT, `(17g: the layout on Init draws its package.json, the pane p70 shows rift: ${JSON.stringify({ L: L.monitor.space?.id })})`);
    // (← RAM; serve down as Herdr closes P: its offs lost.)
    await S.closeCopy(w.root);
    views = [P, L];
    w.core.mode = "no_engine";
    S.run("pane.close", { pane: "p50" });
    views = [L];
    for (let t = 0; t < 1500; t += 100) await all(100);
    // (The layout back as comet-core can't be started: its round fails with that, and it waits 10 s.)
    w.core.mode = "missing";
    const C = callLog(w), L2 = S.open(w.mod.main.default, {}), lm = L2.monitor;
    views = [L2, L];
    for (let t = 0; t < 1000; t += 100) await all(100);
    // ((A mod with no close owed, 74f42664, runs to the judgment too: a guard there.)
    assert(lm.space?.id === MACID && !lm.nav.opened && (lm.nav.macOwe === true || lm.nav.macOwe === undefined), `(17g: the layout back on Init, its round failed, owing the close: ${JSON.stringify({ space: lm.space?.id, opened: lm.nav.opened, owe: lm.nav.macOwe, mac: w.h.shared.get("comet.mac") })})`);
    w.core.mode = "ok";
    const bad = [];
    let pics = 0, doneAt = null, firstPic = null;
    // (Its pictures judged for 1.5 s from the first.)
    for (let t = 0; t < 14000 && (firstPic === null || t < firstPic + 1500); t += 50) {
      reads(w, PKG);
      await all(50);
      if (doneAt === null && w.h.shared.get("comet.mac")?.forget?.done === true) doneAt = t;
      if (lm.space?.id !== MACID || !lm.pic) continue;
      firstPic ??= t;
      pics++;
      if (!fileDrawn(L2, "package.json") && bad.length < 3) bad.push(`at ${t + 50} ms: package.json not drawn (live ${JSON.stringify(drawn(L2).live)})`);
    }
    C.done();
    const comet = C.log.filter(([, c]) => c === "close --space mac").length;
    // ((FIX-2Cn) And T4, the layout's kept view's, is spared by every round: npm at work.)
    assert(!bad.length && pics > 20 && !comet && w.core.open.has(MACID) && JSON.stringify(w.core.tracks) === JSON.stringify([T4]) && drawn(L2).live.includes(NPM),
      `17g: the close owed by a layout left on Init by a switch (its round failed, another copy's ended the mark) closes nothing: the layout draws its record (package.json) in every picture from its first (${pics}), npm at work (T4 its kept view's, spared), Init still open (${bad.join("; ") || JSON.stringify({ closes: comet, open: [...w.core.open.keys()], tracks: w.core.tracks })})`);
    assert(doneAt !== null && firstPic !== null && doneAt < firstPic && lm.nav.opened, `(17g: the pane on rift ran the round first (done at ${doneAt} ms), then the layout opened Init (its first picture at ${firstPic} ms))`);
    noErrors(w);
  }
  pass("17: the round's race: Init's next view whose round failed (serve down; comet-core not to be started; serve back with its list garbled or its close failing once) opens nothing until Init is closed, by its own round or by the close it owes once another copy's round ended the mark (tried again when it fails); it never draws what npm ran after his close; the close owed by a layout left on Init by a switch closes nothing");
}

// ---- 18. (FIX-2Cl, REV-FIX-2Cj's Nit 4, its RFX-1) the round asks whether any view shows Init just before its close -----------
// (A view that opened Init while a round's offs were on their way keeps it: Herdr closes a pane W on Init (serve up), the
// layout on rift (living on) runs the round about 1 s on: T9 (recorded by another client, no view knew it) on its list, its
// off reaching comet-core at once but answered 800 ms late. Meanwhile a pane N is docked on Init: its own round lists
// nothing, closes Init (no view shows it) and opens a fresh one, and T5 is let go on N, its rg at work. The layout's round,
// its off answered, asks again whether a view shows Init: N does, so it closes nothing. Every frame of N from 300 ms after
// the drop judged: rg drawn at work with its file; comet-core keeps Init open. Asked before the offs (RFX-1), the round closed
// Init under N, and N's map lost rg's rows. A guard: 74f42664 passes.)
if (on(18)) {
  const fileDrawn = (v, name) => S.tree(v).all.some(n => String(S.idOf(n) ?? "").includes(name) || (n.kids ?? []).some(k => typeof k === "string" && k.includes(name)));
  const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
    shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
  w.h.terminals = RECS;
  w.core.tracks.push(T4);
  const W = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
  let views = [w.root, W];
  const all = draws(w, () => views);
  await all(10); await all(10); await all(50);
  assert((W.monitor.macTerms ?? []).includes(T4) && m.space?.id === RIFT, `(18: W on Init knows T4, the layout on rift: ${JSON.stringify(W.monitor.macTerms)})`);
  w.core.tracks.push(T9);
  // (Every off reaching comet-core at once, its answer 800 ms late.)
  const ex = w.core.exec.bind(w.core);
  w.core.exec = (args, opts, rec) => args.includes("off") ? ex(args, opts, rec).then(a => new Promise(r => H().timers.push({ at: H().clock + 800, sleep: true, view: null, copy: null, fn: () => r(a) }))) : ex(args, opts, rec);
  const t0 = H().clock, C = callLog(w);
  S.run("pane.close", { pane: "p50" });
  views = [w.root];
  // (Until the layout's round has sent its off of T9.)
  for (let t = 0; t < 1500 && w.core.tracks.includes(T9); t += 20) await all(20);
  const f1 = w.h.shared.get("comet.mac")?.forget;
  assert(H().dead.has(W) && !w.core.tracks.includes(T9) && f1?.by && f1.done !== true, `(18: the layout's round on its way, its off of T9 landed and not answered yet: ${JSON.stringify({ at: H().clock - t0, mac: w.h.shared.get("comet.mac"), tracks: w.core.tracks })})`);
  // (N docked on Init: its own round, then a fresh Init.)
  H().panes = [...PANES.filter(p => p.pane !== "p50"), { ...PANE, pane: "p60" }];
  S.setShared("comet.panes", { tok2: { pane: "p60", beside: "p1", point: MACID, at: Date.now() } });
  const N = S.open(w.mod.main.default, { dock: "tok2" }, "p60"), nm = N.monitor;
  views = [w.root, N];
  for (let t = 0; t < 200; t += 20) await all(20);
  assert(nm.space?.id === MACID && nm.nav.opened && w.core.open.has(MACID), `(18: N opened Init while the layout's round waits on its off: ${JSON.stringify({ space: nm.space?.id, opened: nm.nav.opened, open: [...w.core.open.keys()], mac: w.h.shared.get("comet.mac") })})`);
  // (T5 let go on N: RAM's side column dragging T5's HEAP row over its process Inspector.)
  const z = nm.zoom || 1, ch = nm.chrome(), r = nm.dropBox();
  assert(r, "(18: N shows Init's drop box)");
  const x = (ch.x + r.x + r.w / 2) * z, y = (ch.top + ch.y + r.y + r.h / 2) * z;
  const ev = (more = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: { x: 0, y: 0, width: 5000, height: 5000 }, modifiers: {}, ...more });
  S.setShared("ram.track.drag", { at: Date.now(), space: RIFT, terminal: T5, label: "&5 rg" });
  await all();
  w.fire(S.tree(N).root, "on_window_mouse_move", ev({ pressed_button: "left" })); await all();
  w.fire(S.tree(N).root, "on_window_mouse_up:left", ev({ button: "left", click_count: 1 })); await all(10);
  S.setShared("ram.track.drag", null);
  const dropAt = H().clock - t0, bad = [];
  let frames = 0, judged = 0;
  for (let t = 0; t < 3000; t += 25) {
    did(w, T5);
    await all(25);
    frames++;
    if (t < 300) continue;
    judged++;
    const d = drawn(N);
    if ((!d.live.includes(RG5) || !fileDrawn(N, "todo.md")) && bad.length < 3) bad.push(`at ${H().clock - t0} ms: live ${JSON.stringify(d.live)}, todo.md ${fileDrawn(N, "todo.md") ? "drawn" : "not drawn"} (comet-core: open ${JSON.stringify([...w.core.open.keys()])}, tracks ${JSON.stringify(w.core.tracks)})`);
  }
  C.done();
  w.core.exec = ex;
  const closeAt = C.log.filter(([, c]) => c === "close --space mac").map(([t]) => t);
  assert(judged > 100 && w.h.shared.get("comet.mac")?.forget?.done === true && w.core.tracks.includes(T5), `(18: the rounds done, T5 recorded: ${JSON.stringify({ mac: w.h.shared.get("comet.mac"), tracks: w.core.tracks })})`);
  assert(!bad.length && w.core.open.has(MACID),
    `18: a view that opened Init while a round's off was on its way (N, docked on Init, its own round done, T5 let go on it ${dropAt} ms after W's close) keeps it: the layout's round, its off answered, closes nothing, and N draws T5's rg at work with its file in every frame from 300 ms after the drop (${bad.join("; ") || JSON.stringify({ open: [...w.core.open.keys()] })}; Init's closes at ${JSON.stringify(closeAt)} ms)`);
  noErrors(w);
  pass("18: the round asks whether a view shows Init just before its close, not before its offs: a view that opened Init while the round's off was on its way (its own round done, a terminal let go on it) keeps Init open and draws that terminal's program at work");
}

// ---- 19. (FIX-2Cl, REV-FIX-2Cj's Nit 5) ROUND_STALE_MS covers the round's calls -----------------------------------------------
// (A copy's claim on Init's round holds off another copy that lives on for ROUND_STALE_MS. Init's next view N, a pane docked
// on Init as a view of Init has just ended (comet.mac marked), runs the round with every call just under OPEN_TIMEOUT (9.9 s):
// the pin (comet-core's always: N has no picture), the list (T9, recorded by another client), its off, T9 asked on again
// (T9 let go on N during that off) and the close: about 49.5 s. The layout on rift, living on, finds the claim held and
// leaves the round to N; it must not start a second one while N's waits on its close. Calls only: two rounds turn off and
// close the same, so nothing different is drawn, and T9 ends recorded either way. 74f42664 (four calls' worth, 41 s)
// started a second round about 41 s in.) ((FIX-2Cx, item 6) T9's drop on N now waits on N's round before it's listed, kept and
// asked on (main.js macTrack), so the round no longer asks it on again: its four calls (the pin, the list, the off, the close)
// take about 39.6 s, T9 is asked on once it has ended, and the layout still starts no second round meanwhile. A round asks a
// terminal on again only when another view of Init with no round of its own running asks it on during the offs: one whose own
// round failed (which gives up the claim) or ended (the mark done then), so no claim is held through five calls any more: FXG-2
// (sized for four) retired, FXV-4 (sized for three) in its place: muts-fix2cx-retired.json, muts-fix2cx-sent.json.)
if (on(19)) {
  const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [...PANES, { ...PANE, pane: "p60" }], focused: FOCUS, shared: { "comet.mark": { space: RIFT, at: 1 } } });
  w.h.terminals = RECS;
  w.core.tracks.push(T9);
  let views = [w.root];
  const all = draws(w, () => views);
  await all(10); await all(10); await all(50);
  for (const c of ["always", "track", "close"]) w.core.sleep[c] = 9900;
  const C = callLog(w), t0 = H().clock;
  // (A view of Init has just ended: comet.mac marked for its round, as macOff writes it.)
  S.setShared("comet.mac", { at: Date.now(), terms: [], forget: { at: Date.now(), keep: [] } });
  S.setShared("comet.panes", { tok2: { pane: "p60", beside: "p1", point: MACID, at: Date.now() } });
  const N = S.open(w.mod.main.default, { dock: "tok2" }, "p60"), nm = N.monitor;
  views = [w.root, N];
  await all(10); await all(10);
  // (Until N's off of T9 is on its way (the round's third call), then T9 let go on N: RAM's side column dragging its HEAP row.)
  for (let t = 0; t < 30000 && !C.log.some(([, c]) => c === `track --space mac --terminal ${T9} off`); t += 100) await all(100);
  assert(nm.macGate?.live && C.log.some(([, c]) => c === `track --space mac --terminal ${T9} off`), `(19: N's round sent its off of T9: ${JSON.stringify(C.log.slice(0, 6))})`);
  await all(2000);
  const z = nm.zoom || 1, ch = nm.chrome(), r = nm.dropBox();
  assert(r, "(19: N shows Init's drop box)");
  const x = (ch.x + r.x + r.w / 2) * z, y = (ch.top + ch.y + r.y + r.h / 2) * z;
  const ev = (more = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: { x: 0, y: 0, width: 5000, height: 5000 }, modifiers: {}, ...more });
  S.setShared("ram.track.drag", { at: Date.now(), space: RIFT, terminal: T9, label: "&9 make" });
  await all();
  w.fire(S.tree(N).root, "on_window_mouse_move", ev({ pressed_button: "left" })); await all();
  w.fire(S.tree(N).root, "on_window_mouse_up:left", ev({ button: "left", click_count: 1 })); await all(10);
  S.setShared("ram.track.drag", null);
  let doneAt = null;
  for (let t = 0; t < 40000; t += 200) { await all(200); if (doneAt === null && w.h.shared.get("comet.mac")?.forget?.done === true) doneAt = H().clock - t0; }
  C.done();
  const lists = C.log.filter(([, c]) => c === "track --space mac").map(([t]) => t), closes = C.log.filter(([, c]) => c === "close --space mac").map(([t]) => t);
  const ons = C.log.filter(([, c]) => c === `track --space mac --terminal ${T9} on`).map(([t]) => t);
  assert(doneAt !== null && doneAt > 36000 && doneAt < 45000 && w.core.tracks.includes(T9) && ons.length && closes.length && ons[0] >= closes[0], `(19: N's round took its four calls, done at ${doneAt} ms; T9 asked on once it had ended (at ${JSON.stringify(ons)} ms, the round's close at ${JSON.stringify(closes)} ms) and recorded: ${JSON.stringify({ tracks: w.core.tracks, calls: C.log.filter(([, c]) => /mac\b|^always/.test(c)).map(([t, c]) => `${t} ${c}`) })})`);
  assert(lists.length === 1 && closes.length === 1,
    `19: a round of four calls each just under OPEN_TIMEOUT (${doneAt} ms) is the only one: the layout living on, finding N's claim held, starts no second round meanwhile (Init's list asked at ${JSON.stringify(lists)} ms, closed at ${JSON.stringify(closes)} ms)`);
  noErrors(w);
  pass("19: ROUND_STALE_MS covers the round's calls: a round whose pin, list, off and close each take just under OPEN_TIMEOUT is never joined by a second round from a copy living on; T9, let go during its off, asked on once it has ended");
}

// ---- 20. (FIX-2Cn, the lead's item 2) a mark moved onto Init after a view of Init ended is Init's next view in every copy ------
// (FIX-2Cl counted a mark kept only in the layout's own copy; every other copy's round counted the mark whenever it named Init.
// He's on RAM (the layout's copy gone, the mark on rift), a pane L on rift living on, P alone on Init with T4's npm at work
// (package.json). P closed by Herdr; he marks Init on RAM (RAM's moveMark: open Init, then the mark) and shows comet's layout:
// Init's next view. (a) A guard: serve up, Init marked 600 ms after P's close, before L's round (~1 s): P's own close closed
// Init (no view showed it then), so RAM's open is a fresh Init whoever's round counts the mark. (b) Serve down at P's close
// (its off of T4 and its close lost), Init marked while it's down (its open failing), serve back 1.5 s on, L's round run again
// ROUND_AGAIN_MS after its failed try, the layout shown 5 s on: dc294127's round counted the mark, closed nothing, and the
// layout opened the record from before his close (package.json, npm). In both every frame of the layout is judged: no
// package.json, npm never drawn, T4 unlit, comet-core recording nothing. (c) A guard for a copy sharing that it opened Init
// (nav.js macOpened): L's calls 400 ms each, so its round is on its way as the layout, shown on Init 1.2 s on, runs its own
// (closing Init, no view holding it) and opens a fresh Init; T5 let go on the layout, its rg reading todo.md: L's round,
// asking just before its close, finds the layout opened Init and closes nothing, so todo.md is drawn in every frame from
// its first and comet-core never gets a close after the layout's open (without the share it closed Init under the layout
// 2.6 s on). (d) FIX-2Cl's third view: serve down at P's close, a pane N docked on Init while comet-core can't be started (its
// round fails: it owes Init's close and waits 10 s), serve back, L's round run again; Init marked on RAM and the layout shown
// while N still waits: dc294127's round counted N (a pane on Init that hadn't opened it), closed nothing, and the layout opened
// the record from before his close; a pane on Init counts once it has opened Init. (b) and (d) fail on dc294127.)
if (on(20)) {
  const fileDrawn = (v, name) => S.tree(v).all.some(n => String(S.idOf(n) ?? "").includes(name) || (n.kids ?? []).some(k => typeof k === "string" && k.includes(name)));
  const reads = (w, t, path) => {
    if (w.core.mode !== "ok" || (!w.core.open.has(MACID) && !w.core.always.has(MACID))) return false;
    const [id, name] = WORK[t], now = H().clock;
    return w.core.macDid(t, { procs: [proc(id, name, { terminal: t, argv: [name], started: now - 2000, at: path, files: [[path, 1, now - 5]] })],
      files: [{ path, did: "read", last: now - 5, score: 1, who: [[id, "read", 1, now - 5, { read: now - 5 }]] }] });
  };
  // (RAM's mark moved onto Init (comet.js moveMark: rift kept, L showing it; Init opened, comet.open from the answer, then the
  // mark, its open failing or not).)
  const ask = async (w, args) => { const r = await w.core.exec(args, {}, null); try { return JSON.parse(String(r?.stdout ?? "").trim().split("\n").pop()); } catch { return null; } };
  async function ramMarkInit(w) {
    const a = await ask(w, ["open", "--space", MACID]);
    if (a?.kind === "open") S.setShared("comet.open", { at: Date.now(), spaces: a.spaces.map(s => ({ id: s.id, name: String(s.name ?? ""), ...(s.always ? { always: true } : {}) })) });
    S.setShared("comet.mark", { space: MACID, at: Date.now() });
  }
  for (const how of (process.env.FIX2CH_20 ?? "a,b,c,d").split(",")) {
    const L70 = { ...PANE, pane: "p70" };
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [...PANES, L70], focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 }, tok7: { pane: "p70", beside: "p1", point: RIFT, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), L = S.open(w.mod.main.default, { dock: "tok7" }, "p70");
    let views = [w.root, P, L];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 500; t += 50) { reads(w, T4, PKG); await all(50); }
    assert(fileDrawn(P, "package.json") && drawn(P).live.includes(NPM) && L.monitor.space?.id === RIFT, `(20${how}: P on Init draws npm at work and its package.json, L shows rift: ${JSON.stringify({ P: drawn(P), L: L.monitor.space?.id })})`);
    // (He's on RAM: the layout's copy ends, the mark on rift kept.)
    await S.closeCopy(w.root);
    views = [P, L];
    await all(50);
    // ((c) L's calls 400 ms each, from P's close on.)
    const ex = w.core.exec.bind(w.core), ofL = rec => (rec?.task ?? rec?.view) === H().viewCopy.get(L);
    if (how === "c") w.core.exec = (args, opts, rec) => ofL(rec) ? new Promise(r => H().timers.push({ at: H().clock + 400, sleep: true, view: null, copy: null, fn: () => r(ex(args, opts, rec)) })) : ex(args, opts, rec);
    if (how === "b" || how === "d") w.core.mode = "no_engine";
    const C = callLog(w);
    S.run("pane.close", { pane: "p50" });
    views = [L];
    let L2 = null, N = null, closedBefore = null;
    const until = how === "b" ? 5000 : how === "c" ? 1200 : how === "d" ? 5100 : 2000;
    for (let t = 0; t < until; t += 50) {
      if ((how === "a" && t === 600) || (how === "b" && t === 700) || (how === "c" && t === 1100) || (how === "d" && t === 5000)) await ramMarkInit(w);
      if (how === "b" && t === 1500) w.core.mode = "ok";
      // ((d) N docked on Init as comet-core can't be started: Init's next view, its round failing; serve back 300 ms on.)
      if (how === "d" && t === 1200) {
        w.core.mode = "missing";
        H().panes = [...PANES.filter(p => p.pane !== "p50"), L70, { ...PANE, pane: "p60" }];
        S.setShared("comet.panes", { ...w.h.shared.get("comet.panes"), tok2: { pane: "p60", beside: "p1", point: MACID, at: Date.now() } });
        N = S.open(w.mod.main.default, { dock: "tok2" }, "p60");
        views = [L, N];
      }
      if (how === "d" && t === 1500) w.core.mode = "ok";
      // ((d) Init closed by L's round before RAM's open of it, just before the mark.)
      if (how === "d" && t === 4950) closedBefore = !w.core.open.has(MACID);
      reads(w, T4, PKG);
      await all(50);
    }
    if (how === "d") assert(N && !N.monitor.nav.opened && N.monitor.nav.macOwe === true && w.h.shared.get("comet.mac")?.forget?.done === true, `(20d: N on Init still waiting, owing Init's close, L's round done: ${JSON.stringify({ opened: N?.monitor.nav.opened, owe: N?.monitor.nav.macOwe, mac: w.h.shared.get("comet.mac") })})`);
    // (What L's round did: judged after what's drawn.)
    const shut = { done: w.h.shared.get("comet.mac")?.forget?.done === true, open: how === "d" ? !closedBefore : w.core.open.has(MACID), tracks: [...w.core.tracks], calls: C.log.filter(([, c]) => /mac/.test(c)).map(([t, c]) => `${t} ${c}`).slice(0, 12) };
    // (comet's layout shown: a new copy on Init, Init's next view.)
    L2 = S.open(w.mod.main.default, {});
    const lm = L2.monitor;
    views = N ? [L2, L, N] : [L2, L];
    const bad = [];
    let frames = 0, pics = 0, seenTodo = null, opened = null;
    for (let t = 0; t < (how === "d" ? 2000 : 3000); t += 25) {
      reads(w, T4, PKG);
      if (how === "c") reads(w, T5, RGF);
      await all(25);
      // ((c) T5 let go on the layout as it has opened Init.)
      if (how === "c" && opened === null && lm.nav.opened) { opened = t; S.call(L2, "event", cx => lm.macTrack({ terminal: T5, label: "&5 rg", space: null, at: Date.now() }, cx)); }
      if (lm.space?.id !== MACID) continue;
      frames++;
      if (!lm.pic) continue;
      pics++;
      const d = drawn(L2), pkg = fileDrawn(L2, "package.json"), todo = fileDrawn(L2, "todo.md");
      if (todo && seenTodo === null) seenTodo = t;
      if ((pkg || d.live.includes(NPM) || d.lit.includes(T4) || (how === "c" && seenTodo !== null && !todo)) && bad.length < 3) bad.push(`at ${t + 25} ms: package.json ${pkg ? "drawn" : "-"}, todo.md ${todo ? "drawn" : "-"}, live ${JSON.stringify(d.live)}, lit ${JSON.stringify(d.lit)}`);
    }
    w.core.exec = ex;
    C.done();
    assert(frames > 50 && pics > 30, `(20${how}: the layout drew Init: ${frames} frames, ${pics} with a picture)`);
    const openAt = C.log.findIndex(([, c]) => c === "open --space mac"), lastOpen = C.log.findLastIndex(([, c]) => c === "open --space mac"), lastClose = C.log.findLastIndex(([, c]) => c === "close --space mac");
    if (how !== "c") assert(!bad.length && !w.core.tracks.length,
      `20${how}: a mark moved onto Init after P's end${how === "b" ? " while serve was down" : how === "d" ? " while a pane N on Init waits, owing Init's close" : ""}: the layout, Init's next view, draws nothing of before (no package.json, npm never drawn, T4 unlit) and comet-core records nothing (${bad.join("; ") || JSON.stringify({ tracks: w.core.tracks })}; ${JSON.stringify(C.log.filter(([, c]) => /mac/.test(c)).map(([t, c]) => `${t} ${c}`).slice(0, 14))})`);
    if (how === "b" || how === "d") assert(shut.done && !shut.open && !shut.tracks.length, `20${how}: the mark moved onto Init after P's end${how === "d" ? ", N on Init not having opened it" : ""}: L's round counted no view of Init, turned T4 off and closed Init in comet-core before the layout came (${JSON.stringify(shut)})`);
    if (how === "c") assert(!bad.length && seenTodo !== null && opened !== null && openAt >= 0 && lastClose < lastOpen && w.core.open.has(MACID) && JSON.stringify(w.core.tracks) === JSON.stringify([T5]),
      `20c: the layout on a mark moved onto Init opened a fresh Init while L's round was on its way: L's round closes nothing under it: todo.md (T5's rg, let go on the layout) drawn in every frame from its first, nothing of before, no close after its open (${bad.join("; ") || JSON.stringify({ seenTodo, opened, tracks: w.core.tracks, open: [...w.core.open.keys()] })}; ${JSON.stringify(C.log.filter(([, c]) => /mac\b|^always/.test(c)).map(([t, c]) => `${t} ${c}`).slice(0, 16))})`);
    noErrors(w);
  }
  pass("20: a mark moved onto Init after a view of Init ended (serve up, or down at the close) is Init's next view in every copy, and so is a pane on Init that hasn't opened it (FIX-2Cl's third view): the round in another copy closes Init, and the layout arriving draws nothing of before; once that layout has opened Init, a round still on its way closes nothing under it (macOpened)");
}

// ---- 21. (FIX-2Cq, REV-FIX-2Cl's Low 1) a click before the first picture lights its dot at once -----------------------------
// (A click on a running command under the layout's empty Inspector records its terminal (main.js macPick, then macTrack).
// With no picture yet nothing drew the Inspector again after the click's answer (macApply draws again only a picture it
// changed), so the row's dot stayed unlit for seconds while the hint said "Init records &5 rg now", and his second click,
// which the unlit dot invited, stopped it (the review's probes Q4, Q6, Q7). (a) The layout on Init with serve just started
// (its open waits while serve reads Herdr's spaces, 3 s here; its track answers at once), T4 recorded: T5's row clicked as
// he clicks it (the drawn row's press and click); (b) Init's next view waiting after a failed round (its round's list garbled
// once: it owes Init's close and waits, cdc62fac), the same click; (c) (a) with T5's HEAP row let go on the Inspector instead
// (heapUp's macTrack). Every frame from the click's answer to the first picture is judged: T5's dot lit (and in (a) T4's still
// lit), the hint saying Init records it, comet-core recording it; then a second click stops it, its dot unlit in the next
// frame. Each fails on b9a0f193 (the dot unlit until the first picture, 2.9 s on).)
if (on(21)) {
  for (const how of (process.env.FIX2CH_21 ?? "a,b,c").split(",")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, ...(how === "b" ? { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } : {}) } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const P = how === "b" ? S.open(w.mod.main.default, { dock: "tok1" }, "p50") : null, m = w.monitor();
    let views = P ? [w.root, P] : [w.root];
    const all = draws(w, () => views);
    await all(10); await all(10); await all(100);
    if (how === "b") {
      for (let t = 0; t < 300; t += 50) { work(w); await all(50); }
      S.run("pane.close", { pane: "p50" });
      views = [w.root];
      await all(); await all(10);
      // (Init's next view: the layout, Init marked 100 ms after P's close; its round's list garbled once.)
      const ex = w.core.exec.bind(w.core);
      let garble = true;
      w.core.exec = (args, opts, rec) => garble && args.join(" ") === "track --space mac" ? (garble = false, w.core.calls.push(args), Promise.resolve({ code: 0, stdout: "not json\n", stderr: "" })) : ex(args, opts, rec);
      await all(90);
      S.setShared("comet.mark", { space: MACID, at: Date.now() });
      await all(); await all(10); await all(100);
      w.core.exec = ex;
      assert(m.space?.id === MACID && !m.pic && !m.nav.opened && m.nav.macOwe === true, `(21b: the layout on Init, Init's next view, its round failed, waiting and owing Init's close, no picture: ${JSON.stringify({ space: m.space?.id, pic: Boolean(m.pic), opened: m.nav.opened, owe: m.nav.macOwe })})`);
    } else {
      // (A serve just started: its open waits as it reads Herdr's spaces; its track answers at once.)
      w.core.sleep.open = 3000;
      S.setShared("comet.mark", { space: MACID, at: Date.now() });
      await all(); await all(10); await all(100);
      assert(m.space?.id === MACID && !m.pic && drawn(w.root).lit.includes(T4), `(21${how}: the layout on Init, its open waiting, no picture, T4's dot lit: ${JSON.stringify({ space: m.space?.id, pic: Boolean(m.pic), d: drawn(w.root) })})`);
    }
    assert(S.tree(w.root).all.some(n => S.idOf(n) === `insp-mac:${T5}`) && !drawn(w.root).lit.includes(T5), `(21${how}: T5's row drawn among the running commands, unlit)`);
    if (how === "c") S.call(w.root, "event", cx => m.macTrack({ terminal: T5, label: "&5 rg", space: null, at: Date.now() }, cx));
    else await w.click(`insp-mac:${T5}`);
    const bad = [];
    let frames = 0;
    for (let t = 0; t < 2500; t += 50) {
      await all(t ? 50 : 0);
      if (m.pic) break;
      const d = drawn(w.root), hint = text(byIdIn(w.root, "hint-text"));
      frames++;
      if ((!w.core.tracks.includes(T5) || !d.lit.includes(T5) || (how !== "b" && !d.lit.includes(T4)) || !/records &\d+ rg now/.test(hint)) && bad.length < 3)
        bad.push(`at ${t} ms: comet-core records ${JSON.stringify(w.core.tracks)}, lit ${JSON.stringify(d.lit)}, hint "${hint.slice(0, 60)}"`);
    }
    assert(frames >= 30 && !bad.length, `21${how}: ${how === "b" ? "Init's next view waiting after a failed round" : "the layout on Init while serve's open waits"}, no picture yet: ${how === "c" ? "T5 let go on its Inspector" : "T5's row clicked"}, its dot lit from the frame of the answer (${frames} frames before the first picture), the hint saying Init records it (${bad.join("; ") || "ok"})`);
    // (A second click: it stops recording T5, its dot unlit in the next frame.)
    if (how !== "c") {
      await w.click(`insp-mac:${T5}`);
      await all();
      const d = drawn(w.root), hint = text(byIdIn(w.root, "hint-text"));
      assert(!w.core.tracks.includes(T5) && !d.lit.includes(T5) && /stopped recording &\d+ rg/.test(hint), `21${how}: a second click on the lit row stops recording T5, its dot unlit at once (${JSON.stringify({ tracks: w.core.tracks, lit: d.lit, hint: hint.slice(0, 60) })})`);
    }
    noErrors(w);
  }
  pass("21: a click before the first picture (serve just started; Init's next view waiting after a failed round) or a HEAP row let go there records the terminal and lights its dot from the frame of the answer, the hint saying so; a second click stops it, unlit at once");
}

// ---- 22. (FIX-2Cq, REV-FIX-2Cl's Nits 5 and 6) the kept layout true from its first frame back -------------------------------
// (16's scene with every comet-core call 15 ms (the review's probe Q1), the layout back judged every 5 ms from its first frame:
// before its first picture its running commands' dots (T4 lit, T9 unlit; T5 unlit once P's end turned it off, lit while P
// lives), then with a picture package.json drawn and npm at work (rg as T5 is). The layout on Init records T4, P on Init knows
// it; ← RAM; T5 let go on P (P alone). (a) Herdr closes P (R6: a round to run; the layout's copy took the list as none until
// it ended: T4 unlit for the first frames); (b) his ✕ on P, serve up (the same, through nav.js closePane); (b2) his ✕ on P alone
// in its tab while serve is down, back 1.5 s on (a round to run, and comet.mac's list emptied by the forget that got no list:
// the layout's record says T4); (p) P picks rift in its @ list (no round: no list of its own yet, T4 unlit until its answer);
// (q) FXC-6's scene: nothing ends, P lives on and its drop of T5 was
// answered while the layout was away (no round): comet.mac lists T4 and T5, and the layout back draws npm and rg at work from
// its first frame (with FXC-6 planted, macSay stamping an empty list, npm and rg drawn ended for 110 ms: the review's probe
// Q2). a, b, b2, p and q fail on b9a0f193 (T4 unlit before the first picture).)
if (on(22)) {
  const fileDrawn = (v, name) => S.tree(v).all.some(n => String(S.idOf(n) ?? "").includes(name) || (n.kids ?? []).some(k => typeof k === "string" && k.includes(name)));
  const reads = (w, t, path) => {
    if (w.core.mode !== "ok" || (!w.core.open.has(MACID) && !w.core.always.has(MACID))) return false;
    const [id, name] = WORK[t], now = H().clock;
    return w.core.macDid(t, { procs: [proc(id, name, { terminal: t, argv: [name], started: now - 2000, at: path, files: [[path, 1, now - 5]] })],
      files: [{ path, did: "read", last: now - 5, score: 1, who: [[id, "read", 1, now - 5, { read: now - 5 }]] }] });
  };
  for (const how of (process.env.FIX2CH_22 ?? "a,b,b2,p,q").split(",")) {
    const lone = how === "b2", SOLO = { ...riftSpace(), id: "sp5010e0000000000000000000000000aa", index: 2, name: "solo", active: false, tabs: [{ id: "tb9", index: 1, name: "1", active: true }] };
    const w = await world({ ...(lone ? { spaces: [riftSpace(), SOLO] } : {}), pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: lone ? PANES.map(p => p.pane === "p50" ? { ...p, tab: "tb9" } : p) : PANES, focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    // ((FIX-2Co) P's copy as Herdr runs one (b2: in solo, not shown): started as he looked at its tab once (stub.mjs openSeen).)
    const P = S.openSeen(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    let views = [w.root, P];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 500; t += 50) { reads(w, T4, PKG); await all(50); }
    assert(m.space?.id === MACID && fileDrawn(w.root, "package.json") && drawn(w.root).live.includes(NPM), `(22${how}: the layout on Init draws npm at work and its package.json)`);
    // (← RAM: the layout's copy ends at the switch, the mark kept.)
    await S.closeCopy(w.root);
    views = [P];
    await all(100);
    S.call(P, "event", cx => P.monitor.macTrack({ terminal: T5, label: "&5 rg", space: null, at: Date.now() }, cx));
    await all(); await all(20);
    for (let t = 0; t < 300; t += 50) { reads(w, T4, PKG); reads(w, T5, RGF); await all(50); }
    assert(JSON.stringify([...w.core.tracks].sort()) === JSON.stringify([T4, T5]), `(22${how}: T5 let go on P, recorded: ${JSON.stringify(w.core.tracks)})`);
    if (lone) w.core.mode = "no_engine";
    if (how === "b" || lone) S.call(P, "event", cx => P.monitor.nav.close(cx));
    else if (how === "a") S.run("pane.close", { pane: "p50" });
    else if (how === "p") S.call(P, "event", cx => P.monitor.nav.point(RIFT, "rift", cx));
    views = lone || how === "q" || how === "p" ? [P] : [];
    for (let t = 0; t < 2000; t += 100) {
      if (lone && t === 1500) w.core.mode = "ok";
      reads(w, T4, PKG); if (how === "q") reads(w, T5, RGF);
      await all(100);
    }
    const mac = w.h.shared.get("comet.mac");
    // (What comet.mac lists isn't asserted: a planted bug emptying it (FXC-6) must be seen by what the layout draws.)
    assert(how === "q" ? !H().dead.has(P) && !mac?.forget : how === "p" ? !H().dead.has(P) && P.monitor.space?.id === RIFT && (!mac?.forget || mac.forget.done === true) : (lone ? Boolean(mac?.forget) : mac?.forget && mac.forget.done !== true) && (lone || H().dead.has(P)),
      `(22${how}: ${how === "q" ? "P lives on, no round" : how === "p" ? "P picked rift, living on there: no round left" : "P's end left Init's round to run"}: ${JSON.stringify({ mac, dead: H().dead.has(P), tracks: w.core.tracks })})`);
    // (Back in comet's layout: a new copy, every comet-core call 15 ms.)
    for (const k of ["track", "open", "next", "always", "close"]) w.core.sleep[k] = 15;
    const L2 = S.open(w.mod.main.default, {}), lm = L2.monitor;
    views = how === "q" || how === "p" ? [L2, P] : [L2];
    const bad = [];
    let early = 0, pics = 0;
    for (let t = 0; t < 1500; t += t < 300 ? 5 : 25) {
      reads(w, T4, PKG); if (how === "q") reads(w, T5, RGF);
      await all(t < 300 ? 5 : 25);
      if (lm.space?.id !== MACID) continue;
      const d = drawn(L2);
      if (!lm.pic) {
        early++;
        const want = how === "q" ? [T4, T5] : [T4], lit = d.lit.filter(x => x === T4 || x === T5 || x === T9).sort();
        if (d.rows && JSON.stringify(lit) !== JSON.stringify(want.sort()) && bad.length < 3) bad.push(`at ${t} ms, no picture yet: lit ${JSON.stringify(d.lit)} (its list ${JSON.stringify(lm.macTerms)})`);
        continue;
      }
      pics++;
      const pkg = fileDrawn(L2, "package.json"), npm = d.live.includes(NPM), rg = d.live.includes(RG5);
      if ((!pkg || !npm || rg !== (how === "q")) && bad.length < 3) bad.push(`at ${t} ms: package.json ${pkg ? "drawn" : "-"}, live ${JSON.stringify(d.live)} (its list ${JSON.stringify(lm.macTerms)})`);
    }
    assert(pics > 30, `(22${how}: the layout back drew Init's pictures: ${early} frames before the first, ${pics} with one)`);
    assert(!bad.length, `22${how}: ${{ a: "R6 (Herdr closed P, a round to run)", b: "his ✕ on P (a round to run)", b2: "his ✕ on P alone in its tab while serve was down (a round to run, comet.mac's list emptied)", p: "P picked rift (no round)", q: "FXC-6's scene (P lives on, its drop of T5 answered while the layout was away)" }[how]}: the layout back draws what it records from its first frame: ${how === "q" ? "T4 and T5" : "T4"} lit before its first picture (${early} frames), then package.json with npm ${how === "q" ? "and rg " : ""}at work${how === "q" ? "" : ", rg ended"} (${bad.join("; ")})`);
    for (const k of ["track", "open", "next", "always", "close"]) delete w.core.sleep[k];
    noErrors(w);
  }
  pass("22: the layout back on its view of Init kept through a switch draws what it records from its first frame, before its first picture (its record while a round is to run, comet.mac's list when none is) and after it, in R6, his ✕ on P (serve up, and down), P picking rift, and FXC-6's scene (P living on, its drop answered while the layout was away)");
}

// ---- 23. (FIX-2Cq, REV-FIX-2Cl's Nit 4) Init not closed under a live layout in its first comet-core call on Init -------------
// (The layout on rift, P on Init drawing T4's npm at work and its package.json; the mark moved onto Init (Init open already,
// P's), so the layout follows: a live view of Init, the record it draws P's. Its view of Init had no record until its first
// list came (nav.js layoutTerms), so a pane on Init closed by Herdr in that call closed Init under it (macHeld) and turned T4
// off (macOthers): its map emptied (the review's probe Q5). (a) The layout's track calls 200 ms, Herdr closing P 100 ms after
// the mark (its first list on its way); (b) its open and its track calls 200 ms, P closed during both (its first call on
// Init the open, sent as it follows). Every frame of the
// layout on Init judged: package.json drawn and npm at work (T4 is the record it draws, so P's end spares it); comet-core gets
// no close of Init and still records T4. Both fail on b9a0f193.)
if (on(23)) {
  const fileDrawn = (v, name) => S.tree(v).all.some(n => String(S.idOf(n) ?? "").includes(name) || (n.kids ?? []).some(k => typeof k === "string" && k.includes(name)));
  const reads = (w, t, path) => {
    if (w.core.mode !== "ok" || (!w.core.open.has(MACID) && !w.core.always.has(MACID))) return false;
    const [id, name] = WORK[t], now = H().clock;
    return w.core.macDid(t, { procs: [proc(id, name, { terminal: t, argv: [name], started: now - 2000, at: path, files: [[path, 1, now - 5]] })],
      files: [{ path, did: "read", last: now - 5, score: 1, who: [[id, "read", 1, now - 5, { read: now - 5 }]] }] });
  };
  for (const how of (process.env.FIX2CH_23 ?? "a,b").split(",")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    let views = [w.root, P];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 500; t += 50) { reads(w, T4, PKG); await all(50); }
    assert(m.space?.id === RIFT && P.monitor.space?.id === MACID && drawn(P).live.includes(NPM) && fileDrawn(P, "package.json"), `(23${how}: the layout on rift, P on Init draws npm at work and its package.json)`);
    const slow = how === "a" ? ["track"] : ["open", "track"];
    for (const k of slow) w.core.sleep[k] = 200;
    const C = callLog(w);
    // (He marks Init (Init open in comet-core already: P's), the layout following.)
    S.setShared("comet.mark", { space: MACID, at: Date.now() });
    const bad = [];
    let frames = 0;
    for (let t = 0; t < 2500; t += 25) {
      if (t === 100) { S.run("pane.close", { pane: "p50" }); views = [w.root]; }
      reads(w, T4, PKG);
      await all(25);
      if (m.space?.id !== MACID || !m.pic) continue;
      frames++;
      const d = drawn(w.root), pkg = fileDrawn(w.root, "package.json");
      if ((!pkg || !d.live.includes(NPM)) && bad.length < 3) bad.push(`at ${t + 25} ms: package.json ${pkg ? "drawn" : "-"}, live ${JSON.stringify(d.live)} (its list ${JSON.stringify(m.macTerms)})`);
    }
    C.done();
    for (const k of slow) delete w.core.sleep[k];
    const closes = C.log.filter(([, c]) => c === "close --space mac").length;
    assert(H().dead.has(P) && frames > 50, `(23${how}: P closed by Herdr, the layout drew Init: ${frames} frames)`);
    assert(!bad.length && !closes && w.core.open.has(MACID) && w.core.tracks.includes(T4),
      `23${how}: Herdr closed the pane on Init during the layout's first ${how === "a" ? "list" : "open and list"} on Init: Init isn't closed under the live layout, which goes on drawing its record (package.json) with npm at work, T4 still recorded (${bad.join("; ") || JSON.stringify({ closes, open: [...w.core.open.keys()], tracks: w.core.tracks })}; ${JSON.stringify(C.log.filter(([, c]) => /mac/.test(c) && !c.startsWith("next")).map(([t, c]) => `${t} ${c}`).slice(0, 12))})`);
    noErrors(w);
  }
  pass("23: a pane on Init closed by Herdr during the live layout's first comet-core call on Init (its open, its list) neither closes Init under it nor stops what it draws: package.json and npm at work in every frame, T4 recorded");
}

// ---- 24. (FIX-2Cr, item 1; REV-FIX-2Cq's issue 1, its probes A3, A4, A6) a drop on Init that fails leaves no dot lit -----------
// (A HEAP row let go on Init's process Inspector is listed in comet.mac as it's asked, spared by Init's round (its KEEP) and, the
// layout's, put in its view's record (main.js macTrack: a view ending before the answer still asks it off). Its failure paths
// left it in all three, and the kept layout back draws from them before its own list (main.js macStart: the record while a round
// is to run, comet.mac's list when none is; the round writes its KEEP into that list as it ends), so it lit the dot of a terminal
// comet-core never recorded for one to three frames. T9 (make) let go, its on answered garbled (as by a serve restarting), every
// comet-core call 15 ms once the layout is back, each of its frames judged every 5 ms from its first: T9 never lit (T4 lit before
// the first picture, as recorded), make never at work. (a) The layout on Init recording T4 drops T9; ← RAM and back, no end (no
// round: comet.mac's list; the review's probe A3); (b) the same drop, then ← RAM, T5 let go on P, Herdr closes P (R6: a round to
// run: the layout's record; probe A4); (c) P on Init drops T9 while the layout is away, P living on (comet.mac's list; probe A6);
// (d) Init's next view waiting after a failed round (21b's scene, L a pane on rift living on) drops T9, ← RAM, L runs the round
// again, the layout back with no round left (the round's KEEP, written into comet.mac's list as it ended). a, b, c and d fail on
// ececf260. Guards (a failed answer takes back only what the ask added): (e) a's scene with T4, recorded already, let go again
// and failing: T4 still lit back (comet.mac's list had it); (f) b's scene with that T4: P's end and the round still spare T4, lit
// and npm at work back (the record had it); (g) d's scene with N, a pane docked on Init after P's end (Init's next view too, its
// round failing as the layout's), recording T5 first, then the layout letting T5 go again and failing: the round still spares T5,
// lit back (the round's KEEP had it; the layout's record didn't).)
if (on(24)) {
  const garbled = (w, t) => { const ex = w.core.exec.bind(w.core); w.core.exec = (args, opts, rec) => args.join(" ") === `track --space mac --terminal ${t} on` ? (w.core.calls.push(args), Promise.resolve({ code: 0, stdout: "not json\n", stderr: "" })) : ex(args, opts, rec); return () => { w.core.exec = ex; }; };
  const reads = (w, t) => did(w, t), macPendingIn = v => Boolean(v?.forget && v.forget.done !== true);
  const NAMES = { [T4]: "&4 npm", [T5]: "&5 rg", [T9]: "&9 make" };
  for (const how of (process.env.FIX2CH_24 ?? "a,b,c,d,e,f,g").split(",")) {
    const r6 = how === "b" || how === "c" || how === "f", next = how === "d" || how === "g";
    // (The terminal whose on fails; (g) T5 let go first, recorded; what the layout back draws lit before its first picture.)
    const failing = how === "e" || how === "f" ? T4 : how === "g" ? T5 : T9, first = how === "g" ? T5 : null;
    const want = next ? (how === "g" ? [T5] : []) : [T4], never = [T4, T5, T9].filter(t => !want.includes(t));
    // ((d, g) 15's world: L, a pane on rift living on, runs the round's retry while he's on RAM.)
    const L70 = { ...PANE, pane: "p70" };
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: next ? [...PANES, L70] : PANES, focused: FOCUS,
      shared: { "comet.mark": { space: next ? RIFT : MACID, at: 1 }, ...(r6 || next ? { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 }, ...(next ? { tok7: { pane: "p70", beside: "p1", point: RIFT, at: 1 } } : {}) } } : {}) } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const P = r6 || next ? S.open(w.mod.main.default, { dock: "tok1" }, "p50") : null, LP = next ? S.open(w.mod.main.default, { dock: "tok7" }, "p70") : null, m = w.monitor();
    let views = [w.root, ...(P ? [P] : []), ...(LP ? [LP] : [])];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 500; t += 50) { reads(w, T4); await all(50); }
    let listOk = null, N = null;
    if (next) {
      // ((d, g) 21b's scene: Herdr closes P, Init marked 100 ms on, the layout's round's list garbled (until he's on RAM, below):
      // it owes Init's close and waits, the round to run again, no picture.)
      S.run("pane.close", { pane: "p50" });
      views = [w.root, LP];
      await all(); await all(10);
      const ex = w.core.exec.bind(w.core);
      let garble = true;
      w.core.exec = (args, opts, rec) => garble && args.join(" ") === "track --space mac" ? (w.core.calls.push(args), Promise.resolve({ code: 0, stdout: "not json\n", stderr: "" })) : ex(args, opts, rec);
      listOk = () => { garble = false; w.core.exec = ex; };
      await all(90);
      S.setShared("comet.mark", { space: MACID, at: Date.now() });
      await all(); await all(10); await all(100);
      const f = w.h.shared.get("comet.mac")?.forget;
      assert(m.space?.id === MACID && !m.pic && m.nav.macOwe === true && f?.failed && f.done !== true, `(24${how}: the layout on Init, Init's next view, its round failed, waiting: ${JSON.stringify({ space: m.space?.id, pic: Boolean(m.pic), owe: m.nav.macOwe, mac: w.h.shared.get("comet.mac") })})`);
      if (how === "g") {
        // ((g) N docked on Init: Init's next view too, its round failing as the list is garbled.)
        H().panes = [...H().panes, { ...PANE, pane: "p60" }];
        S.setShared("comet.panes", { ...w.h.shared.get("comet.panes"), tok6: { pane: "p60", beside: "p1", point: MACID, at: Date.now() } });
        N = S.open(w.mod.main.default, { dock: "tok6" }, "p60");
        views = [w.root, LP, N];
        await all(); await all(10); await all(200);
        assert(N.monitor.space?.id === MACID && !N.monitor.macGate?.live, `(24g: N on Init, its round failed: ${JSON.stringify({ space: N.monitor.space?.id, mac: w.h.shared.get("comet.mac") })})`);
      }
    }
    // (FAILING let go on the layout's Inspector ((c) on P's, once the layout is away), its on answered garbled; (g) T5 let go and
    // answered first.)
    if (how === "c") { await S.closeCopy(w.root); views = [P]; await all(100); }
    const V = how === "c" ? P : w.root;
    if (first) {
      S.call(N, "event", cx => N.monitor.macTrack({ terminal: first, label: NAMES[first], space: null, at: Date.now() }, cx));
      await all(); await all(20); await all(50);
      assert(w.core.tracks.includes(first), `(24${how}: ${NAMES[first]} let go first, recorded: ${JSON.stringify(w.core.tracks)})`);
    }
    const undo = garbled(w, failing);
    S.call(V, "event", cx => V.monitor.macTrack({ terminal: failing, label: NAMES[failing], space: null, at: Date.now() }, cx));
    await all(); await all(20); await all(50);
    undo();
    assert(w.core.tracks.includes(failing) === (failing !== T9) && text(byIdIn(V, "hint-text")).includes(`couldn't record ${NAMES[failing]}`), `(24${how}: the drop of ${NAMES[failing]} failed, its hint says so: ${JSON.stringify({ tracks: w.core.tracks, hint: text(byIdIn(V, "hint-text")).slice(0, 70) })})`);
    if (next) {
      // ((d, g) ← RAM while the round still waits; L, living on, runs it again (Nav macLive): T4 off (from before his close), and
      // comet.mac stamped with what it spared. No view of Init asks after it.)
      await S.closeCopy(w.root);
      views = N ? [LP, N] : [LP];
      listOk();
      for (let t = 0; t < 4500; t += 100) { reads(w, T4); await all(100); }
      assert(w.h.shared.get("comet.mac")?.forget?.done === true && JSON.stringify(w.core.tracks) === JSON.stringify(first ? [first] : []), `(24${how}: L ran the round again while he was on RAM: ${JSON.stringify({ mac: w.h.shared.get("comet.mac"), tracks: w.core.tracks })})`);
    }
    if (how === "a" || how === "b" || how === "e" || how === "f") { await S.closeCopy(w.root); views = r6 ? [P] : []; await all(100); }
    if (how === "b" || how === "f") {
      // (R6: T5 let go on P, then Herdr closes P: a round to run, the layout's view kept through its switch.)
      S.call(P, "event", cx => P.monitor.macTrack({ terminal: T5, label: "&5 rg", space: null, at: Date.now() }, cx));
      await all(); await all(20);
      for (let t = 0; t < 300; t += 50) { reads(w, T4); reads(w, T5); await all(50); }
      S.run("pane.close", { pane: "p50" });
      views = [];
    }
    for (let t = 0; t < 1000; t += 100) { reads(w, T4); await all(100); }
    const mac = w.h.shared.get("comet.mac");
    assert(r6 && how !== "c" ? mac?.forget && mac.forget.done !== true : !macPendingIn(mac), `(24${how}: ${r6 && how !== "c" ? "P's end left Init's round to run" : "no round to run"} as the layout comes back: ${JSON.stringify(mac)})`);
    // (Back in comet's layout: a new copy, every comet-core call 15 ms, judged every 5 ms from its first frame.)
    for (const k of ["track", "open", "next", "always", "close"]) w.core.sleep[k] = 15;
    const L2 = S.open(w.mod.main.default, {}), lm = L2.monitor;
    views = how === "c" ? [L2, P] : next ? [L2, LP, ...(N ? [N] : [])] : [L2];
    const bad = [];
    let early = 0, pics = 0;
    for (let t = 0; t < 600; t += t < 300 ? 5 : 25) {
      reads(w, T4); reads(w, T5);
      await all(t < 300 ? 5 : 25);
      if (lm.space?.id !== MACID) continue;
      const d = drawn(L2), lit = d.lit.filter(x => [T4, T5, T9].includes(x)).sort();
      if (lm.pic) pics++;
      else early++;
      // (Before the first picture: the dots of WANT lit, none of NEVER; after it: none of NEVER's programs at work, WANT's at work.)
      const wrong = lm.pic ? never.some(t => d.live.includes(WORK[t][0])) || want.some(t => !d.live.includes(WORK[t][0])) : d.rows && JSON.stringify(lit) !== JSON.stringify([...want].sort());
      if ((wrong || never.some(t => d.lit.includes(t))) && bad.length < 3) bad.push(`at ${t} ms${lm.pic ? "" : ", no picture yet"}: lit ${JSON.stringify(d.lit)}, live ${JSON.stringify(d.live)} (its list ${JSON.stringify(lm.macTerms)}; comet.mac ${JSON.stringify(w.h.shared.get("comet.mac")?.terms)})`);
    }
    for (const k of ["track", "open", "next", "always", "close"]) delete w.core.sleep[k];
    assert(early >= 1 && pics > 5, `(24${how}: the layout back drew its first frames (${early} before the first picture) and its pictures (${pics}))`);
    const recorded = JSON.stringify([...w.core.tracks].sort()) === JSON.stringify([...want].sort());
    assert(!bad.length && recorded, `24${how}: ${{ a: "the layout's own drop of T9 failed, ← RAM and back (no round)", b: "the layout's failed drop of T9, then R6 (a round to run)", c: "P's failed drop of T9 while the layout was away (P living on)", d: "Init's next view's failed drop of T9 while its round waited, the round run again, ← RAM and back", e: "a guard: the layout's failed drop of T4, recorded already, ← RAM and back", f: "a guard: the layout's failed drop of T4, then R6", g: "a guard: Init's next view's failed drop of T5, recorded by N's drop" }[how]}: the layout back lights ${want.length ? want.map(t => NAMES[t]).join(", ") : "nothing"} before its first picture and draws ${want.length ? "its program at work" : "no program at work"} after it, never ${never.map(t => NAMES[t]).join(" or ")}; comet-core records ${JSON.stringify(want)} (${bad.join("; ") || JSON.stringify(w.core.tracks)})`);
    noErrors(w);
  }
  pass("24: a drop on Init whose answer failed (the layout's, a pane's; with no round, with a round to run, and during a round's wait) is taken back out of comet.mac's list, the round's KEEP and the layout's record, each that didn't name it before: the kept layout back never lights that terminal's dot, and still lights a terminal recorded before the failed drop");
}

// ---- 25. (FIX-2Cr, item 2; REV-FIX-2Cq's issue 2, its probe A2) a click in the wait after a failed round lights only what it clicked --
// (Init's next view waiting after a failed round (it owes Init's close, cdc62fac) asks comet-core itself: a row's click (main.js
// macTrack) and its own list when the round failed (macAsk). Each answer lists every terminal comet-core records then, those the
// round will turn off too (from before his close, its off lost while serve was down), and was taken whole: a click on rg lit npm
// too, and npm went dark by itself at the round's retry. Now only the clicked terminal and what the view draws already are taken
// while the round is to run. The layout away, P on Init recording T4 (npm at work), serve down as Herdr closes P (its off of T4
// lost), Init marked on RAM, the layout shown: Init's next view. (a) Its round fails (serve down), serve back, T5's row clicked
// (the review's probe A2); (b) serve back before he shows it, Init's list answered garbled twice (the loop's round, then the
// round its own list's ask runs), so that ask takes its own list (macAsk: the review's "older" case, mine to add). Every frame
// judged until the round's retry has run and 1 s after: T4's dot never lit and npm never at work; in (a) T5 lit from the frame
// of its answer (or, with a picture, rg at work). Both fail on ececf260. Guards: (c) the kept layout back in R6 (T5 let go on P,
// serve down as Herdr closes P: T5's off lost; serve back, Init's list garbled twice as in (b)), T9's row clicked: T4 (its
// record, which the round spares) stays lit and T9 lit with it, T5 (which the round turns off) never; (d) no round: the layout on Init recording
// T4, T9 recorded by another client (no comet view told), T5 let go on its Inspector: the whole answer taken, make at work from
// it. (e) (a)'s scene with T5's lit row clicked again 350 ms after the first (his ✕: macStop) while the round still waits: npm
// never lit by the stop's answer either, T5 unlit from it (fails on eb062a22, item 2's first commit).)
if (on(25)) {
  for (const how of (process.env.FIX2CH_25 ?? "a,b,c,d,e").split(",")) {
    if (how === "c" || how === "d") {
      const kept = how === "c";
      const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
        shared: { "comet.mark": { space: MACID, at: 1 }, ...(kept ? { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } : {}) } });
      w.h.terminals = RECS;
      w.core.tracks.push(T4);
      const P = kept ? S.open(w.mod.main.default, { dock: "tok1" }, "p50") : null, m = w.monitor();
      let views = P ? [w.root, P] : [w.root];
      const all = draws(w, () => views);
      await all(10); await all(10);
      for (let t = 0; t < 500; t += 50) { work(w); await all(50); }
      assert(drawn(w.root).live.includes(NPM), `(25${how}: the layout on Init draws T4's npm at work: ${JSON.stringify(drawn(w.root))})`);
      if (!kept) {
        // ((d) T9 recorded by another client: no comet view told, so the layout's list doesn't name it; make drawn ended.)
        w.core.tracks.push(T9);
        for (let t = 0; t < 300; t += 50) { work(w); await all(50); }
        assert(!(m.macTerms ?? []).includes(T9) && !drawn(w.root).live.includes(MAKE), `(25d: the layout's list doesn't name T9: ${JSON.stringify({ list: m.macTerms, d: drawn(w.root) })})`);
        S.call(w.root, "event", cx => m.macTrack({ terminal: T5, label: "&5 rg", space: null, at: Date.now() }, cx));
        let at = null;
        for (let t = 0; t < 500; t += 25) { work(w); await all(25); if (at === null && drawn(w.root).live.includes(MAKE)) at = t; }
        assert(at !== null && at <= 50 && (m.macTerms ?? []).includes(T9) && (m.macTerms ?? []).includes(T5), `25d: no round to run: T5 let go on the layout's Inspector, its answer taken whole: T9 (recorded by another client) in its list and make at work from the frame of the answer (${JSON.stringify({ at, list: m.macTerms, d: drawn(w.root) })})`);
        noErrors(w);
        continue;
      }
      // ((c) ← RAM; T5 let go on P (P alone); serve down as Herdr closes P: T5's off lost, Init's round to run.)
      await S.closeCopy(w.root);
      views = [P];
      await all(100);
      S.call(P, "event", cx => P.monitor.macTrack({ terminal: T5, label: "&5 rg", space: null, at: Date.now() }, cx));
      await all(); await all(20);
      for (let t = 0; t < 300; t += 50) { work(w); await all(50); }
      w.core.mode = "no_engine";
      S.run("pane.close", { pane: "p50" });
      views = [];
      for (let t = 0; t < 1000; t += 50) await all(50);
      assert(JSON.stringify([...w.core.tracks].sort()) === JSON.stringify([T4, T5]) && w.h.shared.get("comet.mac")?.forget, `(25c: serve down at P's close: T4 and T5 still recorded, Init's round to run: ${JSON.stringify({ tracks: w.core.tracks, mac: w.h.shared.get("comet.mac") })})`);
      // (Serve back, its track calls 15 ms, Init's list garbled twice (b's): the layout back's round fails, its own list follows.)
      w.core.mode = "ok";
      w.core.sleep.track = 15;
      const ex = w.core.exec.bind(w.core);
      let garble = 2;
      w.core.exec = (args, opts, rec) => garble > 0 && args.join(" ") === "track --space mac" ? (garble--, w.core.calls.push(args), Promise.resolve({ code: 0, stdout: "not json\n", stderr: "" })) : ex(args, opts, rec);
      const L2 = S.open(w.mod.main.default, {}), lm = L2.monitor;
      w.root = L2;
      views = [L2];
      const bad = [];
      let clicked = null, doneAt = null, frames = 0;
      for (let t = 0; t < 9000; t += 25) {
        if (t === 300) assert(lm.space?.id === MACID && !lm.pic && drawn(L2).lit.includes(T4) && w.h.shared.get("comet.mac")?.forget?.failed, `(25c: the kept layout back, its round failed, T4 lit from its record: ${JSON.stringify({ d: drawn(L2), mac: w.h.shared.get("comet.mac") })})`);
        if (t === 350) { S.call(L2, "event", cx => lm.refresh({ insp: true }, cx)); await all(10); await w.click(`insp-mac:${T9}`); clicked = t; }
        work(w);
        await all(25);
        if (lm.space?.id !== MACID) continue;
        frames++;
        if (doneAt === null && w.h.shared.get("comet.mac")?.forget?.done === true) doneAt = t;
        const d = drawn(L2), on = x => d.lit.includes(x) || d.live.includes(WORK[x][0]);
        if ((!on(T4) || (clicked !== null && t >= clicked + 25 && !on(T9)) || on(T5)) && bad.length < 3) bad.push(`at ${t + 25} ms${clicked !== null ? ` (clicked at ${clicked})` : ""}${doneAt !== null ? ` (the round done at ${doneAt})` : ""}: lit ${JSON.stringify(d.lit)}, live ${JSON.stringify(d.live)} (its list ${JSON.stringify(lm.macTerms)}; comet-core records ${JSON.stringify(w.core.tracks)})`);
        if (doneAt !== null && t > doneAt + 1000) break;
      }
      w.core.exec = ex;
      delete w.core.sleep.track;
      assert(frames > 100 && doneAt !== null && JSON.stringify([...w.core.tracks].sort()) === JSON.stringify([T4, T9]), `(25c: the round ran again: T5 off, T4 and T9 recorded: ${JSON.stringify({ frames, doneAt, tracks: w.core.tracks })})`);
      assert(!bad.length, `25c: the kept layout back in R6 waiting after a failed round, T9's row clicked: T4 (its record, spared by the round) lit throughout, T9 lit from the click's answer, T5 (which the round turns off) never lit nor rg at work (${bad.join("; ")})`);
      noErrors(w);
      continue;
    }
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    let views = [w.root, P];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 500; t += 50) { work(w); await all(50); }
    assert(drawn(P).live.includes(NPM), `(25${how}: P on Init draws T4's npm at work: ${JSON.stringify(drawn(P))})`);
    // (← RAM; serve down as Herdr closes P: its off of T4 lost.)
    await S.closeCopy(w.root);
    w.core.mode = "no_engine";
    S.run("pane.close", { pane: "p50" });
    views = [];
    for (let t = 0; t < 1500; t += 50) await all(50);
    assert(w.core.tracks.includes(T4) && w.h.shared.get("comet.mac")?.forget && w.h.shared.get("comet.mac").forget.done !== true, `(25${how}: serve down at P's close: T4 still recorded, Init's round to run: ${JSON.stringify({ tracks: w.core.tracks, mac: w.h.shared.get("comet.mac") })})`);
    // ((b) Serve back before he shows comet, its track calls 15 ms, Init's list answered garbled twice: the round the loop
    // runs, then the one its own list's ask runs (macGated), so that ask goes on to its own list, answered.)
    let ex = null;
    if (how === "b") {
      w.core.mode = "ok";
      w.core.sleep.track = 15;
      ex = w.core.exec.bind(w.core);
      let garble = 2;
      w.core.exec = (args, opts, rec) => garble > 0 && args.join(" ") === "track --space mac" ? (garble--, w.core.calls.push(args), Promise.resolve({ code: 0, stdout: "not json\n", stderr: "" })) : ex(args, opts, rec);
    }
    // (He marks Init on RAM and shows comet's layout: Init's next view.)
    S.setShared("comet.mark", { space: MACID, at: Date.now() });
    const L2 = S.open(w.mod.main.default, {}), lm = L2.monitor;
    w.root = L2;
    views = [L2];
    const bad = [];
    let clicked = null, stopped = null, frames = 0, doneAt = null;
    const click = how === "a" || how === "e";
    for (let t = 0; t < 9000; t += 25) {
      if (click && t === 300) {
        assert(lm.space?.id === MACID && !lm.nav.opened && lm.nav.macOwe === true, `(25a: the layout on Init, its round failed with serve down, owing Init's close: ${JSON.stringify({ opened: lm.nav.opened, owe: lm.nav.macOwe })})`);
        w.core.mode = "ok";
      }
      if (how === "e" && t === 700) { await w.click(`insp-mac:${T5}`); stopped = t; }
      if (click && t === 350) {
        // (Its Inspector drawn as a hover draws it, then T5's row clicked as he clicks it.)
        S.call(L2, "event", cx => lm.refresh({ insp: true }, cx));
        await all(10);
        await w.click(`insp-mac:${T5}`);
        clicked = t;
      }
      work(w);
      await all(25);
      if (lm.space?.id !== MACID) continue;
      frames++;
      const mac = w.h.shared.get("comet.mac");
      if (doneAt === null && mac?.forget?.done === true) doneAt = t;
      const d = drawn(L2);
      const t5 = clicked !== null && t >= clicked + 25 && (stopped === null || t < stopped) && !(d.lit.includes(T5) || d.live.includes(RG5));
      const t5off = stopped !== null && t >= stopped + 25 && (d.lit.includes(T5) || d.live.includes(RG5));
      if ((d.lit.includes(T4) || d.live.includes(NPM) || (click && t5) || t5off) && bad.length < 3) bad.push(`at ${t + 25} ms${clicked !== null ? ` (clicked at ${clicked})` : ""}${doneAt !== null ? ` (the round done at ${doneAt})` : ""}: lit ${JSON.stringify(d.lit)}, live ${JSON.stringify(d.live)} (its list ${JSON.stringify(lm.macTerms)}; comet-core records ${JSON.stringify(w.core.tracks)})`);
      if (doneAt !== null && t > doneAt + 1000) break;
    }
    if (ex) w.core.exec = ex;
    delete w.core.sleep.track;
    assert(frames > 100 && doneAt !== null && JSON.stringify(w.core.tracks) === JSON.stringify(how === "a" ? [T5] : []), `(25${how}: the round ran again (T4 off${how === "a" ? ", T5 recorded" : how === "e" ? ", T5 stopped" : ""}): ${JSON.stringify({ frames, doneAt, tracks: w.core.tracks })})`);
    assert(!bad.length, `25${how}: Init's next view waiting after a failed round, ${how === "a" ? "serve back, T5's row clicked: from the click's answer only T5 lit (rg at work once a picture shows)" : how === "e" ? "serve back, T5's row clicked, then clicked again (its ✕): T5 lit between, unlit from the stop's answer" : "its own list after the failed round"}, T4 (which the round turns off) never lit nor npm at work, through the round's retry and after (${bad.join("; ")})`);
    noErrors(w);
  }
  pass("25: in the wait after a failed round, a click's answer and the view's own list light only what was clicked and what the view drew already, never a terminal the round then turns off");
}

// ---- 26. (FIX-2Cr, item 7; REV-FIX-2Cq's issue 5, its probe A5) a layout come to Init live draws nothing from comet.mac's list -----
// (macStart starts the layout back on its kept view of Init from comet.mac's list when no round is to run, but not a layout come
// to Init live, whose record the loop seeded from that list (macSeeded): RAM's Clear of the mark on Init turns Init's terminals
// off (its initForget) and leaves comet.mac's list as it was, so the layout opened on Init marked again would light T4's dot from
// that stale list for a call (the review's probe A5, with the guard planted). The layout on Init recording T4, ← RAM, RAM's Clear on
// Init, Init marked again on RAM, the layout shown, every comet-core call 15 ms: each frame judged every 5 ms from its first: T4
// never lit, npm never at work; comet-core records nothing. A guard: it passes on ececf260 and fails without the guard.)
if (on(26)) {
  const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
  w.h.terminals = RECS;
  w.core.tracks.push(T4);
  let views = [w.root];
  const all = draws(w, () => views);
  await all(10); await all(10);
  for (let t = 0; t < 500; t += 50) { did(w, T4); await all(50); }
  assert(drawn(w.root).live.includes(NPM), `(26: the layout on Init draws T4's npm at work: ${JSON.stringify(drawn(w.root))})`);
  await S.closeCopy(w.root);
  views = [];
  await all(100);
  // (RAM's Clear on Init (its main.js cometMark: close --space mac, the mark cleared; comet.js initForget turns T4 off), comet.mac
  // as it was; then RAM marks Init again: open --space mac, then the mark.)
  w.core.open.delete(MACID);
  S.setShared("comet.mark", null);
  w.core.tracks.length = 0;
  await all(200);
  w.core.open.set(MACID, H().clock);
  S.setShared("comet.mark", { space: MACID, at: Date.now() });
  await all(200);
  assert((w.h.shared.get("comet.mac")?.terms ?? []).includes(T4) && !w.core.tracks.length, `(26: comet.mac still lists T4, comet-core records nothing: ${JSON.stringify({ mac: w.h.shared.get("comet.mac"), tracks: w.core.tracks })})`);
  for (const k of ["track", "open", "next", "always", "close"]) w.core.sleep[k] = 15;
  const L2 = S.open(w.mod.main.default, {}), lm = L2.monitor;
  views = [L2];
  const bad = [];
  let frames = 0, rows = 0;
  for (let t = 0; t < 400; t += 5) {
    did(w, T4);
    await all(5);
    if (lm.space?.id !== MACID) continue;
    frames++;
    const d = drawn(L2);
    rows = Math.max(rows, d.rows);
    if ((d.lit.includes(T4) || d.live.includes(NPM)) && bad.length < 3) bad.push(`at ${t + 5} ms${lm.pic ? "" : ", no picture yet"}: lit ${JSON.stringify(d.lit)}, live ${JSON.stringify(d.live)} (its list ${JSON.stringify(lm.macTerms)})`);
  }
  for (const k of ["track", "open", "next", "always", "close"]) delete w.core.sleep[k];
  assert(frames > 40 && rows > 0, `(26: the layout drew Init: ${frames} frames, its running commands drawn)`);
  assert(!bad.length && !w.core.tracks.length, `26: the layout opened on Init marked again after RAM's Clear on Init (comet.mac's list stale): T4 never lit, npm never at work (${bad.join("; ") || "ok"})`);
  noErrors(w);
  pass("26: a layout come to Init live, with no round to run, draws nothing from comet.mac's list (its record seeded from it): after RAM's Clear on Init and a new mark, no frame lights a terminal comet-core no longer records");
}

// ---- 27. (FIX-2Cx, item 1; REV-FIX-2Cr's issue 1, its probes 92 and 96) a late failed answer takes back no on that recorded ----
// (Two ons of one terminal at once (a second click on a row whose dot hasn't lit yet: macPick tests the view's list, which only
// an answer changes), the first answered last and garbled: by its own ask's notes (nothing named the terminal before it) its
// take-back removed what the second on had recorded from comet.mac's list, the round's KEEP and the layout's record, so the
// terminal, recorded in comet-core, went dark by itself. Now ons whose answers overlap are one run (nav.js macOnAsked): a failure
// takes the terminal back only as the run's last answer, by what was named before the run's first ask, and not at all once one
// of the run's ons recorded it. (a) Probe 92: Init's next view waiting after a failed round (25a's scene, serve back), T5's row
// clicked twice 50 ms apart, the first on answered garbled 200 ms late, the second at once: from the second answer, through the
// round's retry and 1 s after, T5 lit (or rg at work) in every frame, T4 never, and the hint never says it couldn't record rg;
// comet-core records T5. (b) Probe 96: no round, the layout on Init recording T4, make's row clicked twice the same way: the hint
// says Init records make, not that it couldn't; ← RAM, P docked on Init, Herdr closes P: the layout back draws make at work
// (npm too); comet-core records T4 and T9. a and b fail on 48da115e. Guards of the run's rules: (c) b's double click with both
// ons garbled, ← RAM and back with no round, every comet-core call 15 ms, each frame judged every 5 ms from its first: make never
// lit and comet.mac lists no T9 (fails on the review's three lines alone, which left T9 named by all three); (d) a's scene with
// the second on answered garbled at once and the first recorded 200 ms late: T5 lit from the first's answer, through the
// round's retry and after (a failure taking it back while another on of its run was unanswered left the round to turn T5 off).)
if (on(27)) {
  const NAMES = { [T5]: "&5 rg", [T9]: "&9 make" };
  // (The first on of T answered MS late, garbled or (RECORD) as comet-core answers it then; (BOTH) every later on garbled at once.)
  const late = (w, t, ms, { record = false, both = false } = {}) => {
    const ex = w.core.exec.bind(w.core);
    let n = 0;
    w.core.exec = (args, opts, rec) => {
      if (args.join(" ") !== `track --space mac --terminal ${t} on`) return ex(args, opts, rec);
      if (++n === 1) {
        w.core.calls.push(args);
        const a = record ? w.core.answer(args, opts, rec) : { code: 0, stdout: "not json\n", stderr: "" };
        return new Promise(r => H().timers.push({ at: H().clock + ms, sleep: true, view: null, copy: null, fn: () => r(a) }));
      }
      if (both || record) { w.core.calls.push(args); return Promise.resolve({ code: 0, stdout: "not json\n", stderr: "" }); }
      return ex(args, opts, rec);
    };
    return { sent: () => n, undo: () => { w.core.exec = ex; } };
  };
  for (const how of (process.env.FIX2CH_27 ?? "a,b,c,d").split(",")) {
    if (how === "a" || how === "d") {
      // (25a's scene: P on Init recording T4, ← RAM, serve down as Herdr closes P (its off of T4 lost), Init marked on RAM, the
      // layout shown: Init's next view, its round failed; serve back.)
      const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
        shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
      w.h.terminals = RECS;
      w.core.tracks.push(T4);
      const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
      let views = [w.root, P];
      const all = draws(w, () => views);
      await all(10); await all(10);
      for (let t = 0; t < 500; t += 50) { work(w); await all(50); }
      await S.closeCopy(w.root);
      w.core.mode = "no_engine";
      S.run("pane.close", { pane: "p50" });
      views = [];
      for (let t = 0; t < 1500; t += 50) await all(50);
      S.setShared("comet.mark", { space: MACID, at: Date.now() });
      const L2 = S.open(w.mod.main.default, {}), lm = L2.monitor;
      w.root = L2;
      views = [L2];
      for (let t = 0; t < 300; t += 25) { work(w); await all(25); }
      w.core.mode = "ok";
      const f0 = w.h.shared.get("comet.mac")?.forget;
      assert(lm.space?.id === MACID && lm.nav.macOwe === true && f0 && f0.done !== true, `(27${how}: Init's next view waiting after its failed round: ${JSON.stringify({ space: lm.space?.id, owe: lm.nav.macOwe, mac: w.h.shared.get("comet.mac") })})`);
      const L = late(w, T5, 200, { record: how === "d" });
      S.call(L2, "event", cx => lm.refresh({ insp: true }, cx)); await all(10);
      await w.click(`insp-mac:${T5}`);
      await all(50);
      await w.click(`insp-mac:${T5}`);
      assert(L.sent() === 2, `(27${how}: two ons of T5 sent: ${L.sent()})`);
      const bad = [];
      let frames = 0, doneAt = null, litFrom = null;
      // ((a) Judged from the second's answer; (d) from the first's, 200 ms on.)
      const from = how === "a" ? 25 : 200;
      for (let t = 0; t < 9000; t += 25) {
        work(w);
        await all(25);
        if (lm.space?.id !== MACID) continue;
        frames++;
        if (doneAt === null && w.h.shared.get("comet.mac")?.forget?.done === true) doneAt = t;
        const d = drawn(L2), lit5 = d.lit.includes(T5) || d.live.includes(RG5), hint = text(byIdIn(L2, "hint-text"));
        if (lit5 && litFrom === null) litFrom = t;
        if ((d.lit.includes(T4) || d.live.includes(NPM) || (t >= from && !lit5) || (how === "a" && hint.includes("couldn't record"))) && bad.length < 3) bad.push(`at ${t + 25} ms after the second click${doneAt !== null ? ` (the round done at ${doneAt})` : ""}: lit ${JSON.stringify(d.lit)}, live ${JSON.stringify(d.live)}, hint ${JSON.stringify(hint.slice(0, 60))} (its list ${JSON.stringify(lm.macTerms)}; comet-core records ${JSON.stringify(w.core.tracks)})`);
        if (doneAt !== null && t > doneAt + 1000) break;
      }
      L.undo();
      assert(frames > 100 && doneAt !== null, `(27${how}: the round ran again: ${JSON.stringify({ frames, doneAt, tracks: w.core.tracks })})`);
      assert(!bad.length && JSON.stringify(w.core.tracks) === JSON.stringify([T5]), `27${how}: Init's next view waiting after a failed round, T5's row clicked twice, ${how === "a" ? "the first on answered garbled after the second recorded it" : "the second on answered garbled at once, the first recorded 200 ms later"}: T5 lit ${how === "a" ? "from the second's answer" : "from the first's answer"} through the round's retry and after (lit from ${litFrom} ms), T4 never${how === "a" ? ", no frame says it couldn't record rg" : ""}; comet-core records T5 (${bad.join("; ") || JSON.stringify(w.core.tracks)})`);
      noErrors(w);
      continue;
    }
    // ((b, c) Probe 96's scene: the layout on Init recording T4, no round; make's row clicked twice 50 ms apart, the first on
    // answered garbled 200 ms late, the second at once ((c) garbled too).)
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    let views = [w.root];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 300; t += 50) { did(w, T4); await all(50); }
    const m = w.monitor(), L = late(w, T9, 200, { both: how === "c" });
    S.call(w.root, "event", cx => m.macPick({ terminal: T9, label: NAMES[T9] }, cx)); await all();
    await all(50);
    S.call(w.root, "event", cx => m.macPick({ terminal: T9, label: NAMES[T9] }, cx)); await all();
    assert(L.sent() === 2, `(27${how}: two ons of T9 sent: ${L.sent()})`);
    const said = [];
    for (let t = 0; t < 400; t += 50) {
      did(w, T4); did(w, T9); await all(50);
      const h = text(byIdIn(w.root, "hint-text")), d = drawn(w.root);
      if (h.includes(NAMES[T9])) said.push(`${d.live.includes(MAKE) ? "make at work" : "make ended"}: ${h.slice(0, 50)}`);
    }
    L.undo();
    const mac0 = w.h.shared.get("comet.mac");
    if (how === "b") {
      const last = said.at(-1) ?? "";
      assert(said.length && !said.some(s => s.includes("couldn't record")) && last.includes(`records ${NAMES[T9]} now`) && drawn(w.root).live.includes(MAKE), `(27b: in the layout after both answers, make at work and the hint says Init records it, never that it couldn't: ${JSON.stringify({ said: [...new Set(said)], d: drawn(w.root), mac: mac0 })})`);
    } else assert(!(mac0?.terms ?? []).includes(T9) && !(mac0?.layout?.terms ?? []).includes(T9) && !w.core.tracks.includes(T9), `(27c: both ons failed: comet.mac and the layout's record name no T9, comet-core doesn't record it: ${JSON.stringify({ mac: mac0, tracks: w.core.tracks })})`);
    // (← RAM; (b) P docked on Init, Herdr closes P (R6), then the layout back; (c) the layout back with no round, every call 15 ms.)
    await S.closeCopy(w.root); views = []; await all(100);
    if (how === "b") {
      H().panes = [...PANES];
      S.setShared("comet.panes", { tok1: { pane: "p50", beside: "p1", point: MACID, at: Date.now() } });
      const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
      views = [P];
      for (let t = 0; t < 500; t += 50) { did(w, T4); did(w, T9); await all(50); }
      S.run("pane.close", { pane: "p50" });
      views = [];
      for (let t = 0; t < 1000; t += 50) { did(w, T4); did(w, T9); await all(50); }
      assert(JSON.stringify([...w.core.tracks].sort()) === JSON.stringify([T4, T9]), `(27b: P's end turned nothing off: comet-core records ${JSON.stringify(w.core.tracks)}; comet.mac ${JSON.stringify(w.h.shared.get("comet.mac"))})`);
      const L2 = S.open(w.mod.main.default, {});
      views = [L2];
      let at = null;
      for (let t = 0; t < 1000; t += 50) { did(w, T4); did(w, T9); await all(50); const d = drawn(L2); if (at === null && L2.monitor.pic && d.live.includes(MAKE) && d.live.includes(NPM)) at = t; }
      const d = drawn(L2);
      assert(at !== null && d.live.includes(MAKE) && d.live.includes(NPM) && JSON.stringify([...w.core.tracks].sort()) === JSON.stringify([T4, T9]), `27b: the layout on Init recording T4, make's row clicked twice, the first on answered garbled after the second recorded it; ← RAM, P on Init closed by Herdr: the layout back draws make at work (and npm) from ${at} ms, comet-core records T4 and T9 (${JSON.stringify({ d, tracks: w.core.tracks })})`);
      noErrors(w);
      continue;
    }
    for (const k of ["track", "open", "next", "always", "close"]) w.core.sleep[k] = 15;
    const L2 = S.open(w.mod.main.default, {}), lm = L2.monitor;
    views = [L2];
    const bad = [];
    let frames = 0;
    for (let t = 0; t < 400; t += 5) {
      did(w, T4);
      await all(5);
      if (lm.space?.id !== MACID) continue;
      const d = drawn(L2);
      if (!d.rows && !lm.pic) continue;
      frames++;
      if ((d.lit.includes(T9) || d.live.includes(MAKE)) && bad.length < 3) bad.push(`at ${t + 5} ms${lm.pic ? "" : ", no picture yet"}: lit ${JSON.stringify(d.lit)}, live ${JSON.stringify(d.live)} (its list ${JSON.stringify(lm.macTerms)}; comet.mac ${JSON.stringify(w.h.shared.get("comet.mac")?.terms)})`);
    }
    for (const k of ["track", "open", "next", "always", "close"]) delete w.core.sleep[k];
    assert(frames > 20 && !bad.length, `27c: the layout's double click on make, both ons garbled, ← RAM and back with no round: make never lit nor at work in ${frames} frames (${bad.join("; ") || "ok"})`);
    noErrors(w);
  }
  pass("27: two ons of one terminal at once, the first answered last with a failure, take back nothing the second recorded: the dot stays lit through Init's round and a pane's end, the hint says it records; both failing, nothing of it is left lit; a failure first and a later record lights it for good");
}

// ---- 28. (FIX-2Cx, item 2; REV-FIX-2Cr's issue 4, its probe 93) an answer made before a round's offs lights nothing they turned off --
// (comet-core can hand an answer back behind later ones. One made before Init's round turned terminals off and handed back after
// the round was taken whole (no round to run at the answer), so a click's answer, a stop's and the view's own list each took the
// list as it was, and the first two stamped comet.mac as the view's own, so it never asked again: npm's dot stayed lit while
// comet-core recorded only rg. Now a view's ask notes Init's round as it's sent (nav.js macAskNote); the answer to one asked while
// a round was to run, or answered after a round marked since, is stale (macStale): only the ask's own change is taken from it and
// Init's list is asked again (main.js macTrack, macStop, macAsk). Nothing at work, so the running commands' list is drawn under
// the empty Inspector (the review's probe 93 with nothing at work); the held answer is handed back 500 ms after the round is done
// (its list and the views' asks after it answered); from then comet-core's track calls take 15 ms and each frame is judged every
// 5 ms for 1 s (every 25 ms before). (a) Probe 93: Init's next view waiting after a failed round (25a's scene, serve back), T5's
// row clicked, its on made at once (T4 still recorded); (b) the stop's: T5's row clicked, then again 350 ms on (its ✕), the off
// made at once; (c) macAsk's: serve back before he shows it and Init's list answered garbled twice (25b's scene), the view's own
// list made at once; (d) no round at the ask: the layout and P on Init recording T4, T9 recorded by another client (no view told),
// T5's row clicked on the layout, its on made at once, then Herdr closes P: the round marked, run by the layout 1 s on, turns T9
// off. In every frame of the view no terminal comet-core no longer records is lit nor its program at work (T4 and npm in a-c, T9
// and make in d), in (a) T5 lit from the answer on, and at the end the view's list is what comet-core records; Init's list is
// asked again after the answer (the briefing's "rather than trust the answer"). Each fails on 48da115e by what's drawn.)
if (on(28)) {
  // (The first call ARGS0 asks: comet-core answers it at once (its change made then); the answer is handed back at release().)
  const hold = (w, args0) => {
    const ex = w.core.exec.bind(w.core);
    let sent = null, give = null;
    w.core.exec = (args, opts, rec) => {
      if (sent !== null || args.join(" ") !== args0) return ex(args, opts, rec);
      sent = H().clock;
      w.core.calls.push(args);
      const a = w.core.answer(args, opts, rec);
      return new Promise(r => { give = () => r(a); });
    };
    return { sent: () => sent, release: () => { const g = give; give = null; g?.(); return Boolean(g); }, undo: () => { w.core.exec = ex; } };
  };
  const sorted = x => JSON.stringify([...(x ?? [])].sort());
  for (const how of (process.env.FIX2CH_28 ?? "a,b,c,d").split(",")) {
    const nxt = how !== "d";
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: nxt ? RIFT : MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    let views = [w.root, P];
    const all = draws(w, () => views);
    await all(10); await all(10);
    for (let t = 0; t < 500; t += 50) await all(50);
    let L = w.root, lm = w.monitor(), Hd = null, garbler = null;
    const gone = nxt ? T4 : T9;
    if (nxt) {
      // (← RAM; serve down as Herdr closes P: its off of T4 lost, Init's round to run.)
      await S.closeCopy(w.root);
      w.core.mode = "no_engine";
      S.run("pane.close", { pane: "p50" });
      views = [];
      for (let t = 0; t < 1500; t += 50) await all(50);
      if (how === "c") {
        // ((c) Serve back before he shows comet, Init's list garbled twice (the loop's round, then the round its own list's ask
        // runs), so that ask goes on to its own list: the one held.)
        w.core.mode = "ok";
        Hd = hold(w, "track --space mac");
        const ex = w.core.exec.bind(w.core);
        let garble = 2;
        w.core.exec = (args, opts, rec) => garble > 0 && args.join(" ") === "track --space mac" ? (garble--, w.core.calls.push(args), Promise.resolve({ code: 0, stdout: "not json\n", stderr: "" })) : ex(args, opts, rec);
        garbler = () => { w.core.exec = ex; };
      }
      // (He marks Init on RAM and shows comet's layout: Init's next view.)
      S.setShared("comet.mark", { space: MACID, at: Date.now() });
      L = S.open(w.mod.main.default, {}); lm = L.monitor;
      w.root = L;
      views = [L];
      for (let t = 0; t < 300; t += 25) await all(25);
      w.core.mode = "ok";
      const f0 = w.h.shared.get("comet.mac")?.forget;
      assert(lm.space?.id === MACID && f0 && f0.done !== true && w.core.tracks.includes(T4), `(28${how}: Init's next view, its round failed and still to run, T4 still recorded: ${JSON.stringify({ space: lm.space?.id, mac: w.h.shared.get("comet.mac"), tracks: w.core.tracks })})`);
      if (how !== "c") {
        S.call(L, "event", cx => lm.refresh({ insp: true }, cx)); await all(10);
        if (how === "a") Hd = hold(w, `track --space mac --terminal ${T5} on`);
        await w.click(`insp-mac:${T5}`);
        if (how === "b") {
          for (let t = 0; t < 350; t += 25) await all(25);
          assert((lm.macTerms ?? []).includes(T5) && drawn(L).lit.includes(T5), `(28b: T5 lit from its on's answer: ${JSON.stringify({ list: lm.macTerms, d: drawn(L) })})`);
          Hd = hold(w, `track --space mac --terminal ${T5} off`);
          await w.click(`insp-mac:${T5}`);
        }
      }
    } else {
      // ((d) T9 recorded by another client: no view told, the layout's list doesn't name it.)
      w.core.tracks.push(T9);
      for (let t = 0; t < 300; t += 50) await all(50);
      const mac = w.h.shared.get("comet.mac");
      assert(!(lm.macTerms ?? []).includes(T9) && (lm.macTerms ?? []).includes(T4) && !(mac?.forget && mac.forget.done !== true), `(28d: the layout on Init records T4, its list doesn't name T9, no round to run: ${JSON.stringify({ list: lm.macTerms, mac })})`);
      Hd = hold(w, `track --space mac --terminal ${T5} on`);
      S.call(w.root, "event", cx => lm.macPick({ terminal: T5, label: "&5 rg" }, cx)); await all();
      // (Herdr closes P: the round marked, the layout to run it.)
      S.run("pane.close", { pane: "p50" });
      views = [L];
    }
    const bad = [];
    let doneAt = null, gave = null, frames = 0, t = 0, calls0 = null;
    const judge = () => {
      if (lm.space?.id !== MACID) return;
      frames++;
      const d = drawn(L), lit5 = d.lit.includes(T5) || d.live.includes(RG5);
      if ((d.lit.includes(gone) || d.live.includes(WORK[gone][0]) || (how === "a" && gave !== null && !lit5)) && bad.length < 3) bad.push(`at ${t} ms${doneAt !== null ? ` (the round done at ${doneAt})` : ""}${gave !== null ? ` (the answer handed back at ${gave})` : ""}: lit ${JSON.stringify(d.lit)}, live ${JSON.stringify(d.live)} (its list ${JSON.stringify(lm.macTerms)}; comet-core records ${JSON.stringify(w.core.tracks)})`);
    };
    for (; t < 9000 && gave === null; t += 25) {
      await all(25);
      if (doneAt === null && w.h.shared.get("comet.mac")?.forget?.done === true) doneAt = t;
      judge();
      if (doneAt !== null && t >= doneAt + 500 && Hd?.sent() != null) {
        w.core.sleep.track = 15;
        if (Hd.release()) { gave = t; calls0 = w.core.calls.length; }
      }
    }
    for (const end = t + 1000; t < end; t += 5) { await all(5); judge(); }
    delete w.core.sleep.track;
    garbler?.(); Hd?.undo();
    assert(frames > 100 && doneAt !== null && gave !== null, `(28${how}: the round ran, then the held answer was handed back: ${JSON.stringify({ frames, doneAt, gave, sent: Hd?.sent(), tracks: w.core.tracks })})`);
    const want = { a: [T5], b: [], c: [], d: [T4, T5] }[how];
    const again = w.core.calls.slice(calls0).filter(c => c.join(" ") === "track --space mac").length;
    assert(!bad.length && sorted(w.core.tracks) === sorted(want) && sorted(lm.macTerms) === sorted(want), `28${how}: ${{ a: "Init's next view waiting after a failed round, T5's row clicked, its on answered before the round's offs", b: "Init's next view waiting after a failed round, T5's row clicked twice, its off answered before the round's offs", c: "Init's next view after two garbled rounds, its own list answered before the round's offs", d: "the layout on Init, T5's row clicked, its on answered before the round P's end marked turned T9 off" }[how]} and handed back after the round: ${gone === T4 ? "T4 (npm)" : "T9 (make)"} never lit nor at work${how === "a" ? ", T5 lit from the answer on" : ""}, and its list as comet-core records (${bad.join("; ") || JSON.stringify({ list: lm.macTerms, tracks: w.core.tracks })})`);
    assert(again >= 1, `(28${how}: Init's list asked again after the answer: ${again} asks in the 1 s after it)`);
    noErrors(w);
  }
  pass("28: an answer of comet-core's made before Init's round turned terminals off and handed back after it (a click's, a stop's, the view's own list; with a round to run at the ask, or one marked since) lights none of them: only its own change taken, Init's list asked again");
}

// ---- 29. (FIX-2Cx, item 6; REV-FIX-2Cr's issue 3, its probe 95) a drop whose copy ends while it waits on the view's round leaves nothing --
// (A HEAP row let go on Init's view while that view runs Init's round waits for the round before its on is sent (main.js macTrack:
// FIX-2Ch's "then records what it's asked to"), but it wrote comet.mac's list, the round's KEEP and the layout's record at the drop:
// with ← RAM before the round ended, the on was never sent, and the next round's end wrote its KEEP into comet.mac's list, so the
// layout back lit a terminal comet-core was never asked to record, and comet.mac went on naming it. Now they're written as the on
// is sent, after the wait. R6 on Init (the layout recording T4, ← RAM, T5 let go on P, Herdr closes P: a round to run); the layout
// back runs the round, its list 300 ms slow; T9 let go on its Inspector during it; ← RAM 50 ms on; the layout back again 1 s on,
// every comet-core call 15 ms, each frame judged every 5 ms for 600 ms: T9 never lit, comet.mac never names T9 (its list, KEEP or
// the layout's record), its on never sent, comet-core never records it. Fails on 48da115e (T9 lit; comet.mac lists it). The
// narrow window (an on sent, its answer lost with its copy: the review's probe 94) is what's left: fix2cx-report.md.)
if (on(29)) {
  const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
    shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
  w.h.terminals = RECS;
  w.core.tracks.push(T4);
  const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
  let views = [w.root, P];
  const all = draws(w, () => views);
  await all(10); await all(10);
  for (let t = 0; t < 500; t += 50) { did(w, T4); await all(50); }
  await S.closeCopy(w.root); views = [P]; await all(100);
  S.call(P, "event", cx => P.monitor.macTrack({ terminal: T5, label: "&5 rg", space: null, at: Date.now() }, cx));
  await all(); await all(20);
  for (let t = 0; t < 300; t += 50) { did(w, T4); did(w, T5); await all(50); }
  S.run("pane.close", { pane: "p50" });
  views = [];
  for (let t = 0; t < 200; t += 50) await all(50);
  const f0 = w.h.shared.get("comet.mac")?.forget;
  assert(f0 && f0.done !== true, `(29: P's end left Init's round to run: ${JSON.stringify(w.h.shared.get("comet.mac"))})`);
  w.core.sleep.track = 300;
  const L2 = S.open(w.mod.main.default, {}), lm = L2.monitor;
  views = [L2];
  await all(); await all(20);
  assert(lm.macGate?.live, `(29: the layout back runs Init's round: ${JSON.stringify({ gate: lm.macGate ?? null })})`);
  S.call(L2, "event", cx => lm.macTrack({ terminal: T9, label: "&9 make", space: null, at: Date.now() }, cx));
  await all(); await all(50);
  const named = () => { const m = w.h.shared.get("comet.mac"); return [...(m?.terms ?? []), ...(m?.forget?.keep ?? []), ...(m?.layout?.terms ?? [])].includes(T9); };
  const atDrop = named();
  await S.closeCopy(L2); views = [];
  for (let t = 0; t < 1000; t += 50) { did(w, T4); await all(50); }
  delete w.core.sleep.track;
  const sent9 = () => w.core.calls.some(c => c.join(" ") === `track --space mac --terminal ${T9} on`);
  const after = { named: named(), sent: sent9(), mac: w.h.shared.get("comet.mac") };
  for (const k of ["track", "open", "next", "always", "close"]) w.core.sleep[k] = 15;
  const L3 = S.open(w.mod.main.default, {}), l3 = L3.monitor;
  views = [L3];
  const bad = [];
  let frames = 0;
  for (let t = 0; t < 600; t += 5) {
    did(w, T4);
    await all(5);
    if (l3.space?.id !== MACID) continue;
    const d = drawn(L3);
    if (!d.rows && !l3.pic) continue;
    frames++;
    if ((d.lit.includes(T9) || d.live.includes(MAKE)) && bad.length < 3) bad.push(`at ${t + 5} ms${l3.pic ? "" : ", no picture yet"}: lit ${JSON.stringify(d.lit)} (its list ${JSON.stringify(l3.macTerms)}; comet.mac ${JSON.stringify(w.h.shared.get("comet.mac")?.terms)})`);
  }
  for (const k of ["track", "open", "next", "always", "close"]) delete w.core.sleep[k];
  assert(frames > 20 && !bad.length && !atDrop && !after.named && !named() && !after.sent && !sent9() && !w.core.tracks.includes(T9), `29: T9 let go on the layout's view of Init while it ran Init's round, ← RAM before the round ended (the on never sent), the layout back: T9 never lit in ${frames} frames, comet.mac never names it (at the drop ${atDrop}, after the round ${after.named}, at the end ${named()}), its on never sent (${after.sent || sent9()}), comet-core never records it (${bad.join("; ") || JSON.stringify({ mac: after.mac, tracks: w.core.tracks })})`);
  noErrors(w);
  pass("29: a drop on Init waiting on the view's own round whose copy ends before its on is sent leaves comet.mac, the round's KEEP and the layout's record as they were: the layout back never lights it");
}

// ---- 30. (FIX-2Cx, item 6) a terminal asked on during a round by a view with no round running stays listed through its answer --
// (FIX-2Cj's 12 asserted, for a drop on Init's next view P during its round, that comet.mac as P's round leaves it (P's answer
// taken) still lists the terminal, asked on since the view's end, answered or not, so a view ending before its answer asks it off
// (FXJ-4, P's macAsk writing comet.mac from the round's KNOWN, dropped it). Since item 6 such a drop is asked on only once P's round
// has ended (12); a terminal asked on during a round comes from a view with no round of its own running: here the layout on Init,
// its round ended before P's. The layout recording T4; Herdr closes W on Init and P is docked there at once (both run rounds);
// every track call 150 ms, T5's on 300 ms more, P's pin 300 ms. Once the layout's round has ended and while P's runs, a click on
// T5's row (never recorded) in the layout's list asks it on, and ← RAM at once (its answer lost with the copy; comet-core records
// T5 all the same); P's round ends before that on lands: comet.mac as it leaves it lists T5; the layout back once T5 is recorded:
// every frame lights T5 (and T4), from its first (nav.js macStart: comet.mac's list, no round to run); comet-core records both.
// (← RAM comes before P's round's end so that no view's own list, asked at that round's stamp and answered before T5's on lands,
// writes comet.mac without it: that loss of an on asked and not answered is the narrow window left for round 19, the review's
// probe 94's kin: fix2cx-report.md.))
if (on(30)) {
  const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
    shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
  w.h.terminals = RECS;
  w.core.tracks.push(T4);
  const W = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
  let views = [w.root, W];
  const all = draws(w, () => views);
  await all(10); await all(10);
  S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
  await all(10); await all(50);
  const d0 = drawn(w.root);
  assert(m.space?.id === MACID && d0.rows >= 3 && d0.lit.includes(T4) && !d0.lit.includes(T5), `(30: the layout on Init lists the running commands, T4 lit: ${JSON.stringify(d0)})`);
  w.core.sleep.track = 150; w.core.sleep.always = 300;
  const ex = w.core.exec.bind(w.core);
  let askedAt = null;
  w.core.exec = (args, opts, rec) => args.join(" ") === `track --space mac --terminal ${T5} on` ? (askedAt ??= H().clock - t0, new Promise(r => H().timers.push({ at: H().clock + 300, sleep: true, view: null, copy: null, fn: () => r(ex(args, opts, rec)) }))) : ex(args, opts, rec);
  const t0 = H().clock;
  S.run("pane.close", { pane: "p50" });
  await all();
  assert(H().dead.has(W), "(30: the pane W closed)");
  H().panes = [...PANES.filter(p => p.pane !== "p50"), { ...PANE, pane: "p60" }];
  S.setShared("comet.panes", { tok2: { pane: "p60", beside: "p1", point: MACID, at: Date.now() } });
  const P = S.open(w.mod.main.default, { dock: "tok2" }, "p60"), pm = P.monitor;
  views = [w.root, P];
  await all(10);
  // (Once the layout's round has ended, while P's runs: the click on T5's row.)
  for (let t = 0; t < 1000 && !(m.macGate && !m.macGate.live && pm.macGate?.live); t += 10) await all(10);
  assert(m.macGate && !m.macGate.live && pm.macGate?.live, `(30: the layout's round ended while P's runs: ${JSON.stringify({ layout: m.macGate?.live ?? null, P: pm.macGate?.live ?? null, at: H().clock - t0 })})`);
  const macAtEnd = pm.macGate.p.then(() => w.h.shared.get("comet.mac") ?? null);
  await w.click(`insp-mac:${T5}`);
  await all();
  const asked = askedAt !== null && pm.macGate?.live;
  // (← RAM before the answer: the layout's copy ends at the switch, its answer lost with it; comet-core records T5 all the same.)
  await S.closeCopy(w.root); views = [P];
  for (let t = 0; t < 1000 && pm.macGate?.live; t += 10) await all(10);
  const mac = await macAtEnd, early = w.core.tracks.includes(T5);
  assert(!pm.macGate?.live && !early, `(30: P's round ended before T5's on landed: ${JSON.stringify({ P: pm.macGate?.live ?? null, tracks: w.core.tracks, at: H().clock - t0 })})`);
  for (let t = 0; t < 1000 && !w.core.tracks.includes(T5); t += 10) await all(10);
  assert(w.core.tracks.includes(T5), `(30: comet-core records T5: ${JSON.stringify(w.core.tracks)})`);
  await all(50);
  const L2 = S.open(w.mod.main.default, {}), l2 = L2.monitor;
  views = [L2, P];
  const bad = [];
  let frames = 0;
  for (let t = 0; t < 600; t += 5) {
    await all(5);
    if (l2.space?.id !== MACID) continue;
    const d = drawn(L2);
    if (!d.rows) continue;
    frames++;
    if (!(d.lit.includes(T5) && d.lit.includes(T4)) && bad.length < 3) bad.push(`at ${t + 5} ms${l2.pic ? "" : ", no picture yet"}: lit ${JSON.stringify(d.lit)} (its list ${JSON.stringify(l2.macTerms)}; comet.mac ${JSON.stringify(w.h.shared.get("comet.mac")?.terms)}; comet-core ${JSON.stringify(w.core.tracks)})`);
  }
  for (const k of ["track", "always"]) delete w.core.sleep[k];
  w.core.exec = ex;
  assert(frames > 20 && !bad.length && [T4, T5].every(t => w.core.tracks.includes(t)), `30: the layout back after ← RAM, T5 recorded though its answer was lost with the copy: every frame lights T5 and T4 from its first (${bad.join("; ") || `${frames} frames`})`);
  assert(asked && (mac?.terms ?? []).includes(T5) && mac?.forget?.done === true, `30: T5 asked on by the layout during P's round (at ${askedAt} ms); comet.mac as P's round leaves it (P's answer taken) still lists T5, asked on since the view's end and not answered yet, so a view ending before its answer asks it off (${JSON.stringify(mac)})`);
  noErrors(w);
  pass("30: a terminal asked on during Init's round by a view with no round of its own running (the layout, its round done) stays listed in comet.mac through the round's answer; the layout back after ← RAM lights it from its first frame");
}

// ---- 31. (FIX-2Cx3, item 2; REV-FIX-2Cx's issue 2, its probe 97) two rounds of one mark: an answer from between them lights nothing --
// (Item 2's stale rule (nav.js macStale) was keyed on the mark: an answer was stale when a round was to run at its ask or a mark came
// since. When two views of Init each run the round for one mark, the first round's end marks it done, and an answer asked then and
// handed back after the second round's end looked fresh: it lit what the second round turned off, for good. A serial of the rounds'
// ends (forgetDone), noted at the ask, now makes it stale. W docked on Init beside the layout, T4 recorded; Herdr closes W and P is
// docked on Init at once: the layout and P each run the round. (ask) P's pin at once, the layout's list 300 ms late: P's round ends
// first; at its stamp the layout asks its own list (its round still running), made at once with T9 recorded by another client just
// before, and handed back after the layout's round (its off of T9 landed) has ended. (click) P's pin 200 ms: the layout's round ends
// first; the layout's click on T5's row then, its on made at once (T9 recorded by another client just before), handed back after P's
// round (its off of T9) has ended. Every 10 ms frame for 1.5 s after the release judged: the layout never lights T9 while comet-core
// doesn't record it; at the end the layout's list, comet.mac's list and the layout's record name no T9. Both fail on 654b4c65 (T9 lit
// in 150 of 150 frames).)
if (on(31)) {
  for (const how of (process.env.FIX2CH_31 ?? "ask,click").split(",")) {
    const P2 = { ...PANE, pane: "p60" };
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const W = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    let views = [w.root, W];
    const all = draws(w, () => views);
    await all(10); await all(10);
    S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
    await all(10); await all(50);
    const d0 = drawn(w.root);
    assert(m.space?.id === MACID && d0.lit.includes(T4) && !d0.lit.includes(T9), `(31${how}: the layout on Init, T4 lit: ${JSON.stringify(d0)})`);
    const ex = w.core.exec.bind(w.core), root = H().viewCopy.get(w.root);
    const later = (ms, args, opts, rec) => new Promise(r => H().timers.push({ at: H().clock + ms, sleep: true, view: null, copy: null, fn: () => r(ex(args, opts, rec)) }));
    const ask = how === "ask";
    w.core.sleep.always = ask ? 50 : 200;
    let slow = ask, give = null, heldArgs = null;
    const isLayout = rec => (rec?.task ?? rec?.view) === root;
    // (The layout's round's list 300 ms late (ask); the first ask of the layout's once a round's end marked the mark done (its own
    // list, or T5's on) answered at once, T9 recorded by another client just before, and handed back only when released.)
    w.core.exec = (args, opts, rec) => {
      const c = args.join(" "), f = w.h.shared.get("comet.mac")?.forget;
      if (slow && c === "track --space mac" && isLayout(rec)) { slow = false; return later(300, args, opts, rec); }
      if (heldArgs === null && f?.done === true && isLayout(rec) && (ask ? c === "track --space mac" : c === `track --space mac --terminal ${T5} on`)) {
        if (!w.core.tracks.includes(T9)) w.core.tracks.push(T9);
        heldArgs = c;
        w.core.calls.push(args);
        const a = w.core.answer(args, opts, rec);
        return new Promise(r => { give = () => r(a); });
      }
      return ex(args, opts, rec);
    };
    S.run("pane.close", { pane: "p50" });
    await all();
    assert(H().dead.has(W), `(31${how}: W closed)`);
    H().panes = [...PANES.filter(p => p.pane !== "p50"), P2];
    S.setShared("comet.panes", { tok2: { pane: "p60", beside: "p1", point: MACID, at: Date.now() } });
    const P = S.open(w.mod.main.default, { dock: "tok2" }, "p60"), pm = P.monitor;
    views = [w.root, P];
    await all(5);
    const first = ask ? pm : m, second = ask ? m : pm;
    for (let t = 0; t < 1000 && !(first.macGate && !first.macGate.live && second.macGate?.live); t += 5) await all(5);
    assert(first.macGate && !first.macGate.live && second.macGate?.live && w.h.shared.get("comet.mac")?.forget?.done === true, `(31${how}: ${ask ? "P's" : "the layout's"} round ended first, the mark done, while the other's runs: ${JSON.stringify({ first: first.macGate?.live ?? null, second: second.macGate?.live ?? null, forget: w.h.shared.get("comet.mac")?.forget })})`);
    if (!ask) { await w.click(`insp-mac:${T5}`); await all(); }
    for (let t = 0; t < 3000 && second.macGate?.live; t += 10) await all(10);
    await all(50);
    assert(!second.macGate?.live && heldArgs !== null && give && !w.core.tracks.includes(T9) && offsOf(w, T9) >= 1, `(31${how}: the second round ended, having turned T9 off, while the layout's ${ask ? "own list" : "click's on"} made between the rounds is held: ${JSON.stringify({ second: second.macGate?.live ?? null, held: heldArgs, tracks: w.core.tracks, offs: offsOf(w, T9) })})`);
    give();
    const bad = [];
    let frames = 0, lit = 0;
    for (let t = 0; t < 1500; t += 10) {
      await all(10);
      const d = drawn(w.root);
      frames++;
      if (d.lit.includes(T9) && !w.core.tracks.includes(T9)) { lit++; if (bad.length < 2) bad.push(`at +${t + 10} ms after the release: T9 lit (comet-core records ${JSON.stringify(w.core.tracks)}; the layout's list ${JSON.stringify(m.macTerms)})`); }
    }
    w.core.exec = ex;
    delete w.core.sleep.always;
    const mac = w.h.shared.get("comet.mac");
    assert(!lit, `31${how}: two rounds of one mark (${ask ? "P's ended first; the layout's own list asked at its end" : "the layout's ended first; its click on T5 then"}), the answer made between them handed back after the second turned T9 off: the layout never lights T9 while comet-core doesn't record it (${lit} of ${frames} frames: ${bad.join("; ") || "none"})`);
    assert(![m.macTerms, mac?.terms, mac?.layout?.terms].some(l => (l ?? []).includes(T9)) && !w.core.tracks.includes(T9), `31${how}: at the end nothing names T9: the layout's list ${JSON.stringify(m.macTerms)}, comet.mac's ${JSON.stringify(mac?.terms)}, the layout's record ${JSON.stringify(mac?.layout?.terms)} (comet-core records ${JSON.stringify(w.core.tracks)})`);
    noErrors(w);
  }
  pass("31: with two rounds of one mark, an answer asked when the first ends and handed back after the second (the layout's own list, or a click's on) lights nothing the second round turned off, and nothing names it after");
}

// ---- 32. (FIX-2Cx3, item 5; REV-FIX-2Cx's Nit 5, its probe 98) a failed on after an on whose copy ended says so and lights nothing --
// (Item 1's run of ons kept a run open while any of its asks was younger than OPEN_TIMEOUT and a second, an ask whose copy had ended
// included, though that ask is never answered (macTrack returns on the copy's end, and Herdr drops an ended copy's answer). A later
// failed on of the same terminal joined that run, found it still open, and said nothing and took nothing back. The layout on Init
// recording T4 (no round); T5's row clicked, its on answered garbled 200 ms on; ← RAM 20 ms after the click; the layout back 400 ms
// on; once its own list came, T5's row clicked again, answered garbled at once: the hint says "Init couldn't record …", T5 is lit in
// no frame, and comet.mac's list and the layout's record don't name it; ← RAM and back (every comet-core call 15 ms): T5 lit in no
// frame. On 654b4c65 the hint was empty and comet.mac and the layout's record named T5, which the layout back lit for a few frames.)
if (on(32)) {
  const p32 = x => (process.env.FIX2CH_32 ?? "a,b,c").split(",").includes(x);
  if (p32("a")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    let views = [w.root];
    const all = draws(w, () => views);
    const m = w.monitor();
    await all(10); await all(10);
    S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
    await all(10); await all(50);
    const d0 = drawn(w.root);
    assert(m.space?.id === MACID && d0.lit.includes(T4) && !d0.lit.includes(T5), `(32: the layout on Init, T4 lit, T5 not: ${JSON.stringify(d0)})`);
    const ex = w.core.exec.bind(w.core);
    let n5 = 0;
    w.core.exec = (args, opts, rec) => {
      if (args.join(" ") !== `track --space mac --terminal ${T5} on`) return ex(args, opts, rec);
      w.core.calls.push(args);
      const garbled = { code: 0, stdout: "not json\n", stderr: "" };
      return n5++ === 0 ? new Promise(r => H().timers.push({ at: H().clock + 200, sleep: true, view: null, copy: null, fn: () => r(garbled) })) : Promise.resolve(garbled);
    };
    await w.click(`insp-mac:${T5}`);
    await all(20);
    // (← RAM 20 ms after the click: its on's answer comes to no one.)
    await S.closeCopy(w.root); views = [];
    await all(400);
    const L2 = S.open(w.mod.main.default, {}), l2 = L2.monitor;
    w.root = L2; views = [L2];
    for (let t = 0; t < 300; t += 10) await all(10);
    assert(n5 === 1 && l2.space?.id === MACID && !(l2.macTerms ?? []).includes(T5), `(32: the layout back on Init, T5's first on sent and unanswered: ${JSON.stringify({ ons: n5, list: l2.macTerms, drawn: drawn(L2) })})`);
    S.call(L2, "event", cx => l2.refresh({ insp: true }, cx)); await all(10);
    await w.click(`insp-mac:${T5}`);
    const bad = [];
    for (let t = 0; t < 300; t += 10) {
      await all(10);
      const d = drawn(L2);
      if (d.lit.includes(T5) && bad.length < 3) bad.push(`at +${t + 10} ms after the second click: T5 lit (comet-core records ${JSON.stringify(w.core.tracks)}; its list ${JSON.stringify(l2.macTerms)})`);
    }
    const mac = w.h.shared.get("comet.mac"), hint = text(byIdIn(L2, "hint-text"));
    w.core.exec = ex;
    assert(n5 === 2 && /^Init couldn't record .*rg: comet-core exited 0/.test(hint), `32: T5's second on, answered garbled after a first whose copy ended unanswered: the hint says Init couldn't record it (${JSON.stringify(hint)}; ons sent ${n5})`);
    assert(!bad.length && !(mac?.terms ?? []).includes(T5) && !(mac?.layout?.terms ?? []).includes(T5) && !w.core.tracks.includes(T5), `32: and T5 is lit in no frame, comet.mac's list and the layout's record don't name it, comet-core doesn't record it (${bad.join("; ") || JSON.stringify({ mac: mac?.terms, layout: mac?.layout?.terms, tracks: w.core.tracks })})`);
    // (← RAM and back, every comet-core call 15 ms: the kept layout's first frames.)
    await S.closeCopy(L2); views = [];
    await all(200);
    for (const k of ["track", "open", "next"]) w.core.sleep[k] = 15;
    const L3 = S.open(w.mod.main.default, {});
    w.root = L3; views = [L3];
    const lit = [];
    for (let t = 0; t < 200; t += 5) { await all(5); const d = drawn(L3); if (d.rows) lit.push(d.lit.includes(T5) ? 1 : 0); }
    for (const k of ["track", "open", "next"]) delete w.core.sleep[k];
    assert(lit.length > 20 && !lit.some(Boolean), `32: ← RAM and back: T5 lit in ${lit.filter(Boolean).length} of ${lit.length} frames while comet-core doesn't record it`);
    noErrors(w);
  }
  // ((b) A run whose recorded on left only a dead copy's ask open: P docked on Init beside the layout; T5 asked on in P (its answer
  // never comes: Herdr closes P first) and then in the layout (answered: recorded); Herdr closes P; the layout stops T5 (its dot's
  // click) and asks it on again, answered garbled: the hint says so and T5 is lit in no frame. Joining that old run, recorded once,
  // the failure said nothing and took nothing back: on 654b4c65 the hint still said "Init stopped recording &1 rg…" from the stop,
  // and comet.mac's list and the layout's record named T5 while comet-core didn't record it; T5 drew unlit in the frames judged here.
  // ((FIX-2Cx4, item 5; REV-FIX-2Cx3's Nit 6) This said the layout lit T5 there: it doesn't.))
  if (p32("b")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    let views = [w.root, P];
    const all = draws(w, () => views);
    await all(10); await all(10);
    S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
    await all(10); await all(50);
    const ex = w.core.exec.bind(w.core), pCopy = H().viewCopy.get(P);
    let ons = 0, garble = false;
    w.core.exec = (args, opts, rec) => {
      if (args.join(" ") !== `track --space mac --terminal ${T5} on`) return ex(args, opts, rec);
      ons++;
      if ((rec?.task ?? rec?.view) === pCopy) { w.core.calls.push(args); return new Promise(() => {}); }
      if (garble) { w.core.calls.push(args); return Promise.resolve({ code: 0, stdout: "not json\n", stderr: "" }); }
      return ex(args, opts, rec);
    };
    S.call(P, "event", cx => P.monitor.macTrack({ terminal: T5, label: "&5 rg", space: null, at: Date.now() }, cx));
    await all(); await all(10);
    await w.click(`insp-mac:${T5}`);
    await all(); await all(50);
    assert(ons === 2 && w.core.tracks.includes(T5) && drawn(w.root).lit.includes(T5), `(32b: T5 asked on in P (unanswered) and in the layout (recorded): ${JSON.stringify({ ons, tracks: w.core.tracks, drawn: drawn(w.root) })})`);
    S.run("pane.close", { pane: "p50" }); views = [w.root];
    await all(); await all(50);
    await w.click(`insp-mac:${T5}`);
    for (let t = 0; t < 300 && w.core.tracks.includes(T5); t += 10) await all(10);
    await all(50);
    assert(!w.core.tracks.includes(T5) && !drawn(w.root).lit.includes(T5), `(32b: the layout's click stopped T5: ${JSON.stringify({ tracks: w.core.tracks, drawn: drawn(w.root) })})`);
    garble = true;
    await w.click(`insp-mac:${T5}`);
    const bad = [];
    for (let t = 0; t < 300; t += 10) { await all(10); if (drawn(w.root).lit.includes(T5) && bad.length < 3) bad.push(`at +${t + 10} ms: T5 lit (comet-core records ${JSON.stringify(w.core.tracks)}; its list ${JSON.stringify(m.macTerms)})`); }
    const mac = w.h.shared.get("comet.mac"), hint = text(byIdIn(w.root, "hint-text"));
    w.core.exec = ex;
    assert(ons === 3 && /^Init couldn't record .*rg: comet-core exited 0/.test(hint) && !bad.length && !(mac?.terms ?? []).includes(T5) && !(mac?.layout?.terms ?? []).includes(T5),
      `32b: T5's on asked again after the layout stopped it, answered garbled, its old run recorded once with only an ended copy's ask left open: the hint says Init couldn't record it, T5 is lit in no frame, nothing names it (${JSON.stringify(hint)}; ${bad.join("; ") || JSON.stringify({ mac: mac?.terms, layout: mac?.layout?.terms, tracks: w.core.tracks })})`);
    noErrors(w);
  }
  // ((c) Two ons of one run in flight: T5 asked on in P (its answer never comes) and then in the layout (answered garbled 200 ms on);
  // Herdr closes P before the layout's answer: the hint says so and T5 is lit in no frame. P's ask, its copy ended, held the run open,
  // and the layout's failure said nothing and took nothing back.)
  if (p32("c")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    let views = [w.root, P];
    const all = draws(w, () => views);
    await all(10); await all(10);
    S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
    await all(10); await all(50);
    const ex = w.core.exec.bind(w.core), pCopy = H().viewCopy.get(P), garbled = { code: 0, stdout: "not json\n", stderr: "" };
    let ons = 0;
    w.core.exec = (args, opts, rec) => {
      if (args.join(" ") !== `track --space mac --terminal ${T5} on`) return ex(args, opts, rec);
      ons++;
      w.core.calls.push(args);
      if ((rec?.task ?? rec?.view) === pCopy) return new Promise(() => {});
      return new Promise(r => H().timers.push({ at: H().clock + 200, sleep: true, view: null, copy: null, fn: () => r(garbled) }));
    };
    S.call(P, "event", cx => P.monitor.macTrack({ terminal: T5, label: "&5 rg", space: null, at: Date.now() }, cx));
    await all(); await all(10);
    await w.click(`insp-mac:${T5}`);
    await all(); await all(20);
    S.run("pane.close", { pane: "p50" }); views = [w.root];
    const bad = [];
    for (let t = 0; t < 500; t += 10) { await all(10); if (drawn(w.root).lit.includes(T5) && bad.length < 3) bad.push(`at +${t + 10} ms after P's close: T5 lit (comet-core records ${JSON.stringify(w.core.tracks)}; its list ${JSON.stringify(m.macTerms)})`); }
    const mac = w.h.shared.get("comet.mac"), hint = text(byIdIn(w.root, "hint-text"));
    w.core.exec = ex;
    assert(ons === 2 && H().dead.has(P) && /^Init couldn't record .*rg: comet-core exited 0/.test(hint) && !bad.length && !(mac?.terms ?? []).includes(T5) && !(mac?.layout?.terms ?? []).includes(T5) && !w.core.tracks.includes(T5),
      `32c: T5 asked on in P and in the layout, Herdr closed P before the layout's answer (garbled): the hint says Init couldn't record it, T5 is lit in no frame, nothing names it (${JSON.stringify(hint)}; ons ${ons}; ${bad.join("; ") || JSON.stringify({ mac: mac?.terms, layout: mac?.layout?.terms, tracks: w.core.tracks })})`);
    noErrors(w);
  }
  pass("32: a failed on after an on whose copy ended before its answer says Init couldn't record it and lights nothing: the ended copy's ask holds no run open");
}

// ---- 33. (FIX-2Cx4, item 1; REV-FIX-2Cx3's Low 1, its probe 96) an ask whose copy ended keeps no Monitor ----------------------
// (FIX-2Cx3's item 5 noted the asking copy itself in the run of ons (nav.js macOnAsked), a module-scope table: an ask whose copy ended
// before its answer left that Monitor there, with what close() leaves on it (its last picture and layout among them), until the
// same terminal was asked on again. The layout on Init recording T4; T5's row clicked, its on answered garbled 200 ms on; the
// layout's copy ended 20 ms after the click (its answer comes to no one); that world let go (every table of its host emptied, as
// soak's reload checks do), a new world drawn, a few collections: a WeakRef to the ended copy's Monitor is empty. On 8c3634bb the
// Monitor was still held.)
if (on(33)) {
  const v8 = await import("node:v8"), vm = await import("node:vm");
  v8.setFlagsFromString("--expose-gc");
  const gc = vm.runInNewContext("gc");
  // (A WeakRef's target is kept to the end of the job that made or read it: a few turns before each collection.)
  const collect = async () => { for (let i = 0; i < 6; i++) { await S.settle(); await new Promise(r => setImmediate(r)); gc(); } };
  const made = async () => {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    w.h.terminals = RECS;
    w.core.tracks.push(T4);
    const all = draws(w, () => [w.root]);
    const m = w.monitor();
    await all(10); await all(10);
    S.call(w.root, "event", cx => m.refresh({ insp: true }, cx));
    await all(10); await all(50);
    assert(m.space?.id === MACID && drawn(w.root).lit.includes(T4), `(33: the layout on Init, T4 lit: ${JSON.stringify(drawn(w.root))})`);
    const ex = w.core.exec.bind(w.core);
    let asked = 0;
    w.core.exec = (args, opts, rec) => {
      if (args.join(" ") !== `track --space mac --terminal ${T5} on`) return ex(args, opts, rec);
      asked++;
      w.core.calls.push(args);
      return new Promise(r => H().timers.push({ at: H().clock + 200, sleep: true, view: null, copy: null, fn: () => r({ code: 0, stdout: "not json\n", stderr: "" }) }));
    };
    await w.click(`insp-mac:${T5}`);
    await all(20);
    await S.closeCopy(w.root);
    const ended = H().dead.has(w.root);
    for (let i = 0; i < 40; i++) { await S.settle(); await S.advance(10); await S.settle(); }
    const ref = new WeakRef(m), h = w.h;
    for (const k of Object.keys(w)) delete w[k];
    for (const [k, v] of Object.entries(h)) { if (k === "methods" || k === "commands") continue; if (v instanceof Map || v instanceof Set) v.clear(); else if (Array.isArray(v)) v.length = 0; else if (v && typeof v === "object") h[k] = null; }
    return { ref, asked, ended };
  };
  const { ref, asked, ended } = await made();
  assert(asked === 1 && ended, `(33: T5's on asked once, the layout's copy ended before its answer: ${JSON.stringify({ asked, ended })})`);
  const w2 = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: PANES, focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
  w2.h.terminals = RECS;
  w2.core.tracks.push(T4);
  const all2 = draws(w2, () => [w2.root]);
  await all2(10); await all2(10);
  S.call(w2.root, "event", cx => w2.monitor().refresh({ insp: true }, cx));
  await all2(10); await all2(50);
  await collect();
  assert(ref.deref() === undefined, "33: the layout's copy ended before its on's answer, its world let go and a new one drawn: its Monitor is collected (nothing of comet's keeps it; on 8c3634bb the run of ons held it until T5 was asked on again)");
  noErrors(w2);
  pass("33: an ask whose copy ended before its answer keeps no Monitor: the run of ons notes the copy's token, not the copy");
}

// ---- 34. (FIX-2Cx8, item 4; REV-FIX-2Cx7's issue 6, its probe fxs15b) the last view of Init ends under a mark RAM wrote: Init closed --
// (FXS-15, a survivor since FIX-2Cn: Init held at a pane's end by a bare mark, macHeld counting comet.mark on Init though no layout
// copy ever drew Init under it.) P docked alone on Init, the mark on Init written by RAM (his layout not open: no layout copy, and no
// other comet copy), T4 recorded and its npm at work (its package.json drawn). Herdr closes P: comet-core is asked to stop recording
// T4 and to close Init, and RAM's poll (comet-core's own list into comet.open) lists no Init; then a pane R docked on rift: from its
// first frame Init's tab under the pointer in its tab bar draws no ✕ (stop recording), which it draws while Init is recorded; and his
// layout opened next on the mark, Init's next view, draws nothing of before in every frame (no package.json, npm never drawn, T4
// unlit; a guard: Init's round, run first, closes Init) while comet-core records nothing. With FXS-15 nothing asked Init's close:
// comet-core went on watching Init with no view, RAM's poll listed it, and R's first frames drew Init's ✕ under the pointer. (A comet
// copy living on runs Init's round a second after the end and closes Init itself, so only a close with no other copy shows it.)
if (on(34)) {
  const fileDrawn = (v, name) => S.tree(v).all.some(n => String(S.idOf(n) ?? "").includes(name) || (n.kids ?? []).some(k => typeof k === "string" && k.includes(name)));
  // (RAM's poll (its main.js askComet, every 2 s): comet-core's own list written into comet.open.)
  const ramPoll = w => S.setShared("comet.open", { at: Date.now(), spaces: [...w.core.open.keys()].map(id => ({ id, name: w.core.names?.[id] ?? id, ...(w.core.always.has(id) ? { always: true } : {}) })) });
  const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, props: { dock: "tok1" }, panes: [...PANES, { ...PANE, pane: "p60" }], focused: FOCUS,
    shared: { "comet.mark": { space: MACID, at: START }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 }, tok2: { pane: "p60", beside: "p1", point: RIFT, at: 2 } } } });
  S.inPane(w.root, "p50");
  w.h.terminals = RECS;
  w.core.tracks.push(T4);
  const P = w.root;
  let views = [P];
  const all = draws(w, () => views);
  // (Init's tab under the pointer in view V: whether it draws its ✕.)
  const tabX = async v => {
    await all(10);
    const n = byIdIn(v, `top-tab:${MACID}`);
    assert(n, `(34: ${v === P ? "P" : "R"} draws Init's tab: ${S.tree(v).all.map(x => S.idOf(x)).filter(x => typeof x === "string" && x.startsWith("top-tab")).join(",")})`);
    w.fire(n, "on_hover", true); await all(10);
    const x = Boolean(byIdIn(v, `top-tab-x:${MACID}`)), n2 = byIdIn(v, `top-tab:${MACID}`);
    if (n2) w.fire(n2, "on_hover", false);
    await all(10);
    return x;
  };
  await all(10); await all(10);
  for (let t = 0; t < 600; t += 50) { did(w, T4); await all(50); }
  ramPoll(w); await all(10);
  const x0 = await tabX(P);
  assert(P.monitor.form === "pane" && P.monitor.space?.id === MACID && (P.monitor.macTerms ?? []).includes(T4) && fileDrawn(P, "package.json") && w.core.open.has(MACID) && x0,
    `(34: P alone on Init under RAM's mark records T4, its npm's package.json drawn, Init open in comet-core, Init's tab with its ✕ under the pointer: ${JSON.stringify({ form: P.monitor.form, space: P.monitor.space?.id, terms: P.monitor.macTerms, open: [...w.core.open.keys()], x0 })})`);
  const C = callLog(w);
  S.run("pane.close", { pane: "p50" });
  views = [];
  for (let t = 0; t < 1500; t += 50) { did(w, T4); await all(50); }
  ramPoll(w); await all(10);
  const off = offsOf(w, T4) > 0, closed = first(C.log, "close --space mac") !== null, listed = (w.h.shared.get("comet.open")?.spaces ?? []).some(s => s.id === MACID), open = w.core.open.has(MACID);
  // (A pane R docked on rift next: Init's tab under the pointer in its first frames, a frame every 50 ms.)
  H().panes = [...PANES.filter(p => p.pane !== "p50"), { ...PANE, pane: "p60" }];
  S.setShared("comet.panes", { tok2: { pane: "p60", beside: "p1", point: RIFT, at: Date.now() } });
  const R = S.open(w.mod.main.default, { dock: "tok2" }, "p60");
  views = [R];
  const xs = [];
  for (let i = 0; i < 12; i++) { did(w, T4); xs.push(await tabX(R)); await all(20); }
  assert(H().dead.has(P) && off && closed && !open && !listed && R.monitor.space?.id === RIFT && !xs.some(Boolean),
    `34: P docked alone on Init under a mark RAM wrote (no layout copy, no other comet copy), T4 recorded and its npm at work; Herdr closed P: comet-core was asked to stop recording T4 and to close Init, RAM's poll lists no Init, and a pane R docked on rift next draws Init's tab under the pointer with no ✕ in every one of its first frames (${JSON.stringify({ off, closed, open, listed, R: R.monitor.space?.id, xs: xs.map(Number).join("") })})`);
  // (His layout shown: a layout copy on the mark, Init's next view.)
  const L = S.open(w.mod.main.default, {});
  views = [R, L];
  const bad = [];
  let frames = 0, pics = 0;
  for (let t = 0; t < 3000; t += 25) {
    did(w, T4);
    await all(25);
    if (L.monitor.space?.id !== MACID) continue;
    frames++;
    if (!L.monitor.pic) continue;
    pics++;
    const d = drawn(L), pkg = fileDrawn(L, "package.json");
    if ((pkg || d.live.includes(NPM) || d.lit.includes(T4)) && bad.length < 3) bad.push(`at ${t + 25} ms: package.json ${pkg ? "drawn" : "-"}, live ${JSON.stringify(d.live)}, lit ${JSON.stringify(d.lit)}`);
  }
  C.done();
  assert(frames > 50 && pics > 30, `(34: the layout drew Init: ${frames} frames, ${pics} with a picture)`);
  assert(!bad.length && !w.core.tracks.length, `34: then his layout opened on Init, Init's next view, draws nothing of before in every frame (no package.json, npm never drawn, T4 unlit) while comet-core records nothing (a guard) (${bad.join("; ") || JSON.stringify({ tracks: w.core.tracks, frames, pics })})`);
  noErrors(w);
  pass("34: the last view of Init ending under a mark RAM wrote (no layout copy drew Init under it) closes Init in comet-core: a bare mark holds nothing, so the next comet view draws Init's tab with no ✕ (stop recording) from its first frame, and Init's next view draws nothing of before");
}

console.log(`fix2ch: ${passed} passed`);
process.exit(0);
