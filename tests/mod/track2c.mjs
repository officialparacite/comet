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
//   node tests/mod/track2c.mjs        (TRACK2C_ONLY=1,5; TRACK2C_37=a,...,g)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import * as RAM_FS from "node:fs";
import { world, S, text, loadMod, riftSpace, RIFT, modFile, showRow } from "./harness.mjs";

await loadMod();
const ONLY = process.env.TRACK2C_ONLY ? new Set(process.env.TRACK2C_ONLY.split(",").map(Number)) : null;
const on = n => ONLY === null || ONLY.has(n);
// (TRACK2C_PART: only these parts of section 5, 6 or 7, "a,d"; section 7's are t (the layout, tracked), s (a search), p (a pane).)
const PARTS = process.env.TRACK2C_PART ? new Set(process.env.TRACK2C_PART.split(",")) : null, part = x => PARTS === null || PARTS.has(x);
let passed = 0, skipped = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
// ((FIX-2Cx3, item 7) A check not run, said on its own line and counted apart from the passes.)
const skip = what => { skipped++; console.log(`SKIP (not a pass): ${what}`); };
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
  const w = await world({ pics: [scene(0, START, { scp: true, ...(o.scene ?? {}) })], size, history: o.history ?? "off", claim: false, ...(o.spaces ? { spaces: o.spaces } : {}),
    ...(pane ? { props: { dock: "tok1" }, panes: [TERM(1), PANE, TERM(3)], focused: FOCUS, shared: { "comet.panes": PANE_REC, ...(o.shared ?? {}) } } : { panes: o.panes ?? [TERM(1), TERM(3)], focused: FOCUS, shared: o.shared ?? {} }) });
  // (The pane's copy is the one in pane p50: Herdr ends it with its pane, its tab or its space.)
  if (pane) S.inPane(w.root, "p50");
  w.views = [w.root];
  const all = draws(w, []);
  await all(10); await all(10);
  return { w, all, m: w.monitor() };
}
// RAM's side column dragging T3's HEAP row (shared ram.track.drag), let go over the pane (its own window observers).
// ((FIX-2Ce, item 6) TERM, LABEL: another terminal's row.)
async function dropOnPane(w, all, term = T3, label = "&3 sleep 10") {
  const box = { x: 0, y: 0, width: 900, height: 800 }, ev = (x, y, more = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: box, modifiers: {}, ...more });
  S.setShared("ram.track.drag", { at: Date.now(), space: RIFT, terminal: term, label });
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
  // ((FIX-2Cm) Nothing of T1 at any frame from the drop's on, not only after the 500 ms: rg's light on src/shared.rs comes
  // sooner since each part lights at its own cause, and a files Inspector that kept ssh's write on that held row (FXE-14) was
  // seen only while it waited.)
  const at0 = ofT1(w.root), b4 = await busy(w, all, 500, { rg: true });
  assert(!at0.length && !b4.seen.length, `4: tracking T3: nothing of T1 drawn at any frame from the drop's (${[...at0.map(x => `at the drop: ${x}`), ...b4.seen].slice(0, 3).join("; ")})`);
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
    // ((FIX-2Co) Solo shown: he types in the lone pane and presses its ✕ where he sees it (Herdr starts and draws its copy only
    // while its tab is shown), the pane the focused one there.)
    const solo = { id: "sp-solo", index: 2, name: "solo", named: false, folder: "/x/solo", machine: null, branch: null, active: true, status: null, tabs: [{ id: "tbS", index: 1, name: "1", active: true }] };
    const w = await world({ spaces: [riftSpace({ active: false }), solo], pics: [scene(0, START, { rg: true })], size: [900, 800], claim: false, props: { dock: "tok1" },
      panes: [TERM(1), TERM(3), { ...PANE, tab: "tbS" }], focused: { ...FOCUS, space: "sp-solo", tab: "tbS", pane: "p50", terminal: null }, shared: { "comet.panes": PANE_REC } });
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
  const tick6 = async ms => { await S.settle(); await S.advance(ms); await S.settle(); };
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
    // ((FIX-2Cx6, item 3) Herdr closes the pane docked again (its copy's close()), so no comet pane is open on rift as the layout
    // leaves: ended alone (S.closeCopy), its pane stayed listed with its record on rift, a comet pane open there, and the layout's end
    // at a switch now writes nothing over the narrowing it shares (main.js close).)
    S.run("pane.close", { pane: "p60" });
    await tick6(10); await tick6(300);
    assert(H().dead.has(v) && !(H().panes ?? []).some(x => x.pane === "p60"), "(6b: Herdr closed the pane docked again)");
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
// stops T4. (b) a tab's close with no ✕ on Init says so too. The words fail on feae5edd.) ((FIX-2Ce, items 7 and 8;
// REV-TRACK-2Ci's issues 1 and 2) The route first, right after "Init is watched all the time": KEPT_HERE in a view showing
// Init (the ✕'s words), KEPT, the step that works first (show Init), in a view showing no space or another (the notes
// after a close, a tab's close from the layout on rift); section 25 reads them as drawn.)
const KEPT = "Init is watched all the time (show Init, then \u2026 \u203a Watched all the time stops that): it goes on recording its terminals";
const KEPT_HERE = "Init is watched all the time (\u2026 \u203a Watched all the time stops that): it goes on recording its terminals";
// ((FIX-2Ci, item 3; REV-FIX-2Ce's issue 3) A docked pane's ✕ on Init watched all the time: Init's words alone and short, so
// the route is whole in the panes RAM docks (565 px on the Mac, 754 on the PC); section 25p reads them as drawn.)
const KEPT_PANE = "Stays watched: \u2026 \u203a Watched all the time is on";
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
    assert(words.includes(KEPT_HERE), `15a: the ✕'s words on Init watched all the time say it goes on recording its terminals: ${words}`);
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
      assert(words.includes(KEPT_PANE), `15c: the pane's ✕'s words on Init watched all the time say it stays watched, and the route that stops it: ${words}`);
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

// ---- 19. ((FIX-2Ca, item 4) Herdr closing a docked pane on a space other than Init lets the space go in comet-core ---------
// (TRACK-2Cf closed Init so (main.js close); a pane on any other space closed nothing, so the engine went on recording a space
// no view shows.) A docked pane beside T1 shows rift, nothing marked, no other pane; comet-core slow to close (150 ms, inside
// coreEnd's 240 ms): Herdr closes the pane's tab (pane.close): its copy ends at once, comet-core asked to close rift, unread
// (close() waits for nothing), and rift is no longer recorded once that close has run; comet.open no longer lists it. Guards (no close): (m)
// the mark on rift (the layout shows it); (a) rift watched all the time. Fails on c50b7a8d.
if (on(19)) {
  for (const p of ["c", "m", "a"]) {
    if (!part(p)) continue;
    const w = await world({ pics: [scene(0, START, { rg: true })], size: [1800, 1100], claim: false, always: p === "a" ? [RIFT] : [],
      panes: [TERM(1), PANE, TERM(3)], focused: FOCUS, shared: { "comet.mark": p === "m" ? { space: RIFT, at: 1 } : null, "comet.panes": PANE_REC } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), extra = [v];
    w.views = [w.root, ...extra];
    const all = draws(w, extra);
    await all(10); await all(10);
    for (let t = 0; t < 600; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(scene(w.seq, H().clock, { rg: true })); } await all(50); }
    assert(v.monitor.space?.id === RIFT && w.core.open.has(RIFT), `(19${p}: the pane shows rift, comet-core records it: ${v.monitor.space?.id} ${w.core.open.has(RIFT)})`);
    w.core.sleep.close = 150;
    const calls0 = w.core.calls.length;
    S.run("pane.close", { pane: "p50" });
    await S.settle(); await S.advance(20); await S.settle();
    assert(H().dead.has(v), `19${p}: Herdr closing the pane's tab: its copy ended at once, close() waiting for nothing (comet-core takes 150 ms)`);
    const asked = w.core.calls.slice(calls0).some(c => c.join(" ") === `close --space ${RIFT}`);
    await S.advance(300); await S.settle();
    if (p === "c") {
      assert(asked, `19c: Herdr closed a docked pane on rift, no other view on it: comet-core asked to close rift (c50b7a8d: nothing asked: ${JSON.stringify(w.core.calls.slice(calls0))})`);
      assert(!w.core.open.has(RIFT) && !(w.h.shared.get("comet.open")?.spaces ?? []).some(s => s.id === RIFT),
        `19c: rift no longer recorded by comet-core, nor listed in comet.open (${w.core.open.has(RIFT)} ${JSON.stringify(w.h.shared.get("comet.open"))})`);
    } else {
      const why = p === "m" ? "the layout shows it (marked)" : "watched all the time";
      assert(!asked && w.core.open.has(RIFT), `19${p}: Herdr closed a docked pane on rift, ${why}: rift stays recorded, no close asked (${asked})`);
    }
    w.core.sleep.close = 0;
    noErrors(w);
  }
  pass("19: Herdr closing a docked pane on a space other than Init (its tab closed) asks comet-core to close that space when no other view shows it and it isn't watched all the time, its copy ending at once (the close sent unread); kept while the mark or watched all the time keeps it");
}

// ---- 20. ((FIX-2Ca, item 2) untracking, or clearing a search, brings everything back in the frame of the ✕, lit as it was ------
// (TRACK-2C's rule as the lead briefed it: "Untracking, or clearing the search, brings everything back at once". The chip's ✕
// left the narrowed view drawn for a frame (the render's watch laid it out a turn later), then each process that came back
// grew its cable again from the prism (0.6 s) and its touches waited for it and their ripples: T1's rows came back about a
// second late (REV-TRACK-2C's Low 8); a search's clear drew the rows at once but grew every cable again.) No alert, T1's ssh
// and T3's rg busy; the whole view's looks of T1's rows taken (src/t1.rs, notes/t1.md, src/shared.rs: each drawn row's
// frame and kind icons); narrowed to T3 (its HEAP row let go on RAM's button for the layout, on the pane for a pane) or to a
// search for rg; the chip's ✕ (or the search cleared): the frame it draws has every T1 row drawn as before the narrowing,
// listed in the files Inspector (4 live files), ssh's comet and its cable grown with its head in place; and at every frame
// for 1.5 s after, no T1 row missing or plain, and the cable never growing. Fails on c50b7a8d (the ✕: no T1 row drawn; the
// search: ssh's cable growing).
if (on(20)) {
  const TD = await import(modFile("treedraw"));
  const quiet = (s, T, o) => { const p = scene(s, T, o); p.alerts = []; p.unseen = 0; p.outside = [];
    p.procs = p.procs.map(x => x.id === SSH ? { ...x, at: "src/t1.rs", files: x.files.filter(f => f[0] !== KEY), places: x.places.filter(f => f[0] !== KEY) } : x); return p; };
  const ROWS = ["src/t1.rs", "notes/t1.md", "src/shared.rs"];
  const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
  const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
  // (Row P as drawn now: its frame's colour and its kind icons; null when no row of it is drawn.)
  const look = (v, m, p) => {
    const k = m.L?.rowOf?.get(p), n = k === undefined ? null : S.tree(v).all.find(x => S.idOf(x) === `row:${k}`);
    if (!n) return null;
    const all = walk(n), frame = all.map(x => x.ops?.find(o => o[0] === "border_color")?.[1]).find(Boolean) ?? null;
    return `${frame} ${all.map(x => x.ops?.find(o => o[0] === "src")?.[1]).filter(Boolean).map(x => String(x).split("/").pop()).join("+")}`;
  };
  for (const [view, how] of [["layout", "track"], ["pane", "track"], ["layout", "search"], ["pane", "search"]]) {
    if (!part(`${view[0]}${how[0]}`)) continue;
    const what = `20 ${view}, ${how === "track" ? "the chip's \u2715" : "the search cleared"}`;
    const { w, all, m } = await open(view);
    const frames = async (ms, see) => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(quiet(w.seq, H().clock, { rg: true })); } await all(50); see?.(t); } };
    await frames(1500);
    const was = Object.fromEntries(ROWS.map(p => [p, look(w.root, m, p)]));
    assert(ROWS.every(p => was[p] && !was[p].startsWith(String(TD.LIST_PLAIN_FRAME))), `(${what}: before, T1's rows drawn lit: ${JSON.stringify(was)})`);
    if (how === "search") await searchFor(w, all, "rg"); else if (view === "pane") await dropOnPane(w, all); else await dropOnButton(all);
    await frames(1500);
    assert(how === "search" ? m.filters.good === "rg" : m.tracked()?.terminal === T3, `(${what}: narrowed to rg)`);
    assert(look(w.root, m, "src/t1.rs") === null && !m.flow?.byId?.has?.(SSH), `(${what}: narrowed, no row of T1's alone, no ssh cable)`);
    // (A picture just taken: rg's ripple to src/shared.rs on its way as the narrowing ends.)
    w.seq++; w.core.push(quiet(w.seq, H().clock, { rg: true })); await all(10);
    assert(m.flow.lightWaits(m.flow.now).has(m.L.rowOf.get("src/shared.rs")), `(${what}: rg's ripple to src/shared.rs on its way)`);
    // (The ✕, or the search's two letters deleted and Esc: each draws its frame; no time passes.)
    if (how === "search") { await w.click("top-find"); for (let i = 0; i < 2; i++) await w.key("backspace"); await w.key("escape"); }
    else if (view === "pane") { const x = byIdIn(w.root, "top-track-x"); assert(x, `(${what}: the chip's \u2715 drawn)`); w.bubble(x, "on_click", { click_count: 1, modifiers: {} }, S.tree(w.root)); await w.frame(); }
    else await w.click("top-track-x");
    assert(how === "search" ? !m.filters.good : !m.tracked(), `(${what}: the narrowing ended)`);
    const now = Object.fromEntries(ROWS.map(p => [p, look(w.root, m, p)])), ids = new Set(idsIn(w.root)), c = m.flow?.byId?.get?.(SSH), h = m.flow?.heads?.get?.(SSH);
    assert(ROWS.every(p => now[p] === was[p]), `${what}: in its own frame every T1 row is drawn lit as before the narrowing (c50b7a8d: ${JSON.stringify(now)}; before ${JSON.stringify(was)})`);
    assert(ids.has("files-row:src/t1.rs") && ids.has("files-row:notes/t1.md") && counts(w.root).live === 4, `${what}: in its own frame the files Inspector lists T1's rows, 4 live files (${[...ids].filter(x => x.startsWith("files-row:"))} ${counts(w.root).live})`);
    assert(c?.grown === true && c.g === 1 && h?.landed === true && m.L?.circles?.some(x => x.id === SSH), `${what}: in its own frame ssh's comet is back on its cable, grown, its head in place (c50b7a8d: ${JSON.stringify(c && { grown: c.grown, g: c.g, landed: h?.landed })})`);
    const bad = [];
    await frames(1500, t => {
      const L = Object.fromEntries(ROWS.map(p => [p, look(w.root, m, p)])), cc = m.flow?.byId?.get?.(SSH);
      const off = ROWS.filter(p => L[p] === null || L[p].startsWith(String(TD.LIST_PLAIN_FRAME)));
      if (off.length || !(cc?.grown === true)) bad.push(`${t} ms: ${off.join(",") || "-"} cable ${cc ? cc.grown ? "grown" : `growing ${cc.g.toFixed(2)}` : "none"}`);
    });
    assert(!bad.length, `${what}: at every frame for 1.5 s after, every T1 row drawn lit and ssh's cable never growing again (${bad.slice(0, 3).join("; ")})`);
    noErrors(w);
  }
  // (r) RAM's untrack (its HEAP menu's Track in comet again: comet.track cleared) with a picture coming in the same turn, so
  // the take that ends the narrowing is that picture's: its touches ripple drawn only, so T1's rows show lit in the first
  // frame. (e) A process of T1's that ran and ended while T3 was tracked ((FIX-2Ce, item 2) cp, ended 0.1 s before the ✕,
  // so its fade (GONE_MS, 0.3 s) hasn't run out; one whose fade has gets no cable at all: section 23): its cable, made as
  // the narrowing ends, is drawn as it would be had the view never been narrowed: fading from its end, never at full,
  // gone 0.3 s after its end and never drawn again; its row lit.
  for (const p of ["r", "e"]) {
    if (!part(p)) continue;
    const CP = "1@2/cp", what = p === "r" ? "20r RAM's untrack, a picture in the same turn" : "20e a process of T1's ended while T3 was tracked";
    const { w, all, m } = await open("layout");
    let cpAt = null;
    const mk = (s, T) => {
      const pic = quiet(s, T, { rg: true });
      if (cpAt !== null && T >= cpAt) {
        const end = cpAt + 200, t = cpAt + 100, ended = T >= end;
        pic.procs.push(proc(CP, "cp", { terminal: T1, argv: ["cp", "a", "src/cp.rs"], started: cpAt, running: !ended, ended: ended ? end : null, at: "src/cp.rs", files: [["src/cp.rs", 1, t]], places: [["src/cp.rs", "write", t]] }));
        pic.files.push(entry("src/cp.rs", [row(CP, "write", t)]));
      }
      return pic;
    };
    const frames = async (ms, see) => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(mk(w.seq, H().clock)); } await all(50); see?.(t); } };
    await frames(1500);
    const was = Object.fromEntries(ROWS.map(x => [x, look(w.root, m, x)]));
    await dropOnButton(all);
    await frames(1000);
    if (p === "e") { cpAt = H().clock; await frames(300); assert(!m.flow?.byId?.has?.(CP) && look(w.root, m, "src/cp.rs") === null, `(${what}: cp hidden while T3 is tracked)`); }
    else await frames(500);
    if (p === "r") { S.setShared("comet.track", null); w.seq++; w.core.push(mk(w.seq, H().clock)); await all(); }
    else await w.click("top-track-x");
    assert(!m.tracked(), `(${what}: untracked)`);
    if (p === "r") {
      const now = Object.fromEntries(ROWS.map(x => [x, look(w.root, m, x)]));
      assert(m.pic?.seq === w.seq, `(${what}: the first frame draws the new picture: ${m.pic?.seq} of ${w.seq})`);
      assert(ROWS.every(x => now[x] === was[x]), `${what}: its first frame draws every T1 row lit as before the narrowing (${JSON.stringify(now)}; before ${JSON.stringify(was)})`);
    } else {
      const F = m.flow, lv = () => { const c = F?.byId?.get?.(CP); return c ? F.level(c, F.now) : 0; }, gone = () => lv() === 0;
      const cpRow = look(w.root, m, "src/cp.rs"), l0 = lv(), ended = F.ctx?.pic?.procs?.find?.(x => x.id === CP)?.ended;
      assert(Number.isFinite(ended) && F.now - ended > 50 && F.now - ended < 200, `(${what}: cp ended ${F.now - ended} ms before the ✕)`);
      assert(l0 > 0 && l0 < 1 && cpRow && !cpRow.startsWith(String(TD.LIST_PLAIN_FRAME)), `${what}: in the ✕'s frame cp's row is lit and its cable drawn as had the view never been narrowed: fading from its end ${F.now - ended} ms ago, never at full (${JSON.stringify({ row: cpRow, level: l0 })})`);
      const bad = [], left = [];
      await frames(600, t => { const x = lv(); if (t >= 250 && !gone()) bad.push(`${t} ms: ${x.toFixed(2)}`); if (x >= l0 + 1e-9) left.push(`${t} ms: ${x.toFixed(2)}`); });
      assert(!bad.length && !left.length, `${what}: cp's cable gone 0.3 s after its end and never drawn again, never brighter than in the ✕'s frame (${[...left, ...bad].slice(0, 3).join(", ")})`);
    }
    noErrors(w);
  }
  pass("20: untracking (the chip's \u2715, in the layout and in a pane; RAM's untrack with a picture in the same turn) or clearing a search brings every other process back in the frame it ends in: its rows drawn lit as before the narrowing, the files Inspector listing them, its comet on a grown cable (one that ended meanwhile fading from its end, as had the view never been narrowed); never growing again after");
}

// ---- 21. ((FIX-2Ca, item 3) a change of target draws no row in the old target's look ---------------------------------------
// (TRACK-2Ce's debug run read it, unchecked: after the tracked terminal changed straight from T3 to T1, a row both touched kept
// the look it was last drawn in, T3's, while its light waited for T1's cable to grow anew (treedraw.js asBefore): FIX-2Ca's
// probe saw src/shared.rs drawn in rg's colour with rg's read alone for 1.9 s, ssh writing it every picture.) No alert, T1's
// ssh writes src/shared.rs and rg reads it, a picture just taken as the target changes (its ripples on their way): (t) T3
// tracked, then T1's HEAP row let go on RAM's button; (s) a search for rg, then "ssh" typed over it; (c) as (t) with rg
// reading six more files before src/shared.rs, so its read of it is past the ripple caps and waits for a light of its own
// (flow.js lightLater); at every frame for 1.5 s src/shared.rs is drawn in ssh's look (ssh's colour, its write's pencil,
// never rg's read's eye), T1's rows from the first frame. (b) The narrowing's start (whole -> T3): src/shared.rs never drawn
// with ssh's write in T3's view. Fails on c50b7a8d (t, s, c: rg's look; b: ssh's pencil). ((FIX-2Ce, item 6; REV-FIX-2Ca's
// issue 5) (p) As t in a docked pane: T3's HEAP row let go on it, then T1's: a guard, as at cae6558a.)
if (on(21)) {
  const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
  const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
  // (Row P as drawn now: {frame, icons}; null when no row of it is drawn.)
  const look = (v, m, p) => {
    const k = m.L?.rowOf?.get(p), n = k === undefined ? null : S.tree(v).all.find(x => S.idOf(x) === `row:${k}`);
    if (!n) return null;
    const all = walk(n);
    return { frame: all.map(x => x.ops?.find(o => o[0] === "border_color")?.[1]).find(Boolean) ?? null,
      icons: all.map(x => x.ops?.find(o => o[0] === "src")?.[1]).filter(Boolean).map(x => String(x).split("/").pop().replace(".svg", "")) };
  };
  const quiet = (s, T, o, busy = false) => {
    const p = scene(s, T, o); p.alerts = []; p.unseen = 0; p.outside = [];
    p.procs = p.procs.map(x => x.id === SSH ? { ...x, at: "src/t1.rs", files: x.files.filter(f => f[0] !== KEY), places: x.places.filter(f => f[0] !== KEY) } : x);
    if (busy) {
      // (rg reads src/r1.rs .. src/r6.rs just before src/shared.rs: src/shared.rs's read past the caps.)
      const t3 = T - 40, more = [1, 2, 3, 4, 5, 6].map(i => [`src/r${i}.rs`, t3 - 7 + i]);
      p.procs = p.procs.map(x => x.id === RG ? { ...x, files: [...more.map(([f, t]) => [f, 1, t]), ...x.files], places: [...more.map(([f, t]) => [f, "read", t]), ...x.places] } : x);
      p.files.push(...more.map(([f, t]) => entry(f, [row(RG, "read", t)])));
    }
    return p;
  };
  for (const p of ["t", "s", "c", "b", "p"]) {
    if (!part(p)) continue;
    const what = `21${p} ${p === "t" ? "T3 tracked, then T1" : p === "s" ? "a search for rg, then ssh" : p === "c" ? "T3 tracked, then T1, rg's read past the caps" : p === "p" ? "a docked pane: T3's HEAP row let go on it, then T1's" : "the narrowing's start (whole -> T3)"}`;
    const { w, all, m } = await open(p === "p" ? "pane" : "layout");
    const mk = (s, T) => quiet(s, T, { rg: true }, p === "c");
    const frames = async (ms, see) => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(mk(w.seq, H().clock)); } await all(50); see?.(t); } };
    await frames(1500);
    const sshC = rowOf(m, "src/t1.rs")?.color, rgC = rowOf(m, "src/t3.rs")?.color;
    assert(sshC && rgC && sshC !== rgC, `(${what}: ssh's and rg's colours: ${sshC} ${rgC})`);
    if (p !== "b") {
      if (p === "s") await searchFor(w, all, "rg"); else if (p === "p") await dropOnPane(w, all); else await dropOnButton(all);
      await frames(1500);
      assert(p === "s" || m.tracked()?.terminal === T3, `(${what}: T3 tracked: ${JSON.stringify(m.tracked())})`);
    }
    // (A picture just taken: its ripples (rg's to src/shared.rs among them) on their way as the target changes.)
    w.seq++; w.core.push(mk(w.seq, H().clock)); await all(10);
    const key = m.L.rowOf.get("src/shared.rs");
    assert(m.flow.lightWaits(m.flow.now).has(key), `(${what}: src/shared.rs's light on its way as the target changes)`);
    if (p === "t" || p === "c") { S.setShared("comet.track", { space: RIFT, terminal: T1, label: "&1 ssh pc", at: Date.now() }); await all(); }
    else if (p === "s") S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("ssh", cx); m.filters.typeKey({ key: "escape" }, cx); });
    else if (p === "p") await dropOnPane(w, all, T1, "&1 ssh pc");
    else await dropOnButton(all);
    const bad = [];
    const see = t => {
      const L = look(w.root, m, "src/shared.rs");
      if (p === "b") { if (L && L.icons.includes("pencil")) bad.push(`${t} ms: ${JSON.stringify(L)}`); return; }
      const t1 = look(w.root, m, "src/t1.rs");
      if (!L || !String(L.frame).startsWith(sshC) || !L.icons.includes("pencil") || L.icons.includes("eye") || !t1) bad.push(`${t} ms: ${JSON.stringify(L)} t1 ${JSON.stringify(t1)}`);
    };
    // (From the first frame drawn once comet has laid the change out: RAM's write is laid out a turn after the render that
    // sees it, as every shared change is; the search's in its own key's turn.)
    await frames(1500, see);
    assert(p === "s" ? m.filters.good === "ssh" : m.tracked()?.terminal === (p === "b" ? T3 : T1), `(${what}: the new target taken: ${m.filters.good} ${JSON.stringify(m.tracked())})`);
    assert(!bad.length, `${what}: at every frame for 1.5 s ${p === "b" ? "T3's view never draws src/shared.rs with ssh's write" : "src/shared.rs is drawn in the new target's look (ssh's colour and write, never rg's read) and T1's rows are drawn"} (c50b7a8d: ${bad.slice(0, 3).join("; ")})`);
    noErrors(w);
  }
  pass("21: a change of target (the tracked terminal T3 to T1 in the layout and in a docked pane, a search rg to ssh, rg's read past the ripple caps, the narrowing's start) draws no row in the old target's look: a row both touched is drawn as the new target has it from the first frame");
}

// ---- 22. ((FIX-2Ce, item 1; the lead's call, Dec 16 18:31) the turn only for what the narrowing hid ------------------------
// (FIX-2Ca made every change of what narrows the view a turn at which nothing waits: a keystroke that kept the same processes
// lit their rows ahead of their ripples (REV-FIX-2Ca's probe 92), a search typed while the target's cable grew lit its rows
// before the cable landed (probe 94), and an untrack lit a staying process's rows ahead of its ripple (probe 91). The
// flow's own order (the cable lands, `/` lights, the ripple runs, then the row lights) must never be drawn backwards: comet
// is a visual debugger, and an effect drawn before its cause is untrue.) No alert; rg (T3) reads src/t3.rs and
// src/shared.rs every picture, ssh (T1) writes src/shared.rs; read from what each frame draws: (k) the search "r", then
// "rg" (rg alone either way: no turn), rg's first read of src/new.rs just taken: src/new.rs neither lit, listed nor counted
// before its ripple arrives (0.3 s), then all three; (g) rg new in the picture just taken (its cable at the prism) and "rg"
// typed at once: its cable grows on, src/t3.rs not lit before it lands, and src/shared.rs (ssh's write lit, rg's read not
// yet) drawn neither in ssh's look nor lit before rg's light comes, then in rg's (the leaving process takes its look, the
// staying one lights when its light comes); (u) T3 tracked, rg's first read of src/new.rs just taken, the chip's ✕: ssh's
// rows lit in that frame (fresh: at once), src/new.rs not before its ripple; (f) "x" typed and taken back before a frame
// drew it (fast typing), ssh's first write of src/n1.rs just taken: no change at all, src/n1.rs not lit before its
// ripple, ssh's cable never growing again. Each fails on cae6558a (lit at once) but f's cable.
if (on(22)) {
  const NEW = "src/new.rs", N1 = "src/n1.rs";
  const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
  const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
  // (Row P as drawn now: {frame, icons}; null when no row of it is drawn.)
  const look = (v, m, p) => {
    const k = m.L?.rowOf?.get(p), n = k === undefined ? null : S.tree(v).all.find(x => S.idOf(x) === `row:${k}`);
    if (!n) return null;
    const all = walk(n);
    return { frame: all.map(x => x.ops?.find(o => o[0] === "border_color")?.[1]).find(Boolean) ?? null,
      icons: all.map(x => x.ops?.find(o => o[0] === "src")?.[1]).filter(Boolean).map(x => String(x).split("/").pop().replace(".svg", "")) };
  };
  const litIn = (L, c) => Boolean(L) && String(L.frame).startsWith(c) && L.icons.some(i => i === "eye" || i === "pencil" || i === "plus");
  const quiet = (s, T, o = {}) => {
    const p = scene(s, T, { rg: o.rg !== false }); p.alerts = []; p.unseen = 0; p.outside = [];
    p.procs = p.procs.map(x => x.id === SSH ? { ...x, at: "src/t1.rs", files: x.files.filter(f => f[0] !== KEY), places: x.places.filter(f => f[0] !== KEY) } : x);
    // (NEW: rg's read of src/new.rs from that time on; N1: ssh's one write of src/n1.rs then.)
    if (o.newAt != null && T >= o.newAt) {
      // (With CAPS once, in the picture at newAt: a row re-touched past the caps every picture keeps its light put off.)
      const t = o.caps ? o.newAt - 30 : T - 30, more = o.caps ? [1, 2, 3, 4, 5, 6].map(i => [`src/r${i}.rs`, t - 7 + i]) : [], placed = !o.caps || T < o.newAt + 1;
      p.procs = p.procs.map(x => x.id === RG ? { ...x, files: [...x.files, ...more.map(([f, u]) => [f, 1, u]), [NEW, 1, t]], places: placed ? [...x.places, ...more.map(([f, u]) => [f, "read", u]), [NEW, "read", t]] : x.places } : x);
      p.files.push(...more.map(([f, u]) => entry(f, [row(RG, "read", u)])), entry(NEW, [row(RG, "read", t)]));
    }
    if (o.n1At != null && T >= o.n1At) { const t = o.n1At - 45, now1 = T < o.n1At + 1; p.procs = p.procs.map(x => x.id === SSH ? { ...x, files: [...x.files, [N1, 1, t]], places: now1 ? [...x.places, [N1, "write", t]] : x.places } : x); p.files.push(entry(N1, [row(SSH, "write", t)])); }
    return p;
  };
  const listed = (v, p) => idsIn(v).includes(`files-row:${p}`);
  // (What frames show of path P for MS after the change, a picture every 250 ms: [t, lit in colour C, listed, read count].)
  const watch = async (w, all, mk, ms, p, c, more = null) => {
    const out = [];
    for (let t = 0; t < ms; t += 50) {
      if (t % 250 === 0 && t > 0) { w.seq++; w.core.push(mk(w.seq, H().clock)); }
      await all(50);
      const L = look(w.root, w.monitor(), p);
      out.push({ t: t + 50, drawn: L !== null, lit: litIn(L, c), listed: listed(w.root, p), read: counts(w.root).read, more: more?.() ?? null });
    }
    return out;
  };
  const say = a => a.slice(0, 8).map(x => `${x.t}:${x.lit ? "lit" : x.drawn ? "plain" : "-"}${x.listed ? "+listed" : ""} read ${x.read}${x.more != null ? ` ${x.more}` : ""}`).join(", ");
  // (k) a keystroke that keeps the same processes is no turn.
  if (part("k")) {
    const { w, all, m } = await open("layout");
    let o = {};
    const mk = (s, T) => quiet(s, T, o);
    const frames = async ms => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(mk(w.seq, H().clock)); } await all(50); } };
    await frames(1500);
    await searchFor(w, all, "r");
    await frames(1500);
    const rgC = rowOf(m, "src/t3.rs")?.color;
    assert(m.filters.good === "r" && rgC && [...(m.L?.comets ?? [])].map(c => c.id).join() === RG, `(22k: "r" shows rg alone: ${[...(m.L?.comets ?? [])].map(c => c.id)})`);
    o = { newAt: H().clock }; w.seq++; w.core.push(mk(w.seq, H().clock)); await all(10);
    assert(!litIn(look(w.root, m, NEW), rgC) && m.flow.lightWaits(m.flow.now).has(m.L.rowOf.get(NEW)), `(22k: rg's first read of src/new.rs on its way before the key)`);
    S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("rg", cx); m.filters.typeKey({ key: "escape" }, cx); });
    await w.frame();
    const at0 = { lit: litIn(look(w.root, m, NEW), rgC), listed: listed(w.root, NEW), read: counts(w.root).read };
    const seen = await watch(w, all, mk, 1500, NEW, rgC);
    assert(m.filters.good === "rg" && [...(m.L?.comets ?? [])].map(c => c.id).join() === RG, `(22k: "rg" shows rg alone)`);
    const early = [at0, ...seen.filter(x => x.t <= 350)];
    assert(early.every(x => !x.lit && !x.listed && x.read === 2) && seen.filter(x => x.t <= 200).every(x => !x.drawn), `22k a keystroke that keeps the same processes ("r" then "rg"): src/new.rs neither drawn lit, listed nor counted before its ripple arrives, nor on the tree before it reaches src/ (cae6558a: ${JSON.stringify(at0)}; ${say(seen)})`);
    assert(seen.at(-1).lit && seen.at(-1).listed && seen.at(-1).read === 3, `22k: then lit, listed and counted (${say(seen.slice(-3))})`);
    noErrors(w);
  }
  // (y) ((FIX-2Ce, item 11; REV-TRACK-2Ci's issue 4, probe K) The same keystroke ("r" then "rg") 200 ms after rg's first read
  // of src/new.rs was taken, its ripple on its way: until its light comes (when its row's light waited for, before the key)
  // src/new.rs is neither listed in the files Inspector nor drawn lit, then both. (The search's text changed, the processes
  // it shows didn't: TRACK-2Ci's filesFollow took that as a change of target and listed the file 250 ms ahead of its row;
  // FIX-2Ca's turn lit the row at the key.) Fails on cae6558a (lit at the key) and on 5fd2d9a7 (listed while it waits).
  if (part("y")) {
    const { w, all, m } = await open("layout");
    let o = {};
    const mk = (s, T) => quiet(s, T, o);
    const frames = async ms => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(mk(w.seq, H().clock)); } await all(50); } };
    await frames(1500);
    await searchFor(w, all, "r");
    await frames(1500);
    const rgC = rowOf(m, "src/t3.rs")?.color;
    o = { newAt: H().clock }; w.seq++; w.core.push(mk(w.seq, H().clock)); await all(10);
    const k = m.L.rowOf.get(NEW), due = m.flow.lightWaits(m.flow.now).get(k), t0 = m.flow.now;
    assert(Number.isFinite(due) && due > m.flow.now + 200, `(22y: rg's first read of src/new.rs on its way, its light more than 200 ms off: ${due - m.flow.now} ms)`);
    const seen = [], log = F => ({ t: Math.round(F.now - t0), at: F.now, lit: litIn(look(w.root, m, NEW), rgC), listed: listed(w.root, NEW) });
    for (let t = 0; t < 200; t += 50) { await all(50); seen.push(log(m.flow)); }
    S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("rg", cx); m.filters.typeKey({ key: "escape" }, cx); });
    await w.frame(); seen.push({ ...log(m.flow), key: true });
    for (let t = 0; t < 1000; t += 50) { if (t % 250 === 0 && t > 0) { w.seq++; w.core.push(mk(w.seq, H().clock)); } await all(50); seen.push(log(m.flow)); }
    assert(m.filters.good === "rg" && [...(m.L?.comets ?? [])].map(c => c.id).join() === RG, `(22y: "rg" shows rg alone)`);
    const ahead = seen.filter(x => x.at < due && (x.lit || x.listed)), say2 = a => a.slice(0, 8).map(x => `${x.t}${x.key ? "(key)" : ""}:${x.lit ? "lit" : "-"}${x.listed ? "+listed" : ""}`).join(" ");
    assert(!ahead.length, `22y: a keystroke 200 ms after rg's touch, keeping the same processes: src/new.rs neither listed nor lit before its light comes (cae6558a: ${say2(ahead)}; all: ${say2(seen)})`);
    assert(seen.at(-1).lit && seen.at(-1).listed, `22y: then lit and listed (${say2(seen.slice(-3))})`);
    noErrors(w);
  }
  // (g) the narrowing's start while the target's cable still grows; a row a leaving process lit and the staying one hasn't yet.
  if (part("g")) {
    const { w, all, m } = await open("layout");
    let o = { rg: false };
    const mk = (s, T) => quiet(s, T, o);
    const frames = async ms => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(mk(w.seq, H().clock)); } await all(50); } };
    await frames(1500);
    const sshC = rowOf(m, "src/t1.rs")?.color, sh0 = look(w.root, m, "src/shared.rs");
    assert(sshC && litIn(sh0, sshC) && sh0.icons.includes("pencil"), `(22g: src/shared.rs drawn in ssh's look first: ${JSON.stringify(sh0)})`);
    o = {}; w.seq++; w.core.push(mk(w.seq, H().clock)); await all(10);
    const c0 = m.flow.byId.get(RG);
    assert(c0 && !c0.grown && c0.g < 0.2, `(22g: rg's cable just begun: ${JSON.stringify(c0 && { g: c0.g, grown: c0.grown })})`);
    S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("rg", cx); m.filters.typeKey({ key: "escape" }, cx); });
    await w.frame();
    const rgC = rowOf(m, "src/t3.rs")?.color ?? m.flow.byId.get(RG)?.color;
    const shared = () => { const L = look(w.root, m, "src/shared.rs"); return `${L ? `${String(L.frame).slice(0, 7)} ${L.icons.join("+")}` : "none"}${idsIn(w.root).includes("files-kind:src/shared.rs:write") ? " files-write" : ""}`; };
    // ((FIX-2Ci, item 5; REV-FIX-2Ce's RV-G, RV-H, RV-K) What else a frame draws of what ssh left: ✏'s count, the colour of
    // src/shared.rs's meter (none: not drawn) and of the folder src/'s frame.)
    const meterOf = p => { const r = rowOf(m, p); if (!r) return null; const n = S.tree(w.root).all.find(x => String(S.idOf(x) ?? "").startsWith(`meter:${r.id}~`)); if (!n) return null; const b = walk(n).map(x => x.ops?.find(o => o[0] === "bg")?.[1]).find(Boolean); return b ? String(b).slice(0, 7) : "?"; };
    const folder = () => { const n = S.tree(w.root).all.find(x => S.idOf(x) === "row:src"); if (!n) return null; const f = walk(n).map(x => x.ops?.find(o => o[0] === "border_color")?.[1]).find(Boolean); return f ? String(f).slice(0, 7) : "?"; };
    const also = () => ({ write: counts(w.root).write, meter: meterOf("src/shared.rs"), src: folder() });
    const a0 = also(), sh1 = look(w.root, m, "src/shared.rs");
    const seen = await watch(w, all, mk, 2500, "src/t3.rs", rgC, () => `cable ${(m.flow.byId.get(RG)?.g ?? -1).toFixed(2)} shared ${shared()} ${JSON.stringify(also())}`);
    const early = seen.filter(x => x.t <= 400);
    assert(early.every(x => !x.lit), `22g "rg" typed while rg's cable grows: src/t3.rs not drawn lit before the cable lands (cae6558a: lit at once; ${say(seen)})`);
    assert(early.every(x => /cable 0\.[0-9]/.test(x.more) && !x.more.startsWith("cable 1")), `22g: rg's cable grows on (${say(seen)})`);
    assert(!sh1 || (!String(sh1.frame).startsWith(sshC) && !sh1.icons.includes("pencil") && !litIn(sh1, rgC)), `22g: in the key's frame src/shared.rs is drawn neither in ssh's look (gone with it) nor lit in rg's before rg's light comes (cae6558a: ${JSON.stringify(sh1)})`);
    assert(early.every(x => !x.more.includes("pencil") && !x.more.includes(`shared ${String(rgC).slice(0, 7)}`)), `22g: nor at any frame before rg's light comes (${say(seen)})`);
    assert(!idsIn(w.root).includes("files-kind:src/shared.rs:write") && seen.every(x => !x.more.includes("files-write")), `22g: the files Inspector never lists ssh's write on src/shared.rs in rg's view (${say(seen)})`);
    const end = look(w.root, m, "src/shared.rs");
    assert(litIn(end, rgC) && !end.icons.includes("pencil") && seen.at(-1).lit, `22g: then src/shared.rs and src/t3.rs lit in rg's look (${JSON.stringify(end)}; ${say(seen.slice(-2))})`);
    // (✏ counts nothing of ssh's write from the key's frame on (RV-H: the counts held it as the view before counted it); the
    // meter of src/shared.rs is never ssh's (RV-G: kept as last drawn); src/ isn't drawn in rg's colour before a row of rg's
    // under it lights (RV-K: a folder held for its staying toucher's look).)
    const ex = seen.map(x => ({ ...x, a: JSON.parse(x.more.slice(x.more.indexOf("{"))) })), sshS = String(sshC).slice(0, 7), rgS = String(rgC).slice(0, 7);
    assert(a0.write === 0 && ex.every(x => x.a.write === 0), `22g: ✏ counts nothing of ssh's write in rg's view, from the key's frame on (${JSON.stringify(a0)}; ${say(seen)})`);
    assert(a0.meter !== sshS && ex.every(x => x.a.meter !== sshS), `22g: src/shared.rs's meter never drawn in ssh's colour in rg's view (${JSON.stringify(a0)}; ${say(seen)})`);
    // ((FIX-2Cm, item 3) A row of rg's: src/shared.rs too once drawn in rg's look (rg's part of it lit at its own cause).)
    const before = [a0, ...ex.filter(x => !x.lit && !x.more.includes(`shared ${rgS} `)).map(x => x.a)];
    assert(before.every(x => x.src !== rgS), `22g: src/ not drawn in rg's colour before a row of rg's under it lights (${JSON.stringify(before.slice(0, 4))})`);
    noErrors(w);
  }
  // (u) the untrack: a staying process's ripple on its way keeps going; a fresh one's rows lit at once; ssh's part of a row
  // rg's ripple still holds (its write on src/shared.rs) listed at once. (c) The same with rg's read of src/new.rs past the
  // ripple caps (its light kept for it: flow.js lightLater). (r) RAM's untrack (comet.track cleared) with the picture of
  // rg's first read in the same turn: rg stays, so that picture's touch goes its normal way.
  for (const u of ["u", "c", "r"]) {
    if (!part(u)) continue;
    const { w, all, m } = await open("layout");
    let o = {};
    const mk = (s, T) => quiet(s, T, o);
    const frames = async ms => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(mk(w.seq, H().clock)); } await all(50); } };
    await frames(1500);
    const sshC = rowOf(m, "src/t1.rs")?.color, rgC = rowOf(m, "src/t3.rs")?.color;
    await dropOnButton(all);
    await frames(1500);
    assert(m.tracked()?.terminal === T3 && look(w.root, m, "src/t1.rs") === null, `(22u: T3 tracked, ssh hidden)`);
    o = { newAt: H().clock, caps: u === "c" };
    if (u === "r") { S.setShared("comet.track", null); w.seq++; w.core.push(mk(w.seq, H().clock)); await all(); }
    else { w.seq++; w.core.push(mk(w.seq, H().clock)); await all(10); await w.click("top-track-x"); }
    const what = `22${u}${u === "r" ? " RAM's untrack, a picture in the same turn" : u === "c" ? " the ✕, rg's read past the caps" : " the chip's ✕"}`;
    assert(!m.tracked(), `(${what}: untracked)`);
    const t1 = look(w.root, m, "src/t1.rs"), nw0 = look(w.root, m, NEW), read0 = u === "c" ? 3 : 3, ids0 = idsIn(w.root);
    assert(litIn(t1, sshC) && litIn(look(w.root, m, "notes/t1.md"), sshC), `${what}: ssh's rows lit in its frame, at once (${JSON.stringify(t1)})`);
    assert(counts(w.root).read === read0, `${what}: in its frame 👁 counts src/t1.rs, src/t3.rs and src/shared.rs, not rg's src/new.rs before its light (cae6558a: ${counts(w.root).read})`);
    if (u === "u") assert(ids0.includes("files-kind:src/shared.rs:write"), `${what}: in its frame the files Inspector lists ssh's write on src/shared.rs (a fresh process's part, at once) while rg's ripple there still runs (${ids0.filter(x => x.startsWith("files-kind:src/shared.rs"))})`);
    const seen = await watch(w, all, mk, 1500, NEW, rgC);
    assert(!litIn(nw0, rgC) && seen.filter(x => x.t <= 350).every(x => !x.lit && !x.listed && x.read === read0) && seen.filter(x => x.t <= 200).every(x => !x.drawn),
      `${what}: rg's src/new.rs (rg stays in view) not lit, listed nor counted before its light, nor on the tree before its ripple reaches src/ (cae6558a: ${JSON.stringify(nw0)}; ${say(seen)})`);
    assert(seen.at(-1).lit && seen.at(-1).listed && seen.at(-1).read >= read0 + 1, `${what}: then lit, listed and counted (${say(seen.slice(-2))})`);
    noErrors(w);
  }
  // (f) fast typing: a narrowing typed and taken back before a frame drew it changes nothing.
  if (part("f")) {
    const { w, all, m } = await open("layout");
    let o = {};
    const mk = (s, T) => quiet(s, T, o);
    const frames = async ms => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(mk(w.seq, H().clock)); } await all(50); } };
    await frames(1500);
    const sshC = rowOf(m, "src/t1.rs")?.color, before = Object.fromEntries(["src/t1.rs", "notes/t1.md", "src/t3.rs"].map(p => [p, look(w.root, m, p)]));
    o = { n1At: H().clock }; w.seq++; w.core.push(mk(w.seq, H().clock)); await all(10);
    const filesRows = () => idsIn(w.root).filter(x => x.startsWith("files-row:")).sort().join(" "), files0 = filesRows();
    assert(!litIn(look(w.root, m, N1), sshC), "(22f: ssh's first write of src/n1.rs on its way)");
    // ((FIX-2Ci, item 5; REV-FIX-2Ce's RV-M) The sparks on their way before the key: each still on its way after it.)
    const sparkOf = x => `${x.key}|${x.by}|${x.start}`, sp0 = m.flow.sparks.filter(x => m.flow.now < x.start + 400).map(sparkOf);
    assert(sp0.length, `(22f: sparks on their way before the key)`);
    S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("x", cx); m.filters.setText("", cx); m.filters.typeKey({ key: "escape" }, cx); });
    await w.frame();
    const sp1 = new Set(m.flow.sparks.map(sparkOf)), lost = sp0.filter(k => !sp1.has(k));
    assert(!lost.length, `22f: the sparks on their way before the key still on their way after it (${lost.slice(0, 3).join(", ")})`);
    const n0 = look(w.root, m, N1), c = m.flow.byId.get(SSH), now = Object.fromEntries(Object.keys(before).map(p => [p, look(w.root, m, p)]));
    assert(!m.filters.good && Object.keys(before).every(p => JSON.stringify(now[p]) === JSON.stringify(before[p])), `22f "x" typed and taken back in one turn: every row as before (${m.filters.good} ${JSON.stringify(now)}; before ${JSON.stringify(before)})`);
    assert(c?.grown === true && m.flow.heads.get(SSH)?.landed === true, `22f: ssh's cable as drawn, grown, its head landed (${JSON.stringify(c && { g: c.g, grown: c.grown })})`);
    assert(filesRows() === files0, `22f: the files Inspector lists the rows it listed before, none more or fewer (${filesRows()}; before ${files0})`);
    const seen = await watch(w, all, mk, 1500, N1, sshC, () => { const k = m.flow.byId.get(SSH); return k ? (k.grown ? "grown" : `growing ${k.g.toFixed(2)}`) : "none"; });
    assert(!litIn(n0, sshC) && seen.filter(x => x.t <= 350).every(x => !x.lit && !x.listed) && n0 === null && seen.filter(x => x.t <= 200).every(x => !x.drawn), `22f: src/n1.rs not lit nor listed before its ripple arrives, nor on the tree before it reaches src/ (cae6558a: ${JSON.stringify(n0)}; ${say(seen)})`);
    assert(seen.every(x => x.more === "grown") && seen.at(-1).lit, `22f: ssh's cable never grows again, src/n1.rs lit once its ripple came (${say(seen.slice(-3))})`);
    noErrors(w);
    // ((FIX-2Ci, item 4; REV-FIX-2Ce's issue 4, probe 92) A picture in between: "x" typed, a picture with ssh's first write of
    // src/n1.rs taken under it, "x" taken back, all before a frame (that picture's touches were never read: src/n1.rs lit and
    // listed in the first frame, no ripple); against the same picture with nothing typed, every frame for 1.5 s: src/n1.rs on
    // the tree, lit and listed at the same frames, every row drawn before drawn at each (one the undrawn take left out isn't
    // new again: its ripple doesn't hide it), ssh's cable never growing again. Fails on 139fa391.)
    // ((FIX-2Cm, item 5; REV-FIX-2Ci's U15) And two keys: "x", the picture, "xy" (a take that still leaves ssh out gives its
    // parked touches back and parks them again), then cleared, all before a frame.)
    const runs = {};
    for (const typed of [false, true, "xy"]) {
      const { w, all, m } = await open("layout");
      let o = {};
      const mk = (s, T) => quiet(s, T, o);
      const frames = async ms => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(mk(w.seq, H().clock)); } await all(50); } };
      await frames(1500);
      const sshC = rowOf(m, "src/t1.rs")?.color, F = m.flow, PREV = ["src/t1.rs", "notes/t1.md", "src/t3.rs", "src/shared.rs"];
      assert(PREV.every(p => look(w.root, m, p) !== null), `(22f, a picture in between: ${PREV} drawn before)`);
      if (typed) S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("x", cx); });
      await S.settle(); await S.advance(5); await S.settle();
      o = { n1At: H().clock }; w.seq++; w.core.push(mk(w.seq, H().clock));
      await S.settle(); await S.advance(10); await S.settle();
      const took = m.pic?.seq === w.seq && (!typed || m.filters.good === "x");
      if (typed === "xy") { S.call(w.root, "event", cx => m.filters.setText("xy", cx)); await S.settle(); await S.advance(5); await S.settle(); }
      if (typed) S.call(w.root, "event", cx => { m.filters.setText("", cx); m.filters.typeKey({ key: "escape" }, cx); });
      await w.frame();
      const out = [], snap = t => { const L = look(w.root, m, N1); out.push({ t, drawn: L !== null, lit: litIn(L, sshC), listed: listed(w.root, N1), gone: PREV.filter(p => look(w.root, m, p) === null), cable: F.byId.get(SSH)?.grown === true }); };
      snap(0);
      for (let t = 0; t < 1500; t += 50) { if (t % 250 === 0 && t > 0) { w.seq++; w.core.push(mk(w.seq, H().clock)); } await all(50); snap(t + 50); }
      runs[typed === "xy" ? "y" : typed ? "t" : "c"] = { out, took };
      noErrors(w);
    }
    const sayI = a => a.filter((x, i) => i % 2 === 0).slice(0, 12).map(x => `${x.t}:${x.lit ? "lit" : x.drawn ? "plain" : "-"}${x.listed ? "+listed" : ""}${x.gone.length ? ` (${x.gone} not drawn)` : ""}${x.cable ? "" : " (ssh's cable growing)"}`).join(", ");
    const T = runs.t.out, Cn = runs.c.out;
    assert(runs.t.took && runs.c.took, "(22f, a picture in between: the picture taken under \"x\", before a frame)");
    const off = T.filter((x, i) => !Cn[i] || x.drawn !== Cn[i].drawn || x.lit !== Cn[i].lit || x.listed !== Cn[i].listed);
    assert(!off.length, `22f, a picture in between: src/n1.rs on the tree, lit and listed at the same frames as with nothing typed (139fa391: ${sayI(T)}; nothing typed: ${sayI(Cn)})`);
    const hid = T.filter(x => x.gone.length || !x.cable);
    assert(!hid.length, `22f, a picture in between: every row drawn before drawn at every frame, ssh's cable never growing again (${sayI(hid)})`);
    const Y = runs.y.out, offY = Y.filter((x, i) => !Cn[i] || x.drawn !== Cn[i].drawn || x.lit !== Cn[i].lit || x.listed !== Cn[i].listed);
    assert(runs.y.took && !offY.length, `22f, a picture in between two keys ("x", the picture, "xy", cleared): src/n1.rs on the tree, lit and listed at the same frames as with nothing typed (REV-FIX-2Ci's U15: ${sayI(Y)}; nothing typed: ${sayI(Cn)})`);
  }
  // (h) ((FIX-2Ce) the narrowing's filter of held touches, by their own process) the chips leave reads and new files out (✏
  // alone), a picture just taken (ssh's make of notes/t1.md held for its kind), T3 tracked, then ✚ clicked within a second:
  // nothing of ssh's ripples on T3's view (its held make of notes/t1.md would ripple to the row on its way there, the
  // space's). Fails on cae6558a.
  if (part("h")) {
    const { w, all, m } = await open("layout");
    const mk = (s, T) => quiet(s, T, {});
    const frames = async ms => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(mk(w.seq, H().clock)); } await all(50); } };
    await frames(1500);
    await w.click("top-kind:write");
    assert(JSON.stringify(m.filters.kinds) === JSON.stringify(["write"]), `(22h: ✏ alone: ${JSON.stringify(m.filters.kinds)})`);
    await frames(500);
    w.seq++; w.core.push(mk(w.seq, H().clock)); await all(10);
    assert(m.flow.held.some(b => b.list.some(t => t.pr?.id === SSH)), "(22h: ssh's reads held for their kind)");
    await dropOnButton(all);
    assert(m.tracked()?.terminal === T3, "(22h: T3 tracked)");
    await w.click("top-kind:new");
    const bad = [];
    for (let t = 0; t < 600; t += 50) { await all(50); for (const r of [...m.flow.ripples, ...m.flow.sparks]) if (r.by === SSH) bad.push(`${t} ms: ${r.path}`); }
    assert(!bad.length, `22h T3 tracked, ✚ clicked: none of ssh's held touches ripples on T3's view (cae6558a: ${bad.slice(0, 3).join("; ")})`);
    noErrors(w);
  }
  pass("22: the turn only for what the narrowing hid: a keystroke keeping the same processes is no turn; a staying process's growing cable grows on and its rows light when their ripples arrive (at the narrowing's start and at the untrack), a leaving one takes its look, a fresh one's rows light at once; a narrowing typed and taken back before a frame changes nothing; a tracked view's chips ripple no other process's held touch");
}

// ---- 23. ((FIX-2Ce, item 2; REV-FIX-2Ca's issue 1) an ended command's cable takes no slot at a turn ---------------------
// (FIX-2Ca made a cable at a turn for a process of T1's that ended 0.3 to 5 s before (its fade from its end, so drawn at 0),
// and it still took a slot on the prism: the visible cables were drawn spaced for it in the ✕'s frame and jumped a frame
// later, 9 px with one ended command, 27 with three (REV-FIX-2Ca's probes 90, 95).) No alert; ssh (T1) and rg (T3) busy;
// T3 tracked; then T1 runs (o) one command, cp, or (t) three, ls, cat and git, 0.3 s apart, each 150 ms long and ending
// 1.05-1.65 s before the ✕ (its fade, GONE_MS, 0.3 s, run out, and in a view never narrowed its cable, grown and faded from
// when that view first saw it, gone too); the chip's ✕. Against the same pictures in a view never narrowed: in the ✕'s
// frame and each 16 ms frame after, the same cables with the same exits on the prism, none for an ended command, and ssh's
// head (back at once) landed. Fails on cae6558a and 0de7b4f5 (the ended commands' cables spaced in, the other exits moving
// a frame later, the heads gliding).
if (on(23)) {
  const quiet = (s, T, o) => { const p = scene(s, T, o); p.alerts = []; p.unseen = 0; p.outside = [];
    p.procs = p.procs.map(x => x.id === SSH ? { ...x, at: "src/t1.rs", files: x.files.filter(f => f[0] !== KEY), places: x.places.filter(f => f[0] !== KEY) } : x); return p; };
  const SETS = { o: [["1@2/cp", "cp", 0]], t: [["1@2/ls", "ls", 0], ["1@3/cat", "cat", 300], ["1@4/git", "git", 600]] };
  for (const [how, cmds] of Object.entries(SETS)) {
    if (!part(how)) continue;
    const what = `23${how} ${how === "o" ? "one command" : "three commands"} of T1's ended while T3 was tracked`;
    const runs = {};
    for (const narrowed of [true, false]) {
      const { w, all, m } = await open("layout");
      let at0 = null;
      const mk = (s, T) => {
        const pic = quiet(s, T, { rg: true });
        if (at0 !== null) for (const [id, name, d] of cmds) {
          const st = at0 + d; if (T < st) continue;
          const end = st + 150, t = st + 50, ended = T >= end, f = `src/${name}.rs`;
          pic.procs.push(proc(id, name, { terminal: T1, started: st, running: !ended, ended: ended ? end : null, at: f, files: [[f, 1, t]], places: [[f, "read", t]] }));
          pic.files.push(entry(f, [row(id, "read", t)]));
        }
        return pic;
      };
      const frames = async ms => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(mk(w.seq, H().clock)); } await all(50); } };
      await frames(1500);
      if (narrowed) await dropOnButton(all); else await all(10);
      await frames(1000);
      at0 = H().clock; await frames(1800);
      if (narrowed) { assert(m.tracked()?.terminal === T3, `(${what}: T3 tracked)`); await w.click("top-track-x"); assert(!m.tracked(), `(${what}: untracked)`); }
      else await w.frame();
      const F = m.flow, ends = cmds.map(([id]) => F.ctx?.pic?.procs?.find?.(x => x.id === id)?.ended);
      assert(ends.every(e => Number.isFinite(e) && F.now - e >= 1000 && F.now - e <= 1700), `(${what}: ended ${ends.map(e => F.now - e)} ms before)`);
      // (Each cable's exit on the prism, and whether ssh's head is landed (flow.js heads): FIX-2Ca's turn spaced the exits for
      // the ended commands in the ✕'s frame, and a frame later moved them, the heads gliding. rg's head may glide here: the
      // rows of T1's back above src/t3.rs move its comet down, as they moved it when they came in a view never narrowed.)
      const snap = () => ({ cables: F.cables.map(c => `${c.id}@${c.exit?.y?.toFixed?.(1)}`).join(" "), ssh: F.heads.get(SSH)?.landed ? "landed" : "gliding" });
      const seq = [snap()];
      for (let i = 1; i <= 5; i++) { await all(16); seq.push(snap()); }
      // (Then 1 s more of pictures: no cable for an ended command, ever: none grows for it at a later take.)
      const later = [];
      for (let t = 0; t < 1000; t += 50) { if (t % 250 === 0) { w.seq++; w.core.push(mk(w.seq, H().clock)); } await all(50); for (const [id] of cmds) if (F.byId.has(id)) later.push(`${t} ms: ${id}`); }
      seq.later = later;
      runs[narrowed ? "n" : "c"] = seq;
      noErrors(w);
    }
    const bad = runs.n.map((x, i) => x.cables === runs.c[i].cables && x.ssh === "landed" ? null : `frame ${i}: ${x.cables}, ssh's head ${x.ssh} (never narrowed: ${runs.c[i].cables})`).filter(Boolean);
    assert(!cmds.some(([id]) => runs.n[0].cables.includes(id)), `${what}: the ✕'s frame makes no cable for a command whose fade had run out (${runs.n[0].cables})`);
    assert(!bad.length, `${what}: in the ✕'s frame and every frame after, the cables and their exits on the prism are the never-narrowed view's, ssh's head landed (cae6558a: ${bad.slice(0, 2).join("; ")})`);
    assert(!runs.n.later.length && !runs.c.later.length, `${what}: no cable for an ended command at a later take (${[...runs.n.later, ...runs.c.later.map(x => `never narrowed: ${x}`)].slice(0, 3).join(", ")})`);
  }
  pass("23: an ended command's cable takes no slot at a turn: one or three commands of T1's that ended while T3 was tracked get no cable at the ✕, and the other cables' exits are the never-narrowed view's from the ✕'s frame on, ssh's head (back at once) landed");
}

// ---- 24. ((FIX-2Ce, item 3; REV-FIX-2Ca's issue 3) a row lit at a turn lives its Row life from the frame that lit it -----
// (FIX-2Ca's turn lit a row whose light was still on its way, but its Row life counted from that light (390 ms on in probe
// 91, up to a second behind a growing cable), so it lived longer than Row life, the files Inspector and the chips with it;
// and a returning process's touch in the turn's own picture counted from the touch, so less.) Row life 2 s; no alert; rg
// (T3) busy, ssh's other touches as ever: (a) a new command of T1's, cp, writes src/cp2.rs once (its cable growing, its
// light about 1 s off), T3 is tracked at once and the chip's ✕ comes 0.6 s after cp's picture: src/cp2.rs (cp back as it
// stands) lit in the ✕'s frame, drawn lit, listed and counted by the chips until 2 s after that frame and gone from all three
// 0.3 s after it; (b) RAM's untrack with the picture of ssh's one write of src/n2.rs (0.3 s old) in the same turn: lit in
// that frame, the same; (c) as (a) in the whole space's view (tree.js: T1's rows drawn plain while T3 is tracked, so
// src/cp2.rs has a row the narrowing's start doesn't light: its light stays to come). Fails on cae6558a and 0de7b4f5 ((a, c)
// still lit 0.3 s after its Row life; (b) gone before it). (d) A row the turn doesn't light (rg's read just taken at the
// ✕, rg staying): lit when its ripple arrives, its Row life from that light (fails on cae6558a: lit at once).
if (on(24)) {
  const CP2 = "1@5/cp", N2 = "src/n2.rs";
  const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
  const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
  const look = (v, m, p) => {
    const k = m.L?.rowOf?.get(p), n = k === undefined ? null : S.tree(v).all.find(x => S.idOf(x) === `row:${k}`);
    if (!n) return null;
    const all = walk(n);
    return { frame: all.map(x => x.ops?.find(o => o[0] === "border_color")?.[1]).find(Boolean) ?? null, icons: all.map(x => x.ops?.find(o => o[0] === "src")?.[1]).filter(Boolean).map(x => String(x).split("/").pop().replace(".svg", "")) };
  };
  const litIn = (L, c) => Boolean(L) && String(L.frame).startsWith(c) && L.icons.some(i => i === "eye" || i === "pencil" || i === "plus");
  // (The chips' count of written files, the write and new chips together.)
  const wrote = v => { const c = counts(v); return (c.write ?? 0) + (c.new ?? 0); };
  for (const how of ["a", "c", "b"]) {
    if (!part(how)) continue;
    const what = how === "a" ? "24a the ✕ 0.6 s after a new command's write, its light still behind its cable" : how === "c" ? "24c the same in the whole space's view (T1's rows drawn plain while T3 is tracked)" : "24b RAM's untrack with ssh's write in the same turn's picture";
    const path = how === "b" ? N2 : "src/cp2.rs";
    const { w, all, m } = await open("layout", { shared: { "comet.rowlife": 2 } });
    if (how === "c") S.call(w.root, "event", cx => m.filters.setDead("gray", cx));
    let o = {};
    const mk = (s, T) => {
      const p = scene(s, T, { rg: true }); p.alerts = []; p.unseen = 0; p.outside = [];
      p.procs = p.procs.map(x => x.id === SSH ? { ...x, at: "src/t1.rs", files: x.files.filter(f => f[0] !== KEY), places: x.places.filter(f => f[0] !== KEY) } : x);
      if (o.cpAt != null && T >= o.cpAt) {
        const t = o.cpAt - 10, first = T < o.cpAt + 1;
        p.procs.push(proc(CP2, "cp", { terminal: T1, argv: ["cp", "a", path], started: o.cpAt - 20, at: path, files: [[path, 1, t]], places: first ? [[path, "write", t]] : [] }));
        p.files.push(entry(path, [row(CP2, "write", t)]));
      }
      if (o.n2At != null && T >= o.n2At) {
        const t = o.n2At - 300, first = T < o.n2At + 1;
        p.procs = p.procs.map(x => x.id === SSH ? { ...x, files: [...x.files, [N2, 1, t]], places: first ? [...x.places, [N2, "write", t]] : x.places } : x);
        p.files.push(entry(N2, [row(SSH, "write", t)]));
      }
      return p;
    };
    const frames = async ms => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(mk(w.seq, H().clock)); } await all(50); } };
    await frames(1500);
    assert(m.L?.rowlife === 2, `(${what}: Row life 2 s: ${m.L?.rowlife})`);
    const sshC = rowOf(m, "src/t1.rs")?.color;
    if (how !== "b") {
      o = { cpAt: H().clock }; w.seq++; w.core.push(mk(w.seq, H().clock)); await all(10);
      const c0 = m.flow.byId.get(CP2);
      assert(c0 && !c0.grown && m.flow.lightWaits(m.flow.now).has(m.L.rowOf.get(path)), `(${what}: cp's cable growing, src/cp2.rs's light on its way)`);
      await dropOnButton(all);
      assert(m.tracked()?.terminal === T3 && (how === "c" ? rowOf(m, path) && !rowOf(m, path).live : look(w.root, m, path) === null), `(${what}: T3 tracked, cp hidden${how === "c" ? ", its row drawn plain" : ""})`);
      await all(550);
      const r0 = m.flow.lit.get(path);
      assert(r0 && r0.at > m.flow.now, `(${what}: src/cp2.rs's kept light still to come at the ✕: ${r0 ? r0.at - m.flow.now : "none"} ms)`);
      await w.click("top-track-x");
    } else {
      await dropOnButton(all); await frames(1000);
      o = { n2At: H().clock }; S.setShared("comet.track", null); w.seq++; w.core.push(mk(w.seq, H().clock)); await all();
    }
    assert(!m.tracked(), `(${what}: untracked)`);
    const F0 = m.flow.now, cC = rowOf(m, path)?.color ?? sshC, L0 = look(w.root, m, path), n0 = wrote(w.root);
    assert(litIn(L0, cC), `${what}: ${path} lit in that frame, at once (${JSON.stringify(L0)})`);
    const seen = [];
    for (let t = 0; t < 2600; t += 50) {
      if (t % 250 === 0 && t > 0) { w.seq++; w.core.push(mk(w.seq, H().clock)); }
      await all(50);
      seen.push({ t: m.flow.now - F0, lit: litIn(look(w.root, m, path), cC), listed: idsIn(w.root).includes(`files-row:${path}`), n: wrote(w.root) });
    }
    const early = seen.filter(x => x.t <= 1800), late = seen.filter(x => x.t >= 2300);
    const say = a => a.filter((x, i) => i % 4 === 0).map(x => `${x.t}:${x.lit ? "lit" : "-"}${x.listed ? "+l" : ""} ${x.n}`).join(" ");
    assert(early.every(x => x.lit && x.listed && x.n === n0), `${what}: drawn lit, listed and counted (${n0} written) for its Row life from that frame (gone early before: ${say(seen)})`);
    // ((c) The whole space's view lists a file whose row life ran out as the plain map has it: there, gone from the lit rows
    // and the chips.)
    assert(late.length && late.every(x => !x.lit && (how === "c" || !x.listed) && x.n === n0 - 1), `${what}: gone, from the files Inspector and the chips too, 0.3 s after its Row life from that frame (cae6558a: ${say(seen)})`);
    noErrors(w);
  }
  // (d) A row the turn doesn't light: rg's (staying) read of src/new4.rs just taken at the ✕, its ripple on its way: lit
  // when its ripple arrives, its Row life from then, not brought forward to the ✕'s frame.
  if (part("d")) {
    const what = "24d rg's read just taken at the ✕ (a staying process's ripple on its way)", P = "src/new4.rs";
    const { w, all, m } = await open("layout", { shared: { "comet.rowlife": 2 } });
    let at = null;
    const mk = (s, T) => {
      const p = scene(s, T, { rg: true }); p.alerts = []; p.unseen = 0; p.outside = [];
      p.procs = p.procs.map(x => x.id === SSH ? { ...x, at: "src/t1.rs", files: x.files.filter(f => f[0] !== KEY), places: x.places.filter(f => f[0] !== KEY) } : x);
      if (at !== null && T >= at) { const t = at - 30, first = T < at + 1; p.procs = p.procs.map(x => x.id === RG ? { ...x, files: [...x.files, [P, 1, t]], places: first ? [...x.places, [P, "read", t]] : x.places } : x); p.files.push(entry(P, [row(RG, "read", t)])); }
      return p;
    };
    const frames = async ms => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(mk(w.seq, H().clock)); } await all(50); } };
    await frames(1500); await dropOnButton(all); await frames(1000);
    const rgC = rowOf(m, "src/t3.rs")?.color;
    at = H().clock; w.seq++; w.core.push(mk(w.seq, H().clock)); await all(10);
    assert(m.tracked()?.terminal === T3 && m.flow.lightWaits(m.flow.now).has(m.L.rowOf.get(P)), `(${what}: T3 tracked, the light on its way before the ✕)`);
    await w.click("top-track-x");
    assert(!m.tracked(), `(${what}: untracked)`);
    const F0 = m.flow.now, seen = [];
    for (let t = 0; t < 3000; t += 50) {
      if (t % 250 === 0 && t > 0) { w.seq++; w.core.push(mk(w.seq, H().clock)); }
      await all(50);
      seen.push({ t: m.flow.now - F0, lit: litIn(look(w.root, m, P), rgC), listed: idsIn(w.root).includes(`files-row:${P}`), n: counts(w.root).read });
    }
    const on = seen.find(x => x.lit)?.t, say = a => a.filter((x, i) => i % 4 === 0).map(x => `${x.t}:${x.lit ? "lit" : "-"}${x.listed ? "+l" : ""} ${x.n}`).join(" ");
    assert(Number.isFinite(on) && on >= 150, `${what}: lit when its ripple arrives, not in the ✕'s frame (cae6558a: ${say(seen)})`);
    const n1 = seen.find(x => x.t === on).n;
    assert(seen.filter(x => x.t >= on && x.t <= on + 1800).every(x => x.lit && x.listed && x.n === n1), `${what}: lit, listed and counted for its Row life from its light (${say(seen)})`);
    assert(seen.some(x => x.t >= on + 2300) && seen.filter(x => x.t >= on + 2300).every(x => !x.lit && !x.listed && x.n === n1 - 1), `${what}: gone 0.3 s after its Row life from its light (${say(seen)})`);
    noErrors(w);
  }
  pass("24: a row lit at a turn lives its Row life from the frame that lit it: a returning command's row whose light was still behind its cable (in the whole space's view too), and ssh's write in the turn's own picture, lit, listed and counted for Row life from that frame and gone after it; a staying process's row, lit when its ripple arrives, from that light");
}

// ---- 25. ((FIX-2Ce, items 7-10; REV-TRACK-2Ci's issues 1, 2, 3 and 5) a pinned Init's words, as drawn -------------------
// (The route the words name was the end of every sentence, and the hint line cuts from the end (look.js fit): a 900 px pane
// lost all of it, the layout below about 1,880 px its end; after a close the view shows no space, and its "…" still had
// the pin's row, which read the view's leftover word and whose click did nothing it said.) Init watched all the time
// (comet's pin), T4 recorded; read from the hint line as drawn (hint-text): (a) item 7, the layout at 1,512 px: the ✕'s words
// draw the route whole, no "on Init" (the view shows Init); after its Q the note draws the step that works first whole
// (show Init, then … › Watched all the time); (p) a docked pane with company at 565, 754 and 900 px ((FIX-2Ci, item 3) the
// widths RAM docks it at on his Mac and PC, and 900): its ✕'s words, Init's alone, draw the route whole;
// (h) a lone pane at 900 px: after its ✕ (it stays, showing nothing) the note as (a)'s. (m) item 8, the lead's call: after
// the layout's Q and after a lone pane's ✕, the "…" menu has no pin's row; following the words, Init shown (its tab), the
// row is there, on, and its click asks comet-core to stop. (u) item 9, probe U: the layout on Init, a docked pane on rift;
// the pin turned off ("…" › Watched all the time): comet.open's Init no longer watched all the time at the answer; then
// comet-core 600 ms slow to close, Q, ← RAM 120 ms on: comet.open lists Init no more (RAM's icon and Close every comet count
// by it), and the pane's words on Init's tab say nothing of watched all the time, then and 3 s on. (t) item 10: the layout
// on rift, comet-core not recording Init (its tab has no ✕), a click on a ✕ drawn before: the hint line says so, nothing
// of watched all the time. Each fails on cae6558a.
if (on(25)) {
  const ALWAYS = [MACID], ROUTE = "Init is watched all the time (\u2026 \u203a Watched all the time stops that)",
    STEP = "Init is watched all the time (show Init, then \u2026 \u203a Watched all the time stops that)";
  const drawn = v => text(byIdIn(v, "hint-text"));
  const solo = { id: "sp-solo", index: 2, name: "solo", named: false, folder: "/x/solo", machine: null, branch: null, active: true, status: null, tabs: [{ id: "tbS", index: 1, name: "1", active: true }] };
  // (The "…" menu opened: whether it lists the pin's row; then shut.)
  const menuHasPin = async (w, all) => {
    const m = w.monitor();
    if (!w.byId("comet-menu-overflow")) await w.click("top-overflow");
    await all();
    const items = m.menu?.kind === "overflow" ? m.menu.items : null, rows = idsIn(w.root).filter(x => /^menu-\d+$/.test(x)).map(x => text(w.byId(x)));
    assert(items && items.length, `(25: the "…" menu opened: ${JSON.stringify(rows)})`);
    const has = items.some(x => x.id === "top-mark") || rows.some(r => r.startsWith("Watched all the time"));
    S.call(w.root, "event", cx => m.closeMenu(cx)); await all();
    return { has, rows };
  };
  // (Following the words: Init shown through its tab, then "…" › Watched all the time: there, on; its click turns it off.)
  const follow = async (w, all, what) => {
    const m = w.monitor();
    await w.click("top-tab-name:mac"); await all(); await all(50); await all(50);
    assert(m.space?.id === MACID, `(${what}: Init shown again through its tab: ${m.space?.id})`);
    const id = await w.viaMore("top-mark"), it = (m.menu?.items ?? []).find(x => x.id === "top-mark");
    assert(it && it.state === "on" && text(w.byId(id)).startsWith("Watched all the time"), `${what}: Init shown, "\u2026" has "Watched all the time", on (${it?.state} | ${text(w.byId(id))})`);
    await w.click(id); await all(); await all(50);
    assert(w.core.calls.some(c => c.join(" ") === `always ${MACID} off`) && !w.core.always.has(MACID), `${what}: its click has comet-core stop watching Init all the time (${JSON.stringify([...w.core.always])})`);
  };
  if (part("a") || part("m")) {
    const w = await world({ pics: [scene(0, START)], size: [1512, 982], claim: false, always: ALWAYS, panes: [TERM(1), TERM(3), TERM4], focused: FOCUS, shared: { "comet.mark": { space: MACID, at: 1 } } });
    const all = draws(w, []), m = w.monitor();
    w.views = [w.root];
    await all(10); await all(10);
    await initWatched(w, w.root, all, "25a");
    const words = await hoverWords(w, w.root, "top-close", all);
    if (part("a")) assert(m.winW === 1512 && words.includes(ROUTE) && !words.includes("on Init"), `25a: the layout's ✕'s words at 1,512 px draw the route whole, no "on Init" (cae6558a: "${words}")`);
    await w.click("top-close"); await all(); await all(50);
    assert(!m.space && !offAsked(w), `(25a: the layout's Q: no space shown, T4 kept)`);
    if (part("a")) assert(drawn(w.root).includes(STEP), `25a: after the layout's Q at 1,512 px the note draws the step that works first, whole (cae6558a: "${drawn(w.root)}")`);
    if (part("m")) {
      const { has, rows } = await menuHasPin(w, all);
      assert(!has, `25m: after the layout's Q (no space shown) the "\u2026" menu has no pin's row (cae6558a: ${JSON.stringify(rows)})`);
      // (A "…" menu drawn before the space went still has the row: its click asks nothing and says what works.)
      const asked = w.core.calls.length;
      S.call(w.root, "event", cx => m.mark(cx)); await all();
      assert(!w.core.calls.slice(asked).some(c => c[0] === "always") && drawn(w.root).startsWith("No space is shown: show one, then"), `25m: the pin's click with no space shown asks nothing and says what works (cae6558a: "${drawn(w.root)}")`);
      await follow(w, all, "25m (the layout)");
    }
    noErrors(w);
  }
  // (p) A docked pane on Init with company (its ✕ closes it), ((FIX-2Ci, item 3; REV-FIX-2Ce's issue 3) as wide as RAM docks
  // it, 565 px on his Mac and 754 on his PC, and 900 px: Init's words alone (the line's right end says what the click does),
  // the route whole in them. Fails on 139fa391 at 565 px ("Close this pane · Init is watched all the time (…").)
  // ((FIX-2Cm, item 6; REV-FIX-2Ci's issue 7) And whole at 540 px, so they have a few characters to spare at 565 (FIX-2Ci's
  // filled 565 exactly: "… stops i…" at 563). Fails on e031d459 at 540 px.)
  for (const W of [540, 565, 754, 900]) {
    if (!part("p")) break;
    const w = await world({ pics: [scene(0, START)], size: [W, 800], claim: false, always: ALWAYS, props: { dock: "tok1" }, panes: [TERM(1), PANE, TERM(3), TERM4], focused: FOCUS,
      shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    S.inPane(w.root, "p50");
    w.views = [w.root];
    const all = draws(w, []), m = w.monitor();
    await all(10); await all(10);
    await initWatched(w, w.root, all, `25p-${W}`);
    const x = byIdIn(w.root, "top-close");
    w.fire(x, "on_hover", true); await all();
    const words = text(byIdIn(w.root, "hint-text")), right = text(byIdIn(w.root, "comet-hint")).slice(words.length);
    w.fire(byIdIn(w.root, "top-close"), "on_hover", false); await all();
    assert(m.form === "pane" && m.winW === W && words === KEPT_PANE && !words.includes("on Init") && right.includes("close it"),
      `25p: a docked pane's ✕'s words at ${W} px draw Init's words alone and whole, the route in them, no "on Init", the line's right end saying what the click does (139fa391: "${words}" | "${right}")`);
    noErrors(w);
  }
  // (h, and m in a pane) A pane alone in its space's only tab on Init, 900 px wide: its ✕ leaves it standing, showing nothing.
  if (part("h") || part("m")) {
    const w = await world({ spaces: [riftSpace({ active: false }), solo], pics: [scene(0, START)], size: [900, 800], claim: false, always: ALWAYS, props: { dock: "tok1" },
      panes: [TERM(1), TERM(3), TERM4, { ...PANE, tab: "tbS" }], focused: FOCUS, shared: { "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 } } } });
    S.inPane(w.root, "p50");
    w.views = [w.root];
    const all = draws(w, []), m = w.monitor();
    await all(10); await all(10);
    await initWatched(w, w.root, all, "25h");
    S.call(w.root, "event", cx => m.nav.close(cx));
    await all(); await all(300);
    assert(!H().dead.has(w.root) && !m.space, `(25h: the lone pane stays, showing nothing)`);
    if (part("h")) assert(drawn(w.root).includes(STEP), `25h: after a lone pane's ✕ at 900 px the note draws the step that works first, whole (cae6558a: "${drawn(w.root)}")`);
    if (part("m")) {
      const { has, rows } = await menuHasPin(w, all);
      assert(!has, `25m: after a lone pane's ✕ (no space shown) its "\u2026" menu has no pin's row (cae6558a: ${JSON.stringify(rows)})`);
      await follow(w, all, "25m (a lone pane)");
    }
    noErrors(w);
  }
  // (u) Probe U: the pin turned off, then a slow close, Q, ← RAM.
  if (part("u")) {
    const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, always: ALWAYS, panes: [TERM(1), PANE, TERM(3), TERM4], focused: FOCUS,
      shared: { "comet.mark": { space: MACID, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT, at: 1 } } } });
    const v = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
    w.views = [w.root, v];
    const all = draws(w, [v]);
    await all(10); await all(10);
    await initWatched(w, w.root, all, "25u");
    const listed = () => (w.h.shared.get("comet.open")?.spaces ?? []).map(x => `${x.id === RIFT ? "rift" : x.id}${x.always === true ? "*" : ""}`);
    assert(listed().includes("mac*"), `(25u: comet.open says Init is watched all the time: ${JSON.stringify(listed())})`);
    const id = await w.viaMore("top-mark"); await w.click(id); await all(); await all(50);
    assert(w.core.calls.some(c => c.join(" ") === `always ${MACID} off`) && !w.core.always.has(MACID) && w.monitor().always === false, `(25u: the pin turned off: ${JSON.stringify([...w.core.always])})`);
    assert(listed().includes("mac") && !listed().includes("mac*"), `25u: at the pin's answer comet.open's Init is no longer watched all the time (cae6558a: ${JSON.stringify(listed())})`);
    w.core.sleep.close = 600;
    await w.click("top-close");
    await S.advance(120); await all();
    await w.click("top-back"); await S.closeCopy(w.root);
    w.views = [v];
    const all2 = draws({ root: v }, []);
    await all2(10); await all2(10);
    const tabWords = async () => { const n = byIdIn(v, "top-tab:mac"); if (!n) return "(no Init tab)"; w.fire(n, "on_hover", true); await all2(); const t = text(byIdIn(v, "hint-text")); w.fire(byIdIn(v, "top-tab:mac"), "on_hover", false); await all2(); return t; };
    const now = { open: listed(), words: await tabWords() };
    await S.advance(3000); await all2(10);
    const later = { open: listed(), words: await tabWords() };
    assert([now, later].every(x => !x.open.some(y => y.startsWith("mac")) && !x.words.includes("watched all the time")),
      `25u: after Q and ← RAM, comet.open lists Init no more (RAM's icon and Close every comet count by it), and the pane's words on Init's tab say nothing of watched all the time, then and 3 s on (cae6558a: ${JSON.stringify([now, later])})`);
    noErrors(w);
  }
  // (t) Item 10: a click on a ✕ drawn before Init's tab lost it, comet-core no longer recording Init.
  if (part("t")) {
    const { w, all, m } = await open("layout");
    await all(50);
    const tab = m.tabsNow().find(x => x.mac);
    assert(tab && !tab.close && !tab.always && !(w.h.shared.get("comet.open")?.spaces ?? []).some(x => x.id === MACID), `(25t: comet-core records no Init: its tab has no ✕: ${JSON.stringify(tab)})`);
    S.call(w.root, "event", cx => m.tabClose(MACID, cx)); await all();
    const said = drawn(w.root);
    assert(said.includes("no longer records Init") && !said.includes("watched all the time"), `25t: a ✕ drawn before on an Init comet-core no longer records says so, nothing of watched all the time (cae6558a: "${said}")`);
    noErrors(w);
  }
  pass("25: a pinned Init's words as drawn: the route whole right after \"Init is watched all the time\" in the layout's \u2715 at 1,512 px, and in a docked pane's, Init's words alone, at 540, 565, 754 and 900 px, no \"on Init\" there; after a close (no space shown) the step that works first, whole, and no pin's row in \"\u2026\", the route then working; comet.open's word from the pin's answer, so a Q and \u2190 RAM right after leave Init unlisted; a stale \u2715 on an Init no longer recorded says so");
}

// ---- 26-27. ((FIX-2Ci, items 1 and 2; REV-FIX-2Ce's issues 1 and 2) two processes touching one row at a turn ---------------
// (Sparse scenes: each process touches a file only when the scene says, so no row is touched again in every picture.) SP.pic:
// picture SEQ at T of the touches EV ([id, path, kind, t], those up to T), RUN the processes running (ssh on T1, rg on T3):
// each one's files and trail (its newest touch of each path), its places (its touches after PREV, the picture before's time),
// each touched path's entry.
const SP = {};
SP.kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
SP.walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of SP.kidsOf(n)) SP.walk(k, out); return out; };
SP.look = (v, m, p) => {
  const k = m.L?.rowOf?.get(p), n = k === undefined ? null : S.tree(v).all.find(x => S.idOf(x) === `row:${k}`);
  if (!n) return null;
  const all = SP.walk(n);
  return { frame: all.map(x => x.ops?.find(o => o[0] === "border_color")?.[1]).find(Boolean) ?? null,
    icons: all.map(x => x.ops?.find(o => o[0] === "src")?.[1]).filter(Boolean).map(x => String(x).split("/").pop().replace(".svg", "")) };
};
SP.pic = (seq, T, prev, ev, run) => {
  const NAMES = { [SSH]: ["ssh", T1, ["ssh", "pc"]], [RG]: ["rg", T3, ["rg", "int", "."]], [SLEEP]: ["sleep", T3, ["sleep", "10"]] }, seen = ev.filter(e => e[3] <= T && run.includes(e[0]));
  const procs = run.map(id => {
    const [name, terminal, argv] = NAMES[id], mine = seen.filter(e => e[0] === id).sort((a, b) => a[3] - b[3]), newest = new Map();
    for (const e of mine) newest.set(e[1], e);
    const files = [...newest.values()].map(e => [e[1], 1, e[3]]);
    const pr = proc(id, name, { terminal, argv, started: START - 60_000, at: mine.at(-1)?.[1] ?? null, files, places: mine.filter(e => prev === null || e[3] > prev).map(e => [e[1], e[2], e[3]]) });
    pr.trail = mine.map(e => [e[1], e[3]]);
    return pr;
  });
  // (Each process's who row of a path: its newest kind and time, and each kind's newest time.)
  const by = new Map();
  for (const e of [...seen].sort((x, y) => x[3] - y[3])) { const m = by.get(e[1]) ?? new Map(), w = m.get(e[0]) ?? [e[0], e[2], 1, e[3], {}]; w[1] = e[2]; w[3] = e[3]; w[4] = { ...w[4], [e[2]]: e[3] }; m.set(e[0], w); by.set(e[1], m); }
  const files = [...by].map(([path, m]) => entry(path, [...m.values()])).concat([{ path: "src", folder: true, score: 1 }, { path: "notes", folder: true, score: 1 }]);
  return { comet: 1, kind: "picture", seq, at: T, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 };
};
// (A world on rift in the layout with the sparse scene: TAKE(more, run) a picture now, MORE's touches [id, path, kind, dt]
// at now + dt; FRAMES(ms) a frame every 50 ms, a picture every 250 ms. ((FIX-2Cm) SH: shared values to start with.)
SP.open = async (run0, sh = {}) => {
  const ev = [], st = { run: run0, prev: START };
  const w = await world({ pics: [SP.pic(0, START, null, ev, run0)], size: [1800, 1100], history: "off", claim: false, panes: [TERM(1), TERM(3)], focused: FOCUS, shared: { ...sh } });
  w.views = [w.root];
  const all = draws(w, []), m = w.monitor();
  await all(10); await all(10);
  // ((FIX-2Cs) PATCH(pic, T): the picture changed before it's sent (a touch in its who rows a picture before its place).)
  const take = (more = [], run = st.run, patch = null) => { st.run = run; const T = H().clock; for (const e of more) ev.push([e[0], e[1], e[2], T + e[3]]); w.seq = (w.seq ?? 0) + 1; const p = SP.pic(w.seq, T, st.prev, ev, st.run); if (patch) patch(p, T); w.core.push(p); st.prev = T; };
  const frames = async ms => { for (let t = 0; t < ms; t += 50) { if (t % 250 === 0) take(); await all(50); } };
  return { w, all, m, take, frames };
};
// ((FIX-2Cm, item 5) Path P's files Inspector row as drawn: its name's colour and each kind's icon colour ("name;read:#..,write:#.."),
// "-" when not listed.)
const filesLook = (v, p) => { const all = S.tree(v).all, col = n => { const c = n ? SP.walk(n).map(x => x.ops?.find(o => o[0] === "text_color")?.[1]).find(Boolean) : null; return c ? String(c).slice(0, 7) : "?"; };
  const nm = all.find(x => S.idOf(x) === `files-name:${p}`); if (!nm) return "-";
  return `${col(nm)};${["read", "write", "new"].map(k => { const n = all.find(x => S.idOf(x) === `files-kind:${p}:${k}`); return n ? `${k}:${col(SP.kidsOf(n)[0] ?? n)}` : null; }).filter(Boolean).join(",")}`; };
const shownOf = (v, m, p, c) => { const L = SP.look(v, m, p); return { drawn: L !== null, lit: Boolean(L) && String(L.frame).startsWith(c) && L.icons.some(i => i === "eye" || i === "pencil" || i === "plus"),
  eye: Boolean(L) && L.icons.includes("eye"), pencil: Boolean(L) && L.icons.includes("pencil"), frame: L ? String(L.frame).slice(0, 7) : null }; };

// ---- 26. ((FIX-2Ci, item 1; REV-FIX-2Ce's issue 1, probe 96) a staying process's touch a leaving one's ripple stands for -----
// (One ripple a row, the newest touch's: rg read src/plain.rs and ssh wrote it 18 ms later, so the row's ripple was ssh's; at
// the narrowing's start ("rg" typed 10 ms after that picture) the ripple went with ssh and nothing held the row for rg: it was
// drawn lit in rg's look in the key's frame, rg's cable at 0 and 600 ms from landing, 👁 counting it a second later.) The
// ripple holds the row's light for every touch it stands for, and hands it on when it goes with its process: as it would
// arrive, no sooner than the staying one's cable lands. ssh writes src/t1.rs, rg reads src/t3.rs; against the same pictures
// with nothing typed, every frame for 1.5 s after the key: (g) rg running all along; (n) rg's first picture is that one, its
// cable just born; (p) rg's read in one picture, ssh's write 100 ms later in the next, rg's ripple still on its way (ssh's
// replaces it); (o) the mirror, rg's read the newer, "ssh" typed: src/plain.rs not on the tree before the never-narrowed view
// has it, not drawn lit before it lights it nor before the staying one's cable lands, then lit in its look alone (rg's read
// or ssh's write); the files Inspector lists it, and the chip of its kind counts it, exactly while it's drawn lit; the other
// chip nothing of the process that left. (s) "ssh|rg" typed (sleep leaves; ssh's earlier write of it drawn), (f) "rg" typed and
// taken back before a frame: every frame as the never-narrowed view's. (q) rg's read newer than ssh's write (rg's ripple
// stands for ssh's), "rg" typed and cleared 100 ms on: at the clear ssh's write drawn at once (it comes back as it stands),
// rg's read with its ripple. ((FIX-2Cm, item 5) (w) as n, ssh writing it again in the next picture 100 ms on, its new ripple
// replacing the one that stood for rg's read: the same; REV-FIX-2Ci's U5, no carry, lit rg's read at +276 ms, its cable at
// 0.44. (c) as g, ssh writing five other files just before, so its write of the row is past the ripple caps: the same; U2.)
// Each fails on 139fa391 (g, n, p, o: lit or on the tree ahead of the never-narrowed view; s, f:
// drawn otherwise than it; q: not drawn at the clear).
if (on(26)) {
  const P = "src/plain.rs";
  for (const how of ["g", "n", "p", "o", "s", "f", "q", "w", "c"]) {
    if (!part(how)) continue;
    // (BORN: rg's first picture is the one with src/plain.rs. NEWER: the process whose touch of it is the newer (its ripple's).)
    const runs = {}, both = how === "s" ? [SSH, RG, SLEEP] : [SSH, RG], born = how === "n" || how === "f" || how === "w", newer = how === "q" || how === "o" ? RG : SSH;
    for (const typed of [false, true]) {
      const { w, all, m, take, frames } = await SP.open(born ? [SSH] : both);
      const beat = () => take([[SSH, "src/t1.rs", "write", -50], ...(born ? [] : [[RG, "src/t3.rs", "read", -40]])]);
      // ((s) ssh's earlier write of src/plain.rs drawn lit before.)
      take([[SSH, "src/t1.rs", "write", -50], ...(born ? [] : [[RG, "src/t3.rs", "read", -40]]), ...(how === "s" ? [[SSH, P, "write", -45]] : [])]); await all(50); await frames(950); beat(); await all(50); await frames(450);
      const X = H().clock;
      if (how === "p") { take([[RG, P, "read", -40]]); await all(50); await all(50); take([[SSH, P, "write", -20]]); await all(10); }
      // ((FIX-2Cm, item 5; REV-FIX-2Ci's U5, probe 88) (w) ssh writes it again in the next picture, 100 ms on: its new ripple
      // replaces its first, which stood for rg's read, and must stand for it too.)
      else if (how === "w") { take([[RG, P, "read", -48], [SSH, P, "write", -30]], both); await all(50); await all(50); take([[SSH, P, "write", -20]]); await all(10); }
      // ((FIX-2Cm, item 5; REV-FIX-2Ci's U2) (c) as g, ssh writing five other files just before: its write of src/plain.rs is
      // past the ripple caps (no ripple: one light a row), and that light holds the row for rg's read too.)
      else if (how === "c") { take([[SSH, "src/c1.rs", "write", -60], [SSH, "src/c2.rs", "write", -58], [SSH, "src/c3.rs", "write", -56], [SSH, "src/c4.rs", "write", -54], [SSH, "src/c5.rs", "write", -52], [RG, P, "read", -48], [SSH, P, "write", -30]], both); await all(10); }
      else if (newer === RG) { take([[SSH, P, "write", -48], [RG, P, "read", -30]]); await all(10); }
      else { take([[RG, P, "read", -48], [SSH, P, "write", -30]], both); await all(10); }
      const F = m.flow, k = m.L.rowOf.get(P), c0 = F.byId.get(RG);
      assert(k !== undefined && F.lightWaits(F.now).has(k) && (how === "c" ? !F.ripples.some(r => r.key === k) : F.ripples.some(r => r.key === k && r.by === newer)) && (born ? c0 && !c0.grown && c0.g < 0.1 : c0?.grown),
        `(26${how}: src/plain.rs's one ripple ${newer === RG ? "rg" : "ssh"}'s, on its way; rg's cable ${born ? "just born" : "grown"}: ${JSON.stringify(c0 && { g: c0.g, grown: c0.grown })})`);
      const type = q => S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText(q, cx); m.filters.typeKey({ key: "escape" }, cx); });
      const rgC = F.byId.get(RG)?.color, sshC = F.byId.get(SSH)?.color;
      if (typed) { if (how === "f") S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("rg", cx); m.filters.setText("", cx); m.filters.typeKey({ key: "escape" }, cx); }); else type(how === "s" ? "ssh|rg" : how === "o" ? "ssh" : "rg"); }
      await w.frame();
      const seen = [];
      const snap = () => { const L = shownOf(w.root, m, P, how === "s" || how === "f" || how === "o" ? sshC : rgC), c = counts(w.root), cb = F.byId.get(how === "o" ? SSH : RG); seen.push({ rel: F.now - X, ...L, ssh: L.frame === String(sshC).slice(0, 7), listed: idsIn(w.root).includes(`files-row:${P}`), read: c.read, write: c.write, grown: Boolean(cb?.grown) }); };
      snap();
      for (let t = 0; t < 1500; t += 50) {
        if (t % 250 === 0 && t > 0) take();
        if (how === "q" && typed && t === 100) { type(""); await w.frame(); seen.clear = seen.length; snap(); }
        await all(50); snap();
      }
      if (typed && how !== "f" && how !== "q") assert(m.filters.good === (how === "s" ? "ssh|rg" : how === "o" ? "ssh" : "rg") && (m.L?.comets ?? []).some(c => c.id === (how === "o" ? SSH : RG)), `(26${how}: the search shows ${how === "o" ? "ssh" : "rg"}: ${m.filters.good})`);
      runs[typed ? "t" : "c"] = seen;
      noErrors(w);
    }
    const say = a => a.filter((x, i) => i % 3 === 0).slice(0, 12).map(x => `${Math.round(x.rel)}:${x.lit ? (x.eye ? "eye" : "lit") : x.drawn ? "plain" : "-"}${x.pencil ? "+pencil" : ""}${x.listed ? "+listed" : ""} 👁${x.read} ✏${x.write}${x.grown ? "" : " (cable growing)"}`).join(", ");
    const T = runs.t, Cn = runs.c, C = Cn.find(x => x.drawn && (x.eye || x.pencil))?.rel;
    assert(Number.isFinite(C), `(26${how}: the never-narrowed view lights src/plain.rs: ${say(Cn)})`);
    if (how === "s" || how === "f") {
      const off = T.map((x, i) => Cn[i] && (x.drawn !== Cn[i].drawn || x.lit !== Cn[i].lit || x.eye !== Cn[i].eye || x.pencil !== Cn[i].pencil || x.listed !== Cn[i].listed || x.read !== Cn[i].read || x.write !== Cn[i].write) ? x : null).filter(Boolean);
      assert(!off.length, `26${how} ${how === "s" ? "\"ssh|rg\" typed, both staying in view" : "\"rg\" typed and taken back before a frame"}: every frame as the never-narrowed view's (${say(off)}; never narrowed: ${say(Cn)})`);
      continue;
    }
    if (how === "q") {
      const after = T.slice(T.clear), Ce = Cn.find(x => x.eye)?.rel, bad = after.filter(x => !x.drawn || !x.pencil || (x.rel < Ce ? x.eye || !x.ssh : x.rel > Ce + 60 && !x.eye));
      assert(Number.isFinite(T.clear) && Number.isFinite(Ce) && !bad.length, `26q "rg" typed, then cleared 100 ms on: from the clear's frame src/plain.rs drawn with ssh's write in ssh's colour (it comes back as it stands), rg's read no sooner than the never-narrowed view draws it (+${Ce} ms), then (${say(bad.length ? bad : after)})`);
      continue;
    }
    // ((o) the mirror: "ssh" typed, ssh's the older touch, rg's the ripple: ssh's write held, rg's read gone with rg.)
    const stay = how === "o" ? "ssh" : "rg", Cd = Cn.find(x => x.drawn)?.rel ?? Infinity;
    const early = T.filter(x => (x.lit && (x.rel < C || !x.grown)) || (x.drawn && x.rel < Cd)), lit = T.filter(x => x.lit), G0 = T.find(x => x.grown)?.rel ?? Infinity;
    assert(!early.length, `26${how} "${stay}" typed 10 ms after ${how === "p" ? "ssh's write on src/plain.rs replaced rg's read's ripple" : how === "o" ? "the picture in which rg's read of src/plain.rs came after ssh's write" : "the picture in which ssh's write on src/plain.rs came after rg's read"}: the row not on the tree before the never-narrowed view has it (+${Math.round(Cd)} ms), nor lit before it lights it (+${Math.round(C)} ms) or before ${stay}'s cable lands (139fa391: ${say(T)})`);
    assert(lit.length && lit[0].rel <= Math.max(C, G0) + 60 && T.at(-1).lit && lit.every(x => how === "o" ? x.pencil && !x.eye : x.eye && !x.pencil), `26${how}: then lit in ${stay}'s look, its ${how === "o" ? "write" : "read"} alone, once both have come (${say(T.slice(-6))})`);
    const base = born ? 0 : 1, off = T.filter(x => x.listed !== x.lit || (how === "o" ? x.read !== 0 || x.write !== base + (x.lit ? 1 : 0) : x.read !== base + (x.lit ? 1 : 0) || x.write !== 0));
    assert(!off.length, `26${how}: at every frame the files Inspector lists src/plain.rs, and ${how === "o" ? "✏" : "👁"} counts it, exactly while the tree draws it lit, ${how === "o" ? "👁" : "✏"} counting nothing of the process that left (139fa391: ${say(off)})`);
  }
  pass("26: a staying process's touch that a leaving one's ripple stands for (one ripple a row, the newest touch's, in the same picture or the next) holds its row at the narrowing's start: lit no sooner than a view never narrowed lights it and than its own cable lands, listed and counted exactly while drawn lit; a search that keeps both, and one typed and taken back before a frame, change nothing; a process coming back has its part of such a row drawn at once");
}

// ---- 27. ((FIX-2Ci, item 2; REV-FIX-2Ce's issue 2, probe 90) at the ✕, a row the staying process reads for the first time -----
// (rg's first read of src/shared.rs, taken while T3 was tracked, its ripple on its way; ssh writes it: at the ✕ the row waited
// for rg's ripple, left out of the tree about 250 ms, while the files Inspector listed it, rg's read with it, and 👁 counted
// that read 400 ms before the tree drew it.) The row's look has a part of ssh's, which is drawn as it stands: it shows in the
// ✕'s frame, rg's part waiting for its own light; the files Inspector lists it, and the chips count it, by the parts drawn.
// ssh writes src/shared.rs, rg reads src/t3.rs, about once a second; T3 tracked; rg's first read of src/shared.rs (ssh writing
// it in the same picture), the chip's ✕ 10 ms later; against the same pictures never narrowed, every frame for 0.9 s after it:
// the row drawn at each, ssh's pencil on it; rg's eye no sooner than the never-narrowed view draws it, then on; the files
// Inspector lists the row at each frame, its read kind exactly while the tree draws the eye; 👁 counts its read exactly then,
// ✏ ssh's write throughout; (b) the same with ssh's read of it at first (the row's read part rg's, still to come): its read
// listed and counted exactly while the tree draws an eye; ((FIX-2Cm, item 5) (c) the same with ssh's write of src/x.rs 5 ms
// after its write of src/shared.rs: src/x.rs listed above it while rg's eye waits; and in a, b, c the tree as the
// never-narrowed view draws it at every frame, the files Inspector's row in the tree row's colours). Fails on 139fa391 (the
// row missing, its read listed and counted early).
if (on(27)) {
  const P = "src/shared.rs";
  // ((b) ssh also read src/shared.rs at first: its row's read part is rg's (the newest reader, its light still to come), so the
  // files Inspector and 👁 take ssh's read as the tree draws it, at each frame: listed and counted exactly while the eye is.)
  for (const v of ["a", "b", "c"]) {
    if (!part(v)) continue;
    const runs = {};
    for (const narrowed of [false, true]) {
      const { w, all, m, take, frames } = await SP.open([SSH, RG]);
      const beat = () => take([[SSH, P, "write", -50], [RG, "src/t3.rs", "read", -40]]);
      take([[SSH, P, "write", -50], [RG, "src/t3.rs", "read", -40], ...(v === "b" ? [[SSH, P, "read", -60]] : [])]); await all(50); await frames(450);
      if (narrowed) await dropOnButton(all); else await all(10);
      await frames(490); beat(); await all(50); await frames(950);
      if (narrowed) assert(m.tracked()?.terminal === T3 && SP.look(w.root, m, P) === null, `(27${v}: T3 tracked, src/shared.rs not drawn: ssh's alone)`);
      const X = H().clock;
      take([[SSH, P, "write", -50], [RG, "src/t3.rs", "read", -40], [RG, P, "read", -40], ...(v === "c" ? [[SSH, "src/x.rs", "write", -45]] : [])]); await all(10);
      const F = m.flow, k = m.L.rowOf.get(P);
      assert(k !== undefined && F.lightWaits(F.now).has(k) && (!narrowed || F.waits(k) !== null), `(27${v}: rg's first read of src/shared.rs on its way${narrowed ? ", the row not shown yet" : ""})`);
      const sshC = F.byId.get(SSH)?.color ?? rowOf(m, P)?.color;
      if (narrowed) { await w.click("top-track-x"); assert(!m.tracked(), "(27: untracked)"); } else await w.frame();
      const seen = [];
      // ((FIX-2Cm, item 4) PARTS: its kind icons in their order, each with its colour, and its frame's colour, as drawn.)
      const partsNow = () => { const k = m.L?.rowOf?.get(P), n = k === undefined ? null : S.tree(w.root).all.find(x => S.idOf(x) === `row:${k}`); if (!n) return "-";
        const all = SP.walk(n), fr = String(all.map(x => x.ops?.find(o => o[0] === "border_color")?.[1]).find(Boolean) ?? "").slice(0, 7);
        return `${fr}[${all.map(x => { const s0 = x.ops?.find(o => o[0] === "src")?.[1]; const ic = s0 ? String(s0).split("/").pop().replace(".svg", "") : null; return ["eye", "pencil", "plus"].includes(ic) ? `${ic}:${String(x.ops?.find(o => o[0] === "text_color")?.[1] ?? "").slice(0, 7)}` : null; }).filter(Boolean).join("+")}]`; };
      const snap = () => { const L = shownOf(w.root, m, P, sshC), ids = idsIn(w.root), c = counts(w.root); seen.push({ rel: F.now - X, ...L, parts: partsNow(), files: filesLook(w.root, P), order: ids.filter(x => x.startsWith("files-row:")).join(), listed: ids.includes(`files-row:${P}`), fr: ids.includes(`files-kind:${P}:read`), fw: ids.includes(`files-kind:${P}:write`), read: c.read, write: c.write }); };
      snap();
      for (let t = 0; t < 900; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); snap(); }
      runs[narrowed ? "n" : "c"] = seen;
      noErrors(w);
    }
    const say = a => a.filter((x, i) => i % 2 === 0).slice(0, 10).map(x => `${Math.round(x.rel)}:${x.drawn ? `${x.pencil ? "pencil" : ""}${x.eye ? "+eye" : ""}` : "-"} files ${x.listed ? "L" : "-"}${x.fw ? "w" : ""}${x.fr ? "r" : ""} 👁${x.read} ✏${x.write}`).join(", ");
    const N = runs.n, missing = N.filter(x => !x.drawn || !x.pencil);
    assert(!missing.length, `27${v} the chip's ✕ 10 ms after rg's first read of src/shared.rs (ssh writing it): the row drawn at every frame from the ✕'s, ssh's pencil on it (139fa391: ${say(missing)})`);
    if (v === "a") {
      const C = runs.c.find(x => x.eye)?.rel, eyes = N.filter(x => x.eye);
      assert(Number.isFinite(C) && runs.c.every(x => x.drawn && x.pencil), `(27: the never-narrowed view draws src/shared.rs throughout, rg's eye from +${C} ms: ${say(runs.c)})`);
      assert(!N.some(x => x.eye && x.rel < C) && eyes.length && eyes[0].rel <= C + 60 && N.at(-1).eye, `27: rg's eye on it no sooner than the never-narrowed view draws it (+${Math.round(C)} ms), then on (${say(N)})`);
    }
    const off = N.filter(x => !x.listed || !x.fw || x.fr !== x.eye || x.read !== 1 + (x.eye ? 1 : 0) || x.write !== (v === "c" ? 2 : 1));
    assert(!off.length, `27${v}: at every frame the files Inspector lists the row with ssh's write, its read exactly while the tree draws its eye, and 👁 counts that read exactly then, ✏ ssh's write throughout (139fa391: ${say(off)})`);
    // ((FIX-2Cm, item 4; the lead's gap (b)) The returning process drawn as it stands from the ✕'s frame, its own earlier read
    // too: at every frame src/shared.rs's parts, their order and colours, and its frame are the never-narrowed view's (e031d459,
    // 27b: ssh's eye missing for 416 ms).)
    const dif = N.filter((x, i) => runs.c[i] && x.parts !== runs.c[i].parts);
    assert(N.length === runs.c.length && !dif.length, `27${v}: at every frame from the \u2715's src/shared.rs drawn as the never-narrowed view draws it, its parts in their order and colours (${dif.slice(0, 4).map(x => `${Math.round(x.rel)}: ${x.parts} against ${runs.c[N.indexOf(x)]?.parts}`).join("; ")})`);
    // ((FIX-2Cm, item 5; REV-FIX-2Ci's U9, U11) The files Inspector's row as the tree's: its name in the row's frame colour, each
    // kind in its icon's colour, and the rows in the order the never-narrowed view lists them (by their drawn touches' time).)
    const tint = x => { const m0 = /^(#\w+)\[(.*)\]$/.exec(x.parts); if (!m0) return null; return `${m0[1]};${["read", "write", "new"].map(k => { const ic = { read: "eye", write: "pencil", new: "plus" }[k], q = m0[2].split("+").find(y => y.startsWith(`${ic}:`)); return q ? `${k}:${q.slice(ic.length + 1)}` : null; }).filter(Boolean).join(",")}`; };
    const difF = N.filter(x => x.listed && x.files !== tint(x));
    assert(!difF.length, `27${v}: at every frame from the \u2715's the files Inspector's row of src/shared.rs in the tree row's colours (${difF.slice(0, 3).map(x => `${Math.round(x.rel)}: ${x.files} against ${tint(x)}`).join("; ")})`);
    // ((c) ssh's write of src/x.rs 5 ms after its write of src/shared.rs, both drawn at once: until rg's eye, src/x.rs listed
    // above src/shared.rs, the files Inspector in the order of the touches the tree draws (U9 ordered src/shared.rs by rg's read).)
    if (v === "c") { const wrong = N.filter(x => !x.eye && !/src\/x\.rs.*src\/shared\.rs/.test(x.order)); assert(!wrong.length, `27c: while rg's eye waits, src/x.rs (ssh's newer write) listed above src/shared.rs (${wrong.slice(0, 3).map(x => `${Math.round(x.rel)}: ${x.order}`).join("; ")})`); }
  }
  pass("27: at the ✕, a row the staying process reads for the first time, which the returning one writes, is drawn from the ✕'s frame in the returning one's look, the staying one's read lighting when its own ripple arrives; the files Inspector and the chips list and count it by the parts drawn at every frame");
}

// ---- 28. ((FIX-2Ci, item 5; REV-FIX-2Ce's RV-C, RV-P) the turn's parts no check saw ------------------------------------------
// (c) A narrowing typed and taken back before a frame (fast typing) gives back the touches the chips held: ✏ alone, a picture
// (ssh's read of src/r1.rs held for its kind), "x" typed and taken back, then 👁 clicked: that read ripples as with nothing
// typed (RV-C: unpark put no held touch back). (p) A fresh process's touch at a turn never ripples over a staying
// one's on its way to that row: T3 tracked, rg's first read of src/p.rs (its ripple on its way), then RAM's untrack with a
// picture in the same turn in which ssh writes src/p.rs after rg reads it again: the ripple to src/p.rs stays rg's, rg's eye
// on it no sooner than a view never narrowed draws it, ssh's write drawn from the untrack's frame (RV-P: FXE-10's line).
if (on(28)) {
  const quiet = (s, T) => { const p = scene(s, T, { rg: true }); p.alerts = []; p.unseen = 0; p.outside = [];
    p.procs = p.procs.map(x => x.id === SSH ? { ...x, at: "src/t1.rs", files: x.files.filter(f => f[0] !== KEY), places: x.places.filter(f => f[0] !== KEY) } : x); return p; };
  if (part("c")) {
    const got = {};
    for (const typed of [false, true]) {
      const { w, all, m, take, frames } = await SP.open([SSH, RG]);
      const beat = () => take([[SSH, "src/t1.rs", "write", -50], [RG, "src/t3.rs", "read", -40]]);
      beat(); await all(50); await frames(450);
      await w.click("top-kind:write");
      assert(JSON.stringify(m.filters.kinds) === JSON.stringify(["write"]), `(28c: ✏ alone: ${JSON.stringify(m.filters.kinds)})`);
      await frames(450); beat(); await all(50); await frames(450);
      take([[SSH, "src/r1.rs", "read", -40]]); await all(10);
      assert(m.flow.held.some(b => b.list.some(t => t.pr?.id === SSH && t.path === "src/r1.rs")) && !m.flow.ripples.some(r => r.path === "src/r1.rs"), "(28c: ssh's read of src/r1.rs held for its kind, no ripple)");
      if (typed) S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("x", cx); m.filters.setText("", cx); m.filters.typeKey({ key: "escape" }, cx); });
      await w.frame();
      await w.click("top-kind:read");
      got[typed ? "t" : "c"] = m.flow.ripples.filter(r => r.by === SSH && r.path === "src/r1.rs").map(r => `${r.path}${r.mid ? " (fading in)" : ""}`);
      noErrors(w);
    }
    assert(got.c.length && JSON.stringify(got.t) === JSON.stringify(got.c), `28c "x" typed and taken back before a frame, ✏ alone: 👁 clicked ripples ssh's held read of src/r1.rs as with nothing typed (${JSON.stringify(got)})`);
  }
  if (part("p")) {
    const PP = "src/p.rs", runs = {};
    for (const narrowed of [false, true]) {
      const { w, all, m, take, frames } = await SP.open([SSH, RG]);
      const beat = () => take([[SSH, "src/t1.rs", "write", -50], [RG, "src/t3.rs", "read", -40]]);
      beat(); await all(50); await frames(450);
      if (narrowed) await dropOnButton(all); else await all(10);
      await frames(490); beat(); await all(50); await frames(950);
      if (narrowed) assert(m.tracked()?.terminal === T3, "(28p: T3 tracked)");
      const X = H().clock;
      take([[RG, PP, "read", -40]]); await all(50); await all(50);
      const F = m.flow, k = m.L.rowOf.get(PP), r0 = F.ripples.find(r => r.key === k && r.by === RG && !r.mid);
      assert(k !== undefined && r0 && (r0.first ?? r0.start + 400) > F.now, `(28p: rg's first read of src/p.rs on its way)`);
      if (narrowed) S.setShared("comet.track", null);
      take([[SSH, PP, "write", -20], [RG, PP, "read", -40]]); await all();
      if (narrowed) assert(!m.tracked(), "(28p: untracked)");
      const rgC = F.byId.get(RG)?.color, seen = [];
      const snap = () => { const L = shownOf(w.root, m, PP, rgC); seen.push({ rel: F.now - X, ...L, rip: F.ripples.filter(r => r.key === k && !r.mid).map(r => r.by === RG ? "rg" : "ssh").join(",") }); };
      snap();
      for (let t = 0; t < 900; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); snap(); }
      runs[narrowed ? "n" : "c"] = seen;
      noErrors(w);
    }
    const say = a => a.filter((x, i) => i % 2 === 0).slice(0, 10).map(x => `${Math.round(x.rel)}:${x.drawn ? `${x.pencil ? "pencil" : ""}${x.eye ? "+eye" : ""}` : "-"}${x.rip ? ` [${x.rip}]` : ""}`).join(", ");
    const N = runs.n, C = runs.c.find(x => x.eye)?.rel;
    assert(Number.isFinite(C), `(28p: the never-narrowed view draws rg's eye: ${say(runs.c)})`);
    const bad = N.filter(x => !x.drawn || !x.pencil || (x.eye && x.rel < C) || (x.rel < C - 60 && x.rip !== "rg"));
    assert(!bad.length && N.at(-1).eye, `28p RAM's untrack with ssh's write on src/p.rs after rg's read, rg's first read's ripple on its way: ssh's write drawn from the untrack's frame, the ripple to it rg's until it arrives, rg's eye no sooner than the never-narrowed view draws it (+${Math.round(C)} ms) (${say(bad.length ? bad : N)})`);
  }
  // ((FIX-2Cm, item 5; REV-FIX-2Ci's U3, probe 89) (q) RAM's untrack with a picture in the same turn in which rg (staying, its
  // cable grown) reads the new src/q.rs and ssh (fresh) writes it 18 ms later: the row's one ripple ssh's, drawn only at the
  // turn, stands for rg's read, so rg's eye waits for its own light: ssh's pencil from the untrack's frame, rg's eye no sooner
  // than a view never narrowed draws it. U3 (the turn's hand-over to rg's read gone) drew rg's eye at once, 416 ms early.)
  if (part("q")) {
    const Q = "src/q.rs", runs = {};
    for (const narrowed of [false, true]) {
      const { w, all, m, take, frames } = await SP.open([SSH, RG]);
      const beat = () => take([[SSH, "src/t1.rs", "write", -50], [RG, "src/t3.rs", "read", -40]]);
      beat(); await all(50); await frames(450);
      if (narrowed) await dropOnButton(all); else await all(10);
      await frames(490); beat(); await all(50); await frames(950);
      if (narrowed) assert(m.tracked()?.terminal === T3, "(28q: T3 tracked)");
      const X = H().clock;
      if (narrowed) S.setShared("comet.track", null);
      take([[RG, Q, "read", -48], [SSH, Q, "write", -30]]); await all();
      if (narrowed) assert(!m.tracked(), "(28q: untracked)");
      const F = m.flow, rgC = String(F.byId.get(RG)?.color).slice(0, 7), seen = [];
      assert(F.byId.get(RG)?.grown, "(28q: rg's cable grown)");
      const snap = () => { const L = shownOf(w.root, m, Q, rgC); seen.push({ rel: F.now - X, ...L }); };
      snap();
      for (let t = 0; t < 900; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); snap(); }
      runs[narrowed ? "n" : "c"] = seen;
      noErrors(w);
    }
    const say = a => a.filter((x, i) => i % 2 === 0).slice(0, 10).map(x => `${Math.round(x.rel)}:${x.drawn ? `${x.pencil ? "pencil" : ""}${x.eye ? "+eye" : ""}` : "-"}`).join(", ");
    const N = runs.n, C = runs.c.find(x => x.eye)?.rel;
    assert(Number.isFinite(C), `(28q: the never-narrowed view draws rg's eye: ${say(runs.c)})`);
    const bad = N.filter(x => !x.drawn || !x.pencil || (x.eye && x.rel < C - 1));
    assert(!bad.length && N.at(-1).eye, `28q RAM's untrack with rg's read of the new src/q.rs and ssh's write of it 18 ms later: ssh's write drawn from the untrack's frame, rg's eye no sooner than the never-narrowed view draws it (+${Math.round(C)} ms), then on (${say(bad.length ? bad : N)})`);
  }
  pass("28: fast typing gives back the touches the chips held (👁 then ripples them as with nothing typed); a fresh process's touch at a turn never ripples over a staying one's on its way to that row, nor lights a staying one's read of a row it shares before that one's own light");
}

// ---- 29. ((FIX-2Cm, item 1; REV-FIX-2Ci's issue 1, probe 82) a handed light's Row life --------------------------------------
// (A light a narrowing hands to a staying process (flow.js hand: the row's one ripple gone with the leaving process) came on
// time, but its Row life counted from the touch, not from the light: the path's kept light is the newest touch's, the leaving
// one's, so at Row life 0.5 s rg's read of src/plain.rs was never drawn lit, listed or counted, and at 1 s lit 8 frames
// against the never-narrowed view's 19.) 26n's scene (rg's first picture has rg's read of src/plain.rs and ssh's write of it
// 18 ms later, rg's cable just born), "rg" typed 10 ms on, at Row life 0.5 s, 1 s and 10 s, against the same pictures never
// narrowed: the row drawn lit in rg's look for as many frames as the never-narrowed view draws it lit, from no sooner than
// rg's cable lands, in one run; the files Inspector lists it, and 👁 counts it, exactly while it's drawn lit. And at 0.5 s
// "rg" typed and taken back before a frame (the hand-over taken back, unpark): every frame as the never-narrowed view's, its
// end too (the path's light put back as it was). Fails on e031d459 (0.5 s: never lit; 1 s: 8 frames against 19).
if (on(29)) {
  const P = "src/plain.rs";
  for (const life of [0.5, 1, 10]) {
    if (!part(String(life))) continue;
    const runs = {};
    for (const typed of life === 0.5 ? [false, true, "back"] : [false, true]) {
      const { w, all, m, take, frames } = await SP.open([SSH], { "comet.rowlife": life });
      take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950); take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(450);
      const X = H().clock;
      take([[RG, P, "read", -48], [SSH, P, "write", -30]], [SSH, RG]); await all(10);
      const F = m.flow, rgC = F.byId.get(RG)?.color, sshC = F.byId.get(SSH)?.color;
      assert(F.byId.get(RG) && !F.byId.get(RG).grown && m.L?.rowlife === life, `(29: rg's cable just born, Row life ${life} s: ${m.L?.rowlife})`);
      if (typed === "back") S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("rg", cx); m.filters.setText("", cx); m.filters.typeKey({ key: "escape" }, cx); });
      else if (typed) S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("rg", cx); m.filters.typeKey({ key: "escape" }, cx); });
      await w.frame();
      const seen = [], base = counts(w.root).read;
      const snap = () => { const L = shownOf(w.root, m, P, typed === true ? rgC : sshC); seen.push({ rel: Math.round(F.now - X), lit: L.lit, eye: L.eye, listed: idsIn(w.root).includes(`files-row:${P}`), read: counts(w.root).read - base, grown: Boolean(F.byId.get(RG)?.grown) }); };
      snap();
      for (let t = 0; t < life * 1000 + 2500; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); snap(); }
      runs[typed === "back" ? "b" : typed ? "t" : "c"] = seen;
      noErrors(w);
    }
    const span = a => { const l = a.filter(x => x.lit); return l.length ? `${l[0].rel}..${l.at(-1).rel} (${l.length} frames)` : "never"; };
    const C = runs.c.filter(x => x.lit).length, T = runs.t, lit = T.filter(x => x.lit), i0 = T.findIndex(x => x.lit);
    assert(C > 0, `(29: the never-narrowed view draws src/plain.rs lit at Row life ${life} s: ${span(runs.c)})`);
    assert(lit.length === C && lit.every((x, i) => T[i0 + i] === x) && lit.every(x => x.eye) && lit[0].grown,
      `29 Row life ${life} s, "rg" typed 10 ms after rg's read of src/plain.rs and ssh's write of it: the row drawn lit in rg's look for as many frames as the never-narrowed view draws it lit (${span(runs.c)}), in one run, from no sooner than rg's cable lands (e031d459: ${span(T)})`);
    const off = T.filter(x => x.listed !== x.lit || x.read !== (x.lit ? 1 : 0));
    assert(!off.length, `29 Row life ${life} s: the files Inspector lists src/plain.rs, and 👁 counts rg's read, exactly while the tree draws it lit (${off.slice(0, 4).map(x => `${x.rel}:${x.lit ? "lit" : "-"}${x.listed ? "+listed" : ""} 👁${x.read}`).join(", ")})`);
    if (runs.b) {
      const B = runs.b, Cn = runs.c, dif = B.filter((x, i) => !Cn[i] || x.lit !== Cn[i].lit || x.listed !== Cn[i].listed || x.read !== Cn[i].read);
      assert(B.length === Cn.length && !dif.length, `29 Row life ${life} s, "rg" typed and taken back before a frame: every frame as the never-narrowed view's, its end too (${span(B)} against ${span(Cn)}; ${dif.slice(0, 3).map(x => `${x.rel}:${x.lit ? "lit" : "-"}${x.listed ? "+listed" : ""} 👁${x.read}`).join(", ")})`);
    }
  }
  pass("29: a light a narrowing hands to a staying process counts that process's Row life from its own light: drawn lit, listed and counted for as many frames as a view never narrowed draws it lit, at Row life 0.5 s, 1 s and 10 s");
}

// ---- 30. ((FIX-2Cm, item 2; REV-FIX-2Ci's issue 2, probe 86) the touches parked while no frame draws -------------------------
// (A picture taken under a narrowing no frame drew keeps the touches it leaves out of a process the last drawn frame showed
// (FIX-2Ci, item 4: flow.js parkedR.touches), and each take gave them back and parked them again with no age check, each with
// its picture's process object, kept until a frame draws: with the window hidden and T3 tracked meanwhile the flow held 93 of
// ssh's touches after 60 s, the oldest 60 s old.) The layout drawn with ssh and rg busy, the window hidden, RAM's comet button
// tracking T3 (its writes: the mark, then comet.track), a picture every 250 ms for 3 minutes: at every take no parked touch is
// older than REST_MS (past it, it can't ripple), they stay few, and an early picture's process object of ssh's is let go (a
// WeakRef to it gone after a collection); shown again, nothing parked. Fails on e031d459 (the oldest 3 minutes old, every
// picture's ssh kept).
if (on(30)) {
  const v8 = (await import("node:v8")).default, vm = (await import("node:vm")).default, { REST_MS } = await import(modFile("comets"));
  v8.setFlagsFromString("--expose-gc");
  const gc = vm.runInNewContext("gc");
  // (A WeakRef's target is kept to the end of the job that made or read it: a few turns first.)
  const collect = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); gc(); gc(); };
  const quiet = (s, T) => { const p = scene(s, T, { rg: true }); p.alerts = []; p.unseen = 0; p.outside = [];
    p.procs = p.procs.map(x => x.id === SSH ? { ...x, at: "src/t1.rs", files: x.files.filter(f => f[0] !== KEY), places: x.places.filter(f => f[0] !== KEY) } : x); return p; };
  const { w, all, m } = await open("layout");
  for (let t = 0; t < 1500; t += 50) { if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(quiet(w.seq, H().clock)); } await all(50); }
  const F = m.flow;
  assert(F.drawnIds?.has(SSH) && F.drawnIds?.has(RG), `(30: ssh and rg drawn before the window hides)`);
  w.h.win = { visible: false };
  S.setShared("comet.mark", { space: RIFT, at: Date.now() });
  S.setShared("comet.track", { space: RIFT, terminal: T3, label: "&3 sleep 10", at: Date.now() });
  let ref = null, refAt = null, most = 0, oldest = 0, bad = null;
  const seq0 = m.pic?.seq;
  for (let t = 250; t <= 180_000; t += 250) {
    w.seq++; w.core.push(quiet(w.seq, H().clock));
    await S.settle(); await S.advance(250); await S.settle();
    // (The mod's own copy of the first picture it takes in the spell (a hidden copy takes one every 2 s): its ssh, the process
    // object a parked touch held.)
    if (ref === null && m.pic && m.pic.seq !== seq0) { ref = new WeakRef(m.pic.procs.find(x => x.id === SSH)); refAt = t; }
    const ts = F.parkedR?.touches ?? [], now = F.now, age = ts.length ? Math.max(...ts.map(x => now - x.t)) : 0;
    if (ts.length > most) most = ts.length;
    if (age > oldest) oldest = age;
    if (bad === null && (age > REST_MS || ts.some(x => x.pr && Object.keys(x.pr).some(k => k !== "id")))) bad = `${t / 1000} s hidden: ${ts.length} parked, the oldest ${Math.round(age)} ms old${ts.some(x => x.pr?.files) ? ", holding a picture's process" : ""}`;
  }
  assert(m.tracked()?.terminal === T3 && F.drawnIds?.has(SSH) && !F.takeIds?.has(SSH), `(30: T3 tracked while hidden, the last drawn frame's ssh left out: ${m.tracked()?.terminal})`);
  assert(bad === null && most <= 24, `30 the window hidden 3 minutes, T3 tracked meanwhile: no parked touch older than REST_MS (${REST_MS} ms) at any take, none holding a picture's process object, a few at most (${bad ?? `the most ${most}, the oldest ${Math.round(oldest)} ms`})`);
  await collect();
  assert(ref !== null && ref.deref() === undefined, `30: ssh's process object of the first picture taken in the spell (${refAt} ms in) let go after a collection (no parked touch holds it)`);
  w.h.win = { visible: true };
  await all(10); await all(50); await all(50);
  assert(!(F.parkedR?.touches?.length), `30: shown again, nothing parked (${F.parkedR?.touches?.length})`);
  noErrors(w);
  pass("30: while no frame draws (the window hidden 3 minutes, T3 tracked meanwhile), the touches a narrowing parks are kept only while they could still ripple and by their process's id alone, so they stay few and an old picture's process is let go");
}

// ---- 31. ((FIX-2Cm, item 3; the lead's gap (a), REV-FIX-2Ci's issue 3, probes 83 and 87) each process's part at its own cause --
// (One ripple a row, the newest touch's, and one light a row: a second process's part of it was drawn with the first's ripple,
// before its own cable landed. The lead's rule (Dec 17): an effect is never drawn before its cause, and no cause's effect
// waits longer than it must; so each part lights at its own cause, the row's look carrying its parts apart.) Views never
// narrowed: (n) 26n's scene (rg's first picture has rg's read of src/plain.rs and ssh's write of it 18 ms later, rg's cable
// just born; the row's one ripple ssh's): ssh's pencil drawn with ssh's ripple, before rg's cable lands (it doesn't wait for
// rg's), rg's eye no sooner than rg's cable has landed and by the frame after; (r) the same with ssh's own read of it 12 ms
// before rg's (the row's read part rg's, the newest reader's): an eye at every frame from ssh's pencil, ssh's own until rg's
// comes; (l) at Row life 1 s, a row whose ripple is rg's own, replacing ssh's on its way, lives from rg's own light; (k) rg's
// earlier eye kept as drawn beside ssh's new pencil, the files Inspector's kinds each in its process's colour; (m) a layout
// replaced while a row's parts light apart is let go; (w) section 20's whole view (rg appears reading
// src/shared.rs, which ssh writes every picture; rg's ripple replaces ssh's on its way): ssh's pencil with ssh's ripple, rg's eye
// no sooner than rg's own ripple can have run (its cable grown RIPPLE_MS before) and the row in rg's colour no sooner either.
// At every frame (in (w) from the row's first part drawn: the view's first moments list its first picture at once, as ever) the
// files Inspector lists the row's kinds exactly as the tree draws its icons, and 👁 and ✏ count the files drawn with an eye and
// a pencil. Fails on e031d459 (n: rg's eye drawn at +426 ms, its cable at 0.80; w: at +436, rg's cable
// landing at +620).
if (on(31)) {
  const parts = (v, m, p) => { const k = m.L?.rowOf?.get(p), n = k === undefined ? null : S.tree(v).all.find(x => S.idOf(x) === `row:${k}`); if (!n) return null;
    const all = SP.walk(n), frame = all.map(x => x.ops?.find(o => o[0] === "border_color")?.[1]).find(Boolean) ?? null;
    const icons = all.map(x => { const s = x.ops?.find(o => o[0] === "src")?.[1]; if (!s) return null; const ic = String(s).split("/").pop().replace(".svg", ""); return ["eye", "pencil", "plus"].includes(ic) ? [ic, String(x.ops?.find(o => o[0] === "text_color")?.[1] ?? "").slice(0, 7)] : null; }).filter(Boolean);
    return { frame: frame ? String(frame).slice(0, 7) : null, icons }; };
  const kindsListed = (v, p) => { const ids = idsIn(v); return `${ids.includes(`files-kind:${p}:read`) ? "r" : ""}${ids.includes(`files-kind:${p}:write`) ? "w" : ""}`; };
  const drawnKinds = x => `${x?.icons.some(i => i[0] === "eye") ? "r" : ""}${x?.icons.some(i => i[0] === "pencil") ? "w" : ""}`;
  const PATHS = ["src/t1.rs", "notes/t1.md", "src/shared.rs", "src/t3.rs", "src/plain.rs"];
  // (At NOW: each path's drawn row, the counts, and whether 👁, ✏ and the files Inspector agree with what's drawn.)
  const frameOf = (w, m, P, rel) => {
    const looks = Object.fromEntries(PATHS.map(p => [p, parts(w.root, m, p)])), c = counts(w.root), L = looks[P];
    const eyes = PATHS.filter(p => looks[p]?.icons.some(i => i[0] === "eye")).length, pens = PATHS.filter(p => looks[p]?.icons.some(i => i[0] === "pencil")).length;
    const rg = m.flow.byId.get(RG);
    const tint = L ? `${L.frame};${["read", "write", "new"].map(k => { const q = L.icons.find(i => i[0] === { read: "eye", write: "pencil", new: "plus" }[k]); return q ? `${k}:${q[1]}` : null; }).filter(Boolean).join(",")}` : null;
    return { rel, L, grown: Boolean(rg?.grown), g: rg ? rg.g : null, listed: idsIn(w.root).includes(`files-row:${P}`), fk: kindsListed(w.root, P), dk: drawnKinds(L), read: c.read, write: c.write, eyes, pens, files: filesLook(w.root, P), tint };
  };
  const sayF = (a, cols) => a.slice(0, 14).map(x => `${x.rel}:${x.L ? `${cols[x.L.frame] ?? x.L.frame}[${x.L.icons.map(i => `${i[0]}:${cols[i[1]] ?? i[1]}`).join("+") || "plain"}]` : "-"} rg ${x.grown ? "grown" : x.g === null ? "-" : x.g.toFixed(2)} files ${x.listed ? "L" : "-"}${x.fk} ${x.files} 👁${x.read}/${x.eyes} ✏${x.write}/${x.pens}`).join(", ");
  // ((FIX-2Cm, item 5; REV-FIX-2Ci's U10, U11) The files Inspector's row in the tree row's colours too: its name in the frame's,
  // each kind in its icon's.)
  const agree = a => a.filter(x => x.listed !== (x.dk !== "") || (x.listed && (x.fk !== x.dk || x.files !== x.tint)) || x.read !== x.eyes || x.write !== x.pens);
  for (const v of ["n", "r"]) {
    if (!part(v)) continue;
    const P = "src/plain.rs";
    const { w, all, m, take, frames } = await SP.open([SSH]);
    take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950); take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(450);
    const X = H().clock;
    // ((r) ssh read it too, 12 ms before rg did: the row's read part is rg's, the newest reader's, its light still to come.)
    take([...(v === "r" ? [[SSH, P, "read", -60]] : []), [RG, P, "read", -48], [SSH, P, "write", -30]], [SSH, RG]); await all(10);
    await w.frame();
    const F = m.flow, rgC = String(F.byId.get(RG)?.color).slice(0, 7), sshC = String(F.byId.get(SSH)?.color).slice(0, 7), cols = { [rgC]: "rg", [sshC]: "ssh" }, seen = [frameOf(w, m, P, Math.round(F.now - X))];
    for (let t = 0; t < 1500; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); seen.push(frameOf(w, m, P, Math.round(F.now - X))); }
    const pen = seen.find(x => x.L?.icons.some(i => i[0] === "pencil" && i[1] === sshC)), eye = seen.find(x => x.L?.icons.some(i => i[0] === "eye" && i[1] === rgC)), G = seen.find(x => x.grown);
    assert(pen && eye && G, `(31${v}: ssh's pencil, rg's eye and rg's cable grown all seen: ${sayF(seen, cols)})`);
    assert(!seen.some(x => x.L?.icons.some(i => i[0] === "eye" && i[1] === rgC) && !x.grown) && eye.rel <= G.rel + 60, `31${v} a view never narrowed: rg's eye on src/plain.rs no sooner than rg's cable has landed, and by the frame after (e031d459: ${sayF(seen, cols)})`);
    assert(pen.rel < G.rel && pen.rel <= 450 && seen.filter(x => x.rel >= pen.rel).every(x => x.L?.icons.some(i => i[0] === "pencil" && i[1] === sshC)), `31${v}: ssh's pencil drawn with ssh's ripple (+${pen.rel} ms), not waiting for rg's cable (grown at +${G.rel} ms), then on (${sayF(seen, cols)})`);
    // ((r) ssh's own read with its ripple too: an eye at every frame from ssh's pencil, ssh's till rg's comes.)
    if (v === "r") assert(seen.filter(x => x.rel >= pen.rel).every(x => x.L?.icons.some(i => i[0] === "eye" && (i[1] === sshC || x.grown))), `31r ssh read src/plain.rs too, before rg: from ssh's pencil an eye at every frame, ssh's own read in ssh's colour until rg's comes (${sayF(seen.filter(x => x.rel >= pen.rel), cols)})`);
    const off = agree(seen);
    assert(!off.length, `31${v}: at every frame the files Inspector lists src/plain.rs's kinds as the tree draws its icons, 👁 and ✏ counting the rows drawn with an eye and a pencil (${sayF(off, cols)})`);
    noErrors(w);
  }
  if (part("w")) {
    const P = "src/shared.rs";
    const quiet = (s, T, o) => { const p = scene(s, T, o); p.alerts = []; p.unseen = 0; p.outside = [];
      p.procs = p.procs.map(x => x.id === SSH ? { ...x, at: "src/t1.rs", files: x.files.filter(f => f[0] !== KEY), places: x.places.filter(f => f[0] !== KEY) } : x); return p; };
    const { w, all, m } = await open("layout");
    const X = H().clock, seen = [];
    for (let t = 0; t < 2000; t += 50) {
      if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(quiet(w.seq, H().clock, { rg: true })); }
      await all(50);
      seen.push(frameOf(w, m, P, Math.round(m.flow.now - X)));
    }
    const rgC = String(rowOf(m, "src/t3.rs")?.color).slice(0, 7), sshC = String(rowOf(m, "src/t1.rs")?.color).slice(0, 7), cols = { [rgC]: "rg", [sshC]: "ssh" };
    const pen = seen.find(x => x.L?.icons.some(i => i[0] === "pencil" && i[1] === sshC)), eye = seen.find(x => x.L?.icons.some(i => i[0] === "eye" && i[1] === rgC)), G = seen.find(x => x.grown);
    assert(pen && eye && G, `(31w: ssh's pencil, rg's eye and rg's cable grown all seen: ${sayF(seen, cols)})`);
    const ahead = seen.filter(x => x.rel < G.rel + 350 && (x.L?.icons.some(i => i[0] === "eye" && i[1] === rgC) || x.L?.frame === rgC));
    assert(!ahead.length, `31w section 20's whole view: rg's eye on src/shared.rs, and the row in rg's colour, no sooner than rg's own ripple can have run from \`/\` (rg's cable grown at +${G.rel} ms, its ripple ${400} ms) (e031d459: ${sayF(ahead, cols)})`);
    assert(pen.rel <= 450 && pen.rel < eye.rel, `31w: ssh's pencil drawn with ssh's ripple (+${pen.rel} ms), before rg's eye (+${eye.rel} ms) (${sayF(seen, cols)})`);
    assert(eye.rel <= G.rel + 450 && seen.at(-1).L?.frame === rgC, `31w: rg's eye by the frame after its ripple can have arrived, then the row in rg's look (${sayF(seen.slice(-3), cols)})`);
    // (From the row's first part drawn: before it, the view's first moments list its first picture at once, as ever.)
    const off = agree(seen.filter(x => x.rel >= pen.rel));
    assert(!off.length, `31w: at every frame from ssh's pencil the files Inspector lists src/shared.rs's kinds as the tree draws its icons, 👁 and ✏ counting the rows drawn with an eye and a pencil (${sayF(off, cols)})`);
    noErrors(w);
  }
  // ((FIX-2Cm, item 5; REV-FIX-2Ci's U10) (k) rg read src/plain.rs 4 s ago (lit; its cable rested and went since), then reads it
  // again as ssh writes it, rg's cable born anew: ssh's pencil with ssh's ripple, rg's earlier eye kept as drawn till its new
  // read's light; at every frame the files Inspector's row in the tree row's colours, its kinds each in its own process's (U10
  // drew both in the row's).)
  if (part("k")) {
    const P = "src/plain.rs";
    const { w, all, m, take, frames } = await SP.open([SSH, RG]);
    take([[SSH, "src/t1.rs", "write", -50], [RG, P, "read", -40]]); await all(50); await frames(950);
    for (let i = 0; i < 4; i++) { take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950); }
    assert(!m.flow.byId.get(RG), `(31k: rg's cable rested and went: ${JSON.stringify(m.flow.byId.get(RG) && { g: m.flow.byId.get(RG).g })})`);
    const X = H().clock;
    take([[RG, P, "read", -48], [SSH, P, "write", -30]]); await all(10);
    await w.frame();
    const F = m.flow, rgC = String(F.byId.get(RG)?.color ?? rowOf(m, "src/t3.rs")?.color).slice(0, 7), sshC = String(F.byId.get(SSH)?.color).slice(0, 7), cols = { [rgC]: "rg", [sshC]: "ssh" }, seen = [frameOf(w, m, P, Math.round(F.now - X))];
    for (let t = 0; t < 1200; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); seen.push(frameOf(w, m, P, Math.round(F.now - X))); }
    const pen = seen.find(x => x.L?.icons.some(i => i[0] === "pencil" && i[1] === sshC)), G = seen.find(x => x.grown);
    assert(pen && G && pen.rel < G.rel && pen.rel <= 450, `31k: ssh's pencil drawn with ssh's ripple, before rg's cable lands (${sayF(seen, cols)})`);
    assert(seen.every(x => x.L?.icons.some(i => i[0] === "eye" && i[1] === rgC)), `31k: rg's eye at every frame (its earlier read as drawn, then its new one) (${sayF(seen.filter(x => !x.L?.icons.some(i => i[0] === "eye" && i[1] === rgC)), cols)})`);
    const off = agree(seen);
    assert(!off.length, `31k: at every frame the files Inspector lists src/plain.rs's kinds as the tree draws its icons, in their colours, 👁 and ✏ counting the rows drawn (${sayF(off, cols)})`);
    noErrors(w);
  }
  // ((FIX-2Cm, item 3) (m) 31n's scene, the layout replaced (a new picture) while src/plain.rs's parts light apart, then 1.5 s
  // more: that layout let go (a WeakRef to it gone after a collection): the parts' memo holds no layout.)
  if (part("m")) {
    const v8 = (await import("node:v8")).default, vm = (await import("node:vm")).default;
    v8.setFlagsFromString("--expose-gc");
    const gc = vm.runInNewContext("gc"), collect = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); gc(); gc(); };
    const P = "src/plain.rs";
    const { w, all, m, take, frames } = await SP.open([SSH]);
    take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950); take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(450);
    take([[RG, P, "read", -48], [SSH, P, "write", -30]], [SSH, RG]); await all(10);
    for (let t = 0; t < 450; t += 50) await all(50);
    const k = m.L.rowOf.get(P), apart = m.flow.apartKeys(m.flow.now)?.has(k) === true, ref = new WeakRef(m.L);
    take(); await all(10);
    assert(apart && ref.deref() !== m.L, `(31m: the layout replaced while src/plain.rs's parts light apart: ${apart})`);
    for (let t = 0; t < 1500; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); }
    await collect();
    assert(ref.deref() === undefined, "31m: a layout replaced while a row's parts lit apart let go after a collection (the parts' memo holds no layout)");
    noErrors(w);
  }
  // ((l) Row life 1 s: ssh writes src/q2.rs, rg (its cable just born) reads it 100 ms later, its ripple replacing ssh's on its way:
  // the row in rg's look lives its Row life from rg's own light, not from ssh's: lit in rg's look for as many frames as a Row
  // life holds.)
  if (part("l")) {
    const Q = "src/q2.rs";
    const { w, all, m, take, frames } = await SP.open([SSH], { "comet.rowlife": 1 });
    take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950); take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(450);
    take([[SSH, Q, "write", -20]]); await all(50); await all(50);
    const X = H().clock;
    take([[RG, Q, "read", -10]], [SSH, RG]); await all(10);
    const F = m.flow, k = m.L.rowOf.get(Q), rr = F.ripples.find(r => r.key === k && !r.mid);
    assert(rr?.by === RG && rr.also?.some(a => a.id === SSH) && m.L?.rowlife === 1, `(31l: rg's ripple to src/q2.rs replaced ssh's on its way, Row life 1 s: ${JSON.stringify(rr && { by: rr.by, also: rr.also?.map(a => a.id) })})`);
    await w.frame();
    const rgC = String(F.byId.get(RG)?.color).slice(0, 7), seen = [];
    for (let t = 0; t < 3000; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); const L = parts(w.root, m, Q); seen.push({ rel: Math.round(F.now - X), rg: L?.frame === rgC && L.icons.some(i => i[0] === "eye" && i[1] === rgC) }); }
    const lit = seen.filter(x => x.rg);
    assert(lit.length >= 19 && lit.length <= 21, `31l Row life 1 s: src/q2.rs lit in rg's look for a Row life from rg's own light (${lit.length} frames: ${lit.length ? `${lit[0].rel}..${lit.at(-1).rel}` : "never"})`);
    noErrors(w);
  }
  pass("31: in views never narrowed each process's part of a row lights at its own cause (ssh's pencil with ssh's ripple, rg's eye once rg's cable has landed, or once rg's own ripple has run when it's rg's), the files Inspector and the chips with the parts drawn");
}

// ---- 32. ((FIX-2Cm, item 7; REV-FIX-2Ce's older two, FIX-2Ce's gaps 19 and 20) a row re-touched in every picture ------------
// (a) ssh's cable born with its first write of src/n1.rs, a write of it in every picture (every 200 ms, 250 ms): the row lit
// from the frame after its first ripple arrives (+1,000 ms: the cable lands at +600, the ripple runs 400) and at every frame
// after. Its ripple's light came between a frame and the next take, and that take's ripple waited anew (flow.js ripple's
// OLD: the light passed but never drawn): on e031d459 never lit at 200 ms, lit at +1,916 at 250. (b) Past the caps: ssh writes
// five other files and then src/n1.rs in every picture (its write past the ripple caps: no ripple, one light): at every frame
// the files Inspector lists src/n1.rs exactly while the tree draws it lit, and it lights; on e031d459 its light was put off
// picture after picture while the files Inspector listed it at its first due (listed from +416, never lit).
if (on(32)) {
  const N1 = "src/n1.rs";
  for (const per of [200, 250]) {
    if (!part(`a${per}`)) continue;
    const { w, all, m, take, frames } = await SP.open([RG]);
    take([[RG, "src/t3.rs", "read", -40]]); await all(50); await frames(950);
    const X = H().clock, seen = [];
    for (let t = 0; t < 2500; t += 50) {
      if (t % per === 0) take([[SSH, N1, "write", -30]], [SSH, RG]);
      await all(50);
      const L = SP.look(w.root, m, N1), c = String(m.flow.byId.get(SSH)?.color ?? "").slice(0, 7);
      seen.push({ rel: Math.round(m.flow.now - X), lit: L !== null && String(L.frame).startsWith(c) && L.icons.includes("pencil") });
    }
    const i = seen.findIndex(x => x.lit), say = a => a.filter((x, j) => j % 2 === 0).slice(0, 14).map(x => `${x.rel}:${x.lit ? "lit" : "-"}`).join(" ");
    assert(i >= 0 && seen[i].rel <= 1066 && seen.slice(i).every(x => x.lit), `32a src/n1.rs written every ${per} ms, ssh's cable born with its first write: lit from the frame after its first ripple arrives (+1,000 ms) and at every frame after (e031d459: ${say(seen.slice(15))})`);
    noErrors(w);
  }
  if (part("b")) {
    const { w, all, m, take, frames } = await SP.open([SSH, RG]);
    take([[RG, "src/t3.rs", "read", -40], [SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950);
    const X = H().clock, seen = [];
    for (let t = 0; t < 2500; t += 50) {
      if (t % 250 === 0) take([[SSH, "src/c1.rs", "write", -60], [SSH, "src/c2.rs", "write", -58], [SSH, "src/c3.rs", "write", -56], [SSH, "src/c4.rs", "write", -54], [SSH, "src/c5.rs", "write", -52], [SSH, N1, "write", -30]]);
      await all(50);
      const L = SP.look(w.root, m, N1), c = String(m.flow.byId.get(SSH)?.color ?? "").slice(0, 7);
      seen.push({ rel: Math.round(m.flow.now - X), lit: L !== null && String(L.frame).startsWith(c) && L.icons.includes("pencil"), listed: idsIn(w.root).includes(`files-row:${N1}`) });
    }
    const off = seen.filter(x => x.lit !== x.listed), say = a => a.slice(0, 10).map(x => `${x.rel}:${x.lit ? "lit" : "-"}${x.listed ? "+listed" : ""}`).join(" ");
    assert(seen.some(x => x.lit) && !off.length, `32b src/n1.rs written past the ripple caps in every picture: the files Inspector lists it exactly while the tree draws it lit, and it lights (e031d459: ${say(off)})`);
    noErrors(w);
  }
  pass("32: a row re-touched in every picture lights as its first ripple arrives, though that light comes between a frame and the next take; past the ripple caps it lights at its first due, as the files Inspector lists it");
}

// ---- 33. ((FIX-2Cp, item 1; REV-FIX-2Cm's issue 1) a folder row's folded files, each by its own last toucher's part ---------
// (A folder row draws one part, its newest toucher's, and every file folded in it was counted and listed as that one process
// had done it while its parts lit apart: on his reel the chips fell ✏ 23 to 12, ✚ 32 to 12, ✚ 46 to 25, 👁 620 to 578, and
// the files Inspector's head read 667 live files for 699, for a frame or two whenever two tools touched the comet-dev state
// folder within a second, while the tree drew the same rows.) A scene like it, never narrowed: (a) ssh reads 40 files of
// src/big/ and makes 5 (its busy fold, one row), lit; then in one picture rg, its cable just born, makes src/big/n9.rs and
// reads src/big/f02.rs, and ssh writes src/big/f01.rs 18 ms later (the row's one ripple ssh's, rg's touches carried on it, rg's
// part of the row lighting once its cable lands). At every frame for 1.5 s: 👁 counts the 40 reads (the old ones never drop),
// ✏ ssh's write from ssh's own part (with its ripple, not waiting for rg's cable), ✚ and the files Inspector's head rg's new
// file from rg's own part (no sooner than its cable is drawn landed, by the frame after); the files Inspector lists n9.rs
// exactly then, src/big/f01.rs with its write exactly from ssh's part, and src/big/f02.rs in ssh's colour (as drawn) until
// rg's part, then rg's; the folded row drawn throughout. (c) The same with ssh writing five other files just before (its write
// of f01.rs past the ripple caps: the row's one light holds both): nothing counted or listed before that light (a guard).
// (n) Narrowed to rg ("rg" typed), rg reading 45 of src/big/'s files (its fold in rg's view): rg makes n9.rs and ssh, hidden,
// writes it 18 ms later: ✚, the head and the list n9.rs from rg's own part (its last toucher as the view sees it). Fails on
// 688a821d (a: 👁 0 and ✚ 0 while the parts light apart, the head falling); the review's two lines alone held ✏ for rg's part.
if (on(33)) {
  const { ownAt, alsoAt } = await import(modFile("flow"));
  const N9 = "src/big/n9.rs", F01 = "src/big/f01.rs", F02 = "src/big/f02.rs";
  for (const v of ["a", "c", "n"]) {
    if (!part(v)) continue;
    const nar = v === "n", BIG = Array.from({ length: nar ? 45 : 40 }, (_, i) => `src/big/f${String(i).padStart(2, "0")}.rs`), MADE = Array.from({ length: 5 }, (_, i) => `src/big/n${i}.rs`);
    const { w, all, m, take, frames } = await SP.open(nar ? [SSH, RG] : [SSH]);
    const beat = () => take([[SSH, "src/t1.rs", "write", -50], ...(nar ? [[RG, "src/t3.rs", "read", -40]] : [])]);
    take([[SSH, "src/t1.rs", "write", -50], ...(nar ? [[RG, "src/t3.rs", "read", -40]] : []), ...BIG.map((p, i) => [nar ? RG : SSH, p, "read", -60 + i % 5]), ...MADE.map(p => [SSH, p, "new", -55])]); await all(50); await frames(950); beat(); await all(50);
    if (nar) S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("rg", cx); m.filters.typeKey({ key: "escape" }, cx); });
    await frames(950);
    const k = m.L.rowOf.get(F01), fold = k === undefined ? null : m.L.row.get(k), n0 = BIG.length + (nar ? 0 : 5);
    assert(fold && fold.kind !== "file" && (fold.members ?? []).length >= n0 && m.L.rowOf.get(F02) === k, `(33${v}: src/big/ one folded row of its ${n0} files: ${JSON.stringify(fold && { kind: fold.kind, busy: Boolean(fold.busy), members: fold.members?.length })})`);
    const base = counts(w.root), b0 = nar ? { read: 46, new: 0, write: 0, live: 46 } : { read: 40, new: 5, write: 1, live: 46 };
    assert(base.read === b0.read && base.new === b0.new && base.write === b0.write && base.live === b0.live && (!nar || m.filters.good === "rg"), `(33${v}: before, 👁 ${b0.read}, ✚ ${b0.new}, ✏ ${b0.write}, ${b0.live} live files${nar ? ", narrowed to rg" : ""}: ${JSON.stringify(base)})`);
    const X = H().clock, C5 = v === "c" ? [1, 2, 3, 4, 5].map(i => `src/c${i}.rs`) : [];
    take(nar ? [[RG, N9, "new", -48], [SSH, N9, "write", -30]] : [...C5.map((p, i) => [SSH, p, "write", -60 + i]), [RG, N9, "new", -48], [RG, F02, "read", -46], [SSH, F01, "write", -30]], [SSH, RG]); await all(10);
    const F = m.flow, rr = F.ripples.find(r => r.key === k && !r.mid), ra = rr?.also?.find(a => a.id === RG), c0 = F.byId.get(RG);
    if (v === "c") assert(!rr && F.lights.get(k) > F.now && F.lightBy.get(k)?.has(SSH) && F.lightBy.get(k)?.has(RG) && c0 && !c0.grown, `(33c: src/big/'s touches past the caps, its one light held for ssh and rg, rg's cable just born: ${JSON.stringify({ rip: Boolean(rr), by: [...(F.lightBy.get(k) ?? [])] })})`);
    else if (nar) assert(rr?.by === RG && !rr.also?.length && c0?.grown, `(33n: src/big/'s ripple rg's own, ssh's write hidden: ${JSON.stringify(rr && { by: rr.by, also: rr.also?.map(a => a.id) })})`);
    else assert(rr?.by === SSH && ra && c0 && !c0.grown, `(33a: src/big/'s one ripple ssh's, standing for rg's touches, rg's cable just born: ${JSON.stringify(rr && { by: rr.by, also: rr.also?.map(a => a.id) })})`);
    const sshAt = v === "c" ? F.lights.get(k) : nar ? Infinity : ownAt(rr), rgAt = v === "c" ? F.lights.get(k) : nar ? ownAt(rr) : alsoAt(rr, ra);
    assert(v !== "a" || sshAt < rgAt, `(33a: ssh's part of the row before rg's: +${Math.round(sshAt - X)}, +${Math.round(rgAt - X)} ms)`);
    await w.frame();
    const rgC = String(F.byId.get(RG)?.color).slice(0, 7), sshC = String(F.byId.get(SSH)?.color).slice(0, 7), seen = [], wr = v === "c" ? 6 : b0.write;
    const snap = () => { const c = counts(w.root), ids = idsIn(w.root), f2 = filesLook(w.root, F02); seen.push({ rel: Math.round(F.now - X), now: F.now, ...c, n9: ids.includes(`files-row:${N9}`), f01w: ids.includes(`files-kind:${F01}:write`), f02: f2 === "-" ? "-" : f2.startsWith(rgC) ? "rg" : f2.startsWith(sshC) ? "ssh" : f2, drawn: SP.look(w.root, m, F01) !== null, grown: Boolean(F.byId.get(RG)?.grown) }); };
    snap();
    for (let t = 0; t < 1500; t += 50) { if (t % 250 === 0 && t > 0) beat(); await all(50); snap(); }
    const say = a => a.slice(0, 12).map(x => `${x.rel}:👁${x.read} ✏${x.write} ✚${x.new} live ${x.live}${x.n9 ? " +n9" : ""}${x.f01w ? " +f01w" : ""} f02 ${x.f02}${x.grown ? "" : " (rg growing)"}`).join(", ");
    // ((c) The other writes are rows of their own, each lit with its own ripple: ✏ and the head count them by the end alone.)
    const want = x => ({ read: b0.read, write: wr + (x.now >= sshAt ? 1 : 0), new: b0.new + (x.now >= rgAt ? 1 : 0), live: b0.live + (v === "c" ? 5 : 0) + (x.now >= rgAt ? 1 : 0), n9: x.now >= rgAt, f01w: x.now >= sshAt, f02: v === "a" ? (x.now >= rgAt ? "rg" : "ssh") : null });
    const off = seen.filter(x => { const q = want(x); return x.read !== q.read || (v === "c" ? x.write > q.write || (x.now >= sshAt && x.write !== q.write) || x.live > q.live || (x.now >= rgAt && x.live !== q.live) : x.write !== q.write || x.live !== q.live) || x.new !== q.new || x.n9 !== q.n9 || (!nar && x.f01w !== q.f01w) || (q.f02 !== null && x.f02 !== q.f02) || !x.drawn; });
    assert(!off.length, `33${v} src/big/'s ${v === "c" ? "touches past the caps (its one light" : nar ? "new file narrowed to rg (rg's part" : "parts lit apart (ssh's"} at +${Math.round((nar ? rgAt : sshAt) - X)} ms${nar ? "" : `, rg's at +${Math.round(rgAt - X)}`}): at every frame 👁 the old reads, ✏ ssh's write from ssh's part, ✚, the head and the list rg's new file from rg's part, f02 in its last toucher's colour from its part, the folded row drawn (688a821d: ${say(off)})`);
    const pen = seen.find(x => x.write === wr + 1 && x.f01w), made = seen.find(x => x.new === b0.new + 1), G = seen.find(x => x.grown);
    if (v === "a") assert(pen && made && G && pen.rel <= 450 && pen.rel < G.rel && !seen.some(x => x.new === b0.new + 1 && !x.grown) && made.rel <= G.rel + 60, `33a: ✏ with ssh's ripple (+${pen?.rel} ms), before rg's cable lands (+${G?.rel}); ✚ no sooner than rg's cable is drawn landed, by the frame after (+${made?.rel}) (${say(seen)})`);
    else if (v === "c") assert(made && G && !seen.some(x => (x.new === b0.new + 1 || x.f01w) && !x.grown), `33c: past the caps nothing of src/big/'s new touches counted or listed before rg's cable is drawn landed (${say(seen)})`);
    else assert(made && made.rel >= 350 && made.rel <= Math.round(rgAt - X) + 60, `33n: ✚ with rg's own ripple (+${made?.rel} ms), not at once (${say(seen)})`);
    noErrors(w);
  }
  pass("33: a folded folder whose parts light apart: each file folded in it counted and listed by its own last toucher's part at every frame (the old reads and new files kept, ssh's write with ssh's ripple, rg's new file once rg's cable has landed), not as the folder's newest process had touched it; past the caps by the row's one light; narrowed, by its last toucher as the view sees it");
}

// ---- 34. ((FIX-2Cp, item 2; the lead's gap (b) from the other side, REV-FIX-2Cm's issue 2, probe 104) the narrowing's start ---
// (A row has one read part, the newest reader's: ssh read src/plain.rs, rg read it 12 ms later, ssh wrote it, all lit, the row
// drawn [pencil:ssh + eye:rg]; ssh writes it again and "ssh" is typed 10 ms on, so rg leaves with its eye: ssh's own earlier
// read, lit long since, had no part until ssh's new write's ripple arrived, 416 ms with no eye, 👁 0 and the files Inspector
// "write" alone.) (a) That scene: at every frame from the key's, the row drawn with ssh's pencil and ssh's eye, in that order,
// in ssh's colour; 👁 counts the rows drawn with an eye and the files Inspector lists its read exactly while the eye is drawn;
// fails on 688a821d. (b) The same with ssh's read the new touch (ssh wrote it, rg read it, both lit; ssh reads it again and
// "ssh" is typed): its eye no sooner than ssh's ripple arrives, then on; 👁 and the files Inspector's read exactly while drawn
// (a guard; kills REV-FIX-2Cm's FXI-17, holdOld's kinds filter, which counted 👁 1 with no eye drawn). (c) As b, ssh's new
// read past the ripple caps (five other reads first: its light one held for the row): the eye no sooner than that light (a
// guard). (d) As b, ssh writing it again 250 ms on, before its read's ripple arrived (the new ripple keeps that light, and
// stands for the read), "ssh" typed 10 ms later: the eye no sooner than that light (a guard). (e) Three processes: ssh read
// it, sleep read it after (the row's eye sleep's), both lit; ssh writes it and rg writes it 20 ms later (rg's ripple, standing
// for ssh's write), "ssh|rg" typed 10 ms on (sleep leaves): ssh's earlier read drawn from the key's frame, its part still to
// come on rg's ripple standing for its new write alone; fails on 688a821d.
if (on(34)) {
  const P = "src/plain.rs", { ownAt } = await import(modFile("flow"));
  const partsDrawn = (v, m) => { const k = m.L?.rowOf?.get(P), n = k === undefined ? null : S.tree(v).all.find(x => S.idOf(x) === `row:${k}`); if (!n) return null;
    const all = SP.walk(n), fr = String(all.map(x => x.ops?.find(o => o[0] === "border_color")?.[1]).find(Boolean) ?? "").slice(0, 7);
    return { fr, icons: all.map(x => { const s0 = x.ops?.find(o => o[0] === "src")?.[1]; const ic = s0 ? String(s0).split("/").pop().replace(".svg", "") : null; return ["eye", "pencil", "plus"].includes(ic) ? [ic, String(x.ops?.find(o => o[0] === "text_color")?.[1] ?? "").slice(0, 7)] : null; }).filter(Boolean) }; };
  const C5 = [1, 2, 3, 4, 5].map(i => `src/c${i}.rs`), EYED = [P, "src/t1.rs", "src/t3.rs", ...C5];
  for (const v of ["a", "b", "c", "d", "e"]) {
    if (!part(v)) continue;
    const three = v === "e", { w, all, m, take, frames } = await SP.open(three ? [SSH, RG, SLEEP] : [SSH, RG]);
    take([[SSH, "src/t1.rs", "write", -50], [RG, "src/t3.rs", "read", -40]]); await all(50); await frames(950);
    take(three ? [[SSH, P, "read", -60], [SLEEP, P, "read", -48]] : [...(v === "a" ? [[SSH, P, "read", -60]] : []), [RG, P, "read", -48], [SSH, P, "write", -30]]); await all(50); await frames(1450);
    const X = H().clock;
    take(three ? [[SSH, P, "write", -40], [RG, P, "write", -20]] : [...(v === "c" ? C5.map((q, i) => [SSH, q, "read", -40 + i]) : []), [SSH, P, v === "a" ? "write" : "read", -20]]); await all(10);
    if (v === "d") { for (let t = 0; t < 250; t += 50) await all(50); take([[SSH, P, "write", -10]]); await all(10); }
    const F = m.flow, k = m.L.rowOf.get(P), rr = F.ripples.find(r => r.key === k && r.by === (three ? RG : SSH) && !r.mid), sshC = String(F.byId.get(SSH)?.color).slice(0, 7), rgC = String(F.byId.get(three ? SLEEP : RG)?.color).slice(0, 7), rgW = String(F.byId.get(RG)?.color).slice(0, 7);
    assert((three ? rr && rr.also?.some(a => a.id === SSH) : v === "c" ? !rr && F.lights.get(k) > F.now && F.lightBy.get(k)?.has(SSH) : rr && (v !== "d" || ownAt(rr) < rr.start + 400)) && F.lightAt(k) > F.now, `(34${v}: ssh's new ${v === "a" ? "write" : "read"} of src/plain.rs on its way${v === "c" ? ", past the caps" : v === "d" ? ", its write's ripple keeping that light" : ""})`);
    const lightAt0 = F.lightAt(k);
    const before = partsDrawn(w.root, m);
    assert(before && before.icons.some(i => i[0] === "eye" && i[1] === rgC) && (three || before.icons.some(i => i[0] === "pencil" && i[1] === sshC)), `(34${v}: drawn with ${three ? "sleep's eye" : "ssh's pencil and rg's eye"}: ${JSON.stringify(before)})`);
    const typed = three ? "ssh|rg" : "ssh";
    S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText(typed, cx); m.filters.typeKey({ key: "escape" }, cx); });
    await w.frame();
    assert(m.filters.good === typed, `(34${v}: narrowed to ${typed}: ${m.filters.good})`);
    const seen = [];
    const eyesOf = () => EYED.filter(q => SP.look(w.root, m, q)?.icons.includes("eye")).length;
    const snap = () => { const L = partsDrawn(w.root, m), c = counts(w.root), ids = idsIn(w.root); seen.push({ rel: Math.round(F.now - X), L, eye: Boolean(L?.icons.some(i => i[0] === "eye")), sshEye: Boolean(L?.icons.some(i => i[0] === "eye" && i[1] === sshC)), pen: Boolean(L?.icons.some(i => i[0] === "pencil" && i[1] === sshC)), order: L ? L.icons.map(i => i[0]).join("+") : "-", read: c.read, eyes: eyesOf(), write: c.write, fr: ids.includes(`files-kind:${P}:read`) }); };
    snap();
    for (let t = 0; t < 900; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); snap(); }
    const cols = { [sshC]: "ssh", [rgC]: "rg" }, say = a => a.slice(0, 10).map(x => `${x.rel}:${x.L ? `${cols[x.L.fr] ?? x.L.fr}[${x.L.icons.map(i => `${i[0]}:${cols[i[1]] ?? i[1]}`).join("+")}]` : "-"} 👁${x.read} ✏${x.write}${x.fr ? " files read" : ""}`).join(", ");
    if (three) {
      // ((e) ssh's earlier read from the key's frame; rg's write (and ssh's under it) with rg's ripple.)
      const arr = lightAt0 - X, off3 = seen.filter(x => !x.sshEye || x.read !== x.eyes || !x.fr || (x.rel < arr && x.L?.icons.some(i => i[0] === "pencil")));
      assert(!off3.length && seen.at(-1).L?.icons.some(i => i[0] === "pencil" && i[1] === rgW), `34e "ssh|rg" typed as sleep leaves: from the key's frame ssh's own earlier read drawn (its eye, 👁 and the files Inspector's read), the writes with rg's ripple (+${Math.round(arr)} ms) (688a821d: ${say(off3)})`);
      noErrors(w);
      continue;
    }
    const off = seen.filter(x => x.read !== x.eyes || x.fr !== x.eye || x.write !== 2 || !x.pen || x.L?.fr !== sshC || (x.eye && !x.sshEye));
    assert(!off.length, `34${v} "ssh" typed: at every frame from the key's src/plain.rs in ssh's look with ssh's pencil, 👁 counting the eyes drawn and the files Inspector its read exactly while the eye is drawn, ✏ ssh's two writes (${say(off)})`);
    if (v === "a") assert(seen.every(x => x.sshEye && x.order === "pencil+eye"), `34a "ssh" typed as rg leaves: from the key's frame ssh's own earlier read drawn, its eye beside its pencil in the never-narrowed view's order (688a821d: ${say(seen.filter(x => !x.sshEye || x.order !== "pencil+eye"))})`);
    else {
      const arr = (v === "b" ? ownAt(rr) : lightAt0) - X, e = seen.find(x => x.eye);
      assert(e && !seen.some(x => x.eye && x.rel < arr) && e.rel <= arr + 60 && seen.at(-1).sshEye, `34${v}: ssh's new read drawn no sooner than its light (+${Math.round(arr)} ms), then on (${say(seen)})`);
    }
    noErrors(w);
  }
  pass("34: at the narrowing's start, the staying process's own earlier touch of a row, drawn till then under the leaving process's part, is drawn from the key's frame, its new touch with its ripple; the chips and the files Inspector with what's drawn");
}

// ---- 35. ((FIX-2Cp, item 3; REV-FIX-2Cm's issues 4 and 7, probes 102 and 106) a search typed and cleared after a frame -------
// (A narrowing that leaves a process out hands the row's light to the staying touch (flow.js hand: the path's kept light the
// staying one's), and once a frame drew, the leaving touch's own light was gone: 26n's scene with "rg" typed 10 ms on and cleared
// at +700 ms, after rg's light, left ssh's write living its Row life from rg's light, the row lit 200 ms past a view never
// narrowed, ✏ and 👁 with it.) (a) That scene at Row life 0.5 s, 1 s and 10 s: from the clear's frame on, at every frame the row
// drawn lit or not, listed, and counted by 👁 and ✏ exactly as the never-narrowed view draws, lists and counts it; fails on
// 688a821d. (c) At Row life 1 s, rg reading it again while narrowed (+400 ms, its cable grown: its new read's light kept for
// the path), cleared at +900: the same, rg's newer read living from its own light (fails on 688a821d: its new read lit with its
// own ripple while narrowed, 374 ms after the handed light it now keeps). (d) Never narrowed, ssh's write of it past the ripple
// caps (its light one held for ssh), rg reading it 100 ms later: rg's eye no sooner than rg's own ripple arrives (a guard: a
// ripple keeps only its own process's held light).
// (b) FXI-9's scene: ssh lists src/ and rg lists it 18 ms later (rg's ripple standing for ssh's listing), "rg" typed 10
// ms on, a picture 40 ms later in which ssh lists src/ again (left out by the search), the search cleared 100 ms after it was
// typed, rg's ripple still on its way: from the clear's frame src/ drawn in ssh's look at every frame (ssh comes back as it
// stands; a guard: kills REV-FIX-2Cm's FXI-9, the turn's prune of a staying ripple's `also`, which left it plain 300 ms).
if (on(35)) {
  const { lastOf } = await import(modFile("flow"));
  const P = "src/plain.rs", type = (w, m, q) => S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText(q, cx); m.filters.typeKey({ key: "escape" }, cx); });
  for (const L0 of [0.5, 1, 10, "c"]) {
    if (!part(String(L0))) continue;
    const again = L0 === "c", life = again ? 1 : L0, runs = {};
    for (const typed of [false, true]) {
      const { w, all, m, take, frames } = await SP.open([SSH], { "comet.rowlife": life });
      take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950); take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(450);
      const X = H().clock;
      take([[RG, P, "read", -48], [SSH, P, "write", -30]], [SSH, RG]); await all(10);
      const F = m.flow;
      assert(F.byId.get(RG) && !F.byId.get(RG).grown && m.L?.rowlife === life, `(35a: rg's cable just born, Row life ${life} s)`);
      if (typed) type(w, m, "rg");
      await w.frame();
      const seen = [];
      let cleared = typed ? null : 700;
      const snap = () => { const L = SP.look(w.root, m, P), c = counts(w.root); seen.push({ rel: Math.round(F.now - X), lit: Boolean(L) && L.icons.some(i => i === "eye" || i === "pencil"), listed: idsIn(w.root).includes(`files-row:${P}`), read: c.read, write: c.write }); };
      snap();
      for (let t = 0; t < life * 1000 + 2500; t += 50) {
        if (again && t === 400) take([[RG, P, "read", -10]]);
        else if (t % 250 === 0 && t > 0) take();
        if (cleared === null && F.now - X >= (again ? 900 : 700)) { assert(m.filters.good === "rg", `(35a: narrowed to rg: ${m.filters.good})`); type(w, m, ""); cleared = Math.round(F.now - X); await w.frame(); }
        await all(50); snap();
      }
      runs[typed ? "t" : "c"] = { seen, cleared };
      noErrors(w);
    }
    const T = runs.t.seen, C = runs.c.seen, from = runs.t.cleared, say = a => a.slice(0, 8).map(x => `${x.rel}:${x.lit ? "lit" : "-"}${x.listed ? "+listed" : ""} 👁${x.read} ✏${x.write}`).join(", ");
    const span = a => { const l = a.filter(x => x.lit); return l.length ? `${l[0].rel}..${l.at(-1).rel}` : "never"; };
    const dif = T.filter((x, i) => x.rel > from && (!C[i] || C[i].rel !== x.rel || x.lit !== C[i].lit || x.listed !== C[i].listed || x.read !== C[i].read || x.write !== C[i].write));
    assert(T.length === C.length && T.some(x => x.rel > from && x.lit) && !dif.length, `35${again ? "c" : "a"} Row life ${life} s,${again ? " rg reading it again at +400 ms," : ""} "rg" typed 10 ms after rg's read of src/plain.rs and ssh's write of it, cleared at +${from} ms: from the clear on the row drawn lit, listed and counted as the never-narrowed view's (lit ${span(T.filter(x => x.rel > from))} against ${span(C.filter(x => x.rel > from))}; 688a821d: ${say(dif)})`);
  }
  if (part("d")) {
    const C5 = [1, 2, 3, 4, 5].map(i => `src/c${i}.rs`);
    const { w, all, m, take, frames } = await SP.open([SSH, RG]);
    take([[SSH, "src/t1.rs", "write", -50], [RG, "src/t3.rs", "read", -40]]); await all(50); await frames(950);
    const X = H().clock;
    take([...C5.map((q, i) => [SSH, q, "write", -40 + i]), [SSH, P, "write", -20]]); await all(50); await all(50);
    const F = m.flow, k = m.L.rowOf.get(P);
    assert(!F.ripples.some(r => r.key === k) && F.lights.get(k) > F.now && F.lightBy.get(k)?.has(SSH), "(35d: ssh's write of src/plain.rs past the caps, its light held)");
    const lightP = F.lights.get(k) - X;
    take([[RG, P, "read", -10]]); await all(10);
    const rr = F.ripples.find(r => r.key === k && r.by === RG && !r.mid), rgC = String(F.byId.get(RG)?.color).slice(0, 7), sshC = String(F.byId.get(SSH)?.color).slice(0, 7), seen = [];
    assert(rr, "(35d: rg's ripple to src/plain.rs)");
    const A = rr.start + 400 - X;
    for (let t = 0; t < 1000; t += 50) { await all(50); const L = SP.look(w.root, m, P), pd = (() => { const kk = m.L?.rowOf?.get(P), n = kk === undefined ? null : S.tree(w.root).all.find(x => S.idOf(x) === `row:${kk}`); return n ? SP.walk(n).map(x => [String(x.ops?.find(o => o[0] === "src")?.[1] ?? "").split("/").pop(), String(x.ops?.find(o => o[0] === "text_color")?.[1] ?? "").slice(0, 7)]).filter(x => x[0] === "eye.svg" || x[0] === "pencil.svg") : []; })(); seen.push({ rel: Math.round(F.now - X), eye: pd.some(x => x[0] === "eye.svg" && x[1] === rgC), pen: pd.some(x => x[0] === "pencil.svg" && x[1] === sshC), drawn: L !== null }); }
    const e = seen.find(x => x.eye), pen = seen.find(x => x.pen);
    assert(e && !seen.some(x => x.eye && x.rel < A) && e.rel <= A + 60, `35d ssh's write of src/plain.rs past the caps, rg reading it 100 ms later: rg's eye no sooner than its own ripple arrives (+${Math.round(A)} ms) (${seen.slice(0, 14).map(x => `${x.rel}:${x.eye ? "eye" : x.drawn ? "-" : "none"}`).join(" ")})`);
    // ((FIX-2Cp, item 4; REV-FIX-2Cm's RVM-2) ssh's part with its own light, not waiting for rg's ripple: the row's light held
    // for another process than its ripple's makes its parts light apart (flow.js apartKeys).)
    assert(pen && pen.rel <= Math.round(lightP) + 60 && pen.rel < e.rel && seen.filter(x => x.rel >= pen.rel).every(x => x.pen), `35d: ssh's pencil with its own light (+${Math.round(lightP)} ms), before rg's eye, then on (${seen.slice(0, 14).map(x => `${x.rel}:${x.pen ? "pencil" : "-"}`).join(" ")})`);
    noErrors(w);
  }
  if (part("b")) {
    const pic0 = SP.pic, runs = {};
    // (A touched "src" made a folder entry with its who rows, the plain one dropped.)
    SP.pic = (...a) => { const p = pic0(...a); const i = p.files.findIndex(e => e.path === "src" && Array.isArray(e.who)); if (i >= 0) { p.files[i] = { ...p.files[i], folder: true }; p.files = p.files.filter((e, j) => !(e.path === "src" && j !== i)); } return p; };
    const folderLook = (v, m) => { const k = m.L?.rowOf?.get("src") ?? [...(m.L?.row?.keys?.() ?? [])].find(x => String(x).endsWith("src")), n = k === undefined ? null : S.tree(v).all.find(x => S.idOf(x) === `row:${k}`); if (!n) return null;
      const all = SP.walk(n), fr = String(all.map(x => x.ops?.find(o => o[0] === "border_color")?.[1]).find(Boolean) ?? "").slice(0, 7);
      return { fr, icons: all.map(x => { const s0 = x.ops?.find(o => o[0] === "src")?.[1]; const ic = s0 ? String(s0).split("/").pop().replace(".svg", "") : null; return ["eye", "pencil", "plus"].includes(ic) ? [ic, String(x.ops?.find(o => o[0] === "text_color")?.[1] ?? "").slice(0, 7)] : null; }).filter(Boolean) }; };
    try {
      const { w, all, m, take, frames } = await SP.open([SSH, RG]);
      take([[SSH, "src/t1.rs", "write", -50], [RG, "src/t3.rs", "read", -40]]); await all(50); await frames(950);
      take([[SSH, "src/t1.rs", "write", -50], [RG, "src/t3.rs", "read", -40]]); await all(50); await frames(450);
      const X = H().clock;
      take([[SSH, "src", "read", -48], [RG, "src", "read", -30]]); await all(10);
      const F = m.flow, k = m.L.rowOf?.get("src") ?? [...m.L.row.keys()].find(x => String(x).endsWith("src")), rr = F.ripples.find(r => r.key === k && !r.mid), sshC = String(F.byId.get(SSH)?.color).slice(0, 7);
      assert(rr?.by === RG && rr.also?.some(a => a.id === SSH), `(35b: src/'s ripple rg's, standing for ssh's listing: ${JSON.stringify(rr && { by: rr.by, also: rr.also?.map(a => a.id) })})`);
      type(w, m, "rg");
      await all(40);
      take([[SSH, "src", "read", -20]]); await all(50);
      type(w, m, "");
      await all(10);
      assert(!m.filters.good && F.ripples.some(r => r.key === k && !r.mid && r.by === RG && lastOf(r) > F.now), `(35b: cleared, rg's ripple to src/ still on its way)`);
      const seen = [];
      for (let t = 0; t < 700; t += 50) { await all(50); const L = folderLook(w.root, m); seen.push({ rel: Math.round(F.now - X), L }); }
      const bad = seen.filter(x => !x.L || x.L.fr !== sshC || !x.L.icons.some(i => i[0] === "eye" && i[1] === sshC));
      assert(!bad.length, `35b "rg" typed and cleared 100 ms on, ssh listing src/ again in between: from the clear's frame src/ in ssh's look at every frame (${bad.slice(0, 6).map(x => `${x.rel}:${x.L ? `${x.L.fr}[${x.L.icons.map(i => i.join(":")).join("+")}]` : "-"}`).join(", ")})`);
      noErrors(w);
    } finally { SP.pic = pic0; }
  }
  // ((FIX-2Cs, item 6; REV-FIX-2Cp's Low 5, probe 205: RVP-1, the put-back at any turn, survived) (s) 26n's scene, "rg" typed
  // 10 ms on, after a frame "rg|sleep" typed at +300 ms (sleep fresh, ssh still out): at Row life 0.5 s and 1 s the row drawn
  // lit at exactly the frames "rg" kept draws it lit, and 👁 counting it exactly while lit (the light the hand-over took from
  // ssh's write goes back only when ssh comes back; put back at sleep's turn, rg's read was never drawn lit at 0.5 s and lit
  // 350 ms short at 1 s).
  if (part("s")) for (const life of [0.5, 1]) {
    const out = {};
    for (const second of [false, true]) {
      const { w, all, m, take, frames } = await SP.open([SSH, SLEEP], { "comet.rowlife": life });
      take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950); take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(450);
      const X = H().clock;
      take([[RG, P, "read", -48], [SSH, P, "write", -30]], [SSH, SLEEP, RG]); await all(10);
      type(w, m, "rg"); await w.frame();
      const F = m.flow, seen = [];
      let done = !second;
      for (let t = 0; t < life * 1000 + 1500; t += 50) {
        if (t % 250 === 0 && t > 0) take();
        if (!done && F.now - X >= 300) { type(w, m, "rg|sleep"); done = true; await w.frame(); assert(m.filters.good === "rg|sleep", `(35s: "rg|sleep" typed: ${m.filters.good})`); }
        await all(50);
        const L = SP.look(w.root, m, P);
        seen.push({ rel: Math.round(F.now - X), lit: Boolean(L) && L.icons.some(i => i === "eye" || i === "pencil"), read: counts(w.root).read });
      }
      out[second ? "s" : "k"] = seen;
      noErrors(w);
    }
    const K = out.k, S2 = out.s, lit = a => { const l = a.filter(x => x.lit); return l.length ? `${l[0].rel}..${l.at(-1).rel} (${l.length} frames)` : "never"; };
    const dif = S2.filter((x, i) => !K[i] || K[i].rel !== x.rel || K[i].lit !== x.lit), cnt = S2.filter(x => (x.read > 0) !== x.lit);
    assert(K.length === S2.length && K.some(x => x.lit) && !dif.length && !cnt.length, `35s Row life ${life} s: "rg|sleep" typed at +300 ms (sleep fresh, ssh still out) draws src/plain.rs lit at exactly the frames "rg" kept does (${lit(K)}), 👁 counting it exactly while lit (with the put-back at any turn: ${lit(S2)}; 👁 off at ${cnt.slice(0, 3).map(x => x.rel).join(", ")})`);
  }
  pass("35: a search typed and cleared after a frame: from the clear on the row lives, is listed and is counted as a view never narrowed has it; a process coming back draws a folder both list in its look at once");
}

// ---- 36. ((FIX-2Cp, item 4; REV-FIX-2Cm's issues 5 and 6) the scenes of the review's surviving planted bugs ------------------
// (a) RVM-7: T3 tracked (sleep and rg, both T3's), sleep writes src/q7.rs and rg, its cable just born, reads it 18 ms earlier
// (sleep's ripple, rg's read carried on it, lighting once rg's cable lands); RAM's untrack at +450 ms, after sleep's part lit,
// with a picture in which ssh (coming back) writes it: rg's eye no sooner than rg's cable is drawn landed, by the frame after
// (a guard: a fresh touch at a turn never ripples over a staying ripple with a part still to come; RVM-7 drew rg's eye at once).
// (b) RVM-11: "ssh|rg" typed from the start (sleep hidden), sleep reads src/q11.rs, then rg, its cable just born, reads it and ssh
// writes it 18 ms later: at no frame a part of src/q11.rs in sleep's colour, rg's eye no sooner than its cable lands (a guard:
// a part's fallback is a shown process's touch; RVM-11 drew sleep's eye from ssh's light). (c) RVM-16: 26n's scene never narrowed
// and ssh reading src/plain.rs at +500 ms, its write's part drawn, rg's still to come: ssh's eye no sooner than its new read's
// own ripple arrives, rg's no sooner than rg's cable lands (a guard; RVM-16 kept the drawn light, ssh's eye at once). (d) RVM-2:
// rg, its cable just born, reads src/plain.rs (its own ripple, lighting after its cable lands), and 100 ms later ssh writes five
// other files and src/plain.rs, past the ripple caps (its light held for ssh, with the ripples of the files touched ahead of
// it): ssh's pencil with that light, not waiting for rg's ripple, rg's eye with its own (a guard: the row's parts light apart).
if (on(36)) {
  const { ownAt, lastOf } = await import(modFile("flow"));
  const icons = (v, m, p) => { const k = m.L?.rowOf?.get(p), n = k === undefined ? null : S.tree(v).all.find(x => S.idOf(x) === `row:${k}`); if (!n) return null;
    return SP.walk(n).map(x => { const s0 = x.ops?.find(o => o[0] === "src")?.[1]; const ic = s0 ? String(s0).split("/").pop().replace(".svg", "") : null; return ["eye", "pencil", "plus"].includes(ic) ? [ic, String(x.ops?.find(o => o[0] === "text_color")?.[1] ?? "").slice(0, 7)] : null; }).filter(Boolean); };
  const sayI = (a, cols) => a.slice(0, 14).map(x => `${x.rel}:${x.I ? `[${x.I.map(i => `${i[0]}:${cols[i[1]] ?? i[1]}`).join("+")}]` : "-"}${x.grown === false ? " (rg growing)" : ""}`).join(" ");
  if (part("a")) {
    const Q = "src/q7.rs";
    const { w, all, m, take, frames } = await SP.open([SSH, SLEEP]);
    const beat = () => take([[SSH, "src/t1.rs", "write", -50], [SLEEP, "src/t3.rs", "read", -40]]);
    beat(); await all(50); await frames(450);
    await dropOnButton(all);
    await frames(490); beat(); await all(50); await frames(950);
    assert(m.tracked()?.terminal === T3, `(36a: T3 tracked: ${JSON.stringify(m.tracked())})`);
    const X = H().clock;
    take([[RG, Q, "read", -48], [SLEEP, Q, "write", -30]], [SSH, SLEEP, RG]); await all(10);
    const F = m.flow, k = m.L.rowOf.get(Q), rr = F.ripples.find(r => r.key === k && !r.mid);
    assert(rr?.by === SLEEP && rr.also?.some(a => a.id === RG) && F.byId.get(RG) && !F.byId.get(RG).grown, `(36a: src/q7.rs's ripple sleep's, carrying rg's read, rg's cable just born: ${JSON.stringify(rr && { by: rr.by, also: rr.also?.map(a => a.id) })})`);
    for (let t = 0; t < 450; t += 50) { if (t === 250) take(); await all(50); }
    assert(ownAt(rr) <= F.now && lastOf(rr) > F.now, `(36a: sleep's part lit, rg's to come at the untrack)`);
    S.setShared("comet.track", null);
    take([[SSH, Q, "write", -20]]); await all();
    assert(!m.tracked(), "(36a: untracked)");
    const rgC = String(F.byId.get(RG)?.color).slice(0, 7), cols = { [rgC]: "rg" }, seen = [];
    for (let t = 0; t < 700; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); seen.push({ rel: Math.round(F.now - X), I: icons(w.root, m, Q), grown: Boolean(F.byId.get(RG)?.grown) }); }
    const eye = x => Boolean(x.I?.some(i => i[0] === "eye" && i[1] === rgC)), G = seen.find(x => x.grown), e = seen.find(eye);
    assert(G && e && !seen.some(x => eye(x) && !x.grown) && e.rel <= G.rel + 60, `36a RAM's untrack with ssh's write of src/q7.rs, sleep's ripple to it carrying rg's read still to come: rg's eye no sooner than rg's cable is drawn landed (+${G?.rel} ms), by the frame after (${sayI(seen, cols)})`);
    noErrors(w);
  }
  if (part("b")) {
    const Q = "src/q11.rs";
    const { w, all, m, take, frames } = await SP.open([SSH, SLEEP]);
    const beat = () => take([[SSH, "src/t1.rs", "write", -50], [SLEEP, "src/t3.rs", "read", -40]]);
    beat(); await all(50);
    S.call(w.root, "event", cx => { m.filters.focus(cx); m.filters.setText("ssh|rg", cx); m.filters.typeKey({ key: "escape" }, cx); });
    await frames(950);
    take([[SLEEP, Q, "read", -40]]); await all(50); await frames(950);
    const X = H().clock;
    take([[RG, Q, "read", -48], [SSH, Q, "write", -30]], [SSH, SLEEP, RG]); await all(10);
    const F = m.flow, k = m.L.rowOf.get(Q), rr = F.ripples.find(r => r.key === k && !r.mid);
    assert(m.filters.good === "ssh|rg" && rr?.by === SSH && rr.also?.some(a => a.id === RG) && F.byId.get(RG) && !F.byId.get(RG).grown, `(36b: narrowed to "ssh|rg", src/q11.rs's ripple ssh's carrying rg's read, rg's cable just born)`);
    const rgC = String(F.byId.get(RG)?.color).slice(0, 7), sshC = String(F.byId.get(SSH)?.color).slice(0, 7), cols = { [rgC]: "rg", [sshC]: "ssh" }, seen = [];
    for (let t = 0; t < 1200; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); seen.push({ rel: Math.round(F.now - X), I: icons(w.root, m, Q), grown: Boolean(F.byId.get(RG)?.grown) }); }
    const foreign = seen.filter(x => x.I?.some(i => i[1] !== rgC && i[1] !== sshC)), eye = x => Boolean(x.I?.some(i => i[0] === "eye")), G = seen.find(x => x.grown);
    assert(!foreign.length && G && !seen.some(x => eye(x) && !x.grown) && seen.at(-1).I?.some(i => i[0] === "eye" && i[1] === rgC), `36b "ssh|rg" typed, sleep (hidden) having read src/q11.rs: no part of it drawn but ssh's and rg's at any frame, rg's eye no sooner than its cable lands (+${G?.rel} ms) (${sayI(foreign.length ? foreign : seen, cols)})`);
    noErrors(w);
  }
  if (part("c")) {
    const P = "src/plain.rs";
    const { w, all, m, take, frames } = await SP.open([SSH]);
    take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950); take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(450);
    const X = H().clock;
    take([[RG, P, "read", -48], [SSH, P, "write", -30]], [SSH, RG]); await all(10);
    const F = m.flow;
    for (let t = 0; t < 500; t += 50) { if (t === 250) take(); await all(50); }
    take([[SSH, P, "read", -10]]); await all(10);
    const k = m.L.rowOf.get(P), rr = F.ripples.find(r => r.key === k && r.by === SSH && !r.mid), sshC = String(F.byId.get(SSH)?.color).slice(0, 7), rgC = String(F.byId.get(RG)?.color).slice(0, 7);
    assert(rr && rr.also?.some(a => a.id === RG) && lastOf(rr) > F.now, `(36c: ssh's new read's ripple to src/plain.rs carrying rg's read still to come)`);
    const A = rr.start + 400 - X, cols = { [rgC]: "rg", [sshC]: "ssh" }, seen = [];
    for (let t = 0; t < 1000; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); seen.push({ rel: Math.round(F.now - X), I: icons(w.root, m, P), grown: Boolean(F.byId.get(RG)?.grown) }); }
    const sshEye = x => Boolean(x.I?.some(i => i[0] === "eye" && i[1] === sshC)), rgEye = x => Boolean(x.I?.some(i => i[0] === "eye" && i[1] === rgC)), e = seen.find(sshEye);
    assert(e && !seen.some(x => sshEye(x) && x.rel < A) && e.rel <= A + 60 && !seen.some(x => rgEye(x) && !x.grown), `36c ssh reading src/plain.rs at +500 ms, its write's part drawn and rg's read's to come: ssh's eye no sooner than its new read's ripple arrives (+${Math.round(A)} ms), rg's no sooner than rg's cable lands (${sayI(seen, cols)})`);
    noErrors(w);
  }
  if (part("d")) {
    const P = "src/plain.rs", C5 = [1, 2, 3, 4, 5].map(i => `src/c${i}.rs`);
    const { w, all, m, take, frames } = await SP.open([SSH]);
    take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950); take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(450);
    const X = H().clock;
    take([[RG, P, "read", -10]], [SSH, RG]); await all(50); await all(50);
    take([...C5.map((q, i) => [SSH, q, "write", -20 + i]), [SSH, P, "write", -10]]); await all(10);
    const F = m.flow, k = m.L.rowOf.get(P), rr = F.ripples.find(r => r.key === k && !r.mid), lp = F.lights.get(k);
    assert(rr?.by === RG && lp > F.now && F.lightBy.get(k)?.has(SSH) && lp < lastOf(rr), `(36d: src/plain.rs's ripple rg's own, ssh's write past the caps held apart before it: ${JSON.stringify(rr && { by: rr.by, light: lp - X, rg: lastOf(rr) - X })})`);
    const sshC = String(F.byId.get(SSH)?.color).slice(0, 7), rgC = String(F.byId.get(RG)?.color).slice(0, 7), cols = { [rgC]: "rg", [sshC]: "ssh" }, seen = [], L0 = lp - X, R0 = lastOf(rr) - X;
    for (let t = 0; t < 1300; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); seen.push({ rel: Math.round(F.now - X), I: icons(w.root, m, P), grown: Boolean(F.byId.get(RG)?.grown) }); }
    // (src/plain.rs new with rg's read: shown once rg's ripple reaches src/, as ever; ssh's pencil from then, its light passed.)
    const pen = x => Boolean(x.I?.some(i => i[0] === "pencil" && i[1] === sshC)), eye = x => Boolean(x.I?.some(i => i[0] === "eye" && i[1] === rgC)), p0 = seen.find(pen), e0 = seen.find(eye), d0 = seen.find(x => x.I !== null);
    assert(p0 && e0 && d0 && !seen.some(x => pen(x) && x.rel < L0) && p0.rel <= Math.max(L0, d0.rel) + 60 && p0.rel < e0.rel && !seen.some(x => eye(x) && x.rel < R0) && e0.rel <= R0 + 60, `36d ssh's write of src/plain.rs past the caps 100 ms after rg's read (its ripple on its way): ssh's pencil with its own light (+${Math.round(L0)} ms) once the row shows (+${d0?.rel}), before rg's eye, which comes with its ripple (+${Math.round(R0)}) (${sayI(seen.filter(x => x.I !== null), cols)})`);
    noErrors(w);
  }
  pass("36: the scenes of REV-FIX-2Cm's surviving planted bugs: a fresh touch at a turn never ripples over a staying ripple with a part still to come; a part's fallback is a shown process's touch; a ripple keeps only a light not drawn yet; a row's light held for another process than its ripple's lights that part apart");
}

// ---- 37. ((FIX-2Cq, REV-FIX-2Cl's Low 2; the lead's call: the same rule as Init's terminals) the track kept for a layout left
// by a switch -----------------------------------------------------------------------------------------------------------------
// (A pane's end (Herdr's close, its ✕) forgot the tracked terminal whatever else showed its space and calmed the space's place,
// so in R6's steps on rift the layout came back without its tracking chip, its narrowing or its search (the review's probe
// Q3). Now a view's end forgets comet.track only when no live view and no layout kept by a switch (comet.mark still naming the
// space with the stamp it had as the layout drew it: nav.js comet.layout) shows that space with that track, and a kept
// layout's own narrowing goes back into the place. The layout on rift tracking T3 (RAM's comet button), its search "rg" kept
// and rg picked; ← RAM; a pane P docked on rift (its own pick), showing T3 tracked and the search as the layout left them;
// P's search changed to "sleep"; P closed (a) by Herdr (main.js close), (b) by its ✕ (nav.js closePane); the layout back 1 s
// on, every frame judged from its first: T3 tracked, its chip drawn, nothing of T1 drawn while T1 is busy (the narrowed view),
// its own search "rg" (and, once a picture shows, its pick), none of P's "sleep"; ((FIX-2Cr, item 7) its kind chip and comet count
// too, as it left them). (c) The layout living on rift the whole
// time: P's ✕ leaves the track and the chip in it, and ← RAM and back still tracks T3. Guards, each forgetting the track with
// P: (d) the layout left on Init and rift marked on RAM afterwards (no layout copy drew rift under that mark): T3 let go on P,
// P closed by Herdr, (d2) by its ✕: the layout back on rift tracks nothing; (e) (a)'s scene with T1 let go on P (his drop
// replaces T3 for every view): P's close forgets T1, and the layout back tracks nothing, its own search back; (f) his untrack
// in P (the chip's ✕): nothing tracked, the layout back tracks nothing; (g) the layout ← RAM and back (its record kept with its
// narrowing, then live again), P docked and narrowed its own way, P's ✕ while the layout lives on: as 6b, rift's place holds
// none of P's narrowing and a pane docked again shows none (a live layout keeps its own in memory). a, b, c, e and f fail on
// b9a0f193 (a, b, c by the track; e and f by the layout's search, calmed with P's). ((FIX-2Cr, item 4; the lead's call) (h) (a)'s
// scene with T3's HEAP row let go on P again before P's close (the review's probe B5): its track keeps its stamp, so the layout
// back still tracks T3, its chip from its first frame (fails on ececf260: a new stamp, so P's close forgot the layout's track).)
if (on(37)) {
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
  for (const how of (process.env.TRACK2C_37 ?? "a,b,c,d,d2,e,f,g,h").split(",")) {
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
      assert(L2.monitor.space?.id === RIFT && L2.monitor.filters.good === "rg" && !w.h.shared.get("comet.layout")?.narrows, `(37g: the layout back on rift searching rg, its record live (no narrowing kept): ${JSON.stringify(w.h.shared.get("comet.layout"))})`);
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
      assert(H().dead.has(P) && !pl?.find && !pl?.kinds && !pl?.sel && L2.monitor.filters.good === "rg", `37g: P's ✕ while the layout lives on rift after a round trip: rift's place holds none of P's narrowing, the layout's own on in it (${JSON.stringify({ place: pl, layout: L2.monitor.filters.good })})`);
      noErrors(w);
      continue;
    }
    const onInit = how === "d" || how === "d2", live = how === "c";
    let left37 = null;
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
      // ((FIX-2Cr, item 7; REV-FIX-2Cq's issue 5) A kind chip and a comet count too: the layout's switch keeps all of its narrowing
      // (nav.js layoutLeft), not its search and pick alone.)
      S.call(w.root, "event", cx => m.filters.chip("read", cx)); await all(); await all(10);
      S.call(w.root, "event", cx => m.filters.fewer(cx)); await all(); await all(10);
      await busy(w, all, 300, { rg: true });
      left37 = { kinds: m.filters.kinds, count: m.filters.count };
      assert(m.space?.id === RIFT && m.tracked()?.terminal === T3 && byIdIn(w.root, "top-track") && m.filters.good === "rg" && m.sel === `circle:${RG}` && left37.kinds?.includes("read") && Number.isInteger(left37.count), `(37${how}: the layout on rift tracks T3, searches rg, rg picked, 👁 on, a comet fewer: ${said(m)} ${JSON.stringify(left37)})`);
    } else assert(m.space?.id === "mac", `(37${how}: the layout on Init: ${said(m)})`);
    if (live) {
      // ((c) The layout living on rift: P's ✕.)
      assert(P.monitor.tracked()?.terminal === T3, `(37c: P tracks T3 too)`);
      S.call(P, "event", cx => P.monitor.nav.close(cx));
      await all(); await all(300);
      assert(H().dead.has(P), "(37c: P's ✕ closed it)");
      w.views = [w.root];
      const r = await judge(w, w.root, all, 600, v => { const mm = v.monitor, x = ofT1(v); return mm.tracked()?.terminal !== T3 || !byIdIn(v, "top-track") ? `not tracked (comet.track ${JSON.stringify(w.h.shared.get("comet.track"))})` : x.length ? `T1 drawn: ${x.join(", ")}` : null; });
      assert(!r.bad.length, `37c: P's ✕ while the layout lives on rift tracking T3: the layout keeps the track, its chip and its narrowing (b9a0f193: forgotten; ${r.bad.join("; ")})`);
      await w.click("top-back");
      await S.closeCopy(w.root);
      const v = S.open(w.mod.main.default, {});
      w.views = [v];
      const allv = draws({ root: v }, []);
      await allv(10); await allv(10);
      assert(v.monitor.space?.id === RIFT && v.monitor.tracked()?.terminal === T3 && byIdIn(v, "top-track"), `37c: then ← RAM and back: T3 still tracked, its chip (${said(v.monitor)})`);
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
    assert(P.monitor.space?.id === RIFT && P.monitor.tracked()?.terminal === T3 && (onInit || P.monitor.filters.good === "rg"), `(37${how}: P on rift tracks T3${onInit ? "" : " and searches rg as the layout left it"}: ${said(P.monitor)})`);
    if (how === "h") { await dropOn(w, P, allP, T3, "&3 sleep 10"); assert(P.monitor.tracked()?.terminal === T3, `(37h: T3 let go on P again: P tracks it: ${JSON.stringify(w.h.shared.get("comet.track"))})`); }
    if (!onInit) await search(P, allP, "sleep");
    if (how === "e") { await dropOn(w, P, allP, T1, "&1 ssh"); assert(P.monitor.tracked()?.terminal === T1, `(37e: T1 let go on P: P tracks it: ${said(P.monitor)})`); }
    if (how === "f") { const x = byIdIn(P, "top-track-x"); assert(x, "(37f: P's chip's ✕ drawn)"); w.bubble(x, "on_click", { click_count: 1, modifiers: {} }, S.tree(P)); await allP(); await allP(10); assert(!w.h.shared.get("comet.track"), "(37f: his untrack in P: nothing tracked)"); }
    await busy(w, allP, 300, { rg: true });
    if (how === "b" || how === "d2") S.call(P, "event", cx => P.monitor.nav.close(cx));
    else S.run("pane.close", { pane: "p50" });
    await tick(10); await tick(300);
    assert(H().dead.has(P), `(37${how}: P closed ${how === "b" || how === "d2" ? "by its ✕" : "by Herdr"})`);
    await tick(700);
    // (Back in comet's layout: a new copy, judged from its first frame.)
    const v = S.open(w.mod.main.default, {});
    w.views = [v];
    const allv = draws({ root: v }, []);
    const kept = how === "a" || how === "b" || how === "h";
    const r = await judge(w, v, allv, 1500, (u, t) => {
      const mm = u.monitor, x = ofT1(u);
      if (mm.space?.id !== RIFT) return `on ${mm.space?.id ?? "no space"}`;
      if (kept) {
        if (mm.tracked()?.terminal !== T3 || !byIdIn(u, "top-track")) return `not tracked (comet.track ${JSON.stringify(w.h.shared.get("comet.track"))})`;
        if (x.length) return `T1 drawn: ${x.join(", ")}`;
      } else if (mm.tracked() || byIdIn(u, "top-track")) return `tracking ${JSON.stringify(mm.tracked())}`;
      if (!onInit && mm.filters.good !== "rg") return `its search ${JSON.stringify(mm.filters.good)} (P's was "sleep"; the layout's "rg")`;
      if (!onInit && (JSON.stringify(mm.filters.kinds) !== JSON.stringify(left37.kinds) || mm.filters.count !== left37.count)) return `its chips ${JSON.stringify(mm.filters.kinds)} and comet count ${mm.filters.count} (the layout left ${JSON.stringify(left37)})`;
      if (!onInit && t >= 300 && mm.pic && mm.sel !== `circle:${RG}`) return `its pick ${JSON.stringify(mm.sel)}`;
      return null;
    });
    assert(r.n >= 30 && !r.bad.length, `37${how}: ${{ a: "R6 on rift: P closed by Herdr", b: "R6 on rift: P closed by its ✕", d: "rift marked on RAM after the layout's copy ended on Init, T3 let go on P, P closed by Herdr", d2: "the same, P closed by its ✕", e: "T1 let go on P (replacing T3), P closed by Herdr", f: "his untrack in P, P closed by Herdr", h: "R6 on rift with T3 let go on P again (its stamp kept), P closed by Herdr" }[how]}: the layout back ${kept ? "tracks T3 from its first frame, its chip drawn and nothing of T1 drawn (the narrowed view as before)" : "tracks nothing"}${onInit ? "" : ", its own search and pick as he left them, none of P's"} (${r.bad.join("; ") || "ok"})`);
    noErrors(w);
  }
  pass("37: a view's end forgets the track only when no live view and no layout kept by a switch shows that space with that track: R6's steps on rift (the layout tracking T3, ← RAM, his docked pane on rift closed by Herdr or its ✕): the layout back tracks T3 with its chip and its narrowing, its own search and pick, from its first frame; P's ✕ while the layout lives on rift keeps it there; a mark moved onto rift after the layout left, his drop of another terminal on P, and his untrack: forgotten with P");
}

// ---- 38. ((FIX-2Cx, item 5; the lead's call, as DESIGN.md:417 and RAM's Show tip, "as you left it") the mark's moves keep each
// space as he left it -----------------------------------------------------------------------------------------------------------
// (FIX-2Cr's item 3 (dfa55715, the lead's call then) ended the layout's view of a space the mark moved off, so a return there
// started plain. That undid what round 2b built and he used (b2.mjs: a space's pick, search and comet count kept across a move
// away and back) and what DESIGN.md:417 ("the space before's place and view are written as they were left") and RAM's Show tip
// ("Show comet's layout: <space>, as you left it") describe: a mark's move is a switch, not a close. Put to him (Q5, "keep each
// space as you left it" suggested); until he answers the build keeps each space as left, dfa55715 reverted. The layout on rift
// searching rg, 👁 on, rg picked, a comet fewer; ← RAM. (a) RAM moves the mark to Init and back to rift; the layout back (the
// review's B1n). (b) The same moves, then P docked on rift (it draws rift's narrowing), its search "sleep", Herdr closes P; the
// layout back (B1: a pane's end puts the layout's kept narrowing back across RAM's moves, nav.js layoutKept; FXQ-13's asymmetry
// before). (c) The layout living on: the mark moved to Init (it follows) and back to rift. (g) ← RAM, P docked on Init, RAM's
// moves, P picks rift in its @ list: P on rift draws rift's narrowing (the views share one while a pane is open), and so does the
// layout back. Every frame of the layout back on rift judged from its first: its search drawn (its field "rg", its ✕), 👁 on, its
// comet count, rg picked once a picture shows (in c the pick too since item 5 (c): the living layout's follow dropped a pick before
// its first layout, on ececf260 as well); and rift's place keeps them. (live) The review's probe 90 "live": the living layout follows
// RAM's move of the mark to Init, P docked on rift (drawing rift's narrowing) searches "sleep" and Herdr closes it, the mark back:
// a record per space the layout left, beside the shared place (nav.js comet.left), put back at P's end. (lt) The living layout
// tracking T3 follows RAM's move to Init (comet.track cleared in that turn) and back: tracking T3 again from its first frame back,
// comet.track with its stamp. Guards: (ut) P beside it on rift, comet's own move to Init, his ✕ on P's chip, P closed, the mark
// back: no track (his untrack ends it everywhere); (lc) as lt, then RAM's Clear of Init (the layout follows to no space, a close)
// and rift marked again: no track. ((FIX-2Cx, its third run; the lead's call) (ru) as ut with RAM's Stop tracking in comet for ✕,
// RAM's own code read from RAM_DIR's archive (main.js cometMark's untrack, comet.js trackOf and leftUntrack): no track either;
// RAM bd0d78ae cleared comet.track alone, so the layout back tracked T3 again. Skipped without RAM_DIR.) a, b, c, g, live and lt fail on 48da115e (plain), b on dfa55715's revert alone too, live and lt
// on the trial too. Guards for
// RAM's Clear (nav.js layoutVoid: the kept narrowing goes when a Clear calmed the place): (clr) RAM's Clear of rift and rift marked
// again, then P as in b; (mv) RAM's moves, then the Clear, then P; (gc) as g with RAM's Clear for the moves, P searching "sleep"
// and closed by Herdr (the void at a copy's follow): P and the layout back start plain. (d) ← RAM
// and back with no move keeps it all; for "left as it is" (while a pane is open the views share one narrowing, round 3's per-tab
// presets): (e) ← RAM, P docked on rift and searching "sleep" (the place's last writer), RAM's moves while P lives on: the layout
// back draws P's "sleep"; (f) the same with the layout living on (it follows the mark away and back).)
// ((FIX-2Cx3, item 1; REV-FIX-2Cx's issue 1, its probe 90) His untrack after a pane re-tracked another terminal: (ut2) as ut, but
// T1's HEAP row let go on P after comet's move (P tracks T1, the layout's kept track for rift still T3), his ✕ on P's chip; (ru2)
// the same with RAM's Stop tracking in comet on T1 (RAM_DIR's own code; skipped without RAM_DIR): the layout back tracks nothing,
// no chip in any frame, comet.track none. On 654b4c65 (with RAM 9e870ff5 for ru2) it drew "tracking &3 sleep 10" in every frame.)
// ((FIX-2Cx3, item 3; the lead's call: the layout comes back as he left it; REV-FIX-2Cx's issue 3, its probe 91) A second copy taking
// the place a pane changed: (sw1) ← RAM, P docked on rift (drawing rift's narrowing) searches "sleep", Q docked on rift too, Herdr
// closes both; (sw2) ← RAM, P docked on rift searches "sleep" and picks Init and rift again in its @ list, Herdr closes it; (lv1) the
// living layout follows RAM's move to Init, then P and Q as in sw1, the mark back. The layout back on rift as he left it: nav.js
// layoutVoid and leftVoid void only a calmed place now (RAM's Clear, a close), so a pane's own narrowing no longer drops the kept
// one. On 654b4c65 all three came back plain.) ((FIX-2Cx3, item 4; REV-FIX-2Cx's issue 4, its probe 93) The kept track lives with
// the layout's copy: (rn) the living layout tracking T3 follows RAM's move to Init, ← RAM, the layout shown (on Init), RAM marks rift;
// (rc) the same with RAM's Clear of Init before the layout is shown (it shows no space), RAM's moves and Clear run from RAM_DIR's own
// code (main.js cometMark, comet.js; skipped without RAM_DIR). The layout on rift draws its narrowing as he left it and tracks
// nothing in any frame (main.js close: leftClosed at the switch). On 654b4c65 both tracked "&3 sleep 10" again. (rp) As rn with P
// docked on rift after ← RAM, searching "sleep" and closed by Herdr: its end puts the layout's kept narrowing back (only the tracks
// end with the copy), so the layout on rift draws it as he left it, tracking nothing. (rq) The living
// layout tracking T3 follows RAM's move to Init; RAM's Clear of Init and its mark of rift run back to back with no frame of the
// layout's between (it never sees the Clear): RAM's Clear drops comet.left's kept tracks itself (RAM's comet.js leftCleared), so
// the layout on rift tracks nothing; with RAM 8d872620 it tracked T3 again. RAM_DIR's own code; skipped without RAM_DIR.)
// ((FIX-2Cx4, item 2; the lead's call: make it consistent) His own clear in a pane is no Clear: x1..x6, and with RAM_DIR's code xr and
// w1, in a loop of their own after the others (their words there). ((FIX-2Cx4, item 3) A switch that forgets (SWITCH_KEEPS false): z, after
// those.) ((FIX-2Cx4, item 4) FXQ-13's case and the stamp check's other reader: q1, q2, q3, after z.) ((FIX-2Cx5) FIX-2Cx4's three
// edges: y1, y2, y4 and, with RAM_DIR's code, y3, y5, y6, y7, after q3 (their words there).) ((FIX-2Cx6) y8 after y7; his layout in
// two Herdr windows (two layout copies): w2a, w2b and, with RAM_DIR's code, w2c, w2d and w4, after y8; the layout and an open pane: pc, a2m, fr,
// frp, fmp; the layout's copy ending within a frame of RAM's Clear: d1, d2, d3, de, with RAM_DIR's code (their words there).)
// ((FIX-2Cx7, item 1) Two comet panes on one space ended in one pass, and Herdr closing one of two panes: tc, tct, tcl, tci, qt, qt2,
// tcr, tsn, after de (their words there).) ((FIX-2Cx8, items 1 and 2) hr3, hr and hri, after tsn.)
if (on(38)) {
  const tick = async ms => { await S.settle(); await S.advance(ms); await S.settle(); };
  const said = mm => JSON.stringify({ space: mm.space?.id ?? null, find: mm.filters.good, kinds: mm.filters.kinds, count: mm.filters.count, sel: mm.sel });
  const plain = mm => mm.filters.good === "" && mm.filters.find === "" && mm.filters.kinds === null && mm.filters.count === null && mm.sel === null;
  const findDrawn = v => ({ text: text(byIdIn(v, "top-find-text")), clear: Boolean(byIdIn(v, "top-find-clear")) });
  const narrowOn = async (v, all) => {
    const mm = v.monitor, F = mm.filters;
    S.call(v, "event", cx => { F.focus(cx); F.setText("rg", cx); F.typeKey({ key: "escape" }, cx); }); await all(); await all(10);
    S.call(v, "event", cx => F.chip("read", cx)); await all(); await all(10);
    S.call(v, "event", cx => mm.select(`circle:${RG}`, cx)); await all(); await all(10);
    S.call(v, "event", cx => F.fewer(cx)); await all(); await all(10);
  };
  // (RAM's Clear of rift (main.js cometMark "unmark"): the mark cleared, comet.track with it, rift's place calmed as comet.js
  // calmPlaces calms it (comet's nav.js calmed: no pick, search, chips or count); then RAM marks rift again. ((FIX-2Cx4, item 2) And
  // stamped calmed, whatever it held, as RAM's calmPlaces stamps it since: comet's voids act only on a place so stamped.))
  const ramClear = async w => {
    S.setShared("comet.mark", null); S.setShared("comet.track", null);
    const k = `comet.place.${RIFT}`, p = w.h.shared.get(k);
    if (p && typeof p === "object" && !Array.isArray(p)) { const c = { ...p }; for (const n of ["sel", "find", "kinds", "count"]) delete c[n]; c.sel = null; c.calmed = Date.now(); S.setShared(k, c); }
    await tick(300);
    S.setShared("comet.mark", { space: RIFT, at: Date.now() }); await tick(300);
  };
  // ((FIX-2Cx, its third run) RAM's Stop tracking in comet as RAM_DIR's RAM runs it (main.js cometMark's untrack branch, with its
  // comet.js trackOf and leftUntrack, compiled from their source as cap2c reads RAM's), on comet's shared values.) ((FIX-2Cx3,
  // item 1) LABEL the row's; leftUntrack read with its parameters as RAM_DIR declares them (9e870ff5's (id, terminal), (id) since.)
  const ramUntrack = (w, terminal, space, label = "&3 sleep 10") => {
    const { readFileSync } = RAM_FS;
    const src = readFileSync(`${process.env.RAM_DIR}/mods/ram/main.js`, "utf8"), cm = readFileSync(`${process.env.RAM_DIR}/mods/ram/comet.js`, "utf8");
    const body = src.match(/^( *)if \(track && \(action === "untrack" \|\| [^\n]*\) \{\n([\s\S]*?)\n\1  cx\.notify\(\);\n\1  continue;\n\1\}$/m)?.[2];
    const tb = cm.match(/^export function trackOf\(v\) \{\n([\s\S]*?)\n\}$/m)?.[1], lu = cm.match(/^export function leftUntrack\((\w+(?:, \w+)*)\) \{\n([\s\S]*?)\n\}$/m);
    const LEFT = cm.match(/^export const COMET_LEFT = "([^"]+)";$/m)?.[1];
    if (!body || !tb) throw new Error(`38ru: RAM's untrack or trackOf not found in ${process.env.RAM_DIR}`);
    const get = k => w.h.shared.get(k) ?? null, put = (k, v) => S.setShared(k, v);
    const leftUntrack = lu ? new Function("shared", "setShared", "COMET_LEFT", ...lu[1].split(", "), lu[2]).bind(null, get, put, LEFT) : () => { throw new Error(`38ru: ${process.env.RAM_DIR}'s main.js calls a leftUntrack its comet.js lacks`); };
    new Function("was", "track", "id", "setShared", "COMET_TRACK", "leftUntrack", body)(new Function("v", tb)(get("comet.track")), { terminal, label }, space, put, "comet.track", leftUntrack);
  };
  // ((FIX-2Cx3, item 1) T1's HEAP row let go on pane P (RAM's side column dragging it: shared ram.track.drag, P's window observers).)
  const dropOnP = async (w, P, allP, term, label) => {
    const box = { x: 0, y: 0, width: 900, height: 800 }, ev = (x, y, more = {}) => ({ position: { x, y }, local_position: { x, y }, bounds: box, modifiers: {}, ...more });
    S.setShared("ram.track.drag", { at: Date.now(), space: RIFT, terminal: term, label });
    await allP(); await allP(30);
    w.fire(S.tree(P).root, "on_window_mouse_move", ev(300, 200, { pressed_button: "left" }));
    await allP();
    w.fire(S.tree(P).root, "on_window_mouse_up:left", ev(300, 200, { button: "left", click_count: 1 }));
    await allP(60);
    S.setShared("ram.track.drag", null);
    await allP(); await allP(10);
  };
  // ((FIX-2Cx3, item 3) A pane docked on rift as RAM docks it (PANE in tab tb1 beside p1, its record TOK, rift picked in its @ list),
  // Herdr listing the comet panes PANES, drawn with EXTRA, at work 300 ms; and a search typed in it as he types one.)
  const dockRift = async (w, pane, tok, extra = [], panes = [pane]) => {
    H().panes = [TERM(1), ...panes.map(x => ({ ...PANE, pane: x })), TERM(3)];
    S.setShared("comet.panes", { ...(w.h.shared.get("comet.panes") ?? {}), [tok]: { pane, beside: "p1", point: RIFT, at: Date.now() } });
    const V = S.open(w.mod.main.default, { dock: tok }, pane);
    const allV = draws({ root: V }, extra);
    await allV(10); await allV(10);
    await busy(w, allV, 300, { rg: true });
    return { V, allV };
  };
  const searchIn = async (w, V, allV, what) => {
    S.call(V, "event", cx => { const F = V.monitor.filters; F.focus(cx); F.setText(what, cx); F.typeKey({ key: "escape" }, cx); }); await allV(); await allV(10);
    await busy(w, allV, 300, { rg: true });
  };
  // ((FIX-2Cx3, item 4) RAM's own moves of the mark, as RAM_DIR's RAM runs them: its main.js cometMark loop (the mark moved onto a
  // space, or RAM's Clear of the marked one), with its comet.js (moveMark, calmPlaces, initForget and the rest), both compiled from
  // RAM_DIR's source and run on comet's shared values, comet-core's calls going to the fake comet-core (as RAM's exec would). Herdr's
  // and RAM's other modules stood in; RAM's methods the loop calls on this RAM (cometKeep, cometEmptyPanes, cometNamed, initAlways)
  // stood in for a RAM with no comet pane open, which is checked.)
  let ramMods = null;
  const ramCode = () => ramMods ??= (() => {
    const { readFileSync } = RAM_FS;
    const main = readFileSync(`${process.env.RAM_DIR}/mods/ram/main.js`, "utf8"), cm = readFileSync(`${process.env.RAM_DIR}/mods/ram/comet.js`, "utf8");
    const loop = main.match(/^( *)while \(this\.cometMoves\.length && !this\.cometClosed\) \{\n([\s\S]*?)\n\1\}$/m)?.[2];
    const fromComet = main.match(/^import \{([^}]*)\} from "\.\/comet\.js";$/m)?.[1]?.split(",").map(s => s.trim()).filter(Boolean);
    if (!loop || !fromComet) throw new Error(`38: RAM's cometMark loop or its comet.js import not found in ${process.env.RAM_DIR}`);
    const imported = [...cm.matchAll(/^import \{([^}]*)\} from "[^"]+";$/gm)].flatMap(m => m[1].split(",").map(s => s.trim()).filter(Boolean));
    const body = cm.replace(/^import \{[^}]*\} from "[^"]+";$/gm, "").replace(/^export (?=(?:async )?function |const |let |class )/gm, "");
    return { loop, fromComet, imported, body, main };
  })();
  // (MORE: further moves [ACTION, ID] queued behind it, RAM's loop taking each in turn with no frame drawn between.) ((FIX-2Cx4, item 2)
  // O.panes: RAM with comet panes open, its cometKeep and cometEmptyPanes as its main.js has them (the spaces the comet panes Herdr
  // lists show; the records showing the space keep their entries, their point dropped), by its comet.js paneShows and unpointed.)
  // ((FIX-2Cx6, item 5; REV-FIX-2Cx4's Nit 8) RAM's own: cometKeep, cometEmptyPanes and the cometPanes they read compiled from RAM_DIR's
  // main.js as the loop is (its comet.js names from the compiled comet.js, Herdr's panes() the stub's list), on a RAM with no space
  // watched all the time; they were copies of RAM's, which a later change to RAM's methods would have hidden behind.)
  const ramDo = async (w, action, id, more = [], o = {}) => {
    const { loop, fromComet, imported, body, main } = ramCode();
    const notes = [];
    const get = k => w.h.shared.get(k) ?? null, put = (k, v) => S.setShared(k, v);
    const exec = async (bin, args, opts) => w.core.exec(args, opts ?? {}, null);
    const no = name => () => { throw new Error(`38: RAM's ${name} isn't stood in for this check`); };
    const herdr = { shared: get, setShared: put, exec, home: () => "/Users/u", errorWords: e => String(e?.message ?? e), notify: o => notes.push(o), COMET_CORE: "/.local/bin/comet-core", COMET_MS: 5000,
      globalThis: { "comet.vm": { at: 0 } } };
    const standIn = n => n in herdr ? herdr[n] : /^[A-Z_]+$/.test(n) ? "#000000" : no(n);
    const cmArgs = imported.map(standIn);
    const cmGet = new Function(...imported, "globalThis", `"use strict";\n${body}\nreturn n => eval(n);`)(...cmArgs, herdr.globalThis);
    const RESERVED = new Set(["this", "if", "else", "const", "let", "var", "return", "continue", "break", "await", "async", "new", "typeof", "of", "in", "for", "while", "true", "false", "null", "undefined", "try", "catch", "finally", "function", "do", "instanceof", "void", "delete", "throw", "class", "default", "switch", "case"]);
    const names = [...new Set(loop.match(/(?<![\w$.])[A-Za-z_$][\w$]*/g))].filter(n => !RESERVED.has(n) && (fromComet.includes(n) || ["shared", "setShared", "errorWords", "notify", "cx"].includes(n)));
    // (RAM's method NAME from RAM_DIR's main.js, its free names bound as the loop's are: comet.js's from the compiled comet.js, and
    // Herdr's shared, setShared and panes.)
    const ramMethod = name => {
      const mm = main.match(new RegExp(`^  ${name}\\(([^)]*)\\) \\{\\n([\\s\\S]*?)\\n  \\}$`, "m"));
      if (!mm) throw new Error(`38: RAM's ${name} not found in ${process.env.RAM_DIR}`);
      const ids = [...new Set(mm[2].match(/(?<![\w$.])[A-Za-z_$][\w$]*/g))].filter(n => !RESERVED.has(n) && (fromComet.includes(n) || ["shared", "setShared", "panes"].includes(n)));
      const vals = ids.map(n => n === "panes" ? () => H().panes ?? [] : n === "shared" ? get : n === "setShared" ? put : cmGet(n));
      return new Function(...ids, `"use strict";\nreturn function (${mm[1]}) {\n${mm[2]}\n};`)(...vals);
    };
    const vals = names.map(n => n === "cx" ? { notify() {} } : fromComet.includes(n) ? cmGet(n) : herdr[n]);
    const recs = Object.values(get("comet.panes") ?? {});
    const me = { cometMoves: [[action, id], ...more].map(([a, x]) => ({ action: a, id: x, track: null })), cometClosed: false, cometAlways: new Set(),
      ...(o.panes ? { cometPanes: ramMethod("cometPanes"), cometKeep: ramMethod("cometKeep"), cometEmptyPanes: ramMethod("cometEmptyPanes") } : {
        cometKeep: () => { if (recs.length) throw new Error("38: RAM's cometKeep stood in for no comet pane, but comet.panes has one"); return new Set(); },
        cometEmptyPanes: x => { if (recs.some(r => r?.point === x)) throw new Error("38: RAM's cometEmptyPanes stood in for no comet pane on the space, but one shows it"); } }),
      cometNamed: x => x, initAlways: () => false, cometCloseAll: no("cometCloseAll") };
    const run = new Function(...names, `"use strict";\nreturn async function () {\n  while (this.cometMoves.length && !this.cometClosed) {\n${loop}\n  }\n};`)(...vals);
    let done = false, err = null;
    run.call(me).then(() => { done = true; }, e => { err = e; done = true; });
    for (let i = 0; i < 200 && !done; i++) { await S.settle(); await S.advance(10); await S.settle(); }
    if (err) throw err;
    assert(done, `(38: RAM's ${action} of ${id} ended)`);
    return notes;
  };
  // ((FIX-2Cx3, item 7; REV-FIX-2Cx's Nit 8) The scenes that run RAM's own code (RAM_DIR's) pass apart from the rest of 38, and without
  // RAM_DIR each is a SKIP line of its own after 38's PASS, counted in the suite's last line: a SKIP inside 38's PASS read as checked.)
  const RAM38 = ["ru", "ru2", "rc", "rq", "xr", "w1", "y3", "y5", "y6", "y7", "w2c", "w2d", "w4", "d1", "d2", "d3", "de", "w2x", "w2h", "w2g"], ran38 = [], skip38 = [];
  let main38 = 0;
  // ((FIX-2Cx4, item 2) His own clear in a pane: scenes of their own, after this loop.)
  const HAND38 = ["x1", "x2", "x3", "x4", "x5", "x6", "xr", "w1"];
  // ((FIX-2Cx4, item 3) A switch that forgets: a scene of its own, after those.)
  const SOLO38 = ["z", "q1", "q2", "q3"];
  // ((FIX-2Cx5) FIX-2Cx4's three edges: scenes of their own, after those.)
  const EDGE38 = ["y1", "y2", "y3", "y4", "y5", "y6", "y7", "y8"];
  // ((FIX-2Cx6, item 1) Two windows: scenes of their own, after those; the layout and an open pane, after them. (Item 2) The layout's
  // copy ending within a frame of RAM's Clear (de: edge (d)'s guard, 38e being taken), after those.)
  const WIN38 = ["w2a", "w2b", "w2c", "w2d", "w4", "w2e", "w2ea", "w2ep", "wr", "wrp", "w2x", "w2h", "w2g"], PANE38 = ["pc", "a2m", "fr", "frp", "fmp", "pf", "re"], END38 = ["d1", "d2", "d3", "de"];
  // ((FIX-2Cx7, item 1) Two comet panes ended in one pass, and Herdr closing one of two panes: scenes of their own, after those.)
  const ONE38 = ["tc", "tct", "tcl", "tci", "qt", "qt2", "tcr", "tsn", "hr3", "hr", "hri"];
  const LIST38 = (process.env.TRACK2C_38 ?? "a,b,c,d,e,f,g,clr,mv,gc,live,lt,ut,lc,ls,lv,lp,lpt,ru,ut2,ru2,sw1,sw2,lv1,rn,rp,rc,rq,x1,x2,x3,x4,x5,x6,xr,w1,z,q1,q2,q3,y1,y2,y3,y4,y5,y6,y7,y8,w2a,w2b,w2c,w2d,w4,w2e,w2ea,w2ep,wr,wrp,w2x,w2h,w2g,pc,a2m,fr,frp,fmp,pf,re,d1,d2,d3,de,tc,tct,tcl,tci,qt,qt2,tcr,tsn,hr3,hr,hri").split(",");
  for (const how of LIST38) {
    if (RAM38.includes(how) && !process.env.RAM_DIR) { skip38.push(how); continue; }
    if (HAND38.includes(how) || SOLO38.includes(how) || EDGE38.includes(how) || WIN38.includes(how) || PANE38.includes(how) || END38.includes(how) || ONE38.includes(how)) continue;
    const live = how === "f", shared0 = how === "e" || live || how === "lp", cleared = how === "clr" || how === "mv" || how === "gc" || how === "lv";
    const retrack = how === "ut2" || how === "ru2", untracks = how === "ut" || how === "ru" || retrack;
    const tracks = ["lt", "ut", "lc", "ls", "lpt", "ru", "ut2", "ru2", "rn", "rp", "rc", "rq"].includes(how), lives = ["live", "lt", "ut", "lc", "ls", "lv", "lp", "lpt", "ru", "ut2", "ru2", "lv1", "rn", "rp", "rc", "rq"].includes(how), withP = live || untracks;
    const { w, m } = await open("layout", { scene: { rg: true }, ...(withP ? { shared: { "comet.panes": PANE_REC }, panes: [TERM(1), PANE, TERM(3)] } : {}) });
    let P = withP ? S.open(w.mod.main.default, { dock: "tok1" }, "p50") : null;
    w.views = P ? [w.root, P] : [w.root];
    const all = draws(w, P ? [P] : []);
    await busy(w, all, 300, { rg: true });
    // ((lt, ut, lc) The layout tracking T3 first (its HEAP row let go on RAM's button: the mark, then comet.track).)
    if (tracks) { await dropOnButton(all); await busy(w, all, 300, { rg: true }); }
    await narrowOn(w.root, all);
    await busy(w, all, 300, { rg: true });
    const tr0 = tracks ? w.h.shared.get("comet.track") : null;
    if (tracks) assert(m.tracked()?.terminal === T3 && byIdIn(w.root, "top-track"), `(38${how}: the layout on rift tracks T3: ${JSON.stringify(tr0)})`);
    const left = { find: m.filters.good, kinds: m.filters.kinds, count: m.filters.count, sel: m.sel };
    assert(m.space?.id === RIFT && left.find === "rg" && left.kinds?.includes("read") && Number.isInteger(left.count) && left.sel === `circle:${RG}` && findDrawn(w.root).clear, `(38${how}: the layout on rift narrowed: ${said(m)}, ${JSON.stringify(findDrawn(w.root))})`);
    let v = w.root;
    if (live) {
      // ((f) P on rift with the layout: its own search "sleep", written last; the mark moved to Init and back while both live.)
      S.call(P, "event", cx => { const F = P.monitor.filters; F.focus(cx); F.setText("sleep", cx); F.typeKey({ key: "escape" }, cx); }); await all(); await all(10);
      assert.equal(w.h.shared.get(`comet.place.${RIFT}`)?.find, "sleep", "(38f: P's search written last into rift's place)");
      S.setShared("comet.mark", { space: "mac", at: Date.now() });
      await all(); await all(10); await all(300);
      assert(m.space?.id === "mac", `(38f: the layout followed the mark to Init: ${said(m)})`);
      S.setShared("comet.mark", { space: RIFT, at: Date.now() });
    } else if (lives) {
      // ((live) Probe 90's: the living layout follows RAM's move of the mark to Init (comet.layout is Init's from then), P docked on
      // rift draws rift's narrowing, searches "sleep" and Herdr closes it, then RAM's move back. (lt) Tracking T3, RAM's move to
      // Init (the mark, comet.track cleared in the same turn: RAM's cometMark), and back. (ut) P on rift beside it from the start,
      // the mark moved to Init by comet's own @ list (comet.track stays: P shows rift), P's chip ✕ (his untrack), Herdr closes P,
      // the mark back. (lc) As lt, then RAM's Clear of Init (the layout follows to no space: a close) and rift marked again. (ls) As
      // lt, then ← RAM on Init, RAM's mark of rift, the layout shown (a new copy): only the narrowing comes back, the track lived
      // with the copy that left. (lv) Untracked, ← RAM on Init, RAM's mark of rift and its Clear, rift marked again, P docked on
      // rift searching "sleep" and closed by Herdr, the layout shown: plain (nav.js leftVoid). (lp) P docked on rift searching "sleep" lives on as the mark comes back: the layout draws
      // P's "sleep" (one narrowing while a pane is open: nav.js leftVoid). (lpt) As lt with P docked on rift while the layout is away,
      // living on, changing nothing, as the mark comes back: the narrowing back from the place, the track not (nav.js leftBack: no
      // track put back while a pane holds the place).) ((FIX-2Cx3, item 3) (lv1) P docked on rift searching "sleep", Q docked there
      // too, Herdr closes both, the mark back: as he left it. ((FIX-2Cx3, item 4) (rn) As lt to Init, ← RAM, the layout shown on Init,
      // RAM marks rift; (rc) the same with RAM's Clear of Init before the layout is shown (on no space), RAM's moves and Clear its own
      // code (RAM_DIR's): only the narrowing comes back, never the track he left before the copy ended.)
      const ramMove = (space, clearTrack) => { S.setShared("comet.mark", { space, at: Date.now() }); if (clearTrack) S.setShared("comet.track", null); };
      if (how === "rc" || how === "rq") await ramDo(w, "mark", "mac");
      else ramMove("mac", how === "lt" || how === "lc" || how === "ls" || how === "lpt" || how === "rn" || how === "rp");
      await all(); await all(10); await all(300);
      assert(m.space?.id === "mac", `(38${how}: the layout followed the mark to Init: ${said(m)})`);
      if (how === "rc" || how === "rq") assert(w.h.shared.get("comet.track") == null && w.h.shared.get("comet.left")?.spaces?.[RIFT]?.track?.terminal === T3, `(38${how}: RAM's move to Init cleared comet.track; the layout keeps T3's track for rift: ${JSON.stringify([w.h.shared.get("comet.track"), w.h.shared.get("comet.left")])})`);
      if (how === "lv1") {
        const { V: P1, allV: allP1 } = await dockRift(w, "p50", "tok1", [w.root], ["p50", "p60"]);
        w.views = [w.root, P1];
        assert(P1.monitor.space?.id === RIFT && P1.monitor.filters.good === "rg" && P1.monitor.filters.kinds?.includes("read") && P1.monitor.filters.count === left.count, `(38lv1: P docked on rift draws rift's narrowing, as the layout left it: ${said(P1.monitor)})`);
        await searchIn(w, P1, allP1, "sleep");
        const { V: Q } = await dockRift(w, "p60", "tok2", [w.root, P1], ["p50", "p60"]);
        w.views = [w.root, P1, Q];
        assert(Q.monitor.space?.id === RIFT && Q.monitor.filters.good === "sleep", `(38lv1: Q docked on rift takes the place P changed: ${said(Q.monitor)})`);
        S.run("pane.close", { pane: "p50" }); S.run("pane.close", { pane: "p60" });
        await tick(10); await tick(300);
        assert(H().dead.has(P1) && H().dead.has(Q), "(38lv1: Herdr closed P and Q)");
        await tick(700);
        w.views = [w.root];
      }
      if (how === "rc" || how === "rn" || how === "rp") {
        await w.click("top-back");
        await S.closeCopy(w.root);
        await tick(200);
        if (how === "rp") {
          // ((rp) P docked on rift (it draws rift's narrowing), its search "sleep", Herdr closes it: its end puts back the narrowing the
          // layout kept for rift, though the copy that kept it ended (only its tracks went with it).)
          const { V: P1, allV: allP1 } = await dockRift(w, "p50", "tok1");
          w.views = [P1];
          assert(P1.monitor.space?.id === RIFT && P1.monitor.filters.good === "rg" && !P1.monitor.tracked(), `(38rp: P docked on rift draws rift's narrowing, as the layout left it, tracking nothing: ${said(P1.monitor)})`);
          await searchIn(w, P1, allP1, "sleep");
          S.run("pane.close", { pane: "p50" });
          await tick(10); await tick(300);
          assert(H().dead.has(P1), "(38rp: Herdr closed P)");
          await tick(700);
        }
        if (how === "rc") {
          await ramDo(w, "unmark", "mac");
          assert(w.h.shared.get("comet.mark") == null && w.h.shared.get("comet.track") == null, `(38rc: RAM's Clear of Init cleared the mark and the track: ${JSON.stringify([w.h.shared.get("comet.mark"), w.h.shared.get("comet.track")])})`);
        }
        v = S.open(w.mod.main.default, {});
        w.views = [v];
        const allL = draws({ root: v }, []);
        await allL(10); await allL(10); await allL(300);
        assert((v.monitor.space?.id ?? null) === (how === "rc" ? null : "mac"), `(38${how}: the layout shown on ${how === "rc" ? "no space" : "Init"}: ${said(v.monitor)})`);
        if (how === "rc") await ramDo(w, "mark", RIFT); else ramMove(RIFT, false);
      }
      if (how === "live" || how === "lp" || how === "lpt") {
        H().panes = [TERM(1), PANE, TERM(3)];
        S.setShared("comet.panes", { tok1: { pane: "p50", beside: "p1", point: RIFT, at: Date.now() } });
        P = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
        w.views = [w.root, P];
      }
      if (how === "live" || untracks || how === "lp" || how === "lpt") {
        const allP = draws({ root: P }, [w.root]);
        await allP(10); await allP(10);
        await busy(w, allP, 300, { rg: true });
        // ((live, lp, lpt) P docked after the layout left draws rift's narrowing; (ut) P, open before the layout narrowed, keeps its own.)
        assert(P.monitor.space?.id === RIFT && (untracks || P.monitor.filters.good === "rg" && P.monitor.filters.kinds?.includes("read") && P.monitor.filters.count === left.count), `(38${how}: P on rift draws rift's narrowing, as the layout left it: ${said(P.monitor)})`);
        if (untracks) {
          assert(P.monitor.tracked()?.terminal === T3, `(38${how}: P on rift shows T3 tracked: ${JSON.stringify(w.h.shared.get("comet.track"))})`);
          // ((ut2, ru2) T1's row let go on P: P tracks T1, the layout's kept track for rift still T3's.)
          if (retrack) {
            await dropOnP(w, P, allP, T1, "&1 ssh");
            assert(P.monitor.tracked()?.terminal === T1 && w.h.shared.get("comet.left")?.spaces?.[RIFT]?.track?.terminal === T3, `(38${how}: T1 let go on P: P tracks T1, the layout's kept track for rift is T3's: ${JSON.stringify([w.h.shared.get("comet.track"), w.h.shared.get("comet.left")?.spaces?.[RIFT]?.track])})`);
          }
          // ((ru) RAM's Stop tracking in comet on T3's HEAP row (ram.comet.do untrack: main.js cometMark), RAM_DIR's code; (ru2) on T1's.)
          if (how === "ru" || how === "ru2") { assert(w.h.shared.get("comet.left")?.spaces?.[RIFT]?.track?.terminal === T3, `(38${how}: the layout away keeps T3's track for rift: ${JSON.stringify(w.h.shared.get("comet.left"))})`); if (retrack) ramUntrack(w, T1, RIFT, "&1 ssh"); else ramUntrack(w, T3, RIFT); }
          else S.call(P, "event", cx => P.monitor.untrack(cx));
          await allP(); await allP(10);
          assert.equal(w.h.shared.get("comet.track") ?? null, null, `(38${how}: ${how === "ru" || how === "ru2" ? "RAM's Stop tracking in comet" : "his ✕ on P's chip"}: nothing tracked)`);
        } else if (how !== "lpt") {
          S.call(P, "event", cx => { const F = P.monitor.filters; F.focus(cx); F.setText("sleep", cx); F.typeKey({ key: "escape" }, cx); }); await allP(); await allP(10);
          await busy(w, allP, 300, { rg: true });
        }
        if (how !== "lp" && how !== "lpt") {
          S.run("pane.close", { pane: "p50" });
          await tick(10); await tick(300);
          assert(H().dead.has(P), `(38${how}: Herdr closed P)`);
          await tick(700);
          w.views = [w.root];
        }
      }
      if (how === "lc") {
        // (RAM's Clear of Init: the mark cleared (the layout follows to no space), Init's place calmed; then RAM marks rift.)
        S.setShared("comet.mark", null);
        await all(); await all(10); await all(300);
        assert(m.space === null, `(38lc: the layout follows the cleared mark to no space: ${said(m)})`);
      }
      if (how === "ls" || how === "lv") {
        // (← RAM on Init: the layout's copy ends at the switch; RAM marks rift ((lv) and clears it, then marks it again); the layout
        // shown: a new copy.)
        await w.click("top-back");
        await S.closeCopy(w.root);
        await tick(200);
        ramMove(RIFT, false);
        await tick(300);
        if (how === "lv") {
          // ((lv) RAM's Clear of rift, rift marked again; P docked on rift (plain: the Clear's), its search "sleep", closed by
          // Herdr: its end puts back no kept narrowing of the layout's (nav.js leftVoid dropped it as P took the calmed place).)
          await ramClear(w);
          H().panes = [TERM(1), PANE, TERM(3)];
          S.setShared("comet.panes", { tok1: { pane: "p50", beside: "p1", point: RIFT, at: Date.now() } });
          const Q = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
          w.views = [Q];
          const allQ = draws({ root: Q }, []);
          await allQ(10); await allQ(10);
          await busy(w, allQ, 300, { rg: true });
          assert(Q.monitor.space?.id === RIFT && plain(Q.monitor), `(38lv: P docked on rift after RAM's Clear starts plain: ${said(Q.monitor)})`);
          S.call(Q, "event", cx => { const F = Q.monitor.filters; F.focus(cx); F.setText("sleep", cx); F.typeKey({ key: "escape" }, cx); }); await allQ(); await allQ(10);
          await busy(w, allQ, 300, { rg: true });
          S.run("pane.close", { pane: "p50" });
          await tick(10); await tick(300);
          assert(H().dead.has(Q), "(38lv: Herdr closed P)");
          await tick(700);
        }
        v = S.open(w.mod.main.default, {});
        w.views = [v];
      } else if (how === "rq") {
        // ((rq) RAM's Clear of Init and its mark of rift, queued in RAM's loop back to back: the living layout draws no frame between,
        // so it never sees the Clear (it follows from Init to rift); RAM's Clear drops the kept tracks itself (RAM's comet.js
        // leftCleared). RAM 8d872620 left them, and the layout on rift tracked T3 again.)
        await ramDo(w, "unmark", "mac", [["mark", RIFT]]);
        assert(w.h.shared.get("comet.mark")?.space === RIFT && m.space?.id === "mac", `(38rq: RAM's Clear and mark ran with no frame of the layout's between: ${JSON.stringify([w.h.shared.get("comet.mark"), m.space?.id])})`);
      } else if (how !== "rc" && how !== "rn" && how !== "rp") ramMove(RIFT, false);
    } else if (how === "c") {
      // ((c) The layout living on: the mark moved to Init (another copy, or the layout's own @ list), then back to rift.)
      S.setShared("comet.mark", { space: "mac", at: Date.now() });
      await all(); await all(10); await all(300);
      assert(m.space?.id === "mac", `(38c: the layout followed the mark to Init: ${said(m)})`);
      S.setShared("comet.mark", { space: RIFT, at: Date.now() });
    } else {
      // (← RAM: the layout's copy ends at the switch, its view kept.)
      await w.click("top-back");
      await S.closeCopy(w.root);
      await tick(200);
      if (how === "sw1" || how === "sw2") {
        // ((FIX-2Cx3, item 3; REV-FIX-2Cx's issue 3, its probe 91) (sw1) P docked on rift (it draws rift's narrowing), its search
        // "sleep"; Q docked there too, taking the place P changed; Herdr closes both. (sw2) P's @ list: Init, then rift again, before
        // Herdr closes it. The layout back as he left it: 654b4c65 voided the kept narrowing as Q (or P back on rift) took the place.)
        const { V: P1, allV: allP1 } = await dockRift(w, "p50", "tok1", [], how === "sw1" ? ["p50", "p60"] : ["p50"]);
        w.views = [P1];
        assert(P1.monitor.space?.id === RIFT && P1.monitor.filters.good === "rg" && P1.monitor.filters.kinds?.includes("read") && P1.monitor.filters.count === left.count, `(38${how}: P docked on rift draws rift's narrowing, as the layout left it: ${said(P1.monitor)})`);
        await searchIn(w, P1, allP1, "sleep");
        if (how === "sw1") {
          const { V: Q } = await dockRift(w, "p60", "tok2", [P1], ["p50", "p60"]);
          w.views = [P1, Q];
          assert(Q.monitor.space?.id === RIFT && Q.monitor.filters.good === "sleep", `(38sw1: Q docked on rift takes the place P changed: ${said(Q.monitor)})`);
        } else {
          for (const [to, name] of [["mac", "Init"], [RIFT, "rift"]]) { S.call(P1, "event", cx => P1.monitor.nav.point(to, name, cx)); await allP1(); await allP1(10); await busy(w, allP1, 300, { rg: true }); }
          assert(P1.monitor.space?.id === RIFT && P1.monitor.filters.good === "sleep", `(38sw2: P picked Init and then rift in its @ list, its own search on: ${said(P1.monitor)})`);
        }
        S.run("pane.close", { pane: "p50" });
        if (how === "sw1") S.run("pane.close", { pane: "p60" });
        await tick(10); await tick(300);
        assert(H().dead.has(P1), `(38${how}: Herdr closed P)`);
        await tick(700);
        w.views = [];
      }
      if (how === "e") {
        // ((e) P docked on rift (the layout's view kept: P shows its narrowing), its own search "sleep" written last.)
        H().panes = [TERM(1), PANE, TERM(3)];
        S.setShared("comet.panes", { tok1: { pane: "p50", beside: "p1", point: RIFT, at: Date.now() } });
        P = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
        w.views = [P];
        const allP = draws({ root: P }, []);
        await allP(10); await allP(10);
        S.call(P, "event", cx => { const F = P.monitor.filters; F.focus(cx); F.setText("sleep", cx); F.typeKey({ key: "escape" }, cx); }); await allP(); await allP(10);
        assert.equal(w.h.shared.get(`comet.place.${RIFT}`)?.find, "sleep", "(38e: P's search written last into rift's place)");
      }
      if (how === "g" || how === "gc") {
        // ((g) P docked on Init, living on through RAM's moves; (gc) through RAM's Clear of rift.)
        H().panes = [TERM(1), PANE, TERM(3)];
        S.setShared("comet.panes", { tok1: { pane: "p50", beside: "p1", point: "mac", at: Date.now() } });
        P = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
        w.views = [P];
        const allP = draws({ root: P }, []);
        await allP(10); await allP(10);
        assert.equal(P.monitor.space?.id, "mac", `(38${how}: P docked on Init)`);
      }
      if (!["d", "clr", "gc", "sw1", "sw2"].includes(how)) {
        // (RAM's moves (main.js cometMark: the mark written, comet.track cleared when it leaves the track's space): to Init, back.)
        S.setShared("comet.mark", { space: "mac", at: Date.now() });
        await tick(300);
        S.setShared("comet.mark", { space: RIFT, at: Date.now() });
        await tick(300);
      }
      if (cleared) await ramClear(w);
      if (how === "g" || how === "gc") {
        // ((g) P picks rift in its @ list (it follows): it draws rift's narrowing there; (gc) after RAM's Clear it starts plain
        // (its follow drops the kept narrowing the Clear voided: nav.js layoutVoid), searches "sleep" and Herdr closes it.)
        const allP = draws({ root: P }, []);
        S.call(P, "event", cx => P.monitor.nav.point(RIFT, "rift", cx));
        await allP(); await allP(10);
        await busy(w, allP, 300, { rg: true });
        assert(P.monitor.space?.id === RIFT && (how === "gc" ? plain(P.monitor) : P.monitor.filters.good === "rg" && P.monitor.filters.kinds?.includes("read") && P.monitor.filters.count === left.count), `38${how}: P, living on through ${how === "gc" ? "RAM's Clear, picks rift: it starts plain there" : "the mark's moves, picks rift: it draws rift's narrowing, as the layout left it"} (${said(P.monitor)})`);
        if (how === "gc") {
          S.call(P, "event", cx => { const F = P.monitor.filters; F.focus(cx); F.setText("sleep", cx); F.typeKey({ key: "escape" }, cx); }); await allP(); await allP(10);
          await busy(w, allP, 300, { rg: true });
          S.run("pane.close", { pane: "p50" });
          await tick(10); await tick(300);
          assert(H().dead.has(P), "(38gc: Herdr closed P)");
          await tick(700);
        }
      }
      if (how === "b" || cleared) {
        // ((b) P docked on rift as RAM docks it (a new pane, its record, rift picked in its @ list): it draws rift's narrowing;
        // (clr, mv) after RAM's Clear it starts plain.)
        H().panes = [TERM(1), PANE, TERM(3)];
        S.setShared("comet.panes", { tok1: { pane: "p50", beside: "p1", point: RIFT, at: Date.now() } });
        const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
        w.views = [P];
        const allP = draws({ root: P }, []);
        await allP(10); await allP(10);
        await busy(w, allP, 300, { rg: true });
        assert(P.monitor.space?.id === RIFT && (cleared ? plain(P.monitor) : P.monitor.filters.good === "rg" && P.monitor.filters.kinds?.includes("read") && P.monitor.filters.count === left.count), `38${how}: P docked on rift after ${cleared ? "RAM's Clear starts plain" : "the mark moved off it and back draws rift's narrowing, as the layout left it"} (${said(P.monitor)})`);
        S.call(P, "event", cx => { const F = P.monitor.filters; F.focus(cx); F.setText("sleep", cx); F.typeKey({ key: "escape" }, cx); }); await allP(); await allP(10);
        await busy(w, allP, 300, { rg: true });
        S.run("pane.close", { pane: "p50" });
        await tick(10); await tick(300);
        assert(H().dead.has(P), `(38${how}: Herdr closed P)`);
        await tick(700);
      }
      v = S.open(w.mod.main.default, {});
      w.views = P && !H().dead.has(P) ? [v, P] : [v];
    }
    const allv = draws({ root: v }, P && !H().dead.has(P) ? [P] : []);
    const bad = [];
    let n = 0;
    for (let t = 0; t < 1500; t += 50) {
      if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(scene(w.seq, H().clock, { rg: true })); }
      await allv(t ? 50 : 0);
      const mm = v.monitor, f = findDrawn(v);
      if (mm.space?.id !== RIFT) continue;
      n++;
      const wrong = shared0 ? mm.filters.good !== "sleep" || f.text !== "sleep"
        : cleared ? !plain(mm) || f.clear || f.text !== "search"
        : mm.filters.good !== "rg" || f.text !== "rg" || !f.clear || !mm.filters.kinds?.includes("read") || mm.filters.count !== left.count || (t >= 300 && mm.pic && mm.sel !== left.sel) || (tracks && (how === "lt" ? mm.tracked()?.terminal !== T3 || !byIdIn(v, "top-track") : Boolean(mm.tracked()) || Boolean(byIdIn(v, "top-track"))));
      if (wrong && bad.length < 3) bad.push(`at ${t} ms: ${said(mm)}, its search field ${JSON.stringify(f)}${tracks ? `, tracking ${mm.tracked()?.terminal ?? "nothing"}${byIdIn(v, "top-track") ? ` (chip "${text(byIdIn(v, "top-track")).slice(0, 30)}")` : " (no chip)"}` : ""}`);
    }
    const pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null;
    const trNow = w.h.shared.get("comet.track") ?? null;
    assert(n >= 25 && !bad.length && (shared0 || (cleared ? !(pl?.find || pl?.kinds || pl?.sel || pl?.count) : pl?.find === "rg" && pl?.kinds?.includes("read") && pl?.count === left.count && pl?.sel === left.sel)), `38${how}: ${{ a: "← RAM, RAM moved the mark to Init and back to rift (the review's B1n)", b: "← RAM, RAM's moves, P docked on rift and closed by Herdr (B1)", clr: "← RAM, RAM's Clear of rift and rift marked again, P docked on rift and closed by Herdr", mv: "← RAM, RAM's moves, RAM's Clear of rift and rift marked again, P docked on rift and closed by Herdr", gc: "← RAM, P docked on Init, RAM's Clear of rift and rift marked again, P picked rift and Herdr closed it", live: "the living layout followed RAM's move to Init, P docked on rift searched sleep and Herdr closed it, the mark back (the review's probe 90 live)", lt: "the living layout tracking T3 followed RAM's move to Init (the track cleared) and back", ut: "the living layout tracking T3, P beside it on rift, comet's own move to Init, his ✕ on P's chip, Herdr closed P, the mark back", ru: "the living layout tracking T3, P beside it on rift, comet's own move to Init, RAM's Stop tracking in comet on T3 (RAM_DIR's own code), Herdr closed P, the mark back", ut2: "the living layout tracking T3, P beside it on rift, comet's own move to Init, T1 let go on P, his ✕ on P's chip, Herdr closed P, the mark back", ru2: "the living layout tracking T3, P beside it on rift, comet's own move to Init, T1 let go on P, RAM's Stop tracking in comet on T1 (RAM_DIR's own code), Herdr closed P, the mark back", sw1: "← RAM, P docked on rift searched sleep, Q docked on rift, Herdr closed both, the layout shown", sw2: "← RAM, P docked on rift searched sleep, picked Init and rift again in its @ list, Herdr closed it, the layout shown", lv1: "the living layout followed RAM's move to Init, P docked on rift searched sleep, Q docked on rift, Herdr closed both, the mark back", rn: "the living layout tracking T3 followed RAM's move to Init, ← RAM, the layout shown on Init, RAM marked rift", rp: "the living layout tracking T3 followed RAM's move to Init, ← RAM, P docked on rift searched sleep and Herdr closed it, the layout shown on Init, RAM marked rift", rc: "the living layout tracking T3 followed RAM's move to Init, ← RAM, RAM's Clear of Init, the layout shown on no space, RAM marked rift (RAM_DIR's own moves and Clear)", rq: "the living layout tracking T3 followed RAM's move to Init, RAM's Clear of Init and its mark of rift back to back, no frame of the layout's between (RAM_DIR's own code)", ls: "the living layout tracking T3 followed RAM's move to Init, ← RAM, RAM marked rift, the layout shown", lv: "the living layout followed RAM's move to Init, ← RAM, RAM marked rift and cleared it, rift marked again, P docked there and closed by Herdr, the layout shown", lp: "the living layout followed RAM's move to Init, P docked on rift searching sleep lives on, the mark back", lpt: "the living layout tracking T3 followed RAM's move to Init, P docked on rift lives on, the mark back", lc: "the living layout tracking T3 followed RAM's move to Init, RAM's Clear of Init (to no space), rift marked again", c: "the layout living on, the mark moved to Init and back", d: "a guard: ← RAM and back, no move", e: "a guard: ← RAM, P docked on rift searching sleep, RAM's moves while P lives on", f: "a guard: the layout and P on rift, P searching sleep, the mark moved to Init and back", g: "← RAM, P docked on Init, RAM's moves, P picked rift" }[how]}: the layout back on rift ${shared0 ? "draws P's search (the views share one narrowing while a pane is open: left as it is)" : cleared ? "starts plain from its first frame: no search drawn, no chip on, no pick, every comet; rift's place keeps none of it" : `draws its narrowing as he left it from its first frame: its search, 👁 on, its comet count, rg picked once a picture shows; rift's place keeps them${how === "lt" ? "; tracking T3, its chip drawn" : tracks ? "; tracking nothing, no chip" : ""}`} (${bad.join("; ") || JSON.stringify(pl)})`);
    if (tracks) assert(how === "lt" ? trNow?.terminal === T3 && Number(trNow.at) === Number(tr0.at) : trNow === null, `38${how}: comet.track after the layout came back: ${JSON.stringify(trNow)} (${how === "lt" ? "T3's, with the stamp it had" : "none"})`);
    noErrors(w);
    if (RAM38.includes(how)) ran38.push(how);
    main38++;
  }
  if (main38) pass("38: the mark's moves keep each space as he left it: after RAM moved the mark off rift and back (a pane docked there and closed meanwhile, or none), or the living layout followed it away and back, or a pane living on picked rift, the layout on rift draws its search, chips, pick and comet count as he left them, as ← RAM and back with no move does; after RAM's Clear of rift, plain; while a pane on rift lives on, the layout draws the pane's narrowing, as before");
  if (ran38.length) pass(`38${ran38.join(", ")}: RAM's own Stop tracking in comet, moves and Clear, compiled from RAM_DIR's source: no track he ended, or the copy that kept it ended with, comes back`);
  // ((FIX-2Cx4, item 2; the lead's call: make it consistent, the layout back as he left it; REV-FIX-2Cx3's Low 2, its probe 38x) His own
  // clear in a pane is no Clear. The layout on rift narrowed (rg, 👁, rg picked, a comet fewer; (x4) its search alone); P docked on rift
  // (it draws rift's narrowing) clears every narrowing by hand (the pick, the chip, the comet count, the search): (x1) after ← RAM, P
  // alone, Herdr closes it, the layout shown; (x2) Q docked on rift too after P's clearing (it takes the place P cleared), both closed
  // by Herdr; (x3) P's @ list Init and then rift (P takes the place again), Herdr closes P; (x4) as x2, the layout narrowed by its
  // search alone; (x5) the living layout away on Init (RAM's move), P and Q as in x2, the mark back; (x6) as x5 with P alone. The layout
  // back on rift draws his narrowing as he left it in every frame from its first, and rift's place keeps it: the voids (nav.js
  // layoutVoid, leftVoid) act only on a place RAM's Clear or Close every comet stamped calmed, which his own clear leaves unstamped.
  // On 8c3634bb x2 to x5 came back plain (the second copy took the hand-cleared place for a Clear's), x1 and x6 as he left it.
  // RAM_DIR's own code (skipped without it): (xr) ← RAM, P docked on rift cleared by hand and still open, RAM's Clear of rift (it
  // empties P), RAM's mark of rift, Q docked on rift and closed by Herdr, the layout shown: plain from its first frame, since RAM's
  // Clear stamps a place that held nothing too (with RAM 7a9c8aa9 the kept narrowing came back across the Clear at Q's end); (w1) the
  // review's probe 38w w1: the living layout on rift tracking T3 and narrowed, RAM's Clear of rift and its mark of Init back to back
  // (no frame of the layout's between: its late follow kept rift's narrowing and T3 after the Clear, and the void went by the stamp, not
  // by its age; since FIX-2Cx5's item 2 it keeps nothing for rift, the Clear's stamp telling it: main.js follow), then RAM's mark of
  // rift: plain and tracking nothing in every frame.)
  const ranHand = [], ranRamHand = [];
  const clearAll = async (w, V, allV) => {
    const mm = V.monitor, F = mm.filters;
    S.call(V, "event", cx => mm.select(null, cx)); await allV(); await allV(10);
    for (const k of [...(F.kinds ?? [])]) { S.call(V, "event", cx => F.chip(k, cx)); await allV(); await allV(10); }
    for (let i = 0; i < 25 && F.count !== null; i++) { S.call(V, "event", cx => F.more(cx)); await allV(); await allV(10); }
    S.call(V, "event", cx => { F.focus(cx); F.setText("", cx); F.typeKey({ key: "escape" }, cx); }); await allV(); await allV(10);
    await busy(w, allV, 300, { rg: true });
  };
  const narrowsIn = p => p && typeof p === "object" ? ["sel", "find", "kinds", "count"].filter(k => p[k] !== undefined && p[k] !== null) : [];
  for (const how of LIST38.filter(x => HAND38.includes(x) && !skip38.includes(x))) {
    const { w, m } = await open("layout", { scene: { rg: true } });
    w.views = [w.root];
    const all = draws(w, []);
    await busy(w, all, 300, { rg: true });
    const ramSide = how === "xr" || how === "w1", living = how === "x5" || how === "x6", two = how === "x2" || how === "x4" || how === "x5";
    if (how === "w1") { await dropOnButton(all); await busy(w, all, 300, { rg: true }); assert(m.tracked()?.terminal === T3, "(38w1: the layout on rift tracks T3)"); }
    if (how === "x4") await searchIn(w, w.root, all, "rg"); else await narrowOn(w.root, all);
    await busy(w, all, 300, { rg: true });
    const left = { find: m.filters.good, kinds: m.filters.kinds, count: m.filters.count, sel: m.sel };
    assert(m.space?.id === RIFT && left.find === "rg" && (how === "x4" ? left.kinds === null && left.count === null : left.kinds?.includes("read") && Number.isInteger(left.count) && left.sel === `circle:${RG}`), `(38${how}: the layout on rift narrowed: ${said(m)})`);
    let v = w.root;
    if (how === "w1") {
      await ramDo(w, "unmark", RIFT, [["mark", "mac"]]);
      assert(w.h.shared.get("comet.mark")?.space === "mac" && m.space?.id === RIFT, `(38w1: RAM's Clear of rift and its mark of Init ran with no frame of the layout's between: ${JSON.stringify([w.h.shared.get("comet.mark"), m.space?.id])})`);
      await all(); await all(10); await all(300);
      const kept = w.h.shared.get("comet.left")?.spaces?.[RIFT];
      assert(m.space?.id === "mac" && kept === undefined, `(38w1: the layout's late follow to Init keeps nothing for rift, which RAM's Clear calmed under it: ${JSON.stringify(kept)})`);
      await ramDo(w, "mark", RIFT);
    } else {
      if (living) {
        S.setShared("comet.mark", { space: "mac", at: Date.now() });
        await all(); await all(10); await all(300);
        assert(m.space?.id === "mac", `(38${how}: the living layout followed RAM's move to Init: ${said(m)})`);
      } else {
        await w.click("top-back");
        await S.closeCopy(w.root);
        await tick(200);
      }
      const extra = living ? [w.root] : [];
      const { V: P1, allV: allP1 } = await dockRift(w, "p50", "tok1", extra, two || how === "xr" ? ["p50", "p60"] : ["p50"]);
      w.views = [...extra, P1];
      assert(P1.monitor.space?.id === RIFT && P1.monitor.filters.good === left.find && JSON.stringify(P1.monitor.filters.kinds) === JSON.stringify(left.kinds) && P1.monitor.filters.count === left.count, `(38${how}: P docked on rift draws rift's narrowing, as the layout left it: ${said(P1.monitor)})`);
      await clearAll(w, P1, allP1);
      assert(plain(P1.monitor) && !narrowsIn(w.h.shared.get(`comet.place.${RIFT}`)).length, `(38${how}: P cleared every narrowing by hand: ${said(P1.monitor)}; rift's place ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
      if (how === "xr") {
        // ((xr) RAM's Clear of rift while P, cleared by hand, still shows it: P emptied, rift's place calmed (RAM's comet.js calmPlaces);
        // RAM marks rift.)
        await ramDo(w, "unmark", RIFT, [], { panes: true });
        assert(w.h.shared.get("comet.mark") == null && !w.h.shared.get("comet.panes")?.tok1?.point, `(38xr: RAM's Clear of rift cleared the mark and emptied P: ${JSON.stringify([w.h.shared.get("comet.mark"), w.h.shared.get("comet.panes"), w.h.shared.get(`comet.place.${RIFT}`)])})`);
        await allP1(); await allP1(10);
        await ramDo(w, "mark", RIFT, [], { panes: true });
        await allP1(); await allP1(10);
        assert(P1.monitor.space == null && w.h.shared.get("comet.mark")?.space === RIFT, `(38xr: P shows nothing, RAM marked rift: ${said(P1.monitor)})`);
      }
      if (two || how === "xr") {
        const { V: Q } = await dockRift(w, "p60", "tok2", [...extra, P1], ["p50", "p60"]);
        w.views = [...extra, P1, Q];
        assert(Q.monitor.space?.id === RIFT && plain(Q.monitor), `(38${how}: Q docked on rift takes the place ${how === "xr" ? "RAM's Clear calmed" : "P cleared"}: ${said(Q.monitor)})`);
      }
      if (how === "x3") {
        for (const [to, name] of [["mac", "Init"], [RIFT, "rift"]]) { S.call(P1, "event", cx => P1.monitor.nav.point(to, name, cx)); await allP1(); await allP1(10); await busy(w, allP1, 300, { rg: true }); }
        assert(P1.monitor.space?.id === RIFT && plain(P1.monitor), `(38x3: P picked Init and then rift again in its @ list, his own clear on: ${said(P1.monitor)})`);
      }
      S.run("pane.close", { pane: "p50" });
      if (two || how === "xr") S.run("pane.close", { pane: "p60" });
      await tick(10); await tick(300);
      assert(H().dead.has(P1), `(38${how}: Herdr closed P${two || how === "xr" ? " and Q" : ""})`);
      await tick(700);
      if (living) { w.views = [w.root]; S.setShared("comet.mark", { space: RIFT, at: Date.now() }); }
      else { v = S.open(w.mod.main.default, {}); w.views = [v]; }
    }
    const allv = draws({ root: v }, []);
    const bad = [];
    let n = 0;
    for (let t = 0; t < 1500; t += 50) {
      if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(scene(w.seq, H().clock, { rg: true })); }
      await allv(t ? 50 : 0);
      const mm = v.monitor, f = findDrawn(v);
      if (mm.space?.id !== RIFT) continue;
      n++;
      const chip = byIdIn(v, "top-track");
      const wrong = ramSide ? !plain(mm) || f.clear || f.text !== "search" || Boolean(mm.tracked()) || Boolean(chip)
        : mm.filters.good !== left.find || f.text !== left.find || !f.clear || JSON.stringify(mm.filters.kinds) !== JSON.stringify(left.kinds) || mm.filters.count !== left.count || (t >= 300 && mm.pic && mm.sel !== left.sel);
      if (wrong && bad.length < 3) bad.push(`at ${t} ms: ${said(mm)}, its search field ${JSON.stringify(f)}, tracking ${mm.tracked()?.terminal ?? "nothing"}${chip ? ` (chip "${text(chip).slice(0, 30)}")` : ""}`);
    }
    const pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null;
    const placeOk = ramSide ? !narrowsIn(pl).length : pl?.find === left.find && JSON.stringify(pl?.kinds ?? null) === JSON.stringify(left.kinds) && (pl?.count ?? null) === left.count && (pl?.sel ?? null) === left.sel;
    assert(n >= 25 && !bad.length && placeOk && (!ramSide || w.h.shared.get("comet.track") == null), `38${how}: ${{ x1: "← RAM, P docked on rift cleared every narrowing by hand, Herdr closed it, the layout shown", x2: "← RAM, P docked on rift cleared every narrowing by hand, Q docked on rift, Herdr closed both, the layout shown", x3: "← RAM, P docked on rift cleared every narrowing by hand, picked Init and rift again in its @ list, Herdr closed it, the layout shown", x4: "the layout narrowed by its search alone, ← RAM, P docked on rift cleared it by hand, Q docked on rift, Herdr closed both, the layout shown", x5: "the living layout followed RAM's move to Init, P docked on rift cleared every narrowing by hand, Q docked on rift, Herdr closed both, the mark back", x6: "the living layout followed RAM's move to Init, P docked on rift cleared every narrowing by hand, Herdr closed it, the mark back", xr: "← RAM, P docked on rift cleared every narrowing by hand, RAM's Clear of rift while P lived (RAM_DIR's own code), RAM marked rift, Q docked on rift and closed by Herdr, the layout shown", w1: "the living layout on rift tracking T3 and narrowed, RAM's Clear of rift and its mark of Init back to back (RAM_DIR's own code), RAM marked rift" }[how]}: the layout back on rift ${ramSide ? "starts plain from its first frame and tracks nothing: no search drawn, no chip on, no pick, every comet, no tracking chip; rift's place keeps none of it" : "draws his narrowing as he left it from its first frame: its search, its chips, its comet count, its pick once a picture shows; rift's place keeps them"} (${bad.join("; ") || JSON.stringify([pl, w.h.shared.get("comet.track") ?? null])})`);
    noErrors(w);
    (ramSide ? ranRamHand : ranHand).push(how);
  }
  if (ranHand.length) pass(`38${ranHand.join(", ")}: his own clear in a pane is no Clear: whether that pane alone took the place or a second copy took it after him (another pane, or the pane back from its @ list), the layout back on rift draws his narrowing as he left it`);
  if (ranRamHand.length) pass(`38${ranRamHand.join(", ")}: RAM's own Clear (RAM_DIR's source) stamps the place it calms, one a hand clear left plain too: the layout back on rift starts plain and tracks nothing, whatever copy took the place after it`);
  // ((FIX-2Cx4, item 3; REV-FIX-2Cx3's Nit 3, its probe 38z) A switch that forgets (SWITCH_KEEPS false: nav.js keepSwitch, the one
  // place to flip it for Q5's "start fresh"): (z) the living layout on rift tracking T3 follows RAM's move to Init (comet.left keeps
  // T3 for rift); ← RAM, a close then (the mark cleared); RAM marks Init and the layout is shown there; RAM marks rift: the layout on
  // rift tracks nothing in any frame, no chip, comet.track none (main.js close: leftClosed at every end of the layout's copy). On
  // 8c3634bb (`&& !ends` skipped the drop) it drew "tracking &3 sleep 10" in every frame.)
  const ranSolo = [];
  for (const how of LIST38.filter(x => SOLO38.includes(x))) {
    if (how === "z") {
      const { w, m } = await open("layout", { scene: { rg: true } });
      w.views = [w.root];
      const all = draws(w, []);
      await busy(w, all, 300, { rg: true });
      w.mod.main.keepSwitch(false);
      await dropOnButton(all); await busy(w, all, 300, { rg: true });
      assert(m.tracked()?.terminal === T3 && byIdIn(w.root, "top-track"), "(38z: the layout on rift tracks T3)");
      S.setShared("comet.mark", { space: "mac", at: Date.now() }); S.setShared("comet.track", null);
      await all(); await all(10); await all(300);
      assert(m.space?.id === "mac" && w.h.shared.get("comet.left")?.spaces?.[RIFT]?.track?.terminal === T3, `(38z: the living layout followed RAM's move to Init, keeping T3 for rift: ${JSON.stringify(w.h.shared.get("comet.left"))})`);
      await w.click("top-back");
      await S.closeCopy(w.root);
      await tick(200);
      assert(w.h.shared.get("comet.mark") == null, `(38z: ← RAM with SWITCH_KEEPS false is a close: the mark cleared: ${JSON.stringify(w.h.shared.get("comet.mark"))})`);
      S.setShared("comet.mark", { space: "mac", at: Date.now() }); await tick(300);
      const v = S.open(w.mod.main.default, {});
      w.views = [v];
      const allv = draws({ root: v }, []);
      await allv(10); await allv(10); await allv(300);
      assert.equal(v.monitor.space?.id ?? null, "mac", "(38z: the layout shown on Init)");
      S.setShared("comet.mark", { space: RIFT, at: Date.now() }); S.setShared("comet.track", null);
      const bad = [];
      let n = 0;
      for (let t = 0; t < 1500; t += 50) {
        if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(scene(w.seq, H().clock, { rg: true })); }
        await allv(t ? 50 : 0);
        if (v.monitor.space?.id !== RIFT) continue;
        n++;
        const chip = byIdIn(v, "top-track");
        if ((v.monitor.tracked() || chip) && bad.length < 3) bad.push(`at ${t} ms: tracking ${v.monitor.tracked()?.terminal ?? "nothing"}${chip ? ` (chip "${text(chip).slice(0, 30)}")` : ""}`);
      }
      const tr = w.h.shared.get("comet.track") ?? null;
      w.mod.main.keepSwitch(null);
      assert(n >= 25 && !bad.length && tr === null, `38z: SWITCH_KEEPS false: the living layout tracking T3 followed RAM's move to Init, ← RAM (a close), the layout shown on Init, RAM marked rift: the layout on rift tracks nothing, no chip, from its first frame (${bad.join("; ") || JSON.stringify({ frames: n, track: tr })})`);
      noErrors(w);
    }
    // ((FIX-2Cx4, item 4; REV-FIX-2Cx3's Nit 5, its probe 38q) FXQ-13's case: the living layout on rift tracking T3, P docked beside
    // it on rift; comet's own moves of the mark to Init and back to rift (the mark written, comet.track kept, as markSpace does): (q1)
    // the layout drawing between them, (q2) no frame of the layout's between; Herdr closes P before the layout's next frame. The layout
    // on rift draws "tracking &3 sleep 10" in every frame and comet.track keeps T3's stamp: P's end keeps the track the layout's view
    // shows under any stamp of the mark (nav.js layoutView). On 8c3634bb q2 drew no chip in any frame (its stamp check forgot T3), q1
    // the chip in every frame.)
    if (how === "q1" || how === "q2") {
      const { w, m } = await open("layout", { scene: { rg: true }, shared: { "comet.panes": PANE_REC }, panes: [TERM(1), PANE, TERM(3)] });
      const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
      w.views = [w.root, P];
      const all = draws(w, [P]);
      await busy(w, all, 300, { rg: true });
      await dropOnButton(all); await busy(w, all, 300, { rg: true });
      const tr0 = w.h.shared.get("comet.track");
      assert(m.tracked()?.terminal === T3 && P.monitor.space?.id === RIFT && P.monitor.tracked()?.terminal === T3, `(38${how}: the layout and P on rift track T3: ${JSON.stringify(tr0)})`);
      S.setShared("comet.mark", { space: "mac", at: Date.now() });
      if (how === "q1") { await all(); await all(10); await all(300); assert(m.space?.id === "mac", `(38q1: the layout followed the mark to Init: ${said(m)})`); } else await tick(5);
      S.setShared("comet.mark", { space: RIFT, at: Date.now() });
      if (how === "q1") { await all(); await all(10); await all(300); } else await tick(5);
      assert(m.space?.id === RIFT && w.h.shared.get("comet.track")?.terminal === T3, `(38${how}: after comet's own moves to Init and back the layout is on rift, comet.track kept: ${JSON.stringify([m.space?.id, w.h.shared.get("comet.track")])})`);
      S.run("pane.close", { pane: "p50" });
      await tick(10); await tick(300); await tick(700);
      assert(H().dead.has(P), `(38${how}: Herdr closed P)`);
      w.views = [w.root];
      const allL = draws(w, []);
      const bad = [];
      let n = 0;
      for (let t = 0; t < 1000; t += 50) {
        if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(scene(w.seq, H().clock, { rg: true })); }
        await allL(t ? 50 : 0);
        if (m.space?.id !== RIFT) continue;
        n++;
        const chip = byIdIn(w.root, "top-track");
        if ((m.tracked()?.terminal !== T3 || !chip) && bad.length < 3) bad.push(`at ${t} ms: tracking ${m.tracked()?.terminal ?? "nothing"}${chip ? ` (chip "${text(chip).slice(0, 30)}")` : " (no chip)"}`);
      }
      const tr = w.h.shared.get("comet.track") ?? null;
      assert(n >= 15 && !bad.length && tr?.terminal === T3 && Number(tr.at) === Number(tr0.at), `38${how}: the living layout tracking T3 and P beside it on rift, comet's own moves of the mark to Init and back ${how === "q1" ? "with a frame between" : "with no frame of the layout's between"}, Herdr closed P: the layout on rift draws "tracking &3 sleep 10" in every frame, comet.track T3's with its stamp (${bad.join("; ") || JSON.stringify({ frames: n, track: tr })})`);
      noErrors(w);
    }
    // ((FIX-2Cx4, item 4) (q3) With the stamp check gone, a pane's end reads the narrowing the layout kept by the space alone (nav.js
    // calmEnded: layoutKept, then comet.left), not the layout's view first: the living layout on rift narrowed follows the mark's move
    // to Init, and its copy ends (← RAM) before it draws Init, so comet.layout still names rift with no narrowing, comet.left
    // keeping rift's; the mark back on rift, P docked there (it draws rift's narrowing) searches "sleep" and Herdr closes it, the layout
    // shown: as he left it from its first frame, rift's place keeps it. The check's removal alone (the review's trial) let that record
    // of rift hide comet.left's at P's end, and the layout came back plain; on 8c3634bb as he left it.)
    if (how === "q3") {
      const { w, m } = await open("layout", { scene: { rg: true } });
      w.views = [w.root];
      const all = draws(w, []);
      await busy(w, all, 300, { rg: true });
      await narrowOn(w.root, all);
      await busy(w, all, 300, { rg: true });
      const left = { find: m.filters.good, kinds: m.filters.kinds, count: m.filters.count, sel: m.sel };
      assert(m.space?.id === RIFT && left.find === "rg" && left.kinds?.includes("read") && left.sel === `circle:${RG}`, `(38q3: the layout on rift narrowed: ${said(m)})`);
      // (The mark moved to Init: one frame, whose render asks the follow; the follow (its 0 ms timer); ← RAM before the next frame.)
      S.setShared("comet.mark", { space: "mac", at: Date.now() });
      await all();
      await S.advance(1); await S.settle();
      assert(m.space?.id === "mac" && w.h.shared.get("comet.layout")?.space === RIFT && !w.h.shared.get("comet.layout")?.narrows && w.h.shared.get("comet.left")?.spaces?.[RIFT]?.narrows?.find === "rg", `(38q3: the layout followed to Init and drew nothing there yet: comet.layout names rift, comet.left keeps rift's narrowing: ${JSON.stringify([m.space?.id, w.h.shared.get("comet.layout"), w.h.shared.get("comet.left")])})`);
      await S.closeCopy(w.root);
      await tick(200);
      assert(w.h.shared.get("comet.layout")?.space === RIFT && !w.h.shared.get("comet.layout")?.narrows, `(38q3: the copy ended (← RAM) with comet.layout still naming rift, no narrowing: ${JSON.stringify(w.h.shared.get("comet.layout"))})`);
      S.setShared("comet.mark", { space: RIFT, at: Date.now() }); await tick(300);
      const { V: P1, allV: allP1 } = await dockRift(w, "p50", "tok1");
      w.views = [P1];
      assert(P1.monitor.space?.id === RIFT && P1.monitor.filters.good === "rg" && P1.monitor.filters.kinds?.includes("read"), `(38q3: P docked on rift draws rift's narrowing, as the layout left it: ${said(P1.monitor)})`);
      await searchIn(w, P1, allP1, "sleep");
      S.run("pane.close", { pane: "p50" });
      await tick(10); await tick(300);
      assert(H().dead.has(P1), "(38q3: Herdr closed P)");
      await tick(700);
      const v = S.open(w.mod.main.default, {});
      w.views = [v];
      const allv = draws({ root: v }, []);
      const bad = [];
      let n = 0;
      for (let t = 0; t < 1500; t += 50) {
        if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(scene(w.seq, H().clock, { rg: true })); }
        await allv(t ? 50 : 0);
        const mm = v.monitor, f = findDrawn(v);
        if (mm.space?.id !== RIFT) continue;
        n++;
        const wrong = mm.filters.good !== left.find || f.text !== left.find || !f.clear || JSON.stringify(mm.filters.kinds) !== JSON.stringify(left.kinds) || mm.filters.count !== left.count || (t >= 300 && mm.pic && mm.sel !== left.sel);
        if (wrong && bad.length < 3) bad.push(`at ${t} ms: ${said(mm)}, its search field ${JSON.stringify(f)}`);
      }
      const pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null;
      assert(n >= 25 && !bad.length && pl?.find === left.find && JSON.stringify(pl?.kinds ?? null) === JSON.stringify(left.kinds) && (pl?.count ?? null) === left.count && (pl?.sel ?? null) === left.sel, `38q3: the living layout on rift narrowed followed the mark's move to Init and its copy ended before it drew Init, the mark back, P docked on rift searched sleep and Herdr closed it, the layout shown: it draws his narrowing as he left it from its first frame, rift's place keeps it (${bad.join("; ") || JSON.stringify(pl)})`);
      noErrors(w);
    }
    ranSolo.push(how);
  }
  if (ranSolo.includes("z")) pass("38z: a switch that forgets (SWITCH_KEEPS false) ends the tracks the layout kept for the spaces it left, as a close does: the layout back on rift tracks nothing");
  const ranQ = ranSolo.filter(x => x !== "z");
  if (ranQ.length) pass(`38${ranQ.join(", ")}: a pane's end keeps the track the layout's view shows under any stamp of the mark, two of comet's own moves with no frame between included, and reads the narrowing the layout kept by its space alone`);
  // ((FIX-2Cx5, item 1; the lead's rules: the mark's move is a switch and the layout comes back as he left it, RAM's Clear leaves the
  // space plain; FIX-2Cx4's edge (a)) A pane's end under the living layout, then a move: (y1) the living layout on rift narrowed (rg,
  // 👁, rg picked, a comet fewer), P docked beside it on rift from the start, Herdr closes P (its end calms rift's place: no kept
  // narrowing names rift while the layout lives there, which keeps its own in memory), RAM's move of the mark to Init and back (the mark
  // written as RAM writes it): the layout on rift draws his narrowing as he left it from its first frame, rift's place keeps it (main.js
  // follow writes the layout's own place as it was drawn, as its end at a switch does). On 7a32d6e0 plain in every frame: the follow's
  // save was skipped, its `saved` still matching what it last wrote. (y2) A guard: the same with ← RAM and back for the move, as he
  // left it on 7a32d6e0 too. (y3) The follow writes nothing over a Clear that came under the living copy (RAM_DIR's own code; skipped
  // without it): the living layout on rift tracking T3 and narrowed, his pick let go since its last write (a pick alone is written only
  // with a filter's change or at the copy's end), RAM's Clear of rift and its mark of Init back to back (no frame of the layout's
  // between), RAM's mark of rift: plain and tracking nothing in every frame, rift's place keeps none of it. On 7a32d6e0 the late follow
  // wrote its place (its pick differed from what it last wrote) over the Clear's stamp, so nothing voided what it kept for rift. (y4) A
  // guard: a stamp the layout found as it came is an older Clear's (nav.js clearedUnder): the layout on rift narrowed, RAM's Clear of
  // rift drawn (the hand stand-in, stamping as RAM does) and rift marked again, his pick of rg alone (not written), RAM's move to Init and
  // back: rg picked from the first frame a picture shows, nothing else narrowing it, rift's place keeps the pick; on 7a32d6e0 too.)
  // ((FIX-2Cx5, item 2; the lead's rule: RAM's Clear leaves the space plain, its track included; FIX-2Cx4's edge (b)) RAM_DIR's own code
  // (skipped without it): (y5) probe 38w's w1 with nothing narrowed: the living layout on rift tracking T3, rift's place never written,
  // RAM's Clear of rift and its mark of Init back to back (no frame of the layout's between), RAM's mark of rift: plain and tracking
  // nothing in every frame, comet.track none. On 7a32d6e0 with RAM 30a8c09f "tracking &3 sleep 10" in every frame: RAM stamped no place
  // (none was written), and the late follow's record of rift (plain, T3) matched the plain place, so no void dropped it. RAM's Clear
  // now makes its space's place, stamped (RAM's comet.js calmPlaces' MAKE), and the late follow keeps nothing for a space a Clear
  // calmed under it (main.js follow). (y6) A guard: an older Clear the living layout drew (it follows to no space), RAM's mark of rift
  // (back, plain, the stamp found), T3 tracked then (RAM's button), RAM's move to Init and back: tracking T3 from the first frame back,
  // comet.track T3's with its stamp; on 7a32d6e0 too.)
  // ((FIX-2Cx5, item 3; the lead's rule: RAM's Clear leaves the space plain; FIX-2Cx4's edge (c)) RAM_DIR's own code (skipped without
  // it): (y7) the layout on rift narrowed, ← RAM (its view kept: comet.layout with its narrowing); P docked on rift draws it; RAM's
  // Clear of rift (RAM's loop with the comet panes: P emptied, rift's place calmed and stamped) and Herdr closing P before it draws again
  // (it still shows rift); RAM's mark of rift; the layout shown: plain and tracking nothing from its first frame, rift's place keeps
  // none of it (nav.js calmEnded puts nothing back into a stamped place). On 7a32d6e0 P's end wrote the kept narrowing back over the
  // Clear and the layout drew rg in every frame.)
  const ranEdge = [], ranRamEdge = [];
  for (const how of LIST38.filter(x => EDGE38.includes(x) && !skip38.includes(x))) {
    const withP = how === "y1" || how === "y2", ramSide = how === "y3" || how === "y5" || how === "y7", tracksOnly = how === "y5" || how === "y6";
    const { w, m } = await open("layout", { scene: { rg: true }, ...(withP ? { shared: { "comet.panes": PANE_REC }, panes: [TERM(1), PANE, TERM(3)] } : {}) });
    const P = withP ? S.open(w.mod.main.default, { dock: "tok1" }, "p50") : null;
    w.views = P ? [w.root, P] : [w.root];
    const all = draws(w, P ? [P] : []);
    await busy(w, all, 300, { rg: true });
    if (how === "y3" || how === "y5") { await dropOnButton(all); await busy(w, all, 300, { rg: true }); assert(m.tracked()?.terminal === T3, `(38${how}: the layout on rift tracks T3)`); }
    if (!tracksOnly) { await narrowOn(w.root, all); await busy(w, all, 300, { rg: true }); }
    const left = { find: m.filters.good, kinds: m.filters.kinds, count: m.filters.count, sel: m.sel };
    if (!tracksOnly) assert(m.space?.id === RIFT && left.find === "rg" && left.kinds?.includes("read") && Number.isInteger(left.count) && left.sel === `circle:${RG}`, `(38${how}: the layout on rift narrowed: ${said(m)})`);
    const want = ramSide || how === "y6" ? { find: "", kinds: null, count: null, sel: null } : how === "y4" ? { find: "", kinds: null, count: null, sel: `circle:${RG}` } : how === "y8" ? { find: "sleep", kinds: null, count: null, sel: `circle:${SLEEP}` } : left;
    let v = w.root, tr0 = null;
    if (tracksOnly) {
      assert(m.space?.id === RIFT && plain(m) && w.h.shared.get(`comet.place.${RIFT}`) === undefined, `(38${how}: the layout on rift narrows nothing, rift's place never written: ${said(m)}; ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
      if (how === "y5") {
        await ramDo(w, "unmark", RIFT, [["mark", "mac"]]);
        assert(w.h.shared.get("comet.mark")?.space === "mac" && m.space?.id === RIFT, `(38y5: RAM's Clear of rift and its mark of Init ran with no frame of the layout's between: ${JSON.stringify([w.h.shared.get("comet.mark"), m.space?.id])})`);
        await all(); await all(10); await all(300);
        assert(m.space?.id === "mac", `(38y5: the layout followed the mark to Init: ${said(m)})`);
        await ramDo(w, "mark", RIFT);
      } else {
        await ramDo(w, "unmark", RIFT);
        await all(); await all(10); await all(300);
        assert(m.space == null && w.h.shared.get("comet.mark") == null, `(38y6: the living layout followed RAM's Clear of rift to no space: ${said(m)})`);
        await ramDo(w, "mark", RIFT);
        await all(); await all(10); await all(300);
        assert(m.space?.id === RIFT && plain(m), `(38y6: RAM's mark of rift: the layout back on rift, plain: ${said(m)}; rift's place ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
        await dropOnButton(all); await busy(w, all, 300, { rg: true });
        tr0 = w.h.shared.get("comet.track");
        assert(m.tracked()?.terminal === T3 && byIdIn(w.root, "top-track"), `(38y6: the layout on rift tracks T3: ${JSON.stringify(tr0)})`);
        await ramDo(w, "mark", "mac");
        await all(); await all(10); await all(300);
        assert(m.space?.id === "mac" && w.h.shared.get("comet.track") == null && w.h.shared.get("comet.left")?.spaces?.[RIFT]?.track?.terminal === T3, `(38y6: the living layout followed RAM's move to Init, comet.track cleared, T3 kept for rift: ${JSON.stringify([m.space?.id, w.h.shared.get("comet.track"), w.h.shared.get("comet.left")])})`);
        await ramDo(w, "mark", RIFT);
      }
    } else if (withP) {
      assert(P.monitor.space?.id === RIFT, `(38${how}: P docked beside it on rift: ${said(P.monitor)})`);
      S.run("pane.close", { pane: "p50" });
      await tick(10); await tick(300); await tick(700);
      assert(H().dead.has(P), `(38${how}: Herdr closed P)`);
      w.views = [w.root];
      await all(); await all(10);
      assert(m.space?.id === RIFT && m.filters.good === "rg" && !narrowsIn(w.h.shared.get(`comet.place.${RIFT}`)).length, `(38${how}: P's end calmed rift's place, the living layout drawing its own narrowing: ${said(m)}; rift's place ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
      if (how === "y1") {
        S.setShared("comet.mark", { space: "mac", at: Date.now() });
        await all(); await all(10); await all(300);
        assert(m.space?.id === "mac", `(38y1: the living layout followed RAM's move to Init: ${said(m)})`);
        S.setShared("comet.mark", { space: RIFT, at: Date.now() });
      } else {
        await w.click("top-back");
        await S.closeCopy(w.root);
        await tick(200);
        v = S.open(w.mod.main.default, {});
        w.views = [v];
      }
    } else if (how === "y7") {
      await w.click("top-back");
      await S.closeCopy(w.root);
      await tick(200);
      const { V: P1 } = await dockRift(w, "p50", "tok1");
      w.views = [P1];
      assert(P1.monitor.space?.id === RIFT && P1.monitor.filters.good === "rg" && P1.monitor.filters.kinds?.includes("read") && P1.monitor.filters.count === left.count, `(38y7: P docked on rift draws rift's narrowing, as the layout left it: ${said(P1.monitor)})`);
      await ramDo(w, "unmark", RIFT, [], { panes: true });
      const p1 = w.h.shared.get(`comet.place.${RIFT}`);
      assert(w.h.shared.get("comet.mark") == null && !w.h.shared.get("comet.panes")?.tok1?.point && p1?.calmed && !narrowsIn(p1).length && P1.monitor.space?.id === RIFT, `(38y7: RAM's Clear of rift: the mark cleared, P emptied but not drawn since (it shows rift still), rift's place calmed and stamped: ${JSON.stringify([w.h.shared.get("comet.mark"), w.h.shared.get("comet.panes"), p1, P1.monitor.space?.id])})`);
      S.run("pane.close", { pane: "p50" });
      await tick(10); await tick(300); await tick(700);
      assert(H().dead.has(P1), "(38y7: Herdr closed P before it drew)");
      await ramDo(w, "mark", RIFT, [], { panes: true });
      v = S.open(w.mod.main.default, {});
      w.views = [v];
    } else if (how === "y4" || how === "y8") {
      // (RAM's Clear of rift, drawn by the living layout (it follows to no space), then rift marked again (it follows back). ((FIX-2Cx6,
      // item 5; REV-FIX-2Cx4's Nit 7) With RAM_DIR, RAM's own Clear and mark (its loop and comet.js calmPlaces: the stamp RAM really
      // writes); without it, the hand stand-in ramClear makes (the mark and the track cleared, rift's place calmed and stamped as RAM's
      // calmPlaces stamps it).)
      if (process.env.RAM_DIR) await ramDo(w, "unmark", RIFT);
      else {
        S.setShared("comet.mark", null); S.setShared("comet.track", null);
        const k = `comet.place.${RIFT}`, p = w.h.shared.get(k), c = { ...p };
        for (const x of ["sel", "find", "kinds", "count"]) delete c[x];
        c.sel = null; c.calmed = Date.now(); S.setShared(k, c);
      }
      await all(); await all(10); await all(300);
      assert(m.space == null && w.h.shared.get("comet.mark") == null, `(38${how}: the living layout followed ${process.env.RAM_DIR ? "RAM_DIR's own" : "the stand-in's"} Clear of rift to no space: ${said(m)}; rift's place ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
      if (process.env.RAM_DIR) await ramDo(w, "mark", RIFT); else S.setShared("comet.mark", { space: RIFT, at: Date.now() });
      await all(); await all(10); await all(300);
      const p0 = w.h.shared.get(`comet.place.${RIFT}`);
      assert(m.space?.id === RIFT && plain(m) && p0?.calmed, `(38${how}: after RAM's Clear of rift and rift marked again the layout on rift is plain, rift's place stamped: ${said(m)}; rift's place ${JSON.stringify(p0)})`);
      if (how === "y8") {
        // ((FIX-2Cx6, item 5) The last Clear's stamp a view's write carries on, read back as a later copy takes the place (nav.js clearOf):
        // his search "sleep" after the Clear (written: CALMED gone, LAST_CLEAR kept), ← RAM and the layout shown again (a new copy takes
        // the place), his pick of sleep (not written yet), RAM's move to Init and back: the pick is kept. Read as CALMED alone at the take,
        // the stamp the place carries on counted as a Clear under the new copy, and its follow wrote nothing.)
        await searchIn(w, w.root, all, "sleep");
        const p1 = w.h.shared.get(`comet.place.${RIFT}`);
        assert(m.filters.good === "sleep" && p1?.find === "sleep" && !p1?.calmed, `(38y8: his search "sleep" after the Clear, written: ${said(m)}; rift's place ${JSON.stringify(p1)})`);
        await w.click("top-back");
        await S.closeCopy(w.root);
        await tick(200);
        v = S.open(w.mod.main.default, {});
        w.views = [v];
        const allv0 = draws({ root: v }, []);
        await allv0(10); await allv0(10); await busy(w, allv0, 300, { rg: true });
        const mv = v.monitor;
        assert(mv.space?.id === RIFT && mv.filters.good === "sleep", `(38y8: ← RAM and back: the layout on rift searching "sleep": ${said(mv)})`);
        S.call(v, "event", cx => mv.select(`circle:${SLEEP}`, cx)); await allv0(); await allv0(10);
        assert(mv.sel === `circle:${SLEEP}` && (w.h.shared.get(`comet.place.${RIFT}`)?.sel ?? null) === null, `(38y8: his pick of sleep, not written yet: ${said(mv)}; rift's place ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
        S.setShared("comet.mark", { space: "mac", at: Date.now() });
        await allv0(); await allv0(10); await allv0(300);
        assert(mv.space?.id === "mac", `(38y8: the layout followed RAM's move to Init: ${said(mv)})`);
      } else {
        S.call(w.root, "event", cx => m.select(`circle:${RG}`, cx)); await all(); await all(10);
        assert(m.sel === `circle:${RG}` && (w.h.shared.get(`comet.place.${RIFT}`)?.sel ?? null) === null, `(38y4: his pick of rg, not written yet: ${said(m)}; rift's place ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
        S.setShared("comet.mark", { space: "mac", at: Date.now() });
        await all(); await all(10); await all(300);
        assert(m.space?.id === "mac", `(38y4: the living layout followed RAM's move to Init: ${said(m)})`);
      }
      S.setShared("comet.mark", { space: RIFT, at: Date.now() });
    } else {
      S.call(w.root, "event", cx => m.select(null, cx)); await all(); await all(10);
      assert(m.sel === null && w.h.shared.get(`comet.place.${RIFT}`)?.sel === left.sel, `(38y3: his pick let go, not written yet: ${said(m)}; rift's place ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
      await ramDo(w, "unmark", RIFT, [["mark", "mac"]]);
      assert(w.h.shared.get("comet.mark")?.space === "mac" && m.space?.id === RIFT, `(38y3: RAM's Clear of rift and its mark of Init ran with no frame of the layout's between: ${JSON.stringify([w.h.shared.get("comet.mark"), m.space?.id])})`);
      await all(); await all(10); await all(300);
      assert(m.space?.id === "mac", `(38y3: the layout followed the mark to Init: ${said(m)})`);
      await ramDo(w, "mark", RIFT);
    }
    const allv = draws({ root: v }, []);
    const bad = [];
    let n = 0, nBad = 0;
    for (let t = 0; t < 1500; t += 50) {
      if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(scene(w.seq, H().clock, { rg: true })); }
      await allv(t ? 50 : 0);
      const mm = v.monitor, f = findDrawn(v);
      if (mm.space?.id !== RIFT) continue;
      n++;
      const chip = byIdIn(v, "top-track");
      const wrong = (how === "y6" ? mm.tracked()?.terminal !== T3 || !chip : Boolean(mm.tracked()) || Boolean(chip)) || (want.find === "" ? mm.filters.find !== "" || f.clear || f.text !== "search" : f.text !== want.find || !f.clear)
        || mm.filters.good !== want.find || JSON.stringify(mm.filters.kinds) !== JSON.stringify(want.kinds) || mm.filters.count !== want.count
        || (want.sel === null ? mm.sel !== null : t >= 300 && mm.pic && mm.sel !== want.sel);
      if (wrong) nBad++;
      if (wrong && bad.length < 3) bad.push(`at ${t} ms: ${said(mm)}, its search field ${JSON.stringify(f)}, tracking ${mm.tracked()?.terminal ?? "nothing"}${chip ? ` (chip "${text(chip).slice(0, 30)}")` : ""}`);
    }
    const pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null;
    const placeOk = (pl?.find ?? "") === want.find && JSON.stringify(pl?.kinds ?? null) === JSON.stringify(want.kinds) && (pl?.count ?? null) === want.count && (pl?.sel ?? null) === want.sel;
    const trNow = w.h.shared.get("comet.track") ?? null;
    assert(n >= 25 && !bad.length && placeOk && (how === "y6" ? trNow?.terminal === T3 && Number(trNow.at) === Number(tr0?.at) : trNow === null), `38${how}: ${{ y1: "the living layout on rift narrowed, P docked beside it, Herdr closed P, RAM's move of the mark to Init and back", y2: "the living layout on rift narrowed, P docked beside it, Herdr closed P, ← RAM and back (a guard)", y3: "the living layout on rift tracking T3 and narrowed, his pick let go since its last write, RAM's Clear of rift and its mark of Init back to back (RAM_DIR's own code), RAM marked rift", y4: "the layout on rift narrowed, RAM's Clear of rift drawn and rift marked again, his pick of rg alone, RAM's move to Init and back (a guard)", y8: "the layout on rift narrowed, RAM's Clear of rift drawn and rift marked again, his search \"sleep\", ← RAM and the layout shown again, his pick of sleep, RAM's move to Init and back (a guard)", y5: "the living layout on rift tracking T3, nothing narrowed (its place never written), RAM's Clear of rift and its mark of Init back to back (RAM_DIR's own code), RAM marked rift", y6: "RAM's Clear of rift drawn by the living layout and rift marked again, T3 tracked then, RAM's move to Init and back (RAM_DIR's own code; a guard)", y7: "the layout on rift narrowed, ← RAM, P docked on rift, RAM's Clear of rift (RAM_DIR's own code) and Herdr closing P before it drew, RAM's mark of rift, the layout shown" }[how]}: the layout back on rift ${how === "y6" ? "tracks T3 from its first frame, its chip drawn, nothing narrowing it; comet.track T3's with its stamp" : ramSide ? "starts plain from its first frame and tracks nothing: no search drawn, no chip on, no pick, every comet, no tracking chip; rift's place keeps none of it" : how === "y4" ? "draws rg picked once a picture shows, nothing else narrowing it, tracking nothing; rift's place keeps the pick" : how === "y8" ? "draws \"sleep\" with sleep picked once a picture shows, tracking nothing; rift's place keeps them" : "draws his narrowing as he left it from its first frame: its search, 👁 on, its comet count, its pick once a picture shows; rift's place keeps them"} (${bad.length ? `${nBad} of ${n} frames wrong: ${bad.join("; ")}` : JSON.stringify({ frames: n, place: pl, track: trNow })})`);
    noErrors(w);
    (RAM38.includes(how) ? ranRamEdge : ranEdge).push(how);
  }
  if (ranEdge.length) pass(`38${ranEdge.join(", ")}: the layout's follow writes its own place as drawn: after a pane's end under the living layout, the mark's move away and back or ← RAM and back, the layout back on rift draws his narrowing as he left it, and a pick made after an older Clear is kept`);
  if (ranRamEdge.length) pass(`38${ranRamEdge.join(", ")}: RAM's own Clear (RAM_DIR's source) that a comet view never drew: the living layout's follow writes nothing over the Clear and keeps nothing for the space, a pane's end puts nothing back over it, and the layout back on rift starts plain and tracks nothing; a track begun after an older Clear it drew comes back`);
  // ((FIX-2Cx6, item 1; REV-FIX-2Cx4's Lows 1 and 2, its probes w2a, w2b and w2c) His layout in two Herdr windows on one space, the
  // first such scenes in the suite: two layout copies, A (the world's) and B (started as Herdr starts the block in a second window),
  // sharing Herdr's shared values, each with its own Nav; a window hidden is a copy not drawn (Herdr draws nothing in a hidden window,
  // and a copy follows the mark after it renders). (w2a) A narrowed on rift (rg, 👁, rg picked, a comet fewer) after B took the place
  // (B narrows nothing); RAM's move of the mark to Init and back, A drawn before B in every frame; (w2b) the same with B drawn first (a
  // guard). A's layout back on rift draws his narrowing as he left it from its first frame: its search "rg" with its ✕, 👁 on, its
  // comet count, rg picked once a picture shows; rift's place keeps it. On 656629a9 w2a drew plain in every frame: B's follow forced
  // its save and wrote its older plain place over his narrowing (main.js follow: forced now only on a bare place, nav.js placeBare).
  // (w2c) RAM_DIR's own code (skipped without it): A and B on rift tracking T3 and narrowed (B took the place after A's narrowing);
  // B's window hidden from RAM's Clear of rift on (A draws the Clear and follows to no space), RAM's mark of rift (A back, plain), RAM's
  // move to Init (A follows); B shown again (its late follow to Init), RAM's mark of rift: A and B on rift draw plain and track nothing
  // in every frame (the search field "search" with no ✕, no tracking chip, no pick, every comet), comet.track none, rift's place keeps
  // no narrowing. On 656629a9 both drew "rg" and "tracking &3 sleep 10" in every frame: A's forced save wrote a plain place over the
  // Clear's stamp, so B's late follow could no longer tell the Clear and wrote back its narrowing and its track.)
  // ((FIX-2Cx6, item 4; REV-FIX-2Cx4's Nit 5, its probe w4: FXW-4 is not equivalent with two windows) (w4) RAM_DIR's own marks (skipped
  // without it): A's layout on rift tracking T3 (RAM's button), nothing narrowed, follows RAM's move to Init (comet.left keeps T3 for
  // rift, comet.track cleared); RAM marks rift while A's window is hidden; window B's layout copy starts on rift. A new view starts
  // plain (the lead's call): B draws no tracking chip in any frame while A is hidden, and comet.track stays none; A's window shown
  // again doesn't get the track back either (B's start took A's record). With the kept track taken back at a copy's start too (FXW-4),
  // B drew "tracking &3 sleep 10" in every frame.)
  // ((FIX-2Cx6, item 5; REV-FIX-2Cx4's Nit 6, its probe w2d) (w2d) w2c with A's search "sleep" after RAM's mark of rift (it writes rift's
  // place, CALMED gone): A's and B's layouts on rift draw A's "sleep" and track nothing in every frame, comet.track none. On 656629a9,
  // and since, "sleep" with "tracking &3 sleep 10": A's write dropped the Clear's stamp, B's late follow found none and kept its old
  // track for rift, and the layout back took it (nav.js LAST_CLEAR: the last Clear's stamp a view's write carries on).)
  // ((FIX-2Cx7, item 2; REV-FIX-2Cx6's Low 2, its probe w2e) (w2e) B searches "sleep" (written), A narrows rift (written last), then he
  // clears everything in A by hand (the search, the chips, the pick, the comet count: rift's place bare, unstamped); RAM's move to Init
  // and back, A's copy following first; (w2ea) the same with B's following first. A's layout back on rift draws plain, as he left it,
  // from its first frame, and rift's place stays plain. On 11466693 A came back with "sleep" and its ✕ in every frame either way: B's
  // follow found a bare place and forced its older "sleep" (nav.js placeBare: a place a pane's end calmed, marked ENDED, now). (w2ep) As
  // w2e with a comet pane docked on rift and closed by Herdr first (its end marks the place): a view's write since drops the mark, so
  // his clear in A is his still.)
  // ((FIX-2Cx7, item 3; REV-FIX-2Cx6's Low 3, its probe wr) (wr) B searches "sleep" (written), then A narrows rift (written last); ← RAM
  // in window B (Herdr's layout switch there ends B's copy); RAM's move to Init and back, A following: A's layout back on rift draws his
  // narrowing as he left it from its first frame (rg, 👁, its comet count, rg picked once a picture shows), and rift's place keeps it. On
  // 11466693 A came back with B's older "sleep" in every frame: B's end at the switch forced its save (main.js close: forced only on a
  // bare place now, nav.js placeBare). Which window's search a single place keeps is the newest write's, as at the mark's move.)
  // ((FIX-2Cx8, item 3; REV-FIX-2Cx7's issues 4 and 5; the lead's call: with two windows on one space and no pane open, the newest write
  // wins means the whole place, the search, the kind chips, the pick, the comet count and the track together, never parts from two
  // windows mixed, because each window's narrowing is one state he set) Then window B's next copy (he goes back to comet's layout in B):
  // from its first frame it and A draw A's narrowing (rg, 👁, its comet count, rg picked). (wrp) As wr with B's pick of sleep let go
  // after its search (unwritten): ← RAM in B writes B's whole place, its pick changed since its last write (main.js close, Nav save), so
  // A's layout back draws B's "sleep" and its pick with no 👁 and no comet count from its first frame, rift's place keeps B's place, and
  // B's next copy and A draw it too. The same on 789f317c (guards); a save that wrote each narrowing's newest write (FX8C-1) or kept
  // what B's place lacks (FX8C-2) mixed the two windows: B's pick beside A's rg, or B's "sleep" beside A's 👁 and count; a layout
  // copy's start that took only the pick from the place (FX8C-3) drew B's next copy with rg picked and no search.)
  // ((FIX-2Cx7, item 5; REV-FIX-2Cx6's Low 6, its probe w2x) (w2x) RAM_DIR's own Clear and marks (skipped without it): A and B on rift
  // tracking T3 and narrowed; B's window hidden while RAM clears rift and marks it again, A drawing both (A back plain); B shown again:
  // it never follows (the mark names the space it shows), and from its second frame (its first is its old tree) it draws plain and
  // tracks nothing (no search drawn, no chip on, no pick, every comet, no tracking chip), as A does; comet.track none, rift's place
  // keeps no narrowing. On 11466693 B drew "rg" with its ✕ and rg picked in every frame (main.js render: a layout copy on its space
  // with a Clear under it takes its place again now, nav.js clearedUnder).)
  // ((FIX-2Cx7, item 6; REV-FIX-2Cx6's Nits 10 and 11, its probes w2h and w2g; guards, RAM_DIR's own code) (w2h) w2d with a second write
  // by A after its search, its 👁 chip on: the second write finds the last Clear's stamp only as lastClear and carries it on, so B's late
  // follow still tells the Clear; A and B draw A's "sleep" with 👁 on and track nothing in every frame (with only CALMED carried on, B
  // kept T3 for rift and both drew "tracking &3 sleep 10"). (w2g) Two Clears with a view's write between: A and B on rift draw RAM's
  // first Clear and rift marked again; T3 tracked, A's search "sleep" (CALMED gone, lastClear kept); B's window hidden through RAM's
  // second Clear, RAM's mark of rift and its move to Init, A drawing them; B shown again (its late follow), RAM's mark of rift: A and B
  // draw plain and track nothing in every frame, comet.track none (with lastClear read before CALMED, B took the first Clear's stamp
  // for the one it had seen, kept T3, and A drew "tracking &3 sleep 10").)
  // (Frames for 1500 ms, a picture every 250 ms, ORDER drawing the windows each frame: each copy of JUDGED on rift judged by what it
  // draws against WANT ({find, kinds, count, sel}, tracking nothing). How many copy-frames on rift, how many wrong, the first 3 said.)
  // ((FIX-2Cx7, item 1) A pane's plain search field too: its word "find" and no count (a pane keeps a search as its lit magnifier
  // and the count).)
  // ((FIX-2Cx7, item 5) FROM: frames drawn before it (ms) not judged.)
  const winFrames = async (w, order, judged, want, label = v => (v === w.root ? "A" : "B"), from = 0) => {
    const bad = [];
    let n = 0, nBad = 0;
    for (let t = 0; t < 1500; t += 50) {
      if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(scene(w.seq, H().clock, { rg: true })); }
      await order(t ? 50 : 0);
      if (t < from) continue;
      for (const v of judged) {
        const mm = v.monitor, f = findDrawn(v), chip = byIdIn(v, "top-track"), pane = mm.form === "pane";
        if (mm.space?.id !== RIFT) continue;
        n++;
        const wrong = Boolean(mm.tracked()) || Boolean(chip) || (want.find === "" ? mm.filters.find !== "" || f.clear || f.text !== (pane ? "find" : "search") || (pane && Boolean(byIdIn(v, "top-find-count"))) : f.text !== want.find || !f.clear)
          || mm.filters.good !== want.find || JSON.stringify(mm.filters.kinds) !== JSON.stringify(want.kinds) || mm.filters.count !== want.count
          || (want.sel === null ? mm.sel !== null : t >= 300 && mm.pic && mm.sel !== want.sel);
        if (wrong) nBad++;
        if (wrong && bad.length < 3) bad.push(`${label(v)} at ${t} ms: ${said(mm)}, its search field ${JSON.stringify(f)}, tracking ${mm.tracked()?.terminal ?? "nothing"}${chip ? ` (chip "${text(chip).slice(0, 30)}")` : ""}`);
      }
    }
    return { n, nBad, bad };
  };
  const ranWin = [], ranRamWin = [];
  for (const how of LIST38.filter(x => WIN38.includes(x) && !skip38.includes(x))) {
    const { w, m } = await open("layout", { scene: { rg: true } });
    let B = null, order = null, want = null;
    if (how === "w2a" || how === "w2b") {
      B = S.open(w.mod.main.default, {});
      w.views = [w.root, B];
      const both = draws(w, [B]);
      await both(10); await both(10);
      await busy(w, both, 300, { rg: true });
      assert(B.monitor.space?.id === RIFT && plain(B.monitor), `(38${how}: window B's layout copy took rift's place, plain: ${said(B.monitor)})`);
      await narrowOn(w.root, both);
      await busy(w, both, 300, { rg: true });
      want = { find: m.filters.good, kinds: m.filters.kinds, count: m.filters.count, sel: m.sel };
      assert(m.space?.id === RIFT && want.find === "rg" && want.kinds?.includes("read") && Number.isInteger(want.count) && want.sel === `circle:${RG}` && plain(B.monitor), `(38${how}: A's layout on rift narrowed, B's narrowing nothing: ${said(m)}; ${said(B.monitor)})`);
      order = how === "w2a" ? draws(w, [B]) : draws({ root: B }, [w.root]);
      S.setShared("comet.mark", { space: "mac", at: Date.now() });
      await order(); await order(10); await order(300);
      assert(m.space?.id === "mac" && B.monitor.space?.id === "mac", `(38${how}: both copies followed RAM's move to Init: ${said(m)}; ${said(B.monitor)})`);
      S.setShared("comet.mark", { space: RIFT, at: Date.now() });
    } else if (how === "w2c" || how === "w2d" || how === "w2h") {
      w.views = [w.root];
      const all = draws(w, []);
      await busy(w, all, 300, { rg: true });
      await dropOnButton(all); await busy(w, all, 300, { rg: true });
      await narrowOn(w.root, all);
      await busy(w, all, 300, { rg: true });
      B = S.open(w.mod.main.default, {});
      w.views = [w.root, B];
      const both = draws(w, [B]);
      await both(10); await both(10); await busy(w, both, 300, { rg: true });
      assert(m.tracked()?.terminal === T3 && B.monitor.tracked()?.terminal === T3 && m.filters.good === "rg" && B.monitor.filters.good === "rg" && B.monitor.sel === m.sel, `(38w2c: A's and B's layouts on rift tracking T3 and narrowed: ${said(m)}; ${said(B.monitor)})`);
      w.views = [w.root];
      await ramDo(w, "unmark", RIFT);
      await all(); await all(10); await all(300);
      const p0 = w.h.shared.get(`comet.place.${RIFT}`);
      assert(m.space == null && p0?.calmed && !narrowsIn(p0).length && B.monitor.space?.id === RIFT, `(38w2c: RAM's Clear of rift drawn by A alone (it follows to no space), B hidden still showing rift; rift's place calmed and stamped: ${said(m)}; ${JSON.stringify(p0)})`);
      await ramDo(w, "mark", RIFT);
      await all(); await all(10); await all(300);
      assert(m.space?.id === RIFT && plain(m) && !m.tracked(), `(38${how}: RAM's mark of rift: A back on rift, plain, tracking nothing: ${said(m)})`);
      if (how === "w2d" || how === "w2h") {
        await searchIn(w, w.root, all, "sleep");
        assert(m.filters.good === "sleep" && w.h.shared.get(`comet.place.${RIFT}`)?.find === "sleep" && !w.h.shared.get(`comet.place.${RIFT}`)?.calmed, `(38w2d: A searched "sleep" after the Clear, written over its stamp: ${said(m)}; rift's place ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
      }
      if (how === "w2h") {
        S.call(w.root, "event", cx => m.filters.chip("read", cx)); await all(); await all(10);
        const p1 = w.h.shared.get(`comet.place.${RIFT}`);
        assert(m.filters.good === "sleep" && m.filters.kinds?.includes("read") && p1?.find === "sleep" && p1?.kinds?.includes("read") && !p1?.calmed, `(38w2h: A's 👁 chip on after its search, a second write: ${said(m)}; rift's place ${JSON.stringify(p1)})`);
      }
      await ramDo(w, "mark", "mac");
      await all(); await all(10); await all(300);
      // ((MERGE-2M2m; FIX-2Co's rule, main.js loopCheck) B, hidden, follows the move from its 1 s check when that comes first (a
      // copy Herdr doesn't draw follows a changed space), else once shown: either way it tracks nothing the Clear ended.)
      assert(m.space?.id === "mac" && (B.monitor.space?.id === RIFT || B.monitor.space?.id === "mac") && !B.monitor.tracked(), `(38w2c: RAM's move to Init: A followed, B hidden still on rift or followed from its 1 s check, tracking nothing: ${said(m)}; ${said(B.monitor)})`);
      w.views = [w.root, B];
      await both(); await both(10); await both(300);
      assert(B.monitor.space?.id === "mac", `(38w2c: B shown again on Init (followed late, or from its 1 s check while hidden): ${said(B.monitor)}; rift's place ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))}; comet.left ${JSON.stringify(w.h.shared.get("comet.left"))})`);
      await ramDo(w, "mark", RIFT);
      order = both;
      want = how === "w2d" ? { find: "sleep", kinds: null, count: null, sel: null } : how === "w2h" ? { find: "sleep", kinds: ["read"], count: null, sel: null } : { find: "", kinds: null, count: null, sel: null };
    }
    if (how === "w2e" || how === "w2ea" || how === "w2ep") {
      B = S.open(w.mod.main.default, {});
      w.views = [w.root, B];
      const both = draws(w, [B]);
      await both(10); await both(10);
      await busy(w, both, 300, { rg: true });
      if (how === "w2ep") {
        // (A comet pane docked on rift while both windows show it, then closed by Herdr: its end calms and marks the place.)
        const { V: P } = await dockRift(w, "p50", "tok1", [w.root, B], ["p50"]);
        w.views = [w.root, B, P];
        S.run("pane.close", { pane: "p50" });
        await tick(10); await tick(300); await tick(700);
        w.views = [w.root, B];
        await both(); await both(10);
        assert(H().dead.has(P) && !narrowsIn(w.h.shared.get(`comet.place.${RIFT}`)).length, `(38w2ep: a pane docked on rift and closed by Herdr: its end calmed rift's place: ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
      }
      await searchIn(w, B, draws({ root: B }, [w.root]), "sleep");
      await narrowOn(w.root, both);
      await busy(w, both, 300, { rg: true });
      await clearAll(w, w.root, both);
      const p0 = w.h.shared.get(`comet.place.${RIFT}`);
      assert(m.space?.id === RIFT && plain(m) && B.monitor.filters.good === "sleep" && !narrowsIn(p0).length && !p0?.calmed, `(38${how}: B searched "sleep", then A narrowed and cleared it all by hand: A plain, B drawing its own "sleep", rift's place bare: ${said(m)}; ${said(B.monitor)}; ${JSON.stringify(p0)})`);
      order = how !== "w2ea" ? draws(w, [B]) : draws({ root: B }, [w.root]);
      S.setShared("comet.mark", { space: "mac", at: Date.now() });
      await order(); await order(10); await order(300);
      assert(m.space?.id === "mac" && B.monitor.space?.id === "mac", `(38${how}: both copies followed RAM's move to Init: ${said(m)}; ${said(B.monitor)}; rift's place ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
      S.setShared("comet.mark", { space: RIFT, at: Date.now() });
      want = { find: "", kinds: null, count: null, sel: null };
    }
    if (how === "wr" || how === "wrp") {
      B = S.open(w.mod.main.default, {});
      w.views = [w.root, B];
      const both = draws(w, [B]);
      await both(10); await both(10);
      await busy(w, both, 300, { rg: true });
      await searchIn(w, B, draws({ root: B }, [w.root]), "sleep");
      // ((wrp) B's pick of sleep let go after its search: not written until B's copy ends.)
      if (how === "wrp") { S.call(B, "event", cx => B.monitor.select(`circle:${SLEEP}`, cx)); await both(); await both(10); await busy(w, both, 300, { rg: true }); }
      await narrowOn(w.root, both);
      await busy(w, both, 300, { rg: true });
      want = how === "wr" ? { find: m.filters.good, kinds: m.filters.kinds, count: m.filters.count, sel: m.sel } : { find: "sleep", kinds: null, count: null, sel: `circle:${SLEEP}` };
      const p0 = w.h.shared.get(`comet.place.${RIFT}`);
      assert(m.filters.good === "rg" && m.filters.kinds?.includes("read") && Number.isInteger(m.filters.count) && m.sel === `circle:${RG}` && B.monitor.filters.good === "sleep" && B.monitor.filters.kinds === null && B.monitor.filters.count === null && B.monitor.sel === (how === "wrp" ? `circle:${SLEEP}` : null) && p0?.find === "rg" && p0?.sel === `circle:${RG}`, `(38${how}: B searched "sleep"${how === "wrp" ? " and picked sleep after it, unwritten" : ""}, then A narrowed rift, written last: ${said(m)}; ${said(B.monitor)}; ${JSON.stringify(p0)})`);
      // (← RAM in window B: Herdr's layout switch there ends B's copy; A's window stays on comet's layout.)
      await S.closeCopy(B);
      await tick(200);
      w.views = [w.root];
      order = draws(w, []);
      S.setShared("comet.mark", { space: "mac", at: Date.now() });
      await order(); await order(10); await order(300);
      assert(m.space?.id === "mac", `(38${how}: A followed RAM's move to Init: ${said(m)}; rift's place ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
      S.setShared("comet.mark", { space: RIFT, at: Date.now() });
    }
    if (how === "w2x") {
      w.views = [w.root];
      const all = draws(w, []);
      await busy(w, all, 300, { rg: true });
      await dropOnButton(all); await busy(w, all, 300, { rg: true });
      await narrowOn(w.root, all);
      await busy(w, all, 300, { rg: true });
      B = S.open(w.mod.main.default, {});
      w.views = [w.root, B];
      const both = draws(w, [B]);
      await both(10); await both(10); await busy(w, both, 300, { rg: true });
      assert(m.tracked()?.terminal === T3 && B.monitor.tracked()?.terminal === T3 && m.filters.good === "rg" && B.monitor.filters.good === "rg" && B.monitor.sel === m.sel, `(38w2x: A's and B's layouts on rift tracking T3 and narrowed: ${said(m)}; ${said(B.monitor)})`);
      // (B's window hidden: RAM's Clear of rift and its mark of rift, A drawing both.)
      w.views = [w.root];
      await ramDo(w, "unmark", RIFT);
      await all(); await all(10); await all(300);
      await ramDo(w, "mark", RIFT);
      await all(); await all(10); await all(300);
      assert(m.space?.id === RIFT && plain(m) && !m.tracked() && B.monitor.space?.id === RIFT && B.monitor.filters.good === "rg", `(38w2x: RAM's Clear of rift and its mark of rift drawn by A alone: A plain, tracking nothing; B hidden, still on rift with its rg: ${said(m)}; ${said(B.monitor)})`);
      // (B's window shown again: B drawn first.)
      w.views = [w.root, B];
      order = draws({ root: B }, [w.root]);
      want = { find: "", kinds: null, count: null, sel: null };
    }
    if (how === "w2g") {
      B = S.open(w.mod.main.default, {});
      w.views = [w.root, B];
      const both = draws(w, [B]);
      await both(10); await both(10); await busy(w, both, 300, { rg: true });
      await ramDo(w, "unmark", RIFT);
      await both(); await both(10); await both(300);
      await ramDo(w, "mark", RIFT);
      await both(); await both(10); await both(300);
      assert(m.space?.id === RIFT && B.monitor.space?.id === RIFT && plain(m) && plain(B.monitor), `(38w2g: RAM's first Clear of rift drawn by both and rift marked again: both back plain: ${said(m)}; ${said(B.monitor)})`);
      await dropOnButton(both); await busy(w, both, 300, { rg: true });
      await searchIn(w, w.root, both, "sleep");
      const p0 = w.h.shared.get(`comet.place.${RIFT}`);
      assert(m.tracked()?.terminal === T3 && B.monitor.tracked()?.terminal === T3 && p0?.find === "sleep" && !p0?.calmed && p0?.lastClear, `(38w2g: T3 tracked, A's search "sleep" written, the first Clear's stamp carried on as lastClear: ${said(m)}; ${said(B.monitor)}; ${JSON.stringify(p0)})`);
      // (B's window hidden: RAM's second Clear of rift, its mark of rift and its move to Init, A drawing them.)
      w.views = [w.root];
      const allA = draws(w, []);
      await ramDo(w, "unmark", RIFT);
      await allA(); await allA(10); await allA(300);
      const p1 = w.h.shared.get(`comet.place.${RIFT}`);
      assert(p1?.calmed && p1?.lastClear && Number(p1.calmed) > Number(p1.lastClear), `(38w2g: the second Clear's stamp beside the first's: ${JSON.stringify(p1)})`);
      await ramDo(w, "mark", RIFT);
      await allA(); await allA(10); await allA(300);
      await ramDo(w, "mark", "mac");
      await allA(); await allA(10); await allA(300);
      // ((MERGE-2M2m; FIX-2Co's rule) B, hidden, follows from its 1 s check when that comes first, else once shown, as in w2c.)
      assert(m.space?.id === "mac" && (B.monitor.space?.id === RIFT || B.monitor.space?.id === "mac") && !B.monitor.tracked(), `(38w2g: A followed RAM's move to Init, B hidden still on rift or followed from its 1 s check, tracking nothing: ${said(m)}; ${said(B.monitor)})`);
      // (B's window shown again: on Init (its late follow, or its 1 s check's); then RAM's mark of rift.)
      w.views = [w.root, B];
      await both(); await both(10); await both(300);
      assert(B.monitor.space?.id === "mac", `(38w2g: B shown again on Init (followed late, or from its 1 s check while hidden): ${said(B.monitor)}; comet.left ${JSON.stringify(w.h.shared.get("comet.left"))})`);
      await ramDo(w, "mark", RIFT);
      order = both;
      want = { find: "", kinds: null, count: null, sel: null };
    }
    if (how === "w4") {
      w.views = [w.root];
      const all = draws(w, []);
      await busy(w, all, 300, { rg: true });
      await dropOnButton(all); await busy(w, all, 300, { rg: true });
      assert(m.space?.id === RIFT && m.tracked()?.terminal === T3 && plain(m), `(38w4: A's layout on rift tracks T3, nothing narrowed: ${said(m)})`);
      await ramDo(w, "mark", "mac");
      await all(); await all(10); await all(300);
      assert(m.space?.id === "mac" && w.h.shared.get("comet.track") == null && w.h.shared.get("comet.left")?.spaces?.[RIFT]?.track?.terminal === T3, `(38w4: RAM's move to Init: A followed, comet.track cleared, T3 kept for rift: ${JSON.stringify([m.space?.id, w.h.shared.get("comet.track"), w.h.shared.get("comet.left")])})`);
      // (RAM marks rift while A's window is hidden (A not drawn); window B switched to comet's layout: B's copy starts on rift.)
      await ramDo(w, "mark", RIFT);
      B = S.open(w.mod.main.default, {});
      w.views = [B];
      const nobody = { find: "", kinds: null, count: null, sel: null };
      const b = await winFrames(w, draws({ root: B }, []), [B], nobody, () => "B");
      const tr1 = w.h.shared.get("comet.track") ?? null;
      // ((MERGE-2M2m; FIX-2Co's rule) A, hidden, follows RAM's mark of rift from its 1 s check when that comes before it's shown
      // (here after B's start): on Init still, or on rift tracking nothing.)
      assert(b.n >= 25 && !b.bad.length && tr1 === null && (m.space?.id === "mac" || (m.space?.id === RIFT && !m.tracked())), `38w4: his layout in two windows, A on rift tracking T3 followed RAM's move to Init, RAM marked rift while A's window was hidden, window B's layout copy started on rift (RAM_DIR's own marks): a new view starts plain, so B draws no tracking chip in any frame while A is hidden (on Init still, or followed from its 1 s check tracking nothing) and comet.track stays none (${b.bad.length ? `${b.nBad} of ${b.n} frames wrong: ${b.bad.join("; ")}` : b.n < 25 ? `only ${b.n} frames on rift` : JSON.stringify({ frames: b.n, track: tr1 })})`);
      // (A's window shown again: A follows to rift, B drawn first.)
      w.views = [w.root, B];
      const a = await winFrames(w, draws({ root: B }, [w.root]), [w.root, B], nobody);
      const tr2 = w.h.shared.get("comet.track") ?? null;
      assert(a.n >= 50 && !a.bad.length && tr2 === null, `38w4: A's window shown again after B's start: A doesn't get the track back (the lead's call: a new view starts plain), neither window draws a tracking chip, comet.track none (${a.bad.length ? `${a.nBad} of ${a.n} frames wrong: ${a.bad.join("; ")}` : a.n < 50 ? `only ${a.n} frames on rift` : JSON.stringify({ frames: a.n, track: tr2 })})`);
      noErrors(w);
      ranRamWin.push(how);
      continue;
    }
    const judged = how === "w2c" || how === "w2d" || how === "w2x" || how === "w2h" || how === "w2g" ? [w.root, B] : [w.root];
    const { n, nBad, bad } = await winFrames(w, order, judged, want, undefined, how === "w2x" ? 50 : 0);
    const pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null, trNow = w.h.shared.get("comet.track") ?? null;
    const placeOk = (pl?.find ?? "") === want.find && JSON.stringify(pl?.kinds ?? null) === JSON.stringify(want.kinds) && (pl?.count ?? null) === want.count && (pl?.sel ?? null) === want.sel;
    assert(n >= 25 * judged.length && !bad.length && placeOk && trNow === null, `38${how}: ${{ w2a: "his layout in two windows on rift, A narrowed after B took the place, RAM's move to Init and back, A's copy following first", w2b: "his layout in two windows on rift, A narrowed after B took the place, RAM's move to Init and back, B's copy following first (a guard)", w2c: "his layout in two windows on rift, both tracking T3 and narrowed, B's window hidden through RAM's Clear of rift (RAM_DIR's own code), RAM's mark of rift and its move to Init, B shown again, RAM's mark of rift", w2d: "as w2c with A's search \"sleep\" after RAM's mark of rift", w2e: "his layout in two windows on rift, B's search \"sleep\", then A narrowed and his own clear of it all in A, RAM's move to Init and back, A's copy following first", w2ea: "his layout in two windows on rift, B's search \"sleep\", then A narrowed and his own clear of it all in A, RAM's move to Init and back, B's copy following first", w2ep: "his layout in two windows on rift, a comet pane docked on rift and closed by Herdr, B's search \"sleep\", then A narrowed and his own clear of it all in A, RAM's move to Init and back, A's copy following first", wr: "his layout in two windows on rift, B's search \"sleep\", then A narrowed, ← RAM in window B, RAM's move to Init and back", wrp: "his layout in two windows on rift, B's search \"sleep\" and its pick of sleep let go after it, then A narrowed, ← RAM in window B (it writes B's whole place), RAM's move to Init and back", w2x: "his layout in two windows on rift, both tracking T3 and narrowed, B's window hidden through RAM's Clear of rift and its mark of rift (RAM_DIR's own code), B shown again", w2h: "as w2d with A's 👁 chip on after its search (a second write)", w2g: "his layout in two windows on rift, RAM's first Clear drawn by both, T3 tracked and A's search \"sleep\", B's window hidden through RAM's second Clear of rift (RAM_DIR's own code), RAM's mark of rift and its move to Init, B shown again, RAM's mark of rift" }[how]}: ${how === "w2d" ? "A's and B's layouts on rift draw A's \"sleep\" and track nothing from their first frame (no tracking chip); comet.track none; rift's place keeps A's search" : how === "w2h" ? "A's and B's layouts on rift draw A's \"sleep\" with 👁 on and track nothing from their first frame (no tracking chip); comet.track none; rift's place keeps A's narrowing" : how === "w2g" ? "A's and B's layouts on rift draw plain and track nothing from their first frame (no search drawn, no chip on, no pick, every comet, no tracking chip); comet.track none; rift's place keeps none of it" : how === "w2x" ? "B never follows, and from its second frame (its first is its old tree) A and B draw plain and track nothing (no search drawn, no chip on, no pick, every comet, no tracking chip); comet.track none; rift's place keeps none of it" : how === "w2c" ? "A's and B's layouts on rift draw plain and track nothing from their first frame (no search drawn, no chip on, no pick, every comet, no tracking chip); comet.track none; rift's place keeps none of it" : how === "w2e" || how === "w2ea" || how === "w2ep" ? "A's layout back on rift draws plain as he left it from its first frame (no search drawn, no chip on, no pick, every comet); rift's place stays plain" : how === "wrp" ? "A's layout back on rift draws B's whole place, the newest write, from its first frame (B's \"sleep\" and its pick once a picture shows, no 👁, no comet count, none of A's narrowing); rift's place keeps it" : "A's layout back on rift draws his narrowing as he left it from its first frame (its search, 👁 on, its comet count, its pick once a picture shows); rift's place keeps them"} (${bad.length ? `${nBad} of ${n} frames wrong: ${bad.join("; ")}` : n < 25 * judged.length ? `only ${n} frames on rift` : JSON.stringify({ frames: n, place: pl, track: trNow })})`);
    // ((FIX-2Cx8, item 3) (wr, wrp) Then he goes back to comet's layout in window B: B's next copy starts on rift. Both windows judged
    // from B's first frame: the newest write's whole place, the same in each.)
    if (how === "wr" || how === "wrp") {
      const B2 = S.open(w.mod.main.default, {});
      w.views = [w.root, B2];
      const b = await winFrames(w, draws({ root: B2 }, [w.root]), [B2, w.root], want, v => (v === w.root ? "A" : "B's next copy"));
      const pl2 = w.h.shared.get(`comet.place.${RIFT}`) ?? null;
      const place2 = (pl2?.find ?? "") === want.find && JSON.stringify(pl2?.kinds ?? null) === JSON.stringify(want.kinds) && (pl2?.count ?? null) === want.count && (pl2?.sel ?? null) === want.sel;
      assert(b.n >= 50 && !b.bad.length && place2 && (w.h.shared.get("comet.track") ?? null) === null, `38${how}: then window B's next copy (he goes back to comet's layout in B): from B's first frame both windows draw ${how === "wr" ? "A's newer narrowing (its search \"rg\", 👁 on, its comet count, rg picked once a picture shows)" : "B's whole place (its \"sleep\" and its pick once a picture shows, no 👁, no comet count)"}, never parts of the two mixed, and rift's place keeps it (the lead's call: the newest write wins, the whole place) (${b.bad.length ? `${b.nBad} of ${b.n} frames wrong: ${b.bad.join("; ")}` : b.n < 50 ? `only ${b.n} frames on rift` : JSON.stringify({ frames: b.n, place: pl2 })})`);
    }
    noErrors(w);
    (RAM38.includes(how) ? ranRamWin : ranWin).push(how);
  }
  if (ranWin.length) pass(`38${ranWin.join(", ")}: his layout in two windows: a move of the mark away and back brings window A's layout back as he left it, whichever window's copy follows first, after his own clear in A too, and after ← RAM in window B, where both windows then draw the newest write's whole place, window B's next copy too, never parts of the two mixed`);
  if (ranRamWin.length) pass(`38${ranRamWin.join(", ")}: his layout in two windows with RAM's own Clear and marks (RAM_DIR's source): a window hidden through the Clear, once shown and the space marked again, draws nothing the Clear ended and tracks nothing, as the other does, whether it follows or not, after a second write or a second Clear too; a copy started in a second window while the first is hidden starts plain and tracks nothing, and the first doesn't get its kept track back`);
  // ((FIX-2Cx6, item 1) The layout and an open pane: (pc) a guard for the follow's forced save, which needs a bare place since item 1
  // and so is no longer pinned by 38f (P's "sleep" isn't bare): the living layout on rift narrowed, P docked on rift (it draws the
  // narrowing) clears every narrowing by hand, so rift's place is bare (unstamped, nothing narrowing it), RAM's move of the mark to
  // Init and back with P open throughout (both drawn): while a pane is open the views share one narrowing, the pane's, so the layout
  // back on rift draws P's plain from its first frame and rift's place stays plain. Forced while P is open too (FX5A-6), the layout's
  // follow wrote its own rg over P's cleared place.)
  // ((FIX-2Cx6, item 3; the lead's calls: while a comet pane is open on a space every view of it shows the one shared narrowing, the
  // pane's, and nothing a view does as it leaves changes what an open pane shows; REV-FIX-2Cx4's Low 4, its probes a2m and fr) (a2m)
  // The living layout on rift narrowed, P and Q docked on rift (both draw its narrowing), Herdr closes Q, RAM's move of the mark to Init
  // and back with P open throughout: the layout back draws the narrowing P shows from its first frame, and rift's place keeps it. On
  // 656629a9 plain in 29 of 29 frames: Q's end calmed the place while P went on drawing rg (nav.js calmEnded: nothing while another
  // pane shows the space now). (fr) The layout on rift narrowed, P docked on rift searches "sleep" (the narrowing he set last, the
  // place's), ← RAM with P open, the layout shown again: it draws P's "sleep" from its first frame, and rift's place keeps P's. On
  // 656629a9 the layout's end at the switch forced its own over P's "sleep", rg in 30 of 30 frames (main.js close: nothing written
  // while a pane shows the space now). (frp) As fr with his pick let go in the layout after P's search (not written yet), so the
  // layout's own differs from what it last wrote: still nothing written. (fmp) This part's reading of the same rule for the mark's
  // move: 38f's steps (the living layout on rift narrowed, P docked on rift searching "sleep") with his pick let go in the layout, RAM's
  // move to Init and back with P open: the layout back draws P's "sleep"; on 656629a9 the follow's save wrote the layout's own rg over
  // it (main.js follow: nothing written while a pane shows the space now). P draws its own throughout.)
  // ((FIX-2Cx7, item 4; REV-FIX-2Cx6's Low 5, its probe pf) (pf) The living layout on rift narrowed, P1 and P2 docked on rift (both draw
  // its narrowing), P2 searches "sleep" (written), P1's pick let go (not written), P1 picks Init in its @ list (its follow), RAM's move
  // to Init and back with P2 open: the layout back draws P2's narrowing from its first frame, rift's place keeps it, and P2 draws it
  // still. On 11466693 P1's follow wrote its older rg over P2's "sleep" and the layout back drew rg in every frame (main.js follow: a
  // pane's save held back too while another comet pane shows the space).)
  // ((FIX-2Cx7, item 6; REV-FIX-2Cx6's Nit 9, its probe re; a guard) (re) The layout on rift narrowed, P docked on rift searches "sleep",
  // ← RAM with P open (the layout's end writes nothing over P's, and keeps its own: main.js close's layoutLeft), Herdr closes P, the
  // layout shown again: it draws his narrowing as he left it from its first frame (P's end put it back: nav.js calmEnded), and rift's
  // place keeps it. With layoutLeft skipped while a pane shows the space, the layout came back plain.)
  const ranPane = [];
  for (const how of LIST38.filter(x => PANE38.includes(x) && !skip38.includes(x))) {
    const { w, m } = await open("layout", { scene: { rg: true } });
    w.views = [w.root];
    const all = draws(w, []);
    await busy(w, all, 300, { rg: true });
    await narrowOn(w.root, all);
    await busy(w, all, 300, { rg: true });
    const left = { find: m.filters.good, kinds: m.filters.kinds, count: m.filters.count, sel: m.sel };
    assert(m.space?.id === RIFT && left.find === "rg" && left.kinds?.includes("read") && Number.isInteger(left.count) && left.sel === `circle:${RG}`, `(38${how}: the layout on rift narrowed: ${said(m)})`);
    if (how === "re") {
      const { V: P, allV: allP } = await dockRift(w, "p50", "tok1", [w.root], ["p50"]);
      w.views = [w.root, P];
      await searchIn(w, P, allP, "sleep");
      assert(P.monitor.filters.good === "sleep" && w.h.shared.get(`comet.place.${RIFT}`)?.find === "sleep" && m.filters.good === "rg", `(38re: P searched "sleep", the place's, the layout drawing its own: ${said(P.monitor)}; ${said(m)})`);
      await w.click("top-back");
      await S.closeCopy(w.root);
      await tick(200);
      w.views = [P];
      assert(w.h.shared.get(`comet.place.${RIFT}`)?.find === "sleep", `(38re: ← RAM with P open: rift's place keeps P's "sleep": ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))}; comet.layout ${JSON.stringify(w.h.shared.get("comet.layout") ?? null)})`);
      S.run("pane.close", { pane: "p50" });
      await tick(10); await tick(300); await tick(700);
      assert(H().dead.has(P), "(38re: Herdr closed P)");
      const v = S.open(w.mod.main.default, {});
      w.views = [v];
      const { n, nBad, bad } = await winFrames(w, draws({ root: v }, []), [v], left, () => "the layout");
      const pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null;
      const placeOk = (pl?.find ?? "") === left.find && JSON.stringify(pl?.kinds ?? null) === JSON.stringify(left.kinds) && (pl?.count ?? null) === left.count && (pl?.sel ?? null) === left.sel;
      assert(n >= 25 && !bad.length && placeOk, `38re: the layout on rift narrowed, P docked on rift searched "sleep", ← RAM with P open, Herdr closed P, the layout shown again: it draws his narrowing as he left it from its first frame (its search, 👁 on, its comet count, its pick once a picture shows), and rift's place keeps it (a guard) (${bad.length ? `${nBad} of ${n} frames wrong: ${bad.join("; ")}` : n < 25 ? `only ${n} frames on rift` : JSON.stringify({ frames: n, place: pl })})`);
      noErrors(w);
      ranPane.push(how);
      continue;
    }
    if (how === "pf") {
      const { V: P1, allV: allP1 } = await dockRift(w, "p50", "tok1", [w.root], ["p50", "p60"]);
      const { V: P2, allV: allP2 } = await dockRift(w, "p60", "tok2", [w.root, P1], ["p50", "p60"]);
      w.views = [w.root, P1, P2];
      assert(P1.monitor.space?.id === RIFT && P2.monitor.space?.id === RIFT && P1.monitor.filters.good === "rg" && P2.monitor.filters.good === "rg", `(38pf: P1 and P2 docked on rift draw rift's narrowing: ${said(P1.monitor)}; ${said(P2.monitor)})`);
      await searchIn(w, P2, allP2, "sleep");
      const was = w.h.shared.get(`comet.place.${RIFT}`);
      S.call(P1, "event", cx => P1.monitor.select(null, cx)); await allP1(); await allP1(10);
      assert(P2.monitor.filters.good === "sleep" && was?.find === "sleep" && P1.monitor.sel === null && P1.monitor.filters.good === "rg" && JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`)) === JSON.stringify(was), `(38pf: P2 searched "sleep" (written), P1's pick let go (not written), P1 drawing its own rg: ${said(P1.monitor)}; ${said(P2.monitor)}; ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
      S.call(P1, "event", cx => P1.monitor.nav.point("mac", "Init", cx)); await allP1(); await allP1(10);
      await busy(w, draws({ root: P1 }, [w.root, P2]), 300, { rg: true });
      assert(P1.monitor.space?.id === "mac" && P2.monitor.space?.id === RIFT, `(38pf: P1 picked Init in its @ list, P2 on rift: ${said(P1.monitor)}; ${said(P2.monitor)})`);
      w.views = [w.root, P2];
      const both = draws(w, [P2]);
      S.setShared("comet.mark", { space: "mac", at: Date.now() });
      await both(); await both(10); await both(300);
      assert(m.space?.id === "mac" && P2.monitor.space?.id === RIFT, `(38pf: the living layout followed RAM's move to Init, P2 open on rift: ${said(m)}; ${said(P2.monitor)})`);
      S.setShared("comet.mark", { space: RIFT, at: Date.now() });
      const want = { find: P2.monitor.filters.good, kinds: P2.monitor.filters.kinds, count: P2.monitor.filters.count, sel: P2.monitor.sel };
      const { n, nBad, bad } = await winFrames(w, both, [w.root], want, () => "the layout");
      const pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null;
      const placeOk = (pl?.find ?? "") === want.find && JSON.stringify(pl?.kinds ?? null) === JSON.stringify(want.kinds) && (pl?.count ?? null) === want.count && (pl?.sel ?? null) === want.sel;
      assert(n >= 25 && !bad.length && placeOk && want.find === "sleep" && P2.monitor.filters.good === "sleep", `38pf: the living layout on rift narrowed, P1 and P2 docked on rift, P2's search "sleep", P1's pick let go and P1 picking Init in its @ list, RAM's move to Init and back with P2 open: the layout back on rift draws the narrowing the views share, P2's ("sleep"), from its first frame, rift's place keeps it, and P2 draws it still (${bad.length ? `${nBad} of ${n} frames wrong: ${bad.join("; ")}` : n < 25 ? `only ${n} frames on rift` : JSON.stringify({ frames: n, place: pl, P2: said(P2.monitor) })})`);
      noErrors(w);
      ranPane.push(how);
      continue;
    }
    const two = how === "a2m";
    const { V: P, allV: allP } = await dockRift(w, "p50", "tok1", [w.root], two ? ["p50", "p60"] : ["p50"]);
    w.views = [w.root, P];
    let Q = null;
    if (two) { ({ V: Q } = await dockRift(w, "p60", "tok2", [w.root, P], ["p50", "p60"])); w.views = [w.root, P, Q]; }
    assert(P.monitor.space?.id === RIFT && P.monitor.filters.good === "rg" && (!Q || (Q.monitor.space?.id === RIFT && Q.monitor.filters.good === "rg")), `(38${how}: ${Q ? "P and Q" : "P"} docked on rift draw${Q ? "" : "s"} rift's narrowing: ${said(P.monitor)}${Q ? `; ${said(Q.monitor)}` : ""})`);
    if (how === "pc") {
      await clearAll(w, P, allP);
      const p0 = w.h.shared.get(`comet.place.${RIFT}`);
      assert(plain(P.monitor) && !narrowsIn(p0).length && !p0?.calmed && m.filters.good === "rg", `(38${how}: P cleared every narrowing by hand, rift's place bare, the living layout drawing its own: ${said(P.monitor)}; ${JSON.stringify(p0)}; ${said(m)})`);
    } else if (how !== "a2m") {
      await searchIn(w, P, allP, "sleep");
      assert(P.monitor.filters.good === "sleep" && w.h.shared.get(`comet.place.${RIFT}`)?.find === "sleep" && m.filters.good === "rg", `(38${how}: P searched "sleep", the place's last write, the layout drawing its own: ${said(P.monitor)}; ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))}; ${said(m)})`);
    }
    if (how === "frp" || how === "fmp") {
      const was = w.h.shared.get(`comet.place.${RIFT}`);
      S.call(w.root, "event", cx => m.select(null, cx)); await all(); await all(10);
      assert(m.sel === null && JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`)) === JSON.stringify(was), `(38${how}: his pick in the layout let go, not written: ${said(m)}; rift's place ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
    }
    if (Q) {
      S.run("pane.close", { pane: "p60" });
      await tick(10); await tick(300); await tick(700);
      assert(H().dead.has(Q), `(38${how}: Herdr closed Q)`);
    }
    w.views = [w.root, P];
    const both = draws(w, [P]);
    await both(); await both(10);
    // (The narrowing the views share as P shows it: pc, P's cleared one; a2m, rg as the layout left it; fr, frp, fmp, P's "sleep".)
    const want = how === "pc" ? { find: "", kinds: null, count: null, sel: null } : how === "a2m" ? left
      : { find: P.monitor.filters.good, kinds: P.monitor.filters.kinds, count: P.monitor.filters.count, sel: P.monitor.sel };
    let v = w.root;
    if (how === "fr" || how === "frp") {
      await w.click("top-back");
      await S.closeCopy(w.root);
      await tick(200);
      v = S.open(w.mod.main.default, {});
      w.views = [v, P];
    } else {
      S.setShared("comet.mark", { space: "mac", at: Date.now() });
      await both(); await both(10); await both(300);
      assert(m.space?.id === "mac" && P.monitor.space?.id === RIFT, `(38${how}: the living layout followed RAM's move to Init, P open on rift: ${said(m)}; ${said(P.monitor)})`);
      S.setShared("comet.mark", { space: RIFT, at: Date.now() });
    }
    const { n, nBad, bad } = await winFrames(w, draws({ root: v }, [P]), [v], want, () => "the layout");
    const pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null;
    const placeOk = (pl?.find ?? "") === want.find && JSON.stringify(pl?.kinds ?? null) === JSON.stringify(want.kinds) && (pl?.count ?? null) === want.count && (pl?.sel ?? null) === want.sel;
    const pOk = P.monitor.space?.id === RIFT && P.monitor.filters.good === want.find && JSON.stringify(P.monitor.filters.kinds) === JSON.stringify(want.kinds) && P.monitor.filters.count === want.count;
    assert(n >= 25 && !bad.length && placeOk && pOk, `38${how}: ${{ pc: "the living layout on rift narrowed, P docked on rift cleared every narrowing by hand (rift's place bare), RAM's move to Init and back with P open", a2m: "the living layout on rift narrowed, P and Q docked on rift, Herdr closed Q, RAM's move to Init and back with P open", fr: "the layout on rift narrowed, P docked on rift searched \"sleep\", ← RAM with P open and the layout shown again", frp: "the layout on rift narrowed, P docked on rift searched \"sleep\", his pick in the layout let go, ← RAM with P open and the layout shown again", fmp: "the living layout on rift narrowed, P docked on rift searched \"sleep\", his pick in the layout let go, RAM's move to Init and back with P open" }[how]}: the layout back on rift draws the narrowing the views share, P's (${want.find ? `"${want.find}"` : "plain"}), from its first frame, rift's place keeps it, and P draws it still (${bad.length ? `${nBad} of ${n} frames wrong: ${bad.join("; ")}` : n < 25 ? `only ${n} frames on rift` : JSON.stringify({ frames: n, place: pl, P: said(P.monitor) })})`);
    noErrors(w);
    ranPane.push(how);
  }
  if (ranPane.length) pass(`38${ranPane.join(", ")}: the layout and an open pane: while a pane on the space lives on, another pane's end, another pane's pick of another space and the layout's leaving (the mark's move away and back, ← RAM) write nothing over the narrowing the views share, the pane's, and the layout back draws it`);
  // ((FIX-2Cx6, item 2; REV-FIX-2Cx4's Low 3, edge (d); FIX-2Cx5's probe d) RAM_DIR's own code (skipped without it): the layout's copy
  // ending at a switch within a frame of RAM's Clear of its space. The layout on rift tracking T3 (RAM's button) and narrowed (rg, 👁,
  // rg picked, a comet fewer); (d1) RAM's Clear of rift, then Herdr's layout switch ends the copy before it draws again (it never drew
  // the Clear); (d2) RAM's Clear of rift and its mark of Init back to back, then the switch; (d3) as d1 with his pick let go since the
  // copy's last write (a pick alone is written only with a filter's change or at the copy's end), so its save differs from what it
  // last wrote even unforced; (de) a guard: the Clear drawn first (the layout follows to no space), then the switch. RAM's mark of rift, the layout shown: plain from its first frame (the search field
  // "search" with no ✕, no tracking chip, no pick, every comet), comet.track none, rift's place keeps no narrowing. On 656629a9 d1 and
  // d2 drew "rg" in 30 of 30 frames, and so does d3: the copy's end forced its save over the Clear's stamp (main.js close: nothing written over a Clear
  // that came under it now, nav.js clearedUnder).)
  const ranEnd = [];
  for (const how of LIST38.filter(x => END38.includes(x) && !skip38.includes(x))) {
    const { w, m } = await open("layout", { scene: { rg: true } });
    w.views = [w.root];
    const all = draws(w, []);
    await busy(w, all, 300, { rg: true });
    await dropOnButton(all); await busy(w, all, 300, { rg: true });
    await narrowOn(w.root, all);
    await busy(w, all, 300, { rg: true });
    assert(m.space?.id === RIFT && m.tracked()?.terminal === T3 && m.filters.good === "rg" && m.filters.kinds?.includes("read") && Number.isInteger(m.filters.count) && m.sel === `circle:${RG}`, `(38${how}: the layout on rift tracking T3 and narrowed: ${said(m)})`);
    if (how === "d3") {
      S.call(w.root, "event", cx => m.select(null, cx)); await all(); await all(10);
      assert(m.sel === null && w.h.shared.get(`comet.place.${RIFT}`)?.sel === `circle:${RG}`, `(38d3: his pick let go, not written yet: ${said(m)}; rift's place ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
    }
    if (how === "d2") await ramDo(w, "unmark", RIFT, [["mark", "mac"]]); else await ramDo(w, "unmark", RIFT);
    const p0 = w.h.shared.get(`comet.place.${RIFT}`);
    if (how === "de") { await all(); await all(10); await all(300); }
    assert(p0?.calmed && !narrowsIn(p0).length && w.h.shared.get("comet.track") == null && (how === "de" ? m.space == null : m.space?.id === RIFT), `(38${how}: RAM's Clear of rift${how === "d2" ? " and its mark of Init" : ""}: rift's place calmed and stamped, comet.track cleared, the layout ${how === "de" ? "drew it (it follows to no space)" : "never drew it (it still shows rift)"}: ${said(m)}; ${JSON.stringify(p0)})`);
    // (← RAM: Herdr's layout switch ends the copy, before it draws again in d1 and d2.)
    await S.closeCopy(w.root);
    await tick(200);
    await ramDo(w, "mark", RIFT);
    const v = S.open(w.mod.main.default, {});
    w.views = [v];
    const want = { find: "", kinds: null, count: null, sel: null };
    const { n, nBad, bad } = await winFrames(w, draws({ root: v }, []), [v], want, () => "the layout");
    const pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null, trNow = w.h.shared.get("comet.track") ?? null;
    assert(n >= 25 && !bad.length && !narrowsIn(pl).length && trNow === null, `38${how}: ${{ d1: "the layout on rift tracking T3 and narrowed, RAM's Clear of rift (RAM_DIR's own code), the copy ended at a switch before it drew again", d2: "the layout on rift tracking T3 and narrowed, RAM's Clear of rift and its mark of Init back to back (RAM_DIR's own code), the copy ended at a switch before it drew again", d3: "the layout on rift tracking T3 and narrowed, his pick let go since its last write, RAM's Clear of rift (RAM_DIR's own code), the copy ended at a switch before it drew again", de: "the layout on rift tracking T3 and narrowed, RAM's Clear of rift (RAM_DIR's own code) drawn, the copy ended at a switch (a guard)" }[how]}, RAM's mark of rift, the layout shown: plain from its first frame (no search drawn, no chip on, no pick, every comet, no tracking chip); comet.track none; rift's place keeps no narrowing (${bad.length ? `${nBad} of ${n} frames wrong: ${bad.join("; ")}` : n < 25 ? `only ${n} frames on rift` : JSON.stringify({ frames: n, place: pl, track: trNow })})`);
    noErrors(w);
    ranEnd.push(how);
  }
  if (ranEnd.length) pass(`38${ranEnd.join(", ")}: the layout's copy ending at a switch within a frame of RAM's own Clear (RAM_DIR's source) writes nothing over it: the layout next shown there starts plain and tracks nothing`);
  // ((FIX-2Cx7, item 1; REV-FIX-2Cx6's Lows 1, 4 and 8, its probes tc, tct, tcl, tci, qt and qt2) Two comet panes on one space ended in
  // one pass: Herdr's sync ends every copy whose slot went before it publishes its new list (v0.1.21 window.rs: remove_copy for each
  // gone slot, publish_model after), so each copy's close() runs while Herdr still lists both panes; here both copies are closed back to
  // back (S.closeCopy) with both listed, then both leave Herdr's list. (tc) P and Q docked on rift, no layout view, P's search "sleep",
  // the one-pass end: a pane R docked on rift next starts plain from its first frame (the search field "find", no count, no tracking
  // chip), and rift's place keeps no narrowing; rift, marked, stays recorded (a guard). On 11466693 R drew "sleep" in every frame: each
  // pane's end found the other listed (nav.js panesOn: a pane whose copy's close() has begun counts as gone now, paneEnding). (tct) As
  // tc with T3 tracked on P and rift not marked: the same, comet.track none, and comet-core asked to stop recording rift (comet.open no
  // longer lists it); on 11466693 rift stayed recorded with no view (nav.js othersShow, mayLetGo), and with the track kept while another
  // pane shows the space but no such guard R drew "tracking &3 sleep 10". (tcl) The living layout
  // on rift narrowed (rg, 👁, rg picked, a comet fewer) follows RAM's move to Init (it keeps rg for rift), P and Q docked on rift (they
  // take rg), P's search "sleep", the one-pass end, the mark back: the layout draws his kept narrowing from its first frame (its pick
  // once a picture shows), and rift's place keeps it; on 11466693 "sleep". (tci) The layout on rift, P and Q docked on Init, T4 dropped
  // on P (Init records it), the one-pass end: comet-core asked to stop recording T4 and to close Init, and a pane R docked on Init next
  // draws its drop outline, nothing recorded; on 11466693 T4 stayed recorded and Init open (nav.js macPanes, mayLetGo's macHeld).
  // (qt, qt2) P and Q docked on rift, no layout view, T3 let go on P (qt) or on Q (qt2), Herdr closes Q: P draws its tracking chip in
  // every frame, and comet.track keeps T3 with its stamp (nav.js forgetEnded: not while another comet pane shows the space; the lead's
  // rule: closing a view forgets a track only when no live view and no kept layout shows that space with that track); on 11466693 P
  // drew no chip in any frame.) (tcr, a guard) The layout on rift narrowed, P docked on rift searches "sleep", every copy ended in one
  // pass and new ones started, P's pane listed throughout (the layout's L2, P2 in P's pane: a copy restarted in its own pane in one VM,
  // the stub's model; no reload of Herdr's does it: its hot reload swaps each view's object without calling close() (main.js
  // takeOver's words, soak 20), and a mods restart runs the new copies on a new VM, whose nav.js has its own ENDING), P2 searches
  // "ssh" 1.5 s later, ← RAM in the layout: the layout shown again draws P2's "ssh" from its first frame, as while any pane is open
  // (38fr). ((FIX-2Cx8, item 1; REV-FIX-2Cx7's Nit 1) It no longer pins how long a pane counts as ending: since 477aeb33 the layout's
  // end at ← RAM writes nothing on a place that isn't bare, P2 counted or not. hr3 does.) (tsn, a guard for MERGE-2M2j's rule, which
  // cap2c's (c) pinned until another comet pane showing the space kept the track there) P docked on rift alone, rift marked, no layout
  // copy; RAM's cap asks P's close (comet.closing, as RAM's cometCap writes it) and, in that millisecond, a HEAP row let go on RAM's
  // comet icon tracks T3 on rift, before Herdr ends P's copy: P's end forgets only a track from before its close was asked (nav.js
  // forgetShown's SINCE), so comet.track keeps T3 and the layout shown next on rift draws its tracking chip in every frame.)
  // ((FIX-2Cx8, item 1; REV-FIX-2Cx7's Nit 1, its probe hr3) (hr3, how long a pane counts as ending, nav.js ENDING_MS) P and Q docked on
  // rift, no layout view, rift not marked, P's search "sleep" and T3 tracked on P; P's copy ended and a new one, P2, started in P's pane
  // (listed throughout, as tcr has it); Q's own ✕ 1.5 s later (Nav closePane marks nothing as ending, so no pane's end prunes the list
  // before panesOn reads it): P2 draws its tracking chip and its ✕ in every frame, comet.track keeps T3 with its stamp, rift's place
  // keeps "sleep", and comet-core is asked to close nothing. With a pane counted as ending for good once its copy's close() began
  // (FX7A-7), P2 counted as none: its chip in 1 of 30 frames, comet.track none, the place calmed and marked under P2's "sleep", and
  // comet-core asked to close rift while P2 shows it.)
  // ((FIX-2Cx8, item 2; REV-FIX-2Cx7's Nit 2, its probes hr and hri) (hr) As hr3 with Herdr closing Q about 200 ms after P's copy
  // restarted, inside the second P's end began: the same. On 789f317c P2 drew its chip in 1 of 30 frames, comet.track none, the place
  // calmed and marked under P2's "sleep", and comet-core asked to close rift. (hri) P and Q docked on Init, the layout on rift, T4 dropped
  // on P (Init records it); P's copy restarted in p50; Herdr closes Q about 200 ms after: P2 records T4 and draws T4's npm with no drop
  // outline in every frame with a list; nothing asks T4 off or Init closed, and comet-core keeps recording it. On 789f317c T4
  // was turned off, Init closed and P2 recorded nothing. (nav.js Nav which(): a copy starting in a pane takes it off ENDING.))
  // (Copies VIEWS ended in one pass, Herdr listing LEFT after.)
  const onePass = async (views, left) => {
    await Promise.all(views.map(v => S.closeCopy(v)));
    H().panes = left;
    await tick(10); await tick(300); await tick(700);
    assert(views.every(v => H().dead.has(v)), "(38: the copies ended in one pass)");
  };
  // (A comet pane docked on space POINT as RAM docks it (pane PANE in tab tb1 beside p1, its record TOK), Herdr listing PANES; not
  // drawn yet, so its first frame is the one judged.)
  const dockNew = (w, pane, tok, point, panes) => {
    H().panes = panes;
    S.setShared("comet.panes", { ...(w.h.shared.get("comet.panes") ?? {}), [tok]: { pane, beside: "p1", point, at: Date.now() } });
    return S.open(w.mod.main.default, { dock: tok }, pane);
  };
  const ranOne = [];
  for (const how of LIST38.filter(x => ONE38.includes(x) && !skip38.includes(x))) {
    if (how === "tci") {
      const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), { ...PANE, pane: "p50" }, { ...PANE, pane: "p60" }, TERM(3), TERM4], focused: FOCUS,
        shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 }, tok2: { pane: "p60", beside: "p1", point: MACID, at: 2 } } } });
      const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), Q = S.open(w.mod.main.default, { dock: "tok2" }, "p60");
      w.views = [w.root, P, Q];
      const all = draws(w, [P, Q]);
      await all(10); await all(10);
      await initWatched(w, P, all, "38tci");
      assert(Q.monitor.space?.id === MACID && w.monitor().space?.id === RIFT, `(38tci: P and Q on Init, the layout on rift: ${Q.monitor.space?.id}, ${w.monitor().space?.id})`);
      await onePass([P, Q], [TERM(1), TERM(3), TERM4]);
      w.views = [w.root];
      await all(); await all(300);
      const off = offAsked(w), closed = w.core.calls.some(c => c.join(" ") === "close --space mac");
      assert(off && !w.core.tracks.length && closed, `38tci: P and Q docked on Init (T4 recorded), the layout on rift, both ended in one pass: comet-core asked to stop recording T4 and to close Init (${JSON.stringify({ off, tracks: w.core.tracks, closed })})`);
      // (A pane R docked on Init next: Init's round, then its record asked; judged from its first frame with a list.)
      const R = dockNew(w, "p70", "tok3", MACID, [TERM(1), TERM(3), TERM4, { ...PANE, pane: "p70" }]);
      w.views = [w.root, R];
      const allR = draws(w, [R]), bad = [];
      let n = 0;
      for (let t = 0; t < 2000; t += 50) {
        await allR(t ? 50 : 0);
        const mm = R.monitor;
        if (mm.space?.id !== MACID || !Array.isArray(mm.macTerms)) continue;
        n++;
        const lit = (mm.macList?.() ?? []).filter(r => r.on).map(r => r.terminal ?? r.id), running = (mm.pic?.procs ?? []).filter(p => p.running).map(p => p.id);
        if ((mm.macTerms.length || lit.length || running.length || !byIdIn(R, "insp-drop")) && bad.length < 3)
          bad.push(`R at ${t} ms: recorded ${JSON.stringify(mm.macTerms)}, lit ${JSON.stringify(lit)}, running ${JSON.stringify(running)}, drop outline ${Boolean(byIdIn(R, "insp-drop"))}`);
      }
      assert(n >= 20 && !bad.length && !w.core.tracks.length, `38tci: a pane R docked on Init after P and Q ended in one pass: Init records nothing in every frame with a list (no terminal recorded or lit, none of its programs running) and draws its drop outline (${bad.length ? bad.join("; ") : n < 20 ? `only ${n} frames with a list` : JSON.stringify({ frames: n, tracks: w.core.tracks })})`);
      noErrors(w);
      ranOne.push(how);
      continue;
    }
    if (how === "tsn") {
      const { w } = await open("pane", { scene: { rg: true } });
      const P = w.root;
      await busy(w, draws(w, []), 300, { rg: true });
      // (RAM's cap asks P's close, then RAM's comet icon takes T3's HEAP row, both before Herdr ends P's copy.)
      // (In the ask's own millisecond: a track begun as the close is asked is the new one's, not the closing pane's.)
      S.setShared("comet.closing", { p50: Date.now() });
      await dropOnButton(draws(w, []));
      const tr0 = w.h.shared.get("comet.track") ?? null, asked = Number(w.h.shared.get("comet.closing")?.p50);
      assert(tr0?.terminal === T3 && tr0.space === RIFT && Number(tr0.at) === asked && !H().dead.has(P), `(38tsn: P's close asked at ${asked}, T3 tracked on rift in that millisecond: ${JSON.stringify(tr0)})`);
      S.run("pane.close", { pane: "p50" });
      await tick(10); await tick(300); await tick(700);
      assert(H().dead.has(P), "(38tsn: Herdr ended P's copy)");
      const v = S.open(w.mod.main.default, {});
      w.views = [v];
      const order = draws({ root: v }, []), bad = [];
      let n = 0, nBad = 0;
      for (let t = 0; t < 1500; t += 50) {
        if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(scene(w.seq, H().clock, { rg: true })); }
        await order(t ? 50 : 0);
        const mm = v.monitor, chip = byIdIn(v, "top-track");
        if (mm.space?.id !== RIFT) continue;
        n++;
        const wrong = mm.tracked()?.terminal !== T3 || !chip;
        if (wrong) nBad++;
        if (wrong && bad.length < 3) bad.push(`the layout at ${t} ms: tracking ${mm.tracked()?.terminal ?? "nothing"}, ${chip ? `chip "${text(chip).slice(0, 30)}"` : "no tracking chip"}`);
      }
      const trNow = w.h.shared.get("comet.track") ?? null;
      assert(n >= 25 && !bad.length && trNow?.terminal === T3 && Number(trNow.at) === Number(tr0.at), `38tsn: P docked on rift alone, RAM's cap asking P's close, then T3's HEAP row let go on RAM's comet icon before Herdr ended P's copy: P's end keeps a track begun after its close was asked, so comet.track keeps T3 with its stamp and the layout shown on rift draws its tracking chip in every frame (a guard) (${bad.length ? `${nBad} of ${n} frames wrong: ${bad.join("; ")}` : n < 25 ? `only ${n} frames on rift` : JSON.stringify({ frames: n, track: trNow })})`);
      noErrors(w);
      ranOne.push(how);
      continue;
    }
    if (how === "tcr") {
      const { w, m } = await open("layout", { scene: { rg: true } });
      w.views = [w.root];
      const all = draws(w, []);
      await busy(w, all, 300, { rg: true });
      await narrowOn(w.root, all);
      await busy(w, all, 300, { rg: true });
      const { V: P, allV: allP } = await dockRift(w, "p50", "tok1", [w.root], ["p50"]);
      w.views = [w.root, P];
      await searchIn(w, P, allP, "sleep");
      assert(m.space?.id === RIFT && P.monitor.filters.good === "sleep" && w.h.shared.get(`comet.place.${RIFT}`)?.find === "sleep", `(38tcr: the layout on rift, P docked on rift searched "sleep": ${said(m)}; ${said(P.monitor)})`);
      // (Every copy ended in one pass and new ones started, P's pane listed throughout: a copy restarted in its own pane.)
      await onePass([w.root, P], [TERM(1), { ...PANE, pane: "p50" }, TERM(3)]);
      const L2 = S.open(w.mod.main.default, {}), P2 = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
      w.views = [L2, P2];
      const both = draws({ root: L2 }, [P2]);
      await both(10); await both(10);
      await busy(w, both, 1500, { rg: true });
      await searchIn(w, P2, draws({ root: P2 }, [L2]), "ssh");
      assert(L2.monitor.space?.id === RIFT && P2.monitor.space?.id === RIFT && P2.monitor.filters.good === "ssh" && w.h.shared.get(`comet.place.${RIFT}`)?.find === "ssh", `(38tcr: after the restart the layout's L2 and P2 on rift, P2's search "ssh" the place's: ${said(L2.monitor)}; ${said(P2.monitor)}; ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
      // (← RAM: Herdr's layout switch ends L2.)
      await S.closeCopy(L2);
      await tick(200);
      const L3 = S.open(w.mod.main.default, {});
      w.views = [L3, P2];
      const want = { find: P2.monitor.filters.good, kinds: P2.monitor.filters.kinds, count: P2.monitor.filters.count, sel: P2.monitor.sel };
      const { n, nBad, bad } = await winFrames(w, draws({ root: L3 }, [P2]), [L3], want, () => "the layout");
      const pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null;
      assert(n >= 25 && !bad.length && (pl?.find ?? "") === "ssh" && P2.monitor.filters.good === "ssh", `38tcr: the layout on rift, P docked on rift searched "sleep", every copy ended in one pass and new ones started (P's pane listed throughout: a copy restarted in its own pane), P2 searched "ssh" 1.5 s later, ← RAM in the layout and the layout shown again: it draws P2's "ssh" from its first frame, and rift's place keeps it (a guard) (${bad.length ? `${nBad} of ${n} frames wrong: ${bad.join("; ")}` : n < 25 ? `only ${n} frames on rift` : JSON.stringify({ frames: n, place: pl, P2: said(P2.monitor) })})`);
      noErrors(w);
      ranOne.push(how);
      continue;
    }
    if (how === "hr" || how === "hr3") {
      const { w } = await open("pane", { scene: { rg: true }, shared: { "comet.mark": null } });
      const P = w.root;
      H().panes = [TERM(1), { ...PANE, pane: "p50" }, { ...PANE, pane: "p60" }, TERM(3)];
      w.views = [P];
      await busy(w, draws(w, []), 300, { rg: true });
      const { V: Q } = await dockRift(w, "p60", "tok2", [P], ["p50", "p60"]);
      w.views = [P, Q];
      await searchIn(w, P, draws({ root: P }, [Q]), "sleep");
      await dropOnP(w, P, draws({ root: P }, [Q]), T3, "&3 sleep 10");
      const tr0 = w.h.shared.get("comet.track") ?? null;
      assert(tr0?.terminal === T3 && P.monitor.filters.good === "sleep" && w.h.shared.get(`comet.place.${RIFT}`)?.find === "sleep" && Q.monitor.space?.id === RIFT, `(38${how}: P and Q on rift, P's search "sleep" the place's, T3 tracked on P: ${said(P.monitor)}; ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))}; ${JSON.stringify(tr0)})`);
      // (P's copy ended and a new one, P2, started in P's pane, p50 listed throughout: a copy restarted in its own pane in one VM.)
      await S.closeCopy(P);
      const P2 = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
      w.views = [P2, Q];
      const allP2 = draws({ root: P2 }, [Q]);
      await allP2(10); await allP2(10);
      await busy(w, allP2, how === "hr" ? 200 : 1400, { rg: true });
      assert(P2.monitor.space?.id === RIFT && P2.monitor.tracked()?.terminal === T3 && P2.monitor.filters.good === "sleep", `(38${how}: P2 in P's pane on rift, tracking T3, P's "sleep" on: ${said(P2.monitor)}; ${JSON.stringify(w.h.shared.get("comet.track"))})`);
      // ((hr3) Q's own ✕ 1.5 s after P's end: Nav closePane marks nothing as ending, so nothing prunes the list before panesOn reads P2's
      // pane. (hr) Herdr closes Q about 200 ms after it: inside the second.)
      w.core.calls.length = 0;
      if (how === "hr") S.run("pane.close", { pane: "p60" });
      else S.call(Q, "event", cx => Q.monitor.nav.close(cx));
      await tick(10); await tick(300); await tick(700);
      assert(H().dead.has(Q) && !H().dead.has(P2), `(38${how}: ${how === "hr" ? "Herdr" : "Q's ✕"} closed Q, P2 lives on)`);
      w.views = [P2];
      const order = draws({ root: P2 }, []), bad = [];
      let n = 0, nBad = 0;
      for (let t = 0; t < 1500; t += 50) {
        if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(scene(w.seq, H().clock, { rg: true })); }
        await order(t ? 50 : 0);
        const mm = P2.monitor, chip = byIdIn(P2, "top-track"), x = byIdIn(P2, "top-track-x"), f = findDrawn(P2);
        if (mm.space?.id !== RIFT) continue;
        n++;
        // (A pane's kept search: its magnifier lit, never the plain word "find".)
        const wrong = mm.tracked()?.terminal !== T3 || !chip || !x || mm.filters.good !== "sleep" || f.text === "find";
        if (wrong) nBad++;
        if (wrong && bad.length < 3) bad.push(`P2 at ${t} ms: tracking ${mm.tracked()?.terminal ?? "nothing"}, ${chip ? `chip "${text(chip).slice(0, 30)}"${x ? "" : " without its ✕"}` : "no tracking chip"}, its search ${JSON.stringify(mm.filters.good)} drawn ${JSON.stringify(f)}`);
      }
      const trNow = w.h.shared.get("comet.track") ?? null, pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null;
      const closed = w.core.calls.filter(c => c[0] === "close").map(c => c.join(" "));
      assert(n >= 25 && !bad.length && trNow?.terminal === T3 && Number(trNow.at) === Number(tr0.at) && pl?.find === "sleep" && pl?.ended === undefined && !pl?.calmed && !closed.length, `38${how}: P and Q docked on rift, no layout view, rift not marked, P's search "sleep" and T3 tracked on P; P's copy ended and a new one, P2, started in P's pane (listed throughout), then ${how === "hr" ? "Herdr closed Q about 200 ms later" : "Q's own ✕ 1.5 s later"}: P2, a live view of rift with that track, draws its tracking chip and its ✕ and keeps its search in every frame; comet.track keeps T3 with its stamp, rift's place keeps "sleep" (neither calmed nor marked as a pane's end left it), and comet-core is asked to close nothing (${bad.length ? `${nBad} of ${n} frames wrong: ${bad.join("; ")}` : n < 25 ? `only ${n} frames on rift` : JSON.stringify({ frames: n, track: trNow, place: pl, closed })})`);
      noErrors(w);
      ranOne.push(how);
      continue;
    }
    if (how === "hri") {
      const w = await world({ pics: [scene(0, START)], size: [2400, 1100], claim: false, panes: [TERM(1), { ...PANE, pane: "p50" }, { ...PANE, pane: "p60" }, TERM(3), TERM4], focused: FOCUS,
        shared: { "comet.mark": { space: RIFT, at: 1 }, "comet.panes": { tok1: { pane: "p50", beside: "p1", point: MACID, at: 1 }, tok2: { pane: "p60", beside: "p1", point: MACID, at: 2 } } } });
      const P = S.open(w.mod.main.default, { dock: "tok1" }, "p50"), Q = S.open(w.mod.main.default, { dock: "tok2" }, "p60");
      w.views = [w.root, P, Q];
      const all = draws(w, [P, Q]);
      await all(10); await all(10);
      await initWatched(w, P, all, "38hri");
      assert(Q.monitor.space?.id === MACID && w.monitor().space?.id === RIFT, `(38hri: P and Q on Init, the layout on rift: ${Q.monitor.space?.id}, ${w.monitor().space?.id})`);
      // (P's copy ended and a new one, P2, started in P's pane, p50 listed throughout: a copy restarted in its own pane in one VM.)
      await S.closeCopy(P);
      const P2 = S.open(w.mod.main.default, { dock: "tok1" }, "p50");
      w.views = [w.root, P2, Q];
      const all2 = draws(w, [P2, Q]);
      await all2(10); await all2(10); await all2(100); await all2(100);
      assert(P2.monitor.space?.id === MACID && (P2.monitor.macTerms ?? []).includes(T4) && w.core.tracks.includes(T4), `(38hri: P2 in P's pane on Init records T4: ${JSON.stringify({ space: P2.monitor.space?.id, terms: P2.monitor.macTerms, tracks: w.core.tracks })})`);
      // (Herdr closes Q about 200 ms after P's end: inside the second.)
      w.core.calls.length = 0;
      S.run("pane.close", { pane: "p60" });
      await tick(10); await tick(300); await tick(700);
      assert(H().dead.has(Q) && !H().dead.has(P2), "(38hri: Herdr closed Q, P2 lives on)");
      w.views = [w.root, P2];
      const all3 = draws(w, [P2]), bad = [];
      let n = 0, nBad = 0;
      for (let t = 0; t < 1500; t += 50) {
        await all3(t ? 50 : 0);
        const mm = P2.monitor;
        if (mm.space?.id !== MACID || !Array.isArray(mm.macTerms)) continue;
        n++;
        // (A pane lists no running commands to light (main.js macList): its record, T4's npm drawn, no drop outline.)
        const drop = Boolean(byIdIn(P2, "insp-drop")), npm = (mm.pic?.procs ?? []).some(p => p.id === NPM);
        const wrong = !mm.macTerms.includes(T4) || drop || !npm;
        if (wrong) nBad++;
        if (wrong && bad.length < 3) bad.push(`P2 at ${t} ms: recorded ${JSON.stringify(mm.macTerms)}, drop outline ${drop}, npm ${npm ? "drawn" : "not drawn"}`);
      }
      const off = offAsked(w), closed = w.core.calls.some(c => c.join(" ") === "close --space mac");
      assert(n >= 25 && !bad.length && !off && !closed && w.core.tracks.includes(T4), `38hri: P and Q docked on Init (T4 recorded on P), the layout on rift; P's copy ended and a new one, P2, started in P's pane (listed throughout), then Herdr closed Q about 200 ms later: P2 records T4 and draws T4's npm with no drop outline in every frame with a list; nothing asks T4 off or Init closed, and comet-core keeps recording T4 (${bad.length ? `${nBad} of ${n} frames wrong: ${bad.join("; ")}` : n < 25 ? `only ${n} frames with a list` : JSON.stringify({ frames: n, off, closed, tracks: w.core.tracks })})`);
      noErrors(w);
      ranOne.push(how);
      continue;
    }
    if (how === "tcl") {
      const { w, m } = await open("layout", { scene: { rg: true } });
      w.views = [w.root];
      const all = draws(w, []);
      await busy(w, all, 300, { rg: true });
      await narrowOn(w.root, all);
      await busy(w, all, 300, { rg: true });
      const left = { find: m.filters.good, kinds: m.filters.kinds, count: m.filters.count, sel: m.sel };
      assert(m.space?.id === RIFT && left.find === "rg" && left.kinds?.includes("read") && Number.isInteger(left.count) && left.sel === `circle:${RG}`, `(38tcl: the layout on rift narrowed: ${said(m)})`);
      S.setShared("comet.mark", { space: "mac", at: Date.now() });
      await all(); await all(10); await all(300);
      assert(m.space?.id === "mac" && w.h.shared.get("comet.left")?.spaces?.[RIFT]?.narrows?.find === "rg", `(38tcl: the living layout followed RAM's move to Init, rg kept for rift: ${said(m)}; ${JSON.stringify(w.h.shared.get("comet.left"))})`);
      const { V: P, allV: allP } = await dockRift(w, "p50", "tok1", [w.root], ["p50", "p60"]);
      const { V: Q } = await dockRift(w, "p60", "tok2", [w.root, P], ["p50", "p60"]);
      w.views = [w.root, P, Q];
      await searchIn(w, P, allP, "sleep");
      assert(P.monitor.filters.good === "sleep" && w.h.shared.get(`comet.place.${RIFT}`)?.find === "sleep" && Q.monitor.space?.id === RIFT, `(38tcl: P and Q on rift, P's search "sleep" the place's: ${said(P.monitor)}; ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))})`);
      await onePass([P, Q], [TERM(1), TERM(3)]);
      w.views = [w.root];
      await all(); await all(10);
      S.setShared("comet.mark", { space: RIFT, at: Date.now() });
      const { n, nBad, bad } = await winFrames(w, all, [w.root], left, () => "the layout");
      const pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null;
      const placeOk = (pl?.find ?? "") === left.find && JSON.stringify(pl?.kinds ?? null) === JSON.stringify(left.kinds) && (pl?.count ?? null) === left.count && (pl?.sel ?? null) === left.sel;
      assert(n >= 25 && !bad.length && placeOk, `38tcl: the living layout on rift narrowed followed RAM's move to Init, P and Q docked on rift, P's search "sleep", both ended in one pass, the mark back: the layout draws his narrowing as he left it from its first frame (its search, 👁 on, its comet count, its pick once a picture shows); rift's place keeps them (${bad.length ? `${nBad} of ${n} frames wrong: ${bad.join("; ")}` : n < 25 ? `only ${n} frames on rift` : JSON.stringify({ frames: n, place: pl })})`);
      noErrors(w);
      ranOne.push(how);
      continue;
    }
    // (tc, tct, qt, qt2: P, the world's pane, and Q docked on rift, no layout view; rift marked (the world's), but in tct none.)
    const marked = how !== "tct";
    const { w } = await open("pane", { scene: { rg: true }, ...(marked ? {} : { shared: { "comet.mark": null } }) });
    const P = w.root;
    H().panes = [TERM(1), { ...PANE, pane: "p50" }, { ...PANE, pane: "p60" }, TERM(3)];
    w.views = [P];
    await busy(w, draws(w, []), 300, { rg: true });
    const { V: Q } = await dockRift(w, "p60", "tok2", [P], ["p50", "p60"]);
    w.views = [P, Q];
    if (how === "qt" || how === "qt2") {
      if (how === "qt") await dropOnP(w, P, draws({ root: P }, [Q]), T3, "&3 sleep 10");
      else await dropOnP(w, Q, draws({ root: Q }, [P]), T3, "&3 sleep 10");
      const tr0 = w.h.shared.get("comet.track") ?? null;
      assert(tr0?.terminal === T3 && P.monitor.tracked()?.terminal === T3 && Q.monitor.tracked()?.terminal === T3, `(38${how}: T3 let go on ${how === "qt" ? "P" : "Q"}: P and Q track it: ${JSON.stringify(tr0)})`);
      S.run("pane.close", { pane: "p60" });
      await tick(10); await tick(300); await tick(700);
      assert(H().dead.has(Q) && !H().dead.has(P), `(38${how}: Herdr closed Q, P lives on)`);
      w.views = [P];
      const order = draws({ root: P }, []), bad = [];
      let n = 0, nBad = 0;
      for (let t = 0; t < 1500; t += 50) {
        if (t % 250 === 0) { w.seq = (w.seq ?? 0) + 1; w.core.push(scene(w.seq, H().clock, { rg: true })); }
        await order(t ? 50 : 0);
        const mm = P.monitor, chip = byIdIn(P, "top-track"), x = byIdIn(P, "top-track-x");
        if (mm.space?.id !== RIFT) continue;
        n++;
        const wrong = mm.tracked()?.terminal !== T3 || !chip || !x;
        if (wrong) nBad++;
        if (wrong && bad.length < 3) bad.push(`P at ${t} ms: tracking ${mm.tracked()?.terminal ?? "nothing"}, ${chip ? `chip "${text(chip).slice(0, 30)}"${x ? "" : " without its ✕"}` : "no tracking chip"}`);
      }
      const trNow = w.h.shared.get("comet.track") ?? null;
      assert(n >= 25 && !bad.length && trNow?.terminal === T3 && Number(trNow.at) === Number(tr0.at), `38${how}: P and Q docked on rift, no layout view, T3 let go on ${how === "qt" ? "P" : "Q"}, Herdr closed Q: P, a live view of rift with that track, draws its tracking chip and its ✕ in every frame, and comet.track keeps T3 with its stamp (${bad.length ? `${nBad} of ${n} frames wrong: ${bad.join("; ")}` : n < 25 ? `only ${n} frames on rift` : JSON.stringify({ frames: n, track: trNow })})`);
      noErrors(w);
      ranOne.push(how);
      continue;
    }
    await searchIn(w, P, draws({ root: P }, [Q]), "sleep");
    if (how === "tct") await dropOnP(w, P, draws({ root: P }, [Q]), T3, "&3 sleep 10");
    assert(P.monitor.filters.good === "sleep" && w.h.shared.get(`comet.place.${RIFT}`)?.find === "sleep" && Q.monitor.space?.id === RIFT && (how !== "tct" || w.h.shared.get("comet.track")?.terminal === T3), `(38${how}: P and Q on rift, P's search "sleep" the place's${how === "tct" ? ", T3 tracked on P" : ""}: ${said(P.monitor)}; ${JSON.stringify(w.h.shared.get(`comet.place.${RIFT}`))}; ${JSON.stringify(w.h.shared.get("comet.track"))})`);
    w.core.calls.length = 0;
    await onePass([P, Q], [TERM(1), TERM(3)]);
    const listed = (w.h.shared.get("comet.open")?.spaces ?? []).map(s => s.id), closed = w.core.calls.some(c => c.join(" ") === `close --space ${RIFT}`);
    const R = dockNew(w, "p70", "tok3", RIFT, [TERM(1), { ...PANE, pane: "p70" }, TERM(3)]);
    w.views = [R];
    const nobody = { find: "", kinds: null, count: null, sel: null };
    const { n, nBad, bad } = await winFrames(w, draws({ root: R }, []), [R], nobody, () => "R");
    const pl = w.h.shared.get(`comet.place.${RIFT}`) ?? null, trNow = w.h.shared.get("comet.track") ?? null;
    assert(n >= 25 && !bad.length && !narrowsIn(pl).length && trNow === null && closed === !marked && listed.includes(RIFT) === marked, `38${how}: P and Q docked on rift, no layout view, P's search "sleep"${how === "tct" ? " and T3 tracked on P, rift not marked" : ", rift marked"}, both ended in one pass: ${marked ? "comet-core still records rift (the mark shows it; a guard)" : "comet-core asked to stop recording rift (comet.open no longer lists it)"}, and a pane R docked on rift next starts plain from its first frame (no search drawn, no chip on, no pick, every comet, no tracking chip); comet.track none; rift's place keeps no narrowing (${bad.length ? `${nBad} of ${n} frames wrong: ${bad.join("; ")}` : n < 25 ? `only ${n} frames on rift` : JSON.stringify({ frames: n, place: pl, track: trNow, closed, listed })})`);
    noErrors(w);
    ranOne.push(how);
  }
  if (ranOne.length) pass(`38${ranOne.join(", ")}: two comet panes on one space ended in one pass: the last of them lets the space go as one pane would (its narrowing, its track, Init's terminals, comet-core's record), so the next view starts plain and the layout back draws his kept narrowing; Herdr closing one of two panes keeps the track the other shows; a pane a copy restarted in counts again from that copy's start: another pane's end about 200 ms or 1.5 s on keeps the track, the place and Init's terminals the new copy shows`);
  for (const how of skip38) skip(`38${how} needs RAM_DIR (a RAM archive) for RAM's ${["rc", "rq", "xr", "w1", "y3", "y5", "y6", "y7", "w2c", "w2d", "w4", "d1", "d2", "d3", "de", "w2x", "w2h", "w2g"].includes(how) ? "moves and Clear" : "Stop tracking in comet"}: not run`);
}

// ---- 39. ((FIX-2Cr, item 5; the lead's call, Dec 17 2026, told to him as ours) a space Herdr closes ends its tracks -------------
// (The layout kept on rift through ← RAM kept its record of the track, so a pane's end there spared it, and with no pane nothing
// forgot it when Herdr closed the space: the layout back drew "tracking &3 sleep 10" beside "The marked space isn't one of
// Herdr's spaces any more" (the review's probe B4). The layout on rift tracking T3 (RAM's button), ← RAM; (a) P docked on rift,
// Herdr closes P, then the space rift; (b) Herdr closes rift, no pane; the layout back judged from its first frame: the gone
// state, no tracking chip, and comet.track forgotten. (c) P docked in another space's tab (solo), showing Init, living on: Herdr
// closes rift while he's on RAM, and comet.track goes at once (P's watch), so RAM's icons don't name a closed space's terminal
// either. Each fails on ececf260.)
if (on(39)) {
  const tick = async ms => { await S.settle(); await S.advance(ms); await S.settle(); };
  const SOLO = { id: "sp-solo", index: 2, name: "solo", named: false, folder: "/x/solo", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tbS", index: 1, name: "1", active: true }] };
  for (const how of (process.env.TRACK2C_39 ?? "a,b,c").split(",")) {
    const { w, m } = await open("layout", { scene: { rg: true }, ...(how === "c" ? { spaces: [riftSpace(), SOLO] } : {}) });
    const all = draws(w, []);
    await busy(w, all, 300, { rg: true });
    await dropOnButton(all);
    await busy(w, all, 300, { rg: true });
    assert(m.tracked()?.terminal === T3 && byIdIn(w.root, "top-track"), `(39${how}: the layout on rift tracks T3, its chip drawn)`);
    await w.click("top-back");
    await S.closeCopy(w.root);
    await tick(200);
    let P = null;
    if (how !== "b") {
      // (P docked as RAM docks it: in rift's tab, showing rift (a); in solo's tab, showing Init (c).)
      H().panes = [TERM(1), how === "c" ? { ...PANE, tab: "tbS" } : PANE, TERM(3)];
      S.setShared("comet.panes", { tok1: { pane: "p50", beside: "p1", point: how === "a" ? RIFT : "mac", at: Date.now() } });
      // ((MERGE-2M2m; FIX-2Co's stub) (c) P's copy as Herdr runs one: started as he looked at solo's tab once, rift shown again
      // (stub.mjs openSeen; Herdr starts a pane's copy only as its tab is shown).)
      P = how === "c" ? S.openSeen(w.mod.main.default, { dock: "tok1" }, "p50") : S.open(w.mod.main.default, { dock: "tok1" }, "p50");
      w.views = [P];
      const allP = draws({ root: P }, []);
      await allP(10); await allP(10);
      await busy(w, allP, 300, { rg: true });
      if (how === "a") { S.run("pane.close", { pane: "p50" }); await tick(10); }
    }
    // (Herdr closes the space rift, its panes with it ((c) solo the active space then: P's tab shown).)
    H().spaces = (H().spaces ?? []).filter(x => x.id !== RIFT).map(x => how === "c" ? { ...x, active: true } : x);
    H().panes = how === "c" ? [{ ...PANE, tab: "tbS" }] : [];
    await tick(10);
    if (how === "c") {
      // (Herdr draws a copy's root again when the spaces it read change: dock2c3's spacesNow.)
      H().dirty.add(P);
      const allP = draws({ root: P }, []);
      await allP(10); await allP(10); await allP(100);
      assert(!H().dead.has(P) && P.monitor.space?.id === "mac" && !w.h.shared.get("comet.track"), `39c: Herdr closed rift while he's on RAM, P (in solo's tab, showing Init) living on: comet.track forgotten at once (${JSON.stringify(w.h.shared.get("comet.track"))})`);
    }
    await tick(300); await tick(700);
    const v = S.open(w.mod.main.default, {});
    w.views = P && !H().dead.has(P) ? [v, P] : [v];
    const allv = draws({ root: v }, P && !H().dead.has(P) ? [P] : []);
    const bad = [];
    let n = 0;
    for (let t = 0; t < 600; t += 50) {
      await allv(t ? 50 : 0);
      n++;
      const mm = v.monitor, chip = byIdIn(v, "top-track"), hint = text(byIdIn(v, "hint-text"));
      if ((mm.state !== "gone" || chip || mm.tracked() || !/isn't one of Herdr's spaces any more/.test(hint) || (t >= 100 && w.h.shared.get("comet.track"))) && bad.length < 3)
        bad.push(`at ${t} ms: state ${mm.state}, chip ${chip ? `"${text(chip).slice(0, 30)}"` : "-"}, hint "${hint.slice(0, 60)}", comet.track ${JSON.stringify(w.h.shared.get("comet.track"))}`);
    }
    assert(n >= 10 && !bad.length, `39${how}: ${{ a: "P docked on rift, Herdr closes P, then rift", b: "Herdr closes rift, no pane", c: "P in solo's tab living on, Herdr closes rift" }[how]}: the layout back shows the gone state from its first frame with no tracking chip, and comet.track is forgotten (${bad.join("; ") || "ok"})`);
    noErrors(w);
  }
  pass("39: a space Herdr closes ends its tracks: the layout kept on it through ← RAM comes back to the gone state with no tracking chip (a pane on it closed first, or none), and a copy living elsewhere forgets the track at once");
}

// ---- 40. ((FIX-2Cr, item 6; the lead's call) a quit forgets comet.layout -------------------------------------------------------
// (freshForget forgot the mark, the track, the panes' picks and every narrowing, but not comet.layout, the layout's view of the
// marked space kept through its switch: its narrows (his last search, chip, pick) stayed in Herdr's saved values after a quit
// (nothing drawn from it: the next mark's new stamp kept it from counting). The layout on rift tracking T3 and searching rg,
// ← RAM (its record kept with that narrowing), every copy ended (a quit); Herdr's next start: once the first comet copy of the
// new VM has started, comet.layout holds nothing, and the layout shows no space and no search. Fails on ececf260.)
// ((FIX-2Cx3, item 6) 40b: the same for comet.left, the living layout's kept track of a space it left (below).)
if (on(40)) {
  const { w, all, m } = await open("layout", { scene: { rg: true } });
  await busy(w, all, 300, { rg: true });
  await dropOnButton(all);
  S.call(w.root, "event", cx => { const F = m.filters; F.focus(cx); F.setText("rg", cx); F.typeKey({ key: "escape" }, cx); }); await all(); await all(10);
  await w.click("top-back");
  await S.closeCopy(w.root);
  const lv = w.h.shared.get("comet.layout");
  assert(lv?.space === RIFT && lv?.narrows?.find === "rg" && lv?.track?.terminal === T3, `(40: ← RAM: comet.layout keeps the layout's view with its search: ${JSON.stringify(lv)})`);
  const kept = Object.fromEntries(["comet.mark", "comet.track", "comet.layout", "comet.open", `comet.place.${RIFT}`].map(k => [k, w.h.shared.get(k) ?? null]));
  const later = H().clock + 60_000;
  const w2 = await world({ fresh: true, clock: later, pics: [scene(1, later, { rg: true })], size: [1800, 1100], claim: false, opened: [RIFT], panes: [TERM(1), TERM(3)], focused: FOCUS, shared: kept });
  const all2 = draws(w2, []);
  await all2(10); await all2(10); await all2(50);
  const L2 = w2.monitor();
  assert((w2.h.shared.get("comet.layout") ?? null) === null && !L2.space && L2.filters.good === "", `40: a quit, then Herdr's next start: comet.layout no longer keeps the layout's view or its search (ececf260: ${JSON.stringify(w2.h.shared.get("comet.layout") ?? null)}), the layout shows no space and no search`);
  noErrors(w2);
  pass("40: a quit forgets comet.layout: after Herdr's next start, Herdr's saved values hold nothing of the layout's view kept through its last switch (its search, its track)");
  // ((FIX-2Cx3, item 6; REV-FIX-2Cx's Nit 6, its probe 92) And comet.left (nav.js freshForget's line for it, which no check judged):
  // the living layout on rift tracking T3, nothing else narrowing it, follows RAM's move to Init (comet.left keeps T3's track for
  // rift); a quit with Herdr's values as the living copy left them (its end at the quit never ran: Herdr killed, say); Herdr's next
  // start; RAM marks Init (the layout follows) and then rift: the layout on rift tracks nothing in any frame. With freshForget's
  // comet.left line taken out it tracked "&3 sleep 10" from before the quit in every frame.)
  {
    const { w, all, m } = await open("layout", { scene: { rg: true } });
    await busy(w, all, 300, { rg: true });
    await dropOnButton(all);
    await busy(w, all, 300, { rg: true });
    S.setShared("comet.mark", { space: "mac", at: Date.now() }); S.setShared("comet.track", null);
    await all(); await all(10); await all(300);
    assert(m.space?.id === "mac" && w.h.shared.get("comet.left")?.spaces?.[RIFT]?.track?.terminal === T3, `(40b: the living layout followed RAM's move to Init, comet.left keeping T3's track for rift: ${JSON.stringify(w.h.shared.get("comet.left"))})`);
    const kept = Object.fromEntries(["comet.mark", "comet.track", "comet.layout", "comet.open", "comet.left", "comet.mac", `comet.place.${RIFT}`].map(k => [k, w.h.shared.get(k) ?? null]));
    const later = H().clock + 60_000;
    const w2 = await world({ fresh: true, clock: later, pics: [scene(1, later, { rg: true })], size: [1800, 1100], claim: false, opened: [RIFT], panes: [TERM(1), TERM(3)], focused: FOCUS, shared: kept });
    const all2 = draws(w2, []);
    await all2(10); await all2(10); await all2(50);
    const L2 = w2.monitor();
    assert(!L2.space && (w2.h.shared.get("comet.left") ?? null) === null, `(40b: Herdr's next start: the layout shows no space, comet.left holds nothing: ${JSON.stringify(w2.h.shared.get("comet.left") ?? null)})`);
    S.setShared("comet.mark", { space: "mac", at: Date.now() });
    await all2(); await all2(10); await all2(300);
    S.setShared("comet.mark", { space: RIFT, at: Date.now() });
    const bad = [];
    let n = 0;
    for (let t = 0; t < 1000; t += 50) {
      if (t % 250 === 0) { w2.seq = (w2.seq ?? 1) + 1; w2.core.push(scene(w2.seq, H().clock, { rg: true })); }
      await all2(50);
      if (L2.space?.id !== RIFT) continue;
      n++;
      if ((L2.tracked() || byIdIn(w2.root, "top-track")) && bad.length < 3) bad.push(`at ${t} ms: tracking ${L2.tracked()?.terminal ?? "nothing"}${byIdIn(w2.root, "top-track") ? ` (chip "${text(byIdIn(w2.root, "top-track")).slice(0, 30)}")` : ""}`);
    }
    assert(n >= 15 && !bad.length && (w2.h.shared.get("comet.track") ?? null) === null, `40b: the living layout tracking T3 on rift followed RAM's move to Init, a quit (its end never ran), Herdr's next start, RAM marked Init and then rift: the layout on rift tracks nothing in ${n} frames, comet.track none (${bad.join("; ") || JSON.stringify(w2.h.shared.get("comet.track") ?? null)})`);
    noErrors(w2);
  }
  pass("40b: a quit forgets comet.left too: after Herdr's next start, the layout following RAM's marks back to a space it had left tracks nothing it tracked before the quit");
}

// (MERGE-SU, Dec 19 2026: sections 38, 39 and 40 are in this file twice. The three above are FIX-2Cx's and FIX-2Cr's (the
// mark's moves, a closed space, a quit); the ones from here on are FIX-2Cs's and FIX-2Cw's, numbered 38 to 48f on their own
// branch. Both keep their numbers, since the planted-bug lists and the parts' reports name scenes by them: tell them apart
// by the part each heading names.)
// ---- 38. ((FIX-2Cs, items 1 and 2; REV-FIX-2Cp's Mediums and its first-seen Low, probes 201, 202 and 204; the lead's rule, Dec
// 17: an effect is never drawn before its cause, no cause's effect waits longer than it must, and every count and list agrees
// with what's drawn) each process's touch of a file counted and listed from its own part ----------------------------------------
// (A file changed while its row's light waits was counted and listed whole at one light: a file folded in a folder at its last
// toucher's part, so an older toucher's touch of it in the same picture went with the newest's, 200 ms before its own part, and
// a file whose own touch had lit waited for that process's next batch of other files (his reel: 32 frames of 160 pictures, up to
// 1 s); and every file at the light first seen for it, so a newer toucher's touch in the next picture went at the first.) Now
// each process's kinds of a file are counted and listed from its own part of the file's row (lens.js litEntry, flow.js
// partsOf), the rest as they were. In src/big/ (40 of ssh's reads and 5 of its new files, folded) unless said:
// (a, r) in one picture rg, its cable just born, makes (a) or reads (r) q9.rs and ssh writes it 18 ms later (the folder's
//     ripple ssh's, rg's touch on it till rg's cable lands): ✏ and the files Inspector's write from ssh's part, ✚ (👁) and rg's
//     kind no sooner than rg's cable is drawn landed, and by the frame after; fails on ececf260 (✚ 1 at +426, rg's cable at 0.7);
// (g, b) ssh writes f05.rs, and 100 ms later ssh writes q6.rs and rg reads it (rg's cable grown, or just born): ✏ and the
//     list's write with ssh's part (its first ripple's), 👁 and the list's read no sooner than rg's part; fails on ececf260 (✏
//     at rg's part, 100 or 700 ms late);
// (c, n) ssh writes q7.rs, and in the next picture rg (grown, or just born) reads it: 👁 and the list's read no sooner than
//     rg's part (the first-seen cap let it go at ssh's); fails on ececf260;
// (d, e) on a file row, src/q5.rs, the same (rg grown, or just born): 👁 counts rg's read and the files Inspector lists it
//     exactly while the row draws rg's eye; fails on ececf260 (listed 100 or 700 ms before the eye);
// (w) a guard: ssh reads q4.rs and writes it, and goes on writing it in every picture, while rg's read of it (rg's cable just
//     born) waits: ✏ and the list's write at every frame from ssh's first part (each new write's part to come, the one lit
//     before stays counted, its read beside it);
// (p) ssh (grown) reads x9.rs, a touch its who rows have and its places don't, and in the same picture its places read three
//     other files of src/big/ 40 ms later (the folder's ripple standing for those): 👁 counts x9.rs and the list shows it
//     from the take's frame on (no part stands for it); fails on ececf260 (held for that ripple, its last toucher's next part).
if (on(38)) {
  const { ownAt, alsoAt } = await import(modFile("flow"));
  const BIG = Array.from({ length: 40 }, (_, i) => `src/big/f${String(i).padStart(2, "0")}.rs`), MADE = Array.from({ length: 5 }, (_, i) => `src/big/n${i}.rs`);
  const iconsOf = (v, m, p) => { const k = m.L?.rowOf?.get(p), n = k === undefined ? null : S.tree(v).all.find(x => S.idOf(x) === `row:${k}`); if (!n) return [];
    return [...new Set(SP.walk(n).map(x => { const s0 = x.ops?.find(o => o[0] === "src")?.[1]; const ic = s0 ? String(s0).split("/").pop().replace(".svg", "") : null; return ["eye", "pencil", "plus"].includes(ic) ? `${ic}:${String(x.ops?.find(o => o[0] === "text_color")?.[1] ?? "").slice(0, 7)}` : null; }).filter(Boolean))]; };
  const cn = (cols, s) => { let o = String(s); for (const [c, n] of Object.entries(cols)) if (c && c.length >= 4) o = o.split(c).join(n); return o; };
  for (const v of ["a", "r", "g", "b", "c", "n", "d", "e", "w", "p"]) {
    if (!part(v)) continue;
    const fileRow = v === "d" || v === "e", grown = v === "g" || v === "c" || v === "d";
    const { w, all, m, take, frames } = await SP.open(grown ? [SSH, RG] : [SSH]);
    let run = grown ? [SSH, RG] : [SSH];
    const beat = () => take([[SSH, "src/t1.rs", "write", -50], ...(run.includes(RG) ? [[RG, "src/t3.rs", "read", -40]] : [])], run);
    take([[SSH, "src/t1.rs", "write", -50], ...(run.includes(RG) ? [[RG, "src/t3.rs", "read", -40]] : []), ...(fileRow ? [] : [...BIG.map((p, i) => [SSH, p, "read", -60 + i % 5]), ...MADE.map(p => [SSH, p, "new", -55])])]); await all(50); await frames(950); beat(); await all(50);
    for (let t = 0; t < 1000; t += 50) { if (t % 250 === 0) beat(); await all(50); }
    const Q = { a: "src/big/q9.rs", r: "src/big/q8.rs", g: "src/big/q6.rs", b: "src/big/q6.rs", c: "src/big/q7.rs", n: "src/big/q7.rs", d: "src/q5.rs", e: "src/q5.rs", w: "src/big/q4.rs", p: "src/big/x9.rs" }[v];
    if (!fileRow) { const k = m.L.rowOf.get(BIG[1]), fold = k === undefined ? null : m.L.row.get(k); assert(fold && fold.kind !== "file", `(38${v}: src/big/ folded)`); }
    const base = counts(w.root), X = H().clock, F = m.flow;
    let rgPart = null, sshPart = null;
    const partsNow = () => { const k = m.L.rowOf.get(Q) ?? m.L.rowOf.get(BIG[1]), rr = F.ripples.find(r => r.key === k && !r.mid); return { k, rr }; };
    if (v === "a" || v === "r") {
      take([[RG, Q, v === "a" ? "new" : "read", -48], [SSH, Q, "write", -30]], run = [SSH, RG]); await all(10);
      const { rr } = partsNow(), ra = rr?.also?.find(a => a.id === RG);
      assert(rr?.by === SSH && ra && !F.byId.get(RG)?.grown, `(38${v}: src/big/'s ripple ssh's, rg's touch on it, rg's cable just born)`);
      sshPart = ownAt(rr); rgPart = alsoAt(rr, ra);
    } else if (v === "g" || v === "b") {
      take([[SSH, "src/big/f05.rs", "write", -30]], run); await all(50); await all(50);
      const r1 = partsNow().rr; sshPart = r1 ? ownAt(r1) : null;
      take([[SSH, Q, "write", -20], [RG, Q, "read", -10]], run = [SSH, RG]); await all(10);
      const { rr } = partsNow(); rgPart = rr ? ownAt(rr) : null;
      assert(rr?.by === RG && rr.also?.some(a => a.id === SSH && alsoAt(rr, a) === sshPart) && rgPart > sshPart, `(38${v}: the folder's ripple rg's, ssh's first part carried)`);
    } else if (v === "c" || v === "n" || v === "d" || v === "e") {
      take([[SSH, Q, "write", -30]], run); await all(50); await all(50);
      const r1 = partsNow().rr; sshPart = r1 ? ownAt(r1) : null;
      take([[RG, Q, "read", -10]], run = [SSH, RG]); await all(10);
      const { rr } = partsNow(); rgPart = rr ? ownAt(rr) : null;
      assert(rr?.by === RG && rr.also?.some(a => a.id === SSH) && rgPart > sshPart && (v === "c" || v === "d" ? F.byId.get(RG)?.grown : !F.byId.get(RG)?.grown), `(38${v}: ${Q}'s ripple rg's, ssh's part carried at +${Math.round(sshPart - X)}, rg's at +${Math.round(rgPart - X)})`);
    } else if (v === "w") {
      // (ssh reads it too, so its who row has both kinds, each at its time.)
      take([[RG, Q, "read", -48], [SSH, Q, "read", -40], [SSH, Q, "write", -30]], run = [SSH, RG]); await all(10);
      const { rr } = partsNow(); sshPart = rr ? ownAt(rr) : null; rgPart = rr ? alsoAt(rr, rr.also?.find(a => a.id === RG) ?? {}) : null;
    } else if (v === "p") {
      // (x9.rs in ssh's who rows and files, not its places; its places read f10..f12 40 ms later.)
      take([[SSH, Q, "read", -60], ...[10, 11, 12].map(i => [SSH, `src/big/f${i}.rs`, "read", -20])], run, p => { const pr = p.procs.find(x => x.id === SSH); pr.places = pr.places.filter(x => x[0] !== Q); });
      await all(10);
      const { rr } = partsNow();
      assert(rr?.by === SSH && ownAt(rr) > F.now && rr.t0 > X - 60, `(38p: src/big/'s ripple ssh's, standing for the later reads alone: t0 +${rr ? Math.round(rr.t0 - X) : "-"})`);
      sshPart = ownAt(rr);
    }
    await w.frame();
    const rgC = String(F.byId.get(RG)?.color ?? "").slice(0, 7), sshC = String(F.byId.get(SSH)?.color).slice(0, 7), cols = { [rgC]: "rg", [sshC]: "ssh" }, seen = [];
    const snap = () => { const c = counts(w.root); seen.push({ rel: Math.round(F.now - X), now: F.now, read: c.read - base.read, write: c.write - base.write, new: c.new - base.new, fl: cn(cols, filesLook(w.root, Q)), ic: cn(cols, iconsOf(w.root, m, Q).join("+")), grown: Boolean(F.byId.get(RG)?.grown) }); };
    snap();
    for (let t = 0; t < 1500; t += 50) {
      if (v === "w" && t % 250 === 0 && t > 0) take([[SSH, "src/t1.rs", "write", -50], [SSH, Q, "write", -30]], run);
      else if (t % 250 === 0 && t > 0) beat();
      await all(50); snap();
    }
    const say = a => a.slice(0, 14).map(x => `${x.rel}:${x.grown ? "" : "(g)"}👁${x.read}✏${x.write}✚${x.new} ${x.fl}${fileRow ? ` [${x.ic}]` : ""}`).join(", ");
    const G = seen.find(x => x.grown), at = (x, t) => x.now >= t;
    if (v === "a" || v === "r") {
      const k = v === "a" ? "new" : "read", kk = `${k}:rg`, first = seen.find(x => x[k] > 0), listed = seen.find(x => x.fl.includes(kk)), pen = seen.find(x => x.write > 0), lw = seen.find(x => x.fl.includes("write:ssh"));
      assert(first && listed && G && pen && lw && !seen.some(x => (x[k] > 0 || x.fl.includes(kk)) && (!x.grown || !at(x, rgPart))) && first.rel <= G.rel + 60 && listed.rel <= G.rel + 60,
        `38${v}: rg's ${k} of ${Q}, riding on ssh's ripple, counted and listed no sooner than rg's cable is drawn landed (+${G?.rel} ms), and by the frame after (ececf260: ${say(seen)})`);
      assert(pen.rel <= Math.round(sshPart - X) + 60 && lw.rel === pen.rel && pen.rel < G.rel && seen.filter(x => x.rel >= pen.rel).every(x => x.write > 0 && x.fl.includes("write:ssh")), `38${v}: ssh's write of it counted and listed from ssh's part (+${pen?.rel} ms), before rg's cable lands, then on (${say(seen)})`);
    } else if (v === "w") {
      const pen = seen.find(x => x.write > 0);
      assert(pen && pen.rel <= Math.round(sshPart - X) + 60 && seen.filter(x => x.rel >= pen.rel).every(x => x.write > 0 && x.fl.includes("write:ssh") && x.read > 0),
        `38w: ssh reading q4.rs and writing it in every picture while rg's read of it waits for rg's cable: ✏ and the list's write at every frame from ssh's first part (+${pen?.rel} ms), the write lit before kept while the next one's part comes, 👁 with ssh's read beside it (${say(seen)})`);
    } else if (v === "p") {
      const eye = seen.find(x => x.read > 0), lst = seen.find(x => x.fl.includes("read:ssh"));
      assert(eye && lst && eye.rel <= 20 && lst.rel <= 20 && seen.every(x => x.read > 0 && x.fl.includes("read:ssh")), `38p: x9.rs, read with no place of its own, counted and listed from the take's frame on, not held for ssh's later batch's part (+${Math.round(sshPart - X)} ms) (ececf260: ${say(seen)})`);
    } else {
      // (g, b, c, n, d, e)
      const eye = seen.find(x => x.read > 0), lr = seen.find(x => x.fl.includes("read:rg")), pen = seen.find(x => x.write > 0), lw = seen.find(x => x.fl.includes("write:ssh"));
      assert(eye && lr && !seen.some(x => (x.read > 0 || x.fl.includes("read:rg")) && !at(x, rgPart)) && eye.rel <= Math.round(rgPart - X) + 60 && lr.rel <= Math.round(rgPart - X) + 60,
        `38${v}: rg's read of ${Q} (rg ${v === "b" || v === "n" || v === "e" ? "just born" : "grown"}) counted and listed no sooner than rg's own part (+${Math.round(rgPart - X)} ms), and by the frame after (ececf260: ${say(seen)})`);
      if (v === "g" || v === "b") assert(pen && lw && pen.rel <= Math.round(sshPart - X) + 60 && lw.rel === pen.rel && pen.rel < Math.round(rgPart - X), `38${v}: ssh's write of ${Q} counted and listed with ssh's part (+${Math.round(sshPart - X)} ms), not held for rg's (+${Math.round(rgPart - X)}) (ececf260: ${say(seen)})`);
      if (fileRow) { const off = seen.filter(x => (x.read > 0) !== x.ic.includes("eye:rg") || x.fl.includes("read:rg") !== x.ic.includes("eye:rg")); assert(!off.length, `38${v}: on a file row, 👁 counts rg's read and the files Inspector lists it exactly while the row draws rg's eye (ececf260: ${say(off)})`); }
    }
    noErrors(w);
  }
  pass("38: each process's touch of a file counted and listed from its own part of the file's row (lens.js litEntry, flow.js partsOf): an older toucher's touch riding on the newest's ripple from its own part, a file whose own touch lit not held for a later batch, a newer toucher's touch in the next picture not let go at the part first seen, a file row's read with its eye; the touches lit before kept");
}

// ---- 39. ((FIX-2Cs, item 3; REV-FIX-2Cp's Low, his reel's frames 21-22 and 165-166) a touch a picture ahead of its place --------
// (rg, its cable just born, reads W: the picture's entry has the read in its who rows and rg's files, rg's places only in the
// next picture (as the engine sent tail's read of his capture log). The flow made no ripple and held no light for it, so the
// tree drew the row lit at once, 👁 and the files Inspector with it, 626 ms before rg's cable landed.) (f) W a file row, src/w.rs;
// (o) W folded in src/big/; (n) W src/w.rs, placed never: the row (a file row's eye, or the folder in rg's look) drawn lit, 👁
// counting it and the list listing it no sooner than rg's cable is drawn landed; placed in the next picture (f, o), no sooner
// than the ripple that place makes from the landing arrives (not at the landing: flow.js AHEAD), and by the frame after; never
// placed (n), by the frame after the landing. Each fails on ececf260 (lit at +0).
if (on(39)) {
  const BIG = Array.from({ length: 40 }, (_, i) => `src/big/f${String(i).padStart(2, "0")}.rs`);
  for (const v of ["f", "o", "n"]) {
    if (!part(v)) continue;
    const W = v === "o" ? "src/big/q3.rs" : "src/w.rs";
    const { w, all, m, take, frames } = await SP.open([SSH]);
    take([[SSH, "src/t1.rs", "write", -50], ...(v === "o" ? BIG.map((p, i) => [SSH, p, "read", -60 + i % 5]) : [])]); await all(50); await frames(950);
    take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950);
    const base = counts(w.root), X = H().clock, F = m.flow;
    take([[RG, W, "read", -48]], [SSH, RG], p => { const pr = p.procs.find(x => x.id === RG); pr.places = pr.places.filter(x => x[0] !== W); });
    await all(10);
    assert(!F.byId.get(RG)?.grown && !F.ripples.some(r => r.by === RG), `(39${v}: rg's cable just born, no ripple of its read)`);
    const rgC = String(F.byId.get(RG)?.color).slice(0, 7), seen = [];
    let arrive = null;
    const snap = () => { const c = counts(w.root), L = SP.look(w.root, m, W); seen.push({ rel: Math.round(F.now - X), now: F.now, read: c.read - base.read, lit: Boolean(L) && (String(L.frame).startsWith(rgC) || L.icons.includes("eye") && v !== "o"), listed: idsIn(w.root).includes(`files-row:${W}`), grown: Boolean(F.byId.get(RG)?.grown) }); };
    await w.frame(); snap();
    for (let t = 0; t < 1500; t += 50) {
      if (t === 250 && v !== "n") { take([[SSH, "src/t1.rs", "write", -50]], [SSH, RG], p => { const pr = p.procs.find(x => x.id === RG); pr.places.push([W, "read", X - 48]); }); await all(10); const k = m.L.rowOf.get(W) ?? m.L.rowOf.get(BIG[1]), rr = F.ripples.find(r => r.key === k && r.by === RG && !r.mid); arrive = rr ? rr.start + 400 : null; }
      else if (t % 250 === 0 && t > 0) take([[SSH, "src/t1.rs", "write", -50]], [SSH, RG]);
      await all(50); snap();
    }
    const G = seen.find(x => x.grown), on1 = seen.find(x => x.lit && x.read > 0 && x.listed), due = v === "n" ? G?.now : arrive;
    const say = a => a.slice(0, 16).map(x => `${x.rel}:${x.grown ? "" : "(g)"}${x.lit ? "lit" : "-"} 👁${x.read}${x.listed ? " L" : ""}`).join(", ");
    assert(G && due != null && on1, `(39${v}: rg's cable landed, ${v === "n" ? "" : "its place's ripple made, "}the row lit, counted and listed in the end: ${say(seen)})`);
    assert(!seen.some(x => (x.lit || x.read > 0 || x.listed) && (!x.grown || x.now < due)) && on1.rel <= Math.round(due - X) + 60 && seen.filter(x => x.rel >= on1.rel).every(x => x.lit && x.read > 0 && x.listed),
      `39${v}: rg's read a picture ahead of its place: drawn lit, counted and listed no sooner than rg's cable is drawn landed (+${G?.rel} ms)${v === "n" ? "" : ` and its place's ripple arrives (+${Math.round(arrive - X)})`}, by the frame after, then on (ececf260: ${say(seen)})`);
    noErrors(w);
  }
  pass("39: a touch the picture's entry has a picture before its process's places, its cable still growing: its row drawn lit, counted and listed no sooner than its cable lands, its place's ripple arriving from the landing when one comes");
}

// ---- 40. ((FIX-2Cs, item 4; REV-FIX-2Cm's point 6, probe 101; the lead's rule, Dec 17, put to him with "yes" suggested: each
// part of a row lives its own Row life from its own light, the row as long as its longest part, and every count follows the
// parts as drawn) each part of a row its own Row life -------------------------------------------------------------------------
// (A row kept one Row life, from its newest touch's light, and the flow kept that touch's light alone: an older touch's part
// (its kind's icon, its process's colour) was drawn for the row's life while 👁 counted it from its own time, so the eye stayed
// drawn and listed 350 ms to 3.8 s past 👁's count, and a touch that lit later than the newest (rg's read riding ssh's ripple
// till rg's cable landed) lost up to 600 ms of its life: at Row life 0.5 s 👁 never counted it.) (r) the lead's example: ssh
// reads src/plain.rs, and 3 s later writes it, Row life 10 s: at every frame the eye drawn exactly while 👁 counts the read
// and the files Inspector lists it, the pencil exactly while ✏ counts the write and the list has it; the eye gone 10 s after
// the read's light (by the frame after), the pencil on; fails on ececf260 (the eye drawn 3.3 s past 👁's count). (n) 26n's scene
// (rg, its cable just born, reads it riding ssh's ripple, ssh writes it 18 ms later) at Row life 0.5 s and 1 s: the pencil its
// full Row life from ssh's light, the eye its full Row life from rg's light (the row lit till then, in rg's look once the
// pencil has gone), 👁, ✏ and the list with them at every frame; fails on ececf260 (0.5 s: 👁 never counts rg's read). (f) Row
// life raised (1 s to 2 s by the stepper) 500 ms after the write, the read's touch before the raise's floor (the raise less
// 1 s) but its light after it: ((FIX-2Cw, item 2; the lead's call, Dec 17, from Settings' words "a row stays N after it
// lights": the floor by the light, a rule change, the lead's) its eye stays at the raise and lives its new Row life, 2 s, from its
// light, as the pencil does from the write's (before FIX-2Cw: the floor by the touch's own time, the eye gone at the raise,
// which this part asserted); fails on 94de29d4 (the eye gone at the raise). (g) The raise 900 ms after the write, the read's
// Row life over by then: its eye never back; the pencil its new Row life from its light (a guard). (l) Row life 2 s lowered to
// 1 s a second after the write: the eye, lit more than 1 s before, gone at the press (by the frame after), the pencil on till
// 1 s after its light (a guard).
if (on(40)) {
  const P = "src/plain.rs";
  const look = (v, m) => { const k = m.L?.rowOf?.get(P), n = k === undefined ? null : S.tree(v).all.find(x => S.idOf(x) === `row:${k}`); if (!n) return null;
    const all = SP.walk(n), fr = String(all.map(x => x.ops?.find(o => o[0] === "border_color")?.[1]).find(Boolean) ?? "").slice(0, 7);
    const ic = [...new Set(all.map(x => { const s0 = x.ops?.find(o => o[0] === "src")?.[1]; const i = s0 ? String(s0).split("/").pop().replace(".svg", "") : null; return ["eye", "pencil", "plus"].includes(i) ? `${i}:${String(x.ops?.find(o => o[0] === "text_color")?.[1] ?? "").slice(0, 7)}` : null; }).filter(Boolean))];
    return { fr, eye: ic.some(x => x.startsWith("eye:")), pen: ic.some(x => x.startsWith("pencil:")), ic }; };
  for (const v of ["r", "n0.5", "n1", "f", "g", "l"]) {
    if (!part(v)) continue;
    const ch = v === "f" || v === "g" || v === "l", life = v === "r" ? 10 : v === "l" ? 2 : ch ? 1 : Number(v.slice(1));
    const { w, all, m, take, frames } = await SP.open([SSH], { "comet.rowlife": life });
    // ((r) Nothing touched before but src/plain.rs, so 👁 and ✏ count its kinds alone; (n) ssh's cable grown with src/t1.rs,
    // its write long dead at Row life 1 s.)
    if (v === "r" || ch) { take(); await all(50); await frames(950); } else { take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950); take(); await all(50); await frames(1950); }
    const F = m.flow, X = H().clock, base = counts(w.root), seen = [];
    // (Each frame by the harness's clock: the flow's stands still while nothing of it moves.)
    const snap = () => { const L = look(w.root, m), c = counts(w.root), fl = filesLook(w.root, P), now = H().clock; seen.push({ rel: Math.round(now - X), now, L, read: c.read - base.read, write: c.write - base.write, fr: fl.includes("read:"), fw: fl.includes("write:") }); };
    if (v === "r" || ch) { take([[SSH, P, "read", -30]]); await all(10); await w.frame(); snap(); for (let t = 0; t < (ch ? 1200 : 3000); t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); snap(); } take([[SSH, P, "write", -30]]); await all(10); }
    else { take([[RG, P, "read", -48], [SSH, P, "write", -30]], [SSH, RG]); await all(10); }
    await w.frame();
    const sshC = String(F.byId.get(SSH)?.color).slice(0, 7), rgC = String(F.byId.get(RG)?.color ?? "").slice(0, 7);
    snap();
    // ((f) The stepper twice, 500 ms after the write: its floor the raise less the Row life before it, 1 s.)
    let raise = null;
    // ((FIX-2Cw, item 2) (g) 900 ms after the write; (l) down twice, 2 s to 1 s, a second after it.)
    const at = { f: 500, g: 900, l: 1000 }[v];
    for (let t = 0; t < (ch ? 3500 : life * 1000 + 1500); t += 50) {
      if (ch && t === at) { for (let i = 0; i < 2; i++) S.call(w.root, "event", cx => m.rowLifeStep(v === "l" ? -1 : 1, cx)); raise = Math.round(H().clock - X); }
      if (t % 250 === 0 && t > 0) take(); await all(50); snap();
    }
    const cols = { [sshC]: "ssh", [rgC]: "rg" }, nm = c => cols[c] ?? c, say = a => a.slice(0, 10).map(x => `${x.rel}:${x.L ? `${nm(x.L.fr)}[${x.L.ic.map(i => i.replace(/#[0-9a-f]+/i, q => nm(q.slice(0, 7)))).join("+")}]` : "-"} 👁${x.read} ✏${x.write}${x.fr ? " files read" : ""}${x.fw ? " files write" : ""}`).join(", ");
    // (Against the counts before: (r) nothing else touched, (n) t1.rs's write long dead at Row life 1 s.)
    const off = seen.filter(x => (x.read > 0) !== Boolean(x.L?.eye) || (x.write > 0) !== Boolean(x.L?.pen) || x.fr !== Boolean(x.L?.eye) || x.fw !== Boolean(x.L?.pen));
    assert(!off.length, `40${v} Row life ${life} s: at every frame the eye drawn exactly while 👁 counts the read and the files Inspector lists it, the pencil exactly while ✏ counts the write and the list has it (ececf260: ${say(off)})`);
    const eyes = seen.filter(x => x.L?.eye), pens = seen.filter(x => x.L?.pen), lit = seen.filter(x => x.L && (x.L.eye || x.L.pen));
    if (v === "r") {
      // (The read's light, the write's: their ripples' arrivals, about 400 ms after each.)
      const e1 = eyes[0], eEnd = eyes.at(-1), p1 = pens[0], pEnd = pens.at(-1), rl = e1 ? e1.now : null, wl = p1 ? p1.now : null;
      assert(e1 && p1 && eEnd && pEnd && eEnd.rel < pEnd.rel - 2000 && eEnd.now - rl >= life * 1000 - 120 && eEnd.now - rl <= life * 1000 + 60 && pEnd.now - wl >= life * 1000 - 120,
        `40r: the eye gone 10 s after the read lit (drawn ${e1?.rel}..${eEnd?.rel}), the pencil on till 10 s after the write lit (${p1?.rel}..${pEnd?.rel}) (ececf260: the eye with the row: ${say(seen.filter(x => x.rel > 9800).slice(0, 10))})`);
    } else if (ch) {
      // ((FIX-2Cw, item 2) The floor by the light: (f) nothing alive by its light ends at the raise, (g) nothing dead comes back,
      // (l) a lowering ends exactly what lit longer ago than the new Row life.)
      const e1 = eyes[0], eEnd = eyes.at(-1), p1 = pens[0], pEnd = pens.at(-1), n = v === "l" ? 1 : 2, after = seen.filter(x => x.rel > raise + 60 && (x.L?.eye || x.fr || x.read > 0));
      assert(raise !== null && m.L?.rowlife === n && e1 && eEnd && p1 && pEnd && eyes.length === seen.filter(x => x.now >= e1.now && x.now <= eEnd.now).length, `(40${v}: Row life ${m.L?.rowlife} s after the change at ${raise}; the eye drawn ${e1?.rel}..${eEnd?.rel} without a gap)`);
      if (v === "f") assert(eEnd.rel > raise && eEnd.now - e1.now >= 2000 - 120 && eEnd.now - e1.now <= 2000 + 60,
        `40f: the read's eye, alive by its light at Row life's raise (+${raise}), stays and lives its new Row life, 2 s, from its light (${e1?.rel}..${eEnd?.rel}) (94de29d4: gone at the raise)`);
      if (v === "g") assert(eEnd.rel < raise && eEnd.now - e1.now >= 1000 - 120 && eEnd.now - e1.now <= 1000 + 60 && !after.length,
        `40g: the read's eye, its 1 s over before the raise (+${raise}), never back (${e1?.rel}..${eEnd?.rel}; after: ${say(after)})`);
      if (v === "l") assert(eEnd.rel <= raise + 60 && eEnd.now - e1.now >= 1000 && !after.length,
        `40l: the read's eye, lit more than 1 s before Row life's lowering to 1 s (+${raise}), gone at the press, by the frame after (${e1?.rel}..${eEnd?.rel}; after: ${say(after)})`);
      assert(pEnd.now - p1.now >= n * 1000 - 120 && pEnd.now - p1.now <= n * 1000 + 120, `40${v}: the pencil its new Row life, ${n} s, from the write's light (${p1?.rel}..${pEnd?.rel})`);
    } else {
      const e1 = eyes[0], eEnd = eyes.at(-1), p1 = pens[0], pEnd = pens.at(-1);
      assert(e1 && p1 && eEnd && pEnd && eEnd.now - e1.now >= life * 1000 - 120 && pEnd.now - p1.now >= life * 1000 - 120 && e1.rel > p1.rel && eEnd.rel > pEnd.rel,
        `40${v}: ssh's pencil its full Row life from ssh's light (${p1?.rel}..${pEnd?.rel}), rg's eye its full Row life from rg's, later light (${e1?.rel}..${eEnd?.rel}) (ececf260: ${say(seen.filter(x => x.L))})`);
      const after = lit.filter(x => x.rel > pEnd.rel);
      assert(after.length && after.every(x => x.L.fr === rgC && x.L.eye && !x.L.pen) && lit.at(-1) === eEnd, `40${v}: the row lit till the eye's end, in rg's look once the pencil has gone (${say(after)})`);
    }
    noErrors(w);
  }
  pass("40: each part of a row lives its own Row life from its own light (an older kind's eye gone at its own end while the pencil stays; a part lit after the newest its full life; a part alive by its light at Row life's raise living its new Row life, one dead before it kept dead, a lowering ending what lit longer ago than the new Row life: the floor by the light), the row as long as its longest part, in the look of the part still alive; 👁, ✏ and the files Inspector with the parts drawn at every frame");
}

// ---- 41. ((FIX-2Cw, item 1; REV-FIX-2Cs's Medium, scenes 401w and 401p; the lead's call, Dec 17: a row whose only part dies
// during the wait goes dark until the new touch lights, nothing holds a dead part) a part whose life ends while its row waits ---
// (While a row waited for a re-touch's ripple the tree drew it as last drawn (treedraw.js asBefore), so a part whose life had
// ended stayed: its eye 5 frames (250 ms) after 👁 and the files Inspector had dropped the read; the files Inspector judged a
// held row's kinds by the picture's newest touch of each kind, alive by a light still to come, and listed the read 3 frames
// after 👁 dropped it; and with nothing laid out or counted again in the wait, the tree, 👁 and the list all kept a dead read
// till the new one lit.) Row life 2 s: ssh reads src/plain.rs and writes it 1.2 s later, and 260 ms before the read's part ends
// (its light + 2 s) touches it again: (w) writes it; (p) reads it, a picture (nothing new) 250 ms on, inside the wait; (r) reads
// it, no picture; (o) the read alone, no write (the row's only part), read again. At every frame the eye drawn exactly while 👁
// counts the read and the files Inspector lists it, the pencil exactly while ✏ counts the write and the list has it; no frame
// from the first read's end until the new touch's light draws the eye, 👁's read or the list's (r, p, o: back from the new
// read's light, by the frame after; w: never back); (o) the row dark then, drawn as before it first lit (no colour, no icon).
// (v) a row drawn as its living part (40n's scene at Row life 1 s: rg's read riding ssh's ripple, ssh's pencil gone first, the
// row in rg's look), ssh writing it again while rg's eye lives: the eye exactly while 👁 counts it through the wait, the row
// dark from the eye's end till the new write lights (RVS-6: drawn as its own dead part). Each fails on 94de29d4: (w) the eye
// with 👁 0, 4 frames; (p) the eye and the list's read with 👁 0, 3; (o) the same, 4; (r) the eye, 👁 and the list's read all
// kept past the read's end till the new read lit; (v) the list's dead write listed with ✏ 0 through the wait, the eye kept past
// its end.
if (on(41)) {
  const P = "src/plain.rs";
  const look = (v, m) => { const k = m.L?.rowOf?.get(P), n = k === undefined ? null : S.tree(v).all.find(x => S.idOf(x) === `row:${k}`); if (!n) return null;
    const all = SP.walk(n), fr = String(all.map(x => x.ops?.find(o => o[0] === "border_color")?.[1]).find(Boolean) ?? "").slice(0, 7);
    const ic = [...new Set(all.map(x => { const s0 = x.ops?.find(o => o[0] === "src")?.[1]; const i = s0 ? String(s0).split("/").pop().replace(".svg", "") : null; return ["eye", "pencil", "plus"].includes(i) ? `${i}:${String(x.ops?.find(o => o[0] === "text_color")?.[1] ?? "").slice(0, 7)}` : null; }).filter(Boolean))];
    return { fr, eye: ic.some(x => x.startsWith("eye:")), pen: ic.some(x => x.startsWith("pencil:")), ic }; };
  for (const v of ["w", "p", "r", "o", "v"]) {
    if (!part(v)) continue;
    const life = v === "v" ? 1 : 2;
    const { w, all, m, take, frames } = await SP.open([SSH], { "comet.rowlife": life });
    if (v === "v") { take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950); take(); await all(50); await frames(1950); }
    else { take(); await all(50); await frames(950); }
    const F = m.flow, X = H().clock, base = counts(w.root), seen = [];
    const snap = (tag = "") => { const L = look(w.root, m), c = counts(w.root), fl = filesLook(w.root, P), now = H().clock; seen.push({ rel: Math.round(now - X), now, L, read: c.read - base.read, write: c.write - base.write, fr: fl.includes("read:"), fw: fl.includes("write:"), tag }); };
    let again = null, oldEnd = null, newT = null;
    if (v !== "v") {
      take([[SSH, P, "read", -30]]); await all(10); await w.frame(); snap();
      for (let t = 0; t < 1200; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); snap(); }
      if (v !== "o") { take([[SSH, P, "write", -30]]); await all(10); snap(); }
      // (The read's part's end: its own light (flow.js litOf) + Row life; the touch again 260 ms before it.)
      for (let t = 0; t < 4000; t += 50) {
        if (again === null) oldEnd = F.litOf(P, X - 30) + life * 1000;
        if (again === null && H().clock >= oldEnd - 260) { newT = H().clock - 10; take([[SSH, P, v === "w" ? "write" : "read", -10]]); again = H().clock; await all(10); snap("again"); }
        else if (v === "p" && again !== null && H().clock >= again + 250 && H().clock < again + 300) take();
        else if (t % 250 === 0 && t > 0) take();
        await all(50); snap();
      }
    } else {
      take([[RG, P, "read", -48], [SSH, P, "write", -30]], [SSH, RG]); await all(10); await w.frame(); snap();
      const rgT = X - 48;
      for (let t = 0; t < 3000; t += 50) {
        // (Once the pencil is gone and the eye drawn alone (rg's look), ssh writes it again: its ripple on its way across the
        // eye's end.)
        const L = seen.at(-1)?.L;
        if (again === null && L?.eye && !L.pen && seen.some(x => x.L?.pen)) { oldEnd = F.litOf(P, rgT) + life * 1000; newT = H().clock - 10; take([[SSH, P, "write", -10]], [SSH, RG]); again = H().clock; await all(10); snap("again"); }
        else if (t % 250 === 0 && t > 0) take([], [SSH, RG]);
        await all(50); snap();
      }
    }
    // (The plain row's frame: as drawn before anything of it lit.)
    const e0 = seen.findIndex(x => x.L?.eye || x.L?.pen), plain = seen.slice(0, Math.max(0, e0)).find(x => x.L && !x.L.eye && !x.L.pen)?.L.fr ?? null;
    const sshC = String(F.byId.get(SSH)?.color).slice(0, 7), rgC = String(F.byId.get(RG)?.color ?? "").slice(0, 7), cols = { [sshC]: "ssh", [rgC]: "rg", [plain]: "plain" }, nm = c => cols[c] ?? c;
    const say = a => a.slice(0, 12).map(x => `${x.rel}${x.tag ? `(${x.tag})` : ""}:${x.L ? `${nm(x.L.fr)}[${x.L.ic.map(i => i.replace(/#[0-9a-f]+/i, q => nm(q.slice(0, 7)))).join("+")}]` : "-"} 👁${x.read} ✏${x.write}${x.fr ? " files read" : ""}${x.fw ? " files write" : ""}`).join(", ");
    assert(again !== null && oldEnd !== null, `(41${v}: touched again inside the ${v === "v" ? "eye's" : "read's"} life)`);
    const newLit = F.litOf(P, newT), A = Math.round(again - X), E = Math.round(oldEnd - X), N = Math.round(newLit - X);
    const off = seen.filter(x => (x.read > 0) !== Boolean(x.L?.eye) || (x.write > 0) !== Boolean(x.L?.pen) || x.fr !== Boolean(x.L?.eye) || x.fw !== Boolean(x.L?.pen));
    assert(!off.length, `41${v} Row life ${life} s, touched again at +${A} (the ${v === "v" ? "eye" : "read"}'s end +${E}, the new touch lit +${N}): at every frame the eye drawn exactly while 👁 counts the read and the files Inspector lists it, the pencil exactly while ✏ counts the write and the list has it (94de29d4: ${say(off)})`);
    // (Nothing of the dead part from a frame after its end until the new touch's light (the new one's own, w and v: a write).)
    const gap = seen.filter(x => x.now > oldEnd + 60 && x.now < newLit - 10), kept = gap.filter(x => x.L?.eye || x.read > 0 || x.fr);
    assert(gap.length >= 2 && !kept.length, `41${v}: from the ${v === "v" ? "eye" : "read"}'s end (+${E}) till the new touch lit (+${N}), no frame draws its eye, counts it or lists it (94de29d4: ${say(kept)})`);
    if (v === "o" || v === "v") { const lit = gap.filter(x => !x.L || x.L.fr !== plain || x.L.ic.length || x.write > 0 || x.fw); assert(plain !== null && !lit.length, `41${v}: the row dark from the dead part's end till the new touch lights, drawn as before it first lit (${plain}: ${say(lit)})`); }
    if (v === "v") { const held = seen.filter(x => x.now >= again && x.now < oldEnd - 10); assert(held.length >= 2 && held.every(x => x.L?.eye && x.L.fr === rgC && !x.L.pen && x.read > 0 && x.fr), `41v: rg's eye drawn and counted through the wait till its end, the row in rg's look (${say(held)})`); }
    const back = seen.filter(x => x.now >= newLit + 60).slice(0, 10);
    if (v === "w" || v === "v") assert(back.length && back.every(x => x.L?.pen && x.write > 0 && x.fw && !x.L.eye && x.read === 0), `41${v}: the new write lit from its light (+${N}), the pencil alone (${say(back)})`);
    else assert(back.length && back.every(x => x.L?.eye && x.read > 0 && x.fr), `41${v}: the new read's eye, 👁 and the list from its light (+${N}) on (${say(back)})`);
    noErrors(w);
  }
  pass("41: a part whose life ends while its row waits for a re-touch's ripple leaves the row then (the tree's eye, 👁 and the files Inspector's read together), the row dark from its only part's end till the new touch lights, a row drawn as its living part kept so through the wait; nothing holds a dead part");
}

// ---- 42. ((FIX-2Cw, item 2; REV-FIX-2Cs's Low, scene 402; the lead's call, Dec 17, from the words Settings draws: "a row stays N
// after it lights") Row life changed: the floor by each touch's light ---------------------------------------------------------
// (Row life's floor was read by the touch's own time while a touch lives from its light: a raise ended every row touched more
// than the old Row life ago, alive by its light or not: from 1 s to 2 s, 2 of 4 lit rows vanished at the press.) ssh (grown)
// makes a new file every 250 ms (src/a0.rs to a11.rs), each lit by its ripple about 400 ms on; at +3,050 ms (r) Row life raised
// from 1 s to 2 s, (l) lowered from 2 s to 1 s, by the stepper. At every frame each row drawn lit (its pencil) exactly while
// its light is past and its light plus Row life isn't (Row life the old one before the press, the new one after it, a row dead
// at the press staying dead), within a frame of each moment; the files Inspector's head counts the rows drawn lit, at every
// frame. (r) fails on 94de29d4 (a7.rs and a8.rs gone at the press); (l) is a guard (a lowering ended what lit longer ago).
// ((FIX-2Cw, item 3; REV-FIX-2Cs's Low, scene 402's ✏) And ✏ counts the rows drawn lit (each its pencil), at every frame: the
// fresh count at the press let go of what each changed file counted before, so ✏ counted a11.rs, whose ripple was still on its
// way, before its row lit (94de29d4: ✏ 3 with 2 pencils drawn). (w) is r's scene judged by ✏ alone, failing on 94de29d4 and
// on 96372da9; r and l judge it after their rows.
if (on(42)) {
  const look = (v, m, p) => { const k = m.L?.rowOf?.get(p), n = k === undefined ? null : S.tree(v).all.find(x => S.idOf(x) === `row:${k}`); if (!n) return null;
    return SP.walk(n).some(x => { const s0 = x.ops?.find(o => o[0] === "src")?.[1]; return s0 && String(s0).split("/").pop() === "pencil.svg"; }); };
  for (const v of ["r", "l", "w"]) {
    if (!part(v)) continue;
    const life0 = v === "l" ? 2 : 1, life1 = v === "l" ? 1 : 2;
    const { w, all, m, take, frames } = await SP.open([SSH], { "comet.rowlife": life0 });
    take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950); await frames(2000);
    const F = m.flow, X = H().clock, files = Array.from({ length: 12 }, (_, i) => ({ p: `src/a${i}.rs`, t: null })), seen = [];
    const snap = () => { const c = counts(w.root), now = H().clock; seen.push({ now, rel: Math.round(now - X), lit: files.map(f => Boolean(look(w.root, m, f.p))), live: c.live, write: c.write }); };
    let raise = null;
    for (let i = 0; i < 12; i++) {
      const f = files[i];
      f.t = H().clock - 20; take([[SSH, f.p, "write", -20]]);
      for (let t = 0; t < 250; t += 50) { await all(50); snap(); }
      if (i === 11) break;
    }
    // (The press 3,050 ms on, then 2.5 s of frames, a picture every 250 ms.)
    while (H().clock - X < 3050) { await all(10); snap(); }
    for (let i = 0; i < 2; i++) S.call(w.root, "event", cx => m.rowLifeStep(v === "l" ? -1 : 1, cx));
    raise = H().clock;
    for (let t = 0; t < 2500; t += 50) { if (t % 250 === 0 && t > 0) take(); await all(50); snap(); }
    assert(m.L?.rowlife === life1, `(42${v}: Row life ${m.L?.rowlife} s after the press)`);
    // (Each file's light: the flow's for its touch.)
    for (const f of files) f.l = F.litOf(f.p, f.t);
    const due = (f, now) => { if (!(now >= f.l)) return false; const alive0 = f.l + life0 * 1000 > raise; return now < raise ? now < f.l + life0 * 1000 : alive0 && now < f.l + life1 * 1000; };
    const near = (f, now) => [f.l, f.l + life0 * 1000, f.l + life1 * 1000, raise].some(b => Math.abs(now - b) <= 60);
    // ((FIX-2Cw, item 3) ✏ against the pencils drawn, at every frame.)
    const pens = seen.filter(x => x.rel > 600 && x.write !== x.lit.filter(Boolean).length);
    const sayPens = () => pens.slice(0, 6).map(x => `${x.rel}: ✏${x.write} for ${x.lit.filter(Boolean).length} pencils`).join(", ");
    if (v === "w") { assert(!pens.length, `42w Row life 1 s -> 2 s at +${Math.round(raise - X)}: ✏ counts the rows drawn lit, at every frame, a file whose ripple is on its way at the press not counted before its row lights (96372da9: ${sayPens()})`); noErrors(w); continue; }
    const off = [];
    for (const x of seen) files.forEach((f, i) => { if (x.lit[i] !== due(f, x.now) && !near(f, x.now)) off.push(`${x.rel}: ${f.p.slice(4)} ${x.lit[i] ? "lit" : "dark"} (light +${Math.round(f.l - X)})`); });
    assert(!off.length, `42${v} Row life ${life0} s -> ${life1} s at +${Math.round(raise - X)}: each row drawn lit exactly while its light is past and its light plus Row life isn't, a row dead at the press staying dead (94de29d4: ${off.slice(0, 8).join(", ")})`);
    const bad = seen.filter(x => x.rel > 600 && x.live !== x.lit.filter(Boolean).length);
    assert(!pens.length, `42${v}: ✏ counts the rows drawn lit, at every frame (${sayPens()})`);
    assert(!bad.length, `42${v}: the files Inspector's head counts the rows drawn lit, at every frame (${bad.slice(0, 6).map(x => `${x.rel}: ${x.live} for ${x.lit.filter(Boolean).length}`).join(", ")})`);
    noErrors(w);
  }
  pass("42: Row life raised or lowered: each row lives its Row life from its light, the old one before the press and the new one after it, a raise ending nothing alive by its light, a lowering what lit longer ago than the new Row life, nothing dead coming back; ✏ and the files Inspector's head with the rows drawn, a file whose ripple is on its way at the press not counted before its row lights");
}

// ((FIX-2Cw, item 2) The other readers of the floor, each by the light now, one touch alive by its light at a raise from 1 s to
// 2 s 1.3 s after it, its touch before the raise's floor (the press less 1 s): (b) ssh's write of src/w.rs, the ✏ chip clicked
// 200 ms after the press: its row drawn lit through the chip's lens (the tree's whole way), ssh bright in the click's own frame
// (tabs.js brightUnder) and in each layout after while the row lives (lens.js lensTouchers), to its light plus 2 s; (a) ssh's
// read of ~/.ssh/id_ed25519, an alert: its row drawn red and ⚠ counting it at every frame to its light plus 2 s (tree.js
// alarmLit, lens.js alarmEnd); (n) 40n's scene (rg's read riding ssh's ripple, ssh's write 18 ms later), the press when the
// pencil has gone: the row lit in rg's look, 👁 counting the eye, to rg's light plus 2 s (flow.js litRowOf: the row's longest
// part). And touched again before that end, its ripple on its way across it (item 1's wait): (a) read again 700 ms before it,
// the row red and ⚠ counting it through the wait (the held count's alert by lens.js alarmEnd) to the new read's light plus 2 s;
// (b) written again 260 ms before it: the row dark from the old write's end till the new one lights (main.js waitPartNext's
// end by the light). Each fails on 94de29d4 (gone at the press, dimmed, ⚠ 0).
if (on(42)) {
  const { RED } = await import(modFile("look"));
  for (const v of ["b", "a", "n"]) {
    if (!part(v)) continue;
    const P = v === "a" ? KEY : v === "b" ? "src/w.rs" : "src/plain.rs";
    const { w, all, m, take, frames } = await SP.open(v === "n" ? [SSH] : [SSH], { "comet.rowlife": 1 });
    take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950); await frames(2000);
    const F = m.flow, X = H().clock, base = counts(w.root), seen = [];
    // (An alert: the key's entry sensitive and outside the space, an alert naming ssh's read, as comet-core sends one.)
    const alertOf = (p, T) => { const i = p.files.findIndex(e => e.path === KEY); if (i < 0) return; const [e] = p.files.splice(i, 1); p.outside.push({ ...e, sensitive: true }); p.alerts.push({ path: KEY, proc: SSH, at: X - 30, kind: "read" }); };
    const run = v === "n" ? [SSH, RG] : [SSH];
    const tk = (more = []) => take(more, run, v === "a" ? alertOf : null);
    if (v === "n") take([[RG, P, "read", -48], [SSH, P, "write", -30]], run, null);
    else tk([[SSH, P, v === "a" ? "read" : "write", -30]]);
    await all(10);
    const T = v === "n" ? X - 48 : X - 30;
    let press = null, click = null, own = null, again = null, newT = null;
    const snap = () => { const L = SP.look(w.root, m, P), c = counts(w.root), now = H().clock; seen.push({ now, rel: Math.round(now - X), drawn: L !== null, red: Boolean(L) && String(L.frame).toLowerCase().startsWith(RED), icons: L ? L.icons : [], read: c.read - base.read, write: c.write - base.write, alert: c.alert - base.alert, bright: m.L?.lens ? Boolean(m.L.bright?.has(SSH)) : null }); };
    for (let t = 0; t < 4000; t += 50) {
      if (press === null && H().clock - X >= 1300) { for (let i = 0; i < 2; i++) S.call(w.root, "event", cx => m.rowLifeStep(1, cx)); press = H().clock; }
      else if (press !== null && again === null && v !== "n" && H().clock >= F.litOf(P, T) + 2000 - (v === "a" ? 700 : 260)) { newT = H().clock - 10; tk([[SSH, P, v === "a" ? "read" : "write", -10]]); again = H().clock; await all(10); snap(); }
      else if (v === "b" && press !== null && click === null && H().clock - press >= 200) {
        const F0 = m.flow, was = F0.lensTargets;
        F0.lensTargets = function (lens, bright, now) { own ??= bright instanceof Set ? new Set(bright) : null; return was.call(this, lens, bright, now); };
        await w.click("top-kind:write");
        F0.lensTargets = was; click = H().clock;
      }
      // (No picture in the wait: nothing but the part's own end lays the tree out again then.)
      if (t % 250 === 0 && t > 0 && !(again !== null && H().clock < again + 600)) tk();
      await all(50); snap();
    }
    assert(m.L?.rowlife === 2 && press !== null, `(42${v}: Row life ${m.L?.rowlife} s after the press)`);
    // (The touch's light (rg's, the eye's, in (n)): past the floor though its touch isn't.)
    const l = F.litOf(P, T), floor = press - 1000, end = l + 2000, R = Math.round(press - X);
    assert(T < floor && l > floor, `(42${v}: the touch at +${Math.round(T - X)} before the floor (+${Math.round(floor - X)}), its light at +${Math.round(l - X)} after it)`);
    const lit = x => v === "a" ? x.red && x.alert > 0 : v === "b" ? x.icons.includes("pencil") && x.write > 0 : x.icons.includes("eye") && x.read > 0;
    const say = a => a.slice(0, 8).map(x => `${x.rel}:${x.drawn ? `${x.red ? "red" : ""}[${x.icons.join("+")}]` : "-"} 👁${x.read} ✏${x.write} ⚠${x.alert}${x.bright === null ? "" : x.bright ? " bright" : " dim"}`).join(", ");
    // ((a) to the new read's light plus 2 s, through the wait; (b) to the old write's end, dark till the new one lights.)
    const nl = newT === null ? null : F.litOf(P, newT), last = v === "a" ? nl + 2000 : end;
    assert(v === "n" || (again !== null && nl > again && (v === "a" ? again < end : again < end && nl > end + 60)), `(42${v}: touched again at +${again && Math.round(again - X)}, before its end (+${Math.round(end - X)}), lit +${nl && Math.round(nl - X)})`);
    const want = seen.filter(x => x.now >= press && x.now < last - 60), gone = want.filter(x => !lit(x));
    assert(want.length > 10 && !gone.length, `42${v}: ${v === "a" ? "the alert's row red and ⚠ counting it" : v === "b" ? "the row's pencil and ✏" : "the row in rg's look, its eye and 👁"} through Row life's raise at +${R} to its light plus 2 s (+${Math.round(end - X)})${v === "a" ? `, and through its read again's wait (+${Math.round(again - X)}..+${Math.round(nl - X)}) to that one's light plus 2 s` : ""} (94de29d4: ${say(gone)})`);
    const after = seen.filter(x => x.now > last + 60 && (v !== "b" || x.now < nl - 10) && (lit(x) || (v === "b" && (x.icons.includes("pencil") || x.write > 0))));
    assert(!after.length, `42${v}: gone after ${v === "a" ? "the new read's light plus 2 s" : v === "b" ? "its end till the new write lights" : "its light plus 2 s"} (${say(after)})`);
    if (v === "b") { const back = seen.filter(x => x.now >= nl + 60).slice(0, 8); assert(back.length && back.every(lit), `42b: the new write lit from its light on (${say(back)})`); }
    if (v === "b") {
      assert(own instanceof Set && own.has(SSH), `42b: ssh bright in the ✏ click's own frame, its write alive by its light (tabs.js brightUnder; 94de29d4: dimmed) (${own && [...own]})`);
      const dim = seen.filter(x => x.now > click + 20 && x.now < Math.min(end, again ?? Infinity) - 60 && x.bright !== true);
      assert(!dim.length, `42b: and in every layout after, through the chip's lens, while its row lives (lens.js lensTouchers) (${say(dim)})`);
    }
    noErrors(w);
  }
  pass("42 (b, a, n): the other readers by the light too: a chip's lens and its click's bright processes, an alert's red and ⚠, a row's longest part, each alive through Row life's raise to its light plus the new Row life");
}

// ---- 43. ((FIX-2Cw, item 4; REV-FIX-2Cs's Low, scenes 403grown and 403late; the lead's call, Dec 17) a place whose touch has
// already lit its row makes no ripple at all ------------------------------------------------------------------------------
// (A touch can reach a process's files and who rows a picture before its place. A grown cable's such touch lights its row at
// once, a growing one's as its cable lands (AHEAD); when the place came a picture later its ripple ran to the lit row, a
// cause drawn after its effect: his reel 12 times in 80 s, up to 928 ms.) rg reads src/w.rs, its place left out of that
// picture and sent in one after: (g) rg's cable grown, the place 250 ms on; (l) rg just born, the place 750 ms on, after its
// cable landed; (e) rg just born, the place 250 ms on, before the landing (a guard: its light still to come, its ripple runs
// and lights the row at its arrival). At every frame: no ripple of rg's drawn to the row once the row is drawn lit by that
// read ((g), (l): no ripple at all), the row lit from its first light on with 👁 counting the read and the files Inspector
// listing it; (e) the row not lit before its ripple's first frame. (g) and (l) fail on 94de29d4 (a ripple to the lit row).
if (on(43)) {
  const W = "src/w.rs";
  for (const v of ["g", "l", "e"]) {
    if (!part(v)) continue;
    const { w, all, m, take, frames } = await SP.open(v === "g" ? [SSH, RG] : [SSH]);
    const beat = () => take([[SSH, "src/t1.rs", "write", -50], ...(v === "g" ? [[RG, "src/t3.rs", "read", -40]] : [])], v === "g" ? [SSH, RG] : [SSH]);
    beat(); await all(50); await frames(950); beat(); await all(50); await frames(950);
    const base = counts(w.root), X = H().clock, F = m.flow;
    take([[RG, W, "read", -48]], [SSH, RG], p => { const pr = p.procs.find(x => x.id === RG); pr.places = pr.places.filter(x => x[0] !== W); });
    await all(10);
    const rgC = String(F.byId.get(RG)?.color).slice(0, 7), seen = [];
    let placed = null;
    const snap = () => { const c = counts(w.root), L = SP.look(w.root, m, W), k = m.L?.rowOf?.get(W); seen.push({ rel: Math.round(H().clock - X), lit: Boolean(L) && String(L.frame).startsWith(rgC) && L.icons.includes("eye"), read: c.read - base.read, listed: idsIn(w.root).includes(`files-row:${W}`), land: m.flow.landOf(RG, m.flow.now) <= m.flow.now, rip: F.ripples.some(r => r.by === RG && !r.mid && r.key === k), ran: F.ripples.some(r => r.by === RG && !r.mid && r.key === k && r.start <= F.now) }); };
    await w.frame(); snap();
    const placeAt = v === "l" ? 750 : 250;
    for (let t = 0; t < 2000; t += 50) {
      if (t === placeAt) { take([[SSH, "src/t1.rs", "write", -50]], [SSH, RG], p => { const pr = p.procs.find(x => x.id === RG); pr.places.push([W, "read", X - 48]); }); placed = Math.round(H().clock - X); await all(10); }
      else if (t % 250 === 0 && t > 0) take([[SSH, "src/t1.rs", "write", -50]], [SSH, RG]);
      await all(50); snap();
    }
    const say = a => a.slice(0, 12).map(x => `${x.rel}:${x.lit ? "lit" : "-"}${x.rip ? "~" : ""}${x.land ? "" : "(g)"} 👁${x.read}${x.listed ? "L" : ""}`).join(", ");
    const L1 = seen.find(x => x.lit), rips = seen.filter(x => x.rip);
    assert(L1 && placed !== null, `(43${v}: the row drawn lit at +${L1?.rel}; the place sent at +${placed}: ${say(seen)})`);
    if (v === "e") {
      const ran = seen.find(x => x.ran);
      assert(rips.length && ran && L1.rel >= ran.rel, `43e: a place before rg's cable landed: its ripple drawn (from +${ran?.rel}) and the row lit no sooner than it (+${L1.rel}) (${say(seen)})`);
    } else {
      assert(!rips.length, `43${v}: no ripple of rg's to the row, its read lit at +${L1.rel} before its place came (+${placed}) (94de29d4: ${say(rips)})`);
      if (v === "l") assert(seen.filter(x => x.lit && !x.land).length === 0, `43l: the row not lit before rg's cable landed (AHEAD) (${say(seen)})`);
    }
    const after = seen.filter(x => x.rel >= L1.rel), off = after.filter(x => !x.lit || x.read < 1 || !x.listed);
    assert(!off.length, `43${v}: the row lit from its first light on, 👁 counting the read and the files Inspector listing it at every frame (${say(off)})`);
    assert(!seen.some(x => x.rel < L1.rel && (x.read > 0 || x.listed)), `43${v}: nothing of the read counted or listed before its row lit (${say(seen.filter(x => x.rel < L1.rel && (x.read > 0 || x.listed)))})`);
    noErrors(w);
  }
  // ((FIX-2Cw2, item 1; REV-FIX-2Cw's issue 1) A late place whose touch has no light of its own while another process's older
  // touch of the same file is still on its way: ssh writes W (its place sent, its ripple on its way) and rg reads it after,
  // its who row and its files in that picture and its place in the next, 250 ms on, before ssh's ripple lands. (h) W lit
  // already by rg's older read; (s) W new. litAlready asked litOf for the touch's light, and litOf answered with ssh's light,
  // still to come, so rg's place was kept: its ripple ran to the row ((h): drawn with rg's eye all along). And the merge
  // counted rg's read at once, rg having no part on the row, while the tree drew the row whole as last drawn till ssh's
  // light ((s): 👁 counted W 460 ms before its row was drawn at all, the files Inspector listing nothing). At every frame: no
  // ripple of rg's to the row, 👁 counting the read exactly while the row is drawn with rg's eye, ✏ ssh's write exactly while
  // its pencil is drawn, and the files Inspector listing W exactly while the row is drawn lit. Both fail on 22e7624c.)
  for (const v of ["h", "s"]) {
    if (!part(v)) continue;
    const { w, all, m, take, frames } = await SP.open([SSH, RG]);
    const beat = (more = []) => take([[SSH, "src/t1.rs", "write", -50], [RG, "src/t3.rs", "read", -40], ...more], [SSH, RG]);
    beat(); await all(50); await frames(950); beat(v === "h" ? [[RG, W, "read", -30]] : []); await all(50); await frames(950);
    const base = counts(w.root), X = H().clock, F = m.flow;
    take([[SSH, W, "write", -60], [RG, W, "read", -48]], [SSH, RG], p => { const pr = p.procs.find(x => x.id === RG); pr.places = pr.places.filter(x => x[0] !== W); });
    await all(10);
    const rgC = String(F.byId.get(RG)?.color).slice(0, 7), seen = [];
    const snap = () => { const c = counts(w.root), L = SP.look(w.root, m, W), k = m.L?.rowOf?.get(W); seen.push({ rel: Math.round(H().clock - X), eye: Boolean(L) && String(L.frame).startsWith(rgC) && L.icons.includes("eye"), pencil: Boolean(L) && L.icons.includes("pencil"), lit: Boolean(L) && L.icons.some(i => i === "eye" || i === "pencil"), read: c.read - base.read, write: c.write - base.write, listed: idsIn(w.root).includes(`files-row:${W}`), rip: F.ripples.some(r => r.by === RG && !r.mid && r.key === k) }); };
    await w.frame(); snap();
    for (let t = 0; t < 2000; t += 50) {
      if (t === 250) { take([[SSH, "src/t1.rs", "write", -50]], [SSH, RG], p => { const pr = p.procs.find(x => x.id === RG); pr.places.push([W, "read", X - 48]); }); await all(10); }
      else if (t % 250 === 0 && t > 0) take([[SSH, "src/t1.rs", "write", -50]], [SSH, RG]);
      await all(50); snap();
    }
    const say = a => a.slice(0, 14).map(x => `${x.rel}:${x.eye ? "eye" : "-"}${x.pencil ? "+pencil" : ""}${x.rip ? "~" : ""} 👁${x.read}✏${x.write}${x.listed ? "L" : ""}`).join(", ");
    const eyes = seen.filter(x => x.eye), pens = seen.filter(x => x.pencil);
    assert(pens.length && eyes.length && (v !== "h" || eyes.length === seen.length), `(43${v}: the row drawn with rg's eye and ssh's pencil: ${say(seen)})`);
    assert(!seen.some(x => x.rip), `43${v}: no ripple of rg's to the row, its read having no light of its own (22e7624c: ${say(seen.filter(x => x.rip))})`);
    const off = seen.filter(x => (x.read === (v === "h" ? 0 : 1)) !== x.eye || (x.write === 1) !== x.pencil || x.listed !== x.lit);
    assert(!off.length, `43${v}: at every frame 👁 counts rg's read exactly while the row is drawn with its eye, ✏ ssh's write while its pencil is drawn, the files Inspector lists the row while it's drawn lit (22e7624c: ${say(off)})`);
    noErrors(w);
  }
  // ((FIX-2Cw2, item 3; REV-FIX-2Cw's issue 4) (o) A late place older than the files' time: rg reads W twice in one picture, its
  // files and who rows naming the newer read (X - 20) and its places that one alone; the older read's place comes 750 ms on,
  // after the newer one's ripple landed. The picture before had a touch of W by rg at or after it (litAlready's `>=`) and
  // it has no light of its own: no ripple (his reel: 104 of the 809 places dropped). RVW-13 (dropped only at the files' exact
  // time) rippled it to the lit row.)
  if (part("o")) {
    const { w, all, m, take, frames } = await SP.open([SSH, RG]);
    const beat = () => take([[SSH, "src/t1.rs", "write", -50], [RG, "src/t3.rs", "read", -40]], [SSH, RG]);
    beat(); await all(50); await frames(950); beat(); await all(50); await frames(950);
    const base = counts(w.root), X = H().clock, F = m.flow;
    take([[RG, W, "read", -48], [RG, W, "read", -20]], [SSH, RG], p => { const pr = p.procs.find(x => x.id === RG); pr.places = pr.places.filter(x => !(x[0] === W && x[2] === X - 48)); });
    await all(10);
    const rgC = String(F.byId.get(RG)?.color).slice(0, 7), seen = [];
    const snap = () => { const c = counts(w.root), L = SP.look(w.root, m, W), k = m.L?.rowOf?.get(W); seen.push({ rel: Math.round(H().clock - X), lit: Boolean(L) && String(L.frame).startsWith(rgC) && L.icons.includes("eye"), read: c.read - base.read, listed: idsIn(w.root).includes(`files-row:${W}`), late: F.ripples.some(r => r.by === RG && !r.mid && r.key === k && Number(r.t) === X - 48) }); };
    await w.frame(); snap();
    let placed = null;
    for (let t = 0; t < 2000; t += 50) {
      if (t === 750) { take([[SSH, "src/t1.rs", "write", -50]], [SSH, RG], p => { const pr = p.procs.find(x => x.id === RG); pr.places.push([W, "read", X - 48]); }); placed = Math.round(H().clock - X); await all(10); }
      else if (t % 250 === 0 && t > 0) take([[SSH, "src/t1.rs", "write", -50]], [SSH, RG]);
      await all(50); snap();
    }
    const say = a => a.slice(0, 12).map(x => `${x.rel}:${x.lit ? "lit" : "-"}${x.late ? "~" : ""} 👁${x.read}${x.listed ? "L" : ""}`).join(", ");
    const L1 = seen.find(x => x.lit);
    assert(L1 && placed !== null && L1.rel < placed, `(43o: the row drawn lit by the newer read before the older one's place came (+${placed}): ${say(seen)})`);
    assert(!seen.some(x => x.late), `43o: no ripple of rg's for the older read, its place late and older than the files' time (RVW-13: ${say(seen.filter(x => x.late))})`);
    const off = seen.filter(x => x.rel >= L1.rel && (!x.lit || x.read < 1 || !x.listed));
    assert(!off.length, `43o: the row lit from its first light on, 👁 counting the read and the files Inspector listing it at every frame (${say(off)})`);
    noErrors(w);
  }
  pass("43: a place whose touch has already lit its row (a grown cable's touch a picture ahead of its place, a growing one's after its cable landed) makes no ripple at all, its row lit from its light on with 👁 and the files Inspector; one whose light is still to come ripples and lights at its arrival; one whose touch has no light of its own while another process's ripple is on its way to the row makes none either, 👁, ✏ and the files Inspector following the row as drawn");
}

// ---- 44. ((FIX-2Cw, item 5; REV-FIX-2Cs's RVS-3) the flow's lights bounded over a long session ---------------------------
// (flow.js keeps each path's newest touch's light (lit) and, since FIX-2Cs, up to LIT_OLD older touches' own (litOld), so each
// part lives its Row life from its own light; both are let go at a new picture once LIT_KEEP_MS past their light. Nothing
// checked that bound: RVS-3, which never lets litOld's go, survived, up to 8 lights for every path ever touched again piling
// up over a session.) ssh writes 400 files, each twice (20 new ones a picture and the 20 of the picture before again, Row
// life 1 s, Busy folders open: each file a row), then writes only src/t1.rs for LIT_KEEP_MS more: while it writes them the
// older lights are kept (150 paths or more), and once their keep has passed no light older than LIT_KEEP_MS is held, the stores back to the last few touches.
if (on(44)) {
  const FLm = await import(modFile("flow"));
  // (Settings › Show › Busy folders open on, so each file is a row of its own, its touch its own light.)
  const { w, all, m, take, frames } = await SP.open([SSH], { "comet.rowlife": 1, "comet.show.busy": true });
  take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950);
  const F = m.flow, N = 20, B = 20;
  let peakOld = 0, peakLit = 0;
  for (let b = 0; b <= B; b++) {
    const more = [];
    if (b < B) for (let i = 0; i < N; i++) more.push([SSH, `src/b/f${b * N + i}.rs`, "write", -40 + i]);
    if (b > 0) for (let i = 0; i < N; i++) more.push([SSH, `src/b/f${(b - 1) * N + i}.rs`, "write", -20 + i]);
    take(more);
    for (let t = 0; t < 250; t += 50) await all(50);
    if (F.litOld.size > peakOld) peakOld = F.litOld.size;
    if (F.lit.size > peakLit) peakLit = F.lit.size;
  }
  // (Then LIT_KEEP_MS and a second more, ssh writing src/t1.rs alone: a new picture every 250 ms.)
  const end0 = H().clock;
  while (H().clock - end0 < FLm.LIT_KEEP_MS + 1000) { take([[SSH, "src/t1.rs", "write", -30]]); for (let t = 0; t < 250; t += 50) await all(50); }
  const now = F.now, stale = [];
  for (const [p, r] of F.lit) if (r.at + FLm.LIT_KEEP_MS < now) stale.push(`lit ${p}`);
  for (const [p, a] of F.litOld) for (const x of a) if (x.at + FLm.LIT_KEEP_MS < now) stale.push(`old ${p}`);
  assert(peakOld >= 150 && peakLit >= 300, `(44: the older lights kept while ssh wrote: litOld up to ${peakOld} paths, lit ${peakLit})`);
  assert(!stale.length && F.litOld.size <= 2 && F.lit.size <= 2, `44: ${FLm.LIT_KEEP_MS + 1000} ms after the 400 files' last touches no light older than LIT_KEEP_MS held, the stores back to the last touches (litOld ${F.litOld.size} paths, lit ${F.lit.size}; older than its keep: ${stale.length}, ${stale.slice(0, 3).join(", ")})`);
  noErrors(w);
  pass(`44: the flow's lights bounded: 400 files each touched twice (litOld up to ${peakOld} paths), LIT_KEEP_MS on no light older than its keep held (litOld ${F.litOld.size}, lit ${F.lit.size})`);
}

// ---- 45. ((FIX-2Cw, item 5; REV-FIX-2Cs's survivors with a visible effect) ------------------------------------------------
// (a) FXS-16: a dead file touched again while the chips still keep its record. The ticks stopped (Settings' slider: "The ticks
// are stopped: no box dies"), so no death's layout comes between pictures: ssh's read of src/q5.rs (Row life 1 s) ends between
// two pictures and the next one, ssh reading it again, is the first take after its end, while the chips still have its
// record (LiveCounts.was takes it as the change's count before). At every frame from that picture on, the files Inspector
// lists src/q5.rs exactly while the tree draws its eye and 👁 counts it: dark, uncounted and unlisted till the new read
// lights. (FXS-16 listed the dead read, the merge's entry, for the new read's wait.)
if (on(45)) {
  const Q = "src/q5.rs";
  if (part("a")) {
    const { w, all, m, take, frames } = await SP.open([SSH], { "comet.rowlife": 1, "comet.ticks": { start: 10, feed: 5, tick_s: null } });
    take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950);
    const F = m.flow, X = H().clock, base = counts(w.root), seen = [];
    take([[SSH, Q, "read", -30]]); await all(10);
    const T = X - 30;
    const snap = tag => { const c = counts(w.root), L = SP.look(w.root, m, Q); seen.push({ rel: Math.round(H().clock - X), tag, eye: Boolean(L) && L.icons.includes("eye"), read: c.read - base.read, listed: idsIn(w.root).includes(`files-row:${Q}`) }); };
    await w.frame(); snap("read");
    // (Pictures every 250 ms with nothing of src/q5.rs till the first after its read's end (its light plus 1 s).)
    let again = null;
    for (let t = 0; t < 3000; t += 50) {
      const end = F.litOf(Q, T) + 1000, now = H().clock;
      if (t % 250 === 0 && t > 0) {
        if (again === null && now > end) { take([[SSH, Q, "read", -10]]); again = Math.round(now - X); await all(10); snap("again"); }
        else take();
      }
      await all(50); snap("");
    }
    const say = a => a.slice(0, 10).map(x => `${x.rel}${x.tag ? `(${x.tag})` : ""}:${x.eye ? "eye" : "-"} 👁${x.read}${x.listed ? " L" : ""}`).join(", ");
    assert(again !== null, `(45a: the read again in the first picture after the read's end: ${say(seen)})`);
    const off = seen.filter(x => x.rel >= again && (x.listed !== x.eye || x.listed !== (x.read > 0)));
    assert(!off.length, `45a: from ssh's read again (+${again}), the first take after the first read's end, the files Inspector lists src/q5.rs exactly while the tree draws its eye and 👁 counts it (FXS-16: ${say(off)})`);
    assert(seen.some(x => x.rel > again && x.eye && x.listed), `(45a: the new read lit, listed and counted in the end: ${say(seen.filter(x => x.rel >= again))})`);
    noErrors(w);
  }
  // ((d) FXS-17: a deletion by a process whose part is still to come. ssh writes src/q6.rs (lit), then rg, just born (its
  // cable growing), deletes it: ✕ counts the deletion no sooner than rg's part of the row lights (its light, flow.js litOf
  // for the deletion's time), and from then on. (FXS-17 counted it at the take, before rg's cable landed.))
  if (part("d")) {
    const Q6 = "src/q6.rs";
    const { w, all, m, take, frames } = await SP.open([SSH]);
    take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950);
    take([[SSH, Q6, "write", -30]]); await all(50); await frames(1450);
    const F = m.flow, X = H().clock, base = counts(w.root), seen = [];
    const Tg = X - 20;
    take([[RG, Q6, "gone", -20]], [SSH, RG], p => { const e = p.files.find(x => x.path === Q6); if (e) e.gone = Tg; });
    await all(10);
    const snap = () => { const c = counts(w.root); seen.push({ now: H().clock, rel: Math.round(H().clock - X), gone: c.gone - base.gone, grown: Boolean(F.byId.get(RG)?.grown) }); };
    await w.frame(); snap();
    for (let t = 0; t < 2000; t += 50) { if (t % 250 === 0 && t > 0) take([[SSH, "src/t1.rs", "write", -30]], [SSH, RG]); await all(50); snap(); }
    const lg = F.litOf(Q6, Tg), say = a => a.slice(0, 12).map(x => `${x.rel}:✕${x.gone}${x.grown ? "" : "(g)"}`).join(", ");
    assert(lg > Tg + 300, `(45d: rg's deletion lit at +${Math.round(lg - X)}, after its cable: ${say(seen)})`);
    const early = seen.filter(x => x.gone > 0 && x.now < lg - 20), late = seen.filter(x => x.now > lg + 60 && x.gone < 1);
    assert(!early.length && !late.length, `45d: ✕ counts rg's deletion of src/q6.rs from rg's part's light (+${Math.round(lg - X)}) on, not before (FXS-17: ${say(early)}; after: ${say(late)})`);
    noErrors(w);
  }
  pass("45: survivors' scenes: (a) a dead file read again in the first take after its read's end (the ticks stopped), listed exactly while its row draws the eye and 👁 counts it; (d) a deletion by a just-born process counted by ✕ from that process's part's light");
}

// ---- 46. ((FIX-2Cw, the lead's item after item 7; REV-FIX-2Cv's issue 1) the merge's memo lets go of its layout ----------
// (main.js litMerge kept its answers in a plain field naming its layout and picture (FIX-2Cs 946c60a4), replaced only when it
// was asked again for another: through a quiet spell (no light on its way, so nothing asks), after a relayout, after another
// space was shown, or with no space shown, one layout and its picture stayed alive per view. ececf260 holds none. Kept by
// layout in a WeakMap now, as FIX-2Ck's f2703c72 keeps the meters' memo.) ssh writes src/m0..m5.rs again and again for 2 s
// (rows waiting for their ripples: the chips and the files Inspector ask the merge), then (q) 12 s of pictures with nothing
// new and a relayout, or (n) the mark cleared (no space shown): after a second more and a collection, every layout the
// merge was asked for and the view no longer draws is let go (a WeakRef to each). (q) fails on 25a9257a.
if (on(46)) {
  const v8 = (await import("node:v8")).default, vm = (await import("node:vm")).default;
  v8.setFlagsFromString("--expose-gc");
  const gc = vm.runInNewContext("gc"), collect = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r)); gc(); gc(); };
  for (const v of ["q", "n"]) {
    if (!part(v)) continue;
    const { w, all, m, take, frames } = await SP.open([SSH]);
    const asked = [], seenL = new WeakSet(), lm = m.litMerge.bind(m);
    m.litMerge = L => { if (L && typeof L === "object" && !seenL.has(L)) { seenL.add(L); asked.push(new WeakRef(L)); } return lm(L); };
    take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950);
    // (2 s: every 250 ms a picture writing the six files again, their ripples on their way at each one.)
    for (let i = 0; i < 8; i++) { take(Array.from({ length: 6 }, (_, j) => [SSH, `src/m${j}.rs`, "write", -40 + j * 5])); for (let t = 0; t < 250; t += 50) await all(50); }
    const during = asked.length;
    if (v === "q") {
      // (12 s of pictures with nothing new, then a relayout and a second.)
      for (let i = 0; i < 48; i++) { take(); for (let t = 0; t < 250; t += 50) await all(50); }
      S.call(w.root, "event", cx => m.relaySoon(cx));
      for (let i = 0; i < 20; i++) await all(50);
    } else {
      S.setShared("comet.mark", null);
      for (let i = 0; i < 20; i++) await all(50);
    }
    noErrors(w);
    const drawn = new Set([m.L, m.flow?.L, m.flow?.took].filter(Boolean));
    await collect();
    const kept = asked.filter(r => { const L = r.deref(); return L !== undefined && !drawn.has(L); }).length;
    assert(during >= 2, `(46${v}: ${during} layouts asked of the merge while the files' ripples were on their way)`);
    assert.equal(kept, 0, `46${v}: ${v === "q" ? "12 s with no light on its way and a relayout" : "the mark cleared, no space shown"}, then a collection: every layout the merge was asked for and the view no longer draws let go (${kept} of ${asked.length} still reachable; 25a9257a: the merge's memo held its last)`);
  }
  pass("46: the merge's memo holds no layout the view no longer draws: after a quiet spell and a relayout, and with no space shown, each layout it was asked for let go after a collection");
}

// ---- 47. ((FIX-2Cw, item 7; REV-FIX-2Cs's issue 8) a row's own kind is one its who rows did --------------------------------
// (comet-core's `did` is the most done to a file while watched ("a file written and then read stays written", core touch.rs),
// with no time; its who rows are its 5 most recent circles. On his reel 61 files outside the space, each with 5 who rows, came
// with `did` "write" or "new" and only reads (or reads and writes) in their who rows (25,390 entry-pictures): the row drew a
// pencil (or a plus) lit by a read, while 👁 counted the file and ✏ didn't.) ssh reads src/plain.rs, its entry sent with did
// (w) "write" or (n) "new" and ssh's read its only who row, as comet-core sends a file written before by a process no longer
// among them: at every frame from its light the row draws the eye and no pencil or plus, 👁 counts it and ✏ and ✚ don't, the
// files Inspector lists the read. Fails on 94de29d4 and ececf260 (the pencil or the plus drawn).
if (on(47)) {
  const P = "src/plain.rs";
  for (const v of ["w", "n"]) {
    if (!part(v)) continue;
    const { w, all, m, take, frames } = await SP.open([SSH]);
    take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950);
    const X = H().clock, base = counts(w.root), seen = [], did = v === "w" ? "write" : "new";
    const patch = p => { const e = p.files.find(x => x.path === P); if (e) e.did = did; };
    take([[SSH, P, "read", -30]], [SSH], patch); await all(10);
    const snap = () => { const L = SP.look(w.root, m, P), c = counts(w.root); seen.push({ rel: Math.round(H().clock - X), drawn: L !== null, icons: L ? L.icons : [], read: c.read - base.read, write: c.write - base.write, new: c.new - base.new, fl: filesLook(w.root, P) }); };
    await w.frame(); snap();
    for (let t = 0; t < 2000; t += 50) { if (t % 250 === 0 && t > 0) take([], [SSH], patch); await all(50); snap(); }
    const say = a => a.slice(0, 8).map(x => `${x.rel}:[${x.icons.filter(i => ["eye", "pencil", "plus"].includes(i)).join("+")}] 👁${x.read} ✏${x.write} ✚${x.new}${x.fl.includes("read:") ? " list:read" : ""}`).join(", ");
    const lit = seen.filter(x => x.icons.includes("eye") || x.icons.includes("pencil") || x.icons.includes("plus"));
    assert(lit.length > 10, `(47${v}: the row drawn lit: ${say(seen)})`);
    const off = lit.filter(x => !x.icons.includes("eye") || x.icons.includes("pencil") || x.icons.includes("plus") || x.read < 1 || x.write > 0 || x.new > 0 || !x.fl.includes("read:"));
    assert(!off.length, `47${v}: an entry sent with did "${did}" and only a read in its who rows: its row drawn with the eye alone, 👁 counting it, ✏ and ✚ not, the files Inspector listing the read, at every lit frame (94de29d4: ${say(off)})`);
    noErrors(w);
  }
  // ((FIX-2Cw2, item 3; REV-FIX-2Cw's issue 5) (b) Such an entry in a busy folder: ssh reads 44 files of src/b (more than 40 live
  // rows: one busy row) and src/b/x.rs, its entry sent with did "write", ssh's read its only who row. The busy row's kinds (its
  // meter's kind segments and kind icons: tree.js kindOf) and its hover list's entry (list.js busyEntries) draw the read and
  // no write. FXW-33 and FXW-32 drew a write there, and they move frames of his reel (busy rows in 10, rows in 21).)
  if (part("b")) {
    const { w, all, m, take, frames } = await SP.open([SSH]);
    take([[SSH, "src/t1.rs", "write", -50]]); await all(50); await frames(950);
    const XB = "src/b/x.rs", patch = p => { const e = p.files.find(x => x.path === XB); if (e) e.did = "write"; };
    take([...Array.from({ length: 44 }, (_, i) => [SSH, `src/b/f${i}.rs`, "read", -40 + (i % 8)]), [SSH, XB, "read", -30]], [SSH], patch);
    await all(10);
    for (let t = 0; t < 1500; t += 50) { if (t % 250 === 0 && t > 0) take([], [SSH], patch); await all(50); }
    const busy = m.L.rows.find(r => r.busy && (r.members ?? []).includes(XB));
    assert(busy && m.rowBox(busy.key), `(47b: src/b folded busy and on screen: ${m.L.rows.filter(r => r.busy).map(r => r.key)})`);
    const under = id => { const n = S.tree(w.root).all.find(x => S.idOf(x) === id); return n ? SP.walk(n) : []; };
    const srcs = ns => ns.map(x => x.ops?.find(o => o[0] === "src")?.[1]).filter(Boolean).map(x => String(x).split("/").pop().replace(".svg", ""));
    const TDm = await import(modFile("treedraw")), KC = TDm.KIND_COLOR;
    const segs = under(`busy-meter:${busy.key}`).map(x => x.ops?.find(o => o[0] === "bg")?.[1]).filter(Boolean).map(String), icons = srcs(under(`busy:${busy.key}`));
    assert(segs.includes(KC.read) && !segs.includes(KC.write) && icons.includes("eye") && !icons.includes("pencil"), `47b: the busy row's kinds draw the read and no write (its meter's segments ${JSON.stringify(segs)}, its icons ${JSON.stringify(icons)}; FXW-33: a write segment and a pencil)`);
    const b = m.rowBox(busy.key);
    await w.pointAt({ x: b.x + 30, y: b.y + b.h / 2 }); await all(10); await all(10);
    const ent = under(`pocket:${XB}`), eIcons = srcs(ent);
    assert(ent.length && eIcons.includes("eye") && !eIcons.includes("pencil"), `47b: its hover list's entry for src/b/x.rs draws the eye and no pencil (${ent.length ? JSON.stringify(eIcons) : "not listed"}; FXW-32: the pencil)`);
    noErrors(w);
  }
  pass("47: a row's own kind is one its who rows did: an entry comet-core sends with did write or new (the most done while watched) and only a read among its who rows is drawn as the read, with 👁 and the files Inspector; in a busy folder its kinds and its hover list's entry draw the read too");
}

// ---- 48. ((FIX-2Cw2, item 4; REV-FIX-2Cw's issue 7) a touch lit at once lives its Row life from the frame that drew it lit --
// (A touch with no place (its place a picture later, or none: most of a process's files) whose row lights at once lived its
// Row life from its touch, most of a second before the frame that drew it lit, while Settings says "a row stays N after it
// lights".) ((FIX-2Cw4, item 3) Back, with the meters reading that light once it has come (treedraw.js listMeters): p4 5
// checks the meter runs down with no jump.) Row life 1 s. rg (grown) reads src/w.rs 600 ms before the picture that brings it:
// (a) with no place: the row drawn lit (rg's eye) from the take's first frame for 1 s, to a frame, 👁 counting the read and
// the files Inspector listing it exactly while it's drawn so (22e7624c and f417ff3f: dark 400 ms after the take); (p) with its
// place (a guard): lit at its ripple's arrival, for 1 s from then; (w) with no place, ssh's older write of the file sent with
// its place in the same picture (a guard): rg's read lights with ssh's ripple, the row drawn whole till then (main.js
// litMerge's WHOLE), and lives 1 s from that light (litOf's older light) through the pictures after (FXW2-15 lived it from the
// take, FXW2-17 from a later take).
if (on(48)) {
  const W = "src/w.rs", FLm = await import(modFile("flow"));
  for (const v of ["a", "p", "w"]) {
    if (!part(v)) continue;
    const { w, all, m, take, frames } = await SP.open([SSH, RG], { "comet.rowlife": 1 });
    const beat = () => take([[SSH, "src/t1.rs", "write", -50], [RG, "src/t3.rs", "write", -40]], [SSH, RG]);
    beat(); await all(50); await frames(950); beat(); await all(50); await frames(950);
    const X = H().clock, F = m.flow, rgC = String(F.byId.get(RG)?.color).slice(0, 7), seen = [];
    // (The picture before came 200 ms ago, so SP.pic sends no place for a touch 600 ms old: (p) sends it, as comet-core sends a
    // touch it learned of late.)
    take([...(v === "w" ? [[SSH, W, "write", -700]] : []), [RG, W, "read", -600]], [SSH, RG], p => { const pr = p.procs.find(x => x.id === RG); pr.places = pr.places.filter(x => x[0] !== W); if (v === "p") pr.places.push([W, "read", X - 600]); if (v === "w") p.procs.find(x => x.id === SSH).places.push([W, "write", X - 700]); });
    await all(10);
    const snap = () => { const c = counts(w.root), L = SP.look(w.root, m, W), k = m.L?.rowOf?.get(W); seen.push({ rel: Math.round(H().clock - X), lit: Boolean(L) && String(L.frame).startsWith(rgC) && L.icons.includes("eye"), read: c.read, listed: idsIn(w.root).includes(`files-row:${W}`), arr: k === undefined ? null : F.ripples.find(r => r.by === RG && !r.mid && r.key === k), ssh: k === undefined ? null : F.ripples.find(r => r.by === SSH && !r.mid && r.key === k) }); };
    snap();
    for (let t = 0; t < 2000; t += 50) { if (t % 250 === 0 && t > 0) take([[SSH, "src/t1.rs", "write", -50]], [SSH, RG]); await all(50); snap(); }
    const say = a => a.filter((x, i) => i % 2 === 0).slice(0, 24).map(x => `${x.rel}:${x.lit ? "lit" : "-"} 👁${x.read}${x.listed ? "L" : ""}`).join(", ");
    const lit = seen.filter(x => x.lit), first = lit[0], last = lit.at(-1);
    assert(first && last, `(48${v}: the row drawn lit: ${say(seen)})`);
    const from = v === "a" ? 0 : (() => { const r = seen.find(x => x.arr)?.arr ?? (v === "w" ? seen.find(x => x.ssh)?.ssh : null); return r ? Math.round(FLm.ownAt(r) - X) : null; })();
    assert(from !== null, `(48${v}: its ripple seen: ${say(seen)})`);
    if (v === "w") assert(!seen.some(x => x.arr), `(48w: no ripple of rg's: ${say(seen)})`);
    assert(first.rel <= from + 110 && first.rel >= from && last.rel >= from + 1000 - 60 && last.rel <= from + 1000 + 60, `48${v}: the row drawn lit from ${v === "a" ? "the take's first frame" : v === "p" ? "its ripple's arrival" : "ssh's ripple's arrival"} (+${from}) for its 1 s Row life, to a frame: lit +${first.rel} to +${last.rel} (22e7624c: ${say(seen)})`);
    const off = seen.filter(x => (x.read === 1) !== x.lit || x.listed !== x.lit);
    assert(!off.length, `48${v}: 👁 counts the read and the files Inspector lists it exactly while the row is drawn lit (${say(off)})`);
    noErrors(w);
  }
  pass("48: a touch with no place whose row lights at once lives its Row life from the frame that drew it lit, not from its touch; one with its place from its ripple's arrival, one whose row waits for another process's ripple from that light (guards)");
}
// ---- 48f. ((FIX-2Cw5, item 2; REV-FIX-2Cw4's Nit: FXW2-16) a view's first picture of a space is drawn as it stands -------------
// (flow.js take's AT_ONCE leaves out the view's first picture (`!this.first`, the lead's call): its rows live from their touches,
// as every first picture's do.) Row life 1 s; rg read src/w.rs 600 ms before the picture that brings it, with no place: (f1) a
// pane docked beside T1 opened on that picture: the row drawn lit (rg's eye) from the first frame for the touch's last 400 ms,
// then dark, 👁 and the files Inspector with it; (f2) comet's layout on rift shown beta (the mark moved there), beta's first
// picture bringing the same: lit for 400 ms from the switch, as in f1. A copy opened fresh (f1; a pane pointed elsewhere is a new
// copy too) has no picture before its first, which AT_ONCE needs, and another space shown lets the flow go (f2: main.js follow,
// flow.js letGo), so neither reaches the first-picture rule: FXW2-16 (AT_ONCE in the first picture too) survives 48f, an
// equivalent (FIX-2Cw5, item 2); 48f pins what's drawn. ((FIX-2Cw6, item 5) It said f2 drew the row lit for 1 s with FXW2-16;
// it doesn't.)
if (on(48)) {
  const W = "src/w.rs", BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: `${FOLDER}-beta`, machine: null, branch: null, active: false, status: null, tabs: [{ id: "tb2", index: 1, name: "1", active: true }] };
  for (const v of ["f1", "f2"]) {
    if (!part(v)) continue;
    const ev = [];
    // (The picture with the read: SP.pic's, its place of src/w.rs taken out, on SPACE.)
    const readPic = (seq, T, space) => { const e = [...ev, [RG, W, "read", T - 600]], p = SP.pic(seq, T, null, e, [SSH, RG]); for (const pr of p.procs) pr.places = pr.id === RG ? pr.places.filter(x => x[0] !== W) : []; p.space = space; return p; };
    const RS = { id: RIFT, name: "rift", folder: FOLDER }, BS = { id: "sp2", name: "beta", folder: BETA.folder };
    const pane = v === "f1", w = await world({ spaces: [riftSpace(), BETA], pics: pane ? [readPic(0, START, RS)] : [SP.pic(0, START, null, ev, [SSH, RG])], size: pane ? [900, 800] : [1800, 1100], history: "off", claim: false,
      ...(pane ? { props: { dock: "tok1" }, panes: [TERM(1), PANE, TERM(3)], shared: { "comet.rowlife": 1, "comet.panes": PANE_REC } } : { panes: [TERM(1), TERM(3)], shared: { "comet.rowlife": 1 } }), focused: FOCUS, opened: [RIFT, "sp2"] });
    if (pane) S.inPane(w.root, "p50");
    w.views = [w.root];
    w.core.bySpace = { sp2: [] };
    const all = draws(w, []), m = w.monitor(), seen = [];
    let X = START;
    if (v === "f2") {
      // (Rift drawn a while (its flow has a picture), then beta's first picture and the mark on beta.)
      for (let i = 0; i < 20; i++) await all(50);
      X = H().clock;
      w.core.pushTo("sp2", readPic(1, X, BS));
      S.setShared("comet.mark", { space: "sp2", at: Date.now() });
      for (let i = 0; i < 40 && m.pic?.space?.id !== "sp2"; i++) await all(5);
    }
    assert(m.pic?.space?.id === (pane ? RIFT : "sp2") && (m.pic?.files ?? []).some(e => e.path === W) && m.form === (pane ? "pane" : "layout"), `(48${v}: the ${m.form} draws ${m.pic?.space?.id}'s picture ${m.pic?.seq})`);
    const rgC = String(m.flow?.byId?.get(RG)?.color).slice(0, 7);
    const snap = () => { const c = counts(w.root), L = SP.look(w.root, m, W); seen.push({ rel: Math.round(H().clock - X), lit: Boolean(L) && String(L.frame).startsWith(rgC) && L.icons.includes("eye"), read: c.read, listed: idsIn(w.root).includes(`files-row:${W}`) }); };
    await all(0); snap();
    for (let t = 0; t < 1500; t += 50) { await all(50); snap(); }
    const say = a => a.filter((x, i) => i % 2 === 0).slice(0, 20).map(x => `${x.rel}:${x.lit ? "lit" : "-"} 👁${x.read}${x.listed ? "L" : ""}`).join(", ");
    const lit = seen.filter(x => x.lit), first = lit[0], last = lit.at(-1);
    assert(first && last && first.rel <= 110 && last.rel >= 400 - 60 && last.rel <= 400 + 60, `48${v}: a view's first picture of a space draws a touch with no place lit from its first frame for the touch's last 400 ms (its Row life from its touch), not 1 s from the take: lit +${first?.rel} to +${last?.rel} (${say(seen)})`);
    const off = seen.filter(x => (x.read === 1) !== x.lit || x.listed !== x.lit);
    assert(!off.length, `48${v}: 👁 counts the read and the files Inspector lists it exactly while the row is drawn lit (${say(off)})`);
    noErrors(w);
  }
  pass("48f: a view's first picture of a space (a pane opened on it, or another space shown in comet's layout) draws a touch with no place as it stands: lit for the rest of its Row life from its touch, 👁 and the files Inspector with it");
}

console.log(`\n${passed} passed${skipped ? `, ${skipped} skipped (not passes)` : ""}`);
