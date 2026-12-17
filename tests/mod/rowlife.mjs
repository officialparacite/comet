// Row life never brings dead rows back (part ROWLIFE-2C; show-contract.md's last section; the owner, Dec 13 2026 ~18:30:
// "when I increase it, the dead rows come back again why? It should be increased for living ones and new ones right").
// A change applies to the rows still alive and to new touches; rows already dead stay dead (until touched again);
// lowering it shortens the living rows too. One floor (rowlife.js, shared comet.rowlife.floor) for every reader.
// The stub world of the briefing: rows touched at 0 s, Row life 3 s; at 6 s raised to 10 s: no row that died comes back,
// a row touched at 4 s lives to 14 s, a new touch at 7 s lives to 17 s; lowered 10 to 3 at 8 s: the rows touched before
// 5 s go at once.
//   node tests/mod/rowlife.mjs [a,b,...]   (COMET_MOD=<a mod folder>: the planted bugs' copy; tests/mod/muts-rowlife.json
//   runs with COMET_SUITE=rowlife.mjs)
import assert from "node:assert/strict";
import * as H from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
H.herdrDrawsAll();

const { world, S, text, loadMod, modFile } = H;
const mod = await loadMod(), main = mod.main;
const RL = await import(modFile("rowlife")), TR = await import(modFile("tree")), TB = await import(modFile("tabs")), LE = await import(modFile("lens"));
const FI = await import(modFile("files")), LI = await import(modFile("list")), PT = await import(modFile("point")), HI = await import(modFile("history"));
const only = process.argv[2] ? new Set(process.argv[2].split(",")) : null;
const on = n => !only || only.has(n);
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const call = (w, fn) => { S.call(w.root, "event", fn); return w.frame(); };

// ---- made-up places: a space "sp" at ~/w/sp; times from T0 (s: seconds after it) ----------------------------------------
const T0 = 1_800_000_000_000, s = x => T0 + x * 1000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const SPACE = { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP };
const SP = { id: "sp", index: 1, name: "sp", named: true, folder: SPF, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-sp", index: 1, name: "1", active: true }] };
// (TOUCHES: [path, at, pid, did]; each file's who rows those of its path; a folder entry for each folder on the way.)
function picOf(seq, at, touches, o = {}) {
  const by = new Map();
  for (const [p, t, id, did = "read"] of touches) { const l = by.get(p) ?? []; l.push([id, did, 1, t]); by.set(p, l); }
  const files = [...by].map(([path, who]) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who }));
  const dirs = [...new Set([...by.keys()].flatMap(p => { const out = []; for (let i = p.indexOf("/"); i > 0; i = p.indexOf("/", i + 1)) out.push(p.slice(0, i)); return out; }))].map(d => ({ path: d, folder: true }));
  const ids = [...new Set(touches.map(x => x[2]))];
  const procs = ids.map((id, i) => {
    const mine = touches.filter(x => x[2] === id).sort((a, b) => a[1] - b[1]);
    return { id, name: o.names?.[id] ?? id, argv: [o.names?.[id] ?? id], parent: null, running: o.running?.includes(id) ?? false, started: mine[0][1] - 50,
      ended: o.running?.includes(id) ? null : mine.at(-1)[1] + 20, count: 1, at: mine.at(-1)[0], files: mine.map(x => [x[0], 1, x[1]]), terminal: "t1", pid: 200 + i,
      ...(o.places?.[id] ? { places: o.places[id] } : {}) };
  });
  return { comet: 1, kind: "picture", seq, run: 7, at, space: { ...SPACE, always: false, open: true }, procs, files: [...dirs, ...files], outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 };
}
// The owner's case: `ls` touches three files at 0 s; a 4 s touch; a 7 s touch.
const LS0 = [["README.md", s(0), "ls"], ["Cargo.toml", s(0), "ls"], ["src/main.rs", s(0), "ls"]];
const AT4 = ["src/four.rs", s(4), "cat"], AT7 = ["src/seven.rs", s(7), "vim", "write"];
const ALL = ["README.md", "Cargo.toml", "src/main.rs", "src/four.rs", "src/seven.rs"];
const fileRows = L => L.rows.filter(r => r.kind === "file" && !r.gray).map(r => r.name).sort();
const NAMES = { "README.md": "README.md", "Cargo.toml": "Cargo.toml", "src/main.rs": "main.rs", "src/four.rs": "four.rs", "src/seven.rs": "seven.rs" };
const named = paths => paths.map(p => NAMES[p]).sort();

// ---- a. the helper: the floor, alive, a touch's end, the earliest live touch --------------------------------------------
// ((ROWLIFE-2C2, the review's finding G) Run at two computer clocks, a month before T0 and 400 days after it: an answer
// that hangs on the computer's clock sets that clock itself (withClock). Section a once read the real one, so from
// 2027-01-15 (T0 + 9 s) it failed on the real code and every planted bug read as killed.)
const withClock = (ms, fn) => { const was = Date.now; Date.now = () => ms; try { return fn(); } finally { Date.now = was; } };
if (on("a")) for (const clock of [s(-30 * 86400), s(400 * 86400)]) withClock(clock, () => {
  const L3 = { rowlife: 3 }, f = RL.floorAt(undefined, s(6), 3), L10 = { rowlife: 10, floor: f };
  assert.equal(f, s(3), "raised at 6 s from 3 s: the floor at 3 s");
  assert(RL.alive(s(0), s(2.9), L3) && !RL.alive(s(0), s(3), L3), "(3 s: a 0 s touch lives to 3 s)");
  assert(!RL.alive(s(0), s(6), L10) && !RL.alive(s(3), s(6), L10), "raised: the 0 s touch stays dead, one at the floor too");
  assert(RL.alive(s(4), s(13.99), L10) && !RL.alive(s(4), s(14), L10), "the 4 s touch lives to 14 s");
  assert(RL.alive(s(7), s(16.99), L10) && !RL.alive(s(7), s(17), L10), "a 7 s touch lives to 17 s");
  const f2 = RL.floorAt(f, s(8), 10), L3b = { rowlife: 3, floor: f2 };
  assert.equal(f2, s(3), "lowered at 8 s from 10 s: the floor stays at 3 s");
  assert(!RL.alive(s(4), s(8), L3b) && !RL.alive(s(4.99), s(8), L3b) && RL.alive(s(5.01), s(8), L3b), "lowered: the touches before 5 s go at once");
  assert(RL.alive(s(7), s(9.99), L3b) && !RL.alive(s(7), s(10), L3b), "the 7 s touch lives to 10 s");
  assert.equal(RL.floorAt(f2, s(30), 3), s(27), "a later change moves it on");
  withClock(s(6), () => assert(RL.alive(s(5), s(6), { rowlife: 3, floor: s(9) }), "a floor later than now and the computer's clock (a clock set back): none"));
  withClock(s(10), () => assert(!RL.alive(s(5), s(6), { rowlife: 3, floor: s(9) }), "one later than a copy's pictures' clock alone (an old first picture): kept"));
  withClock(s(6), () => assert(!RL.alive(s(8), s(10), { rowlife: 3, floor: s(9) }), "one the reader's clock has passed, not the computer's (a picture's clock ahead): kept"));
  assert.equal(RL.floorFor("x", s(1)), -Infinity, "(no floor: none)");
  // ((ROWLIFE-2C2, the review's finding A) A change while the floor is from the future (written ahead, the clock set back
  // since) replaces it with its own; one later than the change's clock alone (a copy's pictures' clock behind) is kept.)
  withClock(s(10), () => {
    assert.equal(RL.floorAt(s(99), s(10), 3), s(7), "a change with a floor from the future: this change's floor (10 s less 3 s)");
    assert.equal(RL.floorAt(s(9), s(8), 3), s(9), "(a floor later than the change's clock alone, not the computer's: kept)");
  });
  assert(RL.endOf(s(0), L10) === s(0) && RL.endOf(s(4), L10) === s(14), "a touch's end: its own time when the floor holds it dead, else its Row life on");
  assert(RL.sinceOf(s(6), L10) === s(3) && RL.sinceOf(s(20), L10) === s(10), "the earliest live touch: the floor, then now less Row life");
  // ((ROWLIFE-2C2, the review's findings C and E) Row life's changes: the rule at a moment, a touch's real death.)
  {
    const S6 = RL.stepsAt(undefined, s(6), undefined, 3), LS = { ...L10, steps: RL.stepsOf(S6, s(7)) };
    assert.deepEqual(S6, [[s(6), null, 3]], "a change kept: at 6 s, from 3 s, no floor before it");
    assert.deepEqual(RL.stepsAt(S6, s(6), f, 3.5), S6, "more changes at the same moment: the rule before them kept");
    const r5 = RL.ruleAt(s(5), LS), r8 = RL.ruleAt(s(8), LS);
    assert.deepEqual([r5.life, r5.floor, r8.life, r8.floor], [3000, -Infinity, 10000, s(3)], "the rule at 5 s (before the change: 3 s, no floor), at 8 s (10 s, the floor at 3 s)");
    assert.deepEqual([0, 2, 3.5, 4, 7].map(x => (RL.endOf(s(x), LS) - T0) / 1000), [3, 5, 13.5, 14, 17], "each touch's end: dead before the raise at its own death (0 s: 3 s, 2 s: 5 s), alive at it on the new life");
    const low = { rowlife: 3, floor: RL.floorAt(undefined, s(8), 3.5), steps: RL.stepsOf(RL.stepsAt(undefined, s(8), undefined, 3.5), s(9)) };
    assert.deepEqual([4.8, 5.2, 4].map(x => (RL.endOf(s(x), low) - T0) / 1000), [8, 8.2, 7.5], "lowered 3.5 to 3 s at 8 s: a 4.8 s row goes at the change, a 5.2 s one at 8.2 s, a 4 s one at its own death before it (7.5 s)");
    assert.equal(RL.endOf(s(4), { rowlife: 3, floor: low.floor }), s(4), "(with no change kept, one the floor holds dead: its touch)");
    withClock(s(10), () => assert.deepEqual(RL.stepsOf([[s(99), null, 3], "x", [s(5), 1, 0]], s(10)), [], "a change from the future (a clock set back) or a bad one: none"));
    // (Kept: STEPS_MOST, ((MOD-2C3, REV-ROWLIFE2 finding 2) however old: this assertion changed on purpose, it said none
    // an hour older than the newest was kept.)
    let many; for (let i = 0; i < 300; i++) many = RL.stepsAt(many, s(i), null, 3);
    assert.deepEqual([many.length, many[0][0]], [RL.STEPS_MOST, s(300 - RL.STEPS_MOST)], "the newest STEPS_MOST changes kept");
    assert.deepEqual(RL.stepsAt([[s(0), null, 3]], s(3601), null, 3).map(x => x[0]), [s(0), s(3601)], "kept however old (an hour's cut lost an old process's rule)");
  }
});
if (on("a")) pass("a: the floor (max(floor, C - L_old)), alive (after the floor, within Row life), a touch's end and the earliest live touch, as the rule reads, whatever the computer's clock says");

// ---- b. the tree (tree.js): the owner's case in each of its ways: its index, its index through the log, the whole
// ---- entries' way, the lens --------------------------------------------------------------------------------------------
if (on("b")) {
  const p1 = picOf(1, s(0), LS0), p2 = picOf(2, s(4), [...LS0, AT4]), p3 = picOf(3, s(7), [...LS0, AT4, AT7]);
  const F = RL.floorAt(undefined, s(6), 3);
  // (Each way: V for the layout's visible set; chained, each layout the one before's.)
  const ways = {
    index: () => null,
    whole: () => ({ lit: null, held: new Set(["/nowhere"]), gray: false }),
  };
  for (const [way, V] of Object.entries(ways)) {
    let B = null;
    const lay = (pic, now, life, floor) => (B = TR.treeLayout(pic, { now, rowlife: life, floor, visible: V(), before: B }));
    assert.deepEqual(fileRows(lay(p1, s(0.1), 3)), named(["README.md", "Cargo.toml", "src/main.rs"]), `${way}: ls's rows at first`);
    assert.deepEqual(fileRows(lay(p1, s(3.1), 3)), [], `${way}: gone at 3 s`);
    assert.deepEqual(fileRows(lay(p2, s(4.1), 3)), named(["src/four.rs"]), `${way}: the 4 s row`);
    const L = lay(p2, s(6), 10, F);
    assert.deepEqual(fileRows(L), named(["src/four.rs"]), `${way}: raised to 10 s at 6 s, no row that died comes back (${fileRows(L)})`);
    assert.equal(L.floor, F, `${way}: the layout keeps the floor`);
    const four = L.rows.find(r => r.name === "four.rs");
    assert(four.ticks === 8 && Math.abs(four.meter - 0.8) < 1e-9 && four.ends === s(14), `${way}: the 4 s row's life is the new one: 8 s left, its end at 14 s (${four.ticks}, ${four.meter}, ${four.ends})`);
    assert.deepEqual(fileRows(lay(p3, s(7.1), 10, F)), named(["src/four.rs", "src/seven.rs"]), `${way}: a new touch at 7 s`);
    assert.deepEqual(fileRows(lay(p3, s(13.9), 10, F)), named(["src/four.rs", "src/seven.rs"]), `${way}: both at 13.9 s`);
    assert.deepEqual(fileRows(lay(p3, s(14), 10, F)), named(["src/seven.rs"]), `${way}: the 4 s row goes at 14 s`);
    assert.deepEqual(fileRows(lay(p3, s(16.9), 10, F)), named(["src/seven.rs"]), `${way}: the 7 s row at 16.9 s`);
    assert.deepEqual(fileRows(lay(p3, s(17), 10, F)), [], `${way}: and gone at 17 s`);
    // (Lowered: 10 to 3 at 8 s.)
    B = null;
    lay(p3, s(7.5), 10, F);
    const F2 = RL.floorAt(F, s(8), 10), low = lay(p3, s(8), 3, F2);
    assert.deepEqual(fileRows(low), named(["src/seven.rs"]), `${way}: lowered to 3 s at 8 s, the rows touched before 5 s go at once (${fileRows(low)})`);
    assert.deepEqual(fileRows(lay(p3, s(9.9), 3, F2)), named(["src/seven.rs"]), `${way}: the 7 s row lives to 10 s`);
    assert.deepEqual(fileRows(lay(p3, s(10), 3, F2)), [], `${way}: gone at 10 s`);
  }
  // (Through the visible set's log: a layout of the same picture again takes only what the log names and the ends due, so
  // a floor moved with Row life back at its value (3 to 0.5 and back to 3 s, no layout between) takes every entry again.)
  {
    const logOf = n => ({ ix: 77, n, dup: false, recs: new Map(), gone: [], changed: [] });
    const B = TR.treeLayout(p1, { now: s(2.5), rowlife: 3, log: logOf(1) });
    assert.deepEqual(fileRows(B), named(["README.md", "Cargo.toml", "src/main.rs"]), "(the log's way: ls's rows at 2.5 s)");
    const F3 = RL.floorAt(RL.floorAt(undefined, s(2.6), 3), s(2.7), 0.5), L = TR.treeLayout(p1, { now: s(2.8), rowlife: 3, floor: F3, log: logOf(1), before: B });
    assert.equal(F3, s(2.2), "(3 to 0.5 s at 2.6 s, back to 3 s at 2.7 s: the floor at 2.2 s)");
    assert.deepEqual(fileRows(L), [], `the log's way: lowered to 0.5 s and back to 3 s, ls's rows stay gone (${fileRows(L)})`);
  }
  // (The chips' lens: a row lives by its touches of the kinds on; a process is bright (its cable kept) only by a live touch.)
  {
    const pic = picOf(4, s(5), [["src/y.rs", s(0), "old"], ["src/y.rs", s(5), "new"], ["src/z.rs", s(0), "zed"]]);
    const lens = LE.lensOf(["read"]), V = { lens, lit: new Set(["src/y.rs", "src/z.rs", "src", "src/y.rs"]), held: new Set(), gray: false };
    const L = TR.treeLayout(pic, { now: s(6), rowlife: 10, floor: F, visible: V });
    assert.deepEqual(fileRows(L), ["y.rs"], `the lens's way: z.rs (0 s) stays dead (${fileRows(L)})`);
    assert.deepEqual([...L.bright].sort(), ["new"], `the lens's way: only the live touch's process is bright, not the one whose touch died (${[...L.bright]})`);
  }
  pass("b: the tree (its index, its log, the whole entries' way, the lens): raised 3 to 10 s at 6 s no row that died comes back, the 4 s row lives to 14 s, a 7 s touch to 17 s; lowered at 8 s the rows touched before 5 s go at once; a floor moved with Row life back at its value takes every entry again; the lens's bright processes by their live touches");
}

// ---- c. the monitor, the owner's case: a terminal's ls, its rows gone at 3 s, Row life raised to 10 s with the stepper: the
// ---- drawn tree, the files Inspector's live half, History, the chips' counts --------------------------------------------
async function owners({ history = 300, extra = null, shared = {} } = {}) {
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [], history, size: [1800, 1100], start: false, shared: { "comet.safety": false, "comet.rowlife": 3, ...shared } });
  w.core.home = HOME; w.core.tmp = TMP;
  w.open();
  await w.frame(5);
  await w.resize(1800, 1100);
  const m = w.monitor(), a0 = w.h.clock + 100, at = x => a0 + x * 1000;
  const touches = list => list.map(([p, t, id, did]) => [p, a0 + (t - T0), id, did]);
  const pic = (seq, x, list) => picOf(seq, at(x), touches(list));
  // (Until A s after a0, a frame every 100 ms.)
  const until = async x => { while (w.h.clock < at(x)) await w.frame(Math.min(100, at(x) - w.h.clock)); };
  // (The tree's live file rows as drawn: the layout's, gray ones (fold back's, from the past) left out, each drawn.)
  const drawnFiles = () => { const L = m.L, out = []; for (const r of L?.rows ?? []) if (r.kind === "file" && !r.gray) { const p = ALL.find(q => NAMES[q] === r.name); assert(w.byId(`row:${r.key}`), `(${r.key} drawn)`); if (p) out.push(p); } return out.sort(); };
  const live = () => (m.F?.rows ?? []).map(r => r.path).filter(p => ALL.includes(p)).sort();
  const hist = () => (m.F?.hist ?? []).map(h => h.path).filter(p => ALL.includes(p)).sort();
  const step = async (d, n) => { for (let i = 0; i < n; i++) await w.click(d > 0 ? "rowlife-more" : "rowlife-less"); };
  return { w, m, a0, at, pic, until, drawnFiles, live, hist, step, extra };
}
const sorted = l => [...l].sort();
if (on("c")) {
  const O = await owners(), { w, m, until, drawnFiles, live, hist, step, pic } = O;
  await until(0); w.core.push(pic(1, 0, LS0));
  await until(0.5);
  assert.deepEqual(drawnFiles(), sorted(["Cargo.toml", "README.md", "src/main.rs"]), `ls's rows drawn (${drawnFiles()})`);
  await until(3.3);
  assert.deepEqual([drawnFiles(), live()], [[], []], "gone at 3 s: no row, none in the files Inspector's live half");
  assert.deepEqual(hist(), sorted(["Cargo.toml", "README.md", "src/main.rs"]), `below the line in History (${hist()})`);
  await until(4); w.core.push(pic(2, 4, [...LS0, AT4]));
  await until(6);
  assert.equal(text(w.byId("rowlife-value")), "3 s", "(the stepper at 3 s)");
  const hist0 = m.F.hist.filter(h => ALL.includes(h.path)).map(h => JSON.stringify([h.path, h.last, h.moved]));
  // ((ROWLIFE-2C2, the review's finding H) The stepper's writes: the change, then the floor, then the value, so a job cut
  // off between two of them changes nothing on screen.)
  const k0 = w.h.sharedWrites.length;
  await step(1, 1);
  assert.deepEqual(w.h.sharedWrites.slice(k0).map(x => x[0]), ["comet.rowlife.steps", "comet.rowlife.floor", "comet.rowlife"], "the stepper writes the change, the floor, then the value");
  await step(1, 13);
  assert.equal(text(w.byId("rowlife-value")), "10 s", "the stepper reads 10 s");
  assert.equal(w.h.shared.get("comet.rowlife.floor"), O.at(3), "the floor written with the setting: 6 s less 3 s");
  await w.frame(16);
  assert.deepEqual(drawnFiles(), ["src/four.rs"], `raised to 10 s: no row that died comes back, the 4 s row stays (${drawnFiles()})`);
  assert.deepEqual(live(), ["src/four.rs"], `the files Inspector's live half: the 4 s row alone (${live()})`);
  assert.deepEqual(m.F.hist.filter(h => ALL.includes(h.path)).map(h => JSON.stringify([h.path, h.last, h.moved])), hist0, "History keeps the dead rows it let go, as they were (none taken back)");
  const n = m.counts();
  assert.deepEqual([n.read, n.write], [1, 0], `the chips count the tree's rows: 1 read (${JSON.stringify(n)})`);
  await until(7); w.core.push(pic(3, 7, [...LS0, AT4, AT7]));
  await until(7.5);
  assert.deepEqual(drawnFiles(), ["src/four.rs", "src/seven.rs"], "a new touch at 7 s");
  assert.deepEqual([m.counts().read, m.counts().write], [1, 1], "the chips: 1 read, 1 write");
  await until(13.8);
  assert.deepEqual(drawnFiles(), ["src/four.rs", "src/seven.rs"], "both at 13.8 s");
  await until(14.3);
  assert.deepEqual(drawnFiles(), ["src/seven.rs"], `the 4 s row gone at 14 s (${drawnFiles()})`);
  assert.deepEqual(hist(), sorted(["Cargo.toml", "README.md", "src/main.rs", "src/four.rs"]), `History: each dead row let go once (${hist()})`);
  assert.deepEqual([m.counts().read, m.counts().write], [0, 1], "the chips: 0 read, 1 write");
  await until(16.8);
  assert.deepEqual(drawnFiles(), ["src/seven.rs"], "the 7 s row at 16.8 s");
  await until(17.3);
  assert.deepEqual([drawnFiles(), live(), m.counts().write], [[], [], 0], "and gone at 17 s");
  noErrors(w);
  pass("c: the owner's case in the monitor: ls's rows gone at 3 s, Row life raised to 10 s with the stepper at 6 s: none comes back (tree, files Inspector, chips), History keeps them as let go, the 4 s row lives to 14 s, a 7 s touch to 17 s");
}

// ---- d. lowered 10 to 3 s at 8 s: the rows touched before 5 s go at once, into History once --------------------------
if (on("d")) {
  const O = await owners(), { w, m, until, drawnFiles, hist, step, pic } = O;
  await until(0); w.core.push(pic(1, 0, LS0));
  await until(3.3);
  await until(4); w.core.push(pic(2, 4, [...LS0, AT4]));
  await until(6);
  await step(1, 14);
  await until(7); w.core.push(pic(3, 7, [...LS0, AT4, AT7]));
  await until(8);
  assert.deepEqual(drawnFiles(), ["src/four.rs", "src/seven.rs"], "(both at 8 s)");
  await step(-1, 14);
  await w.frame(16);
  assert.equal(text(w.byId("rowlife-value")), "3 s", "(the stepper reads 3 s)");
  assert.deepEqual(drawnFiles(), ["src/seven.rs"], `lowered to 3 s at 8 s: the 4 s row goes at once (${drawnFiles()})`);
  assert.deepEqual(hist(), sorted(["Cargo.toml", "README.md", "src/main.rs", "src/four.rs"]), `History: the 4 s row let go once (${hist()})`);
  await until(9.8);
  assert.deepEqual(drawnFiles(), ["src/seven.rs"], "the 7 s row at 9.8 s");
  await until(10.3);
  assert.deepEqual(drawnFiles(), [], "gone at 10 s");
  const once = m.F.hist.filter(h => ALL.includes(h.path)).map(h => h.path);
  assert.equal(once.length, new Set(once).size, `each let go once (${once})`);
  noErrors(w);
  pass("d: lowered 10 to 3 s at 8 s with the stepper: the rows touched before 5 s go at once (into History once), the 7 s row lives to 10 s");
}

// ---- e. a docked pane and a reopened window agree: the floor is shared -----------------------------------------------
if (on("e")) {
  const O = await owners(), { w, until, drawnFiles, step, pic } = O;
  await until(0); w.core.push(pic(1, 0, LS0));
  await until(3.3);
  await until(4); w.core.push(pic(2, 4, [...LS0, AT4]));
  // (The engine's answer at 6 s: the same touches, the picture made then, as comet-core stamps each answer.)
  await until(6); w.core.push(pic(3, 6, [...LS0, AT4]));
  await w.frame(16);
  // (A pane of the same space docked beside the layout's copy: Herdr's second copy of the mod, one host's shared values.)
  // ((MERGE-2M2b) DOCK-2C's record: props {dock: its token}, the space it shows the record's point in comet.panes.)
  S.setShared("comet.panes", { ...(w.h.shared.get("comet.panes") ?? {}), tokE: { pane: "pE", beside: null, point: "sp" } });
  const pane = S.open(main.default, { dock: "tokE" });
  await S.settle(); S.draw(pane); await w.frame(16);
  await step(1, 14);
  // (The pane draws, sees the setting, lays out again a turn on: Herdr draws each copy.)
  for (let i = 0; i < 4; i++) { S.draw(pane); await S.advance(0); await S.settle(); await w.frame(16); }
  S.draw(pane);
  const pm = pane.monitor, paneFiles = () => (pm.L?.rows ?? []).filter(r => r.kind === "file" && !r.gray).map(r => r.name).sort();
  assert(pm && pm.L?.rowlife === 10 && pm.L.now >= O.at(6), `(the docked pane laid out again with Row life 10 s: ${pm?.L?.rowlife}, ${pm?.L ? (pm.L.now - O.at(0)) / 1000 : null} s)`);
  assert.deepEqual(paneFiles(), ["four.rs"], `the docked pane: no row that died comes back (${paneFiles()})`);
  assert.deepEqual(drawnFiles(), ["src/four.rs"], "the layout's copy: the same");
  await S.closeCopy(pane);
  // (The window closed and opened again: a new copy, the same shared values.)
  await S.closeCopy(w.root);
  w.open();
  await w.frame(5);
  await w.resize(1800, 1100);
  await w.frame(100);
  assert.deepEqual(drawnFiles(), ["src/four.rs"], `the window opened again: no row that died comes back (${drawnFiles()})`);
  noErrors(w);
  pass("e: a docked pane and a window opened again after the change agree: the floor is shared (comet.rowlife.floor), no dead row comes back in either");
}

// ---- f. the settings window writes the floor with the setting -------------------------------------------------------
if (on("f")) {
  const O = await owners(), { w, until, drawnFiles, pic } = O;
  await until(0); w.core.push(pic(1, 0, LS0));
  await until(3.3);
  await until(4); w.core.push(pic(2, 4, [...LS0, AT4]));
  await until(6);
  await w.click(await w.viaMore("top-gear"));
  const spec = w.h.overlays.at(-1), win = S.open(main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
  const draw = async () => { await S.settle(); S.draw(win); return S.tree(win); };
  let t = await draw(); t = await draw();
  const sid = id => t.all.find(n => S.idOf(n) === id);
  const click = async id => { const n = sid(id); assert(n, `${id} drawn`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, t); t = await draw(); t = await draw(); await w.frame(); await w.frame(16); t = await draw(); };
  if (sid("settings-section-map")) await click("settings-section-map");
  const k = w.h.sharedWrites.length, c0 = w.h.clock;
  await click("settings-rowlife-more");
  assert.equal(w.h.shared.get("comet.rowlife"), 3.5, "(the settings window: one step longer, 3.5 s)");
  assert.deepEqual(w.h.sharedWrites.slice(k).map(x => x[0]), ["comet.rowlife.steps", "comet.rowlife.floor", "comet.rowlife"], "the change and the floor written before it (ROWLIFE-2C2: the change first)");
  assert.deepEqual(w.h.shared.get("comet.rowlife.steps"), [[c0, null, 3]], "the change: at the click, from 3 s, no floor before it");
  assert(c0 >= O.at(6) && w.h.shared.get("comet.rowlife.floor") === c0 - 3000, "the floor: the click's time (6 s) less 3 s");
  await w.frame(100);
  assert.deepEqual(drawnFiles(), ["src/four.rs"], `no row that died comes back (${drawnFiles()})`);
  await S.closeCopy(win);
  noErrors(w);
  pass("f: the settings window's Row life writes the floor with the setting (6 s less 3 s): no dead row comes back");
}

// ---- g. the readers outside the tree: the files Inspector's own files, a busy row's list, the hover's links, the chips'
// ---- counts and lens, the ⚠ count's lives, History's moment and let-go --------------------------------------------------
if (on("g")) {
  const F = RL.floorAt(undefined, s(6), 3);
  // (A layout's few fields these readers take: Row life, the floor, the clock, the rows.)
  const Lof = (now, rows = new Map()) => ({ mode: "tree", rowlife: 10, floor: F, now, rowOf: rows, rows: [], places: null });
  const out = [{ path: "~/.cargo/old.rlib", did: "read", last: s(0), who: [["cargo", "read", 1, s(0)]] }, { path: "~/.cargo/new.rlib", did: "read", last: s(5), who: [["cargo", "read", 1, s(5)]] }];
  const pic = { at: s(6), procs: [{ id: "cargo", name: "cargo", running: true }], files: [], outside: out, alerts: [] };
  const own = new Set(out.map(e => e.path)), L = Lof(s(6));
  // files.js filesAll: the programs' own files' rows while they live.
  const rows = FI.filesAll(L, pic, [], { folded: own });
  assert.deepEqual(rows.map(r => r.path), ["~/.cargo/new.rlib"], `the files Inspector's own files: the 0 s one stays dead (${rows.map(r => r.path)})`);
  // point.js touchesOf: the hover's links to the own files that live.
  const T = PT.touchesOf(L, pic, null, own);
  assert.deepEqual([...T.by.keys()], ["~/.cargo/new.rlib"], `the hover's links: only the live own file (${[...T.by.keys()]})`);
  // list.js busyEntries: a busy row's list (its live files).
  const sp = { abs: p => p.startsWith("~/") ? `${HOME}/${p.slice(2)}` : p, show: a => a.startsWith(`${HOME}/`) ? `~/${a.slice(HOME.length + 1)}` : a };
  const busy = { busy: { count: 2 }, real: `${HOME}/.cargo`, members: out.map(e => e.path) };
  const list = LI.busyEntries(busy, { ...L, places: sp }, pic);
  assert.deepEqual(list.map(e => e.real), [`${HOME}/.cargo/new.rlib`], `a busy row's list: only the live file (${list.map(e => e.real)})`);
  // tabs.js: the chips' counts kept (LiveCounts), afresh (liveKindCounts), the lens's bright processes at a click
  // (brightUnder), the ⚠ count's lives without a layout (entryLives).
  const C = new TB.LiveCounts(), n = C.take(pic, s(6), 10000, null, F);
  assert.deepEqual([n.read, TB.liveKindCounts(pic, s(6), 10000, F).read], [1, 1], `the chips: 1 read, the 0 s one dead (${JSON.stringify(n)})`);
  assert(C.lives("~/.cargo/new.rlib", s(6)) && !C.lives("~/.cargo/old.rlib", s(6)), "the ⚠ count's lives as of the layout");
  const C2 = new TB.LiveCounts(), lg = { ix: 5, n: 1, dup: false, changed: [], gone: [] };
  assert.equal(C2.take(pic, s(6), 3000, lg, -Infinity).read, 1, "(Row life 3 s, no floor: the 5 s read counts)");
  assert.equal(C2.take(pic, s(6), 3000, lg, s(5.5)).read, 0, "a floor moved with Row life the same, the same picture and log: the counts made afresh (the 5 s read dead too)");
  const two = { ...pic, outside: [{ ...out[1], who: [["old", "read", 1, s(0)], ["cargo", "read", 1, s(5)]] }] };
  const C3 = new TB.LiveCounts();
  C3.take(two, s(6), 10000, null, F);
  assert.deepEqual([...C3.brightUnder(LE.lensOf(["read"]), s(6), 10000, F)], ["cargo"], "a chip's click: only the live touch's process bright (its cable kept)");
  const alerted = { ...pic, alerts: [{ path: "~/.cargo/old.rlib", kind: "read" }, { path: "~/.cargo/new.rlib", kind: "read" }] };
  const lv = TB.entryLives(alerted, s(6), 10000, F);
  assert(lv("~/.cargo/new.rlib") && !lv("~/.cargo/old.rlib"), "the ⚠ count's lives without a layout: the 0 s file dead");
  // history.js filesAt: a live process's moment (its files in its last Row life), from the floor on.
  const by = new Map(out.map(e => [e.path, e])), pr = { id: "cargo", files: out.map(e => [e.path, 1, e.last]) };
  assert.deepEqual(HI.filesAt(pr, by, s(6), 10000, F).files.map(f => f.path), ["~/.cargo/new.rlib"], "a live process's moment: only the files whose rows live");
  // history.js History.take: a raise takes no let-go row back; a change of the floor alone looks at every entry again.
  const Hs = new HI.History(), sp1 = { files: [], outside: out.slice(0, 1), procs: [] };
  Hs.take("s", sp1, s(3.5), { keep: 300, life: 3 });
  const got = () => [...(Hs.space("s").files.keys())];
  assert.deepEqual(got(), ["~/.cargo/old.rlib"], "(History: the 0 s file let go at 3 s)");
  Hs.take("s", sp1, s(6), { keep: 300, life: 10, floor: F });
  assert.deepEqual(got(), ["~/.cargo/old.rlib"], `History: raised to 10 s, the let-go row isn't taken back (${got()})`);
  const H2 = new HI.History(), sp2 = { files: [], outside: out.slice(1), procs: [] };
  H2.take("s", sp2, s(6), { keep: 300, life: 3 });
  assert.equal(H2.space("s").files.size, 0, "(History: the 5 s file above the line at 6 s)");
  H2.take("s", sp2, s(6.1), { keep: 300, life: 3, floor: s(5.5) });
  assert.deepEqual([...H2.space("s").files.keys()], ["~/.cargo/new.rlib"], "History: a floor moved with Row life the same looks at every entry again (the 5 s file let go)");
  pass("g: the readers outside the tree take the floor: the files Inspector's own files, the hover's links, a busy row's list, the chips' counts kept and afresh, a chip click's bright processes, the ⚠ count's lives, a live process's moment, History's let-go");
}

// ---- h. cables and ripples follow: under a chip a process whose touches died keeps no cable after a raise; a new touch
// ---- ripples to its own row, one from before the floor to the row the tree has --------------------------------------
if (on("h")) {
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [], history: 300, size: [1800, 1100], start: false, shared: { "comet.safety": false, "comet.rowlife": 0.5 } });
  w.core.home = HOME; w.core.tmp = TMP;
  w.open();
  await w.frame(5);
  await w.resize(1800, 1100);
  const m = w.monitor(), a0 = w.h.clock + 100, at = x => a0 + x * 1000, until = async x => { while (w.h.clock < at(x)) await w.frame(Math.min(50, at(x) - w.h.clock)); };
  const cab = () => m.flow?.cables?.find(c => c.id === "cat") ?? null;
  // (cat reads a.rs at 0 s and writes it at 0.8 s, running: its cable stays REST_MS (3 s) after its touch; zed reads z.rs at
  // 0 s, running; Row life 0.5 s; the read chip alone on.)
  const T1 = [["src/a.rs", at(0), "cat"], ["src/z.rs", at(0), "zed"]], T2 = [...T1, ["src/a.rs", at(0.8), "cat", "write"]];
  await until(0);
  w.core.push(picOf(1, at(0), T1, { running: ["cat", "zed"], places: { cat: [["src/a.rs", "read", at(0)]], zed: [["src/z.rs", "read", at(0)]] } }));
  await until(0.2);
  await w.click("top-kind:read");
  await w.frame(16);
  assert(cab() && cab().kTo === 1 && m.L.bright?.has("cat"), `(read alone, a.rs read alive: cat's cable on: ${cab()?.kTo})`);
  await until(0.8);
  w.core.push(picOf(2, at(0.8), T2, { running: ["cat", "zed"], places: { cat: [["src/a.rs", "write", at(0.8)]] } }));
  await until(1);
  assert(cab() && cab().kTo === 0, `(a.rs's read dead at 0.5 s: under read alone cat's cable out: ${cab()?.kTo})`);
  for (let i = 0; i < 5; i++) await w.click("rowlife-more");
  await w.frame(16);
  assert.equal(m.L?.rowlife, 3, "(Row life 3 s)");
  assert.deepEqual(fileRows(m.L), [], `raised to 3 s at 1 s, read alone: a.rs's read (0 s) and z.rs (0 s) stay dead (${fileRows(m.L)})`);
  assert(!m.L.bright?.has("cat") && cab()?.kTo === 0, `cables follow: cat, whose read died, isn't bright and its cable stays out (${[...(m.L.bright ?? [])]}, ${cab()?.kTo})`);
  // (A chip's click lights the lens's processes in its first turn from the chips' counts (main.js chipClick): read off, then
  // read alone again.)
  const lit = [], lt = m.flow.lensTargets.bind(m.flow);
  m.flow.lensTargets = (lens, bright, now) => { lit.push(bright ? [...bright] : null); return lt(lens, bright, now); };
  await w.click("top-kind:read");
  assert.deepEqual(fileRows(m.L), ["a.rs"], `(every kind on: a.rs by its live write: ${fileRows(m.L)})`);
  await w.click("top-kind:read");
  assert(lit.length >= 2 && Array.isArray(lit.at(-1)) && !lit.at(-1).includes("cat"), `a chip's click: cat isn't lit in its first turn either (${JSON.stringify(lit)})`);
  assert(!m.L.bright?.has("cat") && cab()?.kTo === 0, "and after it");
  m.flow.lensTargets = lt;
  // (A live process's moment: its files in its last Row life, from the floor on.)
  const M = m.momentOf("zed");
  assert(M && M.live && M.files.length === 0, `a live process's moment: zed's z.rs (0 s) isn't among its files (${JSON.stringify(M?.files?.map(f => f.path))})`);
  // (A picture at 1.3 s: cat's touches since, c.rs at 0.1 s (before the floor at 0.5 s: dead) and b.rs at 1.2 s.)
  await until(1.3);
  w.core.push(picOf(3, at(1.3), [...T2, ["src/c.rs", at(0.1), "cat"], ["src/b.rs", at(1.2), "cat"]], { running: ["cat", "zed"], places: { cat: [["src/c.rs", "read", at(0.1)], ["src/b.rs", "read", at(1.2)]] } }));
  await w.frame(50); await w.frame(16);
  assert.deepEqual(fileRows(m.L), ["b.rs"], `(the tree under read alone: b.rs: ${fileRows(m.L)})`);
  const keys = (m.flow?.ripples ?? []).map(r => r.key);
  assert(keys.some(k => k.endsWith("b.rs")) && !keys.some(k => k.endsWith("c.rs")), `ripples follow: one to b.rs's row, none to c.rs's (dead) (${keys})`);
  noErrors(w);
  pass("h: cables and ripples follow the tree: under a chip, a process whose touch died before a raise keeps no cable (the layout's and a chip click's first turn); a live process's moment from the floor on; a new touch ripples to its own row, one from before the floor to the row the tree has");
}

// ---- i. the ⚠ count's lives without a tree layout's counts (main.js alertCount's fallback) take the floor ------------
if (on("i")) {
  const O = await owners(), { w, m, until, step } = O;
  await until(0);
  w.core.push({ ...O.pic(1, 0, LS0), alerts: [{ path: "README.md", proc: "ls", at: O.at(0) }], unseen: 0 });
  await until(6);
  await step(1, 14);
  assert.equal(m.alertCount(), 0, "(with the layout: README.md's row is dead, its seen alert counts nothing)");
  const L0 = m.L;
  m.L = null; m.alertsFor = null;
  const n = m.alertCount();
  m.L = L0; m.alertsFor = null;
  assert.equal(n, 0, `without a tree layout: the same (${n})`);
  noErrors(w);
  pass("i: the ⚠ count without a tree layout's counts takes the floor: a seen alert's dead row counts nothing after a raise");
}

// ---- j. (ROWLIFE-2C2, the review's findings A and H) a change while the floor is from the future: the stepper's floor
// ---- replaces it, so no dead row comes back ------------------------------------------------------------------------
if (on("j")) {
  // (The floor written a day ahead (a clock that was ahead, set back since): every reader takes it as none.)
  const w0 = await owners({ shared: { "comet.rowlife.floor": 1796731733998 + 86_400_000 } }), { w, m, until, drawnFiles, live, step, pic, at } = w0;
  assert(w.h.shared.get("comet.rowlife.floor") > at(3600), "(the floor from the future)");
  await until(0); w.core.push(pic(1, 0, LS0));
  await until(3.3);
  assert.deepEqual(drawnFiles(), [], "(ls's rows gone at 3 s)");
  await until(4); w.core.push(pic(2, 4, [...LS0, AT4]));
  await until(6);
  await step(1, 14);
  assert.equal(text(w.byId("rowlife-value")), "10 s", "(the stepper reads 10 s)");
  await w.frame(16);
  assert.deepEqual([drawnFiles(), live()], [["src/four.rs"], ["src/four.rs"]], `raised to 10 s with a floor from the future: no row that died comes back (${drawnFiles()})`);
  assert.equal(w.h.shared.get("comet.rowlife.floor"), at(3), "the floor from the future replaced by the change's: 6 s less 3 s");
  assert.deepEqual([m.counts().read, m.counts().write], [1, 0], "the chips: the 4 s read alone");
  noErrors(w);
  pass("j: a change of Row life while the floor is from the future (a clock set back) puts this change's floor in its place: no dead row comes back");
}

// ---- k. (ROWLIFE-2C2, the review's finding C) an ended process's files by the rule at its end: vim reads config.toml at
// ---- 0 s, its row dies at 3 s, Row life is raised to 10 s at 6 s, vim writes notes.md at 7 s and ends at 8 s: its History
// ---- entry, its "+N" and its moment list notes.md alone; cat, which read a.txt at 1 s and ended at 2 s, before the
// ---- change, keeps a.txt (alive at its end), in its moment and in a History that first takes it after the change ------
if (on("k")) {
  const CFG = ["config.toml", s(0), "vim"], NOTES = ["notes.md", s(7), "vim", "write"], CAT = ["a.txt", s(1), "cat"];
  // ((MOD-2C3, REV-ROWLIFE2 finding 5) And ls, which read b.txt at 0 s and ended at 3.5 s, b.txt dead then under Row life
  // 3 s (alive under today's 10 s): its moment lists nothing.)
  const LS = ["b.txt", s(0), "ls"];
  for (const history of [300, 0]) {
    const O = await owners({ history }), { w, m, until, step } = O;
    const tt = list => list.map(([p, t, id, did]) => [p, O.a0 + (t - T0), id, did]);
    // (VIM running until ENDED (s, null: running); cat ended at 2 s.)
    const P = (seq, x, list, ended = null) => {
      const p = picOf(seq, O.at(x), tt(list), { running: ended === null ? ["vim"] : [] });
      for (const q of p.procs) { if (q.id === "cat") q.ended = O.at(2); if (q.id === "ls") q.ended = O.at(3.5); if (q.id === "vim" && ended !== null) q.ended = O.at(ended); }
      return p;
    };
    const paths = M => (M?.files ?? []).map(f => f.path).sort();
    await until(0); w.core.push(P(1, 0, [CFG, LS]));
    await until(1); w.core.push(P(2, 1, [CFG, CAT, LS]));
    await until(3.3);
    assert.deepEqual(paths(m.momentOf("vim")), [], `(${history}: vim's config.toml dead at 3 s)`);
    assert.deepEqual(paths(m.momentOf("cat")), ["a.txt"], `(${history}: cat's moment, ended at 2 s: a.txt)`);
    await until(6);
    await step(1, 14);
    assert.equal(m.L?.rowlife, 10, "(raised to 10 s)");
    await until(7); w.core.push(P(3, 7, [CFG, CAT, LS, NOTES]));
    await until(8); w.core.push(P(4, 8, [CFG, CAT, LS, NOTES], 8));
    await until(8.6);
    const V = m.momentOf("vim");
    assert(V && !V.live, `(${history}: vim ended)`);
    assert.deepEqual([paths(V), V.more ?? 0], [["notes.md"], 0], `History ${history}: vim ended after the raise: its moment lists notes.md alone, config.toml (dead at the change) neither listed nor counted (${paths(V)}, +${V.more})`);
    assert.deepEqual(paths(m.momentOf("cat")), ["a.txt"], `History ${history}: cat, ended before the raise, keeps a.txt, alive at its end (${paths(m.momentOf("cat"))})`);
    assert.deepEqual(paths(m.momentOf("ls")), [], `History ${history}: ls, ended at 3.5 s before the raise, lists b.txt (0 s) neither: dead at its end under the Row life then, whatever today's (${paths(m.momentOf("ls"))})`);
    noErrors(w);
  }
  // (History first taking cat after two changes (a window opened again, a view that was off screen): the rule at its end.)
  const S2 = RL.stepsAt(RL.stepsAt(undefined, s(6), undefined, 3), s(7), RL.floorAt(undefined, s(6), 3), 3.5), F2 = RL.floorAt(RL.floorAt(undefined, s(6), 3), s(7), 3.5);
  const pk = { procs: [{ id: "cat", name: "cat", running: false, started: s(0.5), ended: s(2), count: 1, files: [["a.txt", 1, s(1)], ["old.txt", 1, s(-1.5)]] }],
    files: [{ path: "a.txt", did: "read", last: s(1), who: [["cat", "read", 1, s(1)]] }, { path: "old.txt", did: "read", last: s(-1.5), who: [["cat", "read", 1, s(-1.5)]] }], outside: [] };
  const Hk = new HI.History();
  Hk.take("s", pk, s(9), { keep: 300, life: 4, floor: F2, steps: RL.stepsOf(S2, s(9)) });
  const e = Hk.space("s").procs.get("cat");
  assert.deepEqual([e?.files.map(f => f.path), e?.more], [["a.txt"], 0], `History taking cat (ended at 2 s) after two changes: a.txt, alive at its end, kept; old.txt, dead then, not (${JSON.stringify(e?.files.map(f => f.path))})`);
  // (zed, running, read cfg.toml at 0 s and wrote z.md at 7 s; a raise to 10 s at 6 s; gone from the picture at 8.5 s with no
  // end: its entry by the rule when it was last seen, 7.5 s.)
  const zf = [{ path: "cfg.toml", did: "read", last: s(0), who: [["zed", "read", 1, s(0)]] }, { path: "z.md", did: "write", last: s(7), who: [["zed", "write", 1, s(7)]] }];
  const zp = { procs: [{ id: "zed", name: "zed", running: true, started: s(-1), ended: null, count: 1, files: [["cfg.toml", 1, s(0)], ["z.md", 1, s(7)]] }], files: zf, outside: [] };
  const Hz = new HI.History(), S6 = RL.stepsOf(RL.stepsAt(undefined, s(6), undefined, 3), s(9)), F6 = RL.floorAt(undefined, s(6), 3);
  Hz.take("s", zp, s(7.5), { keep: 300, life: 10, floor: F6, steps: S6 });
  Hz.take("s", { procs: [], files: zf, outside: [] }, s(8.5), { keep: 300, life: 10, floor: F6, steps: S6 });
  const z = Hz.space("s").procs.get("zed");
  assert.deepEqual([z?.files.map(f => f.path), z?.more], [["z.md"], 0], `zed, gone from the picture after the raise: z.md alone, cfg.toml (dead at the change) neither listed nor counted (${JSON.stringify(z?.files.map(f => f.path))}, +${z?.more})`);
  pass("k: an ended process's files by the rule at its end: one that ended after a raise lists only the rows alive then (its moment, History, +N), one that ended before keeps the rows alive at its end, however many changes came since");
}

// ---- l. (ROWLIFE-2C2, the review's finding E) History dates a row by its real death: ls's row (0 s, Row life 3 s), a 🧹
// ---- at 1 s, no look until after a raise at 5 s: below the line, dated 3 s; a lowering at 8 s kills the 4 s row at 8 s,
// ---- after a 🧹 at 7.5 s: below the line; a row dead 9 s ago is kept by a History of 10 s -----------------------------
if (on("l")) {
  const ls = { procs: [], files: [{ path: "x.rs", did: "read", last: s(0), who: [["ls", "read", 1, s(0)]] }], outside: [] };
  const S5 = RL.stepsOf(RL.stepsAt(undefined, s(5), undefined, 3), s(6)), F5 = RL.floorAt(undefined, s(5), 3);
  for (const looked of [true, false]) {
    const Hl = new HI.History();
    if (looked) Hl.take("s", ls, s(0.5), { keep: 300, life: 3 });
    Hl.clear(["s"], s(1));
    Hl.take("s", ls, s(6), { keep: 300, life: 10, floor: F5, steps: S5 });
    const h = Hl.space("s").files.get("x.rs");
    assert.equal(h?.moved, s(3), `History ${looked ? "that looked at the row alive" : "that never saw it alive"}, first taking it after a raise: dated at its death (3 s), after the 🧹 at 1 s, so below the line (${h ? (h.moved - T0) / 1000 : "none"})`);
  }
  {
    const Hl = new HI.History();
    Hl.take("s", ls, s(12), { keep: 10, life: 10, floor: F5, steps: S5 });
    assert(Hl.space("s").files.has("x.rs"), "dead at 3 s, first taken at 12 s by a History of 10 s: kept (9 s ago)");
  }
  // (Through the monitor: Row life 10 s; four.rs read at 4 s; the 🧹 at 7.5 s; lowered to 3 s at 8 s by another window's
  // stepper, 14 quick clicks there (its writes as rowLifeStep makes them), so this view takes no look while it dies; its
  // own stepper takes one after each click.)
  const O = await owners({ shared: { "comet.rowlife": 10 } }), { w, m, until, hist, drawnFiles, pic } = O;
  await until(4); w.core.push(pic(1, 4, [AT4]));
  await until(7.5);
  assert.deepEqual(drawnFiles(), ["src/four.rs"], "(the 4 s row alive)");
  await w.click("tree-clear");
  await until(8);
  { const sh = w.h.shared, c = w.h.clock; let L = 10;
    for (let i = 0; i < 14; i++) { S.setShared("comet.rowlife.steps", RL.stepsAt(sh.get("comet.rowlife.steps"), c, sh.get("comet.rowlife.floor"), L)); S.setShared("comet.rowlife.floor", RL.floorAt(sh.get("comet.rowlife.floor"), c, L)); S.setShared("comet.rowlife", L -= 0.5); } }
  // (This copy draws, sees the setting and lays out again a turn on, as Herdr draws each copy.)
  for (let i = 0; i < 4; i++) { S.draw(w.root); await S.advance(0); await S.settle(); await w.frame(16); }
  assert.equal(m.L?.rowlife, 3, "(lowered to 3 s)");
  assert.deepEqual(drawnFiles(), [], "(the 4 s row gone at once)");
  const four = m.F.hist.find(h => h.path === "src/four.rs");
  assert(four && Math.abs(four.moved - O.at(8)) < 400, `lowered at 8 s after the 🧹 at 7.5 s: the 4 s row below the line, dated at the change (${four ? (four.moved - O.at(0)) / 1000 : "none"}; ${hist()})`);
  noErrors(w);
  pass("l: History dates a row by its real death: a row dead before a raise and not looked at since is dated at its death (after a 🧹 before it: below the line; a History of 10 s keeps it 10 s), a lowering's rows at the change (after a 🧹 just before it: below the line)");
}

// ---- m. (ROWLIFE-2C2, the review's finding H) the 🧹 with a raise: rows it cleared never come back, below the line or
// ---- above; the chips' counts kept by their log count a file's older kind only after the floor -----------------------
if (on("m")) {
  const O = await owners(), { w, m, until, drawnFiles, hist, step, pic } = O;
  await until(0); w.core.push(pic(1, 0, LS0));
  await until(3.3);
  assert.deepEqual(hist(), sorted(["Cargo.toml", "README.md", "src/main.rs"]), "(ls's rows below the line at 3 s)");
  await until(4);
  await w.click("tree-clear");
  await w.frame(16);
  assert.deepEqual(hist(), [], "(the 🧹 at 4 s: none below the line)");
  await until(6);
  await step(1, 14);
  // (A picture each second or so, as comet-core sends while things happen: cat reads x.rs, a file of its own.)
  let seq = 2;
  for (const x of [6.2, 7, 8, 9, 10, 10.5, 11, 12, 13]) {
    await until(x);
    if (Number.isInteger(x)) w.core.push(pic(seq++, x, [...LS0, ["src/x.rs", s(x), "cat"]]));
    await w.frame(16);
    assert.deepEqual([drawnFiles(), hist()], [[], []], `raised to 10 s after the 🧹: ls's rows come back neither on the tree nor below the line (${x} s: ${drawnFiles()} | ${hist()})`);
  }
  noErrors(w);
  // (The chips' counts kept from picture to picture (LiveCounts, by the visible set's log): a file read at 0 s and written
  // at 7 s, changed in the log's picture: its read (before the floor at 3 s) never counts.)
  const F = RL.floorAt(undefined, s(6), 3), e0 = { path: "src/y.rs", did: "read", last: s(0), who: [["old", "read", 1, s(0)]] };
  const e1 = { path: "src/y.rs", did: "write", last: s(7), who: [["old", "read", 1, s(0)], ["vim", "write", 1, s(7)]] };
  const C = new TB.LiveCounts(), lg = n => ({ ix: 9, n, dup: false, changed: n > 1 ? [{ p: e1.path, e: e1 }] : [], gone: [] });
  const c1 = C.take({ files: [e0], outside: [] }, s(6.5), 10000, lg(1), F);
  assert.deepEqual([c1.read, c1.write], [0, 0], "(at 6.5 s: the 0 s read dead)");
  const c2 = C.take({ files: [e1], outside: [] }, s(7.5), 10000, lg(2), F);
  assert.deepEqual([c2.read, c2.write], [0, 1], `the chips' counts kept by the log: the file's 7 s write counts, its 0 s read (before the floor) doesn't (${JSON.stringify(c2)})`);
  assert.deepEqual([TB.liveKindCounts({ files: [e1], outside: [] }, s(7.5), 10000, F).read], [0], "(as the counts made afresh)");
  // (A chip's click lights the lens's processes from these records (brightUnder): a read exactly at the floor, on a file
  // alive by its write, lights no process under the read chip (the review's note on RL-18).)
  const e2 = { path: "src/q.rs", did: "write", last: s(7), who: [["old", "read", 1, F], ["vim", "write", 1, s(7)]] }, C4 = new TB.LiveCounts();
  C4.take({ files: [e2], outside: [] }, s(7.5), 10000, null, F);
  assert.deepEqual([...C4.brightUnder(LE.lensOf(["read"]), s(7.5), 10000, F)], [], "a chip's click: a read at the floor's very ms lights nothing");
  pass("m: the 🧹 with a raise: the rows it cleared come back neither on the tree nor below the line; the chips' counts kept by their log count an older kind only after the floor");
}

// ---- n. (ROWLIFE-2C2, the review's findings B and H) a background space's History (its pictures from the space's one
// ---- poll, the index shared by every view: history.js SpaceIndex): a floor moved with Row life back at its value (3 to
// ---- 0.5 s and back to 3 s between two polls) lets the rows it killed go at once, dated at their death ----------------
if (on("n")) {
  const pic = { procs: [], files: [{ path: "src/b.rs", did: "read", last: s(5), who: [["cat", "read", 1, s(5)]] }], outside: [] };
  const X = new HI.SpaceIndex(), Hb = new HI.History();
  Hb.take("bg", pic, s(6), { keep: 300, life: 3, index: X, n: 1 });
  assert.equal(Hb.space("bg").files.size, 0, "(the 5 s read alive at 6 s: above the line)");
  // (Two clicks between the polls: 3 to 0.5 s at 6.2 s, back to 3 s at 6.3 s, as rowLifeStep writes them.)
  let st = RL.stepsAt(undefined, s(6.2), undefined, 3), fl = RL.floorAt(undefined, s(6.2), 3);
  st = RL.stepsAt(st, s(6.3), fl, 0.5); fl = RL.floorAt(fl, s(6.3), 0.5);
  assert.equal(fl, s(5.8), "(the floor at 5.8 s)");
  Hb.take("bg", pic, s(6.5), { keep: 300, life: 3, floor: fl, steps: RL.stepsOf(st, s(6.5)), index: X, n: 2 });
  const h = Hb.space("bg").files.get("src/b.rs");
  assert.equal(h?.moved, s(6.2), `a background space after a floor moved with Row life back at its value: the 5 s read let go at once, dated at its death (6.2 s: under 0.5 s) (${h ? (h.moved - T0) / 1000 : "still above the line"})`);
  pass("n: a background space's History (its shared index) takes the floor: a floor moved with Row life back at its value lets the rows it killed go at once, dated at their death");
}

// ---- o. (ROWLIFE-2C2, the review's finding D) touches in flight at a quick run of raises: Row life 0.5 s, comet-core
// ---- 1.5 s behind, six clicks to 3.5 s (the floor 0.5 s before them, the late threshold 1.75 s): a touch made 0.1 s
// ---- before the floor and arriving 0.9 s after the clicks is handed on late, so it shows; not in a Book's first picture
if (on("o")) {
  const CH = await import(modFile("changes")), { changesSeries } = await import("./fakecore.mjs"), key = CH.unfoldKey([]);
  const sp = { id: "sp", name: "sp", folder: SPF };
  const P = (seq, at, files, more = {}) => ({ comet: 1, kind: "picture", seq, at, run: 1, space: sp, procs: [], files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0, ...more });
  const E = (path, did, t) => ({ path, did, last: t, score: 1, who: [["cat", did, 1, t]] });
  const now = Date.now(), C = now - 900, F = C - 500, t = C - 600, life = 3500;
  const Z = changesSeries(), build = p => Z.build(JSON.parse(JSON.stringify(p)), p.at);
  // (The rule as main.js hands it: the floor, the change at C from 0.5 s (six clicks at once: one change kept).)
  const rule = () => ({ rowlife: life / 1000, floor: F, steps: [[C, null, 0.5]] }), B = new CH.Book(null, () => life, null, rule);
  const p1 = build(P(1, now - 3000, [E("src/a.rs", "read", now - 60_000)]));
  B.whole({ ...JSON.parse(JSON.stringify(p1)), kind: "picture", behind_ms: 1500 }, key); B.warm(1e9);
  build(P(2, now, [E("src/a.rs", "read", now - 60_000), E("src/b.rs", "write", t), E("src/c.rs", "read", now - 4000)]));
  const ch = JSON.parse(JSON.stringify(Z.changes(1, 2))); ch.behind_ms = 1500;
  const pic = B.apply(ch, key), b = pic?.files.find(x => x.path === "src/b.rs"), c = pic?.files.find(x => x.path === "src/c.rs");
  assert(pic && b && c, `(applied: ${B.why})`);
  assert(b.real === t && b.last >= now, `a touch new in the picture, at or below the floor: handed on late, timed by its arrival (real ${b.real === t}, last - now ${b.last - now})`);
  assert(c.real === undefined && c.last === now - 4000, "one older than the lag and 2 s: no late one");
  {
    // (comet-core not behind: a touch from before the floor isn't late by the threshold of the Row life it was made under
    // (section h's c.rs): dead, as the rule says.)
    const B0 = new CH.Book(null, () => life, null, rule);
    B0.whole({ ...JSON.parse(JSON.stringify(p1)), kind: "picture", behind_ms: 0 }, key); B0.warm(1e9);
    const ch0 = JSON.parse(JSON.stringify(Z.changes(1, 2))); ch0.behind_ms = 0;
    const p0 = B0.apply(ch0, key);
    assert.equal(p0?.files.find(x => x.path === "src/b.rs")?.real, undefined, "comet-core not behind: the touch from before the floor isn't late");
  }
  const L = TR.treeLayout(pic, { now, rowlife: life / 1000, floor: F });
  assert.deepEqual(fileRows(L), ["b.rs"], `it shows on the tree (${fileRows(L)})`);
  // (A Book's first picture with the same touch: every entry is new to the Book (a view opened or a space switched to just
  // then, rows another Book saw die among them): not handed on by the floor.)
  const B2 = new CH.Book(null, () => life, null, rule), w2 = B2.whole({ ...JSON.parse(JSON.stringify(Z.S.built.get(2).pic)), kind: "picture", behind_ms: 1500 }, key);
  assert.equal(w2.files.find(x => x.path === "src/b.rs")?.real, undefined, "a Book's first picture: a touch at or below the floor isn't handed on late (only by the late threshold)");
  // (Through the monitor: Row life 0.5 s, comet-core 1.5 s behind; six clicks on › at 6 s; a picture at 6.9 s with a read
  // of b.rs made at 5.35 s, before the floor (5.5 s).)
  {
    const O = await owners({ shared: { "comet.rowlife": 0.5 } }), { w, m, until, drawnFiles, pic, step } = O;
    const lagged = (seq, x, list) => ({ ...pic(seq, x, list), behind_ms: 1500 });
    await until(0); w.core.push(lagged(1, 0, LS0));
    await until(6);
    await step(1, 6);
    assert.equal(m.L?.rowlife, 3.5, "(raised to 3.5 s)");
    await until(6.9); w.core.push(lagged(2, 6.9, [...LS0, ["src/four.rs", s(5.35), "cat"]]));
    await until(7.2);
    assert.deepEqual(drawnFiles(), ["src/four.rs"], `the monitor: a touch in flight at the clicks (made before the floor, arriving after) shows (${drawnFiles()})`);
    noErrors(w);
  }
  pass("o: a touch in flight at a quick run of raises (new in the picture, at or below the floor, within the lag and 2 s) is handed on late, so it shows, in the Book and in the monitor; an older one or a Book's first picture's isn't");
}

// ---- p. (ROWLIFE-2C2, the review's finding F) the tree's hot loops judge each entry inline: no rowlife.js call per entry
// ---- (alive() made about six calls a check, a quarter of the whole entries' way in an interpreter) ---------------------
if (on("p")) {
  const fs = await import("node:fs"), os = await import("node:os"), path = await import("node:path"), { fileURLToPath, pathToFileURL } = await import("node:url");
  // (The mod's modules copied with rowlife's alive and floorFor counting their calls.)
  const from = path.dirname(fileURLToPath(modFile("tree"))), dir = fs.mkdtempSync(path.join(os.tmpdir(), "rl2c2-calls-"));
  try {
    fs.cpSync(from, dir, { recursive: true });
    const rp = path.join(dir, "rowlife.mjs");
    let src = fs.readFileSync(rp, "utf8");
    src = src.replace("export const alive = (t, now, L) =>", "export const alive = (t, now, L) => (globalThis.__rlCalls++, 0) ||").replace("export const floorFor = (v, now) => {", "export const floorFor = (v, now) => { globalThis.__rlCalls++;");
    assert(src.includes("__rlCalls++, 0)") && src.includes("{ globalThis.__rlCalls++;"), "(the counting copy made)");
    fs.writeFileSync(rp, src);
    const T2 = await import(pathToFileURL(path.join(dir, "tree.mjs")).href + "?calls");
    // (2,000 files read at 0 s, dead at 20 s with Row life 10 s, the floor at 1 s; one read at 15 s.)
    const N = 2000, files = [];
    for (let i = 0; i < N; i++) files.push({ path: `src/m${i % 40}/f${i}.rs`, did: "read", last: s(0), score: 1, who: [["cat", "read", 1, s(0)]] });
    files.push({ path: "src/live.rs", did: "read", last: s(15), score: 1, who: [["cat", "read", 1, s(15)]] });
    const dirs = [...new Set(files.flatMap(e => { const out = []; for (let i = e.path.indexOf("/"); i > 0; i = e.path.indexOf("/", i + 1)) out.push(e.path.slice(0, i)); return out; }))].map(d => ({ path: d, folder: true }));
    const pic = { comet: 1, kind: "picture", seq: 1, run: 7, at: s(20), space: { ...SPACE, always: false, open: true }, procs: [{ id: "cat", name: "cat", argv: ["cat"], parent: null, running: true, started: s(-1), ended: null, count: 1, at: "src/live.rs", files: [["src/live.rs", 1, s(15)]], terminal: "t1", pid: 300 }], files: [...dirs, ...files], outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 };
    for (const [way, V] of [["index", null], ["whole", { lit: null, held: new Set(["/nowhere"]), gray: false }]]) {
      globalThis.__rlCalls = 0;
      const L = T2.treeLayout(pic, { now: s(20), rowlife: 10, floor: s(1), visible: V });
      assert.deepEqual(fileRows(L), ["live.rs"], `(${way}: the live row alone: ${fileRows(L).length})`);
      assert(globalThis.__rlCalls < 20, `${way}: the tree's loop judges ${N} entries with no rowlife.js call each (${globalThis.__rlCalls} calls)`);
      // (The rule written out as alive() reads it: a touch at the floor is dead, one a millisecond after it alive.)
      const edge = { ...pic, files: [{ path: "src", folder: true }, { path: "src/at.rs", did: "read", last: s(1), score: 1, who: [["cat", "read", 1, s(1)]] }, { path: "src/after.rs", did: "read", last: s(1) + 1, score: 1, who: [["cat", "read", 1, s(1) + 1]] }] };
      assert.deepEqual(fileRows(T2.treeLayout(edge, { now: s(5), rowlife: 10, floor: s(1), visible: V })), ["after.rs"], `${way}: a touch at the floor dead, one after it alive`);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); delete globalThis.__rlCalls; }
  pass("p: the tree's index and whole entries' ways judge every entry inline, with no call into rowlife.js per entry");
}

// ---- q. (MOD-2C3, the late rule: changes.js above lateStore) in the Book: REV-ROWLIFE2's finding 1 (a touch in flight
// ---- across a lowering and a raise shows: three cases; one dead before any click stays dead), its finding 4 (a path drawn
// ---- on time that leaves and comes back stays dead; a late row that does keeps its arrival; the records and seen bounded),
// ---- its finding 5 (floorOn's lag term, lateProc with the floor's way), MERGE-2M2a §5 (a cut's drop and a new Book of a
// ---- known space take the floor's way, a store that knows nothing doesn't), a place handed before isn't late again, and
// ---- two views of a space sharing its store, one an answer behind
if (on("q")) {
  const CH = await import(modFile("changes"));
  const was = Date.now, T = 1_800_000_000_000;
  let clk = T;
  Date.now = () => clk;
  try {
    const ent = (path, last, v = 1) => ({ path, v, did: "read", last, score: 1, who: [["cat", "read", 1, last]] });
    const wpic = (seq, behind, files, procs = []) => ({ kind: "picture", seq, run: 1, at: clk, behind_ms: behind, files, outside: [], procs, alerts: [] });
    const fileOf = (pic, p) => pic?.files.find(x => x.path === p);
    // ((MOD-2C3b) seen's paths and pairs, keyed by pair (MOD-2C3b) or by path (7ff34cc).)
    const seenPaths = L => [...L.seen.keys()].map(k => String(k).split("\u0000")[0]), inSeen = (L, p, t) => (CH.seenOf ? CH.seenOf(L, p).includes(t) : L.seen.get(p) === t);
    // (Row life's clicks as the writers write them: [at, to s] from START s; the Book's rule as main.js hands it.)
    const rules = (start, clicks) => { let steps, floor, life = start; for (const [at, to] of clicks) { steps = RL.stepsAt(steps, at, floor, life); floor = RL.floorAt(floor, at, life); life = to; } return { steps, floor, life }; };
    const book = (st, R, life) => new CH.Book(st, () => life() * 1000, null, () => ({ rowlife: life(), floor: RL.floorFor(R().floor, Date.now()), steps: RL.stepsOf(R().steps, Date.now()) }));
    const shows = (pic, p, life, floor) => fileRows(TR.treeLayout(pic, { now: clk, rowlife: life, floor: RL.floorFor(floor, clk) })).includes(p.split("/").at(-1));
    // (1) Finding 1's three cases: the touch at t, the clicks, the lag, its arrival; each handed on late and shown.
    const inFlight = [
      ["3 s down to 1.5 s and up to 3.5 s, 1.4 s behind, arriving 2.0 s late", 3, [[100, 2.5], [200, 2], [300, 1.5], [1600, 2], [1700, 2.5], [1800, 3], [1900, 3.5]], 1400, 2000],
      ["3 s to 2.5 s just after the touch, back to 3 s 2.5 s later, arriving 2.7 s late", 3, [[100, 2.5], [2600, 3]], 1400, 2700],
      ["4 s down to 1.5 s and back up to 4 s, 1.9 s behind, arriving 3.0 s late", 4, [[100, 3.5], [200, 3], [300, 2.5], [400, 2], [500, 1.5], [2000, 2], [2100, 2.5], [2200, 3], [2300, 3.5], [2400, 4]], 1900, 3000],
    ];
    for (const [what, start, clicks, lag, late] of inFlight) {
      const t = T + 10_000, X = rules(start, clicks.map(([d, to]) => [t + d, to]));
      const B = book(null, () => X, () => X.life);
      clk = t - 1000; B.whole(wpic(1, 0, [ent("src/a.rs", T)]), "[]");
      clk = t + late;
      const pic = B.whole(wpic(2, lag, [ent("src/a.rs", T), ent("src/b.rs", t, 2)]), "[]"), b = fileOf(pic, "src/b.rs");
      assert(b?.real === t && b.last === clk && shows(pic, "src/b.rs", X.life, X.floor), `${what}: handed on late, timed by its arrival, and shown (23aa3bd: skipped: real ${b?.real === t}, shown ${shows(pic, "src/b.rs", X.life, X.floor)})`);
    }
    {
      // (One already dead under its own Row life before any click, not late by its threshold: it stays dead.)
      const t = T + 10_000, X = rules(3, [[t + 3500, 3.5]]), B = book(null, () => X, () => X.life);
      clk = t - 1000; B.whole(wpic(1, 0, [ent("src/a.rs", T)]), "[]");
      clk = t + 4000;
      const pic = B.whole(wpic(2, 1000, [ent("src/a.rs", T), ent("src/b.rs", t, 2)]), "[]");
      assert(fileOf(pic, "src/b.rs")?.real === undefined && !shows(pic, "src/b.rs", X.life, X.floor), "a touch dead under its own Row life when it came, 1 s behind: no late copy, not shown");
    }
    // (2) floorOn's lag term (finding 5): Row life 0.5 s, raised to 10 s at once 0.55 s after the touch (the floor 0.05 s
    // after it), the touch arriving 2.1 s after the floor with comet-core 1.9 s behind (under today's 2 s threshold).
    {
      const t = T + 10_000, X = rules(0.5, Array.from({ length: 19 }, (_, i) => [t + 550, 1 + i * 0.5])), B = book(null, () => X, () => X.life);
      assert(X.floor === t + 50 && X.life === 10, `(the floor ${X.floor - t} ms after the touch, Row life ${X.life} s)`);
      clk = t - 1000; B.whole(wpic(1, 0, [ent("src/a.rs", T)]), "[]");
      clk = X.floor + 2100;
      const pic = B.whole(wpic(2, 1900, [ent("src/a.rs", T), ent("src/b.rs", t, 2)]), "[]");
      assert(fileOf(pic, "src/b.rs")?.real === t && shows(pic, "src/b.rs", X.life, X.floor), "a touch arriving more than LATE_MS after the floor, within the lag and LATE_MS: handed on late and shown");
      // (lateProc with the floor's way, today's threshold not reached and no late copy: x1 read c.rs at t (in flight, at the
      // floor) and wrote it just now (on time), so c.rs's entry is no copy; the read's place is timed by its arrival.)
      const B2 = book(null, () => X, () => X.life), x1 = places => ({ id: "x1", v: 1, started: T, running: true, places, trail: [] });
      clk = t - 1000; B2.whole(wpic(1, 0, [ent("src/a.rs", T)], [x1([])]), "[]");
      clk = X.floor + 2100;
      const p2 = B2.whole(wpic(2, 1900, [ent("src/a.rs", T), ent("src/c.rs", clk - 100, 2)], [{ ...x1([["src/c.rs", "read", t], ["src/c.rs", "write", clk - 100]]), v: 2 }]), "[]");
      const pl = p2.procs.find(p => p.id === "x1")?.places ?? [], at = did => pl.find(x => x[1] === did)?.[2];
      assert(fileOf(p2, "src/c.rs")?.real === undefined && at("read") === clk && at("write") === clk - 100, `a place by the floor's way alone is timed by its arrival (its cable and ripple light), the on-time one keeps its time (${JSON.stringify(pl.map(x => [x[1], x[2] - t]))})`);
    }
    // (3) Finding 4: Row life 0.5 s; x.rs drawn on time at t + 0.1 s, dead at t + 0.5 s, gone from the picture at t + 0.7 s;
    // raised to 1 s at t + 1.0 s (the floor at t + 0.5 s); back at t + 1.4 s with the same touch, 0.3 s behind: still dead.
    {
      const t = T + 10_000;
      let X = { life: 0.5 };
      const B = book(null, () => X, () => X.life);
      clk = t - 1000; B.whole(wpic(1, 0, [ent("src/a.rs", T)]), "[]");
      clk = t + 100; let pic = B.whole(wpic(2, 0, [ent("src/a.rs", T), ent("src/x.rs", t, 2)]), "[]");
      assert(shows(pic, "src/x.rs", 0.5), "(x.rs drawn on time)");
      clk = t + 700; B.whole(wpic(3, 0, [ent("src/a.rs", T)]), "[]");
      X = rules(0.5, [[t + 1000, 1]]);
      clk = t + 1400; pic = B.whole(wpic(4, 300, [ent("src/a.rs", T), ent("src/x.rs", t, 2)]), "[]");
      assert(fileOf(pic, "src/x.rs")?.real === undefined && !shows(pic, "src/x.rs", X.life, X.floor), `a row drawn on time that died, left the picture and came back after a raise stays dead (23aa3bd: a late copy, drawn again for 1 s: real ${fileOf(pic, "src/x.rs")?.real === t})`);
    }
    {
      // (A late row that leaves and comes back keeps its arrival: Row life 3 s, 4 s behind; y.rs 3.5 s old as it comes at
      // T + 1 s, gone at T + 1.5 s, back at T + 2 s: its copy still timed T + 1 s (23aa3bd: T + 2 s, a second longer).)
      const X = { life: 3 }, B = book(null, () => X, () => X.life), Y = () => ent("src/y.rs", T - 2500, 2);
      clk = T; B.whole(wpic(1, 0, [ent("src/a.rs", T - 60_000)]), "[]");
      clk = T + 1000; const arrived = fileOf(B.whole(wpic(2, 4000, [ent("src/a.rs", T - 60_000), Y()]), "[]"), "src/y.rs")?.last;
      assert.equal(arrived, T + 1000, "(y.rs late, timed by its arrival)");
      clk = T + 1500; B.whole(wpic(3, 4000, [ent("src/a.rs", T - 60_000)]), "[]");
      assert(B.late.came.has("src/y.rs") && !seenPaths(B.late).includes("src/a.rs"), `(gone from the picture: its record kept; a.rs, a minute old, not kept as seen: ${seenPaths(B.late)})`);
      clk = T + 2000; const back = fileOf(B.whole(wpic(4, 4000, [ent("src/a.rs", T - 60_000), Y()]), "[]"), "src/y.rs");
      assert(back?.real === T - 2500 && back.last === arrived, `a late row that left and came back keeps its arrival (last ${back && back.last - T}, want ${arrived - T}; 23aa3bd: its return's)`);
      clk = T + 2500; B.whole(wpic(5, 0, [ent("src/a.rs", T - 60_000)]), "[]");
      clk = arrived + CH.LIFE_MOST_MS + 500; B.whole(wpic(6, 0, [ent("src/a.rs", T - 60_000), ent("src/z.rs", clk - 50, 3)]), "[]");
      clk += 500; B.whole(wpic(7, 0, [ent("src/a.rs", T - 60_000), ent("src/z.rs", clk - 550, 3)]), "[]");
      assert(!B.late.came.has("src/y.rs") && !seenPaths(B.late).includes("src/y.rs") && seenPaths(B.late).includes("src/z.rs"), `and its record goes LIFE_MOST_MS after its arrival, its touch from seen once out of every window (came ${[...B.late.came.keys()]}, seen ${seenPaths(B.late)})`);
    }
    {
      // (A quiet spell, then comet-core stuck: no later window starts before the newest touch handed less LATE_MS, so seen
      // keeps the touches near it however long the space is quiet. Comet opened at T + 30 s on a picture whose newest touch,
      // x.rs, is from T (lag 0), the 20 s wait running out at T + 50 s (the same picture), then comet-core stuck since x.rs:
      // the space switched back to at T + 55 s, 55 s behind, x.rs stays as it was.)
      const X = { life: 3 }, st = CH.lateStore(), P = (behind, seq = 1) => wpic(seq, behind, [ent("src/old.rs", T - 600_000), ent("src/x.rs", T)]);
      const A = book(st, () => X, () => X.life);
      clk = T + 30_000; A.whole(P(0), "[]");
      clk = T + 50_000; A.whole(P(0), "[]");
      clk = T + 55_000;
      const x = fileOf(book(st, () => X, () => X.life).whole(P(55_000), "[]"), "src/x.rs");
      assert(x?.real === undefined && x?.last === T, `after a quiet spell, comet-core stuck: a row handed long ago at the newest touch stays as it was in a new Book (real ${x?.real === T})`);
      // (The computer's clock set back an hour after T + 60 s, x.rs and y.rs touched again and w.rs touched after it: they're
      // kept in seen as handed.)
      clk = T + 60_000; A.whole(wpic(2, 0, [ent("src/old.rs", T - 600_000), ent("src/x.rs", T), ent("src/y.rs", T + 59_900, 2)]), "[]");
      clk = T - 3_540_000;
      const after = () => [ent("src/old.rs", T - 600_000), ent("src/x.rs", T - 3_540_100, 3), ent("src/y.rs", T - 3_540_100, 3), ent("src/w.rs", T - 3_540_100, 3)];
      A.whole(wpic(3, 0, after()), "[]");
      clk += 200; A.whole(wpic(4, 0, after()), "[]");
      clk += 5000;
      const wr = fileOf(book(st, () => X, () => X.life).whole(wpic(4, 5000, after()), "[]"), "src/w.rs");
      assert(inSeen(st, "src/w.rs", T - 3_540_100) && wr?.real === undefined, `the computer's clock set back: touches handed after it are still kept as handed (seen ${inSeen(st, "src/w.rs", T - 3_540_100)}, a late copy in a new Book: ${wr?.real !== undefined})`);
      // ((MOD-2C3b) By pairs, the newest pair before a step back stops seen's walk, so w.rs above is kept either way; a pair
      // more than 12 s before the newest touch is what a step back of 30 s still reaches: c.rs, handed 35 s before b.rs,
      // stays as it was in a new Book 5 s behind (seen let go from the newest touch less 12 s, it was late again).)
      {
        const st3 = CH.lateStore(), c = () => ent("src/c.rs", T - 15_000), V = book(st3, () => X, () => X.life);
        clk = T - 14_900; V.whole(wpic(1, 0, [c()]), "[]");
        clk = T + 20_100; V.whole(wpic(2, 0, [c(), ent("src/b.rs", T + 20_000, 2)]), "[]");
        clk = T - 9_000;
        const cr = fileOf(book(st3, () => X, () => X.life).whole(wpic(2, 5000, [c(), ent("src/b.rs", T + 20_000, 2)]), "[]"), "src/c.rs");
        assert(cr?.real === undefined && cr?.last === T - 15_000, `the clock set back 30 s, 5 s behind: a row handed 35 s before the newest touch stays as it was in a new Book (real ${cr?.real === T - 15_000})`);
      }
    }
    // (4) MERGE-2M2a §5: Row life 0.5 s raised to 3.5 s at once at C (the floor at C - 0.5 s), comet-core 1.5 s behind; b.rs
    // read at C - 0.6 s arrives 0.9 s after the clicks.
    {
      const C = T + 10_000, t = C - 600, X = rules(0.5, Array.from({ length: 6 }, (_, i) => [C, 1 + i * 0.5]));
      const p1 = () => wpic(1, 1500, [ent("src/a.rs", T)]), p2 = () => wpic(2, 1500, [ent("src/a.rs", T), ent("src/b.rs", t, 2)]);
      // (A cut let the Book go while the floor is that recent: the next whole picture is its drop's first one.)
      const B = book(null, () => X, () => X.life);
      clk = C - 3000; B.whole(p1(), "[]");
      B.busy = true;
      // ((MOD-2C3b, REV-MOD-2C3 finding 8) The drop holds no picture: nothing read the one MOD-2C2 kept through it.)
      assert(B.cutSeen() && B.last === null && B.F === null, `a cut's drop lets the picture handed last go with it (7ff34cc: kept to the next whole picture: ${B.last !== null})`);
      B.busy = true;
      clk = C + 900;
      const pc = B.whole(p2(), "[]");
      assert(B.why === null && fileOf(pc, "src/b.rs")?.real === t && shows(pc, "src/b.rs", X.life, X.floor), `after a cut's drop, a touch new to the view at or below the floor and in flight is handed on late, as a place hands it (real ${fileOf(pc, "src/b.rs")?.real === t})`);
      // (A new Book of a space its store knows (the space switched back to, a reopened comet): the same.)
      const st = CH.lateStore(), B4 = book(st, () => X, () => X.life);
      clk = C - 3000; B4.whole(p1(), "[]");
      const B5 = book(st, () => X, () => X.life);
      clk = C + 900;
      const pn = B5.whole(p2(), "[]");
      assert(fileOf(pn, "src/b.rs")?.real === t && shows(pn, "src/b.rs", X.life, X.floor), "a new Book of a space its store knows: the same touch handed on late");
      // (A store that knows nothing of the space (a new build, or a space never shown in it): not the floor's way.)
      const pf = book(null, () => X, () => X.life).whole(p2(), "[]");
      assert.equal(fileOf(pf, "src/b.rs")?.real, undefined, "a store that knows nothing of the space: not handed on by the floor's way (rows a view of another build saw die may be among them)");
    }
    // (5) A place handed before isn't late again: x1 read p.rs at T, handed on time; the space switched back to while
    // comet-core is 5 s behind (a new Book over the space's store): p.rs and x1's place keep their times.
    {
      const X = { life: 3 }, st = CH.lateStore(), x1 = { id: "x1", v: 1, started: T - 1000, running: true, places: [["src/p.rs", "read", T]], trail: [["src/p.rs", T]] };
      const P = behind => wpic(1, behind, [ent("src/p.rs", T)], [x1]);
      clk = T + 100; book(st, () => X, () => X.life).whole(P(0), "[]");
      clk = T + 4500;
      const pic = book(st, () => X, () => X.life).whole(P(5000), "[]"), x = pic.procs.find(p => p.id === "x1");
      assert(fileOf(pic, "src/p.rs")?.real === undefined && x?.places?.[0]?.[2] === T && x?.trail?.[0]?.[1] === T, `a space switched back to while comet-core is behind: a touch and a place handed before keep their times (23aa3bd: late copies timed now: real ${fileOf(pic, "src/p.rs")?.real === T}, place ${x?.places?.[0]?.[2] - T})`);
    }
    // (5b) (MOD-2C3b, REV-MOD-2C3 finding 4; the review's probe p7) Two places of one path, the read older than the entry's
    // newest touch (x1 read p.rs at T and wrote it at T + 0.1 s), both handed on time; switched back to at T + 4.5 s, 5 s
    // behind: both places and steps keep their times (7ff34cc: the read timed T + 4.5 s, its cable and ripple fired again).
    {
      const X = { life: 3 }, st = CH.lateStore(), x1 = { id: "x1", v: 1, started: T - 1000, running: true, places: [["src/p.rs", "read", T], ["src/p.rs", "write", T + 100]], trail: [["src/p.rs", T], ["src/p.rs", T + 100]] };
      const P = behind => wpic(1, behind, [{ ...ent("src/p.rs", T + 100), did: "write", who: [["x1", "write", 1, T + 100]] }], [x1]);
      clk = T + 200; book(st, () => X, () => X.life).whole(P(0), "[]");
      clk = T + 4500;
      const pic = book(st, () => X, () => X.life).whole(P(5000), "[]"), x = pic.procs.find(p => p.id === "x1"), pl = JSON.stringify(x?.places?.map(y => [y[1], y[2] - T])), tr = JSON.stringify(x?.trail?.map(y => y[1] - T));
      assert(fileOf(pic, "src/p.rs")?.real === undefined && pl === '[["read",0],["write",100]]' && tr === "[0,100]", `a place older than its path's newest touch, handed before, keeps its time in a new Book (places ${pl}, trail ${tr}; 7ff34cc: the read timed 4500)`);
    }
    // (5c) (MOD-2C3b, finding 4) A touch handed only as a place (its file's entry not in the picture, as when the engine's
    // budget cuts it) is late when the entry comes while comet-core is still behind: x1 read lib/x/one.rs at T - 2.5 s, the
    // place handed late at T + 1 s; at T + 1.5 s the entry comes with that touch: a late copy timed by its arrival (a place's
    // pair taken for an entry's: skipped, dead at its real time).
    {
      const X = { life: 3 }, B = book(null, () => X, () => X.life), x1 = (v, places) => ({ id: "x1", v, started: T - 9000, running: true, places, trail: [["lib/x/one.rs", T - 2500]] });
      clk = T; B.whole(wpic(1, 0, [ent("src/a.rs", T - 60_000)]), "[]");
      clk = T + 1000;
      assert.equal(B.whole(wpic(2, 4000, [ent("src/a.rs", T - 60_000)], [x1(2, [["lib/x/one.rs", "read", T - 2500]])]), "[]").procs[0].places[0][2], T + 1000, "(x1's read late, timed T + 1 s)");
      clk = T + 1500;
      const e = fileOf(B.whole(wpic(3, 4000, [ent("src/a.rs", T - 60_000), ent("lib/x/one.rs", T - 2500, 3)], [x1(3, [])]), "[]"), "lib/x/one.rs");
      assert(e?.real === T - 2500 && e.last === T + 1500, `a touch handed only as a place is late when its entry comes, timed by that arrival (${e ? `real ${e.real === T - 2500}, last ${e.last - T}` : "none"})`);
    }
    // (6) Two views of a space sharing its store, one an answer behind: A takes z.rs late (and x1's read of lib/x/one.rs, a
    // file with no entry of its own), B hands the picture before (neither in it), then A's next keeps both arrivals.
    {
      const X = { life: 3 }, st = CH.lateStore(), A = book(st, () => X, () => X.life), Bv = book(st, () => X, () => X.life);
      const x1 = (v, places) => ({ id: "x1", v, started: T - 9000, running: true, places, trail: [["lib/x/one.rs", T - 2500]] });
      const p1 = () => wpic(1, 0, [ent("src/a.rs", T - 60_000)]);
      clk = T; A.whole(p1(), "[]"); Bv.whole(p1(), "[]");
      clk = T + 1000;
      const a2 = A.whole(wpic(2, 4000, [ent("src/a.rs", T - 60_000), ent("src/z.rs", T - 2500, 2)], [x1(2, [["lib/x/one.rs", "read", T - 2500]])]), "[]");
      assert(fileOf(a2, "src/z.rs")?.last === T + 1000 && a2.procs[0].places[0][2] === T + 1000, "(A: z.rs and x1's read late, timed T + 1 s)");
      clk = T + 1200; Bv.whole(p1(), "[]");
      clk = T + 1500;
      const a3 = A.whole(wpic(3, 4000, [ent("src/a.rs", T - 60_000), ent("src/z.rs", T - 2500, 2)], [x1(3, [])]), "[]");
      assert(fileOf(a3, "src/z.rs")?.last === T + 1000 && a3.procs[0].trail[0][1] === T + 1000, `a view an answer behind keeps another's late records: A's z.rs and x1's step still timed by their arrival (z.rs ${fileOf(a3, "src/z.rs")?.last - T}, step ${a3.procs[0].trail[0][1] - T})`);
      clk = T + 1000 + CH.LIFE_MOST_MS + 500; Bv.whole(p1(), "[]");
      assert(!st.came.has("src/z.rs") && !st.procs.has("x1"), `and lets them go LIFE_MOST_MS after their arrival (came ${[...st.came.keys()]}, procs ${[...st.procs.keys()]})`);
    }
    // (6b) (MOD-2C3b, REV-MOD-2C3 finding 2; the review's probe p1) The same with B holding z.rs and x1 at older touches: A's
    // records are kept as they are, so A keeps both arrivals and B shows z.rs late from A's arrival once it's at that
    // touch (7ff34cc: B's hand dropped them: z.rs dead in A from T + 1.5 s, never shown in B); a record kept so goes
    // LIFE_MOST_MS after its arrival.
    {
      const X = { life: 3 }, st = CH.lateStore(), A = book(st, () => X, () => X.life), Bv = book(st, () => X, () => X.life);
      const x1 = (v, places, trail) => ({ id: "x1", v, started: T - 90_000, running: true, places, trail });
      const p1 = behind => wpic(1, behind, [ent("src/a.rs", T - 60_000), ent("src/z.rs", T - 60_000)], [x1(1, [], [["lib/x/one.rs", T - 60_000]])]);
      const pz = (seq, v, places) => wpic(seq, 4000, [ent("src/a.rs", T - 60_000), ent("src/z.rs", T - 2500, 2)], [x1(v, places, [["lib/x/one.rs", T - 60_000], ["lib/x/one.rs", T - 2500]])]);
      clk = T; A.whole(p1(0), "[]"); Bv.whole(p1(0), "[]");
      clk = T + 1000;
      const a2 = A.whole(pz(2, 2, [["lib/x/one.rs", "read", T - 2500]]), "[]");
      assert(fileOf(a2, "src/z.rs")?.last === T + 1000 && a2.procs[0].places[0][2] === T + 1000, "(A: z.rs and x1's read late, timed T + 1 s)");
      clk = T + 1200; Bv.whole(p1(4000), "[]");
      clk = T + 1500;
      const a3 = A.whole(pz(3, 3, []), "[]"), step = a3.procs[0].trail.find(x => x[0] === "lib/x/one.rs" && x[1] !== T - 60_000);
      assert(fileOf(a3, "src/z.rs")?.last === T + 1000 && step?.[1] === T + 1000, `a view an answer behind that holds the path and the process at older touches keeps another's late records as they are (z.rs ${fileOf(a3, "src/z.rs")?.last - T}, x1's step ${step?.[1] - T}; 7ff34cc: -2500, -2500)`);
      clk = T + 1700;
      const b2 = Bv.whole(pz(3, 3, []), "[]");
      assert.equal(fileOf(b2, "src/z.rs")?.last, T + 1000, "and the view behind, at that touch now, shows it late from the other's arrival");
      // (A record kept as it is goes LIFE_MOST_MS after its arrival: C holds z.rs at its old touch alone from then on.)
      const st2 = CH.lateStore(), A2 = book(st2, () => X, () => X.life), C = book(st2, () => X, () => X.life);
      clk = T; A2.whole(p1(0), "[]"); C.whole(p1(0), "[]");
      clk = T + 1000; A2.whole(pz(2, 2, [["lib/x/one.rs", "read", T - 2500]]), "[]");
      clk = T + 1200; C.whole(p1(4000), "[]");
      assert(st2.came.has("src/z.rs") && st2.procs.has("x1"), "(kept by C's hand)");
      clk = T + 1000 + CH.LIFE_MOST_MS + 500; C.whole(p1(0), "[]");
      assert(!st2.came.has("src/z.rs") && !st2.procs.has("x1"), `a record kept as it is goes LIFE_MOST_MS after its arrival (came ${[...st2.came.keys()]}, procs ${[...st2.procs.keys()]})`);
    }
    // (6c) (MOD-2C3b, finding 2) B an answer behind with a touch new to it, older than A's record: A's record is still kept
    // (the trial's way, a fresh entry not kept: B's own record replaced it and A's z.rs was dead from T + 2.5 s), and B takes
    // it at its next answer. And a record from the future (the computer's clock set back since) isn't kept as it is: one
    // view, z.rs touched again after a step back of a minute, 4 s behind, is late on its own.
    {
      const X = { life: 3 }, st = CH.lateStore(), A = book(st, () => X, () => X.life), Bv = book(st, () => X, () => X.life);
      const z = (seq, t, v) => wpic(seq, 4000, [ent("src/a.rs", T - 60_000), ent("src/z.rs", t, v)]);
      clk = T; A.whole(z(1, T - 60_000, 1), "[]"); Bv.whole(z(1, T - 60_000, 1), "[]");
      clk = T + 1000; A.whole(z(2, T - 2500, 2), "[]");
      clk = T + 2000;
      assert.equal(fileOf(A.whole(z(3, T - 1000, 3), "[]"), "src/z.rs")?.last, T + 2000, "(A: z.rs touched again at T - 1 s, late, timed T + 2 s)");
      clk = T + 2200; Bv.whole(z(2, T - 2500, 2), "[]");
      clk = T + 2500;
      const a4 = fileOf(A.whole(z(4, T - 1000, 3), "[]"), "src/z.rs");
      assert(a4?.last === T + 2000, `a view an answer behind with a touch new to it, older than another's record: that record kept (A's z.rs ${a4?.last - T}; the trial's way: -1000)`);
      clk = T + 3200;
      assert.equal(fileOf(Bv.whole(z(4, T - 1000, 3), "[]"), "src/z.rs")?.last, T + 2000, "and the view behind takes it at its next answer");
      const st2 = CH.lateStore(), V = book(st2, () => X, () => X.life);
      clk = T; V.whole(z(1, T - 60_000, 1), "[]");
      clk = T + 1000; V.whole(z(2, T - 2500, 2), "[]");
      clk = T + 1500 - 60_000;
      const back = fileOf(V.whole(z(3, clk - 3000, 3), "[]"), "src/z.rs");
      assert(back?.real === clk - 3000 && back.last === clk, `the computer's clock set back a minute: a late touch older than the record is late on its own (real ${back?.real === clk - 3000}, last ${back && back.last - clk})`);
      // ((MOD-2C3c, REV-MOD-2C3b finding 1) The same in a new Book of the space (a reopened comet), the record another
      // Book's: one from the future isn't kept as it is either (the clock limit's own case, the record's Book aside).)
      const st3 = CH.lateStore(), V3 = book(st3, () => X, () => X.life);
      clk = T; V3.whole(z(1, T - 60_000, 1), "[]");
      clk = T + 1000; V3.whole(z(2, T - 2500, 2), "[]");
      clk = T + 1500 - 60_000;
      const back3 = fileOf(book(st3, () => X, () => X.life).whole(z(3, clk - 3000, 3), "[]"), "src/z.rs");
      assert(back3?.real === clk - 3000 && back3.last === clk, `the clock set back a minute, a new Book of the space: a late touch older than another Book's record is late on its own (real ${back3?.real === clk - 3000}, last ${back3 && back3.last - clk})`);
      // ((MOD-2C3c, finding 1; the review's probe r1) One view, the clock stepped back a few seconds: z.rs late at T + 1 s
      // (touched T - 2.5 s); the clock set back 4 s; z.rs written again (wall T - 2.7 s, older than its record's touch)
      // coming 3.5 s late (wall T + 0.8 s): its own late copy, timed by that arrival and alive in the next answers (4036c57:
      // the view's own record kept as another's, z.rs handed at its real time, dead on arrival). And the same with z.rs
      // out of the picture in between (its record kept as {t, at, by}).)
      for (const away of [false, true]) {
        const st4 = CH.lateStore(), V4 = book(st4, () => X, () => X.life);
        clk = T; V4.whole(z(1, T - 60_000, 1), "[]");
        clk = T + 1000; V4.whole(z(2, T - 2500, 2), "[]");
        if (away) { clk = T + 1100; V4.whole(wpic(3, 4000, [ent("src/a.rs", T - 60_000)]), "[]"); }
        clk = T + 800;
        const r = fileOf(V4.whole(z(4, T - 2700, 3), "[]"), "src/z.rs");
        let alive = 0;
        for (let i = 1; i <= 4; i++) { clk = T + 800 + i * 500; const e = fileOf(V4.whole(z(4, T - 2700, 3), "[]"), "src/z.rs"); if (clk - e.last < 3000) alive++; }
        assert(r?.real === T - 2700 && r.last === T + 800 && alive === 4, `the clock stepped back 4 s${away ? ", z.rs out of the picture in between" : ""}: a second late touch older than the view's own record is its own late copy, alive in the next 4 answers (real ${r?.real === T - 2700}, last ${r && r.last - T}, alive ${alive}; 4036c57: handed at its real time, dead)`);
      }
      // ((MOD-2C3c, finding 1) The same for a process (lateProc's `ahead`): x1's read of lib/x/one.rs late at T + 1 s
      // (touched T - 2.5 s); the clock set back 4 s; x1 reads lib/y/two.rs (wall T - 2.7 s) coming 3.5 s late, its trail
      // naming that step alone: the place and the step timed by that arrival, the step still so at the next answer
      // (4036c57: x1's own record kept as another's, the step at its real time from then).)
      const x1c = (v, places, trail) => ({ id: "x1", v, started: T - 90_000, running: true, places, trail }), pa = () => [ent("src/a.rs", T - 60_000)];
      const one = wpic(2, 4000, pa(), [x1c(2, [["lib/x/one.rs", "read", T - 2500]], [["lib/x/one.rs", T - 2500]])]);
      {
        const st5 = CH.lateStore(), V5 = book(st5, () => X, () => X.life);
        clk = T; V5.whole(wpic(1, 0, pa(), [x1c(1, [], [])]), "[]");
        clk = T + 1000; V5.whole(JSON.parse(JSON.stringify(one)), "[]");
        const p3 = () => wpic(3, 4000, pa(), [x1c(3, [["lib/y/two.rs", "read", T - 2700]], [["lib/y/two.rs", T - 2700]])]);
        clk = T + 800; const c1 = V5.whole(p3(), "[]").procs[0];
        clk = T + 1300; const c2 = V5.whole(p3(), "[]").procs[0];
        assert(c1.places[0][2] === T + 800 && c1.trail[0][1] === T + 800 && c2.trail[0][1] === T + 800, `the clock stepped back 4 s: a process's second late place older than the view's own record is timed by its arrival, its step so at the next answer too (place ${c1.places[0][2] - T}, steps ${c1.trail[0][1] - T}, ${c2.trail[0][1] - T}; 4036c57: the next -2700)`);
      }
      // ((MOD-2C3d, REV-MOD-2C3c finding 2; the review's probe c1) The same with a second view B of the space (comet's
      // layout and a pane on one space, as he runs it) handing the same answer between A's two: B times the place by A's
      // record (qAt) and keeps A's id on the record it makes (57db670b: B's own, so A took its own record for another
      // Book's after the step back: its step at its real time at the next answers, -2700). Its path's record (a path's
      // late copy timed by at()) keeps its maker's id too.
      {
        const st5 = CH.lateStore(), A5 = book(st5, () => X, () => X.life), B5 = book(st5, () => X, () => X.life);
        clk = T; A5.whole(wpic(1, 0, pa(), [x1c(1, [], [])]), "[]"); B5.whole(wpic(1, 0, pa(), [x1c(1, [], [])]), "[]");
        clk = T + 1000; A5.whole(JSON.parse(JSON.stringify(one)), "[]");
        clk = T + 1100; B5.whole(JSON.parse(JSON.stringify(one)), "[]");
        const by = st5.procs.get("x1")?.by;
        const p3 = () => wpic(3, 4000, pa(), [x1c(3, [["lib/y/two.rs", "read", T - 2700]], [["lib/y/two.rs", T - 2700]])]), steps = [];
        for (const at of [800, 1300, 1800]) { clk = T + at; const c = A5.whole(p3(), "[]").procs[0]; steps.push(c.trail[0][1] - T); if (at === 800) steps.unshift(c.places[0][2] - T); }
        assert(by === A5.id && steps.join(" ") === "800 800 800 800", `a second view handing the same answer between: x1's record keeps A's id (${by === A5.id ? "A" : by === B5.id ? "B" : String(by)}), and after the step back A's place and steps keep its arrival (${steps.join(" ")}; 57db670b: B, 800 800 -2700 -2700)`);
        // (A path: z.rs late in A, written by x2, B at the same answer: z.rs's record keeps A's id, and so does x2's, its
        // place timed by that record.)
        const zp = (seq, t, v) => ({ ...z(seq, t, v), procs: [x1c(seq, [["src/z.rs", "write", t]], [["src/z.rs", t]])].map(c => ({ ...c, id: "x2" })) });
        const st7 = CH.lateStore(), A7 = book(st7, () => X, () => X.life), B7 = book(st7, () => X, () => X.life);
        clk = T; A7.whole(zp(1, T - 60_000, 1), "[]"); B7.whole(zp(1, T - 60_000, 1), "[]");
        clk = T + 1000; A7.whole(zp(2, T - 2500, 2), "[]");
        clk = T + 1100; B7.whole(zp(2, T - 2500, 2), "[]");
        const zb = st7.came.get("src/z.rs")?.by, xb = st7.procs.get("x2")?.by, nm = b => (b === A7.id ? "A" : b === B7.id ? "B" : String(b));
        assert(zb === A7.id && xb === A7.id, `and a path's record handed by a second view keeps its maker's id (${nm(zb)}), as the record of the process whose place it timed (${nm(xb)}; 57db670b: B)`);
      }
      // ((MOD-2C3c, REV-MOD-2C3b finding 7) lateProc's clock limit: the same read late in one Book; the clock set back a
      // minute; a new Book of the space hands x1's new read of lib/y/two.rs coming 3 s late, its trail naming that step
      // alone: the step timed by its arrival at that answer and the next (with no clock limit the record from the future
      // was kept as another Book's, and the step was at its real time at the next).)
      {
        const st6 = CH.lateStore(), V6 = book(st6, () => X, () => X.life);
        clk = T; V6.whole(wpic(1, 0, pa(), [x1c(1, [], [])]), "[]");
        clk = T + 1000; V6.whole(JSON.parse(JSON.stringify(one)), "[]");
        clk = T + 1500 - 60_000;
        const t2 = clk - 3000, at1 = clk, W = book(st6, () => X, () => X.life), p3 = () => wpic(3, 4000, pa(), [x1c(3, [["lib/y/two.rs", "read", t2]], [["lib/y/two.rs", t2]])]);
        const w1 = W.whole(p3(), "[]").procs[0];
        clk += 500; const w2 = W.whole(p3(), "[]").procs[0];
        assert(w1.places[0][2] === at1 && w1.trail[0][1] === at1 && w2.trail[0][1] === at1, `the clock set back a minute, a new Book: a process's late place older than another Book's record is late on its own, its step timed by its arrival at the next answer too (place ${w1.places[0][2] - at1}, steps ${w1.trail[0][1] - at1}, ${w2.trail[0][1] - at1})`);
      }
    }
    // (6d) (MOD-2C3c, REV-MOD-2C3b finding 3; the review's probe r3) A second view of a space at the same answer: A and B at
    // seq 1 hand seq 2 at T + 1.0 s and T + 1.1 s, x1's read of lib/x/one.rs (a file with no entry) at T - 3.5 s, comet-core
    // 4 s behind: in B the place is timed by A's arrival (so it ripples there too) as its trail step is, and A's next
    // answer keeps that time (4036c57: B's place at its real time, 4.6 s old: no ripple; A's next too).
    {
      const X = { life: 3 }, st = CH.lateStore(), A = book(st, () => X, () => X.life), Bv = book(st, () => X, () => X.life);
      const x1 = (v, places, trail) => ({ id: "x1", v, started: T - 9000, running: true, places, trail });
      const p1 = () => wpic(1, 0, [ent("src/a.rs", T - 60_000)], [x1(1, [], [["src/a.rs", T - 60_000]])]);
      const p2 = () => wpic(2, 4000, [ent("src/a.rs", T - 60_000)], [x1(2, [["lib/x/one.rs", "read", T - 3500]], [["src/a.rs", T - 60_000], ["lib/x/one.rs", T - 3500]])]);
      clk = T; A.whole(p1(), "[]"); Bv.whole(p1(), "[]");
      clk = T + 1000; const ap = A.whole(p2(), "[]").procs[0];
      clk = T + 1100; const bp = Bv.whole(p2(), "[]").procs[0];
      clk = T + 1600; const ap2 = A.whole(p2(), "[]").procs[0];
      assert(ap.places[0][2] === T + 1000 && bp.places[0][2] === T + 1000 && bp.trail.at(-1)[1] === T + 1000 && ap2.places[0][2] === T + 1000, `a second view at the same answer: the place timed by the first view's arrival, as its step (A ${ap.places[0][2] - T}, B ${bp.places[0][2] - T} and step ${bp.trail.at(-1)[1] - T}, A's next ${ap2.places[0][2] - T}; 4036c57: B -3500)`);
    }
    // (6e) (MOD-2C3c, REV-MOD-2C3b finding 2; the review's probe r2) SEEN_SLACK_MS covers a step back of the computer's clock
    // up to 10 s: one view hands a picture a second on time from T - 20 s to T (old.rs touched at T - 14 s, a new file every
    // second); the clock set back 9 s at T + 0.5 s; a new Book at T + 3 s with comet-core 3 s behind hands nothing late (past
    // 10 s it does: changes.js's words above SEEN_SLACK_MS).
    {
      const X = { life: 3 }, st = CH.lateStore(), V = book(st, () => X, () => X.life);
      const files = upto => [ent("src/old.rs", T - 14_000), ...Array.from({ length: 21 + upto }, (_, i) => ent(`src/n${i}.rs`, T + (i - 20) * 1000 - 100))];
      let seq = 0;
      for (let k = -20; k <= 0; k++) { clk = T + k * 1000; V.whole(wpic(++seq, 0, files(k)), "[]"); }
      clk = T + 3000 - 9000;
      const lit = book(st, () => X, () => X.life).whole(wpic(seq, 3000, files(0)), "[]").files.filter(e => typeof e.real === "number").map(e => e.path);
      assert.equal(lit.join(" "), "", "the clock set back 9 s, a new Book 3 s behind: no touch handed on late again (SEEN_SLACK_MS covers it)");
    }
    // (7) REV-MOD-2C2 finding 4: a delete-only entry (no `last`) deleted again, 3 s ago with comet-core 30 s behind: its time is
    // new (its `gone`), so its late delete is copied, in a changes answer and in a whole picture (05a289c: neither).
    {
      const { changesSeries } = await import("./fakecore.mjs"), key = CH.unfoldKey([]), X = { life: 3 };
      const del = (g, v) => ({ path: "src/d.rs", ...(v ? { v } : {}), did: "write", gone: g, score: 1, who: [["cat", "write", 1, g]] });
      const raw = (path, last) => ({ path, did: "read", last, score: 1, who: [["cat", "read", 1, last]] });
      const P = (seq, at, files) => ({ comet: 1, kind: "picture", seq, at, run: 1, space: { id: "sp", name: "sp", folder: SPF }, procs: [], files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
      const Z = changesSeries(), build = p => Z.build(JSON.parse(JSON.stringify(p)), p.at), B = book(null, () => X, () => X.life);
      clk = T; B.whole({ ...JSON.parse(JSON.stringify(build(P(1, T, [raw("src/a.rs", T - 60_000), del(T - 50_000)])))), kind: "picture", behind_ms: 0 }, key); B.warm(1e9);
      clk = T + 1000; build(P(2, T + 1000, [raw("src/a.rs", T - 60_000), del(T - 3000)]));
      const ch = JSON.parse(JSON.stringify(Z.changes(1, 2))); ch.behind_ms = 30_000;
      const d1 = fileOf(B.apply(ch, key), "src/d.rs");
      assert(d1?.real === T - 3000 && d1.gone === T + 1000, `a changes answer: a delete-only entry deleted again is new, its late delete copied (${d1 ? `real ${d1.real}, gone ${d1.gone - T}` : B.why})`);
      const B2 = book(null, () => X, () => X.life);
      clk = T; B2.whole(wpic(1, 0, [ent("src/a.rs", T - 60_000), del(T - 50_000, 1)]), "[]");
      clk = T + 1000;
      const d2 = fileOf(B2.whole(wpic(2, 30_000, [ent("src/a.rs", T - 60_000), del(T - 3000, 2)]), "[]"), "src/d.rs");
      assert(d2?.real === T - 3000 && d2.gone === T + 1000, `a whole picture: the same (${d2 ? `real ${d2.real}, gone ${d2.gone - T}` : "none"})`);
    }
    // (8) (MOD-2C3b, REV-MOD-2C3 finding 1) The review's flood: comet-core 5 s behind, one picture a second, each the newest
    // 4,000 touches and all of them new (an npm install): the records of paths that left are kept as {t, at} alone,
    // LEFT_MOST at most, those that left last first, and the heap stays bounded (7ff34cc: 40,000 records kept whole, the
    // node heap +39 MB, each hand walking ten pictures' records). Processes that leave the same way: LEFT_MOST at most
    // (7ff34cc: every one). ((MOD-2C3c, REV-MOD-2C3b finding 6) A hand's time is printed, not checked: a bound on it
    // passed at 7ff34cc too; came's size, checked, is what bounds each hand's walk.)
    {
      const v8 = await import("node:v8"), vm = await import("node:vm");
      v8.setFlagsFromString("--expose-gc");
      const gc = vm.runInNewContext("gc"), heap = () => { gc(); gc(); return process.memoryUsage().heapUsed / 1048576; };
      const med = a => [...a].sort((x, y) => x - y)[a.length >> 1], X = { life: 3 }, LM = CH.LEFT_MOST ?? 4096;
      const big = (k, i, last) => ({ path: `node_modules/p${k}/f${i}.js`, v: 1, did: "new", last, score: 1, who: [["100@1/kiro/npm", "new", 1, last], ["100@1/kiro/node", "write", 1, last]] });
      let st = CH.lateStore(), B = book(st, () => X, () => X.life);
      clk = T; B.whole(wpic(1, 0, []), "[]");
      const h0 = heap(), times = [];
      for (let k = 0; k < 15; k++) {
        clk = T + 1000 + k * 1000;
        const files = Array.from({ length: 4000 }, (_, i) => big(k, i, clk - 4000 + i / 10));
        const t0 = performance.now();
        B.whole(wpic(2 + k, 5000, files), "[]");
        times.push(performance.now() - t0);
      }
      const h1 = heap(), gone = [...st.came].filter(([p]) => !p.startsWith("node_modules/p14/")), of = k => gone.filter(([p]) => p.startsWith(`node_modules/p${k}/`)).length;
      const whole = gone.filter(([, m]) => Object.keys(m).some(k => k !== "t" && k !== "at" && k !== "by")).length, size = st.came.size, first5 = med(times.slice(0, 5)), last5 = med(times.slice(-5));
      console.log(`  q (8) the flood: came ${size} records (${gone.length} of paths gone, ${whole} holding more than t and at), the heap +${(h1 - h0).toFixed(1)} MB, a hand's time ${first5.toFixed(1)} ms (the first five's median) -> ${last5.toFixed(1)} ms (the last five's)`);
      assert(size <= 4000 + LM && gone.length === LM && whole === 0, `the flood: the records of paths that left kept as {t, at} alone (and by: MOD-2C3c), LEFT_MOST at most (came ${size}, ${gone.length} gone, ${whole} whole; 7ff34cc: 40,000, 36,000 whole)`);
      assert(of(13) === 4000 && of(12) === LM - 4000 && !of(11), `the paths that left last kept first (${[13, 12, 11].map(of)} of the pictures 13, 12, 11)`);
      assert(h1 - h0 < 20, `the flood: the heap grows ${(h1 - h0).toFixed(1)} MB (7ff34cc: 39 MB; with seen's 16,384 pairs 10 MB)`);
      st = null; B = null;
      // (Processes: 1,000 new ones a picture, each with a late place, the picture before's gone from it.)
      const st2 = CH.lateStore(), B2 = book(st2, () => X, () => X.life);
      clk = T; B2.whole(wpic(1, 0, [ent("src/a.rs", T - 60_000)]), "[]");
      for (let k = 0; k < 7; k++) {
        clk = T + 1000 + k * 1000;
        const procs = Array.from({ length: 1000 }, (_, i) => ({ id: `p${k}-${i}`, v: 1, started: clk - 5000, running: true, places: [[`lib/f${i}.rs`, "read", clk - 4000]], trail: [[`lib/f${i}.rs`, clk - 4000]] }));
        B2.whole(wpic(2 + k, 5000, [ent("src/a.rs", T - 60_000)], procs), "[]");
      }
      const goneP = [...st2.procs.keys()].filter(id => !id.startsWith("p6-")), ofP = k => goneP.filter(id => id.startsWith(`p${k}-`)).length;
      assert(st2.procs.size === 1000 + LM && ofP(5) === 1000 && !ofP(0), `processes that left: LEFT_MOST at most, those that left last first (${st2.procs.size} records, ${[5, 0].map(ofP)} of the pictures 5 and 0; 7ff34cc: 7,000)`);
    }
    // (9) (MOD-2C3b, REV-MOD-2C3 finding 3; the review's probe p3) A heavy build: 10,000 files written on time in 2 s (500
    // every 100 ms, the picture the newest 4,000: the engine's budget); 10 s on, comet-core 10 s behind, the oldest 4,000
    // back in the picture (newer entries left): none handed on late (7ff34cc: seen's 4,096 let 6,000 go while still in the
    // window, and 3,500 rows drawn on time and dead were handed on late).
    {
      const X = { life: 3 }, st = CH.lateStore(), B = book(st, () => X, () => X.life), all = [];
      const wr = (path, last) => ({ path, v: 1, did: "write", last, score: 1, who: [["cargo", "write", 1, last]] });
      let seq = 0;
      for (let k = 0; k < 20; k++) { clk = T + k * 100; for (let i = 0; i < 500; i++) all.push(wr(`target/f${k}-${i}.o`, clk - 50)); B.whole(wpic(++seq, 0, all.slice(-4000)), "[]"); }
      clk += 100; B.whole(wpic(++seq, 0, all.slice(-4000)), "[]");
      clk = T + 12_000;
      const back = B.whole(wpic(++seq, 10_000, all.slice(0, 4000)), "[]"), late = back.files.filter(e => typeof e.real === "number").length;
      assert(st.seen.size >= all.length && late === 0, `a heavy build's 10,000 touches kept in seen (${st.seen.size}, SEEN_MOST ${CH.SEEN_MOST}); the oldest 4,000 back 10 s on, 10 s behind: ${late} handed on late (7ff34cc: 3,500)`);
    }
  } finally { Date.now = was; }
  pass("q: the late rule in the Book: a touch in flight across a lowering and a raise shows (finding 1, three cases), one dead before any click doesn't; floorOn's lag term and lateProc's floor's way; a row drawn on time that leaves and comes back stays dead, a late one keeps its arrival, records and seen bounded (finding 4); a cut's drop and a new Book of a known space take the floor's way, a store that knows nothing doesn't (MERGE-2M2a §5); a place handed before isn't late again; two views sharing a store; the review's flood: the records of paths and processes that left small and capped (REV-MOD-2C3 finding 1); a heavy build's touches kept in seen (finding 3)");
}

// ---- r. (MOD-2C3, REV-MOD-2C2 finding 5) the owner's case with comet-core 5 s behind, through the monitor: ls's rows drawn
// ---- on time at 0 s, comet-core stuck from then on (its answers for the lag alone), the rows gone at 3 s; the space
// ---- switched away and back at 4.5 s, Row life raised to 10 s at 6 s, comet reopened at 6.5 s and comet's own layout
// ---- shown again (a new copy) at 7.5 s: none comes back; a touch made at 5 s that comes at 10 s still shows (late). And
// ---- with comet-core 5 s behind as ls runs: its late rows keep their arrival through a reopened comet; a raise: none back
if (on("r")) {
  const SP2 = { ...SP, id: "sp2", index: 2, name: "sp2", folder: `${HOME}/w/sp2`, active: false, tabs: [{ id: "tab-sp2", index: 1, name: "1", active: false }] };
  main.forgetHistories?.();
  const w = await world({ spaces: [SP, SP2], pics: [], history: 300, size: [1800, 1100], start: false, shared: { "comet.safety": false, "comet.rowlife": 3 } });
  w.core.home = HOME; w.core.tmp = TMP;
  w.open(); await w.frame(5); await w.resize(1800, 1100);
  const a0 = w.h.clock + 100, at = x => a0 + x * 1000, touches = list => list.map(([p, t, id, did]) => [p, a0 + (t - T0), id, did]);
  // (Until X s after a0, a frame every 100 ms; comet-core stuck since 0.2 s: its lag the time since then.)
  let stuck = false;
  const until = async x => { while (w.h.clock < at(x)) { await w.frame(Math.min(100, at(x) - w.h.clock)); if (stuck) w.core.behind = Math.max(0, w.h.clock - at(0.2)); } };
  const drawn = () => { const m = w.monitor(), out = []; for (const r of m.L?.rows ?? []) if (r.kind === "file" && !r.gray) { const p = ALL.find(q => NAMES[q] === r.name); if (p) out.push(p); } return out.sort(); };
  await until(0); w.core.push(picOf(1, at(0), touches(LS0)));
  await until(0.5);
  assert.deepEqual(drawn(), sorted(["Cargo.toml", "README.md", "src/main.rs"]), `(ls's rows drawn on time: ${drawn()})`);
  stuck = true;
  await until(3.3);
  assert.deepEqual(drawn(), [], "(gone at 3 s)");
  await until(4.5);
  assert(w.monitor().book?.F && w.core.behind > 4000, `(comet-core ${w.core.behind} ms behind)`);
  S.setShared("comet.mark", { space: "sp2", at: Date.now() }); await w.frame(); await w.frame(50);
  S.setShared("comet.mark", { space: "sp", at: Date.now() }); await w.frame(); await w.frame(50);
  await until(5.2);
  assert.equal(w.monitor().space?.id, "sp", "(switched away and back)");
  assert.deepEqual(drawn(), [], `the space switched away and back while comet-core is ${(w.core.behind / 1000).toFixed(1)} s behind: no dead row comes back (${drawn()}; 23aa3bd: ls's rows lit again as late copies timed now)`);
  await until(6);
  for (let i = 0; i < 14; i++) await w.click("rowlife-more");
  await w.frame(16);
  assert.equal(text(w.byId("rowlife-value")), "10 s", "(raised to 10 s)");
  assert.deepEqual(drawn(), [], "raised to 10 s while behind: none comes back");
  await until(6.5);
  await S.closeCopy(w.root); w.open(); await w.frame(5); await w.resize(1800, 1100);
  await until(7.2);
  assert(w.monitor().pic && w.monitor().L, "(comet reopened: its first picture drawn)");
  assert.deepEqual(drawn(), [], `comet reopened while comet-core is ${(w.core.behind / 1000).toFixed(1)} s behind: none comes back (${drawn()}; 23aa3bd: a new copy's empty stores, every row lit again)`);
  await until(7.5);
  await S.closeCopy(w.root); w.open(); await w.frame(5); await w.resize(1800, 1100);
  await until(8.2);
  assert.deepEqual(drawn(), [], `comet's layout shown again (a new copy): none comes back (${drawn()})`);
  // (comet-core catches up at 10 s: the picture it then sends has a touch made at 5 s.)
  await until(10);
  stuck = false; w.core.behind = 5000;
  w.core.push(picOf(2, at(10), touches([...LS0, AT4.map((x, i) => i === 1 ? s(5) : x)])));
  await until(10.5);
  assert.deepEqual(drawn(), ["src/four.rs"], `a touch made at 5 s that comes at 10 s shows, late (nothing late skipped): ${drawn()}`);
  w.core.behind = 0;
  await until(19.8);
  assert.deepEqual(drawn(), ["src/four.rs"], "it lives Row life (10 s) from its arrival");
  await until(20.6);
  assert.deepEqual(drawn(), [], "and goes then");
  noErrors(w);
  {
    // (The other reading of his case: comet-core already 5 s behind when ls runs. Its touches at 0 s come at 5 s, late
    // copies living Row life (3 s) from then; comet reopened at 6.5 s: they keep that arrival and go at 8 s (23aa3bd: timed
    // again by the new copy, to 9.5 s); raised to 10 s at 9 s: none comes back.)
    main.forgetHistories?.();
    const w2 = await world({ spaces: [SP], pics: [], history: 300, size: [1800, 1100], start: false, shared: { "comet.safety": false, "comet.rowlife": 3 } });
    w2.core.home = HOME; w2.core.tmp = TMP;
    w2.open(); await w2.frame(5); await w2.resize(1800, 1100);
    const b0 = w2.h.clock + 100, bt = x => b0 + x * 1000;
    const till = async x => { while (w2.h.clock < bt(x)) await w2.frame(Math.min(100, bt(x) - w2.h.clock)); };
    const seen2 = () => { const out = []; for (const r of w2.monitor().L?.rows ?? []) if (r.kind === "file" && !r.gray) { const p = ALL.find(q => NAMES[q] === r.name); if (p) out.push(p); } return out.sort(); };
    await till(5); w2.core.behind = 5000;
    w2.core.push(picOf(1, bt(5), LS0.map(([p, t, id]) => [p, b0 + (t - T0), id])));
    await till(5.5);
    assert.deepEqual(seen2(), sorted(["Cargo.toml", "README.md", "src/main.rs"]), `(ls's touches from 0 s, 5 s late: shown from their arrival: ${seen2()})`);
    await till(6.5);
    await S.closeCopy(w2.root); w2.open(); await w2.frame(5); await w2.resize(1800, 1100);
    await till(7.6);
    assert.deepEqual(seen2(), sorted(["Cargo.toml", "README.md", "src/main.rs"]), `(comet reopened at 6.5 s: still shown at 7.6 s: ${seen2()})`);
    await till(8.4);
    assert.deepEqual(seen2(), [], `comet reopened while 5 s behind: ls's late rows keep their first arrival and go at 8 s (${seen2()}; 23aa3bd: timed again at the reopen, to 9.5 s)`);
    await till(9);
    for (let i = 0; i < 14; i++) await w2.click("rowlife-more");
    await w2.frame(16);
    assert.deepEqual(seen2(), [], "raised to 10 s at 9 s: none comes back");
    noErrors(w2);
  }
  pass("r: the owner's case with comet-core 5 s behind: ls's rows drawn on time die at 3 s; switched away and back, raised to 10 s, comet reopened, its layout shown again: none comes back; a touch made at 5 s arriving at 10 s shows late for its Row life; ls's touches 5 s late keep their arrival through a reopened comet, and a raise brings none back");
}

// ---- s. (MOD-2C3, REV-ROWLIFE2 finding 2) Row life's changes kept however old: an old process's moment after two changes
// ---- more than an hour apart keeps its files (through the monitor, as rowLifeStep writes them); a moment before the
// ---- oldest change of a full list (256) reads no floor, in ruleAt and endOf
if (on("s")) {
  for (const changes of [[-5000], [-5000, -1000]]) {
    main.forgetHistories?.();
    const w = await world({ spaces: [SP], pics: [], history: 0, size: [1800, 1100], start: false, shared: { "comet.safety": false, "comet.rowlife": 3 } });
    w.core.home = HOME; w.core.tmp = TMP; w.open(); await w.frame(5); await w.resize(1800, 1100);
    const m = w.monitor(), a0 = w.h.clock + 100, at = x => a0 + x * 1000, sh = w.h.shared;
    // (The changes, as another window's stepper writes them: 3 -> 3.5 s, then 3.5 -> 3 s.)
    let L = 3;
    for (const x of changes) { S.setShared("comet.rowlife.steps", RL.stepsAt(sh.get("comet.rowlife.steps"), at(x), sh.get("comet.rowlife.floor"), L)); S.setShared("comet.rowlife.floor", RL.floorAt(sh.get("comet.rowlife.floor"), at(x), L)); S.setShared("comet.rowlife", L = L === 3 ? 3.5 : 3); }
    while (w.h.clock < at(0)) await w.frame(50);
    // (A terminal's last command, ls, ended two hours ago having read a.txt (sensitive: comet-core still sends it) and b.txt.)
    const files = [{ path: "src", folder: true }, ...["src/a.txt", "src/b.txt"].map((p, i) => ({ path: p, did: "read", ...(i === 0 ? { sensitive: true } : {}), last: at(-7201 + i * 0.1), score: 1, who: [["ls", "read", 1, at(-7201 + i * 0.1)]] }))];
    const procs = [{ id: "ls", name: "ls", argv: ["ls"], parent: null, running: false, started: at(-7202), ended: at(-7200), count: 1, at: "src/b.txt", files: files.slice(1).map(e => [e.path, 1, e.last]), terminal: "t1", pid: 200 }];
    w.core.push({ comet: 1, kind: "picture", seq: 1, run: 7, at: at(0), space: { ...SPACE, always: false, open: true }, procs, files, outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
    for (let i = 0; i < 10; i++) await w.frame(50);
    const M = m.momentOf("ls"), got = (M?.files ?? []).map(f => f.path).sort();
    assert.equal(sh.get("comet.rowlife.steps").length, changes.length, `(the changes kept: ${sh.get("comet.rowlife.steps").length})`);
    assert(got.includes("src/a.txt"), `ls, ended two hours ago, after ${changes.length === 1 ? "a change" : "two changes 67 minutes apart"}: its moment lists its sensitive file, alive at its end (${got}; e8b86df after two: nothing, +0)`);
    noErrors(w);
  }
  // (A full list: 300 changes from 100 s on, a second apart (the newest 256 kept, from 144 s); a moment at 50 s, before them
  // all.)
  let full, floor, life = 3;
  for (let i = 0; i < 300; i++) { const c = s(100 + i); full = RL.stepsAt(full, c, floor, life); floor = RL.floorAt(floor, c, life); life = life === 3 ? 3.5 : 3; }
  const LF = { rowlife: life, floor, steps: RL.stepsOf(full, s(1000)) };
  assert(full.length === RL.STEPS_MOST && full[0][0] === s(144) && full[0][1] !== null && full[0][2] === 3, `(a full list, its oldest change with a floor before it: ${full.length}, ${full[0]})`);
  const r = RL.ruleAt(s(50), LF);
  assert.deepEqual([r.life, r.floor], [3000, -Infinity], "a moment before the oldest change of a full list: that change's Row life, no floor (the floor then is unknown, no later than the one kept)");
  assert.equal(RL.endOf(s(49), LF), s(52), "a touch before the oldest change of a full list: its end by that Row life, no floor");
  assert.deepEqual(RL.ruleAt(s(150.5), LF).floor, full.find(x => x[0] > s(150.5))[1], "(a moment between kept changes: the floor before the next one)");
  const one = { rowlife: 3, floor: s(99), steps: RL.stepsOf([[s(100), s(90), 3.5]], s(1000)) };
  assert.deepEqual([RL.ruleAt(s(50), one).floor, RL.endOf(s(80), one)], [s(90), s(80)], "(a list not full: the floor before its oldest change kept)");
  pass("s: Row life's changes kept however old (the newest 256): an old process's moment after two changes more than an hour apart keeps its files; before the oldest change of a full list, no floor (ruleAt, endOf)");
}

// ---- t. (MOD-2C3, REV-ROWLIFE2 finding 3) Row life's changes read only when something needs them: 20 pictures after an
// ---- old change read none (History off and on; 23aa3bd: one a hand and one a take); the parsed list kept while the shared
// ---- one is the same list, a new one after a change; and the monitor's Book does read them when the floor's way needs the
// ---- rule at a touch's time: Row life 10 s lowered to 0.5 s and raised to 3 s while a touch is in flight, it shows
if (on("t")) {
  for (const history of [0, 300]) {
    const O = await owners({ history }), { w, m, until, step, pic } = O;
    const reads = () => (w.h.reads ?? []).filter(r => r.name === "shared" && r.key === "comet.rowlife.steps").length;
    await until(0); w.core.push(pic(1, 0, LS0));
    await until(1); await step(1, 1);
    assert.equal(w.h.shared.get("comet.rowlife.steps")?.length, 1, "(a change of Row life at 1 s)");
    await until(9.5);
    const r0 = reads(), seq0 = m.pic?.seq;
    for (let i = 0; i < 20; i++) { await until(10 + i * 0.5); w.core.push(pic(2 + i, 10 + i * 0.5, LS0)); }
    await until(20.5);
    assert(m.pic?.seq === 21 && seq0 === 1, `(20 pictures taken: ${seq0} -> ${m.pic?.seq})`);
    assert.equal(reads() - r0, 0, `History ${history}: 20 pictures with nothing needing the rule at a moment read Row life's changes ${reads() - r0} times (23aa3bd: every hand and every take)`);
    const a = m.stepsNow(Date.now()), b = m.stepsNow(Date.now() + 5);
    assert(a === b && a.length === 1, "the parsed list kept while the shared one is the same list");
    await step(1, 1);
    const c = m.stepsNow(Date.now());
    assert(c !== a && c.length === 2, `and parsed again after a change (${c.length} changes)`);
    if (history) {
      // (A full list, then one more change: as long, its ends moved.)
      await w.frame(300);
      let full = w.h.shared.get("comet.rowlife.steps");
      const t0 = full.at(-1)[0];
      for (let i = 1; full.length < RL.STEPS_MOST && i < 1000; i++) full = RL.stepsAt(full, t0 + i, null, 3);
      S.setShared("comet.rowlife.steps", full);
      const f1 = m.stepsNow(Date.now());
      S.setShared("comet.rowlife.steps", RL.stepsAt(full, Date.now(), null, 3.5));
      const f2 = m.stepsNow(Date.now());
      assert(f1.length === RL.STEPS_MOST && f2.length === RL.STEPS_MOST && f2 !== f1 && f2.at(-1)[2] === 3.5, `a full list with one more change (as long): parsed again (${f1.length}, ${f2.length}, newest ${f2.at(-1)?.[2]})`);
    }
    noErrors(w);
  }
  {
    const O = await owners({ shared: { "comet.rowlife": 10 } }), { w, m, until, drawnFiles, pic, step } = O;
    await until(0); w.core.push(pic(1, 0, LS0));
    await until(5.1); await step(-1, 19);
    await until(5.7); await step(1, 5);
    assert.equal(m.L?.rowlife ?? w.h.shared.get("comet.rowlife"), 3, "(10 s lowered to 0.5 s, then raised to 3 s)");
    await until(8.2); w.core.push({ ...pic(2, 8.2, [...LS0, ["src/four.rs", s(5), "cat"]]), behind_ms: 1400 });
    await until(8.5);
    assert.deepEqual(drawnFiles(), ["src/four.rs"], `the monitor: a touch made at 5 s, in flight across the lowering and the raise, comes at 8.2 s 1.4 s behind: shown, by the rule at its own time (Row life 10 s then) (${drawnFiles()})`);
    noErrors(w);
  }
  pass("t: Row life's changes read only when something needs them (none over 20 pictures after an old change, History off or on), parsed once a list; the monitor's Book reads them for the floor's way: a touch in flight across a lowering and a raise shows");
}

// ---- u. (MOD-2C3b, REV-MOD-2C3 findings 5-7) the build's late stores (main.js LATES), through the monitor: a store a live
// ---- view's Book holds is never let go, and the one used longest ago goes first (finding 5); the space's clock handed on
// ---- is no later than the computer's (finding 6); a closed view's store lets its copies go (finding 7)
if (on("u")) {
  // (A view of sp, its Book on sp's store; one world for each part, each a new window's LATES.)
  const sp = async () => {
    main.forgetHistories?.();
    const w = await world({ spaces: [SP], pics: [], history: 0, size: [1800, 1100], start: false, shared: { "comet.safety": false, "comet.rowlife": 3 } });
    w.core.home = HOME; w.core.tmp = TMP;
    w.open(); await w.frame(5); await w.resize(1800, 1100);
    const a0 = w.h.clock + 100, at = x => a0 + x * 1000, touches = list => list.map(([p, t, id, did]) => [p, a0 + (t - T0), id, did]);
    const until = async x => { while (w.h.clock < at(x)) await w.frame(Math.min(100, at(x) - w.h.clock)); };
    await until(0); w.core.push(picOf(1, at(0), touches(LS0)));
    await until(0.5);
    const m = w.monitor();
    assert(m.book?.late && m.book.space === "sp" && m.pic?.seq === 1, "(the view's Book holds sp's store, its first picture handed)");
    // (Another view's Books, one space after another (not a view of this window: its Books held by nothing live).)
    const other = { book: undefined }, books = ids => { for (const id of ids) other.book = { late: main.Monitor.prototype.lateOf.call(other, id) }; };
    const newView = id => main.Monitor.prototype.lateOf.call({ book: undefined }, id);
    return { w, m, at, until, touches, books, newView, L0: m.book.late };
  };
  {
    const { w, books, newView, L0 } = await sp();
    books(["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"]);
    const again = newView("sp");
    assert(again === L0, `after Books for 8 other spaces, a new view of sp finds the store sp's live view holds (7ff34cc: an empty one beside it: ${again === L0 ? "the same" : `known ${again.known}, seen ${again.seen.size}`})`);
    noErrors(w);
  }
  {
    // (sp's view hands a picture after Books for 7 other spaces were made, then closes: one more space's Book lets the
    // oldest of those 7 go, not sp's store, used since.)
    const { w, until, at, touches, books, newView, L0 } = await sp();
    books(["s1", "s2", "s3", "s4", "s5", "s6", "s7"]);
    w.core.push(picOf(2, at(1), touches([...LS0, AT4.map((x, i) => i === 1 ? s(1) : x)])));
    await until(1.5);
    assert.equal(w.monitor().pic?.seq, 2, "(sp's second picture handed)");
    await S.closeCopy(w.root); await w.frame(5);
    books(["s8"]);
    const again = newView("sp");
    assert(again === L0, `the store let go first is the one used longest ago: sp's, handed after 7 other spaces' Books were made, kept when an 8th comes (${again === L0 ? "the same" : "an empty one"}; by when its Book was made, sp's went)`);
  }
  {
    // (Finding 6; the review's probe z: a picture 60 s ahead of the computer's clock at 4 s (built before a clock set back,
    // answered after it), a touch at 4.9 s pushed at 5 s, comet reopened at 6 s: the new copy starts no later than the
    // computer's clock and draws the touch (7ff34cc: the space's clock handed on 60 s ahead, nothing drawn).)
    const { w, until, at, touches } = await sp();
    const drawn = () => { const out = []; for (const r of w.monitor().L?.rows ?? []) if (r.kind === "file" && !r.gray) { const p = ALL.find(q => NAMES[q] === r.name); if (p) out.push(p); } return out.sort(); };
    await until(4); w.core.push(picOf(2, at(64), touches(LS0)));
    await until(5); w.core.push(picOf(3, at(5), touches([...LS0, AT4.map((x, i) => i === 1 ? s(4.9) : x)])));
    await until(5.5);
    await S.closeCopy(w.root); w.open(); await w.frame(5); await w.resize(1800, 1100);
    await until(6.2);
    const ahead = w.monitor().now() - Date.now();
    assert(drawn().includes("src/four.rs") && ahead <= 0, `after a picture 60 s ahead of the computer's clock, a reopened comet starts no later than the computer's clock and draws the new touch (its clock ${Math.round(ahead)} ms off, drawn ${drawn()}; 7ff34cc: +60,000 ms, none)`);
    noErrors(w);
  }
  {
    // (Finding 7; the review's probe p4 through the monitor: comet-core 30 s behind, 200 late touches handed as copies;
    // the view closed: its space's store keeps each arrival and no copy (7ff34cc: every copy and entry kept to the
    // build's end).)
    const { w, m, until, at, L0 } = await sp();
    w.core.behind = 30_000;
    w.core.push(picOf(2, at(1), [...LS0.map(([p, t, id]) => [p, at(0) + (t - T0), id]), ...Array.from({ length: 200 }, (_, i) => [`src/late/f${i}.rs`, at(-10) + i, "cargo", "write"])]));
    await until(1.5);
    const kept = () => [...L0.came.values()].filter(r => r.src != null || r.copy != null).length;
    assert(m.pic?.seq === 2 && L0.came.size >= 200 && kept() >= 200, `(200 late copies held: ${L0.came.size} records, ${kept()} with their copy)`);
    await S.closeCopy(w.root); await w.frame(5);
    assert(L0.came.size >= 200 && kept() === 0, `a closed view's late store keeps each arrival and lets its copies go (${L0.came.size} records, ${kept()} still holding a copy; 7ff34cc: all of them)`);
  }
  {
    // ((MOD-2C3c, REV-MOD-2C3b finding 4; the review's probe r5) A store no live view holds is trimmed (changes.js
    // lateQuiet), so eight rested stores after heavy builds don't keep 16,384 pairs each. ((MOD-2C3d, REV-MOD-2C3c finding
    // 1) To its window first, every pair within 2 s of its newest touch (entries' and places' alike: a view of the space
    // back while comet-core is behind can hand any of those late), then its newest other entries' pairs, then its
    // places', LEFT_MOST in all unless the window holds more. Kept by the order put in (57db670b), the places' pairs,
    // put in again at every hand, crowded the last picture's own touches out: dead rows came back late.)
    const CH = await import(modFile("changes")), was = Date.now, { w, m, L0 } = await sp();
    let clk = Date.now();
    const wr = (p, t) => ({ path: p, v: 1, did: "write", last: t, score: 1, who: [["cargo", "write", 1, t]] }), pic = (seq, behind, files, procs = []) => ({ kind: "picture", seq, run: 1, at: clk, behind_ms: behind, files, outside: [], procs, alerts: [] });
    const book = (L, space) => new CH.Book(L, () => 3000, space, () => ({ rowlife: 3, floor: -Infinity, steps: [] }));
    // (A build in a Book of SPACE on store L: HANDS hands 100 ms apart, PER(k) files written on time at each (the picture
    // the newest 4,000), PROCS(k, t0) the processes; the Book let go. Its last picture's files and processes.)
    const build = (L, space, hands, per, procs = () => []) => {
      Date.now = () => clk;
      try {
        const B = book(L, space), all = [], t0 = clk;
        let ps = [];
        for (let k = 0; k < hands; k++) { clk = t0 + k * 100; for (let i = 0; i < per(k); i++) all.push(wr(`target/f${k}-${i}.o`, clk - 50)); ps = procs(k, t0); B.whole(pic(k + 1, 0, all.slice(-4000), ps), "[]"); }
        B.leave();
        return { files: all.slice(-4000), procs: ps };
      } finally { Date.now = was; }
    };
    // (N processes reading 50 files each that have no entry (hidden library files), before the build (the review's c2b);
    // or N stopped ones that read 20 each in the build's last 2 s.)
    const readers = n => (k, t0) => Array.from({ length: n }, (_, j) => ({ id: `rustc${j}`, v: k + 1, started: t0 - 5000, running: true, places: Array.from({ length: 50 }, (_, q) => [`/lib/rustlib/d${j}-${q}.rlib`, "read", t0 - 1000 - q]), trail: [] }));
    const stopped = n => (k, t0) => Array.from({ length: n }, (_, j) => ({ id: `rustc${j}`, v: k + 1, started: t0 - 5000, running: false, ended: t0 + 900 + j, places: Array.from({ length: 20 }, (_, q) => [`/lib/rustlib/w${j}-${q}.rlib`, "read", t0 + 800 + j - q]), trail: [] }));
    // (A new view of the space ON ms on, comet-core BEHIND ms behind, hands the last picture again: its rows handed late
    // (drawn on time before, dead by then) and its stopped processes whose end moved (their rows back).)
    const back = (L, last, on, behind) => {
      clk += on; Date.now = () => clk;
      try {
        const B = book(L, "sq"), h = B.whole(pic(999, behind, last.files.map(e => ({ ...e })), last.procs.map(p => ({ ...p }))), "[]");
        B.leave();
        return `${h.files.filter(e => typeof e.real === "number").length} rows late again, ${h.procs.filter(p => p.real_ended !== undefined).length} ends moved`;
      } finally { Date.now = was; }
    };
    const v = { book: undefined }, pairs = L => L.seen.size + (L.adds?.length ?? 0) / 2, places = L => [...L.seen.keys()].filter(k => k.endsWith("\u0000p")).length;
    const leave = (id, hands, per, procs) => { v.book = { late: main.Monitor.prototype.lateOf.call(v, id) }; const L = v.book.late, last = build(L, id, hands, per, procs), before = pairs(L); v.book = { late: main.Monitor.prototype.lateOf.call(v, "sr") }; return { L, last, before }; };
    const win = (L, last) => last.files.filter(e => e.last >= L.newest - CH.LATE_MS).every(e => CH.seenOf(L, e.path).includes(e.last));
    // (1) A burst near 4,096 (his picture 105's shape): 6,300 files in 4.5 s, 3,900 in the last 2 s, 20 processes each
    // reading 50 files before it; then a switch away (lateOf for another space): LEFT_MOST kept, the window's all among
    // them; a new view 6 s on, 6 s behind (its window reaches the whole 2 s) hands none of them late (57db670b: 704).
    {
      const { L, last, before } = leave("sq1", 45, k => (k < 25 ? 100 : 190), readers(20));
      const kept = pairs(L), all = win(L, last), r = back(L, last, 6000, 6000);
      assert(before >= 7300 && kept <= CH.LEFT_MOST && all && r === "0 rows late again, 0 ends moved", `(1) a burst near 4,096 with 20 processes' places: ${before} pairs -> ${kept} (LEFT_MOST ${CH.LEFT_MOST}; the window's ${all ? "all" : "not all"} kept); a view back 6 s on, 6 s behind: ${r} (57db670b: 704 rows)`);
    }
    // (2) The review's c2b: 10,000 files in 2 s with those 20 processes: the window holds all 10,000, kept (a store left in
    // the middle of a flood, SEEN_MOST at most); a new view 6 s on, 5 s behind hands none late (57db670b: 904).
    {
      const { L, last, before } = leave("sq2", 20, () => 500, readers(20));
      const kept = pairs(L), r = back(L, last, 6000, 5000);
      assert(before >= 11_000 && kept === 10_000 && kept <= CH.SEEN_MOST && places(L) === 0 && r === "0 rows late again, 0 ends moved", `(2) a flood of 10,000 files in 2 s with 20 processes' places read before it: ${before} pairs -> ${kept}, ${places(L)} places' (the window's 10,000 kept, the places outside it let go); a view back 6 s on, 5 s behind: ${r} (57db670b: 904 rows)`);
    }
    // (3) 6,000 files in 2 s, 20 stopped processes each reading 20 files with no entry in it: their places' pairs are in
    // the window too, kept with the entries': a view back finds them handed, so no stopped process's end moves to now
    // (its row back for KEEP_MS) (57db670b: 304 rows late again; places' pairs let go first: 20 ends moved).
    {
      const { L, last, before } = leave("sq3", 20, () => 300, stopped(20));
      const kept = pairs(L), r = back(L, last, 6000, 6000);
      assert(before === 6400 && kept === 6400 && places(L) === 400 && r === "0 rows late again, 0 ends moved", `(3) 6,000 files in 2 s, 20 stopped processes' 400 places in it: ${before} pairs -> ${kept}, ${places(L)} places'; a view back 6 s on, 6 s behind: ${r} (57db670b: 304 rows; places last: 20 ends moved)`);
    }
    // (7) ((MOD-2C3e, REV-MOD-2C3d finding 3; here, before (4) to (6) change sp's store and close its view) A store
    // left in the middle of a flood (10,000 files in 2 s, 20 stopped processes' places in it, 5 more's newer than its
    // newest entry) keeps its window, 10,445 pairs, until an answer shows comet-core caught up past it (main.js
    // lateCaught): its cut, `at` less behind_ms less LATE_MS and SEEN_SLACK_MS, past the store's free (the cut that
    // leaves it LEFT_MOST at most; one short of it walks nothing). Never by an answer that doesn't say how far behind
    // comet-core is (a replay's: none, or not a number), nor one whose `at` is past and its applied point not, nor
    // while a live view holds the store ((MOD-2C3f, REV-MOD-2C3e finding 1) nor by one that reads 0: nothing waits,
    // which after a quiet spell says nothing of where comet-core's applied point is; the review's probe e1, below);
    // then each pair by its own time, places' too. A view back after it hands nothing late, with a lag the applied
    // point allows and with the computer's clock set back the slack's 10 s; and the live view's own answer
    // (changesTake) trims another such store (the fake engine 120 ms behind, as the Mac's steady stream reads).
    {
      const ld = (k, t0) => (k < 19 ? [] : Array.from({ length: 5 }, (_, j) => ({ id: `ld${j}`, v: k + 1, started: t0 - 5000, running: false, ended: t0 + 1899, places: Array.from({ length: 9 }, (_, q) => [`/lib/rustlib/n${j}-${q}.rlib`, "read", t0 + 1855 + 9 * j + q]), trail: [] })));
      const { L, last } = leave("sf", 20, () => 500, (k, t0) => [...stopped(20)(k, t0), ...ld(k, t0)]), t0 = L.newest - 1850, kept0 = L.seen.size;
      const ans = (applied, more = {}) => ({ comet: 1, kind: "changes", seq: 50, run: 1, at: applied + 7000, behind_ms: 7000, ...more }), size = () => L.seen.size;
      const cut = t0 + 1100, keep = [...L.seen].filter(([, t]) => t >= cut), nPlaces = M => [...M.keys()].filter(k => k.includes("/n") && k.endsWith("\u0000p")).length;
      main.lateCaught?.({ kind: "picture", seq: 51, run: 1, at: t0 + 600_000 });
      main.lateCaught?.(ans(t0 + 600_000, { behind_ms: "7000" }));
      const none = size();
      main.lateCaught?.(ans(t0 + 600_000, { at: t0 + 60_000, behind_ms: 60_000 - 11_900 }));
      const early = size(), M0 = L.seen;
      main.lateCaught?.(ans(t0 + 13_000));
      const gate = L.seen === M0;
      const mine = m.book.late;
      m.book.late = L;
      main.lateCaught?.(ans(cut + 12_000));
      m.book.late = mine;
      const held = size();
      main.lateCaught?.(ans(cut + 12_000));
      const after = [...L.seen], own = after.length === keep.length && after.every(([k, t], i) => t >= cut && keep[i][0] === k);
      assert(kept0 === 10_445 && none === kept0 && early === kept0 && gate && held === kept0 && own && after.length === 4045 && nPlaces(L.seen) === 45 && L.free === null,
        `(7) a store left mid-flood (${kept0} pairs) trimmed once comet-core has caught up past it: no behind_ms (a replay) or not a number ${none}, at past and its applied point not ${early}, a cut short of its free ${gate ? "walks nothing" : "walked it"}, held by a live view ${held}; then ${after.length} (each pair by its own time ${own}, the 45 places newer than its newest kept: ${nPlaces(L.seen)}; free ${L.free}; ef22bc0b: ${kept0} to the end)`);
      const r1 = back(L, last, cut + 12_000 + 10_000 - clk, 10_000), r2 = back(L, last, cut + 12_000 + 10_000 - clk, 20_000);
      assert(r1 === "0 rows late again, 0 ends moved" && r2 === r1, `(7) a view back after the trim: with a lag the applied point allows ${r1}; with the computer's clock set back 10 s ${r2}`);
      // ((MOD-2C3f, REV-MOD-2C3e finding 1; its probe e1) A quiet spell: no event anywhere after a rested flood store's
      // newest touch, so comet-core reads behind_ms 0 (nothing waiting) as it sends a picture built 15 s on; then the
      // next burst's lines wait and its lag reads the quiet's length (the newest event it applied is still the
      // flood's last), and a view of the space comes back in that second, 16 s on, 16 s behind: nothing let go at the
      // 0, nothing handed late (be017cc9: 10,400 pairs -> 0; 4,000 rows late again, 20 ends moved).)
      {
        const { L: Lq, last: lq } = leave("sz", 20, () => 500, stopped(20)), q0 = Lq.seen.size, M0 = Lq.seen, f0 = Lq.free, newest = Lq.newest;
        main.lateCaught?.({ comet: 1, kind: "changes", seq: 60, run: 1, at: newest + 15_000, behind_ms: 0 });
        const q1 = Lq.seen.size, same = Lq.seen === M0, rq = back(Lq, lq, newest + 16_000 - clk, 16_000);
        assert(q0 === 10_400 && typeof f0 === "number" && q1 === q0 && same && rq === "0 rows late again, 0 ends moved",
          `(7) a quiet spell: an answer with behind_ms 0 at a rested flood store's newest + 15 s lets nothing go (${q0} pairs, free ${typeof f0 === "number" ? "a number" : f0} -> ${q1}${same ? "" : ", made anew"}); a view back 16 s on, 16 s behind: ${rq} (be017cc9: 0 pairs; 4,000 rows late again, 20 ends moved)`);
      }
      // (sg rested small first (its free none), then a flood there and rested again: its free worked out afresh.)
      const small = leave("sg", 20, () => 100).L.free, { L: Lg } = leave("sg", 20, () => 500), g0 = Lg.seen.size;
      w.core.behind = 120;
      w.core.push(picOf(2, Lg.newest + 13_000, LS0.map(([p, t, id]) => [p, Lg.newest + 12_900, id])));
      for (let i = 0; i < 10 && Lg.seen.size === g0; i++) await w.frame(50);
      assert(small === null && g0 === 10_200 && Lg.seen.size <= CH.LEFT_MOST, `(7) the live view's own answer trims a rested store left mid-flood once comet-core is past it, one rested small before too (its free ${small}; ${g0} pairs -> ${Lg.seen.size})`);
    }
    // (8) ((MOD-2C3e, REV-MOD-2C3d finding 4) A switch builds no store's Map again when it has nothing to let go: one whose
    // window holds every pair (6,000 files in 2 s) at its first rest, and one rested before with no hand since (the burst
    // of (1): made anew once, at its first rest) at every later switch. Made again, each switch walked each such store
    // twice and built the same Map: 7.6 ms in node for seven stores at SEEN_MOST.)
    {
      const lo = id => (v.book = { late: main.Monitor.prototype.lateOf.call(v, id) }).late;
      const A = lo("sh1");
      build(A, "sh1", 20, () => 300);
      const a0 = A.seen, B = lo("sh2"), aFirst = A.seen === a0 && A.seen.size === 6000;
      build(B, "sh2", 45, k => (k < 25 ? 100 : 190), readers(20));
      const b0 = B.seen;
      lo("sh3");
      const b1 = B.seen;
      lo("sr"); lo("sh3"); lo("sr");
      assert(aFirst && A.seen === a0 && b1 !== b0 && b1.size === CH.LEFT_MOST && B.seen === b1, `(8) a switch makes no store's Map again with nothing to let go: a window of 6,000 at its first rest ${aFirst ? "kept as it was" : "made anew"}, at three later switches ${A.seen === a0 ? "kept" : "made anew"}; the burst ${b1 !== b0 ? "made anew" : "kept"} at its first rest (${b1.size}), at three later switches ${B.seen === b1 ? "kept" : "made anew"} (ef22bc0b: made anew at every switch)`);
    }
    // (4) (The review's probe c8) A switch away as the app makes it: lateOf called on the live view itself (in PARTS, its
    // Book still the one being left), its store holding 10,000 pairs older than its window: trimmed to LEFT_MOST, no other
    // live view holding it (lateHeld(this): counted as holding, nothing was trimmed at a switch).
    {
      for (let i = 0; i < 10_000; i++) L0.seen.set(`target/c8-${i}.o\u0000${L0.newest - 60_000 + i}`, L0.newest - 60_000 + i);
      const before = L0.seen.size;
      main.Monitor.prototype.lateOf.call(m, "ss");
      assert(before >= 10_000 && L0.seen.size <= CH.LEFT_MOST, `(4) a switch away trims the store the live view leaves (${before} pairs -> ${L0.seen.size})`);
    }
    // (5) A second live view of sp (a pane docked beside the layout) closed: the store the layout's view still holds stays
    // whole (close()'s held test: trimmed, the layout's next hand could hand dead rows on late).
    {
      w.core.push(picOf(3, w.h.clock, LS0.map(([p, t, id]) => [p, w.h.clock - 100, id])));
      // ((MERGE-2M2b) DOCK-2C's record: props {dock: its token}, the space it shows the record's point in comet.panes.)
      S.setShared("comet.panes", { ...(w.h.shared.get("comet.panes") ?? {}), tokU: { pane: "pU", beside: null, point: "sp" } });
      const pane = S.open(main.default, { dock: "tokU" });
      for (let i = 0; i < 6; i++) { await S.settle(); S.draw(pane); await w.frame(16); }
      const pm = pane.monitor;
      assert(pm && pm.book?.late === L0, `(the pane's Book holds sp's store: ${pm?.book?.late === L0})`);
      // (Pairs a hand keeps (within seen's 12 s) and a trim lets go (older than the window).)
      for (let i = 0; i < 10_000; i++) { const t = L0.newest - 11_000 + Math.floor(i * 0.9); L0.seen.set(`target/c9-${i}.o\u0000${t}`, t); }
      const before = L0.seen.size;
      await S.closeCopy(pane); await w.frame(5);
      assert(before >= 10_000 && L0.seen.size === before, `(5) a second view of sp closed: the store the first still holds stays whole (${before} pairs -> ${L0.seen.size})`);
      noErrors(w);
    }
    // (6) sp's store, which the live view holds: a Book of another view hands the burst of (1) there, then that view
    // leaves: every pair kept while the live view holds it, LEFT_MOST once it closes.
    build(L0, "sp", 45, k => (k < 25 ? 100 : 190), readers(20));
    const u2 = { book: { late: L0 } };
    main.Monitor.prototype.lateOf.call(u2, "ss");
    const held = pairs(L0);
    await S.closeCopy(w.root); await w.frame(5);
    assert(held >= 7300 && pairs(L0) <= CH.LEFT_MOST, `(6) a store a live view holds keeps every pair while it does (${held}), and when that view closes LEFT_MOST (${pairs(L0)}; 4036c57: all of them)`);
  }
  pass("u: the build's late stores: one a live view's Book holds is never let go (a new view of its space finds it after Books for 8 other spaces), and the one used longest ago goes first (finding 5); a space's clock handed on no later than the computer's (finding 6); a closed view's store lets its copies go (finding 7); a store no live view holds keeps its window and LEFT_MOST pairs of seen (REV-MOD-2C3b finding 4): a view back while comet-core is behind hands none of the last picture's rows late and moves no stopped process's end, with processes' places and a burst near 4,096 or a flood (REV-MOD-2C3c finding 1); a switch away trims the store the live view leaves (lateHeld(this)), a second view's close leaves the first's store whole");
}

// ---- v. (MOD-2C3c, REV-MOD-2C3b finding 8) the boxes' Health (view.js Health.take, and treevis.js's on the same Health)
// ---- keeps the counts of a box's `who` alone: a library a new process reads each picture holds one id and a file the
// ---- newest five touched five, not one a process for as long as it stays; a toucher back in `who` (the engine started
// ---- its count again) feeds the box; a box whose touch the engine's budget left out keeps its ids
if (on("v")) {
  const V = mod.view, TV = await import(modFile("treevis")), LIB = "/usr/lib/rustlib/lib0.rlib";
  const hp = (seq, at, files, outside = []) => ({ comet: 1, kind: "picture", seq, run: 7, at, space: { ...SPACE, always: false, open: true }, procs: [], files, outside, alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
  const fe = (path, who, more = {}) => ({ path, did: "read", last: Math.max(...who.map(w => w[3])), score: 1, who, ...more });
  const OPTS = { find: "", kinds: null, count: null, rank: "busiest", pick: null, whole: false, ticks: undefined, places: "fixed", own: false, track: null, point: null };
  const ways = [["visibleSet", (pic, H) => V.visibleSet(pic, { ...OPTS, now: pic.at, health: H })], ["treeVisible", (pic, H) => TV.treeVisible(pic, { ...OPTS, now: pic.at, health: H })]];
  for (const [way, take] of ways) {
    // (300 pictures 2 s apart: rustc K reads lib0 (its `who` the newest reader alone, as the engine sends a library) and
    // a.rs (its `who` the newest five: the engine's WHO).)
    const H = new V.Health();
    let most = 0;
    for (let k = 0; k < 300; k++) {
      const at = s(2 * k), five = [];
      for (let j = k; j >= Math.max(0, k - 4); j--) five.push([`rustc${j}`, "read", 1, s(2 * j)]);
      take(hp(k + 1, at, [fe("a.rs", five)], [fe(LIB, [[`rustc${k}`, "read", 1, at]], { library: true })]), H);
      for (const st of H.boxes.values()) most = Math.max(most, st.by.size);
    }
    const ids = p => [...(H.boxes.get(p)?.by.keys() ?? [])];
    assert(most <= 5 && ids(LIB).join() === "rustc299" && ids("a.rs").length === 5 && ids("a.rs").every(id => Number(id.slice(5)) >= 295),
      `${way}: each box holds its who's ids alone (lib0 ${ids(LIB).length}, a.rs ${ids("a.rs").length}, the most a box held ${most}; 4036c57: one a process, 300)`);
    // (A toucher back: A read b.rs 3 times at 0 s; five others took its place in `who` at 1 s; A reads it again at 400 s,
    // the box dead by then (a tick a second), its count 1 (the engine started it again).)
    const H2 = new V.Health(), five2 = ["B", "C", "D", "E", "F"].map((id, i) => [id, "read", 1, s(1) - i]), back = [["A", "read", 1, s(400)], ...five2.slice(0, 4)];
    take(hp(1, s(0), [fe("b.rs", [["A", "read", 3, s(0)]])]), H2);
    take(hp(2, s(1), [fe("b.rs", five2)]), H2);
    take(hp(3, s(400), [fe("b.rs", back)]), H2);
    assert.equal(H2.level("b.rs", s(400), 1), 60, `${way}: a toucher back in who feeds the box (its one new touch: 60 ticks; 4036c57: its old count 3 hid it, the box dead)`);
    // (Its touch left out by the engine's budget (listed as an untouched file: no did, last or who), then back as it was:
    // nothing new fed, its ids kept meanwhile.)
    take(hp(4, s(401), [{ path: "b.rs" }]), H2);
    take(hp(5, s(402), [fe("b.rs", back)]), H2);
    assert.equal(H2.level("b.rs", s(402), 1), 58, `${way}: a box whose who the engine's budget left out keeps its ids: back as it was, nothing fed`);
    // ((MOD-2C3d, REV-MOD-2C3c finding 8) An id that stays in who at a lower count (an exec's shift: its count started
    // again) keeps the most it said: its 1 and 2 feed nothing, its 4 one touch (the rule as it is, pinned: an exec's
    // next touches below its old count go unfed). Taking the lower count, its 2 would feed one and its 4 two more.)
    const H3 = new V.Health(), c = (i, n) => [fe("c.rs", [["A", "read", n, s(10 + i)]])], lv = [];
    for (const [i, n] of [[1, 3], [2, 1], [3, 2], [4, 4]]) { take(hp(i, s(10 + i), c(i, n)), H3); lv.push(H3.level("c.rs", s(10 + i), 1)); }
    assert(lv.join(" ") === "100 99 98 117" && H3.boxes.get("c.rs")?.by.get("A") === 4, `${way}: an id whose count drops while it stays in who keeps the most it said (levels ${lv.join(" ")}, want 100 99 98 117; kept ${H3.boxes.get("c.rs")?.by.get("A")}; the lower count taken: 100 99 118 157)`);
  }
  pass("v: the boxes' Health (visibleSet's and the tree's) keeps a box's who's ids alone: 300 processes reading a library, one id; the newest five of a file, five; a toucher back in who feeds the box; one whose who the budget left out keeps them");
}

// ---- w. (MOD-2C3d, REV-MOD-2C3c finding 4) History keeps no state for a space neither shown nor polled once it's spent --
// (History.by made a state at a space's first take and kept it for the window's life: a space closed while shown kept its
// whole index (his: 4,139 records, 1.36 MB of node heap), any other tens of KB. Now a space neither shown nor polled whose
// state holds nothing below the line and wasn't taken or cleared for the History setting and GONE_PAST (Row life's
// longest) lets its index go: everything it held is older than anything a take keeps. ((MOD-2C3e, REV-MOD-2C3d finding
// 2) The rest of its state, its 🧹 time and let-go keys, after the longest History step (30 min) and GONE_PAST: let go
// with the index (ef22bc0b), History raised, or turned off and on again, took back what the 🧹 had cleared.))
if (on("w")) {
  const keep = 10, GP = 10, MOST = 1800, o = (shown, polled, more = {}) => ({ keep, life: 3, shown, polled, ...more });
  // ((MOD-2C3f, REV-MOD-2C3e finding 3) One list of History's steps: forget's long wait reads history.js's (HISTORY_MOST,
  // its last step) and the Settings window offers chips.js's (settings.js). A top step added to one alone would bring
  // REV-MOD-2C3d finding 2 back for that step: a spent state's 🧹 time let go while the window offers a longer History.)
  const CI = await import(modFile("chips"));
  assert.deepEqual(HI.HISTORY_STEPS, CI.HISTORY_STEPS, `History's steps one list: history.js's [${HI.HISTORY_STEPS}] and chips.js's, the Settings window's [${CI.HISTORY_STEPS}]`);
  const a = (seq, at, more = []) => picOf(seq, at, [["src/a.rs", at - 500, "ls"], ["src/b.rs", at - 400, "ls"], ...more]);
  const b = (seq, at) => picOf(seq, at, [["src/z.rs", at - 100, "vim"]], { running: ["vim"] });
  // (A shown and taken 0-4 s (an ls ending, its files touched), then B shown alone, taken every 2 s to UNTIL s; ON what the
  // view polls and shows besides; A after each of B's takes: 2 its state with its index (its own, or the poll's shared
  // one, and what goes with it), 1 its state without, 0 none; printed as runs ("2x9 1x895").)
  const has = H => { const S = H.by.get("A"); return S ? (S.ix || S.six || S.xs || S.ends ? 2 : 1) : 0; };
  const runs = x => x.replace(/(.)\1*/g, m => `${m[0]}x${m.length} `).trim();
  const run = (shown, polled, A = (H, t) => H.take("A", a(1 + t, s(t)), s(t), o(["A"], [])), until = 40) => {
    const H = new HI.History(), seen = [];
    for (let t = 0; t <= 4; t += 2) A(H, t);
    for (let t = 6; t <= until; t += 2) { H.take("B", b(t, s(t)), s(t), o(shown, polled)); seen.push(has(H)); }
    return { H, seen: seen.join("") };
  };
  {
    // (A's last take at 4 s: its index let go at B's first take from 24 s, every A held long gone below the line by then;
    // the rest at B's first from 1,814 s (30 min and GONE_PAST).)
    const at = 4 + keep + GP, end = 4 + MOST + GP, until = end + 16, { H, seen } = run(["B"], [], undefined, until);
    const want = "2".repeat((at - 6) / 2) + "1".repeat((end - at) / 2) + "0".repeat((until - end) / 2 + 1);
    assert(seen === want && H.by.size === 1, `a space neither shown nor polled, spent: its index let go after the History setting and GONE_PAST, the rest after 30 min and GONE_PAST: A at B's takes 6-${until} s ${runs(seen)} (ef22bc0b: 2x9 0x904; 57db670b: 2x913), the History's spaces ${H.by.size}`);
    // (A background space (the poll's shared index: S.six) whose poll ended: the same.)
    const X = new HI.SpaceIndex(), { seen: s2 } = run(["B"], [], (H, t) => H.take("A", a(1 + t, s(t)), s(t), o(["B"], ["A"], { index: X, n: 1 + t / 2 })));
    assert(s2 === "2".repeat((at - 6) / 2) + "1".repeat((40 - at) / 2 + 1), `a background space whose poll ended: the shared index let go the same way (${runs(s2)})`);
  }
  {
    const { seen } = run(["B"], ["A"]);
    assert(/^2+$/.test(seen), `one the view still polls is kept, its index too (${runs(seen)})`);
    const { seen: s2 } = run(["B", "A"], []);
    assert(/^2+$/.test(s2), `one the view still shows (an added space whose poll is quiet) is kept, its index too (${runs(s2)})`);
  }
  {
    // (An unseen alert of A's: kept below the line until seen, so A's state stayed. ((ALERT-2Cb, the owner: "It does not
    // have to wait for me to view") Re-aimed: History keeps the alert's file by its time as any other, so A's state is spent
    // and let go as one without an alert is, though History is told the alert as f47ed1ed's monitor told it.))
    const al = t => ({ ...picOf(1 + t, s(t), [["src/a.rs", s(-0.5), "ls"], ["src/b.rs", s(t) - 400, "ls"]]), alerts: [{ path: "src/a.rs", kind: "deleted", at: s(0), seen: false }] });
    const { H, seen } = run(["B"], [], (H, t) => H.take("A", al(t), s(t), o(["A"], [], { alerts: new Set(["src/a.rs"]) })));
    const at = 4 + keep + GP;
    assert(seen === "2".repeat((at - 6) / 2) + "1".repeat((40 - at) / 2 + 1) && !H.by.get("A")?.files.size,
      `(ALERT-2Cb) one whose alert's file went by History's time is let go as a spent one is (f47ed1ed: kept with its index while the alert went unseen) (${runs(seen)})`);
  }
  {
    // (The 🧹: A cleared at 5 s, then shown again at 6 s with the same picture as at 4 s: what moved before the clear
    // stays gone; let go at once (no wait), its clear went with it and the ls came back below the line.)
    const H = new HI.History();
    for (let t = 0; t <= 4; t += 2) H.take("A", a(1 + t, s(t)), s(t), o(["A"], []));
    const had = H.space("A").procs.size + H.space("A").files.size;
    H.clear(["A"], s(5));
    H.take("B", b(5.5, s(5.5)), s(5.5), o(["B"], []));
    H.take("A", a(9, s(4)), s(6), o(["A"], []));
    const back = H.space("A").procs.size + H.space("A").files.size;
    assert(had > 0 && back === 0, `a space cleared and left, shown again a second on: nothing that moved before the clear comes back (held ${had}, back ${back})`);
    // (A cleared 30 min after its last take (no picture came meanwhile: comet-core stuck), History 30 min, then left, then
    // shown again with a picture holding a touch from before the clear: the clear counts as a take for the wait, so it
    // stays gone.)
    const H2 = new HI.History(), k30 = { keep: MOST };
    for (let t = 0; t <= 4; t += 2) H2.take("A", a(1 + t, s(t)), s(t), o(["A"], [], k30));
    H2.clear(["A"], s(1805));
    H2.take("B", b(1815, s(1815)), s(1815), o(["B"], [], k30));
    H2.take("A", picOf(12, s(1815.8), [["src/c.rs", s(1790), "cat"]]), s(1816), o(["A"], [], k30));
    const back2 = H2.space("A").procs.size + H2.space("A").files.size;
    assert(back2 === 0, `a space cleared 30 min after its last take, left and shown again: a touch from before the clear doesn't come back (${back2})`);
  }
  {
    // ((MOD-2C3e, REV-MOD-2C3d finding 2, its probe rv-f4) A taken 0-4 s (an ls read two files at 0 s and ended), cleared
    // at 5 s and left; B shown alone, taken every 2 s to 30 s; A shown again at 31 s with the same picture (the ls's
    // touches still in it): History 10 s, raised to 30 min before A is shown; History 5 min, off (0, the merge's default)
    // while away, on (5 min) again. Nothing the 🧹 cleared comes back.)
    const ls = (seq, at) => picOf(seq, at, [["src/a.rs", s(0), "ls"], ["src/b.rs", s(0) + 100, "ls"]]), got = [];
    for (const [k0, k1, k2] of [[10, 10, MOST], [300, 0, 300]]) {
      const H = new HI.History(), sz = () => H.space("A").procs.size + H.space("A").files.size;
      for (let t = 0; t <= 4; t += 2) H.take("A", ls(1 + t, s(t)), s(t), o(["A"], [], { keep: k0 }));
      const had = sz();
      H.clear(["A"], s(5));
      for (let t = 6; t <= 30; t += 2) H.take("B", b(t, s(t)), s(t), o(["B"], [], { keep: k1 }));
      const away = has(H);
      H.take("A", ls(40, s(31)), s(31), o(["A"], [], { keep: k2 }));
      got.push(`${had} ${away} ${sz()}`);
    }
    assert(got.join(", ") === "3 1 0, 3 1 0", `A cleared and left, then History raised (10 s to 30 min), or off (0) while away and on again: nothing the 🧹 cleared comes back (held, A at 30 s (1: its index let go), back: ${got.join(", ")}; ef22bc0b: 3 0 3 both: A let go at 26 and 16 s, 1 process and 2 files back)`);
  }
  // ((MOD-2C3d, REV-MOD-2C3c finding 5) comet.tree.open.<space> holds only what differs from each folder's default: a
  // folder open with no key, closed and opened again, is opened by hand (its whole listing shown: kept, as before); a key
  // whose folder had no row for OPEN_GONE_MS (an hour) goes at the next click, one whose folder still has a row stays.
  // (A click that closes a group back to its default lets its key go: cur.mjs, fp.mjs and b2.mjs.)) ((MERGE-2M2b2, the
  // lead's call Dec 14 10:28) Merged with mod-2c-truth, every close by hand writes MOD-2C4's close record (tree.js
  // closeRecord: {runs, at}), a group's too (cur.mjs, fp.mjs and b2.mjs), so a closed key reads "rec" here (kept()
  // shows each close record so; a bare false would read false).)
  // (The tree's world, Row life 3 s: push(PATHS, X, BY) a picture at X s, each path read by BY (cat) 50 ms before;
  // click(KEY) a chevron's click, each one shared write and one tree layout ((MOD-2C3e, REV-MOD-2C3d finding 5) ef22bc0b
  // made two of each closing a folder opened by hand that is open by default); row(KEY) its row's look.)
  const treeWorld = async () => {
    main.forgetHistories?.();
    const w = await world({ spaces: [SP], pics: [], history: 0, size: [1800, 1100], start: false, shared: { "comet.safety": false, "comet.rowlife": 3 } });
    w.core.home = HOME; w.core.tmp = TMP;
    w.open(); await w.frame(5); await w.resize(1800, 1100);
    const rec = v => v !== null && typeof v === "object" && Array.isArray(v.runs) && Number.isFinite(v.at);
    const a0 = w.h.clock + 100, K = "comet.tree.open.sp", kept = () => JSON.stringify(Object.fromEntries(Object.entries(w.h.shared.get(K) ?? {}).map(([k, v]) => [k, rec(v) ? "rec" : v])));
    let seq = 0;
    const push = async (paths, x, by = "cat") => { while (w.h.clock < a0 + x * 1000) await w.frame(Math.min(20_000, a0 + x * 1000 - w.h.clock)); w.core.push(picOf(++seq, a0 + x * 1000, paths.map(p => [p, a0 + x * 1000 - 50, by]))); await w.frame(200); await w.frame(200); };
    const click = async key => {
      const m = w.monitor(), r = m.L?.row?.get(key), n0 = w.h.sharedWrites?.length ?? 0;
      assert(r?.canOpen, `(${key}'s row opens: ${Boolean(r)})`);
      let lays = 0;
      m.treeLay = function (...a) { lays++; return Object.getPrototypeOf(this).treeLay.apply(this, a); };
      try { S.call(w.root, "event", cx => m.pick({ id: r.id }, cx, { click_count: 1 })); } finally { delete m.treeLay; }
      const writes = (w.h.sharedWrites ?? []).slice(n0).filter(([k]) => k === K).length;
      assert(writes === 1 && lays === 1, `a click on ${key}'s chevron: one shared write and one tree layout (${writes} and ${lays})`);
      await w.frame(20);
    };
    const row = key => { const r = w.monitor().L?.row?.get(key); return r ? `${r.open ? "open" : "closed"}${r.busy ? " busy" : ""}${r.closed ? " by-hand" : ""}${r.gray ? " gray" : ""}` : "no row"; };
    return { w, K, push, click, kept, row };
  };
  {
    const { w, push, click, kept } = await treeWorld();
    await push(["src/a.rs", "lib/b.rs", "old/c.rs"], 0);
    await click("src");
    const once = kept();
    await click("src");
    assert(once === '{"src":"rec"}' && kept() === '{"src":true}', `a folder open with no key clicked closed and open again: opened by hand, kept (${once}, then ${kept()})`);
    await click("old"); await click("lib");
    const two = kept();
    // (The tree's gray rows forgotten (the 🧹's clearGray: its memory of rows shown), then an hour on: src/a.rs and
    // lib/b.rs touched every minute (lib's closed row stays), old/c.rs never again (no row: as a folder deleted, or out
    // of the tree).)
    await push(["src/a.rs", "lib/b.rs"], 30);
    w.monitor().clearGray();
    for (let x = 60; x <= 3720; x += 60) await push(["src/a.rs", "lib/b.rs"], x);
    const gone = !w.monitor().L.row.has("old") && w.monitor().L.row.has("lib");
    await click("src");
    assert(two === '{"src":true,"old":"rec","lib":"rec"}' && gone && kept() === '{"lib":"rec","src":"rec"}', `an hour on, old/ with no row all that time: its key goes at the next click (src's), lib's (a row all along) stays (${two}; old's row gone ${gone}; then ${kept()}; 57db670b: {"src":false,"old":false,"lib":false})`);
    noErrors(w);
    await S.closeCopy(w.root);
  }
  // ((MOD-2C3e, REV-MOD-2C3d finding 1, its probe rv-f5) A folder closed by hand stays closed by hand through its next
  // touches, whatever it looked like with no key at the click: gen/ opened by hand while quiet, a build writing 60 files in
  // it (kept open: its key), closed then (busy with no key), its rows dead, then touched again; old/ dead (gray), opened
  // by hand to read its listing, closed again, then touched. (ef22bc0b let both keys go at the close: each opened again
  // at its next touch; 57db670b kept false, as now.) ((MERGE-2M2b2) Merged with mod-2c-truth's close rule (the lead's call
  // Dec 14 10:28): each close keeps its key as a close record; gen/'s holds cat's run (it wrote inside gen/ just before),
  // so cat's later touches keep it closed; old/'s holds no run (nothing lived inside it when it was closed), and a close
  // against nobody gives way to the next typed command's touch (truth2c 9c), so old/'s touch here is the prompt's own
  // (starship: tree.js PROMPT_PROGRAMS), which never reopens a close: the record kept holds old/ closed, a key let go at
  // the close (ef22bc0b) opens it.)
  {
    const { w, push, click, kept, row } = await treeWorld();
    const many = (dir, n) => Array.from({ length: n }, (_, i) => `${dir}/f${i}.rs`);
    await push(["gen/a.rs", "src/x.rs"], 0);
    await click("gen"); await click("gen");
    const opened = `${kept()} ${row("gen")}`;
    await push(["src/x.rs", ...many("gen", 60)], 1);
    await click("gen");
    const shut = `${kept()} ${row("gen")}`;
    for (let x = 2; x <= 8; x++) await push(["src/x.rs"], x);
    await push(["src/x.rs", "gen/a.rs"], 9);
    const one = row("gen");
    await push(["src/x.rs", ...many("gen", 5)], 10);
    assert(opened === '{"gen":true} open' && shut === '{"gen":"rec"} closed by-hand' && one === "closed by-hand" && row("gen") === "closed by-hand",
      `gen/ opened by hand, 60 files written in it, closed (busy with no key), then touched once and five times: closed by hand all along (${opened}; closed ${shut}; touched once ${one}, five times ${row("gen")}; ef22bc0b: its key let go at the close, open at the next touch)`);
    await push(["src/x.rs", "old/c.rs"], 11);
    for (let x = 12; x <= 18; x++) await push(["src/x.rs"], x);
    const gray = row("old");
    await click("old"); await click("old");
    const shut2 = `${kept()} ${row("old")}`;
    await push(["src/x.rs", "old/c.rs"], 19, "starship");
    assert(gray === "closed gray" && shut2 === '{"gen":"rec","old":"rec"} closed gray' && row("old") === "closed by-hand",
      `old/ dead (${gray}), opened by hand and closed again (${shut2}), then touched by the prompt's own starship: closed by hand (${row("old")}; ef22bc0b: its key let go at the close, open at the touch)`);
    noErrors(w);
    await S.closeCopy(w.root);
  }
  pass("w: History lets go the index of a space neither shown nor polled once it's spent (nothing below the line, not taken or cleared for the History setting and Row life's longest), the rest of its state after the longest History step, so History raised or turned off and on again brings back nothing the 🧹 cleared (REV-MOD-2C3d finding 2), and keeps one still polled or shown and a cleared one's clear, one whose alert's file went by its time let go as any (ALERT-2Cb) (REV-MOD-2C3c finding 4); the tree's opened folders: one opened by hand kept, one closed by hand kept closed through a busy or a gray close (REV-MOD-2C3d finding 1), one write and one layout a click, and a folder with no row for an hour loses its key at the next click (finding 5); History's steps one list in history.js and chips.js (REV-MOD-2C3e finding 3)");
}

console.log(`${passed} passed`);
