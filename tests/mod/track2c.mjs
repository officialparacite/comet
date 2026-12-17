// Part TRACK-2C (Dec 16 2026): comet as a debugger. The owner, that night: "I dragged a process into it. but nothing is
// happening on the terminal but I see live files constantly increasing and decreasing count why?", "why would I even want
// to see files being read or written when I don't have anything running on that terminal", "I said comet is a visual
// debugger and this is not something one would want in a visual debugger" (he tracked `&3 sleep 10`; the live files were
// other terminals' processes let in by their alerts: treevis.js `alone`, ALERT-2Cd/2Ce, which we built). And "closing init
// does not forget the last terminal I was monitoring so it opens automatically the last tab I was watching on init even
// after closing and reopening it" (Init: comet's Whole Mac), then "also I close a tab and open it again, it does not resume
// from whichever process I was previously watching. That's just bad design. That kinda of behavior is not there anywhere.
// Why would anyone assume it does that." (the lead read the two together as: resuming is the bad design). The search
// narrowing as a tracked terminal does is the lead's call, stated to him without objection, not his words. Checks that act
// as he did, under Herdr's redraw rule (the stub's default), reading what's drawn a frame on:
//    1. a HEAP row let go on a docked pane tracking T3 (sleep, touching nothing) while T1's ssh reads ~/.ssh/id_ed25519
//       (an alert) and reads, writes and makes other files, T1's scp having ended: every frame for 3 s nothing of T1
//       (no tree row, comet, cable, ripple, process or files Inspector row, history row, red); every count T3's (the
//       chips, ⚠, the live files, the strips' words); then T3's rg reads a file ssh writes and one of its own: those two
//       alone, the shared one rg's read alone; the chip's ✕: T1 back at once;
//    2. the same in comet's layout, the row let go on RAM's comet button (RAM's writes: the mark, then comet.track);
//    3. the same with a search that matches only T3's rg, in the layout and in a pane; cleared: T1 back at once;
//    4. a pick outside the target dropped as the narrowing starts (its card gone), one inside it kept;
//    5. closing ends what comet watched: (a) tracked in a pane, its tab closed by Herdr, comet docked again: nothing
//       tracked, no space, the same space picked again: still not tracked; (b) the layout: marked and tracked (a pane
//       showing the space too), ✕, open again: nothing; (c) marked and tracked, ← RAM and back: kept; (d) every copy
//       ended (a quit), a fresh start: the layout and the restored pane show nothing, nothing tracked, comet-core asked
//       to stop recording it; a mark RAM wrote since the start kept; a hot reload's copy (comet ran in this VM) forgets
//       nothing; (e) a pane's own move (Dock where?) keeps the track.
// Each fails on 8ac49200 (COMET_MOD=<its mod>) but 5c, which shows what it kept as it did then (its planted bug forgets it).
// ((TRACK-2Cb) The lead's two calls on TRACK-2C's choices, Dec 16 2026, each failing on f3499570 but the guards named:)
//    6. a close or a fresh start also clears what narrows the view (the search, the pick, the kind chips; the place's rest
//       stays): (a) the layout's ✕, marked again; (b) a pane's ✕ while the layout shows its space: none of the pane's in a
//       pane docked again, the layout's own still on in it and back after ← RAM; (c) Herdr closing the pane's tab; (d) a
//       pane's own move keeps it (a guard); (e) a fresh start (its other fields and the view's keys kept), a later copy
//       of the same VM keeps it (a guard); (f) the layout's ✕ with a pane on its space whose pick wasn't written yet, and
//       a pane's tab ✕ on its own space: nothing of either comes back; (g) ← RAM and back keeps the layout's (a guard);
//    7. a count that can't be narrowed to the target isn't shown while the view is narrowed (History's "+N older let go",
//       the "+N" for files comet-core left out, the held-back mark): tracking T3 in the layout, a search, a pane's strip;
//       back at once when the narrowing ends.
// ((TRACK-2Cb) For the planted bugs of muts-track2c.json, rules sections 1-5 left unread: 5f-g, a pane's ✕ and its tab's ✕
// on its own space end the tracking ((FIX-2Cq) the pane's ✕ no longer while the layout's view shows that track: 19); 5h, a fresh start keeps a pane's pick recorded since the VM began, clears
// comet.joined, closes no space watched all the time; 8, the other readers (pointing, a busy fold's list, the strip's
// dots, the space card, !, the history half's ended processes) take the target's touches alone.)
// ((FIX-2Cq, REV-FIX-2Cl's Low 2; the lead's call: the same rule as Init's terminals) 19: a view's end forgets the track only
// when no live view and no layout kept by a switch shows that space with that track, and a kept layout's own narrowing goes
// back into the place (R6's steps on rift: a, b, c, e and f fail on b9a0f193; d, d2 and g are guards).
//   node tests/mod/track2c.mjs        (TRACK2C_ONLY=1,5; TRACK2C_19=a,...,g)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, loadMod, riftSpace, RIFT, modFile, showRow } from "./harness.mjs";

await loadMod();
const ONLY = process.env.TRACK2C_ONLY ? new Set(process.env.TRACK2C_ONLY.split(",").map(Number)) : null;
const on = n => ONLY === null || ONLY.has(n);
// (TRACK2C_PART: only these parts of section 5, 6 or 7, "a,d"; section 7's are t (the layout, tracked), s (a search), p (a pane).)
const PARTS = process.env.TRACK2C_PART ? new Set(process.env.TRACK2C_PART.split(",")) : null, part = x => PARTS === null || PARTS.has(x);
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const H = () => globalThis.__cometHost;
const FOLDER = riftSpace().folder;
const START = 1796731733998, T1 = "w1:p1", T3 = "w1:p3", SSH = "1@1/ssh", SCP = "1@1/scp", SLEEP = "3@1/sleep", RG = "3@1/rg", KEY = "~/.ssh/id_ed25519";
const T1_PATHS = [KEY, "src/t1.rs", "notes/t1.md", "src/scp.rs", "notes"], T1_IDS = [SSH, SCP];
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100, name, argv: o.argv ?? [name], argc: 1, terminal: o.terminal ?? null, tab: 1, agent: null, parent: o.parent ?? null, running: o.running ?? true,
    started: o.started, ended: o.ended ?? null, count: 1, at: o.at ?? null, trail: [], files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0,
    read_out: 0, written_out: 0, last30: Z30(), outside: false };
}
const row = (id, did, t) => [id, did, 1, t, { [did]: t }];
const entry = (path, who, o = {}) => { const w = [...who].sort((a, b) => a[3] - b[3]); return { path, did: w.at(-1)[1], last: w.at(-1)[3], score: 1, who: w, ...o }; };
// (Picture SEQ at T: T1's ssh reads the key (its alert), reads src/t1.rs, writes src/shared.rs and makes notes/t1.md, at
// T - 50; with SCP, T1's scp ended a moment ago, having read src/scp.rs; T3's sleep runs, touching nothing; with RG, T3's rg
// reads src/shared.rs and src/t3.rs at T - 40. src/plain.rs: untouched, the space's map.)
function scene(seq, T, o = {}) {
  const t1 = T - 50, t3 = T - 40, started = T - 60_000;
  const procs = [
    proc(SSH, "ssh", { terminal: T1, argv: ["ssh", "pc"], started, at: KEY, files: [[KEY, 1, t1], ["src/t1.rs", 1, t1], ["src/shared.rs", 1, t1], ["notes/t1.md", 1, t1]],
      places: [[KEY, "read", t1], ["src/t1.rs", "read", t1], ["src/shared.rs", "write", t1], ["notes/t1.md", "new", t1]] }),
    proc(SLEEP, "sleep", { terminal: T3, argv: ["sleep", "10"], started: T - 5000 }),
  ];
  if (o.scp) procs.push(proc(SCP, "scp", { terminal: T1, argv: ["scp", "a", "pc:"], started: T - 3000, running: false, ended: T - 900, at: "src/scp.rs", files: [["src/scp.rs", 1, T - 1000]] }));
  if (o.rg) procs.push(proc(RG, "rg", { terminal: T3, argv: ["rg", "int", "."], started: T - 2000, at: "src/t3.rs", files: [["src/shared.rs", 1, t3], ["src/t3.rs", 1, t3]],
    places: [["src/shared.rs", "read", t3], ["src/t3.rs", "read", t3]] }));
  const files = [entry("src/t1.rs", [row(SSH, "read", t1)]), entry("src/shared.rs", o.rg ? [row(SSH, "write", t1), row(RG, "read", t3)] : [row(SSH, "write", t1)]),
    entry("notes/t1.md", [row(SSH, "new", t1)]), { path: "src", folder: true, score: 1 }, { path: "notes", folder: true, score: 1 }, { path: "src/plain.rs" }];
  if (o.scp) files.push(entry("src/scp.rs", [row(SCP, "read", T - 1000)]));
  if (o.rg) files.push(entry("src/t3.rs", [row(RG, "read", t3)]));
  // ((TRACK-2Cb) With LEFT, comet-core's budget left that many touched files out (files.js leftOf); with HELD, that many
  // reads of the system's own files held back and an idle terminal (heldBackOf): the whole space's, no process's.)
  return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [entry(KEY, [row(SSH, "read", t1)], { sensitive: true })],
    alerts: [{ path: KEY, proc: SSH, at: t1, kind: "read" }], unseen: 1, hidden_reads: o.held ?? 0, missed: 0,
    ...(o.left ? { files_left: o.left, outside_left: 0 } : {}), ...(o.held ? { held: { idle: 1 } } : {}) };
}
const TERM = id => ({ pane: `p${id}`, terminal: id === 1 ? T1 : T3, tab: "tb1", title: "zsh", name: null, focused: id === 1, zoomed: false });
const PANE = { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false };
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: T1, shown: null, agent: null, cwd: "/" };
const PANE_REC = { tok1: { pane: "p50", beside: "p1", point: RIFT, at: 1 } };
// (A pane copy beside the layout's: opened as Herdr opens a mod pane, drawn as Herdr draws every copy.)
const draws = (w, extra) => async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); if (!H().dead.has(w.root)) S.draw(w.root); for (const v of extra) if (!H().dead.has(v)) S.draw(v); await S.settle(); };
const byIdIn = (v, id) => S.tree(v).all.find(n => S.idOf(n) === id) ?? null;
const idsIn = v => S.tree(v).all.map(n => S.idOf(n)).filter(Boolean);
const rowOf = (m, p) => { const k = m.L?.rowOf?.get(p); return k === undefined ? null : m.L.row?.get(k) ?? null; };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const num = s => { const t = String(s ?? "").replace(/[^0-9.k]/g, ""); return t === "" ? null : Number(t); };

// What view V draws of T1 now (its words, for the message): every place T1's activity could show.
function ofT1(v) {
  const m = v.monitor, L = m.L, ids = new Set(idsIn(v)), out = [];
  for (const p of T1_PATHS) {
    const r = rowOf(m, p);
    if (r && r.live && !r.unlit && !r.gray) out.push(`tree row ${p}`);
    if (ids.has(`files-name:${p}`)) out.push(`files row ${p}`);
  }
  if (ids.has("files-kind:src/shared.rs:write")) out.push("ssh's write on src/shared.rs (files Inspector)");
  const sh = rowOf(m, "src/shared.rs");
  if (sh?.live && sh.color && m.hues && sh.color === m.hues.palette?.[m.hues.of?.get(SSH)]) out.push("src/shared.rs in ssh's colour");
  for (const id of T1_IDS) {
    if (ids.has(`insp-proc:${id}`)) out.push(`process row ${id}`);
    if (m.flow?.byId?.has?.(id)) out.push(`cable ${id}`);
    if (L?.circles?.some(c => c.id === id)) out.push(`comet ${id}`);
  }
  for (const r of [...(m.flow?.ripples ?? []), ...(m.flow?.sparks ?? [])]) if (T1_IDS.includes(r.by) || T1_PATHS.includes(r.path)) out.push(`ripple ${r.by} ${r.path}`);
  if (L?.alarms?.size) out.push(`red ${[...L.alarms]}`);
  for (const id of ["insp-hist", "files-hist"]) { const t = text(byIdIn(v, id)); if (/\bssh\b|\bscp\b|t1\.rs|t1\.md|scp\.rs|id_ed25519/.test(t)) out.push(`${id}: ${t.slice(0, 60)}`); }
  return out;
}
// The counts view V draws: each chip (the top bar's, else the files strip's), the live files (the files Inspector's head or
// its strip), the process Inspector's head (running).
function counts(v) {
  const chip = k => { for (const id of [`top-kind:${k}`, `strip-kind:${k}`]) { const n = byIdIn(v, id); if (n) return num(text(n)); } return null; };
  const head = byIdIn(v, "files-head"), strip = byIdIn(v, "list-strip:files");
  const stripK = strip ? (strip.kidsResolved ?? strip.kids ?? []).filter(x => x && typeof x === "object")[1] : null;
  return { read: chip("read"), write: chip("write"), new: chip("new"), gone: chip("gone"), alert: chip("alert"),
    live: head ? num(text(head)) : stripK ? num(text(stripK)) : null, running: num(text(byIdIn(v, "insp-head"))) };
}
// Frames for MS, a picture every 250 ms (T1 busy throughout; RG from its picture on), each frame looked at: what of T1 it
// draws (none expected) and its counts.
async function busy(w, all, ms, o = {}) {
  const seen = [], cs = [];
  for (let t = 0; t < ms; t += 50) {
    if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(scene(w.seq, H().clock, o)); }
    await all(50);
    for (const v of w.views) { const x = ofT1(v); if (x.length) seen.push(`${v.monitor.form} at ${t} ms: ${x.join(", ")}`); cs.push([v.monitor.form, counts(v)]); }
  }
  return { seen, cs };
}
// (A world showing RIFT: the layout (VIEW "layout"), or a docked pane beside T1 (VIEW "pane"), at SIZE.)
async function open(view, o = {}) {
  const pane = view === "pane", size = o.size ?? (pane ? [900, 800] : [1800, 1100]);
  const w = await world({ pics: [scene(0, START, { scp: true, ...(o.scene ?? {}) })], size, history: o.history ?? "off", claim: false,
    ...(pane ? { props: { dock: "tok1" }, panes: [TERM(1), PANE, TERM(3)], focused: FOCUS, shared: { "comet.panes": PANE_REC, ...(o.shared ?? {}) } } : { panes: o.panes ?? [TERM(1), TERM(3)], focused: FOCUS, shared: o.shared ?? {} }) });
  // (The pane's copy is the one in pane p50: Herdr ends it with its pane, its tab or its space.)
  if (pane) S.inPane(w.root, "p50");
  w.views = [w.root];
  const all = draws(w, []);
  await all(10); await all(10);
  return { w, all, m: w.monitor() };
}
// RAM's side column dragging T3's HEAP row (shared ram.track.drag), let go over the pane (its own window observers).
async function dropOnPane(w, all) {
  const box = { x: 0, y: 0, width: 900, height: 800 }, ev = (x, y, more = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: box, modifiers: {}, ...more });
  S.setShared("ram.track.drag", { at: Date.now(), space: RIFT, terminal: T3, label: "&3 sleep 10" });
  await all(); await all(30);
  const root = () => S.tree(w.root).root;
  w.fire(root(), "on_window_mouse_move", ev(300, 200, { pressed_button: "left" })); await all();
  w.fire(root(), "on_window_mouse_up:left", ev(300, 200, { button: "left", click_count: 1 })); await all(60);
  S.setShared("ram.track.drag", null);
  await all(); await all(10);
}
// RAM's comet button taking the row (main.js cometMark "track": the mark, then comet.track).
async function dropOnButton(all) {
  S.setShared("comet.mark", { space: RIFT, at: Date.now() });
  S.setShared("comet.track", { space: RIFT, terminal: T3, label: "&3 sleep 10", at: Date.now() });
  await all(); await all(10);
}
// The search typed in the field as he types it, Esc to leave it (kept).
async function searchFor(w, all, what) {
  await w.click("top-find");
  for (const ch of what) await w.key(ch, { key_char: ch });
  await w.key("escape");
  await all(); await all(10);
}
const T3_ONLY = c => c.read === 0 && c.write === 0 && c.new === 0 && c.alert === 0 && (c.live === null || c.live === 0);
const T3_RG = c => c.read === 2 && c.write === 0 && c.new === 0 && c.alert === 0 && (c.live === null || c.live === 2);

// ---- 1-3. a narrowed view shows only its target ----------------------------------------------------------------------------
for (const [n, view, how] of [[1, "pane", "drop"], [2, "layout", "button"], [3, "layout", "search"], [3, "pane", "search"]]) {
  if (!on(n)) continue;
  const what = `${n} ${view}, ${how === "drop" ? "T3's HEAP row let go on the pane" : how === "button" ? "T3's HEAP row let go on RAM's comet button" : "a search for rg"}`;
  const { w, all, m } = await open(view, { history: 300 });
  // (Before: T1 shows, as it is.)
  await busy(w, all, 600, { scp: true });
  assert(ofT1(w.root).length > 0 && counts(w.root).alert === 1, `(${what}: before, T1's activity shows: ${ofT1(w.root).slice(0, 3)} ${JSON.stringify(counts(w.root))})`);
  if (how === "drop") await dropOnPane(w, all);
  else if (how === "button") await dropOnButton(all);
  else await searchFor(w, all, "sleep");
  assert(how === "search" ? m.filters.good === "sleep" : m.tracked()?.terminal === T3, `(${what}: narrowed: ${m.filters.good} ${JSON.stringify(m.tracked())})`);
  // (T3's sleep alone, touching nothing: as he saw it, nothing at all should move.)
  const idle = await busy(w, all, 3000, { scp: true });
  assert(!idle.seen.length, `${what}: T3 idle, T1 busy: nothing of T1 drawn (8ac49200: ${idle.seen[0]})`);
  const badIdle = idle.cs.find(([, c]) => !T3_ONLY(c));
  assert(!badIdle, `${what}: every count T3's (none) at every frame: the chips, ⚠, the live files (8ac49200: ${JSON.stringify(badIdle)})`);
  assert(m.L?.comets?.some(c => c.id === SLEEP) && (!byIdIn(w.root, "insp-list") || byIdIn(w.root, `insp-proc:${SLEEP}`)), `${what}: T3's sleep listed in the process Inspector`);
  // (T3's rg reads src/shared.rs, which ssh writes, and src/t3.rs; a search for rg now.)
  if (how === "search") { await w.click("top-find"); for (let i = 0; i < 5; i++) await w.key("backspace"); for (const ch of "rg") await w.key(ch, { key_char: ch }); await w.key("escape"); await all(); }
  const rgB = await busy(w, all, 3000, { scp: true, rg: true });
  assert(!rgB.seen.length, `${what}: T3's rg busy too: still nothing of T1 drawn (8ac49200: ${rgB.seen[0]})`);
  const last = rgB.cs.filter(([f]) => f === m.form).at(-1)[1], badRg = rgB.cs.slice(-10).find(([, c]) => !T3_RG(c));
  assert(!badRg, `${what}: the counts rg's two files alone (read 2, none written, made or alerted; 2 live files) (8ac49200: ${JSON.stringify(badRg)})`);
  const shared = rowOf(m, "src/shared.rs");
  assert(shared?.live && !shared.unlit && !idsIn(w.root).includes("files-kind:src/shared.rs:write"), `${what}: src/shared.rs a row of rg's read alone (8ac49200: ssh's write on it too) (${JSON.stringify(shared && { live: shared.live, did: shared.did })})`);
  if (view === "layout" && how === "search") {
    // (The hint words: the process Inspector's list counts T3's alone.)
    await w.hover("insp-list");
    const hint = text(w.byId("hint-text"));
    assert(/\(2\)/.test(hint) || /\(1\)/.test(hint), `${what}: the list's words count the target's comets alone (${hint})`);
    await w.hover("insp-list", false);
  }
  // (Untracked, or the search cleared: T1 back at once.)
  if (how === "search") { await w.click("top-find"); for (let i = 0; i < 5; i++) await w.key("backspace"); await w.key("escape"); }
  else if (view === "pane") { const x = byIdIn(w.root, "top-track-x"); assert(x, `(${what}: the chip's ✕ drawn)`); w.bubble(x, "on_click", { click_count: 1, modifiers: {} }, S.tree(w.root)); }
  else await w.click("top-track-x");
  await all();
  w.seq++; w.core.push(scene(w.seq, H().clock, { scp: true, rg: true }));
  await all(50); await all(50);
  const back = counts(w.root);
  assert(!m.tracked() && !m.filters.good && back.alert === 1 && back.write === 1 && back.new === 1 && back.read >= 4, `${what}: untracked: T1 back at once, every count with it (${JSON.stringify(back)})`);
  assert(ofT1(w.root).some(x => x.startsWith("tree row")) && byIdIn(w.root, `insp-proc:${SSH}`), `${what}: T1's rows and ssh's process row back (${ofT1(w.root).slice(0, 4)})`);
  noErrors(w);
  pass(`${what}: T3 alone at every frame for 6 s, nothing of T1's (no tree or files Inspector row, comet, cable, ripple, process or history row, red; src/shared.rs rg's read alone); every count T3's; then T1 back at once`);
}

// ---- 4. a pick outside the target dropped as the narrowing starts ----------------------------------------------------------
if (on(4)) {
  const { w, all, m } = await open("layout");
  await busy(w, all, 600, { rg: true });
  await w.click(`insp-proc:${SSH}`);
  assert.equal(m.sel, `circle:${SSH}`, "(4: ssh picked)");
  await dropOnButton(all);
  await busy(w, all, 500, { rg: true });
  assert(m.sel === null && !text(w.byId("comet-inspector")).startsWith("ssh") && !ofT1(w.root).length, `4: tracking T3: ssh's pick dropped, its card gone (8ac49200: ${m.sel}; ${ofT1(w.root).slice(0, 3)})`);
  await w.click("top-track-x"); await all();
  await busy(w, all, 300, { rg: true });
  assert(m.sel === null, "4: untracked: the old pick doesn't come back (it was dropped)");
  await w.click(`insp-proc:${RG}`);
  await dropOnButton(all);
  await busy(w, all, 500, { rg: true });
  assert.equal(m.sel, `circle:${RG}`, "4: a pick inside the target stays");
  noErrors(w);
  pass("4: a pick outside the target is dropped as the narrowing starts (its card gone, not back after it); one inside it stays");
}

// ---- 5. closing ends what comet watched -----------------------------------------------------------------------------------------
if (on(5)) {
  // (a) Tracked in a pane; Herdr closes its tab (the pane with it: its copy's close() while Herdr still lists it); comet docked
  // again (RAM's dock: a new pane, its record); nothing tracked, no space; the same space picked: not tracked.
  if (part("a")) {
    const { w, all, m } = await open("pane");
    await dropOnPane(w, all);
    assert(m.tracked()?.terminal === T3, "(5a: the pane tracks T3)");
    S.run("pane.close", { pane: "p50" });
    await all(); await all(300);
    assert(H().dead.has(w.root), "(5a: the pane's copy ended with its tab)");
    H().panes = [TERM(1), TERM(3), { ...PANE, pane: "p60" }];
    S.setShared("comet.panes", { tok2: { pane: "p60", beside: "p1", at: Date.now() } });
    const v = S.open(w.mod.main.default, { dock: "tok2" }, "p60");
    w.views = [v];
    const all2 = draws({ root: v }, []);
    await all2(10); await all2(10);
    const n = v.monitor;
    assert(!n.space && !w.h.shared.get("comet.track") && !byIdIn(v, "top-track"), `5a: its tab closed, comet docked again: no space, nothing tracked (8ac49200: comet.track ${JSON.stringify(w.h.shared.get("comet.track"))})`);
    S.call(v, "event", cx => n.nav.point(RIFT, "rift", cx));
    await all2(10); await all2(10);
    assert(n.space?.id === RIFT && !n.tracked() && !byIdIn(v, "top-track"), `5a: rift picked in it again: shown, not tracked (8ac49200: ${JSON.stringify(n.tracked())})`);
    noErrors(w);
  }
  // (b) The layout marked and tracked, a pane showing the space too; the layout's ✕; open again: nothing.
  if (part("b")) {
    const { w, all, m } = await open("layout", { shared: { "comet.panes": PANE_REC }, panes: [TERM(1), PANE, TERM(3)] });
    const p = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    const all2 = draws(w, [p]);
    await dropOnButton(all2); await all2(10);
    assert(m.tracked()?.terminal === T3 && p.monitor.tracked()?.terminal === T3, "(5b: the layout and the pane track T3)");
    await w.hover("top-close");
    assert(text(w.byId("hint-text")).includes("stop tracking &3 sleep 10"), `5b: the ✕'s words say the tracking stops (${text(w.byId("hint-text"))})`);
    await w.hover("top-close", false);
    await w.click("top-close"); await all2(); await all2(10);
    assert(!w.h.shared.get("comet.mark") && !w.h.shared.get("comet.track"), `5b: the layout's ✕: no mark, nothing tracked (8ac49200: comet.track ${JSON.stringify(w.h.shared.get("comet.track"))}, a pane showing its space kept it)`);
    await S.closeCopy(w.root);
    const v = S.open(w.mod.main.default, {});
    const all3 = draws({ root: v }, [p]);
    await all3(10); await all3(10);
    assert(!v.monitor.space && !v.monitor.tracked() && !byIdIn(v, "top-track") && !p.monitor.tracked(), "5b: open again: no space, nothing tracked, in the layout and the pane");
    noErrors(w);
  }
  // (c) Marked and tracked; ← RAM (comet's own back: a layout switch, its copy ended); back: kept.
  if (part("c")) {
    const { w, all, m } = await open("layout");
    await dropOnButton(all);
    w.h.ran.length = 0;
    await w.click("top-back");
    assert(w.h.ran.some(x => x.name === "layout.switch"), "(5c: ← RAM switched the layout)");
    await S.closeCopy(w.root);
    assert(w.h.shared.get("comet.mark")?.space === RIFT && w.h.shared.get("comet.track")?.terminal === T3, "5c: ← RAM: the mark and the track kept (a switch, not a close)");
    const v = S.open(w.mod.main.default, {});
    const all2 = draws({ root: v }, []);
    await all2(10); await all2(10);
    assert(v.monitor.space?.id === RIFT && v.monitor.tracked()?.terminal === T3 && byIdIn(v, "top-track"), "5c: back in comet: the same space, T3 tracked, its chip");
    noErrors(w);
  }
  // (d) Every copy ended (a quit: the layout's and the pane's close()); Herdr's next start (a new VM: the panes it brings back,
  // shared.json as it was): nothing shown, nothing tracked, comet-core asked to stop recording rift.
  if (part("d")) {
    const { w, all, m } = await open("layout", { shared: { "comet.panes": PANE_REC }, panes: [TERM(1), PANE, TERM(3)] });
    const p = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    const all2 = draws(w, [p]);
    await dropOnButton(all2); await all2(10);
    assert(m.space?.id === RIFT && p.monitor.space?.id === RIFT && m.tracked(), "(5d: both show rift, T3 tracked)");
    await Promise.all([S.closeCopy(w.root), S.closeCopy(p)]);
    const kept = Object.fromEntries(["comet.mark", "comet.track", "comet.panes", "comet.open"].map(k => [k, w.h.shared.get(k) ?? null]));
    const later = H().clock + 60_000;
    const w2 = await world({ fresh: true, clock: later, pics: [scene(1, later, { rg: true })], size: [1800, 1100], claim: false, opened: [RIFT],
      panes: [TERM(1), PANE, TERM(3)], focused: FOCUS, shared: { ...kept, "comet.mark": kept["comet.mark"] ?? { space: RIFT, at: 1 } } });
    const p2 = S.open(w2.mod.main.default, { dock: "tok1" }, "p50");
    const all3 = draws(w2, [p2]);
    await all3(10); await all3(10); await all3(50);
    const L2 = w2.monitor();
    assert(!L2.space && !p2.monitor.space && !w2.h.shared.get("comet.mark") && !w2.h.shared.get("comet.track"), `5d: a quit, a fresh start: the layout and the restored pane show no space, nothing tracked (8ac49200: ${L2.space?.id} ${p2.monitor.space?.id} ${JSON.stringify(w2.h.shared.get("comet.track"))})`);
    assert(!w2.h.shared.get("comet.panes")?.tok1?.point && w2.h.shared.get("comet.panes")?.tok1?.pane === "p50", "5d: the pane's record kept, its pick dropped");
    assert(w2.core.calls.some(c => c[0] === "close" && c[2] === RIFT), `5d: comet-core asked to stop recording rift (${JSON.stringify(w2.core.calls.filter(c => c[0] === "open" || c[0] === "close"))})`);
    noErrors(w2);
    // (A mark RAM wrote since the start (its `at` after the VM began): kept; then a hot reload's copy (comet ran in this VM): nothing forgotten.)
    const later3 = H().clock + 60_000;
    const w3 = await world({ fresh: true, clock: later3, start: false, pics: [scene(1, later3)], size: [1800, 1100], claim: false, opened: [RIFT], panes: [TERM(1), TERM(3)], focused: FOCUS,
      shared: { "comet.mark": null } });
    await S.advance(1000);
    w3.h.shared.set("comet.mark", { space: RIFT, at: Date.now() });
    w3.h.shared.set("comet.track", { space: RIFT, terminal: T3, label: "&3 sleep 10", at: Date.now() });
    await S.advance(20);
    const v3 = w3.open();
    const all4 = draws({ root: v3 }, []);
    await all4(10); await all4(10);
    assert(v3.monitor.space?.id === RIFT && v3.monitor.tracked()?.terminal === T3, "5d: a mark and a track RAM wrote since Herdr's start: kept by comet's first copy");
    await S.closeCopy(v3);
    const v4 = S.open(w3.mod.main.default, {});
    const all5 = draws({ root: v4 }, []);
    await all5(10); await all5(10);
    assert(v4.monitor.space?.id === RIFT && v4.monitor.tracked()?.terminal === T3, "5d: a later copy of the same VM (a switch back, a hot reload's): nothing forgotten");
    noErrors(w3);
  }
  // (e) A pane's own move (Dock where?) to another tab: not a close: the track kept.
  if (part("e")) {
    const { w, all, m } = await open("pane");
    await dropOnPane(w, all);
    assert(m.tracked()?.terminal === T3, "(5e: the pane tracks T3)");
    H().spaces = [{ ...H().spaces[0], tabs: [...H().spaces[0].tabs, { id: "tb2", index: 2, name: "2", active: false }] }];
    H().panes = [...H().panes, { pane: "p7", terminal: "w1:p7", tab: "tb2", title: "zsh", name: null, focused: false, zoomed: false }];
    S.call(w.root, "event", cx => m.nav.moveTo({ kind: "tab", tab: "tb2", space: RIFT, spaceName: "rift", label: "2" }, cx));
    for (let i = 0; i < 10; i++) await all(60);
    assert(H().dead.has(w.root) || w.h.paneClosed?.some(x => x.pane === "p50"), `(5e: the old pane closed by the move: ${JSON.stringify(w.h.paneClosed)})`);
    assert.equal(w.h.shared.get("comet.track")?.terminal, T3, "5e: a pane's own move keeps the track (not a close)");
    noErrors(w);
  }
  pass("5: closing ends what comet watched: a pane's tab closed by Herdr, then docked again: nothing tracked, no space (rift picked again: not tracked); the layout's ✕ with a pane on its space: no mark, no track, open again: nothing; ← RAM and back: kept; a quit and a fresh start: nothing shown or tracked in the layout or the restored pane, comet-core asked to stop recording; a mark RAM wrote since the start kept; a later copy of the same VM forgets nothing; a pane's own move keeps the track");
}
// ---- 5 (f-h). ((TRACK-2Cb) The closes and the start's rules each planted bug of muts-track2c.json needs a check of) --------------
if (on(5)) {
  // (f) A pane's own ✕ (Q) while it tracks T3, the layout showing rift too: ((FIX-2Cq; the lead's call: the same rule as Init's
  // terminals) the layout's view shows that track, so it stays, in the layout and its chip; it went with the pane before
  // (nav.js closePane); 19 has the cases where it goes.)
  // (g) A pane's tab ✕ on its own space while it tracks T3 (nav.js stopSpace): every view of rift ends, the track with them.
  // ((g) passes on 8ac49200 too: the tab's ✕ cleared the mark there, and F3's watch ended a track no view showed.)
  for (const [p, how] of [["f", "✕"], ["g", "tab's ✕ on its own space"]]) {
    if (!part(p)) continue;
    const { w, m } = await open("layout", { shared: { "comet.panes": PANE_REC }, panes: [TERM(1), PANE, TERM(3)] });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, v];
    const all2 = draws(w, [v]);
    await all2(10); await all2(10);
    await dropOnButton(all2); await all2(10);
    assert(m.tracked()?.terminal === T3 && v.monitor.tracked()?.terminal === T3, `(5${p}: the layout and the pane track T3)`);
    if (p === "f") S.call(v, "event", cx => v.monitor.nav.close(cx)); else S.call(v, "event", cx => v.monitor.tabClose(RIFT, cx));
    await all2(); await all2(300);
    if (p === "f") assert(w.h.shared.get("comet.track")?.terminal === T3 && m.tracked()?.terminal === T3 && byIdIn(w.root, "top-track"), `5f: the pane's ✕ while it and the layout on rift track T3: the layout's view shows that track, so it stays, in the layout and its chip (b9a0f193: ${JSON.stringify(w.h.shared.get("comet.track"))})`);
    else assert(!w.h.shared.get("comet.track") && !m.tracked(), `5${p}: the pane's ${how} while it tracks T3: nothing tracked, in the layout too (8ac49200: ${JSON.stringify(w.h.shared.get("comet.track"))})`);
    noErrors(w);
  }
  // (h) A fresh start: a pane's pick RAM's dock recorded since the VM began kept; comet.joined cleared; a space watched all
  // the time that comet-core still records not asked to stop.
  if (part("h")) {
    const T0 = START + 200_000;
    const w = await world({ fresh: true, clock: T0, pics: [scene(1, T0, { rg: true })], size: [1800, 1100], claim: false, opened: [RIFT], panes: [TERM(1), PANE, TERM(3)], focused: FOCUS,
      shared: { "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT, at: T0 + 1 } }, "comet.joined": { "rift|layout": ["sp-x"] },
        "comet.open": { at: 1, spaces: [{ id: RIFT, name: "rift" }, { id: "sp-al", name: "al", always: true }] } }, start: false });
    await S.advance(5);
    const v = w.open();
    const all = draws({ root: v }, []);
    await all(10); await all(10); await all(50);
    assert.equal(w.h.shared.get("comet.panes")?.tok1?.point, RIFT, "5h: a fresh start keeps a pane's pick recorded since the VM began (RAM's dock, before comet's first copy)");
    assert.equal(w.h.shared.get("comet.joined") ?? null, null, "5h: a fresh start clears comet.joined (the spaces added to views before it)");
    const closes = w.core.calls.filter(c => c[0] === "close").map(c => c[2]);
    assert(!closes.includes("sp-al") && !closes.includes(RIFT), `5h: comet-core asked to stop no space watched all the time, nor one a pane picked since the start shows (${JSON.stringify(closes)})`);
    noErrors(w);
    // (A mark RAM wrote since the start with a track from before it: the track forgotten, though a view shows its space.)
    const T1 = T0 + 60_000;
    const w2 = await world({ fresh: true, clock: T1, pics: [scene(1, T1, { rg: true })], size: [1800, 1100], claim: false, opened: [RIFT], panes: [TERM(1), TERM(3)], focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: T1 + 1 }, "comet.track": { space: RIFT, terminal: T3, label: "&3 sleep 10", at: 5 } }, start: false });
    await S.advance(5);
    const v2 = w2.open();
    const all2 = draws({ root: v2 }, []);
    await all2(10); await all2(10);
    assert(v2.monitor.space?.id === RIFT && !w2.h.shared.get("comet.track") && !v2.monitor.tracked(), `5h: a fresh start with a mark RAM wrote since it began: rift shown, the track from before forgotten (${JSON.stringify(w2.h.shared.get("comet.track"))})`);
    noErrors(w2);
  }
  pass("5 (f-h): a pane's ✕ while the layout shows its space with that track leaves the track (FIX-2Cq), its tab's ✕ on its own space ends the tracking (the layout's too); a fresh start keeps a pane's pick recorded since the VM began, clears comet.joined, and asks comet-core to stop recording neither a space watched all the time nor one a pane picked since the start shows");
}
// ---- 5i, 6h. ((TRACK-2Cb) A pane alone in its space's only tab: its ✕ leaves it standing, showing nothing (closing it would
// close the space), and its copy never ends, so its ✕ (nav.js closePane) is what forgets what it watched: the track and
// what narrowed it; the mark, the layout's, stays.)
if (on(5) || on(6)) {
  if (part("i") || part("h")) {
    const solo = { id: "sp-solo", index: 2, name: "solo", named: false, folder: "/x/solo", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tbS", index: 1, name: "1", active: true }] };
    const w = await world({ spaces: [riftSpace(), solo], pics: [scene(0, START, { rg: true })], size: [900, 800], claim: false, props: { dock: "tok1" },
      panes: [TERM(1), TERM(3), { ...PANE, tab: "tbS" }], focused: FOCUS, shared: { "comet.panes": PANE_REC } });
    S.inPane(w.root, "p50");
    w.views = [w.root];
    const all = draws(w, []), m = w.monitor();
    await all(10); await all(10);
    await busy(w, all, 300, { rg: true });
    await dropOnButton(all);
    S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("rg", cx); m.filters.typeKey({ key: "escape" }, cx); });
    await all(); await all(10);
    const PL = () => w.h.shared.get(`comet.place.${RIFT}`) ?? null;
    assert(m.space?.id === RIFT && m.tracked()?.terminal === T3 && PL()?.find === "rg", `(5i: the lone pane shows rift, tracks T3, searches rg: ${JSON.stringify(PL())})`);
    S.call(w.root, "event", cx => m.nav.close(cx));
    await all(); await all(300);
    assert(!H().dead.has(w.root) && !m.space, "(5i: the lone pane stays, showing nothing)");
    assert(!w.h.shared.get("comet.track"), `5i: its ✕ forgets the track though the mark still shows rift (${JSON.stringify(w.h.shared.get("comet.track"))})`);
    assert(!PL()?.find && !PL()?.kinds && !PL()?.sel, `6h: and rift's place holds nothing of its search (${JSON.stringify(PL())})`);
    assert.equal(w.h.shared.get("comet.mark")?.space, RIFT, "(5i: the mark, the layout's, stays)");
    noErrors(w);
    pass("5i, 6h: a pane alone in its space's only tab, its ✕ leaving it standing: the tracking and what narrowed it forgotten, the mark kept");
  }
}

// ---- 6. a close or a fresh start also clears what narrows the view ------------------------------------------------------------
// (The lead's call on TRACK-2C's choices, Dec 16 2026: a close or a fresh start also clears what narrows the view, the
// search, the pick and the kind chips, "everything that narrows goes with what comet watched"; the place stays.) A view's
// narrowing is kept in its space's place, shared comet.place.<id> (nav.js place: the pick; filter.js place: the search,
// the chips, the comet count).
if (on(6)) {
  const PLACE = `comet.place.${RIFT}`, VIEW = `comet.view.${RIFT}.layout`, place = w => w.h.shared.get(PLACE) ?? null;
  const narrowsOf = p => p && typeof p === "object" ? ["sel", "find", "kinds", "count"].filter(k => p[k] !== undefined && p[k] !== null) : [];
  const said = mm => JSON.stringify({ space: mm.space?.id ?? null, find: mm.filters.good, kinds: mm.filters.kinds, sel: mm.sel });
  const clean = mm => mm.filters.good === "" && mm.filters.find === "" && mm.filters.kinds === null && mm.sel === null;
  // (View V narrowed as he does it: a search typed and kept (Esc), 👁 turned on, then comet PICK picked (one the search
  // shows; a pick is written with the filters' next change, or as the copy ends).)
  const narrow = async (v, all, find, pick) => {
    const mm = v.monitor, F = mm.filters;
    S.call(v, "event", cx => { F.focus(cx); F.setText(find, cx); F.typeKey({ key: "escape" }, cx); });
    await all(); await all(10);
    S.call(v, "event", cx => F.chip("read", cx));
    await all(); await all(10);
    S.call(v, "event", cx => mm.select(`circle:${pick}`, cx));
    await all(); await all(10);
    assert(F.good === find && F.kinds?.includes("read") && mm.sel === `circle:${pick}`, `(6: narrowed ${said(mm)})`);
  };
  // (A pane docked again beside T1 (RAM's dock: a new pane, its record), rift picked in its @ list.)
  const dockAgain = async (w, pane = "p60", token = "tok2") => {
    H().panes = [TERM(1), TERM(3), { ...PANE, pane }];
    S.setShared("comet.panes", { ...(w.h.shared.get("comet.panes") ?? {}), [token]: { pane, beside: "p1", at: Date.now() } });
    const v = S.open(w.mod.main.default, { dock: token }, pane);
    const allv = draws({ root: v }, []);
    await allv(10); await allv(10);
    S.call(v, "event", cx => v.monitor.nav.point(RIFT, "rift", cx));
    await allv(10); await allv(10);
    return v;
  };
  // (a) The layout's ✕; rift marked again.
  if (part("a")) {
    const { w, all, m } = await open("layout");
    await busy(w, all, 300, { rg: true });
    await narrow(w.root, all, "rg", RG);
    assert.deepEqual(narrowsOf(place(w)).sort(), ["find", "kinds"], `(6a: the search and the chip in rift's place: ${JSON.stringify(place(w))})`);
    await w.click("top-close"); await all(); await all(10);
    assert(!w.h.shared.get("comet.mark") && !narrowsOf(place(w)).length, `6a: the layout's ✕: no mark, rift's place holds no search, chip or pick (f3499570: ${JSON.stringify(place(w))})`);
    S.setShared("comet.mark", { space: RIFT, at: Date.now() });
    await all(); await all(10);
    await busy(w, all, 300, { rg: true });
    assert(m.space?.id === RIFT && clean(m), `6a: rift marked again: shown with no search, chip or pick (f3499570: ${said(m)})`);
    noErrors(w);
  }
  // (b) A pane's ✕ while the layout shows rift too, each narrowed its own way (the pane's written last): a pane docked
  // again shows none of the pane's; the layout's own stays on in it, and comes back after ← RAM.
  if (part("b")) {
    const { w, m } = await open("layout", { shared: { "comet.panes": PANE_REC }, panes: [TERM(1), PANE, TERM(3)] });
    const p = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, p];
    const all2 = draws(w, [p]);
    await all2(10); await all2(10);
    await busy(w, all2, 300, { rg: true });
    assert(m.space?.id === RIFT && p.monitor.space?.id === RIFT, "(6b: the layout and the pane show rift)");
    await narrow(w.root, all2, "sleep", SLEEP);
    // (A chip turned on and off again: the layout's place written with its pick, all of its narrowing written.)
    S.call(w.root, "event", cx => m.filters.chip("write", cx)); await all2(); await all2(10);
    S.call(w.root, "event", cx => m.filters.chip("write", cx)); await all2(); await all2(10);
    assert.deepEqual([place(w)?.find, place(w)?.sel], ["sleep", `circle:${SLEEP}`], "(6b: the layout's place written whole)");
    await narrow(p, all2, "rg", RG);
    assert.equal(place(w)?.find, "rg", "(6b: the pane's search written last)");
    S.call(p, "event", cx => p.monitor.nav.close(cx));
    await all2(); await all2(300);
    assert(H().dead.has(p), "(6b: the pane's ✕ closed it)");
    assert(!narrowsOf(place(w)).length, `6b: a pane's ✕ while the layout shows rift: rift's place holds nothing of the pane's search, chip or pick (f3499570: ${JSON.stringify(place(w))})`);
    assert(m.filters.good === "sleep" && m.sel === `circle:${SLEEP}`, `6b: the layout's own search and pick stay on in it (${said(m)})`);
    const v = await dockAgain(w);
    assert(v.monitor.space?.id === RIFT && clean(v.monitor), `6b: docked again, rift picked: no search, chip or pick (f3499570: ${said(v.monitor)})`);
    await S.closeCopy(v);
    await w.click("top-back");
    await S.closeCopy(w.root);
    const b = S.open(w.mod.main.default, {});
    w.views = [b];
    const all3 = draws({ root: b }, []);
    await all3(10); await all3(10);
    await busy(w, all3, 300, { rg: true });
    assert(b.monitor.space?.id === RIFT && b.monitor.filters.good === "sleep" && b.monitor.filters.kinds?.includes("read") && b.monitor.sel === `circle:${SLEEP}`,
      `6b: ← RAM and back: the layout's own search, chip and pick (f3499570: ${said(b.monitor)})`);
    noErrors(w);
  }
  // (c) Herdr closes the pane's tab (its copy's close()); docked again, rift picked.
  if (part("c")) {
    const { w, all } = await open("pane");
    await busy(w, all, 300, { rg: true });
    await narrow(w.root, all, "rg", RG);
    S.run("pane.close", { pane: "p50" });
    await all(); await all(300);
    assert(H().dead.has(w.root), "(6c: the pane's copy ended with its tab)");
    assert(!narrowsOf(place(w)).length, `6c: Herdr closed the pane's tab: rift's place holds no search, chip or pick (f3499570: ${JSON.stringify(place(w))})`);
    const v = await dockAgain(w);
    assert(v.monitor.space?.id === RIFT && clean(v.monitor), `6c: docked again, rift picked: no search, chip or pick (f3499570: ${said(v.monitor)})`);
    noErrors(w);
  }
  // (d) A pane's own move (Dock where?) to another tab: not a close: its search and chip kept for its new copy.
  if (part("d")) {
    const { w, all, m } = await open("pane");
    await busy(w, all, 300, { rg: true });
    await narrow(w.root, all, "rg", RG);
    H().spaces = [{ ...H().spaces[0], tabs: [...H().spaces[0].tabs, { id: "tb2", index: 2, name: "2", active: false }] }];
    H().panes = [...H().panes, { pane: "p7", terminal: "w1:p7", tab: "tb2", title: "zsh", name: null, focused: false, zoomed: false }];
    S.call(w.root, "event", cx => m.nav.moveTo({ kind: "tab", tab: "tb2", space: RIFT, spaceName: "rift", label: "2" }, cx));
    for (let i = 0; i < 10; i++) await all(60);
    assert(H().dead.has(w.root) || w.h.paneClosed?.some(x => x.pane === "p50"), "(6d: the old pane closed by the move)");
    const p = place(w);
    assert(p?.find === "rg" && p?.kinds?.includes("read"), `6d: a pane's own move keeps its search and chip for its new copy (${JSON.stringify(p)})`);
    noErrors(w);
  }
  // (e) A fresh start (a quit, then Herdr's next start: a new VM, shared.json as it was): rift's place with the search, the
  // chip, the pick, a comet count and a field of its own; the view's own keys. Then a later copy of the same VM.
  if (part("e")) {
    const T0 = START + 120_000, given = { sel: `circle:${RG}`, find: "rg", kinds: ["read"], count: 3, nest: 4 }, view = { zoom: 2, x: 10, y: 20 };
    const w = await world({ fresh: true, clock: T0, pics: [scene(1, T0, { rg: true })], size: [1800, 1100], claim: false, opened: [RIFT], panes: [TERM(1), TERM(3)], focused: FOCUS,
      shared: { [PLACE]: given, [VIEW]: view, "comet.mark": { space: RIFT, at: 1 } } });
    w.views = [w.root];
    const all = draws(w, []);
    await all(10); await all(10);
    const p = place(w);
    assert(!narrowsOf(p).length && p?.nest === 4, `6e: a fresh start: rift's place holds no search, chip, pick or comet count, the rest kept (f3499570: ${JSON.stringify(p)})`);
    assert.deepEqual(w.h.shared.get(VIEW), view, "6e: the view's own keys (its zoom and where its canvas is) kept");
    S.setShared("comet.mark", { space: RIFT, at: Date.now() });
    await all(); await all(10);
    await busy(w, all, 300, { rg: true });
    assert(w.monitor().space?.id === RIFT && clean(w.monitor()), `6e: rift marked again: no search, chip or pick (f3499570: ${said(w.monitor())})`);
    noErrors(w);
    const T1 = T0 + 60_000, w2 = await world({ clock: T1, pics: [scene(1, T1, { rg: true })], size: [1800, 1100], claim: false, opened: [RIFT], panes: [TERM(1), TERM(3)], focused: FOCUS,
      shared: { [PLACE]: given, "comet.mark": { space: RIFT, at: T1 - 1000 } } });
    w2.views = [w2.root];
    const all2 = draws(w2, []);
    await all2(10); await all2(10);
    await busy(w2, all2, 300, { rg: true });
    assert(narrowsOf(place(w2)).length === 4 && w2.monitor().filters.good === "rg" && w2.monitor().filters.kinds?.includes("read"),
      `6e: a later copy of the same VM (a switch back, a hot reload's): the place as it was (${JSON.stringify(place(w2))}, ${said(w2.monitor())})`);
    noErrors(w2);
  }
  // (f) The layout's ✕ with a pane on rift, narrowed its own way and its pick not written yet: the pane, emptied, writes none
  // of it back; then a pane's tab ✕ on its own space (nav.js stopSpace) the same.
  if (part("f")) {
    const { w, m } = await open("layout", { shared: { "comet.panes": PANE_REC }, panes: [TERM(1), PANE, TERM(3)] });
    const p = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, p];
    const all2 = draws(w, [p]);
    await all2(10); await all2(10);
    await busy(w, all2, 300, { rg: true });
    await narrow(p, all2, "rg", RG);
    await w.click("top-close"); await all2(); await all2(10); await all2(10);
    assert(!m.space && !p.monitor.space && !narrowsOf(place(w)).length, `6f: the layout's ✕ with a pane on rift: both show nothing, rift's place holds nothing of the pane's search, chip or pick (f3499570: ${JSON.stringify(place(w))})`);
    S.call(p, "event", cx => p.monitor.nav.point(RIFT, "rift", cx));
    await all2(10); await all2(10);
    await busy(w, all2, 300, { rg: true });
    assert(p.monitor.space?.id === RIFT && clean(p.monitor), `6f: rift picked in the pane again: nothing of it (f3499570: ${said(p.monitor)})`);
    await narrow(p, all2, "rg", RG);
    S.call(p, "event", cx => p.monitor.tabClose(RIFT, cx));
    await all2(); await all2(10); await all2(10);
    assert(!p.monitor.space && !narrowsOf(place(w)).length, `6f: the pane's tab ✕ on its own space: rift's place holds nothing of its search, chip or pick (f3499570: ${JSON.stringify(place(w))})`);
    noErrors(w);
  }
  // (g) ← RAM and back (a switch, not a close): the same search, chip and pick.
  if (part("g")) {
    const { w, all } = await open("layout");
    await busy(w, all, 300, { rg: true });
    await narrow(w.root, all, "rg", RG);
    await w.click("top-back");
    await S.closeCopy(w.root);
    const v = S.open(w.mod.main.default, {});
    w.views = [v];
    const all2 = draws({ root: v }, []);
    await all2(10); await all2(10);
    await busy(w, all2, 300, { rg: true });
    assert(v.monitor.space?.id === RIFT && v.monitor.filters.good === "rg" && v.monitor.filters.kinds?.includes("read") && v.monitor.sel === `circle:${RG}`, `6g: ← RAM and back: the same search, chip and pick (${said(v.monitor)})`);
    noErrors(w);
  }
  pass("6: a close or a fresh start also clears what narrows the view: the layout's ✕ (marked again: no search, chip or pick), a pane's ✕ while the layout shows its space (a pane docked again shows none of it; the layout's own stays on in it and comes back after ← RAM), Herdr closing the pane's tab, a fresh start (its other fields and the view's keys kept), the layout's ✕ with a pane whose pick wasn't written yet and a pane's tab ✕ on its own space (nothing written back); a pane's own move, a later copy of the same VM and ← RAM keep it");
}

// ---- 7. counts that can't be narrowed to the target aren't shown while the view is narrowed ---------------------------------
// (The lead's call on TRACK-2C's choices, Dec 16 2026: a count that can't be narrowed to the target, History's "+N older let
// go", the "+N" for files comet-core left out, the held-back counts, is not shown while the view is narrowed, rather than
// shown for the whole space.)
if (on(7)) {
  const SC = { left: 120, held: 7 }, lost = list => (list ?? []).some(h => h?.lost);
  // (History made to let go: 1,050 runs of rustc ended, each having read two files: 50 processes and 100 files past its caps.)
  const feed = m => {
    const at = H().clock, procs = [], files = [];
    for (let i = 0; i < 1050; i++) {
      const a = `src/h/f${i}.rs`, b = `src/h/g${i}.rs`, t = at - 600_000 + i * 100, id = `8@${i}/rustc`;
      procs.push(proc(id, "rustc", { running: false, started: t, ended: t + 50, at: a, files: [[a, 1, t], [b, 1, t]] }));
      files.push(entry(a, [row(id, "read", t)]), entry(b, [row(id, "read", t)]));
    }
    m.histView().take(RIFT, { ...scene(1, at), procs, files, outside: [], alerts: [], unseen: 0 }, at, { keep: 1800, life: 10, alive: () => false });
  };
  const shows = v => {
    const ids = new Set(idsIn(v)), mm = v.monitor;
    return { left: ids.has("files-left") || ids.has("list-left"), held: ids.has("files-held") || ids.has("list-held"), lostP: lost(mm.D?.hist), lostF: lost(mm.F?.hist) };
  };
  for (const [view, how, key] of [["layout", "track", "t"], ["layout", "search", "s"], ["pane", "track", "p"]]) {
    if (!part(key)) continue;
    const what = `7 ${view}, ${how === "track" ? "T3 tracked" : "a search for rg"}`, hist = view === "layout";
    const { w, all, m } = await open(view, { history: hist ? 1800 : "off", scene: SC });
    // (The fake engine sends each picture as given (fakecore.mjs e8: no budget of its own to work out), so its files_left
    // is SC's: as comet-core says when its budget cut that many.)
    w.core.e8 = true;
    if (hist) feed(m);
    await busy(w, all, 600, { rg: true, ...SC });
    const before = shows(w.root);
    assert(before.left && before.held && (!hist || (before.lostP && before.lostF)), `(${what}: before, the whole space's counts: ${JSON.stringify(before)})`);
    if (how === "search") await searchFor(w, all, "rg");
    else if (view === "pane") await dropOnPane(w, all);
    else await dropOnButton(all);
    assert(how === "search" ? m.filters.good === "rg" : m.tracked()?.terminal === T3, `(${what}: narrowed)`);
    const seen = [];
    for (let i = 0; i < 10; i++) { await busy(w, all, 100, { rg: true, ...SC }); const s = shows(w.root); if (s.left || s.held || s.lostP || s.lostF) seen.push(s); }
    assert(!seen.length, `${what}: while narrowed, no "+N" of files comet-core left out, no held-back mark, no "+N older let go" (f3499570: ${JSON.stringify(seen[0])})`);
    if (how === "search") { await w.click("top-find"); for (let i = 0; i < 3; i++) await w.key("backspace"); await w.key("escape"); }
    else if (view === "pane") { const x = byIdIn(w.root, "top-track-x"); assert(x, `(${what}: the chip's ✕ drawn)`); w.bubble(x, "on_click", { click_count: 1, modifiers: {} }, S.tree(w.root)); }
    else await w.click("top-track-x");
    await all();
    await busy(w, all, 100, { rg: true, ...SC });
    const after = shows(w.root);
    assert(after.left && after.held && (!hist || (after.lostP && after.lostF)), `${what}: the narrowing ended: the whole space's counts back at once (${JSON.stringify(after)})`);
    noErrors(w);
  }
  pass("7: while a view is narrowed (T3 tracked in the layout or a pane, a search) none of the counts that can't be narrowed to its target shows: no \"+N\" of files comet-core left out, no held-back mark, no \"+N older let go\" in either History half; the narrowing ended, back at once");
}

// ---- 8. ((TRACK-2Cb) the other readers a narrowed view takes its target's touches through, each where it's read) ----------------
// (TRACK-2C narrowed every reader of a narrowed view; these are the ones sections 1-4 don't read: pointing's links (point.js
// touchesOf), a busy fold's list (list.js busyEntries), the process strip's dots (List liveProcs), the process Inspector's
// rows and alert count (words.js inspectSpace: a dim row names no file), ! (main.js alerts), the history half's ended
// processes of the tracked terminal (history.js procBits keeps each one's terminal). ((TRACK-2Cb) Tree mode lists and draws
// no process the target came from: flow.js L.comets is the visible set's processes alone, so words.js's dim rule acts in no
// view of tree mode's.)
if (on(8)) {
  const LI = await import(modFile("list")), UP = "2@1/login", CAT = "3@1/cat";
  // (A picture with UP, the login T3's programs came from (no terminal), reading src/up.rs: it dims under T3's tracking.)
  const upScene = (seq, T, o = {}) => {
    const p = scene(seq, T, { rg: true, ...o });
    p.procs = [...p.procs.map(x => x.terminal === T3 ? { ...x, parent: UP } : x), proc(UP, "login", { started: T - 90_000, at: "src/up.rs", files: [["src/up.rs", 1, T - 30]], places: [["src/up.rs", "read", T - 30]] })];
    p.files = [...p.files, entry("src/up.rs", [row(UP, "read", T - 30)])];
    if (o.cat) { p.procs.push(proc(CAT, "cat", { terminal: T3, parent: UP, started: T - 3000, running: o.cat === "running", ended: o.cat === "running" ? null : T - 600, at: "src/cat.rs", files: [["src/cat.rs", 1, T - 1500]] }));
      p.files.push(entry("src/cat.rs", [row(CAT, "read", T - 1500)])); }
    return p;
  };
  const { w, all, m } = await open("layout", { history: 300 });
  const push = async (o, ms = 250) => { w.seq = (w.seq ?? 0) + 1; w.core.push(upScene(w.seq, H().clock, o)); await all(ms); };
  // (T3's cat runs, ends, and leaves the picture: History keeps it below the line.)
  await push({ cat: "running" }); await push({ cat: "running" }); await push({ cat: "ended" });
  for (let i = 0; i < 8; i++) await push({});
  assert(!m.pic.procs.some(p => p.id === CAT) && m.histView().procs(m.histSpaces()).some(h => h.id === CAT), "(8: cat ended, gone from the picture, kept by History)");
  await dropOnButton(all);
  await push({}); await push({});
  assert.equal(m.tracked()?.terminal, T3, "(8: T3 tracked)");
  // Pointing's links: src/shared.rs by rg alone, nothing of ssh's.
  const T = w.mod.point.touchesOf(m.L, m.pic);
  assert(JSON.stringify(T.by.get("src/shared.rs")) === JSON.stringify([RG]) && !T.of.has(SSH), `8: pointing links the target's touches alone (src/shared.rs: ${JSON.stringify(T.by.get("src/shared.rs"))}, ssh linked: ${T.of.has(SSH)})`);
  // A busy fold's list over src: rg's two files, not ssh's.
  const base = m.L.places.abs("src"), busy = LI.busyEntries({ busy: true, real: base, members: ["src/t1.rs", "src/shared.rs", "src/t3.rs", "notes/t1.md"] }, m.L, m.pic);
  assert.deepEqual(busy.map(x => x.name), ["shared.rs", "t3.rs"], `8: a busy fold's list: the target's files alone (${JSON.stringify(busy.map(x => x.name))})`);
  // The process strip's dots: T3's running programs alone.
  assert.deepEqual(m.list.liveProcs().map(p => p.id), [RG, SLEEP], `8: the process strip's dots: T3's running programs alone (${JSON.stringify(m.list.liveProcs().map(p => p.id))})`);
  // The process Inspector's space card: no alert of another terminal's, and none of the login T3's programs came from (tree
  // mode lists the visible set's processes alone: flow.js L.comets).
  const D = w.mod.words.inspectSpace(m.pic, m.now(), m.L);
  assert(D.alerts === 0 && !D.procs.some(r => r.id === UP || r.id === SSH), `8: the space card: no alert, no row of the login or of T1's (${JSON.stringify({ alerts: D.alerts, rows: D.procs.map(r => r.id) })})`);
  // !: no alert of the target's, so none picked (ssh's in T1 isn't): alerts() and tree mode's own pick (treeAlert, which
  // alerts() hands tree mode to; no button or key of tree mode's runs either now: the ⚠ chip is a toggle).
  for (const f of ["alerts", "treeAlert"]) {
    m.alertHeld = null; m.note = null;
    const was = m.sel;
    S.call(w.root, "event", cx => m[f](cx));
    const now = { held: m.alertHeld, sel: m.sel, note: m.note?.text ?? null };
    await all(10);
    assert(!now.held && now.sel === was && /^No alerts/.test(now.note ?? ""), `8: ! (${f}) while T3 is tracked: no alert picked, nothing selected, "No alerts…" said (${JSON.stringify(now)})`);
  }
  // The history half: T3's cat, ended before the tracking began, among its rows; ssh's scp (T1) not.
  const hp = m.histProcs().filter(h => h && !h.group && !h.lost).map(h => h.id);
  assert(hp.includes(CAT) && !hp.includes(SCP), `8: the history half keeps T3's ended cat (its terminal) and nothing of T1's (${JSON.stringify(hp)})`);
  // Untracked: the whole space's again (the guards: each reader reads everything then).
  await w.click("top-track-x"); await push({}); await push({});
  const T2 = w.mod.point.touchesOf(m.L, m.pic), D2 = w.mod.words.inspectSpace(m.pic, m.now(), m.L);
  assert(T2.of.has(SSH) && m.list.liveProcs().some(p => p.id === SSH) && D2.alerts === 1 && D2.procs.some(r => r.id === SSH),
    `8: untracked: ssh linked, on the strip and listed, the alert counted (${JSON.stringify({ alerts: D2.alerts, rows: D2.procs.map(r => r.id) })})`);
  m.alertHeld = null;
  S.call(w.root, "event", cx => m.alerts(cx));
  await all(10);
  assert.equal(m.alertHeld?.path, KEY, "(8: untracked, ! picks ssh's alert)");
  noErrors(w);
  pass("8: a narrowed view's other readers take its target's touches alone: pointing's links, a busy fold's list, the process strip's dots, the space card (no other terminal's alert, no row of another terminal's or of the login T3's programs came from), ! (no alert of another terminal's picked), the history half (T3's ended cat kept by its terminal, nothing of T1's); untracked, all back");
}

// ---- 9. ((TRACK-2Cb) the whole space's view while tracking: the files T3 never touched drawn as the plain map) -------------
// (Settings' Dead boxes gray lays the whole space out. TRACK-2C: "the space's plain map in the whole view may stay as the
// map, unlit": a file only T1's ssh touched is drawn as one nobody touched, not gray as a touch gone dead, and the alert
// ssh raised on a project file (src/t1.rs, sensitive) draws no red; untracked, its red is back.)
if (on(9)) {
  const alerted = (s, T, o = {}) => { const p = scene(s, T, o); p.files = p.files.map(e => e.path === "src/t1.rs" ? { ...e, sensitive: true } : e);
    p.alerts = [...p.alerts, { path: "src/t1.rs", proc: SSH, at: T - 50, kind: "read" }]; p.unseen = 2; return p; };
  const { w, all, m } = await open("layout");
  S.call(w.root, "event", cx => m.filters.setDead("gray", cx));
  const go = async ms => { for (let t = 0; t < ms; t += 250) { w.seq = (w.seq ?? 0) + 1; w.core.push(alerted(w.seq, H().clock, { rg: true })); await all(250); } };
  await go(600);
  assert(m.filters.whole && rowOf(m, "src/t1.rs")?.sens === true, `(9: the whole space laid out, src/t1.rs red for ssh's alert: ${JSON.stringify(rowOf(m, "src/t1.rs"))})`);
  await dropOnButton(all);
  await go(600);
  const look = p => { const r = rowOf(m, p); return r && { gray: Boolean(r.gray), sens: Boolean(r.sens), did: r.did ?? null, color: r.color ?? null, live: Boolean(r.live) }; };
  const t1 = ["src/t1.rs", "notes/t1.md"].map(look), plain = rowOf(m, "src/plain.rs");
  assert(t1.every(r => r && !r.gray && !r.sens && r.did === null && r.color === null && !r.live) && plain && !plain.gray,
    `9: tracking T3 in the whole space's view: T1's files drawn as the plain map (no gray, red, kind or colour), as src/plain.rs (${JSON.stringify(t1)})`);
  // ((TRACK-2Cc, REV-TRACK-2C's Medium 3) Picked, such a plain row's card names no one's touch: the map's bare entry.)
  {
    const k = m.L?.rowOf?.get("src/t1.rs");
    S.call(w.root, "event", cx => m.select(`row:${k}`, cx)); await all(); await all(10);
    const card = text(w.byId("comet-inspector")), who = w.ids(x => x.startsWith("insp-who:"));
    assert(String(m.sel ?? "").startsWith("row:") && !who.length && !card.includes("ssh"), `9: src/t1.rs picked while T3 is tracked: its card names no one's touch (f7d438c5: ${JSON.stringify({ who, card: card.slice(0, 120) })})`);
    S.call(w.root, "event", cx => m.select(null, cx)); await all(); await all(10);
  }
  await w.click("top-track-x"); await go(500);
  assert(rowOf(m, "src/t1.rs")?.sens === true, "9: untracked: src/t1.rs red again");
  noErrors(w);
  pass("9: the whole space's view while T3 is tracked draws the files only T1 touched as the plain map (not gray as a touch gone dead, no red for ssh's alert on src/t1.rs, no kind or colour); untracked, the red is back");
}

// ---- 10. ((TRACK-2Cc, REV-TRACK-2C's High) closing Init forgets the terminals it records ------------------------------------
// (The owner, Dec 16 2026: "closing init does not forget the last terminal I was monitoring so it opens automatically the
// last tab I was watching on init even after closing and reopening it". Init is comet's Whole Mac (tabs.js MAC_NAME): the
// terminals it records are comet-core's (track --space mac, kept in its track.json), which closing the space left.) As he did
// it: Init shown, T4's HEAP row let go on its process Inspector (RAM's drag), T4's npm seen at work there; then each close:
// (a) the layout's Q; (b) Init's tab ✕ in the layout while a docked pane shows Init; (c) that pane's ✕; (d) Herdr closing
// that pane's tab; (e) every copy ended (a quit) and Herdr's next start; (f) the mark moved off Init with no other view on it
// (a switch to another tab of comet's); (g) the pane's ✕ while the layout shows Init too ((FIX-2Cn) the layout's view records
// T4: nothing asked off, its npm at work there; before, the layout's Init showed T4 stopped);
// ((TRACK-2Ce) (i) the pane picked onto rift (its @ list, its tab) with no other view on Init, and back; (d) Init closed in
// comet-core too, so the pane docked again shows Init's drop outline; (g) Herdr closing the pane's tab as well, Init left
// open in comet-core either way, the layout showing it.)
// Each but (g): comet-core asked to stop recording T4 (track --space mac --terminal T4 off) and recording nothing; Init opened
// again records nothing: its drop outline, no terminal listed, T4's npm ended. Each fails on f7d438c5 ((i) and
// (d)'s close and outline on f84fd533).
const T4 = "w1:p4", T4_LABEL = "&4 npm install", NPM = "4@1/npm", PKG = "Users/owner/app/package.json", MACID = "mac";
const TERM4 = { pane: "p4", terminal: T4, tab: "tb1", title: "npm", name: null, focused: false, zoomed: false };
// (T4's npm reading a file Init records: the fake engine keeps it only while T4 is tracked.)
const npmDid = w => w.core.macDid(T4, { procs: [proc(NPM, "npm", { terminal: T4, argv: ["npm", "install"], started: H().clock - 2000, at: PKG, files: [[PKG, 1, H().clock - 100]] })],
  files: [{ path: PKG, did: "read", last: H().clock - 100, score: 1, who: [[NPM, "read", 1, H().clock - 100, { read: H().clock - 100 }]] }] });
// RAM's side column dragging T4's HEAP row, let go over view V's process Inspector (its window observers, at its zoom).
async function dropOnInit(w, v, all) {
  const m = v.monitor, z = m.zoom || 1, ch = m.chrome(), r = m.dropBox();
  const x = (ch.x + r.x + r.w / 2) * z, y = (ch.top + ch.y + r.y + r.h / 2) * z;
  const ev = (more = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: { x: 0, y: 0, width: 5000, height: 5000 }, modifiers: {}, ...more });
  S.setShared("ram.track.drag", { at: Date.now(), space: RIFT, terminal: T4, label: T4_LABEL });
  await all(); await all(30);
  w.fire(S.tree(v).root, "on_window_mouse_move", ev({ pressed_button: "left" })); await all();
  w.fire(S.tree(v).root, "on_window_mouse_up:left", ev({ button: "left", click_count: 1 })); await all(60);
  S.setShared("ram.track.drag", null);
  await all(); await all(10);
}
// (T4 as Herdr's terminals() lists it: npm running in it, a command RAM's HEAP lists.)
const TERMREC4 = { address: T4, state: "running", status: null, parent: null, labels: {}, program: { key: "npm", name: "npm", shell: false, agent: false }, foreground: { pid: 104, argv: ["npm", "install"] } };
// View V showing Init with T4 recorded and its npm at work there: a pane takes T4's HEAP row let go on its process Inspector;
// the full layout (no HEAP beside it) the row of T4 in the running commands it lists under Init's empty Inspector, clicked.
async function initWatched(w, v, all, what) {
  w.h.terminals = [TERMREC4];
  S.call(v, "event", cx => v.monitor.refresh({ insp: true }, cx));
  if (v.monitor.form === "pane") await dropOnInit(w, v, all);
  else { await all(10); assert(w.byId(`insp-mac:${T4}`), `(10${what}: T4 among the running commands under Init's Inspector: ${w.ids(x => x.startsWith("insp-mac")).join(",")})`); await w.click(`insp-mac:${T4}`); await all(); await all(10); }
  npmDid(w);
  await all(50); await all(50);
  const m = v.monitor;
  assert(m.space?.id === MACID && w.core.tracks.includes(T4) && (m.macTerms ?? []).includes(T4) && m.pic?.procs?.some(p => p.id === NPM && p.running),
    `(10${what}: Init shown, T4 recorded, its npm at work: ${JSON.stringify({ space: m.space?.id, tracks: w.core.tracks, terms: m.macTerms, procs: m.pic?.procs?.map(p => p.id) })})`);
}
const offAsked = w => w.core.calls.some(c => c.join(" ") === `track --space mac --terminal ${T4} off`);
// View V opened on Init again: nothing recorded (comet-core's list, the view's, no program of it running there) and Init
// empty (comet-core closed Init meanwhile, forgetting its record): its drop outline (a pane), T4's row unlit among the
// running commands (the layout). ((TRACK-2Ce, REV-TRACK-2Cb's Medium 2) Herdr closing a pane on Init closes Init in
// comet-core too, no other view showing it (main.js close): before, it closed no space there (its copy can't tell its pane
// went, Herdr listing it until close() has run: CAP-2Ce), and Init opened again showed T4's npm, ended, with its file.)
async function initEmpty(w, v, all, what) {
  for (let i = 0; i < 8 && !Array.isArray(v.monitor.macTerms); i++) await all(250);
  await all(50);
  const m = v.monitor;
  assert(m.space?.id === MACID, `(10${what}: Init shown again: ${m.space?.id})`);
  assert(offAsked(w) && !w.core.tracks.length, `10${what}: comet-core asked to stop recording T4, and records no terminal in Init (f7d438c5: ${JSON.stringify(w.core.tracks)}, off asked: ${offAsked(w)})`);
  // (A pane: Init's drop outline; the layout: T4 among the running commands it lists there, not lit as recorded.)
  const empty = m.form === "pane" ? Boolean(byIdIn(v, "insp-drop")) : Boolean(byIdIn(v, `insp-mac:${T4}`)) && (m.macList() ?? []).every(r => !r.on);
  assert(Array.isArray(m.macTerms) && !m.macTerms.length && !(m.pic?.procs ?? []).some(p => p.running) && empty,
    `10${what}: Init opened again records nothing: no terminal recorded, none of its programs running, ${m.form === "pane" ? "its drop outline" : "T4's row not lit"} (f84fd533 for 10d: ${JSON.stringify({ terms: m.macTerms, procs: (m.pic?.procs ?? []).map(p => [p.id, p.running]), drop: Boolean(byIdIn(v, "insp-drop")) })})`);
}
const markInit = async all => { S.setShared("comet.mark", { space: MACID, at: Date.now() }); await all(); await all(10); };
if (on(10)) {
  // (a) The layout's Q on Init; Init marked again (its tab, RAM's icon): records nothing.
  if (part("a")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), TERM(3), TERM4], focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    const all = draws(w, []), m = w.monitor();
    w.views = [w.root];
    await all(10); await all(10);
    await initWatched(w, w.root, all, "a");
    await w.click("top-close"); await all(); await all(50);
    assert(!m.space && !w.h.shared.get("comet.mark"), "(10a: the layout's Q: no space, no mark)");
    await markInit(all);
    await initEmpty(w, w.root, all, "a, the layout's Q");
    noErrors(w);
  }
  // (b, c, d) A docked pane on Init, the layout showing rift: (b) Init's tab ✕ in the layout, (c) the pane's ✕, (d) Herdr
  // closing the pane's tab; Init picked again in a pane (the same, or one docked again): records nothing.
  for (const p of ["b", "c", "d"]) {
    if (!part(p)) continue;
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), PANE, TERM(3), TERM4], focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, v];
    const all = draws(w, [v]);
    await all(10); await all(10);
    await initWatched(w, v, all, p);
    let again = v;
    if (p === "b") {
      await w.hover("top-tab:mac"); await all(10);
      assert(w.byId("top-tab-x:mac"), `(10b: Init's tab shows its ✕ in the layout, the pointer on it: ${w.ids(x => x.startsWith("top-tab")).join(",")})`);
      await w.click("top-tab-x:mac"); await all(); await all(50);
      assert(!v.monitor.space, `(10b: Init's tab ✕: the pane shows nothing: ${v.monitor.space?.id})`);
      S.call(v, "event", cx => v.monitor.nav.point(MACID, "Init", cx));
    } else {
      if (p === "c") S.call(v, "event", cx => v.monitor.nav.close(cx)); else S.run("pane.close", { pane: "p50" });
      await all(); await all(300);
      assert(H().dead.has(v), `(10${p}: the pane closed)`);
      // ((TRACK-2Ce) Init closed in comet-core, no other view showing it, whichever closed the pane.)
      assert(w.core.calls.some(c => c.join(" ") === "close --space mac") && !w.core.open.has(MACID), `10${p}: ${p === "c" ? "the pane's ✕" : "Herdr closing the pane's tab"} on Init, no other view on it: comet-core asked to close Init (f84fd533 for 10d: open ${w.core.open.has(MACID)})`);
      H().panes = [TERM(1), TERM(3), TERM4, { ...PANE, pane: "p60" }];
      S.setShared("comet.panes", { tok2: { pane: "p60", beside: "p1", at: Date.now() } });
      again = S.open(w.mod.main.default, { dock: "tok2" }, "p60");
      w.views = [w.root, again];
      const all2 = draws(w, [again]);
      await all2(10); await all2(10);
      assert(!again.monitor.space, "(10: a pane docked again shows nothing)");
      S.call(again, "event", cx => again.monitor.nav.point(MACID, "Init", cx));
    }
    await initEmpty(w, again, draws(w, [again]), `${p}, ${p === "b" ? "Init's tab ✕" : p === "c" ? "the pane's ✕" : "the pane's tab closed by Herdr"}`);
    noErrors(w);
  }
  // ((MERGE-2M2j, joining MEM-2C3c's close and TRACK-2Ce's) (u) Herdr closing a docked pane on Init, no other view on it,
  // comet-core also recording a terminal the pane never knew (dropped by a view since closed, its comet.mac stamp never
  // seen here): the pane's end asks Init's list and stops that one too, main.js close awaiting macForget after its unread
  // close (Herdr drops a copy's completions once its close() has settled).) ((FIX-2Cc, the lead's call) Not by asking Init's
  // list, which close() no longer waits on: that view's drop listed the terminal in comet.mac (main.js macTrack: as it was
  // asked, then its answer's list), which the pane's end reads (nav.js macOff), the stamp as the pane last saw it.)
  if (part("u")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), PANE, TERM(3), TERM4], focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, v];
    const all = draws(w, [v]);
    await all(10); await all(10);
    await initWatched(w, v, all, "u");
    const T9 = "w1:p9";
    w.core.tracks.push(T9);
    const mac0 = w.h.shared.get("comet.mac") ?? null;
    S.setShared("comet.mac", { at: mac0?.at ?? 0, terms: [...(mac0?.terms ?? []), T9] });
    await all();
    assert(!(v.monitor.macTerms ?? []).includes(T9), `(10u: the pane doesn't know ${T9}: ${JSON.stringify(v.monitor.macTerms)})`);
    S.run("pane.close", { pane: "p50" });
    await all(); await all(300);
    assert(H().dead.has(v), "(10u: the pane closed)");
    assert(offAsked(w) && w.core.calls.some(c => c.join(" ") === `track --space mac --terminal ${T9} off`) && !w.core.tracks.length,
      `10u: Herdr closing a pane on Init, no other view on it: comet-core stops recording T4 and ${T9}, which the pane never knew (${JSON.stringify(w.core.tracks)})`);
    noErrors(w);
  }
  // ((FIX-2Cc, the lead's call on MERGE-2M2j's close) (v) The same with a slow comet-core, 200 ms a call (under coreEnd's
  // 240 ms limit; the known offs, then Init's list, each past half of Herdr's 250 ms for close()): close() awaits nothing,
  // so it settles in its own turn; within close()'s 250 ms every terminal is asked off, the one only comet.mac lists too,
  // and comet.mac is stamped (none listed) for the other views on Init; once comet-core is done it records none. On
  // c50b7a8d close() waited on macForget: the other terminal's off asked only after Init's list came, 400 ms in (Herdr cuts
  // close() at 250: never asked), comet.mac stamped after it, close() settled 600 ms in.)
  if (part("v")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), PANE, TERM(3), TERM4], focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, v];
    const all = draws(w, [v]);
    await all(10); await all(10);
    await initWatched(w, v, all, "v");
    const T9 = "w1:p9";
    w.core.tracks.push(T9);
    const mac0 = w.h.shared.get("comet.mac") ?? null;
    S.setShared("comet.mac", { at: mac0?.at ?? 0, terms: [...(mac0?.terms ?? []), T9] });
    await all();
    assert(!(v.monitor.macTerms ?? []).includes(T9) && (v.monitor.macTerms ?? []).includes(T4), `(10v: the pane knows T4, not ${T9}: ${JSON.stringify(v.monitor.macTerms)})`);
    w.core.sleep.track = 200;
    const t0 = H().clock, asked = [], push = w.core.calls.push.bind(w.core.calls);
    w.core.calls.push = (...a) => { asked.push([H().clock - t0, a[0].join(" ")]); return push(...a); };
    let settled = null, stampAt = null;
    S.run("pane.close", { pane: "p50" });
    S.closeCopy(v).then(() => { settled = H().clock - t0; stampAt = w.h.shared.get("comet.mac") ?? null; });
    await S.settle();
    for (let t = 0; t < 250; t += 10) { await S.advance(10); await S.settle(); }
    const by = asked.map(([ms, c]) => `${c} @${ms}`), off = t => asked.some(([ms, c]) => ms <= 250 && c === `track --space mac --terminal ${t} off`);
    const mac250 = w.h.shared.get("comet.mac") ?? null, bad = [];
    if (settled !== 0) bad.push(`10v: a slow comet-core (200 ms a call): close() on Init settles in its own turn (${settled === null ? "not within 250 ms" : `${settled} ms in`})`);
    if (!(off(T4) && off(T9))) bad.push(`10v: within close()'s 250 ms comet-core is asked to stop recording T4 and ${T9}, the one only comet.mac listed (${by.join("; ")})`);
    if (!(mac250 && Number(mac250.at) > Number(mac0?.at ?? 0) && (stampAt === null || stampAt === mac250))) bad.push(`10v: comet.mac stamped as close() settled, within its 250 ms (${JSON.stringify({ before: mac0, then: stampAt, at250: mac250 })})`);
    if (!(Array.isArray(mac250?.terms) && !mac250.terms.length)) bad.push(`10v: comet.mac lists none once they're all asked off (${JSON.stringify(mac250)})`);
    assert(!bad.length, bad.join("; "));
    w.core.calls.push = push;
    await all(300); await all(300);
    assert(H().dead.has(v) && !w.core.tracks.length, `10v: comet-core, slow, records no terminal in Init once it's done (${JSON.stringify(w.core.tracks)})`);
    noErrors(w);
  }
  // ((FIX-2Cc) (w) A terminal dropped on Init as its view ends, comet-core slow to answer the drop (200 ms): comet.mac lists
  // it as it's asked (main.js macTrack), so the view's end asks it off too, though its own list hasn't it yet. On c50b7a8d
  // the pane's end asked Init's list, which came past its 240 ms: nothing turned off, the terminal left recorded.)
  if (part("w")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), PANE, TERM(3), TERM4], focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, v];
    const all = draws(w, [v]);
    await all(10); await all(10);
    w.h.terminals = [TERMREC4];
    S.call(v, "event", cx => v.monitor.refresh({ insp: true }, cx));
    await all(10); await all(10);
    assert(v.monitor.space?.id === MACID && Array.isArray(v.monitor.macTerms) && !v.monitor.macTerms.length, `(10w: the pane on Init, nothing recorded: ${JSON.stringify({ space: v.monitor.space?.id, terms: v.monitor.macTerms })})`);
    w.core.sleep.track = 200;
    await dropOnInit(w, v, all);
    assert(!(v.monitor.macTerms ?? []).includes(T4) && w.core.calls.some(c => c.join(" ") === `track --space mac --terminal ${T4} on`), `(10w: T4 dropped, its answer not come yet: ${JSON.stringify({ terms: v.monitor.macTerms, tracks: w.core.tracks })})`);
    S.run("pane.close", { pane: "p50" });
    await all(); await all(300); await all(300);
    assert(H().dead.has(v), "(10w: the pane closed)");
    assert(offAsked(w) && !w.core.tracks.length, `10w: T4 dropped on Init as Herdr closed its pane, comet-core slow: asked off too, recorded no more (${JSON.stringify({ tracks: w.core.tracks, calls: w.core.calls.filter(c => c[0] === "track").map(c => c.join(" ")) })})`);
    noErrors(w);
  }
  // ((FIX-2Cc) (x) A pane on Init never drawn since Herdr started (its tab not shown), the layout on Init too: comet-core
  // records T9 (from before), which the layout was told when it asked (main.js macAsk: comet.mac lists it). ((FIX-2Cn) Then
  // the mark moved to rift (as RAM moves it with a docked pane on Init: nothing of Init closed), so no view of Init records T9
  // but that pane: the layout's view of Init went with the mark.) Herdr closing the pane, with comet-core slow (200 ms a
  // call): close() settles in its own turn and T9 is asked off within its 250 ms. On c50b7a8d close() asked Init's list and
  // waited for it.)
  if (part("x")) {
    const T9 = "w1:p9";
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), PANE, TERM(3), TERM4], focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    w.core.tracks.push(T9);
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    w.views = [w.root, v];
    const all = draws(w, []);
    await all(10); await all(10); await all(50);
    assert(m.space?.id === MACID && (m.macTerms ?? []).includes(T9) && !Array.isArray(v.monitor.macTerms), `(10x: the layout on Init told of ${T9}, the pane never asked: ${JSON.stringify({ layout: m.macTerms, pane: v.monitor.macTerms })})`);
    S.setShared("comet.mark", { space: RIFT, at: Date.now() });
    await all(); await all(10);
    assert(m.space?.id === RIFT && (w.h.shared.get("comet.mac")?.terms ?? []).includes(T9), `(10x: the mark on rift, the layout with it, comet.mac still lists ${T9}: ${JSON.stringify({ layout: m.space?.id, mac: w.h.shared.get("comet.mac") })})`);
    w.core.sleep.track = 200;
    const t0 = H().clock, asked = [], push = w.core.calls.push.bind(w.core.calls);
    w.core.calls.push = (...a) => { asked.push([H().clock - t0, a[0].join(" ")]); return push(...a); };
    let settled = null;
    S.run("pane.close", { pane: "p50" });
    S.closeCopy(v).then(() => { settled = H().clock - t0; });
    await S.settle();
    for (let t = 0; t < 250; t += 10) { await S.advance(10); await S.settle(); }
    const by = asked.map(([ms, c]) => `${c} @${ms}`);
    assert(settled === 0 && asked.some(([ms, c]) => ms <= 250 && c === `track --space mac --terminal ${T9} off`),
      `10x: a pane on Init never drawn, Herdr closing it, comet-core slow: close() settles in its own turn (${settled === null ? "not within 250 ms" : `${settled} ms in`}) and ${T9}, which the layout was told, is asked off within its 250 ms (${by.join("; ")})`);
    w.core.calls.push = push;
    await all(300); await all(300);
    assert(!w.core.tracks.length, `10x: comet-core records none in Init once it's done (${JSON.stringify({ tracks: w.core.tracks })})`);
    noErrors(w);
  }
  // ((FIX-2Cc) (y) The same pane never drawn, the layout on Init recording T4 itself (its row under Init's Inspector
  // clicked: main.js macTrack, its answer's list in comet.mac with the stamp, macSay): Herdr closing the pane, comet-core
  // slow, close() settled in its own turn. ((FIX-2Cn) T4 is the layout's view's (nav.js layoutTerms): nothing is asked off,
  // and the layout's Init goes on showing T4 recorded, its npm at work; FIX-2Cc asked T4 off within close()'s 250 ms.))
  if (part("y")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), PANE, TERM(3), TERM4], focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    w.views = [w.root, v];
    const all = draws(w, []);
    await all(10); await all(10);
    await initWatched(w, w.root, all, "y");
    assert(!Array.isArray(v.monitor.macTerms), `(10y: the layout recorded T4, the pane never asked: ${JSON.stringify({ mac: w.h.shared.get("comet.mac"), pane: v.monitor.macTerms })})`);
    w.core.sleep.track = 200;
    const t0 = H().clock, asked = [], push = w.core.calls.push.bind(w.core.calls);
    w.core.calls.push = (...a) => { asked.push([H().clock - t0, a[0].join(" ")]); return push(...a); };
    let settled = null;
    S.run("pane.close", { pane: "p50" });
    S.closeCopy(v).then(() => { settled = H().clock - t0; });
    await S.settle();
    for (let t = 0; t < 250; t += 10) { await S.advance(10); await S.settle(); }
    assert(settled === 0 && !asked.some(([, c]) => c === `track --space mac --terminal ${T4} off`),
      `10y: the layout's own T4, a pane on Init never drawn closed by Herdr, comet-core slow: close() settles in its own turn (${settled === null ? "not within 250 ms" : `${settled} ms in`}), T4 not asked off (${asked.map(([ms, c]) => `${c} @${ms}`).join("; ")})`);
    w.core.calls.push = push;
    await all(300); npmDid(w); await all(300); await all(50);
    const npm = m.pic?.procs?.find(p => p.id === NPM);
    assert(JSON.stringify(w.core.tracks) === JSON.stringify([T4]) && (m.macTerms ?? []).includes(T4) && npm && npm.running, `10y: comet-core records T4; the layout's Init goes on showing it recorded, its npm at work (${JSON.stringify({ tracks: w.core.tracks, terms: m.macTerms, npm: npm?.running })})`);
    noErrors(w);
  }
  // ((FIX-2Cc) (z) A lone pane on Init (its space's only tab) and the layout on Init, which recorded T4 itself (its row
  // clicked): the pane's ✕ leaves it standing (closing it would close its space). ((FIX-2Cn) Its stop of Init's terminals
  // (nav.js closePane, macForget) spares those the layout's view records: T4 goes on, the layout's Init showing it recorded,
  // its npm at work; FIX-2Cc stopped T4 there too.) Herdr ends no copy here, so no close() runs after it (macOff).)
  if (part("z")) {
    const solo = { id: "sp-solo", index: 2, name: "solo", named: false, folder: "/x/solo", machine: null, branch: null, active: true, status: null, tabs: [{ id: "tbS", index: 1, name: "1", active: true }] };
    const w = await world({ spaces: [riftSpace({ active: false }), solo], pics: [scene(0, START)], size: [2400, 1100], claim: false,
      panes: [TERM(1), TERM(3), TERM4, { ...PANE, tab: "tbS" }], focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    w.views = [w.root, v];
    const all = draws(w, [v]);
    await all(10); await all(10);
    await initWatched(w, w.root, all, "z");
    assert(v.monitor.space?.id === MACID && v.monitor.nav.lone("p50"), `(10z: the pane on Init, alone in its space's only tab: ${v.monitor.space?.id})`);
    S.call(v, "event", cx => v.monitor.nav.close(cx));
    await all(); await all(300); await all(50);
    assert(!H().dead.has(v) && !v.monitor.space, "(10z: the lone pane stays, showing nothing)");
    const npm = m.pic?.procs?.find(p => p.id === NPM);
    assert(!offAsked(w) && JSON.stringify(w.core.tracks) === JSON.stringify([T4]) && m.space?.id === MACID && (m.macTerms ?? []).includes(T4) && npm && npm.running,
      `10z: a lone pane's ✕ on Init while the layout shows it, its view recording T4: nothing asked off, the layout's Init goes on showing T4 recorded, its npm at work (${JSON.stringify({ tracks: w.core.tracks, terms: m.macTerms, npm: npm?.running })})`);
    noErrors(w);
  }
  // ((FIX-2Ch) (q) The layout's Q on Init, comet-core recording T9, which the layout's list never named and comet.mac doesn't
  // list (another client recorded it after the layout asked): Init's list, asked at the close (nav.js macForget's list
  // round), finds it and asks it off: 200 ms on comet-core records nothing, before any round of Init's (none is marked, the
  // list came). Init marked again lists T9 unlit. (TK-89's: before Init's round took a fresh start, only 10e saw that list.))
  if (part("q")) {
    const T9 = "w1:p9", TERMREC9 = { ...TERMREC4, address: T9, program: { key: "make", name: "make", shell: false, agent: false }, foreground: { pid: 109, argv: ["make"] } };
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), TERM(3), TERM4, { ...TERM4, pane: "p9", terminal: T9, title: "make" }], focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    const all = draws(w, []), m = w.monitor();
    w.views = [w.root];
    w.h.terminals = [TERMREC4, TERMREC9];
    await all(10); await all(10); await all(50);
    assert(m.space?.id === MACID && Array.isArray(m.macTerms) && !m.macTerms.length, `(10q: the layout on Init, its list none: ${JSON.stringify(m.macTerms)})`);
    w.core.tracks.push(T9);
    await all(50);
    assert(!(m.macTerms ?? []).includes(T9) && !(w.h.shared.get("comet.mac")?.terms ?? []).includes(T9), `(10q: neither the layout nor comet.mac knows ${T9}: ${JSON.stringify({ terms: m.macTerms, mac: w.h.shared.get("comet.mac") })})`);
    await w.click("top-close");
    for (let t = 0; t < 200; t += 50) await all(50);
    const f = w.h.shared.get("comet.mac")?.forget;
    assert(!m.space && w.core.calls.some(c => c.join(" ") === `track --space mac --terminal ${T9} off`) && !w.core.tracks.length && !(f && f.done !== true),
      `10q: the layout's Q on Init, ${T9} known to no view: Init's list asked at the close finds it and asks it off; 200 ms on comet-core records nothing, no round marked (${JSON.stringify({ tracks: w.core.tracks, mac: w.h.shared.get("comet.mac") })})`);
    await markInit(all);
    for (let i = 0; i < 8 && !Array.isArray(m.macTerms); i++) await all(250);
    await all(50);
    assert(m.space?.id === MACID && Array.isArray(m.macTerms) && !m.macTerms.length && byIdIn(w.root, `insp-mac:${T9}`) && (m.macList() ?? []).every(r => !r.on),
      `10q: Init marked again lists ${T9} unlit among the running commands (${JSON.stringify({ terms: m.macTerms, rows: (m.macList() ?? []).map(r => [r.terminal, r.on]) })})`);
    noErrors(w);
  }
  // (e) Every copy ended (a quit), then Herdr's next start (a new VM, comet-core still recording T4 in Init: its track.json):
  // the first copy has comet-core stop recording it; Init marked since the start records nothing.
  if (part("e")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), TERM(3), TERM4], focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    const all = draws(w, []);
    w.views = [w.root];
    await all(10); await all(10);
    await initWatched(w, w.root, all, "e");
    await S.closeCopy(w.root);
    const kept = Object.fromEntries(["comet.mark", "comet.open"].map(k => [k, w.h.shared.get(k) ?? null])), tracks = [...w.core.tracks];
    const later = H().clock + 60_000;
    const w2 = await world({ fresh: true, clock: later, start: false, pics: [scene(1, later)], size: [2400, 1100], claim: false, panes: [TERM(1), TERM(3), TERM4], focused: FOCUS, opened: [MACID], shared: kept });
    w2.core.tracks = tracks;
    w2.h.terminals = [TERMREC4];
    await S.advance(5);
    const v2 = w2.open();
    w2.views = [v2];
    const all2 = draws({ root: v2 }, []);
    await all2(10); await all2(10); await all2(50);
    await markInit(all2);
    await initEmpty(w2, v2, all2, "e, a quit and the next start");
    noErrors(w2);
  }
  // (f) The mark moved off Init (another of comet's tabs, the @ list's Enter: nav.js markSpace) with no other view showing
  // it: comet-core stops recording Init, and its terminals with it; Init's tab again: records nothing.
  if (part("f")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), TERM(3), TERM4], focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    const all = draws(w, []), m = w.monitor();
    w.views = [w.root];
    await all(10); await all(10);
    await initWatched(w, w.root, all, "f");
    S.call(w.root, "event", cx => m.nav.markSpace(RIFT, "rift", cx));
    await all(); await all(50); await all(50);
    assert(m.space?.id === RIFT && w.core.calls.some(c => c.join(" ") === "close --space mac"), `(10f: rift marked, Init closed in comet-core: ${m.space?.id})`);
    S.call(w.root, "event", cx => m.nav.markSpace(MACID, "Init", cx));
    await all(); await all(50);
    await initEmpty(w, w.root, all, "f, the mark moved off Init and back");
    noErrors(w);
  }
  // (g) The layout and a docked pane both on Init; the pane's ✕. ((FIX-2Cn; the lead: "the round turns off only those no
  // live or kept view of Init records") The layout's view records T4 too (its list: asked again at comet.mac's stamp), so the
  // pane's end spares it: comet-core goes on recording T4 and the layout's Init draws its npm at work. TRACK-2Cc's one list
  // turned T4 off in every view on Init here.) ((TRACK-2Ce) The same with Herdr closing the pane's tab; and either way Init
  // stays open in comet-core, the layout showing it (a guard for main.js close's letting Init go at a pane's end: only when
  // no other view shows it).)
  for (const how of ["x", "herdr"]) {
    if (!part("g")) continue;
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), PANE, TERM(3), TERM4], focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    w.views = [w.root, v];
    const all = draws(w, [v]);
    await all(10); await all(10);
    await initWatched(w, v, all, "g");
    await all(50); await all(50);
    assert((m.macTerms ?? []).includes(T4), `(10g: the layout's Init knows T4 too: ${JSON.stringify(m.macTerms)})`);
    const what = how === "x" ? "the pane's ✕" : "Herdr closing the pane's tab";
    if (how === "x") S.call(v, "event", cx => v.monitor.nav.close(cx)); else S.run("pane.close", { pane: "p50" });
    await all(); await all(300); await all(50);
    assert(H().dead.has(v), `(10g: ${what}: the pane closed)`);
    assert(!offAsked(w) && JSON.stringify(w.core.tracks) === JSON.stringify([T4]), `10g: ${what} on Init while the layout shows it, its view recording T4: nothing asked off, comet-core records T4 (${JSON.stringify(w.core.tracks)})`);
    assert(!w.core.calls.some(c => c.join(" ") === "close --space mac") && w.core.open.has(MACID), `10g: ${what} on Init while the layout shows it: Init stays open in comet-core (close asked: ${w.core.calls.some(c => c.join(" ") === "close --space mac")})`);
    npmDid(w); await all(50); await all(50);
    const npm = m.pic?.procs?.find(p => p.id === NPM);
    assert(m.space?.id === MACID && (m.macTerms ?? []).includes(T4) && npm && npm.running, `10g: ${what}: the layout's Init goes on showing T4 recorded: T4 listed, its npm at work (${JSON.stringify({ terms: m.macTerms, npm: npm && { running: npm.running, stopped: npm.stopped } })})`);
    noErrors(w);
  }
  // (h) A pane alone in its space's only tab showing Init: its ✕ leaves it standing (closing it would close the space), its
  // copy goes on, so its ✕ (nav.js closePane) is what stops Init's terminals. (Its space in front: a pane off screen opens
  // nothing, F3.)
  if (part("h")) {
    const solo = { id: "sp-solo", index: 2, name: "solo", named: false, folder: "/x/solo", machine: null, branch: null, active: true, status: null, tabs: [{ id: "tbS", index: 1, name: "1", active: true }] };
    const w = await world({ spaces: [riftSpace({ active: false }), solo], pics: [scene(0, START)], size: [900, 800], claim: false, props: { dock: "tok1" },
      panes: [TERM(1), TERM(3), TERM4, { ...PANE, tab: "tbS" }], focused: FOCUS, shared: { "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    S.inPane(w.root, "p50");
    w.views = [w.root];
    const all = draws(w, []), m = w.monitor();
    await all(10); await all(10);
    await initWatched(w, w.root, all, "h");
    S.call(w.root, "event", cx => m.nav.close(cx));
    await all(); await all(300);
    assert(!H().dead.has(w.root) && !m.space, "(10h: the lone pane stays, showing nothing)");
    assert(offAsked(w) && !w.core.tracks.length, `10h: a lone pane's ✕ on Init: comet-core asked to stop recording T4 (f7d438c5: ${JSON.stringify(w.core.tracks)})`);
    noErrors(w);
  }
  // (i) ((TRACK-2Ce, REV-TRACK-2Cb's Medium 1) A docked pane on Init, the layout on rift: the pane picks rift (its @ list's
  // pick, nav.js point; its tab's click, tabPick), so no view shows Init now: comet-core closes Init and stops recording T4
  // (main.js follow); Init picked again in the pane: records nothing, its drop outline. Fails on f84fd533 (no off asked).
  for (const how of ["point", "tab"]) {
    if (!part("i")) continue;
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), PANE, TERM(3), TERM4], focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, v];
    const all = draws(w, [v]);
    await all(10); await all(10);
    await initWatched(w, v, all, `i (${how})`);
    if (how === "point") S.call(v, "event", cx => v.monitor.nav.point(RIFT, "rift", cx));
    else S.call(v, "event", cx => v.monitor.tabPick(RIFT, cx));
    await all(); await all(300); await all(50);
    assert(v.monitor.space?.id === RIFT && w.core.calls.some(c => c.join(" ") === "close --space mac"), `(10i ${how}: the pane shows rift, Init closed in comet-core: ${v.monitor.space?.id})`);
    assert(offAsked(w) && !w.core.tracks.length, `10i: a pane on Init ${how === "point" ? "picked onto rift (its @ list)" : "moved to rift's tab"}, no other view on Init: comet-core asked to stop recording T4 (f84fd533: ${JSON.stringify(w.core.tracks)}, off asked: ${offAsked(w)})`);
    S.call(v, "event", cx => v.monitor.nav.point(MACID, "Init", cx));
    await initEmpty(w, v, all, `i (${how}), the pane picked onto rift and back onto Init`);
    noErrors(w);
  }
  // (Guards: the layout on Init too, the pane on Init picked onto rift: Init still shown, T4 stays recorded (as the mark
  // moved off Init with another view on it, markSpace); a pane on rift picked onto Init while the layout's Init records T4:
  // T4 stays (rift let go, not Init).)
  for (const how of ["kept", "other"]) {
    if (!part("i")) continue;
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), PANE, TERM(3), TERM4], focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: how === "kept" ? MACID : RIFT, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, v];
    const all = draws(w, [v]);
    await all(10); await all(10);
    await initWatched(w, how === "kept" ? v : w.root, all, `i (${how})`);
    S.call(v, "event", cx => v.monitor.nav.point(how === "kept" ? RIFT : MACID, how === "kept" ? "rift" : "Init", cx));
    await all(); await all(300); await all(50);
    assert(!offAsked(w) && w.core.tracks.includes(T4), `10i: ${how === "kept" ? "the pane on Init picked onto rift while the layout shows Init" : "a pane on rift picked onto Init while the layout's Init records T4"}: T4 stays recorded (${JSON.stringify(w.core.tracks)}, off asked: ${offAsked(w)})`);
    noErrors(w);
  }
  pass("10: closing Init forgets the terminals it records: the layout's Q, Init's tab ✕, a pane's ✕ on Init, Herdr closing that pane's tab, a quit and the next start, the mark moved off Init with no other view on it, a pane on Init picked onto another space with no other view on it: each has comet-core stop recording the terminal dropped on it, and Init opened again records nothing (its drop outline); a pane's ✕ while the layout shows Init too: the layout's Init shows it stopped");
}

// ---- 11. ((TRACK-2Cc, REV-TRACK-2C's Medium 2) untracking never empties the files Inspector -----------------------------------
// (Untracking aims every cable again, so every files row waits for its light; TRACK-2C's lens check dropped the rows drawn
// under the target then, and the Inspector said "0 live files" for about 0.3 s beside a full tree.) No alert anywhere, T3's rg
// and T1's ssh busy, T3 tracked a while; the chip's ✕: at every frame for 1.3 s the files Inspector lists the target's rows at
// least (src/shared.rs, src/t3.rs) and never says 0 live files. The same with a search for rg cleared (a guard: it showed no
// gap before either). Fails on f7d438c5 (tracked).
if (on(11)) {
  const quiet = (s, T, o) => { const p = scene(s, T, o); p.alerts = []; p.unseen = 0; p.outside = [];
    p.procs = p.procs.map(x => x.id === SSH ? { ...x, at: "src/t1.rs", files: x.files.filter(f => f[0] !== KEY), places: x.places.filter(f => f[0] !== KEY) } : x); return p; };
  for (const how of ["track", "search"]) {
    if (!part(how === "track" ? "t" : "s")) continue;
    const { w, all, m } = await open("layout");
    const frames = async (ms, look) => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(quiet(w.seq, H().clock, { rg: true })); } await all(50); look?.(t); } };
    await frames(1500);
    if (how === "track") await dropOnButton(all); else await searchFor(w, all, "rg");
    await frames(1500);
    const ids0 = new Set(idsIn(w.root));
    assert(ids0.has("files-row:src/shared.rs") && ids0.has("files-row:src/t3.rs") && !ids0.has("files-row:src/t1.rs"), `(11 ${how}: narrowed, the files Inspector lists rg's two rows alone: ${[...ids0].filter(x => x.startsWith("files-row:"))})`);
    if (how === "track") await w.click("top-track-x"); else { await w.click("top-find"); for (let i = 0; i < 3; i++) await w.key("backspace"); await w.key("escape"); }
    const bad = [];
    await frames(1300, t => {
      const ids = new Set(idsIn(w.root)), head = text(w.byId("files-head")), n = num(head);
      if (!ids.has("files-row:src/shared.rs") || !ids.has("files-row:src/t3.rs") || n === 0) bad.push(`${t} ms: [${[...ids].filter(x => x.startsWith("files-row:")).map(x => x.slice(10)).join(" ")}] "${head.slice(0, 20)}"`);
    });
    assert(!bad.length, `11 ${how === "track" ? "untracked (the chip's ✕)" : "the search cleared"}: every frame's files Inspector lists the target's rows at least and never says 0 live files (f7d438c5: ${bad.slice(0, 3).join("; ")})`);
    const ids1 = new Set(idsIn(w.root));
    assert(ids1.has("files-row:src/t1.rs"), `11 ${how}: T1's rows back once their lights come (${[...ids1].filter(x => x.startsWith("files-row:"))})`);
    noErrors(w);
  }
  pass("11: untracking (or clearing a search) never empties the files Inspector: at every frame the target's rows stay listed and the Inspector never says 0 live files while the other rows wait for their lights");
}

// ---- 12. ((TRACK-2Cc, REV-TRACK-2C's Medium 3) a picked file's card in a narrowed view names the target's touches alone -----
// (A file row's click picks row:<key>, and its card was built from the whole picture's entry: tracking T3, src/shared.rs's
// card named ssh and its write.) T3 tracked in the layout, T3's rg reading src/shared.rs, which T1's ssh writes: picked by its
// files Inspector row's click and by its tree row: the card names rg's read alone (one who row, rg's; no ssh, no write).
// Untracked: ssh's write in it again (a guard). Fails on f7d438c5.
if (on(12)) {
  const { w, all, m } = await open("layout");
  await busy(w, all, 600, { rg: true });
  await dropOnButton(all);
  await busy(w, all, 2000, { rg: true });
  const pick = async how => {
    if (how === "files") await w.click("files-row:src/shared.rs");
    else { const k = m.L?.rowOf?.get("src/shared.rs"); assert(k !== undefined, "(12: src/shared.rs has a tree row)"); S.call(w.root, "event", cx => m.select(`row:${k}`, cx)); }
    await all(); await all(10);
    return { card: text(w.byId("comet-inspector")), who: w.ids(x => x.startsWith("insp-who:")) };
  };
  for (const how of ["files", "tree"]) {
    const { card, who } = await pick(how);
    assert(String(m.sel ?? "").startsWith("row:") && !card.includes("ssh") && !card.includes("written") && JSON.stringify(who) === JSON.stringify([`insp-who:${RG}`]),
      `12 ${how === "files" ? "its files Inspector row clicked" : "its tree row picked"}, T3 tracked: src/shared.rs's card names rg's read alone (f7d438c5: ${JSON.stringify({ who, card: card.slice(0, 160) })})`);
    S.call(w.root, "event", cx => m.select(null, cx)); await all(); await all(10);
  }
  await w.click("top-track-x");
  await busy(w, all, 300, { rg: true });
  const { card, who } = await pick("files");
  assert(card.includes("ssh") && card.includes("written") && who.includes(`insp-who:${SSH}`) && who.includes(`insp-who:${RG}`), `(12: untracked, the card names ssh's write and rg's read: ${JSON.stringify({ who, card: card.slice(0, 160) })})`);
  noErrors(w);
  pass("12: a picked file's card in a narrowed view names the target's touches alone (its files Inspector row clicked, its tree row picked); untracked, every process's again");
}

// ---- 13. ((TRACK-2Cc, REV-TRACK-2C's Lows 4 and 5) a narrowed view's words name its target alone, and say what it shows -------
// T3 tracked in the layout: (a) the pointer on src/, a folder both T3's rg and T1's ssh listed: its words name rg's listing
// alone; (b) on a History file both an ended ssh of T1's and an ended rg of T3's touched: its words name rg alone; (c) on the
// process Inspector's list: "the comets of &3 sleep 10", not "every comet in this space", and with a search too "... the
// search matches"; a search alone "the comets the search matches"; (d) on the track chip: no "(dim)" (tree mode draws no
// process a target came from). Untracked, (a) and (b) name ssh again and (c) says every comet (guards). Fails on f7d438c5.
// ((TRACK-2Cf, REV-TRACK-2Cb's Nit 7) (e) On the History lists: whose History they hold (T3's, the search's), as (c);
// untracked, every process's (a guard). (e) fails on deeb18ba.)
if (on(13)) {
  const SRC = T => [[SSH, "read", 1, T - 30, { read: T - 30 }], [RG, "read", 1, T - 45, { read: T - 45 }]];
  const fold = (seq, T) => { const p = scene(seq, T, { rg: true }); p.files = p.files.map(e => e.path === "src" ? { path: "src", folder: true, score: 1, did: "read", last: T - 30, who: SRC(T) } : e); return p; };
  const { w, all, m } = await open("layout", { history: 1800 });
  const go = async ms => { for (let t = 0; t < ms; t += 250) { w.seq = (w.seq ?? 0) + 1; w.core.push(fold(w.seq, H().clock)); await all(250); } };
  // (History: an ended ssh of T1's wrote src/hist.rs, an ended rg of T3's read it, two minutes ago.)
  const at = H().clock, t0 = at - 120_000, S7 = "1@7/ssh", R7 = "3@7/rg";
  const hprocs = [proc(S7, "ssh", { terminal: T1, running: false, started: t0 - 1000, ended: t0 + 500, at: "src/hist.rs", files: [["src/hist.rs", 1, t0]] }),
    proc(R7, "rg", { terminal: T3, running: false, started: t0 - 900, ended: t0 + 600, at: "src/hist.rs", files: [["src/hist.rs", 1, t0 + 100]] })];
  m.histView().take(RIFT, { ...scene(1, at), procs: hprocs, files: [entry("src/hist.rs", [[S7, "write", 1, t0, { write: t0 }], [R7, "read", 1, t0 + 100, { read: t0 + 100 }]])], outside: [], alerts: [], unseen: 0 }, at,
    { keep: 1800, life: 10, alive: () => false });
  await go(600);
  const hint = async id => { assert(w.byId(id), `(13: ${id} drawn: ${w.ids(x => x.startsWith(id.split(":")[0])).slice(0, 6)})`); await w.hover(id); const t = text(w.byId("hint-text")); await w.hover(id, false); return t; };
  // (The pointer on a folder's tree row (DIR, src/ unless said): the list's own hit test, as GPUI sends the pointer to it.)
  const srcHint = async (dir = "src") => {
    const k = m.L?.rowOf?.get(dir), b = k === undefined ? null : showRow(m, k);
    assert(b, `(13: ${dir}/ has a tree row)`);
    const p = { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 };
    assert.equal(m.list.hit(p)?.el, `row:${k}`, `(13: ${dir}/ under the pointer)`);
    await w.pointAt(p); const t = text(w.byId("hint-text")); await w.leaveCanvas(); return t;
  };
  const before = { src: await srcHint(), hist: await hint("files-hist:src/hist.rs"), list: await hint("insp-list") };
  // ((TRACK-2Cf) The History lists' words, whole space: every process's.)
  const lists = async () => ({ procs: await hint("insp-hist"), files: await hint("files-hist") });
  const histAll = await lists();
  assert(histAll.procs.startsWith("History: the processes that ended in the last ") && histAll.files.startsWith("History: the files whose rows ran out in the last "), `(13e: untracked, the History lists speak of every process: ${JSON.stringify(histAll)})`);
  assert(before.src.includes("ssh") && before.hist.includes("ssh") && before.list.includes("every comet in this space"), `(13: untracked, the words name ssh: ${JSON.stringify(before)})`);
  await dropOnButton(all);
  await go(600);
  const src = await srcHint(), hist = await hint("files-hist:src/hist.rs"), list = await hint("insp-list"), chip = await hint("top-track");
  assert(src.includes("rg") && !src.includes("ssh"), `13a: T3 tracked, the pointer on src/ (rg and ssh listed it): its words name rg's listing alone (f7d438c5: ${src})`);
  assert(hist.includes("rg") && !hist.includes("ssh"), `13b: on a History file an ended ssh of T1's and an ended rg of T3's touched: its words name rg alone (f7d438c5: ${hist})`);
  assert(list.startsWith("Comets: the comets of &3 sleep 10 (") && !list.includes("every comet in this space"), `13c: the process Inspector's list says it holds T3's comets (f7d438c5: ${list})`);
  assert(chip.startsWith("Tracking &3 sleep 10: comet shows only what runs in that terminal") && !chip.includes("dim"), `13d: the track chip's words promise no dim parents (f7d438c5: ${chip})`);
  const histT3 = await lists();
  assert(histT3.procs.startsWith("History: the processes of &3 sleep 10 that ended in the last ") && histT3.files.startsWith("History: the files the processes of &3 sleep 10 touched whose rows ran out in the last "),
    `13e: T3 tracked, the History lists say they hold T3's (deeb18ba: ${JSON.stringify(histT3)})`);
  await searchFor(w, all, "rg");
  const both = await hint("insp-list");
  assert(both.startsWith("Comets: the comets of &3 sleep 10 the search matches ("), `13c: tracked and searched: the comets of &3 sleep 10 the search matches (${both})`);
  const histBoth = await lists();
  assert(histBoth.procs.startsWith("History: the processes of &3 sleep 10 the search matches that ended ") && histBoth.files.startsWith("History: the files the processes of &3 sleep 10 the search matches touched whose rows "),
    `13e: tracked and searched, the History lists say so (${JSON.stringify(histBoth)})`);
  await w.click("top-track-x"); await go(300);
  const found = await hint("insp-list");
  assert(found.startsWith("Comets: the comets the search matches ("), `13c: a search alone: the comets the search matches (${found})`);
  const histFind = await lists();
  assert(histFind.procs.startsWith("History: the processes the search matches that ended in the last ") && histFind.files.startsWith("History: the files the processes the search matches touched whose rows ran out "),
    `13e: a search alone, the History lists say they hold the search's (${JSON.stringify(histFind)})`);
  await w.click("top-find"); for (let i = 0; i < 3; i++) await w.key("backspace"); await w.key("escape");
  await go(300);
  const after = { src: await srcHint(), hist: await hint("files-hist:src/hist.rs"), list: await hint("insp-list") };
  assert(after.src.includes("ssh") && after.hist.includes("ssh") && after.list.includes("every comet in this space"), `(13: untracked and the search cleared, the words name ssh again: ${JSON.stringify(after)})`);
  assert(JSON.stringify(await lists()) === JSON.stringify(histAll), "(13e: untracked and the search cleared, the History lists speak of every process again)");
  noErrors(w);
  pass("13: a narrowed view's words name its target alone (a folder both terminals listed, a History file both touched) and say what the list holds (the tracked terminal's comets, the search's); the track chip promises no dim parents; untracked, the whole space's again");
}

// ---- 14. ((TRACK-2Cc, REV-TRACK-2C's Lows 7 and 9) Q forgets at once; a switch that forgets is a whole close -------------------
// (a) The layout tracks T3 and searches rg, a docked pane shows rift too; comet-core slow to close (600 ms): Q, then ← RAM
// 120 ms on (the layout's copy ends before comet-core answers: the lead's "forget at once on the ask, then close in the
// engine"): back in comet, no space, nothing tracked, no search, the pane emptied, comet-core asked to stop recording rift.
// Fails on f7d438c5 (the next layout showed rift, tracked T3 and searched rg). (b) SWITCH_KEEPS false (nav.js keepSwitch,
// test-only): ← RAM forgets the mark and the track and asks comet-core to stop recording rift; on Init, it also stops the
// terminal Init records. Fails on f7d438c5 with SWITCH_KEEPS false (track2cc's scratch copy: no close asked).
// ((TRACK-2Cf, REV-TRACK-2Cb's Low 3) And comet.open: (a) no longer lists rift once comet-core has closed it, though the copy
// had gone before its answer (the fake runs a closed copy's command to its end, as Herdr does), the next copy asking
// comet-core's own list once; (b) written from the close's answer; (t) comet-core too slow for close()'s 240 ms: rift kept,
// marked, the next copy asking. (a) and (b) fail on ea6bf550.) ((TRACK-2Ch, REV-TRACK-2Cc's Nit) (p) rift watched all the
// time, a docked pane on Init beside the layout, comet-core slow to close (600 ms): Q, then ← RAM 120 ms on: comet.open
// still lists rift, watched all the time, as comet-core's answer would (a close leaves such a space recorded), and the
// pane on Init still draws rift's tab. Fails on feae5edd (comet.open lists Init alone, the pane's tab for rift gone).)
if (on(14)) {
  if (part("a")) {
    const { w, m } = await open("layout", { shared: { "comet.panes": PANE_REC }, panes: [TERM(1), PANE, TERM(3)] });
    const p = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, p];
    const all = draws(w, [p]);
    await all(10); await all(10);
    await busy(w, all, 300, { rg: true });
    await dropOnButton(all);
    S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("rg", cx); m.filters.typeKey({ key: "escape" }, cx); });
    await all(); await all(10);
    assert(m.tracked()?.terminal === T3 && m.filters.good === "rg" && p.monitor.space?.id === RIFT, "(14a: the layout tracks T3 and searches rg; the pane shows rift)");
    w.core.sleep.close = 600;
    await w.click("top-close");
    await S.advance(120); await all();
    await w.click("top-back");
    await S.closeCopy(w.root);
    await S.advance(1000); await S.settle();
    const kept = { mark: w.h.shared.get("comet.mark") ?? null, track: w.h.shared.get("comet.track") ?? null, find: w.h.shared.get(`comet.place.${RIFT}`)?.find ?? null, point: w.h.shared.get("comet.panes")?.tok1?.point ?? null };
    assert(!kept.mark && !kept.track && !kept.find && !kept.point, `14a: Q, then ← RAM before comet-core answered: the mark, the track, the search and the pane's pick forgotten (f7d438c5: ${JSON.stringify(kept)})`);
    assert(w.core.calls.some(c => c.join(" ") === `close --space ${RIFT}`), "14a: comet-core asked to stop recording rift");
    // ((TRACK-2Cf, REV-TRACK-2Cb's Low 3) comet-core closed rift (the fake runs a closed copy's command to its end, as Herdr
    // does, dropping only its answer), and comet.open no longer lists it, so RAM's icon says nothing is recorded.)
    const listed = () => (w.h.shared.get("comet.open")?.spaces ?? []).map(s => s.id);
    assert(!w.core.open.has(RIFT) && !listed().includes(RIFT), `14a: Q, then ← RAM before comet-core answered: comet-core closed rift, and comet.open no longer lists it (ea6bf550: ${JSON.stringify({ open: [...w.core.open.keys()], listed: listed() })})`);
    const v = S.open(w.mod.main.default, {});
    w.views = [v, p];
    const all2 = draws({ root: v }, [p]);
    await all2(10); await all2(10);
    assert(!v.monitor.space && !v.monitor.tracked() && !v.monitor.filters.good && !p.monitor.space, `14a: back in comet: no space, nothing tracked, no search; the pane shows nothing (${JSON.stringify({ space: v.monitor.space?.id, pane: p.monitor.space?.id })})`);
    // (The next copy asks comet-core's own list once, in case it refused the close: comet.open as comet-core has it.)
    assert(w.core.calls.filter(c => c.join(" ") === "open").length === 1 && w.h.shared.get("comet.open")?.ask !== true && !listed().includes(RIFT),
      `14a: the next copy asked comet-core which spaces it records, once (${JSON.stringify({ asks: w.core.calls.filter(c => c.join(" ") === "open").length, open: w.h.shared.get("comet.open") })})`);
    noErrors(w);
  }
  if (part("b")) {
    const { w, all, m } = await open("layout");
    w.mod.main.keepSwitch?.(false);
    await busy(w, all, 300, { rg: true });
    await dropOnButton(all);
    w.core.calls.length = 0;
    await w.click("top-back");
    await S.closeCopy(w.root);
    await S.advance(500); await S.settle();
    const left = { mark: w.h.shared.get("comet.mark") ?? null, track: w.h.shared.get("comet.track") ?? null, closed: w.core.calls.some(c => c.join(" ") === `close --space ${RIFT}`) };
    assert(!left.mark && !left.track && left.closed, `14b: SWITCH_KEEPS false, ← RAM: the mark and the track forgotten and comet-core asked to stop recording rift (f7d438c5: ${JSON.stringify(left)})`);
    // ((TRACK-2Cf, REV-TRACK-2Cb's Low 3) comet.open from that close's answer: rift no longer listed.)
    const listed = (w.h.shared.get("comet.open")?.spaces ?? []).map(s => s.id);
    assert(!w.core.open.has(RIFT) && !listed.includes(RIFT), `14b: SWITCH_KEEPS false, ← RAM: comet.open no longer lists rift (ea6bf550: ${JSON.stringify(listed)})`);
    noErrors(w);
    // (Init the same way: its terminal stopped too.)
    const w2 = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), TERM(3), TERM4], focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    w2.mod.main.keepSwitch?.(false);
    const all2 = draws(w2, []);
    w2.views = [w2.root];
    await all2(10); await all2(10);
    await initWatched(w2, w2.root, all2, "14b");
    await w2.click("top-back");
    await S.closeCopy(w2.root);
    await S.advance(500); await S.settle();
    assert(!w2.core.tracks.length && w2.core.calls.some(c => c.join(" ") === `track --space mac --terminal ${T4} off`) && w2.core.calls.some(c => c.join(" ") === "close --space mac"),
      `14b: SWITCH_KEEPS false, ← RAM from Init: comet-core stops recording T4 and Init (${JSON.stringify(w2.core.tracks)})`);
    noErrors(w2);
  }
  // (t) ((TRACK-2Cf, REV-TRACK-2Cb's Low 3) SWITCH_KEEPS false and comet-core too slow for close()'s 240 ms (600 ms; (FIX-2Cc) coreEnd's 30 s now, so 40 s): Herdr
  // stops the close, so comet.open keeps rift, marked for the next copy, which asks comet-core's own list once.)
  // ((MERGE-2M2j, joining MEM-2C3c's close(): its close sent unread, coreEnd) close() can't know the close was stopped: rift
  // dropped from comet.open as the close went (Nav openWithout), marked; the next copy's one ask lists it again, as
  // comet-core still records it.)
  if (part("t")) {
    const { w, all } = await open("layout");
    w.mod.main.keepSwitch?.(false);
    await busy(w, all, 300, { rg: true });
    // ((FIX-2Cc, REV-MEM-2C3's Nit) coreEnd's limit is core's 30 s now, so a close is stopped only past it: comet-core 40 s
    // from saying its line.)
    w.core.sleep.close = 40_000;
    await w.click("top-back");
    const q = S.closeCopy(w.root);
    await S.advance(300); await q; await S.advance(500); await S.settle();
    const was = w.h.shared.get("comet.open");
    assert(w.core.open.has(RIFT) && was?.ask === true && !(was.spaces ?? []).some(s => s.id === RIFT), `14t: SWITCH_KEEPS false, comet-core too slow: the close stopped, comet.open without rift (its close sent unread), marked to be asked (${JSON.stringify(was)})`);
    w.core.sleep.close = 0;
    const v = S.open(w.mod.main.default, {});
    w.views = [v];
    const all2 = draws({ root: v }, []);
    await all2(10); await all2(10);
    assert(w.core.calls.filter(c => c.join(" ") === "open").length === 1 && w.h.shared.get("comet.open")?.ask !== true && (w.h.shared.get("comet.open")?.spaces ?? []).some(s => s.id === RIFT), `14t: the next copy asked comet-core which spaces it records, once, and comet.open lists rift again (${JSON.stringify(w.h.shared.get("comet.open"))})`);
    noErrors(w);
  }
  // ((FIX-2Cc, REV-MERGE-2M2j's Nit 4) (o) The same with a docked pane living on, showing beta: its loop check asks
  // comet-core's own list once, OPEN_ASK_MS after comet.open's mark (nav.js askOpenLive), so comet.open lists rift again
  // (comet-core still records it, its close stopped at its 240 ms) without waiting for the next copy. On c50b7a8d rift
  // stayed out of comet.open, marked, until a copy started.)
  if (part("o")) {
    const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
    const w = await world({ spaces: [riftSpace(), BETA], pics: [scene(0, START)], size: [1800, 1100], claim: false, panes: [TERM(1), PANE, TERM(3)], focused: FOCUS, opened: [RIFT, BETA.id],
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: BETA.id, at: 1 } } } });
    w.core.bySpace = { [BETA.id]: [] };
    const p = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, p];
    const all = draws(w, [p]);
    await all(10); await all(10); await all(50);
    assert(w.monitor().space?.id === RIFT && p.monitor.space?.id === BETA.id, `(14o: the layout on rift, the pane on beta: ${w.monitor().space?.id}, ${p.monitor.space?.id})`);
    w.mod.main.keepSwitch?.(false);
    // ((FIX-2Cc) Past coreEnd's 30 s, as 14t.)
    w.core.sleep.close = 40_000;
    const opens = () => w.core.calls.filter(c => c.join(" ") === "open").length, n0 = opens();
    await w.click("top-back");
    const q = S.closeCopy(w.root);
    await S.advance(300); await q; await S.settle();
    const listed = () => (w.h.shared.get("comet.open")?.spaces ?? []).map(s => s.id);
    assert(w.core.open.has(RIFT) && w.h.shared.get("comet.open")?.ask === true && !listed().includes(RIFT), `(14o: SWITCH_KEEPS false, comet-core too slow: rift still recorded, comet.open without it, marked: ${JSON.stringify(w.h.shared.get("comet.open"))})`);
    w.core.sleep.close = 0;
    for (let i = 0; i < 25; i++) { await S.advance(100); if (!H().dead.has(p)) S.draw(p); await S.settle(); }
    assert(listed().includes(RIFT) && w.h.shared.get("comet.open")?.ask !== true && opens() - n0 === 1,
      `14o: the pane living on asked comet-core which spaces it records, once, within 2.5 s: comet.open lists rift again, unmarked (${JSON.stringify({ asks: opens() - n0, open: w.h.shared.get("comet.open") })})`);
    noErrors(w);
  }
  // ((FIX-2Ch, REV-FIX-2Cc's Nit 4, its reverts M1 and M2) Two more of 14o's, the same copies. (o2) comet-core's close takes
  // 300 ms, and ← RAM comes 100 ms before the pane's next loop check: the pane asks comet-core's list OPEN_ASK_MS after the
  // mark, not at that check, so the close has landed and comet.open doesn't list rift, which comet-core no longer records
  // (asked at once, it listed rift, which comet-core stopped recording 200 ms later). (o3) comet-core too slow for the close
  // (as 14o), the pane's ask answered 300 ms after comet-core made it, and meanwhile a newer write of comet.open (RAM's poll
  // after a space marked: gamma, which comet-core now records): the older answer isn't written over it, and the pane draws
  // gamma's tab.)
  for (const o of ["o2", "o3"]) {
    if (!part(o)) continue;
    const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
    const GAMMA = { id: "sp3", index: 3, name: "gamma", named: true, folder: "/Users/owner/work/gamma", machine: null, branch: null, active: false, status: null, tabs: [{ id: "td1", index: 1, name: "1", active: true }] };
    const w = await world({ spaces: [riftSpace(), BETA, GAMMA], pics: [scene(0, START)], size: [1800, 1100], claim: false, panes: [TERM(1), PANE, TERM(3)], focused: FOCUS, opened: [RIFT, BETA.id],
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: BETA.id, at: 1 } } } });
    w.core.bySpace = { [BETA.id]: [] };
    const p = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, p];
    const all = draws(w, [p]);
    await all(10); await all(10); await all(50);
    assert(w.monitor().space?.id === RIFT && p.monitor.space?.id === BETA.id, `(14${o}: the layout on rift, the pane on beta: ${w.monitor().space?.id}, ${p.monitor.space?.id})`);
    w.mod.main.keepSwitch?.(false);
    // (The pane's loop checks, when they run.)
    const checks = [], was = p.monitor.loopCheck.bind(p.monitor);
    p.monitor.loopCheck = cx => { checks.push(H().clock); return was(cx); };
    for (let i = 0; i < 12 && !checks.length; i++) await all(100);
    assert(checks.length, `(14${o}: the pane's loop checks run)`);
    const listed = () => (w.h.shared.get("comet.open")?.spaces ?? []).map(s => s.id);
    const opens = () => w.core.calls.filter(c => c.join(" ") === "open").length;
    if (o === "o2") {
      w.core.sleep.close = 300;
      // (← RAM 100 ms before the pane's next check.)
      const next = checks.at(-1) + 1000;
      while (H().clock < next - 100) { await S.advance(Math.min(50, next - 100 - H().clock)); if (!H().dead.has(p)) S.draw(p); await S.settle(); }
      const n0 = opens(), at0 = H().clock, asks = [], push = w.core.calls.push.bind(w.core.calls);
      w.core.calls.push = (...a) => { if (a[0].join(" ") === "open") asks.push(H().clock - at0); return push(...a); };
      await w.click("top-back");
      const q = S.closeCopy(w.root);
      await S.settle(); await q; await S.settle();
      for (let i = 0; i < 25; i++) { await S.advance(100); if (!H().dead.has(p)) S.draw(p); await S.settle(); }
      w.core.calls.push = push;
      assert(!w.core.open.has(RIFT) && !listed().includes(RIFT) && w.h.shared.get("comet.open")?.ask !== true && opens() - n0 === 1 && asks[0] >= 1000,
        `14o2: comet-core's close landing 300 ms on, ← RAM 100 ms before the pane's loop check: the pane asked comet-core's list once, OPEN_ASK_MS after the mark, so comet.open lists no rift, unmarked (${JSON.stringify({ recorded: w.core.open.has(RIFT), asks, open: w.h.shared.get("comet.open") })})`);
    } else {
      w.core.sleep.close = 40_000;
      // (The pane's ask of comet-core's list answered 300 ms after comet-core made it.)
      const ex = w.core.exec.bind(w.core);
      w.core.exec = (args, opts, rec) => args.join(" ") === "open" ? (a => new Promise(r => H().timers.push({ at: H().clock + 300, sleep: true, view: null, copy: null, fn: () => r(a) })))(ex(args, opts, rec)) : ex(args, opts, rec);
      await w.click("top-back");
      const q = S.closeCopy(w.root);
      await S.advance(300); await q; await S.settle();
      w.core.sleep.close = 0;
      let wrote = false;
      for (let i = 0; i < 25; i++) {
        await S.advance(100);
        // (Once the pane's ask is on its way: gamma marked elsewhere, comet-core records it, RAM's poll writes comet.open.)
        if (!wrote && opens() >= 1 && w.core.calls.filter(c => c.join(" ") === "open").length) {
          wrote = true;
          w.core.open.set(GAMMA.id, H().clock);
          S.setShared("comet.open", { at: Date.now(), spaces: [{ id: RIFT, name: "rift" }, { id: BETA.id, name: "beta" }, { id: GAMMA.id, name: "gamma" }] });
        }
        if (!H().dead.has(p)) S.draw(p);
        await S.settle();
      }
      w.core.exec = ex;
      const tabs = S.tree(p).all.map(n => S.idOf(n)).filter(x => typeof x === "string" && x.startsWith("top-tab:"));
      assert(wrote && listed().includes(GAMMA.id) && tabs.includes(`top-tab:${GAMMA.id}`),
        `14o3: comet.open written anew (gamma) while the pane's older ask was on its way: the older answer isn't written over it, and the pane draws gamma's tab (${JSON.stringify({ wrote, open: w.h.shared.get("comet.open"), tabs })})`);
    }
    noErrors(w);
  }
  if (part("p")) {
    const w = await world({ pics: [scene(0, START, { scp: true })], size: [1800, 1100], claim: false, always: [RIFT], panes: [TERM(1), PANE, TERM(3)], focused: FOCUS,
      shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, v];
    const all = draws(w, [v]);
    await all(10); await all(10); await all(300);
    const listed = () => (w.h.shared.get("comet.open")?.spaces ?? []).map(s => `${s.id}${s.always === true ? "*" : ""}`), tabs = () => idsIn(v).filter(x => x.startsWith("top-tab:"));
    assert(w.monitor().space?.id === RIFT && v.monitor.space?.id === MACID && listed().includes(`${RIFT}*`) && tabs().includes(`top-tab:${RIFT}`),
      `(14p: the layout on rift, watched all the time; the pane on Init draws rift's tab: ${JSON.stringify({ listed: listed(), tabs: tabs() })})`);
    w.core.sleep.close = 600;
    await w.click("top-close");
    await S.advance(120); await all();
    await w.click("top-back"); await S.closeCopy(w.root);
    w.views = [v];
    const all2 = draws({ root: v }, []);
    await all2(10); await all2(10);
    assert(listed().includes(`${RIFT}*`) && tabs().includes(`top-tab:${RIFT}`),
      `14p: Q on rift watched all the time, then ← RAM before comet-core answered: comet.open still lists rift, and the pane on Init still draws its tab (feae5edd: ${JSON.stringify({ listed: listed(), tabs: tabs() })})`);
    await S.advance(1000); await all2(10);
    assert(w.core.always.has(RIFT) && listed().includes(`${RIFT}*`) && tabs().includes(`top-tab:${RIFT}`), `14p: comet-core's answer in, rift still listed and its tab drawn (${JSON.stringify({ listed: listed(), tabs: tabs() })})`);
    noErrors(w);
  }
  pass("14: Q then ← RAM before comet-core answered forgets the mark, the track, the search and the pane's pick at once, comet-core still asked to close, and comet.open no longer lists the space (the next copy asks comet-core's own list); with SWITCH_KEEPS false a switch is a whole close: comet-core asked to stop recording the space, comet.open from its answer (asked again by the next copy when it's too slow), and on Init the terminal it records");
}

// ---- 15. ((TRACK-2Cf; the lead's call on TRACK-2Cc's choice 1) an Init watched all the time is spared at a close ----------
// (The lead, Dec 16: an Init set to be watched all the time (comet's pin, "…" › Watched all the time: the lead's
// correction, TRACK-2Ch) is spared at a close, as every other
// space watched all the time already is: its terminals keep recording, a fresh start spares it too; his explicit setting
// wins; where a close spares it, its words say so (nav.js MAC_KEPT).) Init watched all the time (the fake's always list),
// T4 recorded and its npm at work, then: (a) the layout's Q, its ✕'s words first; (c) a docked pane's ✕ (the layout on rift),
// its ✕'s words first, comet.open as RAM writes it (id and name alone: the pane's picture says Init is watched all the
// time); (d) Herdr closing that pane's tab; (e) a quit and the next start, comet.open as RAM writes it (comet-core asked);
// (f) the mark moved off Init; (s) ← RAM with SWITCH_KEEPS false; (h) a lone pane's ✕ (it stays, and says so); (b) Init's
// tab in the layout on rift has no ✕ while a pane shows Init, and its tab's close (nav.js stopSpace) spares it too. Each:
// no off asked and comet-core still records T4; Init shown again (or still) records T4, its npm at work. Each fails on
// 9b3804a4 but (f) and (b)'s missing ✕ (guards: as it was). ((TRACK-2Ch, REV-TRACK-2Cc's Medium) The words name the one
// thing that stops it, comet's pin by its menu path (RAM's Settings › Monitor has no Init row), and (a) that route is real:
// the "…" menu of the view on Init holds "Watched all the time", on; its click asks comet-core to stop, and the next Q
// stops T4. (b) a tab's close with no ✕ on Init says so too. The words fail on feae5edd.)
const KEPT = "Init is watched all the time: it goes on recording the terminals dropped on it (\u2026 \u203a Watched all the time on Init stops that)";
const asRam = w => { const o = w.h.shared.get("comet.open"); return { at: Date.now(), spaces: (o?.spaces ?? []).map(s => ({ id: s.id, name: s.name })) }; };
// View V on Init again (or still): T4 recorded, by comet-core and the view, its npm at work (NPM: a fresh engine has none).
async function initKept(w, v, all, what, npm = true) {
  for (let i = 0; i < 8 && !(Array.isArray(v.monitor.macTerms) && v.monitor.macTerms.length); i++) await all(250);
  await all(50);
  const m = v.monitor;
  assert(!offAsked(w) && w.core.tracks.includes(T4), `15${what}: Init watched all the time: comet-core not asked to stop recording T4, and still records it (${JSON.stringify(w.core.tracks)}, off asked: ${offAsked(w)})`);
  assert(m.space?.id === MACID && (m.macTerms ?? []).includes(T4) && (!npm || (m.pic?.procs ?? []).some(p => p.id === NPM && p.running)),
    `15${what}: Init shown again records T4${npm ? ", its npm at work" : ""} (${JSON.stringify({ space: m.space?.id, terms: m.macTerms, procs: (m.pic?.procs ?? []).map(p => [p.id, p.running]) })})`);
}
// The words view V's hint line shows with the pointer on its part ID.
async function hoverWords(w, v, id, all) {
  const n = byIdIn(v, id);
  assert(n, `(15: ${id} drawn: ${idsIn(v).filter(x => x.startsWith("top-")).join(",")})`);
  w.fire(n, "on_hover", true); await all();
  const t = text(byIdIn(v, "hint-text"));
  w.fire(byIdIn(v, id), "on_hover", false); await all();
  return t;
}
if (on(15)) {
  const ALWAYS = [MACID];
  // (a) The layout's Q on Init watched all the time: its ✕'s words say so, the hint line after it too; Init marked again.
  if (part("a")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, always: ALWAYS, panes: [TERM(1), TERM(3), TERM4], focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    const all = draws(w, []), m = w.monitor();
    w.views = [w.root];
    await all(10); await all(10);
    await initWatched(w, w.root, all, "15a");
    const words = await hoverWords(w, w.root, "top-close", all);
    assert(words.includes(KEPT), `15a: the ✕'s words on Init watched all the time say it goes on recording its terminals: ${words}`);
    await w.click("top-close"); await all(); await all(50);
    assert(!m.space && !w.h.shared.get("comet.mark") && String(m.note?.text ?? "").includes(KEPT), `15a: the layout's Q: no space, no mark, and the hint line says Init goes on recording (${m.note?.text})`);
    await markInit(all);
    await initKept(w, w.root, all, "a, the layout's Q");
    {
      const id = await w.viaMore("top-mark");
      const it = (w.monitor().menu?.items ?? []).find(x => x.id === "top-mark");
      assert(text(w.byId("top-overflow")) === "\u2026" && text(w.byId(id)).startsWith("Watched all the time") && it?.label === "Watched all the time" && it.state === "on",
        `15a: the route the words name is there: the view on Init has "\u2026", and in it "Watched all the time", on (${text(w.byId("top-overflow"))} | ${text(w.byId(id))} | ${it?.state})`);
      await w.click(id); await all(); await all(50);
      assert(w.core.calls.some(c => c.join(" ") === `always ${MACID} off`) && !w.core.always.has(MACID), `15a: its click has comet-core stop watching Init all the time (${JSON.stringify([...w.core.always])})`);
      await w.click("top-close"); await all(); await all(300);
      assert(offAsked(w) && !w.core.tracks.includes(T4), `15a: after the route the words name, the layout's Q stops T4 (${JSON.stringify(w.core.tracks)})`);
    }
    noErrors(w);
  }
  // (c, d) A docked pane on Init watched all the time, the layout on rift: (c) its ✕ (its words first; comet.open as RAM
  // writes it), (d) Herdr closing its tab; a pane docked again on Init.
  for (const p of ["c", "d"]) {
    if (!part(p)) continue;
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, always: ALWAYS, panes: [TERM(1), PANE, TERM(3), TERM4], focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, v];
    const all = draws(w, [v]);
    await all(10); await all(10);
    await initWatched(w, v, all, `15${p}`);
    if (p === "c") {
      const words = await hoverWords(w, v, "top-close", all);
      assert(words.includes(KEPT), `15c: the pane's ✕'s words on Init watched all the time say it goes on recording its terminals: ${words}`);
      S.setShared("comet.open", asRam(w)); await all();
      S.call(v, "event", cx => v.monitor.nav.close(cx));
    } else S.run("pane.close", { pane: "p50" });
    await all(); await all(300);
    assert(H().dead.has(v), `(15${p}: the pane closed)`);
    H().panes = [TERM(1), TERM(3), TERM4, { ...PANE, pane: "p60" }];
    S.setShared("comet.panes", { tok2: { pane: "p60", beside: "p1", at: Date.now() } });
    const again = S.open(w.mod.main.default, { dock: "tok2" }, "p60");
    w.views = [w.root, again];
    const all2 = draws(w, [again]);
    await all2(10); await all2(10);
    S.call(again, "event", cx => again.monitor.nav.point(MACID, "Init", cx));
    await initKept(w, again, all2, `${p}, ${p === "c" ? "the pane's ✕" : "the pane's tab closed by Herdr"}`);
    noErrors(w);
  }
  // (e) A quit, then Herdr's next start, comet.open as RAM writes it (no word of Init's): comet-core asked, T4 kept.
  if (part("e")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, always: ALWAYS, panes: [TERM(1), TERM(3), TERM4], focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    const all = draws(w, []);
    w.views = [w.root];
    await all(10); await all(10);
    await initWatched(w, w.root, all, "15e");
    await S.closeCopy(w.root);
    const kept = { "comet.mark": w.h.shared.get("comet.mark") ?? null, "comet.open": asRam(w) }, tracks = [...w.core.tracks];
    const later = H().clock + 60_000;
    const w2 = await world({ fresh: true, clock: later, start: false, pics: [scene(1, later)], size: [2400, 1100], claim: false, always: ALWAYS, panes: [TERM(1), TERM(3), TERM4], focused: FOCUS, opened: [MACID], shared: kept });
    w2.core.tracks = tracks;
    w2.h.terminals = [TERMREC4];
    await S.advance(5);
    const v2 = w2.open();
    w2.views = [v2];
    const all2 = draws({ root: v2 }, []);
    await all2(10); await all2(10); await all2(50);
    await markInit(all2);
    await initKept(w2, v2, all2, "e, a quit and the next start", false);
    assert(w2.core.calls.some(c => c.join(" ") === "always"), `15e: the first copy asked comet-core which spaces are watched all the time (comet.open as RAM writes it says nothing of Init's): ${JSON.stringify(w2.core.calls.map(c => c.join(" ")).slice(0, 12))}`);
    noErrors(w2);
  }
  // (f) The mark moved off Init (nav.js markSpace's keepOld) and back.
  if (part("f")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, always: ALWAYS, panes: [TERM(1), TERM(3), TERM4], focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    const all = draws(w, []), m = w.monitor();
    w.views = [w.root];
    await all(10); await all(10);
    await initWatched(w, w.root, all, "15f");
    S.call(w.root, "event", cx => m.nav.markSpace(RIFT, "rift", cx));
    await all(); await all(50); await all(50);
    assert(m.space?.id === RIFT, `(15f: rift marked: ${m.space?.id})`);
    S.call(w.root, "event", cx => m.nav.markSpace(MACID, "Init", cx));
    await all(); await all(50);
    await initKept(w, w.root, all, "f, the mark moved off Init and back");
    noErrors(w);
  }
  // (s) ← RAM with SWITCH_KEEPS false (a switch as a close), then comet's layout again, Init marked.
  if (part("s")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, always: ALWAYS, panes: [TERM(1), TERM(3), TERM4], focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    w.mod.main.keepSwitch?.(false);
    const all = draws(w, []);
    w.views = [w.root];
    await all(10); await all(10);
    await initWatched(w, w.root, all, "15s");
    await w.click("top-back");
    await S.closeCopy(w.root);
    await S.advance(500); await S.settle();
    const v = S.open(w.mod.main.default, {});
    w.views = [v];
    const all2 = draws({ root: v }, []);
    await all2(10); await all2(10);
    await markInit(all2);
    await initKept(w, v, all2, "s, ← RAM with SWITCH_KEEPS false");
    noErrors(w);
  }
  // (h) A pane alone in its space's only tab on Init: its ✕ leaves it standing, showing nothing, and says so.
  if (part("h")) {
    const solo = { id: "sp-solo", index: 2, name: "solo", named: false, folder: "/x/solo", machine: null, branch: null, active: true, status: null, tabs: [{ id: "tbS", index: 1, name: "1", active: true }] };
    const w = await world({ spaces: [riftSpace({ active: false }), solo], pics: [scene(0, START)], size: [900, 800], claim: false, always: ALWAYS, props: { dock: "tok1" },
      panes: [TERM(1), TERM(3), TERM4, { ...PANE, tab: "tbS" }], focused: FOCUS, shared: { "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    S.inPane(w.root, "p50");
    w.views = [w.root];
    const all = draws(w, []), m = w.monitor();
    await all(10); await all(10);
    await initWatched(w, w.root, all, "15h");
    S.call(w.root, "event", cx => m.nav.close(cx));
    await all(); await all(300);
    assert(!H().dead.has(w.root) && !m.space && String(m.note?.text ?? "").includes(KEPT), `15h: a lone pane's ✕ on Init watched all the time: it stays, showing nothing, and says Init goes on recording (${m.note?.text})`);
    S.call(w.root, "event", cx => m.nav.point(MACID, "Init", cx));
    await initKept(w, w.root, all, "h, a lone pane's ✕");
    noErrors(w);
  }
  // (b) The layout on rift, a docked pane on Init: Init's tab has no ✕ in the layout (comet.open says it's watched all the
  // time, as comet-core answers); its tab's close all the same (nav.js stopSpace, as with comet.open as RAM writes it):
  // T4 kept, and said.
  if (part("b")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, always: ALWAYS, panes: [TERM(1), PANE, TERM(3), TERM4], focused: FOCUS,
      shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), m = w.monitor();
    w.views = [w.root, v];
    const all = draws(w, [v]);
    await all(10); await all(10);
    await initWatched(w, v, all, "15b");
    await w.hover("top-tab:mac"); await all(10);
    assert(!w.byId("top-tab-x:mac"), `15b: Init watched all the time has no tab ✕ in the layout (${w.ids(x => x.startsWith("top-tab")).join(",")})`);
    S.call(w.root, "event", cx => m.tabClose(MACID, cx)); await all();
    assert(String(m.note?.text ?? "") === KEPT, `15b: a tab's close with no ✕ on Init says what stops it (${m.note?.text})`);
    S.call(w.root, "event", cx => m.nav.stopSpace(MACID, "Init", cx));
    await all(); await all(300);
    assert(String(m.note?.text ?? "").includes(KEPT), `15b: Init's tab closed: the hint line says Init goes on recording (${m.note?.text})`);
    S.call(v, "event", cx => v.monitor.nav.point(MACID, "Init", cx));
    await initKept(w, v, all, "b, Init's tab closed");
    noErrors(w);
  }
  pass("15: an Init watched all the time is spared at a close: the layout's Q, a pane's ✕, Herdr closing its tab, a quit and the next start, the mark moved off it, ← RAM with SWITCH_KEEPS false, a lone pane's ✕ and its tab's close each leave comet-core recording the terminal dropped on it, and say so where a close is said");
}

// ---- 16. ((TRACK-2Cf, REV-TRACK-2Cb's Low 4) a files row's hover time in a narrowed view is the target's own -------------
// (main.js's files row took `real`, a late touch's own time, from the whole entry: tracking T3, src/shared.rs's row said
// "last" at ssh's write, while its tree row's words said rg's.) Both touches of src/shared.rs came 5 s late (comet-core held
// them: `real` the newest touch's own time; `last` and every who row their arrival), rg's read 3 s before ssh's write. T3
// tracked: the files row's words give rg's read's own time, not ssh's; untracked, ssh's (a guard). Fails on ea6bf550.
if (on(16)) {
  const D = 5000, hms = t => new Date(t).toISOString().slice(11, 19);
  const late = (seq, T) => {
    const p = scene(seq, T, { rg: true }), tr = T - 3000, tw = T - 50;
    p.files = p.files.map(e => e.path === "src/shared.rs" ? entry("src/shared.rs", [row(SSH, "write", tw), row(RG, "read", tr)], { real: tw - D }) : e);
    const at = f => f[0] === "src/shared.rs" ? [f[0], f[1], tr] : f;
    p.procs = p.procs.map(x => x.id === RG ? { ...x, files: x.files.map(at), places: x.places.map(at) } : x);
    return p;
  };
  const { w, all, m } = await open("layout");
  const go = async ms => { for (let t = 0; t < ms; t += 250) { w.seq = (w.seq ?? 0) + 1; w.core.push(late(w.seq, H().clock)); await all(250); } };
  await go(1000);
  // (The words with the pointer on its files row, and the two touches' own times as the view's picture has them: the
  // entry's real is ssh's, the newest; rg's is its who row's arrival less the entry's delay.)
  const words = async () => {
    assert(w.byId("files-row:src/shared.rs"), `(16: src/shared.rs has a files row: ${w.ids(x => x.startsWith("files-row:")).join(",")})`);
    await w.hover("files-row:src/shared.rs"); const t = text(w.byId("hint-text")); await w.hover("files-row:src/shared.rs", false);
    const e = (m.pic?.files ?? []).find(x => x?.path === "src/shared.rs"), rg = (e?.who ?? []).find(x => x[0] === RG);
    assert(e && typeof e.real === "number" && rg, `(16: the picture's src/shared.rs is late, rg among its touches: ${JSON.stringify(e)})`);
    return { t, rg: rg[3] - (e.last - e.real), ssh: e.real };
  };
  await dropOnButton(all);
  await go(1500);
  assert(m.tracked()?.terminal === T3, "(16: T3 tracked)");
  const tr = await words();
  assert(tr.t.includes(hms(tr.rg)) && !tr.t.includes(hms(tr.ssh)), `16: T3 tracked: src/shared.rs's files row says rg's read's own time (${hms(tr.rg)}), not ssh's write's (${hms(tr.ssh)}): ${tr.t}`);
  await w.click("top-track-x");
  await go(1500);
  const un = await words();
  assert(un.t.includes(hms(un.ssh)), `(16: untracked, the row says ssh's write's time, the newest: ${un.t})`);
  noErrors(w);
  pass("16: a files row's hover time in a narrowed view is the target's own touch time (a late touch's real time narrowed), not another process's; untracked, the newest touch's again");
}

// ---- 17. ((TRACK-2Cf, REV-TRACK-2Cb's Low 5) changing the target directly never empties the files Inspector -------------
// (T3 tracked, then T1's HEAP row let go on RAM's button: TRACK-2C's lens check dropped every row drawn under T3 and T1's
// waited for their lights, the cables drawn anew, so the files Inspector said "0 live files" for about 1 s while the tree
// lit T1's rows.) No alert, T3's rg and T1's ssh busy: (track) T3 tracked a while, then T1; (search) a search for rg, then
// "ssh" pasted over it at once. At every frame for 1.5 s the files Inspector lists rows, never says 0 live files and lists
// no row of T3's alone (src/t3.rs): T1's rows (src/t1.rs, notes/t1.md) from the first frame. (track) fails on ea6bf550;
// (search) is a guard: it showed no gap before either.
if (on(17)) {
  const quiet = (s, T, o) => { const p = scene(s, T, o); p.alerts = []; p.unseen = 0; p.outside = [];
    p.procs = p.procs.map(x => x.id === SSH ? { ...x, at: "src/t1.rs", files: x.files.filter(f => f[0] !== KEY), places: x.places.filter(f => f[0] !== KEY) } : x); return p; };
  for (const how of ["track", "search"]) {
    if (!part(how === "track" ? "t" : "s")) continue;
    const { w, all, m } = await open("layout");
    const frames = async (ms, look) => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(quiet(w.seq, H().clock, { rg: true })); } await all(50); look?.(t); } };
    await frames(1500);
    if (how === "track") await dropOnButton(all); else await searchFor(w, all, "rg");
    await frames(1500);
    const ids0 = new Set(idsIn(w.root));
    assert(ids0.has("files-row:src/t3.rs") && !ids0.has("files-row:src/t1.rs"), `(17 ${how}: narrowed to rg, the files Inspector lists rg's rows alone: ${[...ids0].filter(x => x.startsWith("files-row:"))})`);
    if (how === "track") { S.setShared("comet.track", { space: RIFT, terminal: T1, label: "&1 ssh pc", at: Date.now() }); await all(); }
    else S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("ssh", cx); m.filters.typeKey({ key: "escape" }, cx); });
    const bad = [], look = t => {
      const ids = new Set(idsIn(w.root)), head = text(w.byId("files-head")), n = num(head);
      const rows = [...ids].filter(x => x.startsWith("files-row:")).map(x => x.slice(10));
      if (!rows.includes("src/t1.rs") || !rows.includes("notes/t1.md") || rows.includes("src/t3.rs") || n === 0) bad.push(`${t} ms: [${rows.join(" ")}] "${head.slice(0, 20)}"`);
    };
    await frames(1500, look);
    assert(how !== "track" || m.tracked()?.terminal === T1, "(17: T1 tracked now)");
    assert(!bad.length, `17 ${how === "track" ? "the tracked terminal changed from T3 to T1" : "the search changed from rg to ssh"}: every frame's files Inspector lists T1's rows and no row of T3's alone, and never says 0 live files (ea6bf550: ${bad.slice(0, 3).join("; ")})`);
    noErrors(w);
  }
  pass("17: changing the target directly (the tracked terminal, a search) never empties the files Inspector: the new target's rows from the first frame, none of the old target's");
}

// ---- 18. ((TRACK-2Ch, REV-TRACK-2Cc's Low) a new process of the target waits for its light in the files Inspector --------
// (17's rule, a change of target listing its rows at once, compared the layout's lens key, which holds the ids of the
// target's processes: so it fired at every command run in the tracked terminal and every new match of a search, and that
// command's files were listed at once while their tree rows' lights still waited, about 1 s: spec-checklist 77.) T3's rg
// re-reads src/t3.rs and src/shared.rs at every picture: (track) T3 tracked, then a cat in T3 reads src/new.rs; (search)
// "rg" searched, then a second rg, in T1, reads it. For 0.5 s the files Inspector doesn't list src/new.rs (its light is
// about 1 s away), it lists it by 1.5 s, and at every frame it lists rg's two rows, never 0 live files (REV-TRACK-2Cc's
// scratch fix, keyed on the target in the change alone, says "0 live files" here for its first frames). Fails on feae5edd
// (new.rs listed from the first frame).
if (on(18)) {
  const CAT = "3@2/cat", RG2 = "1@3/rg";
  const withNew = (seq, T, how, since) => {
    const p = scene(seq, T, { rg: true }), t = since + 10, id = how === "track" ? CAT : RG2, name = how === "track" ? "cat" : "rg";
    p.procs.push(proc(id, name, { terminal: how === "track" ? T3 : T1, argv: [name, "src/new.rs"], started: since - 10, at: "src/new.rs", files: [["src/new.rs", 1, t]], places: [["src/new.rs", "read", t]] }));
    p.files.push(entry("src/new.rs", [row(id, "read", t)]));
    return p;
  };
  for (const how of ["track", "search"]) {
    if (!part(how === "track" ? "t" : "s")) continue;
    const { w, all, m } = await open("layout");
    const frames = async (ms, mk, look) => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(mk(w.seq, H().clock)); } await all(50); look?.(t); } };
    await frames(1500, (q, T) => scene(q, T, { rg: true }));
    if (how === "track") await dropOnButton(all); else await searchFor(w, all, "rg");
    await frames(1500, (q, T) => scene(q, T, { rg: true }));
    assert(how === "track" ? m.tracked()?.terminal === T3 : m.filters.good === "rg", `(18 ${how}: narrowed to rg)`);
    if (how === "search") {
      // (The set the search keeps while a busy build's pass goes on over a few ticks (filter.js kept: the ids it found
      // last) has the search's own target: a pass going on is no change of target.)
      const F = m.filters, t0 = F.last?.lens?.target;
      F.going = { find: F.good, space: RIFT, passes: 1 };
      const k = F.visible(F.lastPic, m.now(), m.T);
      F.going = null;
      assert(typeof t0 === "string" && t0.endsWith("rg") && k?.found?.size && k.lens?.target === t0,
        `18 search: the set kept while a pass goes on narrows to the search's own target (${JSON.stringify([t0, k?.lens?.target, k?.found?.size])})`);
      await all(10);
    }
    const since = H().clock, early = [], gaps = [];
    let last = [];
    await frames(1500, (q, T) => withNew(q, T, how, since), t => {
      const ids = new Set(idsIn(w.root)), head = text(w.byId("files-head")), n = num(head);
      const rows = [...ids].filter(x => x.startsWith("files-row:")).map(x => x.slice(10));
      if (t < 500 && rows.includes("src/new.rs")) early.push(`${t} ms`);
      if (!rows.includes("src/t3.rs") || !rows.includes("src/shared.rs") || n === 0) gaps.push(`${t} ms: [${rows.join(" ")}] "${head.slice(0, 20)}"`);
      last = rows;
    });
    assert(!early.length, `18 ${how}: ${how === "track" ? "a cat in the tracked terminal" : "a second rg the search matches"} reads src/new.rs: the files Inspector waits for its row's light before listing it (feae5edd: listed at ${early.slice(0, 3).join(", ")})`);
    assert(last.includes("src/new.rs"), `18 ${how}: src/new.rs listed once its light came (1.5 s on: [${last.join(" ")}])`);
    assert(!gaps.length, `18 ${how}: at every frame the files Inspector lists rg's rows and never says 0 live files (${gaps.slice(0, 3).join("; ")})`);
    noErrors(w);
  }
  pass("18: a new process of the target (a command in the tracked terminal, a new match of the search) has its files listed as their rows light, the target's other rows listed at every frame");
}

// ---- 19. ((FIX-2Cq, REV-FIX-2Cl's Low 2; the lead's call: the same rule as Init's terminals) the track kept for a layout left
// by a switch -----------------------------------------------------------------------------------------------------------------
// (A pane's end (Herdr's close, its ✕) forgot the tracked terminal whatever else showed its space and calmed the space's place,
// so in R6's steps on rift the layout came back without its tracking chip, its narrowing or its search (the review's probe
// Q3). Now a view's end forgets comet.track only when no live view and no layout kept by a switch (comet.mark still naming the
// space with the stamp it had as the layout drew it: nav.js comet.layout) shows that space with that track, and a kept
// layout's own narrowing goes back into the place. The layout on rift tracking T3 (RAM's comet button), its search "rg" kept
// and rg picked; ← RAM; a pane P docked on rift (its own pick), showing T3 tracked and the search as the layout left them;
// P's search changed to "sleep"; P closed (a) by Herdr (main.js close), (b) by its ✕ (nav.js closePane); the layout back 1 s
// on, every frame judged from its first: T3 tracked, its chip drawn, nothing of T1 drawn while T1 is busy (the narrowed view),
// its own search "rg" (and, once a picture shows, its pick), none of P's "sleep". (c) The layout living on rift the whole
// time: P's ✕ leaves the track and the chip in it, and ← RAM and back still tracks T3. Guards, each forgetting the track with
// P: (d) the layout left on Init and rift marked on RAM afterwards (no layout copy drew rift under that mark): T3 let go on P,
// P closed by Herdr, (d2) by its ✕: the layout back on rift tracks nothing; (e) (a)'s scene with T1 let go on P (his drop
// replaces T3 for every view): P's close forgets T1, and the layout back tracks nothing, its own search back; (f) his untrack
// in P (the chip's ✕): nothing tracked, the layout back tracks nothing; (g) the layout ← RAM and back (its record kept with its
// narrowing, then live again), P docked and narrowed its own way, P's ✕ while the layout lives on: as 6b, rift's place holds
// none of P's narrowing and a pane docked again shows none (a live layout keeps its own in memory). a, b, c, e and f fail on
// b9a0f193 (a, b, c by the track; e and f by the layout's search, calmed with P's).)
if (on(19)) {
  const said = mm => JSON.stringify({ space: mm.space?.id ?? null, tracked: mm.tracked()?.terminal ?? null, find: mm.filters.good, sel: mm.sel });
  const tick = async ms => { await S.settle(); await S.advance(ms); await S.settle(); };
  // (RAM's side column's drag of HEAP row TERMINAL let go over view V (its own window observers).)
  const dropOn = async (w, v, all, terminal, label) => {
    const box = { x: 0, y: 0, width: 900, height: 800 }, ev = (x, y, more = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: box, modifiers: {}, ...more });
    S.setShared("ram.track.drag", { at: Date.now(), space: RIFT, terminal, label });
    await all(); await all(30);
    const root = () => S.tree(v).root;
    w.fire(root(), "on_window_mouse_move", ev(300, 200, { pressed_button: "left" })); await all();
    w.fire(root(), "on_window_mouse_up:left", ev(300, 200, { button: "left", click_count: 1 })); await all(60);
    S.setShared("ram.track.drag", null);
    await all(); await all(10);
  };
  const search = async (v, all, what) => { const F = v.monitor.filters; S.call(v, "event", cx => { F.focus(cx); F.setText(what, cx); F.typeKey({ key: "escape" }, cx); }); await all(); await all(10); };
  // (P docked on rift as he docks it (RAM's dock: a new pane, its record, rift picked in its @ list).)
  const dockP = async w => {
    H().panes = [TERM(1), PANE, TERM(3)];
    S.setShared("comet.panes", { tok1: { pane: "p50", beside: "p1", point: RIFT, at: Date.now() } });
    const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [P];
    const allP = draws({ root: P }, []);
    await allP(10); await allP(10);
    return { P, allP };
  };
  // (Frames every 50 ms for MS, a busy picture every 250 ms (T1 busy, T3's rg), each view V's frame judged by OK: its words
  // when it's wrong.)
  const judge = async (w, v, all, ms, ok) => {
    const bad = [];
    let n = 0;
    for (let t = 0; t < ms; t += 50) {
      if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(scene(w.seq, H().clock, { rg: true })); }
      await all(t ? 50 : 0);
      n++;
      const why = ok(v, t);
      if (why && bad.length < 3) bad.push(`at ${t} ms: ${why}`);
    }
    return { bad, n };
  };
  for (const how of (process.env.TRACK2C_19 ?? "a,b,c,d,d2,e,f,g").split(",")) {
    if (how === "g") {
      // ((g) The layout's record after a round trip: live again, no narrowing kept; P's ✕ calms rift's place as 6b.)
      const { w, m } = await open("layout", { scene: { rg: true } });
      const all = draws(w, []);
      await busy(w, all, 300, { rg: true });
      await search(w.root, all, "rg");
      await w.click("top-back");
      await S.closeCopy(w.root);
      await tick(200);
      const L2 = S.open(w.mod.main.default, {});
      w.root = L2;
      w.views = [L2];
      const allL = draws({ root: L2 }, []);
      await allL(10); await allL(10);
      await busy(w, allL, 300, { rg: true });
      assert(L2.monitor.space?.id === RIFT && L2.monitor.filters.good === "rg" && !w.h.shared.get("comet.layout")?.narrows, `(19g: the layout back on rift searching rg, its record live (no narrowing kept): ${JSON.stringify(w.h.shared.get("comet.layout"))})`);
      H().panes = [TERM(1), PANE, TERM(3)];
      S.setShared("comet.panes", { tok1: { pane: "p50", beside: "p1", point: RIFT, at: Date.now() } });
      const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
      w.views = [L2, P];
      const all2 = draws({ root: L2 }, [P]);
      await all2(10); await all2(10);
      await search(P, all2, "sleep");
      S.call(P, "event", cx => P.monitor.nav.close(cx));
      await all2(); await all2(300);
      const pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null;
      assert(H().dead.has(P) && !pl?.find && !pl?.kinds && !pl?.sel && L2.monitor.filters.good === "rg", `19g: P's ✕ while the layout lives on rift after a round trip: rift's place holds none of P's narrowing, the layout's own on in it (${JSON.stringify({ place: pl, layout: L2.monitor.filters.good })})`);
      noErrors(w);
      continue;
    }
    const onInit = how === "d" || how === "d2", live = how === "c";
    const { w, m } = await open("layout", { scene: { rg: true }, ...(onInit ? { shared: { "comet.mark": { space: "mac", at: 1 } } } : {}), ...(live ? { shared: { "comet.panes": PANE_REC }, panes: [TERM(1), PANE, TERM(3)] } : {}) });
    let P = live ? S.open(w.mod.main.default, { dock: "tok1" }, "p50") : null;
    w.views = P ? [w.root, P] : [w.root];
    const all = draws(w, P ? [P] : []);
    await all(10); await all(10);
    if (!onInit) {
      await busy(w, all, 300, { rg: true });
      await dropOnButton(all);
      await search(w.root, all, "rg");
      S.call(w.root, "event", cx => m.select(`circle:${RG}`, cx)); await all(); await all(10);
      await busy(w, all, 300, { rg: true });
      assert(m.space?.id === RIFT && m.tracked()?.terminal === T3 && byIdIn(w.root, "top-track") && m.filters.good === "rg" && m.sel === `circle:${RG}`, `(19${how}: the layout on rift tracks T3, searches rg, rg picked: ${said(m)})`);
    } else assert(m.space?.id === "mac", `(19${how}: the layout on Init: ${said(m)})`);
    if (live) {
      // ((c) The layout living on rift: P's ✕.)
      assert(P.monitor.tracked()?.terminal === T3, `(19c: P tracks T3 too)`);
      S.call(P, "event", cx => P.monitor.nav.close(cx));
      await all(); await all(300);
      assert(H().dead.has(P), "(19c: P's ✕ closed it)");
      w.views = [w.root];
      const r = await judge(w, w.root, all, 600, v => { const mm = v.monitor, x = ofT1(v); return mm.tracked()?.terminal !== T3 || !byIdIn(v, "top-track") ? `not tracked (comet.track ${JSON.stringify(w.h.shared.get("comet.track"))})` : x.length ? `T1 drawn: ${x.join(", ")}` : null; });
      assert(!r.bad.length, `19c: P's ✕ while the layout lives on rift tracking T3: the layout keeps the track, its chip and its narrowing (b9a0f193: forgotten; ${r.bad.join("; ")})`);
      await w.click("top-back");
      await S.closeCopy(w.root);
      const v = S.open(w.mod.main.default, {});
      w.views = [v];
      const allv = draws({ root: v }, []);
      await allv(10); await allv(10);
      assert(v.monitor.space?.id === RIFT && v.monitor.tracked()?.terminal === T3 && byIdIn(v, "top-track"), `19c: then ← RAM and back: T3 still tracked, its chip (${said(v.monitor)})`);
      noErrors(w);
      continue;
    }
    // (← RAM: the layout's copy ends at the switch, its view kept.)
    await w.click("top-back");
    await S.closeCopy(w.root);
    // ((d) Rift marked on RAM afterwards: no layout copy draws rift under that mark.)
    if (onInit) S.setShared("comet.mark", { space: RIFT, at: Date.now() });
    await tick(200);
    let allP;
    ({ P, allP } = await dockP(w));
    await busy(w, allP, 300, { rg: true });
    if (onInit) await dropOn(w, P, allP, T3, "&3 sleep 10");
    assert(P.monitor.space?.id === RIFT && P.monitor.tracked()?.terminal === T3 && (onInit || P.monitor.filters.good === "rg"), `(19${how}: P on rift tracks T3${onInit ? "" : " and searches rg as the layout left it"}: ${said(P.monitor)})`);
    if (!onInit) await search(P, allP, "sleep");
    if (how === "e") { await dropOn(w, P, allP, T1, "&1 ssh"); assert(P.monitor.tracked()?.terminal === T1, `(19e: T1 let go on P: P tracks it: ${said(P.monitor)})`); }
    if (how === "f") { const x = byIdIn(P, "top-track-x"); assert(x, "(19f: P's chip's ✕ drawn)"); w.bubble(x, "on_click", { click_count: 1, modifiers: {} }, S.tree(P)); await allP(); await allP(10); assert(!w.h.shared.get("comet.track"), "(19f: his untrack in P: nothing tracked)"); }
    await busy(w, allP, 300, { rg: true });
    if (how === "b" || how === "d2") S.call(P, "event", cx => P.monitor.nav.close(cx));
    else S.run("pane.close", { pane: "p50" });
    await tick(10); await tick(300);
    assert(H().dead.has(P), `(19${how}: P closed ${how === "b" || how === "d2" ? "by its ✕" : "by Herdr"})`);
    await tick(700);
    // (Back in comet's layout: a new copy, judged from its first frame.)
    const v = S.open(w.mod.main.default, {});
    w.views = [v];
    const allv = draws({ root: v }, []);
    const kept = how === "a" || how === "b";
    const r = await judge(w, v, allv, 1500, (u, t) => {
      const mm = u.monitor, x = ofT1(u);
      if (mm.space?.id !== RIFT) return `on ${mm.space?.id ?? "no space"}`;
      if (kept) {
        if (mm.tracked()?.terminal !== T3 || !byIdIn(u, "top-track")) return `not tracked (comet.track ${JSON.stringify(w.h.shared.get("comet.track"))})`;
        if (x.length) return `T1 drawn: ${x.join(", ")}`;
      } else if (mm.tracked() || byIdIn(u, "top-track")) return `tracking ${JSON.stringify(mm.tracked())}`;
      if (!onInit && mm.filters.good !== "rg") return `its search ${JSON.stringify(mm.filters.good)} (P's was "sleep"; the layout's "rg")`;
      if (!onInit && t >= 300 && mm.pic && mm.sel !== `circle:${RG}`) return `its pick ${JSON.stringify(mm.sel)}`;
      return null;
    });
    assert(r.n >= 30 && !r.bad.length, `19${how}: ${{ a: "R6 on rift: P closed by Herdr", b: "R6 on rift: P closed by its ✕", d: "rift marked on RAM after the layout's copy ended on Init, T3 let go on P, P closed by Herdr", d2: "the same, P closed by its ✕", e: "T1 let go on P (replacing T3), P closed by Herdr", f: "his untrack in P, P closed by Herdr" }[how]}: the layout back ${kept ? "tracks T3 from its first frame, its chip drawn and nothing of T1 drawn (the narrowed view as before)" : "tracks nothing"}${onInit ? "" : ", its own search and pick as he left them, none of P's"} (${r.bad.join("; ") || "ok"})`);
    noErrors(w);
  }
  pass("19: a view's end forgets the track only when no live view and no layout kept by a switch shows that space with that track: R6's steps on rift (the layout tracking T3, ← RAM, his docked pane on rift closed by Herdr or its ✕): the layout back tracks T3 with its chip and its narrowing, its own search and pick, from its first frame; P's ✕ while the layout lives on rift keeps it there; a mark moved onto rift after the layout left, his drop of another terminal on P, and his untrack: forgotten with P");
}

console.log(`\n${passed} passed`);
