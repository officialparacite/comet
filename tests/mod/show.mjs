// Part SHOW-M (Dec 13 2026): the mod's half of comet's Show switches (~/.local/state/comet-dev/show-contract.md; the
// owner: "We can't lie to users. We can have sane defaults but should not hide things from user"). Built by hand from the
// contract (its §2-§6 and changes-protocol.md's "Processes as changes"), each section failing on fd83063 (part CRASH's
// head, the mod before this part: COMET_MOD=<its mod/mods/comet>):
//    1. the fake engine's Show answers and Settings › Show (its rows, words, clicks, the shared keys, presets apart);
//    2. every picture's `show` and `held`; the held-back mark (each count, joined spaces summed, its click);
//    3. Library reads: half-bright rows (name, icon, meter), no ripple and no slot, never followed, pointing at half, the
//       files Inspector and History half bright, the 👁 chip's and the row's words;
//    4. Every run its own comet: 12 runs 12 rows and cables; the cable cap (64 and +N with the Safety limit on, off all);
//    5. Busy folders open: a 588-row folder stays open, a change lays out at once, the counts the same;
//    6. Shells and idle terminals; 7. Wrappers; 8. Backup files in saves; 9. Other accounts' programs (and Linux's note);
//   10. History's caps: "+N older let go", N right, cleared by the 🧹;
//   11. processes as changes: the fake's answers, the Book's (held procs' places, last30 moved), equivalence with whole
//       pictures at every step, a misfit asking whole;
//   12. SHOW-E's every-switch scene (tests/fixtures/answers/mac-scene-show.json, or COMET_SHOW_SCENE) through the monitor:
//       library rows dim, runs as comets, shells listed (skipped while the file isn't here: it comes with show-engine).
//   node tests/mod/show.mjs        (SHOW_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { world, S, text, opv, loadMod, riftSpace, MOD, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();
import { changesSeries, digestOf, SHOW_KEYS, SHOW_WORDS, SHOW_WHY_LINUX, procOrder as fakeOrder, moved30 as fakeMoved } from "./fakecore.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), LK = mod.look, RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const ONLY = process.env.SHOW_ONLY ? Number(process.env.SHOW_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const T0 = 1_800_000_000_000;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
const hintNow = w => text(w.byId("comet-hint"));
// A process entry as the engine sends it (picture.rs), O on top.
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0, ended: o.ended ?? null, count: o.count ?? 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: o.read ?? 0, written: 0, read_out: 0, written_out: 0, last30: o.last30 ?? Z30(), outside: o.outside ?? false, ...(o.more ?? {}) };
}
// A touched entry: PATH last touched by BY doing DID at T, O on top.
const entry = (path, by, did, t, o = {}) => ({ path, did, last: t, score: 1, who: [[by, did, 1, t]], ...o });
// A whole picture of the rift space.
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: RIFT, name: "rift", folder: FOLDER, ...(o.space ?? {}) }, procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [],
    unseen: 0, hidden_reads: o.hidden ?? 0, missed: 0, ...(o.show ? { show: o.show } : {}), ...(o.held ? { held: o.held } : {}), ...(o.more ?? {}) };
}
const ALL_ON = Object.fromEntries(SHOW_KEYS.map(k => [k, true]));
const showWith = more => ({ ...Object.fromEntries(SHOW_KEYS.map(k => [k, false])), ...more });

// Comet's settings window over world W, opened from its gear (cur.mjs's): its parts by id, a click on one.
async function settingsWin(w, props = null) {
  let spec;
  if (props) spec = { props: { role: "settings", at: Date.now(), ...props } };
  else { await w.click(await w.viaMore("top-gear")); spec = w.h.overlays.at(-1); }
  const win = S.open(mod.main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: "ov1" };
  const W = { win, t: null, spec };
  W.draw = async () => { await S.settle(); S.draw(win); W.t = S.tree(win); return W.t; };
  W.sid = id => W.t.all.find(n => S.idOf(n) === id);
  W.ids = re => W.t.all.map(n => S.idOf(n) ?? "").filter(id => re.test(id));
  W.click = async id => { const n = W.sid(id); assert(n, `${id} drawn`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); await W.draw(); await w.frame(); await w.frame(16); await W.draw(); };
  W.hover = async id => { const n = W.sid(id); assert(n, `${id} drawn`); w.fire(n, "on_hover", true); await W.draw(); return text(W.sid("settings-hint")); };
  W.rows = () => W.ids(/^settings-row-/).map(id => id.slice(13));
  W.on = id => { const n = W.sid(`settings-${id}`); return Boolean(n && n.ops.some(o => o[0] === "bg" && o[1] === LK.AMBER)); };
  await W.draw(); await W.draw();
  return W;
}
// ((MOD-2C4c) And Devices after Library reads (engine-2c1 3c39cc2: show.devices).)
// ((MERGE-2M2c1) No Values in commands: comet-core sends command lines whole.)
const SHOW_ROWS = ["show-library", "show-devices", "show-busy", "show-backups", "show-repeats", "show-shells", "show-wrappers", "show-others"];

// ---- 1. Settings › Show ---------------------------------------------------------------------------------------------
if (on(1)) {
  // (The fake engine first: its settings answer carries show and show_why, its show command takes one key, refuses bad
  // words in the engine's.)
  {
    const w = await world({ pics: [picture(1, T0, [], [])] }), c = w.core;
    const ask = async args => JSON.parse((await c.exec(args, {}, null)).stdout);
    const a = await ask(["settings"]);
    assert.deepEqual(a.show, showWith({}), "the settings answer's show: the six, all off at first");
    assert.deepEqual(Object.keys(a.show), SHOW_KEYS, "in the engine's order");
    assert.deepEqual(a.show_why, Object.fromEntries(SHOW_KEYS.map(k => [k, null])), "show_why: each null (it can act here)");
    const b = await ask(["settings", "show", "repeats", "on"]);
    assert.deepEqual(b.show, showWith({ repeats: true }), "settings show repeats on: that key alone");
    const x = await ask(["settings", "show", "colours", "on"]), y = await ask(["settings", "show", "library", "yes"]);
    assert.equal(x.code, "bad_args"); assert.equal(x.message, SHOW_WORDS.key("colours"));
    assert.equal(y.code, "bad_args"); assert.equal(y.message, "a Show switch is on or off, not yes");
    assert.deepEqual(c.settings.show, showWith({ repeats: true }), "nothing changed by the refused ones");
    c.refused.length = 0;
    // (Every picture carries show (the core's when the picture has none) and held (zeros unless given).)
    const p = JSON.parse((await c.exec(["next", "--space", RIFT, "--wait", "0"], {}, null)).stdout);
    // ((MOD-2C4c) held.devices too, as engine-2c1 3c39cc2 sends it.)
    // ((MERGE-2M2c1, ENG-2C6's item 4) Five held keys: details too.)
    assert.deepEqual([p.show, p.held], [showWith({ repeats: true }), { others: 0, backups: 0, idle: 0, devices: 0, details: 0 }], "a picture's show and held");
    S.closeCopy(w.root);
  }
  const w = await world({ pics: [picture(1, T0, [], [])] }), m = w.monitor();
  await w.frame();
  const W = await settingsWin(w);
  assert.deepEqual(W.ids(/^settings-section-/), ["settings-section-watch", "settings-section-show", "settings-section-map"], "Show between Watch and Map");
  await W.click("settings-section-show");
  assert.deepEqual(W.rows(), SHOW_ROWS, "its rows in the contract's order: files, then processes");
  const page = text(W.sid("settings-page"));
  assert(page.includes("What comet holds back to keep the map readable. Each switch shows it; off is how comet starts. Whole environments are never kept or shown. The kinds of events are in Watch."), "its about line");
  const words = {
    "show-library": ["Library reads", "Reads of the system's own files and toolchains (/usr, /System, ~/.rustup, a program reading its own file) are counted, not drawn. On, they're dim rows.", "Hundreds more rows while a build runs; off at first."],
    "show-devices": ["Devices", "Touches of devices, named pipes and sockets by their path (/dev/null, /dev/tty, a terminal's /dev/pts/2) are counted, not drawn. On, they're dim rows.", "A few more rows a command (most programs write to /dev/null or read /dev/tty); off at first."],
    "show-busy": ["Busy folders open", "A folder with more than 40 live rows folds into one row with its count. On, it stays open.", "Thousands of rows in a big build; the safety limit may then show +N more; off at first."],
    "show-backups": ["Backup files in saves", "An editor saving through a backup (nvim makes main.rs~ and deletes it) counts as main.rs's save. On, the backup gets its own row, made and deleted.", "One more row a save; off at first."],
    "show-repeats": ["Every run its own comet", "Programs of one name under one parent share one comet with their count (rustc 54). On, each run is its own comet while it runs.", "More comets and cables while a build runs; off at first."],
    "show-shells": ["Shells and idle terminals", "An agent stands for its terminal's shell, and a terminal where nothing touched a file has no comet. On, every terminal's shell is a comet, an idle one reading idle.", "One comet a terminal; off at first."],
    "show-wrappers": ["Wrappers", "node, bun and the sh round a command only start another program, so they fold into the chain the Inspector lists. On, each is its own comet.", "A few more comets; off at first."],
    "show-others": ["Other accounts' programs", "Programs of other accounts on this computer (root's, Spotlight's) that touch this space's files are dropped. On, they're gray comets with their account's name.", "More gray comets after a build, while Spotlight reads what it wrote; off at first. On Linux it also widens the watcher to every account."],
  };
  for (const id of SHOW_ROWS) { const t = text(W.sid(`settings-row-${id}`)); for (const s of words[id]) assert(t.includes(s), `${id}'s words: ${s.slice(0, 40)} (${t.slice(0, 120)})`); assert(!W.on(id), `${id} off at first`); }
  // (An engine row's click: comet-core settings show KEY on, the answer drawn (on), carried to every copy; again: off.)
  const n0 = w.core.calls.length;
  await W.click("settings-row-show-library");
  assert.deepEqual(w.core.calls.slice(n0).filter(a => a[0] === "settings" && a.length > 1), [["settings", "show", "library", "on"]], "Library reads' click: settings show library on");
  assert(W.on("show-library") && w.core.settings.show.library === true, "drawn on from the answer");
  assert.equal(w.h.shared.get("comet.settings.at")?.answer?.show?.library, true, "the answer carried in comet.settings.at");
  for (const [id, key] of [["show-devices", "devices"], ["show-backups", "backups"], ["show-repeats", "repeats"], ["show-shells", "shells"], ["show-others", "others"]]) {
    const k = w.core.calls.length;
    await W.click(`settings-row-${id}`);
    assert.deepEqual(w.core.calls.slice(k).filter(a => a[0] === "settings" && a.length > 1), [["settings", "show", key, "on"]], `${id}'s click: settings show ${key} on`);
  }
  const k1 = w.core.calls.length;
  await W.click("settings-row-show-library");
  assert.deepEqual(w.core.calls.slice(k1).filter(a => a[0] === "settings" && a.length > 1), [["settings", "show", "library", "off"]], "again: off");
  assert(!W.on("show-library"), "drawn off");
  // (A mod row: its shared key written once, true; nothing written at a draw.)
  const sw0 = w.h.sharedWrites.length;
  await W.click("settings-row-show-busy");
  for (let i = 0; i < 4; i++) { await W.draw(); await w.frame(16); }
  assert.deepEqual(w.h.sharedWrites.slice(sw0).filter(x => /^comet\.show\./.test(x[0])), [["comet.show.busy", true]], "Busy folders open: comet.show.busy written once, true");
  assert(W.on("show-busy"), "drawn on");
  const sw1 = w.h.sharedWrites.length;
  await W.click("settings-row-show-wrappers");
  await W.click("settings-row-show-wrappers");
  assert.deepEqual(w.h.sharedWrites.slice(sw1).filter(x => /^comet\.show\./.test(x[0])), [["comet.show.wrappers", true], ["comet.show.wrappers", false]], "Wrappers: comet.show.wrappers true, then false");
  // (Presets hold, set and count none: picking Space or Default leaves each switch as it is, no show command; the row
  // isn't "custom" for a switch; Save as preset keeps none.)
  const before = JSON.stringify([w.core.settings.show, w.h.shared.get("comet.show.busy"), w.h.shared.get("comet.show.wrappers")]);
  const k2 = w.core.calls.length;
  await W.click("settings-preset-space");
  await W.click("settings-preset-default");
  assert.equal(JSON.stringify([w.core.settings.show, w.h.shared.get("comet.show.busy"), w.h.shared.get("comet.show.wrappers")]), before, "a preset picked leaves every Show switch as it was");
  assert(!w.core.calls.slice(k2).some(a => a[0] === "settings" && a[1] === "show"), "no show command from a preset");
  assert(W.sid("settings-preset-default") && !W.sid("settings-preset-custom"), "Default lit, not custom, with switches on");
  // (The note: a show_why sentence: off, can't be switched on.)
  w.core.showWhy.others = SHOW_WHY_LINUX;
  w.core.settings.show.others = false;
  await W.click("settings-section-watch");
  const W2 = await settingsWin(w, { section: "show" });
  assert.deepEqual(W2.rows(), SHOW_ROWS, "opened on the Show page (props.section)");
  assert(text(W2.sid("settings-row-show-others")).includes(SHOW_WHY_LINUX) && !W2.on("show-others"), "Other accounts' programs on Linux: off, its note the engine's sentence");
  const k3 = w.core.calls.length;
  await W2.click("settings-row-show-others");
  assert(!w.core.calls.slice(k3).some(a => a[0] === "settings" && a[1] === "show"), "a row with a why can't be switched on");
  noErrors(w);
  pass("Settings › Show: the fake's show/show_why and settings show (bad words refused in the engine's words); the section between Watch and Map, its eight rows in order with the contract's words, all off; an engine row's click runs settings show KEY on|off and draws the answer; Busy folders open and Wrappers write their shared keys once; presets leave every switch; show_why's note");
}

// ---- 2. The held-back mark ------------------------------------------------------------------------------------------
if (on(2)) {
  const cargo = proc("k@1/cargo", "cargo", { at: "src/a.rs", trail: [["src/a.rs", T0 + 500]], files: [["src/a.rs", 1, T0 + 500]] });
  const base = o => picture(o.seq ?? 1, T0 + 1000, [cargo], [entry("src/a.rs", cargo.id, "read", T0 + 500)], o);
  const markWords = async w => { await w.hover("files-held"); const t = hintNow(w); await w.hover("files-held", false); return t; };
  // (At all zeros: no mark.)
  {
    const w = await world({ pics: [base({})] });
    await w.frame();
    assert(!w.byId("files-held") && !w.byId("list-held"), "no mark while nothing is held back");
    noErrors(w);
  }
  const cases = [
    [{ hidden: 14920 }, "Held back in rift: 14,920 reads of the system's own files \u00b7 a click opens Settings \u203a Show"],
    [{ held: { others: 312 } }, "Held back in rift: 312 touches by other accounts' programs \u00b7 a click opens Settings \u203a Show"],
    [{ held: { backups: 9 } }, "Held back in rift: 9 backup files in saves \u00b7 a click opens Settings \u203a Show"],
    [{ held: { idle: 2 } }, "Held back in rift: 2 idle terminals \u00b7 a click opens Settings \u203a Show"],
    [{ hidden: 14920, held: { others: 312, backups: 9, idle: 2 } }, "Held back in rift: 14,920 reads of the system's own files \u00b7 312 touches by other accounts' programs \u00b7 9 backup files in saves \u00b7 2 idle terminals \u00b7 a click opens Settings \u203a Show"],
    [{ hidden: 14920, show: showWith({ library: true }) }, "Held back in rift: 14,920 reads of the system's own files from before Library reads was on \u00b7 a click opens Settings \u203a Show"],
  ];
  for (const [o, want] of cases) {
    const w = await world({ pics: [base(o)] });
    await w.frame();
    assert(w.byId("files-held"), `the mark in the files Inspector's head (${JSON.stringify(o)})`);
    assert.equal(await markWords(w), want, "its words");
    noErrors(w);
  }
  // (Joined spaces summed: beta added to the view (its tab's +), its counts added to the shown space's, both named.)
  {
    const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
    const picB = (seq, at) => ({ comet: 1, kind: "picture", seq, at, space: { id: "sp2", name: "beta", folder: BETA.folder, always: false, open: true },
      files: [entry("src/err.rs", "9101@77", "write", at - 20)], outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 20, held: { others: 4, backups: 0, idle: 1 },
      procs: [proc("9101@77", "make", { pid: 9101, terminal: "t9", at: "src/err.rs", files: [["src/err.rs", 1, at - 20]], started: at - 900 })] });
    mod.main.forgetHistories?.();
    const w = await world({ spaces: [riftSpace(), BETA], pics: [base({ hidden: 100, held: { others: 3 } })], claim: true, size: [2100, 1100], opened: [RIFT, "sp2"], history: "off" }), m = w.monitor();
    w.core.bySpace = { sp2: [picB(1, m.now())] };
    await w.frame(60);
    await w.click("top-tab-join:sp2");
    w.core.pushTo("sp2", picB(2, m.now()));
    for (let i = 0; i < 8 && m.pic?.space?.joined?.[0]?.seq !== 2; i++) await w.frame(60);
    assert.equal(m.pic.spaces?.length, 2, "(beta added to the view)");
    const t = await markWords(w);
    assert.equal(t, "Held back in rift and beta: 120 reads of the system's own files \u00b7 7 touches by other accounts' programs \u00b7 1 idle terminal \u00b7 a click opens Settings \u203a Show", "two joined spaces summed, both named");
    noErrors(w);
  }
  // (Its click: Settings on its Show page.)
  {
    const w = await world({ pics: [base({ held: { backups: 1 } })] });
    await w.frame();
    const n = w.h.overlays.length;
    await w.click("files-held");
    const ov = w.h.overlays.slice(n);
    assert(ov.length === 1 && ov[0].props?.role === "settings" && ov[0].props?.section === "show", `a click opens Settings on Show (${JSON.stringify(ov.map(o => o.props))})`);
    const W = await settingsWin(w, ov[0].props);
    assert.deepEqual(W.rows(), SHOW_ROWS, "the window shows the Show page");
    noErrors(w);
  }
  pass("the held-back mark: none at all zeros; shown in the files Inspector's head for each count alone (hidden_reads, held.others, held.backups, held.idle) with the contract's words, Library reads on reads \"from before\"; joined spaces summed (join.js); its click opens Settings on Show");
}

// Every node under N (itself too), and the colours they're drawn in (text and fills).
const under = n => { const out = []; const walk = x => { if (!x || typeof x === "string") return; out.push(x); for (const k of x.kidsResolved ?? []) walk(k); }; walk(n); return out; };
const colorsIn = n => new Set(under(n).flatMap(x => x.ops.filter(o => o[0] === "text_color" || o[0] === "bg").map(o => String(o[1]))));
const TD = await import((await import("./harness.mjs")).modFile("treedraw"));
const FL = await import((await import("./harness.mjs")).modFile("files"));

// ---- 3. Library reads -----------------------------------------------------------------------------------------------
if (on(3)) {
  // (cargo read 10 library files (/usr/lib/..., flagged `library`) then touched 3 of the project's, and read one library
  // file last; its places name them all, the library ones too (the engine never sends one: a mod that rippled them would
  // show here).)
  const t = T0 + 400, LIBS = Array.from({ length: 10 }, (_, i) => `/usr/lib/lib${String.fromCharCode(97 + i)}.dylib`), REAL = ["src/a.rs", "src/b.rs", "src/c.rs"], LAST = "/usr/lib/libz.dylib";
  // (And a library read inside the project: cargo reading its own executable.)
  const OWN = "target/debug/cargo-x";
  const places = [...LIBS.map((p, i) => [p, "read", t + i]), [OWN, "read", t + 50], ...REAL.map((p, i) => [p, i === 1 ? "write" : "read", t + 100 + i * 10]), [LAST, "read", t + 300]];
  const trail = places.map(x => [x[0], x[2]]);
  const cargo = proc("k@1/cargo", "cargo", { at: LAST, trail, files: places.map(x => [x[0], 1, x[2]]).reverse(), places, read: 13 });
  const files = [...REAL.map((p, i) => entry(p, cargo.id, i === 1 ? "write" : "read", t + 100 + i * 10)), entry(OWN, cargo.id, "read", t + 50, { library: true })];
  const outside = [...LIBS, LAST].map((p, i) => entry(p, cargo.id, "read", i < 10 ? t + i : t + 300, { library: true }));
  const pic = picture(1, T0 + 800, [cargo], files, { outside, show: showWith({ library: true }), more: { lib_left: 0 } });
  const w = await world({ pics: [pic], history: 300 }), m = w.monitor();
  await w.frame(); await w.frame(30);
  const rowOf = p => m.L.row.get(m.L.rowOf.get(p));
  const lr = rowOf(LIBS[0]), rr = rowOf("src/a.rs");
  assert(lr && rr, "(both rows on the tree)");
  assert(lr.lib === true && !rr.lib, `a library entry's file row is a library row (${lr.lib}), a real one isn't (${rr.lib})`);
  assert(!m.L.rows.some(r => r.kind !== "file" && r.lib), `folders on a library path are plain folder rows (${m.L.rows.filter(r => r.kind !== "file" && r.lib).map(r => r.key)})`);
  // Half bright: its name, kind icon and meter in its hue mixed 50% toward its own fill; its frame and card a live row's.
  const lc = TD.listColors(lr), rc = TD.listColors(rr), half = LK.libOf(lr.color, lc.fill);
  assert.equal(LK.LIB_LEVEL, 0.5, "LIB_LEVEL 0.5 (look.js)");
  assert(lc.name === half && lc.icon === half && half === LK.mix(lr.color, lc.fill, 0.5), `its name and icons half bright (${lc.name} ${lc.icon}, want ${half})`);
  assert(lc.frame === rc.frame.replace(rr.color.slice(0, 7), lr.color.slice(0, 7)) && lc.fill === LK.mix(LK.CARD_BG, lr.color, TD.LIST_FILL_MIX), "its frame and card a live row's");
  assert(rc.name === LK.FG && rc.icon === rr.color, "a real row at full");
  const drawn = w.byId(lr.id);
  assert(drawn && colorsIn(drawn).has(half) && !colorsIn(drawn).has(LK.FG), `drawn half bright (${[...colorsIn(drawn ?? { ops: [] })]})`);
  const meter = w.tree().all.find(n => String(S.idOf(n) ?? "").startsWith(`meter:${lr.id}~list`));
  assert(meter && colorsIn(meter).has(LK.libOf(lr.color, LK.mix(LK.CARD_BG, lr.color, TD.LIST_FILL_MIX))) && !colorsIn(meter).has(lr.color), "its meter half bright");
  // No ripple, no slot (10 library reads first: the 3 real touches run their 3 ripples), never followed.
  const keys = m.flow.ripples.map(r => r.key), real = REAL.map(p => m.L.rowOf.get(p));
  assert.deepEqual([...keys].sort(), [...real].sort(), `ripples for the 3 real touches alone (${keys})`);
  assert.equal(m.flow.newest(Infinity)?.key, m.L.rowOf.get("src/c.rs"), "follow's row: the newest real touch's, not the library read after it");
  // Pointing: cargo pointed at, its library rows lit to half, its real ones full.
  await w.hover(`insp-proc:${cargo.id}`);
  await w.frame(mod.point.POINT_DWELL_MS + 20); await w.frame();
  assert(m.pointing?.on?.(), "(cargo pointed at)");
  assert.deepEqual([m.fadeAt("row", lr.key), m.fadeAt("row", rr.key)], [LK.LIB_LEVEL, 1], "pointing lights a library row to half, a real one to full");
  assert.deepEqual([m.fadeAt("file", LIBS[0]), m.fadeAt("file", OWN), m.fadeAt("file", "src/a.rs")], [LK.LIB_LEVEL, LK.LIB_LEVEL, 1], "the files Inspector's rows too, a library file inside the project's as well");
  await w.hover(`insp-proc:${cargo.id}`, false);
  await w.frame(400);
  // The files Inspector's row half bright.
  const fname = w.byId(`files-name:${LIBS[0]}`), rname = w.byId("files-name:src/a.rs");
  assert(fname && colorsIn(fname).has(LK.libOf(lr.color, LK.FRAME_BG)) && rname && colorsIn(rname).has(rr.color), "the files Inspector's library row half bright, a real one in its hue");
  // The 👁 chip's words and the row's words.
  await w.hover("top-kind:read");
  assert(hintNow(w).includes("12 of the reads are library reads"), `the read chip says how many are library reads (${hintNow(w)})`);
  await w.hover("top-kind:read", false);
  assert.equal(m.rowHint(lr).text, `/usr/lib/liba.dylib \u00b7 read by cargo ${mod.history.agoOf(m.now() - t)} \u00b7 a library read (Settings \u203a Show)`, "a library row's words");
  // History: once its row's life ran out, its history row half bright too.
  const later = picture(2, T0 + 30000, [{ ...cargo, running: false, ended: T0 + 900, places: [] }], files, { outside, show: showWith({ library: true }) });
  w.core.push(later);
  await w.frame(100); await w.frame(100); await w.frame();
  const hrow = m.F.hist?.find(h => h.path === LIBS[0]);
  assert(hrow && hrow.lib === true, `the library file below the line, as a library entry (${m.F.hist?.length})`);
  const hn = w.byId(`files-hist:${LIBS[0]}`);
  assert(hn && colorsIn(hn).has(LK.alpha(LK.libOf(hrow.color, LK.FRAME_BG), mod.halves.HIST_NAME)), "History's library row half bright, then dimmed as history");
  // Off: no entry carries `library`, every row as before.
  const plain = l => l.map(e => { const { library: _l, ...x } = e; return x; });
  const w0 = await world({ pics: [picture(1, T0 + 800, [cargo], plain(files), { outside: plain(outside) })] }), m0 = w0.monitor();
  await w0.frame(); await w0.frame(30);
  assert(!m0.L.rows.some(r => r.lib), "no library rows without the flag");
  noErrors(w); noErrors(w0);
  pass("Library reads: a library entry's row half bright (name, kind icon and meter in its hue 50% toward its fill; card and frame a live row's), no ripple and no slot (10 library reads before 3 real touches: the 3 ripple), never followed, pointing lights it to half, the files Inspector and History rows half bright; the read chip's and the row's words");
}

// ---- 4. Every run its own comet, and the cable cap ------------------------------------------------------------------
if (on(4)) {
  // (12 runs of rustc under cargo, each its own entry (`{cargo}/rustc@pid@start`, count 1): 12 rows, 12 cables.)
  const at = T0 + 900, kiro = proc("1@1/kiro", "kiro", { agent: "kiro", at: "src/k.rs", trail: [["src/k.rs", at - 500]], files: [["src/k.rs", 1, at - 500]], places: [["src/k.rs", "read", at - 500]] });
  // ((FIX-2Cv2) A: the picture's time, the runs touching just before it; SEQ its number.)
  const runs = (n, A = at) => Array.from({ length: n }, (_, i) => { const path = `src/r${i}.rs`, tt = A - 100 + i;
    return proc(`1@1/kiro/cargo/rustc@${2000 + i}@${T0 + i}`, "rustc", { pid: 2000 + i, parent: "1@1/kiro", agent: "kiro", started: T0 + i, at: path, trail: [[path, tt]], files: [[path, 1, tt]], places: [[path, "read", tt]] }); });
  const kiroAt = A => A === at ? kiro : proc("1@1/kiro", "kiro", { agent: "kiro", at: "src/k.rs", trail: [["src/k.rs", A - 500]], files: [["src/k.rs", 1, A - 500]], places: [["src/k.rs", "read", A - 500]] });
  const picOf = (n, A = at, seq = 1) => { const rs = runs(n, A); return picture(seq, A, [kiroAt(A), ...rs], [entry("src/k.rs", kiro.id, "read", A - 500), ...rs.map(r => entry(r.at, r.id, "read", r.trail[0][1]))], { show: showWith({ repeats: true }) }); };
  // ((FIX-2Cv2) The +N counts a held-back process from a wiring that saw a new touch of it to the next (flow.js wire's
  // capOut): so the cap's count is read just after a second picture whose runs touch again (Q: that picture), not after a
  // relayout of the first.)
  const again = async (w, m, q) => { w.core.push(q); for (let i = 0; i < 40 && m.pic?.seq !== q.seq; i++) await w.frame(16); await w.frame(); await w.frame(); };
  {
    const w = await world({ pics: [picOf(12)] }), m = w.monitor();
    await w.frame(); await w.frame(700); await w.frame();
    const rows = w.ids(x => /^insp-proc:.*rustc@/.test(x));
    assert.equal(rows.length, 12, `12 runs: 12 rows in the process Inspector (${rows.length})`);
    assert.equal(m.flow.cables.filter(c => /rustc@/.test(c.id)).length, 12, "and 12 cables");
    assert(!w.byId("flow-capped") && m.flow.capped === 0, "no cap at 13 cables");
    noErrors(w);
  }
  // (100 touching at once with the Safety limit on: 64 cables, the join's +36 with its words; the one pointed at keeps its
  // cable; the limit off: all 101.)
  {
    const w = await world({ pics: [picOf(100)], shared: { "comet.safety": true }, size: [2000, 1100] }), m = w.monitor();
    await w.frame(); await w.frame(700); await w.frame();
    await again(w, m, picOf(100, m.now(), 2));
    assert.equal(m.flow.cables.length, 64, `the Safety limit on: 64 cables (${m.flow.cables.length})`);
    assert.equal(m.flow.capped, 37, "37 not drawn (101 touching)");
    const pill = w.byId("flow-capped");
    assert(pill && text(pill) === "+37", `the join's pill +37 (${pill && text(pill)})`);
    await w.hover("flow-capped");
    // ((FIX-2Cv2) Its words name the setting that sets the cap, by its path in the settings window.)
    assert(hintNow(w).startsWith("37 cables not drawn: Settings \u203a Map \u203a Safety limit is on"), `its words (${hintNow(w)})`);
    await w.hover("flow-capped", false);
    // (The newest-touching kept: the 36 oldest runs and kiro (oldest of all) left out.)
    assert(!m.flow.byId.has(kiro.id) && !m.flow.byId.has("1@1/kiro/cargo/rustc@2000@" + T0) && m.flow.byId.has("1@1/kiro/cargo/rustc@2099@" + (T0 + 99)), "the newest-touching first");
    noErrors(w);
    // (A process with an alert keeps its cable: kiro, the oldest, alerted: drawn, one more rustc left out.)
    const alerted = q => { q.alerts = [{ path: "src/k.rs", kind: "read", proc: kiro.id, at: at - 500, seen: false }]; q.files.find(e => e.path === "src/k.rs").sensitive = true; return q; };
    const pa = alerted(picOf(100));
    const wa = await world({ pics: [pa], shared: { "comet.safety": true }, size: [2000, 1100] }), ma = wa.monitor();
    await wa.frame(); await wa.frame(700); await wa.frame();
    await again(wa, ma, alerted(picOf(100, ma.now(), 2)));
    assert(ma.flow.byId.has(kiro.id) && ma.flow.cables.length === 64 && ma.flow.capped === 37, `an alerted process keeps its cable under the cap (${ma.flow.byId.has(kiro.id)}, ${ma.flow.cables.length}, ${ma.flow.capped})`);
    noErrors(wa);
    const w2 = await world({ pics: [picOf(100)], shared: { "comet.safety": false }, size: [2000, 1100] }), m2 = w2.monitor();
    await w2.frame(); await w2.frame(700); await w2.frame();
    assert(m2.flow.cables.length === 101 && m2.flow.capped === 0 && !w2.byId("flow-capped"), `the Safety limit off: every cable (${m2.flow.cables.length})`);
    noErrors(w2);
  }
  pass("Every run its own comet: 12 runs give 12 rows and 12 cables; the cable cap: 101 touching with the Safety limit on draw 64 (the newest-touching), the join's +37 pill with its words; off, every one");
}

// ---- 5. Busy folders open -------------------------------------------------------------------------------------------
if (on(5)) {
  const at = T0 + 2000, rustc = proc("1@1/cargo/rustc", "rustc", { at: "target/debug/deps/f0.rmeta", trail: [["target/debug/deps/f0.rmeta", at - 100]] });
  const deps = Array.from({ length: 588 }, (_, i) => entry(`target/debug/deps/f${i}.rmeta`, rustc.id, "write", at - 100 - i));
  rustc.files = deps.slice(0, 50).map(e => [e.path, 1, e.last]);
  const pic = picture(1, at, [rustc], deps);
  const DEPS = "target/debug/deps";
  const counts = m => [m.F.rows.length, m.counts ? JSON.stringify(m.counts()) : null];
  const w = await world({ pics: [pic] }), m = w.monitor();
  await w.frame(); await w.frame();
  const busy = () => m.L.rows.find(r => r.key === DEPS || r.real === `${FOLDER}/${DEPS}`);
  assert(busy()?.busy && busy().busy.count === 588, `off: target/debug/deps/ folds busy (${busy()?.busy?.count})`);
  const off = counts(m);
  S.setShared("comet.show.busy", true);
  for (let i = 0; i < 6 && busy()?.busy; i++) await w.frame(16);
  assert(!busy()?.busy && m.L.rows.filter(r => r.kind === "file" && String(r.key).startsWith(`${DEPS}/`)).length === 588, "on: it stays open, its 588 rows shown (laid out at once, no new picture)");
  assert.deepEqual(counts(m), off, "the strip's and the chips' counts the same either way");
  S.setShared("comet.show.busy", false);
  for (let i = 0; i < 6 && !busy()?.busy; i++) await w.frame(16);
  assert(busy()?.busy, "off again: folded");
  S.setShared("comet.show.busy", "yes");
  for (let i = 0; i < 6; i++) await w.frame(16);
  assert(busy()?.busy, "a bad value reads off");
  noErrors(w);
  pass("Busy folders open: target/debug/deps/ with 588 live rows folds with the switch off, stays open on (laid out again at once at the change, no picture needed), folds off again and with a bad value; the files' and chips' counts the same either way");
}

// ---- 6. Shells and idle terminals; 7. Wrappers ----------------------------------------------------------------------
if (on(6) || on(7)) {
  // (A terminal: zsh › kiro-cli › bash › cargo; cargo touched src/a.rs; a second terminal idle (its entry made at picture
  // time). With Shells on the engine flags the shells.)
  const at = T0 + 720_000, t = at - 400;
  // (The agent's terminal's shell carries the agent's name, as the engine sends it: a shell flagged is a root all the same.)
  const zsh = proc("100@1", "zsh", { pid: 100, terminal: "w1:p1", agent: "kiro", started: T0 });
  const kiro = proc("100@1/kiro-cli", "kiro-cli", { parent: zsh.id, agent: "kiro", terminal: "w1:p1", started: T0 + 10 });
  const bash = proc("100@1/kiro-cli/bash", "bash", { parent: kiro.id, agent: "kiro", terminal: "w1:p1", started: at - 2000 });
  const cargo = proc("100@1/kiro-cli/bash/cargo", "cargo", { parent: bash.id, agent: "kiro", terminal: "w1:p1", started: at - 1500, at: "src/a.rs", trail: [["src/a.rs", t]], files: [["src/a.rs", 1, t]], places: [["src/a.rs", "read", t]] });
  const idle = proc("term:w1:p2@" + (T0 + 5), "zsh", { pid: 200, terminal: "w1:p2", started: at - 12 * 60_000, more: { idle: true, shell: true } });
  const picOf = shells => picture(1, at, [shells ? { ...zsh, shell: true } : zsh, kiro, bash, cargo, ...(shells ? [idle] : [])], [entry("src/a.rs", cargo.id, "read", t)], { show: showWith({ shells }), held: { idle: shells ? 0 : 1 } });
  const insp = w => w.ids(x => x.startsWith("insp-proc:")).map(x => x.slice(10));
  if (on(6)) {
    const w = await world({ pics: [picOf(true)] }), m = w.monitor();
    await w.frame(); await w.frame();
    const ids = insp(w), rows = m.D.procs;
    assert(ids.indexOf(zsh.id) >= 0 && ids.indexOf(zsh.id) < ids.indexOf(kiro.id) && ids.indexOf(kiro.id) < ids.indexOf(cargo.id), `on: zsh above kiro-cli above cargo (${ids})`);
    const zr = rows.find(p => p.id === zsh.id), kr = rows.find(p => p.id === kiro.id);
    assert(zr.depth === 0 && kr.depth === 1, `the agent under its shell (depths ${zr.depth}, ${kr.depth})`);
    const zp = m.pic.procs.find(p => p.id === zsh.id), ip = m.pic.procs.find(p => p.id === idle.id);
    assert(typeof zp.hue === "string" && typeof ip.hue === "string" && zp.hue !== m.pic.procs.find(p => p.id === cargo.id).hue, `the shells have hues of their own (${zp.hue}, ${ip.hue})`);
    const ir = rows.find(p => p.id === idle.id);
    assert(ir && ir.file === "idle" && ir.time === "12:00" && /12:00.*idle/.test(text(w.byId(`insp-proc:${idle.id}`))), `an idle terminal's row reads idle, how long its terminal has been open in its time column (${ir?.file}; drawn: ${text(w.byId(`insp-proc:${idle.id}`))})`);
    await w.hover(`insp-proc:${idle.id}`);
    assert(hintNow(w).startsWith("zsh \u00b7 idle 12 min"), `its words: zsh · idle 12 min (${hintNow(w)})`);
    await w.hover(`insp-proc:${idle.id}`, false);
    // (Generation 0: a big head, the agent under it too.)
    const C = mod.comets, F = C.folded(m.pic.procs, new Set([zsh.id, kiro.id, cargo.id]));
    assert.deepEqual([F.gen.get(zsh.id), F.gen.get(kiro.id)], [0, 0], "a shell: generation 0, the agent under it too");
    const w0 = await world({ pics: [picOf(false)] }), m0 = w0.monitor();
    await w0.frame(); await w0.frame();
    const ids0 = insp(w0);
    assert(!ids0.includes(zsh.id) && ids0.includes(kiro.id) && !ids0.includes(idle.id), `off: as today, no shell row (${ids0})`);
    assert(!m0.pic.procs.find(p => p.id === zsh.id).hue, "off: the agent's shell has no hue");
    noErrors(w); noErrors(w0);
    pass("Shells and idle terminals: on (the picture's show.shells), zsh above kiro-cli with its own hue, the agent under it, both generation 0; an idle terminal's row reads idle (12:00 in its time column, \"zsh · idle 12 min\" its words) with a hue; off as today");
  }
  if (on(7)) {
    const w = await world({ pics: [picOf(false)] }), m = w.monitor();
    await w.frame(); await w.frame();
    assert(!insp(w).includes(bash.id), "off: bash folds into kiro › bash › cargo");
    S.setShared("comet.show.wrappers", true);
    for (let i = 0; i < 6 && !insp(w).includes(bash.id); i++) await w.frame(16);
    const ids = insp(w);
    assert(ids.includes(bash.id) && ids.indexOf(bash.id) < ids.indexOf(cargo.id), `on: bash's row, cargo under it (${ids})`);
    assert(typeof m.pic.procs.find(p => p.id === bash.id).hue === "string", "with its hue");
    assert(!ids.includes(zsh.id), "the terminal's shell is Shells and idle terminals', still folded");
    assert(!m.flow.byId.has(bash.id), "no cable: it touches nothing");
    S.setShared("comet.show.wrappers", false);
    for (let i = 0; i < 6 && insp(w).includes(bash.id); i++) await w.frame(16);
    assert(!insp(w).includes(bash.id), "off again: folded");
    noErrors(w);
    pass("Wrappers: kiro › bash › cargo shows bash's row (its hue, cargo under it, no cable) with comet.show.wrappers on, not off; the terminal's shell stays Shells'");
  }
}

// ---- 8. Backup files in saves; 9. Other accounts' programs ----------------------------------------------------------
if (on(8)) {
  const at = T0 + 3000, nvim = proc("1@1/nvim", "nvim", { at: "src/main.rs", trail: [["src/main.rs~", at - 1000], ["src/main.rs", at - 990]], places: [["src/main.rs~", "new", at - 1000], ["src/main.rs", "write", at - 990]] });
  const pic = picture(1, at, [nvim], [entry("src/main.rs", nvim.id, "write", at - 990), entry("src/main.rs~", nvim.id, "new", at - 1000, { gone: at - 995, backup_of: "src/main.rs" })], { show: showWith({ backups: true }) });
  const w = await world({ pics: [pic] }), m = w.monitor();
  await w.frame(); await w.frame();
  const r = m.L.row.get(m.L.rowOf.get("src/main.rs~"));
  assert(r && r.gone != null, "the backup's row: made and deleted (crossed out)");
  const said = m.rowHint(r).text;
  assert(said.endsWith("main.rs~ \u00b7 nvim's backup while saving main.rs, made and deleted 1 s ago") && said.startsWith(m.rowHint({ ...r, members: [] }).text), `its words (${said})`);
  noErrors(w);
  pass("Backup files in saves: the backup's row drawn as a new and deleted file, its words \"main.rs~ · nvim's backup while saving main.rs, made and deleted 1 s ago\"");
}
if (on(9)) {
  const at = T0 + 3000, md = proc("777@5", "mdworker_shared", { pid: 777, terminal: null, outside: true, at: "src/main.rs", trail: [["src/main.rs", at - 2000]], files: [["src/main.rs", 1, at - 2000]], more: { account: "_spotlight" } });
  const pic = picture(1, at, [md], [entry("src/main.rs", md.id, "read", at - 2000)], { show: showWith({ others: true }) });
  const w = await world({ pics: [pic] }), m = w.monitor();
  await w.frame(); await w.frame();
  const row = w.byId(`insp-proc:${md.id}`);
  assert(row && text(row).includes("mdworker_shared \u00b7 _spotlight"), `its Inspector row: its name and account (${row && text(row)})`);
  assert(colorsIn(w.byId(`insp-account:${md.id}`)).has(LK.MUTED), "the account muted");
  assert(colorsIn(row).has(LK.GRAY) && !m.flow.byId.has(md.id), "gray, no cable");
  const h = mod.words.hintFor({ kind: "circle", pr: m.pic.procs.find(p => p.id === md.id) }, m.pic, at);
  assert.equal(h.text, "mdworker_shared, run by the account _spotlight, read src/main.rs 2 s ago", `its words (${h.text})`);
  noErrors(w);
  pass("Other accounts' programs: a gray outsider's row with its account muted after its name, no cable, its words \"mdworker_shared, run by the account _spotlight, read src/main.rs 2 s ago\" (Linux's note: section 1)");
}

// ---- 10. History's caps keep their count ----------------------------------------------------------------------------
if (on(10)) {
  // (1,050 runs ended, each having touched its file: History keeps 1,000 processes; the 50 oldest let go, counted.)
  const HM = mod.history, H = new HM.History(), at = T0 + 600_000;
  const N = 1050, procs = [], files = [];
  for (let i = 0; i < N; i++) { const p = `src/f${i}.rs`, tt = T0 + i * 100; procs.push(proc(`r@${i}`, "rustc", { running: false, ended: tt + 50, started: tt, at: p, files: [[p, 1, tt]] })); files.push(entry(p, `r@${i}`, "read", tt)); }
  H.take(RIFT, picture(1, at, procs, files), at, { keep: 1800, life: 10, alive: () => true });
  assert.equal(H.procs([RIFT]).length, HM.HIST_PROCS, "History keeps 1,000 processes");
  assert.equal(H.droppedOf(RIFT, "procs"), N - HM.HIST_PROCS, `the caps' count: ${N - HM.HIST_PROCS} let go`);
  H.take(RIFT, picture(2, at + 100, procs, files), at + 100, { keep: 1800, life: 10, alive: () => true });
  assert.equal(H.droppedOf(RIFT, "procs"), N - HM.HIST_PROCS, "the same picture again counts none twice");
  // Through the monitor: the process Inspector's history half's oldest end reads it, cleared by the 🧹.
  const w = await world({ pics: [picture(1, at, procs.slice(0, 1), files.slice(0, 1))], history: 1800 }), m = w.monitor();
  await w.frame(); await w.frame();
  const hv = m.histView();
  hv.take(RIFT, picture(1, at, procs, files), at, { keep: 1800, life: 10, alive: () => false });
  await w.call?.(cx => m.refresh({ insp: true }, cx));
  S.call(w.root, "event", cx => m.refresh({ insp: true }, cx)); await w.frame();
  const last = m.D.hist.at(-1);
  assert(last?.lost === N - HM.HIST_PROCS, `the history half's oldest end: the lost row (${JSON.stringify(last)})`);
  // ((SHOW-M2, the review's finding 6) The three caps named.)
  assert.equal(mod.halves.lostWords(last.lost), "+50 older let go (History keeps 1,000 processes, 2,000 files and 6,000 paths in all)", "its words");
  m.D.hlist = mod.halves.halfWindow(m.D.hist.length, m.D.half.hist, 1e9, true);
  m.histScroll.procs = { scope: RIFT, top: 1e9, k: null, off: 0 };
  S.call(w.root, "event", cx => m.refresh({ insp: true }, cx)); await w.frame();
  const built = w.ids(x => x === "insp-hlost");
  assert(built.length === 1 || m.D.hlist.to === m.D.hist.length, `drawn at the oldest end when scrolled there (${built.length})`);
  assert(text(w.byId("insp-line")).includes(LK.num(HM.HIST_PROCS)) && !text(w.byId("insp-line")).includes(LK.num(HM.HIST_PROCS + 1)), `the history's count: the processes alone (${text(w.byId("insp-line"))})`);
  await w.click("tree-clear");
  assert.equal(m.histView().droppedOf(RIFT, "procs"), 0, "the 🧹 clears the count");
  assert(!m.D.hist.some(h => h.lost), "no lost row after the 🧹");
  noErrors(w);
  pass("History's caps keep their count: 1,050 ended processes keep 1,000 and count the 50 let go once (the same picture again counts none twice); the process Inspector's history half's oldest end reads \"+50 older let go (History keeps 1,000 processes and 2,000 files)\", its count the processes alone; the 🧹 clears it");
}

// ---- 11. Processes as changes (changes-protocol.md's last section) --------------------------------------------------
const CH = await import((await import("./harness.mjs")).modFile("changes"));
const noV = x => JSON.parse(JSON.stringify(x, (k, v) => k === "v" ? undefined : v));
if (on(11)) {
  // (A series: kiro steady; cargo touching (a new v at each touch, its places since the picture before); git ending and
  // gone 5 s after; a picture a second later with nothing new but last30's move.)
  const sec = n => T0 + n * 1000, l30 = (...lit) => ({ read: [...new Array(30 - lit.length).fill(0), ...lit], written: new Array(30).fill(0) });
  const kiro = proc("1@1/kiro", "kiro", { agent: "kiro", started: T0 - 10_000, at: "src/k.rs", trail: [["src/k.rs", T0 - 9000]], files: [["src/k.rs", 1, T0 - 9000]] });
  const cargoAt = (n, lit) => proc("1@1/kiro/cargo", "cargo", { pid: 300, parent: kiro.id, agent: "kiro", started: T0 - 5000, at: `src/c${n}.rs`, trail: Array.from({ length: n }, (_, i) => [`src/c${i + 1}.rs`, sec(i + 1) - 500]),
    files: Array.from({ length: n }, (_, i) => [`src/c${n - i}.rs`, 1, sec(n - i) - 500]), places: [[`src/c${n}.rs`, "read", sec(n) - 500]], read: n, last30: lit });
  const git = ended => proc("1@1/kiro/git", "git", { pid: 400, parent: kiro.id, agent: "kiro", started: T0 - 3000, running: !ended, ended: ended ? T0 - 1000 : null, at: "src/k.rs", trail: [["src/k.rs", T0 - 2000]], files: [["src/k.rs", 1, T0 - 2000]] });
  const filesAt = n => [entry("src/k.rs", kiro.id, "read", T0 - 2000), ...Array.from({ length: n }, (_, i) => entry(`src/c${i + 1}.rs`, "1@1/kiro/cargo", "read", sec(i + 1) - 500))];
  // (Procs given out of the engine's order: git, cargo, kiro: the fake sends them by started then id. At 11 make comes, an
  // older one than kiro: the held list put in order, make first.)
  const make = proc("1@1/make", "make", { pid: 500, started: T0 - 20_000, at: "src/m.rs", trail: [["src/m.rs", sec(2) - 100]], files: [["src/m.rs", 1, sec(2) - 100]], places: [["src/m.rs", "read", sec(2) - 100]] });
  const pics = [
    picture(10, sec(1), [git(false), cargoAt(1, l30(1)), kiro], filesAt(1)),
    picture(11, sec(2), [git(true), cargoAt(2, l30(1, 1)), kiro, make], filesAt(2)),
    { ...picture(12, sec(4) + 100, [cargoAt(2, l30(1, 1, 0, 0)), kiro], filesAt(2)), procs: [{ ...cargoAt(2, l30(1, 1, 0, 0)), places: [] }, kiro, { ...make, places: [] }] },
  ];
  const X = changesSeries(), sent = pics.map(p => X.build(JSON.parse(JSON.stringify(p)), p.at));
  assert.deepEqual(sent[0].procs.map(p => p.id), [kiro.id, "1@1/kiro/cargo", "1@1/kiro/git"], "the fake's whole picture: procs by started, then id");
  assert(sent.every(p => p.procs.every(x => Number.isFinite(x.v))), "every proc with v");
  const a1 = X.changes(10, 11), a2 = X.changes(11, 12);
  assert.deepEqual(a1.procs.set.map(p => p.id), ["1@1/make", "1@1/kiro/cargo", "1@1/kiro/git"], `after 10: make (new), cargo (a touch) and git (ended) set in the whole picture's order, kiro not (${a1.procs.set.map(p => p.id)})`);
  assert.deepEqual(a1.procs.gone, [], "none gone");
  assert.deepEqual([a2.procs.set.map(p => p.id), a2.procs.gone], [[], ["1@1/kiro/git"]], "after 11: git gone; cargo's last30 moved on 2 s alone: no new v, not set");
  assert.equal(a2.procs_n, 3, "procs_n");
  assert.equal(a2.digest, digestOf(sent[2].files, sent[2].outside, sent[2].procs), "the digest over files, outside and procs (p:id\\0v)");
  assert.equal(a2.digest, (() => { let d = 0; for (const e of sent[2].files) d ^= CH.partOf("f", e); for (const e of sent[2].procs) d ^= CH.procPart(e); return CH.hex8(d); })(), "the mod's parts give the same digest");
  // (The Book: whole, then each changes answer applied: the procs as the whole picture sends them, order and all; held ones
  // with places [] and last30 moved; delta.procs names what changed.)
  const B = new CH.Book(), key = CH.unfoldKey([]);
  B.whole(JSON.parse(JSON.stringify({ ...sent[0], kind: "picture" })), key);
  const p1 = B.apply(JSON.parse(JSON.stringify(a1)), key);
  assert(p1, `applied (${B.why})`);
  assert.deepEqual(noV(p1.procs), noV(sent[1].procs), "after 11: the procs as the whole picture's");
  assert.deepEqual(p1.delta.procs, { set: ["1@1/make", "1@1/kiro/cargo", "1@1/kiro/git"], gone: [], moved: 1 }, `delta.procs (${JSON.stringify(p1.delta.procs)})`);
  assert.deepEqual(p1.procs.map(p => p.id), ["1@1/make", kiro.id, "1@1/kiro/cargo", "1@1/kiro/git"], "the newcomer older than all first: the held procs put in the whole picture's order");
  const p2 = B.apply(JSON.parse(JSON.stringify(a2)), key);
  assert(p2, `applied (${B.why})`);
  assert.deepEqual(noV(p2.procs), noV(sent[2].procs), "after 12: git gone, cargo and make held with no places, cargo's last30 moved 2 s");
  assert.deepEqual(p2.procs.find(p => p.id === "1@1/kiro/cargo").last30.read.slice(-4), [1, 1, 0, 0], "the held cargo's last30 moved by the client");
  assert.deepEqual(p2.delta.procs, { set: [], gone: ["1@1/kiro/git"], moved: 2 }, "delta.procs: git gone, moved 2");
  // (Misfits: the Book lets go, a whole picture is asked.)
  const bad = [["procs_n off", a => ({ ...a, procs_n: a.procs_n + 1 }), /the counts/], ["a set proc without v", a => ({ ...a, procs: { set: [{ ...a.procs.set[0] ?? kiro, v: undefined }], gone: [] } }), /without v/],
    ["gone not a list", a => ({ ...a, procs: { set: [], gone: "git" } }), /aren't \{set, gone\}/], ["procs whole (the old shape)", a => ({ ...a, procs: sent[1].procs }), /aren't \{set, gone\}/],
    ["the digest off", a => ({ ...a, digest: "00000000" }), /the digest/], ["an id twice", a => ({ ...a, procs: { set: [a.procs.set[0], a.procs.set[0]], gone: [] } }), /twice/]];
  for (const [what, spoil, why] of bad) {
    const B2 = new CH.Book();
    B2.whole(JSON.parse(JSON.stringify({ ...sent[0], kind: "picture" })), key);
    assert.equal(B2.apply(spoil(JSON.parse(JSON.stringify(a1))), key), null, `${what}: not applied`);
    assert(why.test(B2.why) && !B2.holds, `${what}: let go (${B2.why})`);
  }
  // (Through the monitor: the loop asks --changes, takes procs as changes, its picture's procs the whole one's.)
  const w = await world({ pics: [pics[0]] }), m = w.monitor();
  await w.frame(); await w.frame();
  for (const p of pics.slice(1)) { w.core.push(JSON.parse(JSON.stringify(p))); await w.frame(300); await w.frame(); await w.frame(); }
  assert(m.changesN.changes >= 2 && !m.changesN.misfit, `the monitor took ${m.changesN.changes} changes answers, no misfit (${JSON.stringify(m.changesN)})`);
  assert(w.core.changesGiven.some(g => g.procsGone === 1), "one with git gone");
  assert.deepEqual(noV(m.pic.procs.map(p => ({ ...p, hue: undefined }))), noV(sent[2].procs), "its picture's procs: the whole picture's");
  noErrors(w);
  // (The real engine with every Show switch on (show-engine's comet-core, the scene every 0.1 s and its quiet tail:
  // ~/.local/state/comet-dev/show-m/probe), when its recording is here: each changes answer applied gives the whole
  // picture's procs, files and outside exactly, order included.)
  const REAL = process.env.COMET_SHOW_REAL ?? "/tmp/show-m-real/scene-show.jsonl";
  if (existsSync(REAL)) {
    const recs = readFileSync(REAL, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
    const RB = new CH.Book();
    RB.whole(recs[0].first ?? recs[0].changes, key);
    let n = 0, procsSet = 0, held = 0, most = 0;
    for (const r of recs.slice(1)) {
      // (Its counts first: the Book makes the answer its picture.)
      procsSet += r.changes.procs.set.length; held += r.changes.procs_n - r.changes.procs.set.length; most = Math.max(most, r.changes.procs_n);
      const pic = RB.apply(r.changes, key);
      assert(pic, `seq ${r.seq}: applied (${RB.why})`);
      // (procs in the whole picture's order; files and outside by path: the Book keeps its own slots' order, as before.)
      assert.deepEqual(noV(pic.procs), noV(r.whole.procs), `seq ${r.seq}: procs as the whole picture's, in its order`);
      const byPath = l => noV(l).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
      for (const k of ["files", "outside"]) assert.deepEqual(byPath(pic[k]), byPath(r.whole[k]), `seq ${r.seq}: ${k} as the whole picture's`);
      n++;
    }
    console.log(`(the real engine, every switch on: ${n} changes answers applied, ${procsSet} procs set, ${held} held, up to ${most} procs a picture)`);
  } else console.log(`SKIP: 11's real-engine part (${REAL} isn't here: ~/.local/state/comet-dev/show-m/probe/README.md makes it)`);
  pass("processes as changes: the fake sends procs by started then id with v (form without places, skipped, last30; last30 moved by time alone keeps v), {set, gone}, procs_n, the digest's p: parts; the Book gives the whole picture's procs at each step (held ones' places [] and last30 moved by the client), delta.procs {set, gone, moved}; misfits let go (counts, v, shapes, digest, an id twice); the monitor takes them; the real engine's every-switch answers applied equal its whole pictures (procs in its order, files and outside by path)");
}

// ---- 12. SHOW-E's every-switch scene through the monitor ------------------------------------------------------------
if (on(12)) {
  const F = process.env.COMET_SHOW_SCENE ?? join(here, "..", "fixtures", "answers", "mac-scene-show.json");
  if (!existsSync(F)) console.log(`SKIP: 12 (${F} comes with show-engine; COMET_SHOW_SCENE names it)`);
  else {
    const scene = JSON.parse(readFileSync(F, "utf8")), last = scene[scene.length - 1];
    const w = await world({ pics: scene.map((p, i) => ({ ...JSON.parse(JSON.stringify(p)), comet: 1, kind: "picture", seq: i + 1 })), size: [1920, 1100] }), m = w.monitor();
    await w.frame(); await w.frame(500); await w.frame();
    assert.deepEqual(m.pic.show, ALL_ON, "the picture's own show: every switch on");
    const libs = m.L.rows.filter(r => r.lib);
    assert(libs.length > 0 && libs.every(r => TD.listColors(r).name === LK.libOf(r.color, TD.listColors(r).fill)), `library rows half bright (${libs.length})`);
    const runs = m.pic.procs.filter(p => /@\d+@\d+$/.test(p.id) && p.count === 1);
    assert(runs.length > 10, `runs as their own comets (${runs.length})`);
    const shells = m.pic.procs.filter(p => p.shell === true), ids = w.ids(x => x.startsWith("insp-proc:")).map(x => x.slice(10));
    assert(shells.length >= 1 && shells.every(p => ids.includes(p.id) || !p.running), `the terminals' shells listed (${shells.map(p => p.name)})`);
    assert(m.pic.outside.some(e => e.library) || m.pic.files.some(e => e.library), "library entries in the picture");
    noErrors(w);
    pass(`SHOW-E's every-switch scene (${scene.length} pictures): drawn by its own show (every switch on), ${libs.length} library rows half bright, ${runs.length} runs as comets, ${shells.length} shells listed`);
  }
}

console.log(`${passed} passed`);
