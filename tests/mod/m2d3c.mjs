// Part MERGE-2M2d3 (sub-part c, Dec 14 2026): checks for planted bugs of round 2c's code that survived every suite tried
// (tests/mod/muts-*.json). Each section passes at HEAD and fails with the entry it was written for:
//    1. (fails with U1) Whole Mac's first level: at a space comet-core lists one level of (space.depth null), a fold whose
//       reasons are all `home` is asked for with --unfold on the next call, and its files come into the tree and the files
//       Inspector (without --unfold the folder stays folded for good: nav.js wantDeep asks once, the answer never opens it);
//    2. (fails with W2) the short wait after a change of what to ask for (askNow: QUICK_WAIT s for QUICK_MS): the calls
//       after the one asked at once wait QUICK_WAIT s, so with MAX_ASKS calls in flight a third change is asked at once
//       within QUICK_WAIT + 1 s, a call left aside since the change letting go of its serve connection by then (with WAIT, 20 s);
//    3. (fails with H2-50) History on, the whole space shown (comet.dead gray): a file whose tree row went gray (its life
//       ran out) is below the files Inspector's line, never above it (h2.mjs 11's check ran before any row was gray);
//    4. (fails with W7) a docked pane: a pointer passing over it never takes the keyboard from the terminal, nor asks
//       `herdr-app status` for it, a turn and a frame later too (b2.mjs looked before the status answer's turn);
//    5. (fails with SM6-38; re-aimed by ALERT-2C, the owner's "their life runs out like others": SHOW-M6's ⚠ hold went
//       and SM6-38 was retired) ⚠ alone holds no unseen alert's file past its Row life, the set the filters keep
//       (filters.last, read by warm(), unhold() and the files Inspector) holds none, and idle with ⚠ on nothing is laid
//       out again (at 031f6248 the hold kept both files; SM6-38's hold on the kept set made a relayout every second).
//   node tests/mod/m2d3c.mjs        (M2D3C_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { world, S, loadMod, riftSpace, HERE } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), main = mod.main;
const RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const ONLY = process.env.M2D3C_ONLY ? Number(process.env.M2D3C_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
const H = () => globalThis.__cometHost;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false };
}
// An entry touched by WHO: [[id, kind, count, t], ...] (its own kind and time its newest's).
const entry = (path, who, o = {}) => { const top = who.reduce((a, w) => w[3] >= a[3] ? w : a); return { path, did: top[1], last: top[3], score: 1, who, ...o }; };
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [],
    unseen: o.unseen ?? (o.alerts ?? []).length, hidden_reads: 0, missed: 0 };
}
const K = "1@1/kiro", N = "2@1/nvim";
const nexts = w => w.core.calls.filter(c => c[0] === "next"), arg = (c, k) => c.includes(k) ? c[c.indexOf(k) + 1] : null;
// (The mac-scene fixture, as h2.mjs takes it: kiro, cargo, rustc and clang running; git, nvim, cat ... ended.)
const SCENE = JSON.parse(readFileSync(join(HERE, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const sceneAt = i => ({ ...JSON.parse(JSON.stringify(SCENE[i])), comet: 1, kind: "picture" });

// ---- 1, 2. Whole Mac's first level: --unfold on the next call, its files shown; the short wait after a change ----------
// (A space comet-core lists one level of (space.depth null: a home or / space) with a fold of reason `home`, src/, which
// holds src/a.rs, written by kiro half a second ago.)
async function homeWorld() {
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50;
  w.core.depth[RIFT] = null;
  w.core.inside.src = [entry("src/a.rs", [[K, "write", 1, T - 500]])];
  w.core.push(picture(1, T, [proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/a.rs", places: [["src/a.rs", "write", T - 500]] })],
    [{ path: "src", folder: true, folded: true, why: ["home"], count: 1, score: 1 }, entry("notes.md", [[K, "read", 1, T - 700]])]));
  for (let i = 0; i < 6; i++) await w.frame(250);
  return { w, m };
}
if (on(1)) {
  const { w, m } = await homeWorld();
  assert.deepEqual([...m.nav.deep], ["src"], "(src/ is the first level's fold to open: nav.js wantDeep)");
  const asked = nexts(w).filter(c => arg(c, "--unfold") === "src");
  assert(asked.length > 0, `the next call names it with --unfold (U1: none does: ${nexts(w).map(c => c.slice(3).join(" ")).join(" | ")})`);
  assert(m.L.rowOf.has("src/a.rs"), `its file comes into the tree (U1: src/ stays folded for good: ${[...m.L.rowOf.keys()].join(", ")})`);
  assert((m.F?.rows ?? []).some(r => r.path === "src/a.rs"), "and into the files Inspector");
  noErrors(w);
  pass("1: at a space comet-core lists one level of, a home fold is asked for with --unfold on the next call and its files show in the tree and the files Inspector");
  await S.closeCopy(w.root);
}
if (on(2)) {
  const { w, m } = await homeWorld();
  const QW = String(main.QUICK_WAIT);
  // (Past the first picture's own change (src/ to open) and its QUICK_MS: one call in flight, the loop's.)
  await w.frame(main.QUICK_MS); await w.frame(main.WAIT * 1000); await w.frame();
  // (A change of what to ask for (askNow: a fold to open, the view shown again) three times, 0.2 s apart: the first two
  // leave the loop's call aside and ask at once, the third finds MAX_ASKS calls in flight and lets the waiting one be.)
  let n = nexts(w).length;
  S.call(w.root, "event", () => m.askNow());
  await w.frame(); await w.frame(200);
  const one = nexts(w).slice(n);
  assert(one.length >= 2 && arg(one[0], "--wait") === "0", `a change: the current picture at once (${one.map(c => arg(c, "--wait")).join(" ")})`);
  assert(one.slice(1).every(c => arg(c, "--wait") === QW), `then the calls wait ${QW} s, not ${main.WAIT} (W2: ${one.slice(1).map(c => arg(c, "--wait")).join(" ")})`);
  S.call(w.root, "event", () => m.askNow());
  await w.frame(); await w.frame(200);
  S.call(w.root, "event", () => m.askNow());
  await w.frame(); await w.frame(200);
  assert.equal(m.asks, main.MAX_ASKS, `(${main.MAX_ASKS} calls in flight: the third change lets the waiting call be)`);
  n = nexts(w).length;
  for (let i = 0; i < 2 * (main.QUICK_WAIT + 1); i++) await w.frame(500);
  const late = nexts(w).slice(n);
  assert(late.length > 0 && arg(late[0], "--wait") === "0", `within ${main.QUICK_WAIT + 1} s the third change is asked at once (W2: the waiting call holds for ${main.WAIT} s: ${late.map(c => arg(c, "--wait")).join(" ") || "no call"})`);
  // (The one left aside that was asked before the first change waits its WAIT; the one asked after it has let go.)
  assert(m.asks < main.MAX_ASKS, `and a call left aside since the change has let go of its serve connection (${m.asks} in flight; W2: ${main.MAX_ASKS})`);
  noErrors(w);
  pass(`2: after a change of what to ask for the calls wait ${QW} s: with ${main.MAX_ASKS} in flight a third change is asked at once within ${main.QUICK_WAIT + 1} s and a call left aside since the change is let go`);
  await S.closeCopy(w.root);
}

// ---- 3. History on, the whole space shown: a gray row's file below the files Inspector's line, never above it ---------
if (on(3)) {
  main.forgetHistories();
  const w = await world({ pics: [sceneAt(1)], history: 300, size: [2200, 1200], shared: { "comet.dead": "gray" } }), m = w.monitor();
  await w.frame();
  // (12 s on: most of the scene's files past their Row life (10 s), gray in the whole space's tree.)
  w.core.push({ ...sceneAt(1), seq: 66, at: m.pic.at + 12_000 });
  await w.frame(100); await w.frame(); await w.frame();
  const grayFiles = [...m.L.row].filter(([, r]) => r?.gray && r.kind === "file").map(([k]) => k);
  assert(grayFiles.length > 0, "(the whole space's tree shows files past their Row life gray)");
  const above = (m.F?.rows ?? []).filter(r => m.L.row.get(r.key)?.gray).map(r => r.path);
  assert.deepEqual(above.slice(0, 3), [], `no gray row's file above the line (H2-50: ${above.length} of them)`);
  const drawn = w.ids(x => x.startsWith("files-row:")).map(x => x.slice(10)), gray = new Set(grayFiles.map(k => m.L.row.get(k)?.members ?? []).flat());
  assert(!drawn.some(p => gray.has(p)), "none drawn above it");
  const hist = new Set((m.F?.hist ?? []).map(h => h.path));
  assert(m.F.hist.length > 0 && (m.F?.rows ?? []).every(r => !hist.has(r.path)), "they're below it, and no file both above and below the line");
  noErrors(w);
  pass("3: History on and the whole space shown, a file whose tree row went gray is below the files Inspector's line, never above it");
  await S.closeCopy(w.root);
}

// ---- 4. A docked pane: a pointer passing over it never takes the keyboard -------------------------------------------
if (on(4)) {
  const PANES = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false },
    { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "p1t", shown: null, agent: null, cwd: "/" };
  const w = await world({ pics: [sceneAt(1)], props: { dock: "tok1" }, panes: PANES, focused: FOCUS, size: [700, 900], claim: false,
    shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } });
  const m = w.monitor();
  await S.advance(300); await w.frame();
  assert(m.form === "pane" && !m.kb.is_focused(), "(a pane: it doesn't take the keyboard as it starts)");
  const asks = H().statusAsks ?? 0;
  for (let i = 0; i < 3; i++) { w.fire(w.tree().root, "on_mouse_move", { position: { x: 5 + i, y: 5 }, modifiers: {} }); await w.frame(); await w.frame(60); }
  await w.frame(500);
  assert(!m.kb.is_focused(), "a pointer passing over the pane leaves the keyboard with the terminal, a turn and a frame later too (W7: the status answer's turn claims it)");
  assert.equal(H().statusAsks ?? 0, asks, "nor asks herdr-app status for it");
  noErrors(w);
  pass("4: a pointer passing over a docked pane never takes the keyboard (nor asks herdr-app status), after the status answer's turn too");
  await S.closeCopy(w.root);
}

// ---- 5. ⚠ holds no alert's file past its Row life (ALERT-2C: no ⚠ hold); the kept set none; idle, nothing laid out ---
if (on(5)) {
  const SECRET = "/Users/x/.ssh/id_rsa", SECRET2 = "/Users/x/.aws/credentials";
  const w = await world({ pics: [], history: 300 }), m = w.monitor();
  await w.frame(100);
  const T = H().clock + 50;
  const p = picture(1, T, [proc(K, "kiro", { agent: "kiro", started: T - 900_000, at: "src/b.rs", places: [["src/a.rs", "read", T - 1000], ["src/b.rs", "write", T - 500]] }),
    proc(N, "nvim", { terminal: "w1:p2", started: T - 300_000, at: "src/c.rs", places: [["src/c.rs", "write", T - 800]] })],
  [entry("src/a.rs", [[K, "read", 1, T - 1000]]), entry("src/b.rs", [[K, "write", 1, T - 500]]), entry("src/c.rs", [[N, "write", 1, T - 800]])]);
  p.outside = [entry(SECRET, [[K, "read", 1, T - 120_000]], { sensitive: true }), entry(SECRET2, [[N, "read", 1, T - 60_000]], { sensitive: true })];
  p.alerts = [{ path: SECRET, proc: K, at: T - 120_000 }, { path: SECRET2, proc: N, at: T - 60_000 }]; p.unseen = 2;
  w.core.push(p);
  await w.frame(250); await w.frame(); await w.frame();
  await w.click("top-kind:alert");
  // ((ALERT-2C) Re-aimed: SHOW-M6 held both here (031f6248).)
  assert(!m.L.rowOf.has(SECRET) && !m.L.rowOf.has(SECRET2), "⚠ alone: both unseen alerts' files past their Row life have no rows (031f6248: both held)");
  const keptHeld = () => (m.filters.last?.held instanceof Set ? [...m.filters.last.held] : []).filter(x => x === SECRET || x === SECRET2);
  assert.deepEqual(keptHeld(), [], "the set the filters keep doesn't hold them (SM6-38: both)");
  // (20 s on: every touch's Row life over; then 5 s idle.)
  for (let i = 0; i < 40; i++) await w.frame(500);
  const Ls = new Set([m.L]), seq = m.seq;
  for (let i = 0; i < 20; i++) { await w.frame(250); Ls.add(m.L); }
  assert.equal(m.seq, seq, "(no picture meanwhile)");
  assert(!m.L.rowOf.has(SECRET) && !m.L.rowOf.has(SECRET2), "(ALERT-2C) still no rows: ⚠ is on and they're unseen, past their life");
  assert.equal(Ls.size, 1, `idle with ⚠ on, nothing is laid out again (SM6-38: letGo() finds the kept set's alerts not pointed at, ${Ls.size - 1} relayouts in 5 s)`);
  noErrors(w);
  pass("5: (ALERT-2C) ⚠ alone holds no unseen alert's file past its Row life: no rows, the kept set holds none, and idle with ⚠ on nothing is laid out again (031f6248 held them)");
  await S.closeCopy(w.root);
}

console.log(`m2d3c: ${passed} passed`);
