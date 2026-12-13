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
    // (Kept: STEPS_MOST, none an hour older than the newest.)
    let many; for (let i = 0; i < 300; i++) many = RL.stepsAt(many, s(i), null, 3);
    assert.deepEqual([many.length, many[0][0]], [RL.STEPS_MOST, s(300 - RL.STEPS_MOST)], "the newest STEPS_MOST changes kept");
    assert.deepEqual(RL.stepsAt([[s(0), null, 3]], s(3601), null, 3).map(x => x[0]), [s(3601)], "none an hour older than the newest");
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
  const pane = S.open(main.default, { space: "sp", dock: "right" });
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
  for (const history of [300, 0]) {
    const O = await owners({ history }), { w, m, until, step } = O;
    const tt = list => list.map(([p, t, id, did]) => [p, O.a0 + (t - T0), id, did]);
    // (VIM running until ENDED (s, null: running); cat ended at 2 s.)
    const P = (seq, x, list, ended = null) => {
      const p = picOf(seq, O.at(x), tt(list), { running: ended === null ? ["vim"] : [] });
      for (const q of p.procs) { if (q.id === "cat") q.ended = O.at(2); if (q.id === "vim" && ended !== null) q.ended = O.at(ended); }
      return p;
    };
    const paths = M => (M?.files ?? []).map(f => f.path).sort();
    await until(0); w.core.push(P(1, 0, [CFG]));
    await until(1); w.core.push(P(2, 1, [CFG, CAT]));
    await until(3.3);
    assert.deepEqual(paths(m.momentOf("vim")), [], `(${history}: vim's config.toml dead at 3 s)`);
    assert.deepEqual(paths(m.momentOf("cat")), ["a.txt"], `(${history}: cat's moment, ended at 2 s: a.txt)`);
    await until(6);
    await step(1, 14);
    assert.equal(m.L?.rowlife, 10, "(raised to 10 s)");
    await until(7); w.core.push(P(3, 7, [CFG, CAT, NOTES]));
    await until(8); w.core.push(P(4, 8, [CFG, CAT, NOTES], 8));
    await until(8.6);
    const V = m.momentOf("vim");
    assert(V && !V.live, `(${history}: vim ended)`);
    assert.deepEqual([paths(V), V.more ?? 0], [["notes.md"], 0], `History ${history}: vim ended after the raise: its moment lists notes.md alone, config.toml (dead at the change) neither listed nor counted (${paths(V)}, +${V.more})`);
    assert.deepEqual(paths(m.momentOf("cat")), ["a.txt"], `History ${history}: cat, ended before the raise, keeps a.txt, alive at its end (${paths(m.momentOf("cat"))})`);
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

console.log(`${passed} passed`);
