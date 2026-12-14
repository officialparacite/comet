// Part MERGE-2M2c1 (Dec 14 2026): round 2c's mod merge, step 2's first half (the lead's instructed changes and the
// engine's new shapes), each section failing on mod-2c3 c83c6466:
//    1. (DESIGN-2C's C1) History is off by default: a settings file with no comet.history reads off in Settings › Map's
//       History row, in the monitor (no history half, nothing taken below the line) and in History.take's keep; a saved
//       value still wins everywhere. ((MOD-2C6, REV-MERGE-2C-B's Low 2) Both read it through one parser: a saved 45, "5 min" or
//       7200 is its nearest step in the monitor and in Settings alike, never off in one and on in the other.)
//    2. (the owner, Dec 14 ~03:30: "drop the mask then") no masking on the mod's side: Settings › Show has the engine's six
//       switches (library, repeats, backups, shells, others, devices) and the mod's own two (busy folders, wrappers), no
//       Values in commands row; no click asks `settings show values`; the fake engine refuses it in the engine's words;
//       the eye-off mark counts no held values.
//    3. (the engine's mod side: eng2c6-report.md §8, eng2c8 §7, eng2c9 §8) Settings › Watch's line from the settings answer's
//       not_watched; the eye-off mark counts held.details ("N folders opened, not recorded while Watch › File details is
//       off"), summed across joined spaces, the fake's pictures with five held keys; rows carry their run
//       ([ID, DID, COUNT, LAST, {kinds}?, RUN, {kind runs}?]) through every reader that rebuilds one: the chips' partial rows
//       (lens.js), joined spaces' merged rows (join.js: the newer touch's run, each kind's with its time, the kinds object
//       before the run), the change log's compare (treevis.js: exact, its tail only when it can differ); the fake engine
//       sends rows with runs and circles and records with `runs` (shown, then not shown).
//    4. (GATE-PREP4's smokes gp3b-s1, gp4-s1, gp4-m2: 9 eye-off mismatches) the eye-off mark as the gates read it: the
//       recorder's [shown, reads, others, backups, idle, devices, details] (crash/gatev/sync-patch.js heldVals: a key the
//       mark lacks is null) equals their want (sync-verdict2.py check_left_held over expect.py held_of/held_shows) for
//       every shape of `held`: the smokes' reel (an engine before devices and details), devices, details alone, all five,
//       none; the mark always has its devices and details (0db4e619's had no devices: every one of the 9 mismatches).
//    5. (part MERGE-2M2d1, the lead's call on MERGE-2M2c1's open point; fails at the join de156f09) the eye-off mark's click
//       opens the section of comet's settings window whose switch holds the largest count held back: Watch for
//       held.details (Watch › File details), Show for the reads and held's other keys, Show on a tie; its words name that
//       section (the files Inspector's head's mark and the strip's both click through the monitor's showHeld).
//   node tests/mod/merge2m2c1.mjs        (M2C1_ONLY=n: one section; COMET_MOD=<a mod folder>: muts-merge2m2c1.json's copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, loadMod, modFile } from "./harness.mjs";
import { SHOW_KEYS, SHOW_WORDS, NOT_WATCHED_ITEMS, HELD_NONE } from "./fakecore.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const ONLY = process.env.M2C1_ONLY ? Number(process.env.M2C1_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const mod = await loadMod(), main = mod.main;
const H = () => globalThis.__cometHost;

// ---- the world: a space at ~/w/sp (truth2c.mjs's) ---------------------------------------------------------------------
const HOME = "/Users/o", SPF = `${HOME}/w/sp`;
const herdrSpace = (id, name, folder) => ({ id, index: 1, name, named: true, folder, machine: null, branch: null, active: true, status: null, tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF);
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
let PID = 4190000;
// A process as the engine sends it (truth2c.mjs's proc).
function proc(id, name, places, o = {}) {
  return { id, pid: o.pid ?? ++PID, name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: "t1", tab: 1, agent: null, parent: o.parent ?? null,
    running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: o.count ?? 1, at: places.at(-1)?.[0] ?? null,
    trail: places.map(p => [p[0], p[2]]), files: places.map(p => [p[0], 1, p[2]]), places, skipped: 0, read: places.length, written: 0, read_out: 0, written_out: 0,
    last30: Z30(), outside: false, ...(o.more ?? {}) };
}
// An entry touched by WHO ([[id, kind, count, t, ...], ...]): its own kind and time its newest's; O on top.
const entry = (path, who, o = {}) => { const top = who.reduce((a, w) => w[3] >= a[3] ? w : a); return { path, did: top[1], last: top[3], score: 1, who, ...o }; };
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: `${HOME}/T`, always: false, open: true },
    procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [], unseen: o.unseen ?? 0, hidden_reads: o.hidden_reads ?? 0, missed: 0, ...(o.more ?? {}) };
}
const settle = async (w, most = 300) => { const m = w.monitor(); for (let k = 0; k < most && m.flow?.moving?.(m.flow.now); k++) await w.frame(16); };
// HISTORY: comet.history as the check sets it before the monitor opens (null: none, a fresh settings file).
async function treeWorld(o = {}) {
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: [], history: o.history === undefined ? 300 : o.history, size: o.size ?? [1800, 1300], shared: { "comet.safety": false, ...(o.shared ?? {}) } });
  await w.frame(5);
  return w;
}
// Picture PIC taken and drawn (its ripples run out).
async function show(w, pic) {
  const m = w.monitor();
  w.core.push(pic);
  for (let i = 0; i < 60 && m.pic?.seq !== pic.seq; i++) await w.frame(50);
  assert.equal(m.pic?.seq, pic.seq, `(picture ${pic.seq} taken)`);
  await w.frame();
  await settle(w); await w.frame();
  noErrors(w);
  return m;
}
// Comet's settings window on SECTION, as Herdr opens it (truth2c.mjs 8): its parts by id.
async function settingsWin(w, section) {
  const props = { role: "settings", at: Date.now(), section }, win = S.open(mod.main.default, props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...props, overlay: `ov-${section}-${Date.now()}` };
  const W = { win, t: null };
  W.draw = async () => { for (let i = 0; i < 4; i++) { await S.settle(); S.draw(win); W.t = S.tree(win); await w.frame(); } return W.t; };
  W.sid = id => W.t.all.find(n => S.idOf(n) === id);
  W.ids = re => W.t.all.map(n => S.idOf(n) ?? "").filter(id => re.test(id));
  W.rows = () => W.ids(/^settings-row-/).map(id => id.slice(13));
  W.click = async id => { const n = W.sid(id); assert(n, `${id} drawn`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); await w.frame(16); await W.draw(); };
  W.close = () => S.closeCopy(win);
  await W.draw();
  return W;
}

// ---- 1. History off by default (DESIGN-2C's C1) -----------------------------------------------------------------------
if (on(1)) {
  const HI = mod.history, CH = await import(modFile("chips"));
  // (The two defaults: the monitor's (history.js) and Settings' (chips.js).)
  assert.equal(HI.HISTORY_DEFAULT, 0, `history.js's default off (seen: ${HI.HISTORY_DEFAULT})`);
  assert.equal(CH.HISTORY, 0, `Settings' default off (seen: ${CH.HISTORY})`);
  for (const v of [undefined, null]) {
    assert.equal(HI.historyOf(v), 0, `the monitor reads no comet.history (${v}) as off`);
    assert.equal(CH.historyOf(v), 0, `Settings reads no comet.history (${v}) as off`);
  }
  for (const v of [10, 300, 1800]) { assert.equal(HI.historyOf(v), v, `a saved ${v} s wins (the monitor)`); assert.equal(CH.historyOf(v), v, `a saved ${v} s wins (Settings)`); }
  // (History.take with no keep given: nothing kept below the line; with a keep, the ended process is.)
  const T0 = 1_800_000_000_000;
  const ended = [proc("1@1", "bash", [], { started: T0 - 60_000 }), proc("1@1/rg", "rg", [["a.txt", "read", T0 - 500]], { parent: "1@1", running: false, started: T0 - 900, ended: T0 - 200 })];
  const pic = picture(1, T0, ended, [entry("a.txt", [["1@1/rg", "read", 1, T0 - 500]])]);
  const none = new HI.History(), kept = new HI.History();
  assert.equal(none.take("sp", pic, T0, { life: 10 }), false, "History.take with no keep: nothing below the line");
  assert.deepEqual(none.procs(["sp"]).map(h => h.name), [], "(no history process)");
  assert.equal(kept.take("sp", pic, T0, { keep: 300, life: 10 }), true, "History.take with a keep of 300 s: the ended process below the line");
  assert.deepEqual(kept.procs(["sp"]).map(h => h.name), ["rg"], "(rg below the line)");
  // (A fresh settings file: no comet.history at all.)
  const T = () => H().clock + 50;
  let w = await treeWorld({ history: null });
  assert(!w.h.shared.has("comet.history"), "(no comet.history written)");
  let m = w.monitor(), t = T();
  m = await show(w, picture(1, t, [proc("1@1", "bash", [], { started: t - 60_000 }), proc("1@1/rg", "rg", [["a.txt", "read", t - 500]], { parent: "1@1", running: false, started: t - 900, ended: t - 200 })],
    [entry("a.txt", [["1@1/rg", "read", 1, t - 500]])]));
  assert.equal(m.histSecs(), 0, `the monitor's History: off (seen: ${m.histSecs()} s)`);
  assert.equal(m.histOn(), false, "no history half");
  assert.equal(m.histListens(), false, "no picture handed to History");
  assert.deepEqual(m.histProcs().map(h => h.name), [], "nothing below the process Inspector's line");
  let W = await settingsWin(w, "map");
  assert.equal(text(W.sid("settings-history-value")), "off", `Settings › Map › History: off (seen: ${text(W.sid("settings-history-value"))})`);
  assert(text(W.sid("settings-row-history")).includes("off at first"), `its words: off at first (${text(W.sid("settings-row-history")).slice(-60)})`);
  await W.close();
  assert(!w.h.shared.has("comet.history"), "(drawing Settings writes nothing)");
  noErrors(w);
  // (A saved value wins: 5 min.)
  w = await treeWorld({ history: 300 });
  m = w.monitor(); t = T();
  m = await show(w, picture(1, t, [proc("1@1", "bash", [], { started: t - 60_000 }), proc("1@1/rg", "rg", [["a.txt", "read", t - 500]], { parent: "1@1", running: false, started: t - 900, ended: t - 200 })],
    [entry("a.txt", [["1@1/rg", "read", 1, t - 500]])]));
  assert.equal(m.histSecs(), 300, "a saved 300 s: 5 min");
  assert.equal(m.histOn(), true, "its history half");
  assert.deepEqual(m.histProcs().map(h => h.name), ["rg"], "rg below the process Inspector's line");
  W = await settingsWin(w, "map");
  assert.equal(text(W.sid("settings-history-value")), "5 min", `Settings › Map › History: 5 min (${text(W.sid("settings-history-value"))})`);
  await W.close();
  noErrors(w);
  // ((MOD-2C6, REV-MERGE-2C-B's Low 2) One parser for both (look.js historyStep): a saved value off the steps reads as its
  // nearest step (the longer at a tie, 10 s at least, 30 min at most) in the monitor and in Settings alike (97ff15e3: the
  // monitor kept a saved 45 s, "5 min" or 2 h while Settings › Map › History said off).)
  for (const [v, s] of [[45, 60], ["5 min", 300], [7200, 1800], ["10 min", 600], [25, 30], [20, 30], [15, 10], [3, 10], ["300", 300], [300, 300], [0, 0], ["off", 0], ["junk", 0], [-5, 0], [true, 0], [null, 0], [undefined, 0]]) {
    assert.equal(CH.historyOf(v), HI.historyOf(v), `Settings reads a saved ${JSON.stringify(v)} as the monitor does (Settings ${CH.historyOf(v)} s, the monitor ${HI.historyOf(v)} s)`);
    assert.equal(HI.historyOf(v), s, `a saved ${JSON.stringify(v)} reads as ${s} s (seen: ${HI.historyOf(v)})`);
  }
  for (const [v, s, words] of [[45, 60, "1 min"], ["5 min", 300, "5 min"], [7200, 1800, "30 min"]]) {
    w = await treeWorld({ history: v });
    m = w.monitor(); t = T();
    m = await show(w, picture(1, t, [proc("1@1", "bash", [], { started: t - 60_000 }), proc("1@1/rg", "rg", [["a.txt", "read", t - 500]], { parent: "1@1", running: false, started: t - 900, ended: t - 200 })],
      [entry("a.txt", [["1@1/rg", "read", 1, t - 500]])]));
    const secs = m.histSecs();
    assert(secs === s && m.histOn(), `a saved ${JSON.stringify(v)}: History on, ${s} s (seen: ${secs} s)`);
    W = await settingsWin(w, "map");
    const said = text(W.sid("settings-history-value"));
    assert.equal(said, words, `Settings › Map › History for a saved ${JSON.stringify(v)} says what the monitor keeps, ${secs} s (seen: ${said})`);
    await W.close();
    noErrors(w);
  }
  pass("1 (History off by default, DESIGN-2C's C1): history.js's and Settings' defaults 0; no comet.history reads off in the monitor (no history half, no picture to History), in Settings › Map › History (off, off at first) and in History.take's keep; a saved 300 s wins in each; (MOD-2C6) one parser for both, a saved 45, 5 min or 7200 its nearest step in each");
}

// ---- 2. no masking: Settings › Show has the engine's six switches and the mod's own two, no Values row -----------------
if (on(2)) {
  const ST = await import(modFile("settings")), FI = mod.files;
  const ENGINE = ["library", "repeats", "backups", "shells", "others", "devices"];
  // (The rows as the code has them: the engine's switches by `key`, the mod's own by `shared`.)
  const keys = ST.SHOW_ROWS.filter(r => r.key !== undefined).map(r => r.key), own = ST.SHOW_ROWS.filter(r => r.shared !== undefined).map(r => r.id);
  assert.deepEqual([...keys].sort(), [...ENGINE].sort(), `Settings › Show's engine switches: the engine's six and no more (seen: ${keys})`);
  assert.deepEqual(own, ["show-busy", "show-wrappers"], `the mod's own: Busy folders open and Wrappers (${own})`);
  assert.equal(ST.SHOW_ROWS.length, ENGINE.length + own.length, "nothing else in the list");
  assert(!ST.SHOW_ROWS.some(r => /values/i.test(`${r.id} ${r.key ?? ""} ${r.title}`) || /NAME=|\u2022/.test(`${r.about} ${r.cost}`)), "no row about values in commands");
  // (The fake engine as engine-2c1 answers: its six, a values switch refused in its words.)
  assert.deepEqual(SHOW_KEYS, ENGINE, `the fake engine's switches: the engine's six (${SHOW_KEYS})`);
  assert.equal(SHOW_WORDS.key("values"), "Show's switches are library, repeats, backups, shells, others and devices, not values", "its refusal in the engine's words");
  const w = await treeWorld(), c = w.core;
  const ask = async args => JSON.parse((await c.exec(args, {}, null)).stdout);
  const a = await ask(["settings"]), x = await ask(["settings", "show", "values", "on"]);
  assert.deepEqual(Object.keys(a.show), ENGINE, "its settings answer's show: the six");
  assert.deepEqual([x.code, x.message], ["bad_args", SHOW_WORDS.key("values")], "settings show values on: refused");
  c.refused.length = 0;
  // (The window's Show section: those eight rows drawn; a click on every one asks only the engine's six.)
  const W = await settingsWin(w, "show");
  const rows = W.rows();
  assert.deepEqual(rows, ST.SHOW_ROWS.map(r => r.id), `Show's rows drawn (${rows})`);
  assert(!rows.includes("show-values") && !W.ids(/values/).length, `no Values in commands row (${W.ids(/values/)})`);
  const n0 = c.calls.length;
  for (const id of rows) await W.click(`settings-row-${id}`);
  const asked = c.calls.slice(n0).filter(q => q[0] === "settings" && q.length > 1);
  assert.deepEqual(asked.map(q => q.slice(1).join(" ")).sort(), ENGINE.map(k => `show ${k} on`).sort(), `each engine row's click asks its own switch, none asks values (${asked.map(q => q.join(" "))})`);
  assert(!w.h.sharedWrites.some(q => /values/.test(q[0])), "no shared value about values written");
  await W.close();
  noErrors(w);
  // (The eye-off mark: an older engine's held values count nothing; the words never name values.)
  assert.equal(FI.heldBackOf({ hidden_reads: 0, held: { values: 3 } }), null, "held.values alone: no mark");
  const H1 = FI.heldBackOf({ hidden_reads: 2, held: { values: 3, others: 1 } });
  assert(H1 && !("values" in H1), `held.values never counted (${JSON.stringify(H1)})`);
  assert(!/value/i.test(FI.heldWords(H1, "sp")), `its words name no values (${FI.heldWords(H1, "sp")})`);
  pass("2 (no masking): Settings › Show has the engine's six switches and the mod's two, no Values in commands row; a click on each asks only its own switch, never values; the fake engine refuses values in the engine's words; the eye-off mark counts no held values");
}

// ---- 3. the engine's mod side: not_watched, held.details, rows' runs --------------------------------------------------------
if (on(3)) {
  const ST = await import(modFile("settings")), FI = mod.files, LN = await import(modFile("lens")), JN = await import(modFile("join"));
  const TV = await import(modFile("treevis")), VW = mod.view;
  // (a) Settings › Watch's closing line: the settings answer's own list, joined.
  assert.equal(typeof ST.notWatchedLine, "function", "Watch's line made from the settings answer (settings.js notWatchedLine)");
  assert.equal(ST.NOT_WATCHED, undefined, "no list of the mod's own");
  let w = await treeWorld();
  const footOf = async list => {
    w.core.notWatched = list;
    const W = await settingsWin(w, "watch"), f = W.sid("settings-foot-watch"), out = f ? text(f) : null;
    await W.close();
    return out;
  };
  assert.equal(await footOf(["one thing (x)", "another"]), "Not watched yet: one thing (x), another.", "a stub answer's list, joined, a full stop");
  assert.equal(await footOf(undefined), `Not watched yet: ${NOT_WATCHED_ITEMS.join(", ")}.`, "the fake engine's (engine-2c1's doctor.rs NOT_WATCHED)");
  assert.equal(await footOf(null), null, "none in the answer: no line");
  w.core.notWatched = undefined;
  // (b) The eye-off mark counts held.details, its words naming the switch; joined spaces sum it; the fake sends five keys.
  const Hd = FI.heldBackOf({ hidden_reads: 0, held: { details: 3 } });
  assert(Hd !== null && Hd.details === 3, `held.details alone: the mark, 3 (${JSON.stringify(Hd)})`);
  // ((MERGE-2M2d1) Its click opens Watch, which holds File details: section 5.)
  assert.equal(FI.heldWords(Hd, "sp"), "Held back in sp: 3 folders opened, not recorded while Watch \u203a File details is off \u00b7 a click opens Settings \u203a Watch", "its words");
  assert(FI.heldWords(FI.heldBackOf({ held: { details: 1, devices: 2 } }), "sp").includes("2 touches of devices such as /dev/null \u00b7 1 folder opened, not recorded while Watch \u203a File details is off"), "one folder, after devices");
  const pa = picture(1, 1, [], [], { more: { held: { ...HELD_NONE(), details: 4 } } }), pb = { ...picture(2, 1, [], []), space: { id: "sp2", name: "sp2", folder: `${HOME}/w/sp2` }, held: { ...HELD_NONE(), details: 5 } };
  assert.equal(JN.joinPics(pa, [{ id: "sp2", pic: pb }]).held.details, 9, "joined spaces' held.details summed");
  assert.deepEqual(Object.keys(HELD_NONE()), ["others", "backups", "idle", "devices", "details"], "the fake's held: five keys");
  const T0 = H().clock + 50;
  let m = await show(w, picture(1, T0, [proc("1@1", "bash", [], { started: T0 - 60_000 })], [entry("a.txt", [["1@1", "read", 1, T0 - 100]])], { more: { held: { details: 7 } } }));
  assert.deepEqual(m.pic.held, { others: 0, backups: 0, idle: 0, devices: 0, details: 7 }, `a fake picture's held: five keys (${JSON.stringify(m.pic.held)})`);
  await w.frame(); await w.frame();
  assert(w.byId("files-held") || w.byId("list-held"), "the eye-off mark drawn for held.details alone (the files Inspector's head or the strip)");
  noErrors(w);
  // (c) Rows' runs through the readers that rebuild a row. The chips' partial rows (lens.js): its kind's run, then the kinds
  // kept that another run made.
  const K = "1@1/cargo", T = 1_800_000_000_000;
  const rowW = [K, "write", 2, T + 30, { read: T + 10, details: T + 20, write: T + 30 }, "5@1", { read: "3@1", details: "4@1" }];
  const lens = kinds => LN.lensOf(kinds, []);
  const part = (kinds, row) => LN.lensEntry({ path: `x-${kinds.join("-")}-${row[2]}`, did: row[1], last: row[3], who: [row] }, lens(kinds)).who[0];
  assert.deepEqual(part(["read"], rowW), [K, "read", 1, T + 20, { read: T + 20 }, "4@1"], `read alone: the details read's time and its run (the newer of the two) (${JSON.stringify(part(["read"], rowW))})`);
  assert.deepEqual(part(["write"], rowW), [K, "write", 2, T + 30, { write: T + 30 }, "5@1"], "write alone: the row's own run");
  assert.deepEqual(part(["read", "new", "gone"], [K, "write", 1, T + 30, { read: T + 10, new: T + 25, write: T + 30 }, "5@1", { read: "3@1", new: "6@1" }]),
    [K, "new", 1, T + 25, { read: T + 10, new: T + 25 }, "6@1", { read: "3@1" }], "read and new: new's run, read's another run's kept beside it");
  assert.deepEqual(part(["read"], [K, "write", 1, T + 30, { read: T + 10, write: T + 30 }, "5@1"]), [K, "read", 1, T + 10, { read: T + 10 }, "5@1"], "no kind runs: every kind the row's run");
  assert.equal(LN.runOfRow([K, "read", 1, T, "7@1"]), "7@1", "a plain row's run at its fifth field");
  assert.equal(LN.runOfRow([K, "read", 1, T, { read: T }, "7@1"]), "7@1", "after its kinds");
  assert.equal(LN.runOfRow([K, "read", 1, T]), null, "none sent: not known");
  assert.equal(LN.runOfKind(rowW, "details"), "4@1", "a kind's own run");
  assert.equal(LN.runOfKind(rowW, "write"), "5@1", "else the row's");
  // Joined spaces' merged rows (join.js mergeEntry): a plain row's run never overwritten by the merged kinds; the newer
  // touch's run; each kind's run with its time.
  const sp = (id, folder) => ({ id, name: id, folder, home: HOME, tmp: `${HOME}/T` });
  const merged = (a, b) => {
    const shown = { ...picture(5, T, [], [{ path: "sp/x", did: a[1], last: a[3], who: [a] }]), space: sp("w", `${HOME}/w`) };
    const added = { ...picture(9, T, [], [{ path: "x", did: b[1], last: b[3], who: [b] }]), space: sp("sp", `${HOME}/w/sp`) };
    return JN.joinPics(shown, [{ id: "sp", name: "sp", pic: added }]).files.find(e => e.path === "sp/x").who[0];
  };
  assert.deepEqual(merged([K, "read", 1, T + 10, "1@1"], [K, "read", 1, T + 20, { read: T + 20, details: T + 15 }, "2@1"]), [K, "read", 2, T + 20, { read: T + 20, details: T + 15 }, "2@1"],
    "a plain row met by a kinds row: the kinds before the run, the newer touch's run (c83c6466: the run overwritten by the kinds)");
  assert.deepEqual(merged([K, "write", 1, T + 10, "1@1"], [K, "write", 1, T + 20, "2@1"]), [K, "write", 2, T + 20, "2@1"], "two plain rows: the newer touch's run, not the shown space's older one");
  assert.deepEqual(merged([K, "write", 1, T + 30, "1@1"], [K, "write", 1, T + 20, "2@1"]), [K, "write", 2, T + 30, "1@1"], "the shown space's newer: its own run");
  assert.deepEqual(merged([K, "write", 2, T + 30, { read: T + 10, write: T + 30 }, "1@1", { read: "8@1" }], [K, "write", 1, T + 20, { read: T + 25, write: T + 20 }, "2@1"]),
    [K, "write", 3, T + 30, { read: T + 25, write: T + 30 }, "1@1", { read: "2@1" }], "each kind's run with its time: read's from the added row, write's (the row's) from the shown one");
  // The change log's compare (treevis.js): a row whose run alone moved is a change; the same run, or a kinds object as
  // before, isn't; kind runs that came are.
  const H5 = new VW.Health(), pic1 = { ...picture(1, T, [], [
    entry("a.txt", [[K, "read", 1, T, "1@1"]]), entry("b.txt", [[K, "read", 1, T, "1@1"]]), entry("c.txt", [[K, "read", 1, T, { read: T, details: T - 1 }, "1@1"]]),
    entry("d.txt", [[K, "read", 1, T, { read: T, details: T - 1 }, "1@1"]]), entry("e.txt", [[K, "read", 1, T, "1@1"]])]) };
  const pic2 = { ...picture(2, T, [], [
    entry("a.txt", [[K, "read", 1, T, "2@1"]]), entry("b.txt", [[K, "read", 1, T, "1@1"]]), entry("c.txt", [[K, "read", 1, T, { read: T, details: T - 1 }, "1@1"]]),
    entry("d.txt", [[K, "read", 1, T, { read: T, details: T - 1 }, "1@1", { details: "3@1" }]]), entry("e.txt", [[K, "read", 1, T, "1@1", { read: "3@1" }]])]) };
  const vis = p => TV.treeVisible(p, { now: T + 100, lens: null, count: null, whole: false, health: H5, point: null });
  vis(pic1); vis(pic2);
  const changed = (TV.logOf(pic2)?.changed ?? []).map(r => r.e?.path).sort();
  assert.deepEqual(changed, ["a.txt", "d.txt", "e.txt"], `the change log: the run moved (a.txt), the kind runs that came (d.txt; a sixth field on a plain row, e.txt), not the same rows (${changed})`);
  // (d) The fake engine sends the new shapes: each row its run (a check's own kept), each circle its runs, a record its own
  // run not shown, a run a row names that no circle lists in that row's circle, not shown.
  const T1 = H().clock + 50, ZS = "1@1/zsh", CG = `${ZS}/cargo`, RC = `${CG}/rustc`;
  m = await show(w, picture(2, T1, [proc("1@1", "bash", [], { pid: 1, started: 1 }), proc(CG, "cargo", [["Cargo.lock", "read", T1 - 300]], { pid: 3201, started: T1 - 900, parent: "1@1", argv: ["cargo", "build", "--release"] }),
    proc(RC, "rustc", [], { pid: 3300, started: T1 - 800, parent: CG, count: 0, running: false, ended: T1 - 400, argv: ["rustc", "--crate-name", "x", "--edition"] })],
    [entry("Cargo.lock", [[CG, "read", 1, T1 - 300]]), entry("src/a.rs", [[RC, "read", 1, T1 - 700, "3300@" + (T1 - 800)]]), entry("src/b.rs", [[CG, "write", 1, T1 - 200, { read: T1 - 600, write: T1 - 200 }, "3201@" + (T1 - 900), { read: "3199@7" }]])]));
  const who = p => m.pic.files.find(e => e.path === p)?.who?.[0], cargo = m.pic.procs.find(p => p.id === CG), rustc = m.pic.procs.find(p => p.id === RC);
  assert.deepEqual(who("Cargo.lock"), [CG, "read", 1, T1 - 300, CG], `a check's row with no run: its circle's run (the fake names it by the circle's id) (${JSON.stringify(who("Cargo.lock"))})`);
  assert.deepEqual(who("src/b.rs"), [CG, "write", 1, T1 - 200, { read: T1 - 600, write: T1 - 200 }, `3201@${T1 - 900}`, { read: "3199@7" }], "a check's run and kind runs kept, after the kinds");
  assert.deepEqual(cargo.runs, [{ key: CG, up: "1@1", started: T1 - 900, argc: 3, argv: ["cargo", "build", "--release"] }, { key: `3201@${T1 - 900}`, argc: 0, argv: [], shown: false }, { key: "3199@7", argc: 0, argv: [], shown: false }],
    `a circle's shown run, then the runs its rows name that no circle lists, not shown (${JSON.stringify(cargo.runs)})`);
  assert.deepEqual(rustc.runs, [{ key: RC, up: CG, ended: T1 - 400, argc: 4, argv: ["rustc", "--crate-name"], shown: false }, { key: `3300@${T1 - 800}`, argc: 0, argv: [], shown: false }], `a record's own run, not shown, its first two words, then its row's run (${JSON.stringify(rustc.runs)})`);
  assert(m.pic.files.every(e => (e.who ?? []).every(x => x.length >= 5)), "every row sent with its run");
  noErrors(w);
  pass("3 (the engine's mod side): Settings › Watch's line from the answer's not_watched (a stub's list, the fake's, none); held.details in the eye-off mark and its words, summed across joined spaces, five held keys; rows' runs kept by the chips' partial rows, joined spaces' merged rows and the change log's compare; the fake sends rows with runs and circles and records with runs");
}

// ---- 4. the eye-off mark as the gates read it ----------------------------------------------------------------------------
if (on(4)) {
  const FI = mod.files, KEYS = ["others", "backups", "idle", "devices", "details"];
  // (The recorder's readout of the mark (sync-patch.js heldVals) and the gate's want (sync-verdict2.py:600, expect.py
  // held_of: each count a whole number over 0, else 0; shown while one of them is over 0; details compared where the
  // build has the key).)
  const drawn = pic => { const H = FI.heldBackOf(pic); return H ? [1, H.reads ?? 0, ...KEYS.map(k => (k in H ? H[k] : null))] : [0, 0, 0, 0, 0, 0, null]; };
  const whole = v => { const x = Number(v); return Number.isFinite(x) && x > 0 ? Math.floor(x) : 0; };
  const want = (pic, d) => {
    const h = { reads: whole(pic.hidden_reads), ...Object.fromEntries(KEYS.map(k => [k, whole(pic.held?.[k])])) };
    return [Object.values(h).some(x => x > 0) ? 1 : 0, h.reads, h.others, h.backups, h.idle, h.devices, d[6] !== null ? h.details : null];
  };
  const cases = [
    ["the smokes' reel (an engine before devices and details): its reads", { hidden_reads: 167173, held: { others: 0, backups: 0, idle: 0 } }, true],
    ["devices' touches", { hidden_reads: 0, held: { ...HELD_NONE(), devices: 4 } }, true],
    ["folders opened while File details is off, alone", { hidden_reads: 0, held: { ...HELD_NONE(), details: 7 } }, true],
    ["all five and the reads", { hidden_reads: 12, held: { others: 1, backups: 2, idle: 3, devices: 4, details: 5 } }, true],
    ["nothing held back", { hidden_reads: 0, held: HELD_NONE() }, false],
    ["no held at all", { hidden_reads: 0 }, false],
  ];
  for (const [what, pic, mark] of cases) {
    const d = drawn(pic), x = want(pic, d);
    assert.deepEqual(d, x, `${what}: the mark as the gates read it, ${JSON.stringify(d)}, is their want ${JSON.stringify(x)}`);
    assert.equal(d[0], mark ? 1 : 0, `${what}: the mark ${mark ? "shown" : "not shown"}`);
    if (mark) assert(d[5] !== null && d[6] !== null, `${what}: the mark has its devices and details (0db4e619: devices null, the smokes' 9 mismatches; c83c6466: details null) (${JSON.stringify(d)})`);
  }
  pass("4 (the gates' eye-off readout): the mark read as the gates' recorder reads it is their want for the smokes' reel, devices, details alone, all five and none; it always carries devices and details, so the 9 smoke mismatches (0db4e619's mark had no devices) can't come again");
}

// ---- 5. (part MERGE-2M2d1) the eye-off mark's click opens the section whose switch holds the most held back ------------
if (on(5)) {
  // (Each case: the picture's hidden_reads and held, and the section its click opens. held.details is Watch › File
  // details's; the reads (Show › Library reads) and held's others, backups, idle and devices are Show's switches. The
  // largest single count picks the section; a tie goes to Show.)
  const cases = [
    ["held.details alone", 0, { details: 7 }, "watch"],
    ["held.details over every other count", 3, { others: 2, backups: 1, devices: 5, details: 6 }, "watch"],
    ["held.details tied with the largest other (devices)", 0, { devices: 4, details: 4 }, "show"],
    ["held.details tied with the reads", 9, { details: 9 }, "show"],
    ["held.details under another count (others)", 0, { others: 5, details: 3 }, "show"],
    ["held.details under another count (backups)", 0, { backups: 6, details: 2 }, "show"],
    ["held.details under another count (idle)", 0, { idle: 4, details: 1 }, "show"],
    ["the reads alone", 14920, {}, "show"],
    ["held's other keys, no details", 0, { others: 1, backups: 2, idle: 3, devices: 4 }, "show"],
  ];
  const NAME = { watch: "Watch", show: "Show" };
  for (const [what, reads, held, want] of cases) {
    const w = await treeWorld(), T0 = H().clock + 50;
    await show(w, picture(1, T0, [proc("1@1", "bash", [], { started: T0 - 60_000 })], [entry("a.txt", [["1@1", "read", 1, T0 - 100]])], { hidden_reads: reads, more: { held: { ...HELD_NONE(), ...held } } }));
    await w.frame(); await w.frame();
    const id = w.byId("files-held") ? "files-held" : "list-held";
    assert(w.byId(id), `5 ${what}: the eye-off mark drawn (the files Inspector's head or the strip)`);
    // (Its click: one settings window, on the section's page.)
    const n = w.h.overlays.length;
    await w.click(id);
    const ov = w.h.overlays.slice(n);
    assert(ov.length === 1 && ov[0].props?.role === "settings" && ov[0].props?.section === want, `5 ${what}: a click opens Settings on ${NAME[want]} (${JSON.stringify(ov.map(o => o.props))})`);
    const W = await settingsWin(w, ov[0].props.section), rows = W.rows();
    if (want === "watch") assert(rows.includes("kind-stat") && rows.every(r => r.startsWith("kind-")), `5 ${what}: the window shows Watch's page, File details among its rows (${rows.join(", ")})`);
    else assert(rows.includes("show-library") && rows.every(r => r.startsWith("show-")), `5 ${what}: the window shows Show's page (${rows.join(", ")})`);
    W.close();
    // (Its words name the section the click opens: the hint bar shows them on hover (fitted to its width, so a long list
    // loses its end on screen: the monitor's words for the mark, hintOf, are read whole).)
    await w.hover(id); await w.frame();
    const shownWords = text(w.byId("hint-text")), words = w.monitor().hintOf({ id, kind: "files-held" })?.text ?? "";
    await w.hover(id, false);
    assert(shownWords.startsWith("Held back in sp: "), `5 ${what}: the hint bar shows the mark's words on hover (${shownWords})`);
    assert(words.startsWith("Held back in sp: ") && words.endsWith(`\u00b7 a click opens Settings \u203a ${NAME[want]}`), `5 ${what}: its words name ${NAME[want]} (${words})`);
    noErrors(w);
  }
  pass("5 (the eye-off mark's click): it opens the settings window on the section whose switch holds the largest count held back (Watch for held.details alone or over every other count, Show for the reads and held's other keys and on a tie), and its words name that section");
}

console.log(`merge2m2c1.mjs: ${passed} passed`);
