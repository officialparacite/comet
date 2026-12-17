// Part FIX (round 2's last fix pass: fix-briefing.md, after-m7-list.md): (0) the line between live and history fixed
// in the middle of each Inspector, columns and slide-outs alike, a slide landing on the history stack's top where its rows
// sit at their half's bottom; (1) the safety limit's step 2 never folds `/`, the way to the space's row (a chain's head
// too), a folder holding a sensitive or alerted file, or a row the pointer holds; (2) the 0.24 s hole: rows a ripple
// opens show as it reaches them, never a list cut short; (3) a deleted file's name drawn plain, as the videos draw it
// (its ✕ kind icon says it); (4) the comets' heads' outer ring 4.5 px outside the core, 0.9 as bright as its head; (5) the
// busy row's hover list fades its rows over its top and bottom 10 px; (6) the process Inspector's wheels are gestures, a
// listing's arrival and the search pass's end relaid in stages (the pass's end with its own set); (7) Whole Mac's space
// keeps its name (no "/" rename); (8) the checks M6b found missing on code that still runs (the shown tab lit, another
// tab's ✕, Whole Mac never lost; pick()'s canOpen guard, rowHint's "in <folder>", re-pointing after a click, the Group
// row; flowNext's redraw once a pulse arrives: the … menu's rows and the tab's ✕ are p1.mjs's).
// Made-up pictures (names and paths made up) on the real mod in the strict stub; each section fails on the base (merge-r2c
// c62dd9b) or on a planted bug (tests/mod/muts-fix.json).
//   node tests/mod/fix.mjs          (FIX_ONLY=N: one section; COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, op, opv, text, loadMod, modFile, paintOf, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

const ONLY = process.env.FIX_ONLY ? Number(process.env.FIX_ONLY) : null;
let passed = 0;
const on = n => ONLY === null || ONLY === n;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const near = (a, b, d = 0.51) => Math.abs(a - b) <= d;
const mod = await loadMod(), LK = mod.look, HV = mod.halves, DR = mod.draw;
const FL = await import(modFile("files")), TR = await import(modFile("tree"));

// ---- made-up places and pictures: a space "sp" at ~/w/sp ------------------------------------------------------------
const T0 = 1_800_000_000_000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const SP = { id: "sp", index: 1, name: "sp", named: true, folder: SPF, machine: null, branch: null, active: true, status: null, tabs: [{ id: "tab-sp", index: 1, name: "1", active: true }] };
const proc = (id, name, files, o = {}) => ({ id, name, argv: [name, ...(o.args ?? [])], parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0 - 5000,
  ended: o.ended ?? null, count: o.count ?? 1, at: o.at ?? files.at(-1)?.[0] ?? null, files: files.map(f => [f[0], 1, f[2]]), terminal: o.terminal ?? "t9", pid: o.pid ?? 100,
  ...(o.places ? { places: files.map(f => [f[0], f[1], f[2]]) } : {}) });
const file = (path, who, o = {}) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who, ...o });
const picOf = (at, procs, files, o = {}) => ({ comet: 1, kind: "picture", seq: o.seq ?? 1, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP, always: false, open: true },
  procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [], unseen: o.unseen ?? 0, missed: 0, hidden_reads: 0 });
const treeWorld = async (o = {}) => {
  mod.main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: o.pics ?? [], history: o.history ?? "off", size: o.size ?? [1920, 1080],
    shared: { "comet.safety": false, ...(o.shared ?? {}) } });
  await w.frame(5);
  for (let k = 0; k < 60 && w.monitor().flow?.moving?.(w.monitor().flow.now); k++) await w.frame(16);
  await w.frame(400);
  return w;
};
// The safety limit held at step STEP (its own clock left out: the stub's work always fits, so it would step back).
const holdStep = (m, step) => { m.safeLook = () => {}; m.safeTook = () => {}; m.safe = { step, runs: [], since: Date.now(), turns: [], fits: null, due: false }; };

// ---- 0. the line fixed in the middle; a process that ends slides to the history stack's top, its rows at their half's
// bottom (the pad above them counted)
// (NL running processes, NH ended ones, each with a file; 12 s on the running ones touch theirs again.)
const crowd = (at, nl, nh, seq, again) => {
  const procs = [], files = [];
  for (let i = 0; i < nl; i++) { const t = at - (again ? 400 : 500) - i; procs.push(proc(`l${i}`, `run${i}`, [[`src/l${i}.rs`, "read", t]], { pid: 600 + i, started: T0 - 8000 })); files.push(file(`src/l${i}.rs`, [[`l${i}`, "read", 1, t]])); }
  for (let i = 0; i < nh; i++) { const t = T0 - 3000 - i * 10; procs.push(proc(`h${i}`, `done${i}`, [[`src/h${i}.rs`, "read", t]], { pid: 900 + i, running: false, ended: T0 - 2000 - i * 10, started: T0 - 6000 })); files.push(file(`src/h${i}.rs`, [[`h${i}`, "read", 1, t]])); }
  return picOf(at, procs, files, { seq });
};
if (on(0)) {
  const w = await treeWorld({ pics: [crowd(T0, 4, 5, 1)], history: 300 }), m = w.monitor();
  w.core.push(crowd(T0 + 12_000, 4, 5, 2, true));
  await w.frame(120); await w.frame(400);
  const box = Math.floor(DR.listBoxH(m.inspH()) - 2 * DR.LIST_GAP), H0 = m.D.half;
  assert(H0?.line && Math.abs(H0.live - H0.hist) <= 1 && H0.live + H0.line + H0.hist === box, `the process Inspector's line in its middle with 4 live and 5 ended (${H0?.live} / ${H0?.hist} of ${box})`);
  const F0 = m.F.half, fbox = Math.floor(FL.filesBoxH(m.filesAt().h) - 2 * FL.FILES_GAP);
  assert(F0?.line && Math.abs(F0.live - F0.hist) <= 1 && F0.live + F0.line + F0.hist === fbox, `the files Inspector's line in its middle (${F0?.live} / ${F0?.hist} of ${fbox})`);
  const pad = m.D.hlist.pad;
  assert(pad === H0.hist - (5 * HV.HALF_STEP - HV.HALF_GAP) && pad > 0, `five history rows sit at their half's bottom (${pad} px above them)`);
  // (run3 ends: it slides from its live row to the history stack's top, the newest place, under the room above the rows.)
  const end = m.now() + 50, p = crowd(end + 10, 4, 5, 3, true);
  Object.assign(p.procs.find(x => x.id === "l3"), { running: false, ended: end });
  w.core.push(p);
  for (let k = 0; k < 20 && !m.slides?.size; k++) await w.frame(16);
  assert(w.byId("insp-slide:l3"), "run3 ended: its row slides across the line");
  for (let k = 0; k < 20 && !m.slides?.get("l3")?.go; k++) await w.frame(16);
  await w.frame(16);
  const g = w.byId("insp-slide:l3"), want = HV.LINE_H + DR.LIST_GAP + m.D.hlist.pad - m.D.hlist.top;
  assert(g && near(opv(g, "top"), want), `on its way to the history stack's top, under the room above its rows (${opv(g, "top")} px from the line's top; ${want} wanted)`);
  assert(near(m.D.half.live, H0.live, 0.01), "the line stayed in the middle");
  noErrors(w);
  pass(`(0) the line fixed in the middle of both Inspectors (${H0.live} / ${H0.hist} px); an ended process slides to the history stack's top, its rows sitting at their half's bottom (${pad} px above them)`);
}

// ---- 1. the safety limit's step 2: each folder's newest rows and "+N more", but never `/`, the way to the space's row
// (its chain's head `w` of `w/sp/` too), a folder holding a sensitive or an alerted file, or a row the pointer holds
const MORE = k => k === "/" ? "/\u2064more" : `${k}/\u2064more`;
if (on(1)) {
  // (Under ~/: seven folders touched last, the space's file, a sensitive key, an alerted note and a file held by the
  // pointer touched long before; under /: six folders touched last besides ~/ and $TMPDIR/.)
  const at = T0, newer = [];
  const ANIMALS = ["ant", "bee", "cow", "dog", "elk", "fox", "gnu"];
  ANIMALS.forEach((d, i) => newer.push(file(`~/${d}/x.txt`, [["r1", "read", 1, at - 100 - i * 10]])));
  for (const d of ["etc", "opt", "usr", "var", "Library", "bin"]) newer.push(file(`/${d}/y.conf`, [["r1", "read", 1, at - 50]]));
  const sp = file("src/main.rs", [["r1", "read", 1, at - 9000]]), key = file("~/.ssh/key", [["k1", "read", 1, at - 8000]], { sensitive: true });
  const note = file("~/notes/n.txt", [["k1", "write", 1, at - 8500]]), old = file("~/keep/y.md", [["o1", "read", 1, at - 30_000]]), tmp = file("$TMPDIR/t/z", [["r1", "write", 1, at - 60]]);
  const pic = picOf(at, [proc("r1", "rg", [["~/ant/x.txt", "read", at - 100]]), proc("k1", "cat", [["~/.ssh/key", "read", at - 8000]], { running: false, ended: at - 7000 }),
    proc("o1", "less", [["~/keep/y.md", "read", at - 30_000]], { running: false, ended: at - 29_000 })], [sp], { outside: [...newer, key, note, old, tmp],
    alerts: [{ path: "~/notes/n.txt", proc: "k1", at: at - 8500 }], unseen: 1 });
  const L = TR.treeLayout(pic, { now: at, cap: 5, visible: { held: new Set(["~/keep/y.md"]) } });
  const rowOf = p => L.rowOf.get(p), kept = (p, what) => { const k = rowOf(p); assert(k !== undefined && !String(k).includes("\u2064more") && L.row.get(k)?.kind === "file", `${what}: ${p} its own row (${k})`); };
  // (The cap is on: ~/ and / each fold some of their newest-but-five kids.)
  assert(L.row.get(MORE("~"))?.kind === "more" && L.row.get(MORE("/"))?.kind === "more", `step 2's "+N more" under ~/ and / (${L.rows.map(r => r.key).join(" ")})`);
  assert(L.rows[0].key === "/" && L.rows[0].pinned, "/ first, pinned: never folded");
  const space = L.rows.find(r => r.space === "sp");
  const upTo = (k, top) => { for (let q = k, n = 0; q != null && n < 64; q = L.row.get(q)?.parent ?? null, n++) if (q === top) return true; return false; };
  assert(space && space.parent === "~" && rowOf("src/main.rs") === "src/main.rs" && upTo("src/main.rs", space.key), `the space's row under ~/ (its chain's head w), never in "+N more", its file under it (${JSON.stringify(space?.key)} under ${space?.parent}, ${rowOf("src/main.rs")})`);
  assert(L.row.get("~")?.parent === "/" && !L.row.get(MORE("/")).members.some(p => p.startsWith("~/") || p === "src/main.rs"), "~/ (the space's way) kept under /");
  kept("~/.ssh/key", "a sensitive file");
  kept("~/notes/n.txt", "an alerted file");
  kept("~/keep/y.md", "a file the pointer holds");
  assert(L.row.get(MORE("~")).members.every(p => ANIMALS.some(d => p.startsWith(`~/${d}/`))), `"+N more" under ~/ holds only the newest-but-kept folders' files (${L.row.get(MORE("~")).members})`);
  // (The monitor at step 2: a history process pointed at holds its file on the tree, out of "+N more".)
  const w = await treeWorld({ pics: [pic], history: 300 }), m = w.monitor();
  holdStep(m, 2);
  w.core.push({ ...pic, seq: 2, at: at + 300, outside: [...newer.map(e => ({ ...e, last: at + 200, who: [[e.who[0][0], "read", 1, at + 200]] })), key, note, old, tmp] });
  await w.frame(120); await w.frame(400);
  assert(m.L.row.get(MORE("~")) && m.L.rowOf.get("~/keep/y.md") === undefined, `(step 2 on in the monitor: "+N more" under ~/, less's file gone from the tree: ${m.L.rowOf.get("~/keep/y.md")})`);
  assert(m.L.rows.some(r => r.space === "sp") && m.L.rowOf.get("~/.ssh/key") !== MORE("~") && m.L.rowOf.get("~/notes/n.txt") !== MORE("~"), "the monitor at step 2: the space's row, the key and the note shown");
  await w.hover("insp-hist:o1");
  await w.frame(mod.point.POINT_DWELL_MS + 20); await w.frame(); await w.frame(40);
  const k = m.L.rowOf.get("~/keep/y.md");
  assert(k !== undefined && !String(k).includes("\u2064more"), `pointed at: less's file back on the tree as its own row, though ~/ is capped (${k})`);
  noErrors(w);
  pass(`(1) step 2's "+N more" (${L.row.get(MORE("~")).name} under ~/, ${L.row.get(MORE("/")).name} under /) never holds / , the way to the space's row (${space.name}), a sensitive file, an alerted one or one the pointer holds (a history process pointed at in the monitor)`);
}

// ---- 2. (the 0.24 s hole at 15.36 s) a ripple's waves letting rows in one after another never hold the list still: the
// rows below move to make room within MOVE_MOST of the first rows coming in, not a render after the last wave
if (on(2)) {
  const RM = await import(modFile("rowmove")), at = T0;
  // (A first picture: src/a.rs and zz.txt in the space; then two processes touch ten new files in ten new folders under
  // src/, 40 ms apart: each one's ripple lets its folder in once it passes src/, its file once it passes the folder.)
  const p1 = picOf(at, [proc("r1", "rg", [["src/a.rs", "read", at - 300]]), proc("c1", "cc", [["src/a.rs", "read", at - 250]], { pid: 301 }), proc("c2", "ld", [["zz.txt", "read", at - 240]], { pid: 302 })],
    [file("src/a.rs", [["r1", "read", 1, at - 300], ["c1", "read", 1, at - 250]]), file("zz.txt", [["r1", "read", 1, at - 200], ["c2", "read", 1, at - 240]])]);
  const at2 = at + 3000, fresh = [], byA = [], byB = [], D = ["ant", "bee", "cow", "dog", "elk", "fox", "gnu", "hen", "ibis", "jay"];
  for (let i = 0; i < 10; i++) { const t = at2 - 420 + i * 40, by = i % 2 ? "c2" : "c1"; fresh.push(file(`src/${D[i]}/f.rs`, [[by, "write", 1, t]])); (i % 2 ? byB : byA).push([`src/${D[i]}/f.rs`, "write", t]); }
  const p2 = picOf(at2, [proc("r1", "rg", [["src/a.rs", "read", at2 - 100]], { places: true }), proc("c1", "cc", byA, { pid: 301, places: true }), proc("c2", "ld", byB, { pid: 302, places: true })],
    [file("src/a.rs", [["r1", "read", 1, at2 - 100]]), file("zz.txt", [["r1", "read", 1, at2 - 90]]), ...fresh], { seq: 2 });
  const w = await treeWorld({ pics: [p1], size: [1920, 1080] }), m = w.monitor();
  const topOf = id => { const n = w.byId(id); return n ? opv(n, "top") : null; };
  const z0 = topOf("row:zz.txt");
  assert(Number.isFinite(z0), "(zz.txt drawn below src/)");
  // (When the list last changed its places (a wave), and whether zz.txt was drawn at its place by then + a render's wait.)
  let lastTake = null, late = [];
  { const mv = m.list.rowMove, t0 = mv.take.bind(mv); mv.take = (r, P, now, same) => { t0(r, P, now, same); lastTake = now; }; }
  w.core.push(p2);
  let first = null, moved = null;
  const t0 = w.h.clock;
  // ((MOD-2C4e) c1 and c2 are new: their touches wait for their cables to land (GROW_MS) first.)
  for (let k = 0; k < 230 && w.h.clock - t0 < 1500 + mod.flow.GROW_MS; k++) {
    await w.frame(8);
    const t = w.h.clock - t0, inNow = fresh.some((_, i) => w.byId(`row:src/${D[i]}`));
    if (inNow && first === null) first = t;
    const z = topOf("row:zz.txt"), want = m.list.places().at.get("zz.txt")?.y;
    if (first !== null && moved === null && Number.isFinite(z) && Math.abs(z - z0) > 1) moved = t;
    if (lastTake !== null && w.h.clock - lastTake > 100 && Number.isFinite(z) && Math.abs(z - want) > 0.5) late.push(`${t} ms: ${z} for ${want}`);
  }
  assert.equal(late.length, 0, `zz.txt drawn at its place within 100 ms of the places' last change (${late.slice(0, 3).join("; ")})`);
  const waits = m.flow?.waiting?.size ?? 0;
  assert(first !== null, `the new folders came in (${fresh.filter((_, i) => w.byId(`row:src/${D[i]}`)).length} of 10)`);
  assert(moved !== null && moved - first <= 150, `the rows below moved to make room ${moved === null ? "never" : `${moved - first} ms`} after the first new rows came in (at most 150 ms: no standing still while the waves come)`);
  assert(fresh.every((_, i) => w.byId(`row:src/${D[i]}`)) && waits === 0, `in the end every new folder drawn, nothing waiting (${waits})`);
  noErrors(w);
  // (rowmove.js alone, drawn only when the places change, as a ripple's waves draw it: one new row every 40 ms. The kept row
  // below moves by the second render past MOVE_MOST of the first new row, though the waves go on; once they stop and one more
  // row comes, the kept rows wait for it again, LATER_MS, and all move together.) ((MOTION-b) Each render as list.js and
  // treedraw.js make it: the timer's arm(), the rows' render (drawing, every row's rowOf), the meters' render.)
  const mv = new RM.RowMove(), place = keys => ({ at: new Map(keys.map((k, i) => [k, { x: 0, y: i * 28, w: 100, h: 26, depth: 1 }])) }), rowsOf = keys => keys.map(key => ({ key, parent: key.startsWith("src/") ? "src" : key === "/" ? null : "/" }));
  const render = (keys, P, now) => { mv.arm(now); mv.drawing(now, "row"); const out = Object.fromEntries(keys.map(k => [k, mv.rowOf(k, P.at.get(k).y, now)])); mv.drawing(now, "meter"); return out; };
  let keys = ["/", "src", "zz.txt"];
  mv.take(rowsOf(keys), place(keys), 0, true);
  render(keys, place(keys), 0);
  let movedAt = null;
  for (let i = 0; i < 10; i++) {
    const now = 1000 + i * 40;
    keys = ["/", "src", ...D.slice(0, i + 1).map(d => `src/${d}`), "zz.txt"];
    const P = place(keys);
    mv.take(rowsOf(keys), P, now, true);
    const got = render(keys, P, now)["zz.txt"];
    if (movedAt === null && (got === null || got.y === P.at.get("zz.txt").y)) movedAt = now - 1000;
  }
  assert(movedAt !== null && movedAt <= 130, `rowmove.js: drawn only at each wave, the kept row moved ${movedAt === null ? "never while the waves went on" : `at ${movedAt} ms`} (the second wave past MOVE_MOST)`);
  // (Quiet, then one more row: the kept row holds for it a render, then all move.)
  const q = 1000 + 10 * 40 + 300, keys2 = [...keys.slice(0, -1), "src/kite", "zz.txt"], P2 = place(keys2);
  render(keys, place(keys), q - 10);
  mv.take(rowsOf(keys2), P2, q, true);
  const hold = render(keys2, P2, q)["zz.txt"], later = render(keys2, P2, q + 70)["zz.txt"];
  assert(hold && hold.y === place(keys).at.get("zz.txt").y, `a new row after a quiet spell: the kept row waits for it a render (${JSON.stringify(hold)})`);
  assert(later === null || later.y === P2.at.get("zz.txt").y, `then it moves with it (${JSON.stringify(later)})`);
  // ((MOTION-b) The move drawn is noted: once it's over, no render is asked for.)
  render(keys2, P2, q + 2000);
  assert.equal(mv.next(q + 2001), null, "then still: no render asked for");
  pass(`(2) a ripple's waves (ten new folders under src/, 40 ms apart) never hold the list still: the rows below moved ${moved - first} ms after the first came in; rowmove.js drawn only at the waves moves the kept rows at ${movedAt} ms (MOVE_MOST ${RM.MOVE_MOST}), and after a quiet spell a new row is waited for again`);
}

// ---- 3. a deleted file's name drawn as the videos draw it (real-wide at 4.0 s: `4913` plain with its ✕; 27 at 17-19 s:
// `old.js` plain in the tree and the files Inspector): no line through it anywhere, its ✕ kind icon at the row's right end
if (on(3)) {
  const at = T0, gone = at - 400;
  const pic = picOf(at, [proc("v1", "vim", [["src/a.rs", "write", at - 300], ["src/4913", "gone", gone]])],
    [file("src/a.rs", [["v1", "write", 1, at - 300]]), { path: "src/4913", did: "gone", last: gone, gone, score: 1, who: [["v1", "gone", 1, gone]] }]);
  const w = await treeWorld({ pics: [pic], history: 300 }), m = w.monitor(), t = w.tree();
  const row = w.byId("row:src/4913");
  assert(row && m.L.row.get("src/4913")?.gone, `the deleted file's row drawn (${m.L.rows.map(r => r.key)})`);
  const inside = n => t.all.filter(x => x !== n && w.ancestors(x, t).includes(n));
  const named = inside(row).find(x => x.kind === "div" && (x.kidsResolved ?? []).some(c => typeof c === "string" && c.includes("4913")));
  assert(named && !op(named, "line_through"), "its name plain in the tree, no line through it");
  assert(inside(row).some(x => op(x, "src")?.[1] === LK.ICON.close), "its ✕ kind icon on its row");
  const frow = w.byId("files-row:src/4913");
  assert(frow, `its row in the files Inspector (${w.ids(x => x.startsWith("files-row:")).join(" ")})`);
  assert(!t.all.some(n => op(n, "line_through")), "nothing crossed out anywhere (the tree, the Inspectors)");
  noErrors(w);
  pass("(3) a deleted file's name drawn plain, as the videos draw it, with its ✕ kind icon on its row; nothing crossed out anywhere");
}

// ---- 4. the comets' heads' outer ring as the videos draw it (manim real_view.py head(): a 2.6 px stroke, its middle 4.5
// px out from the core's edge, 0.9 as bright as its head; real-wide at 4 s), at every head size, the picked one's too; an
// alerted head's red ring there
if (on(4)) {
  const at = T0;
  const pic = picOf(at, [proc("c1", "cargo", [["src/a.rs", "read", at - 300]], { places: true }), proc("r1", "rustc", [["src/b.rs", "write", at - 200]], { parent: "c1", pid: 101, places: true }),
    proc("k1", "cat", [["~/.ssh/key", "read", at - 150]], { pid: 102, places: true })],
  [file("src/a.rs", [["c1", "read", 1, at - 300]]), file("src/b.rs", [["r1", "write", 1, at - 200]])],
  { outside: [file("~/.ssh/key", [["k1", "read", 1, at - 150]], { sensitive: true })], alerts: [{ path: "~/.ssh/key", proc: "k1", at: at - 150 }], unseen: 1 });
  const w = await treeWorld({ pics: [pic] }), m = w.monitor();
  for (let k = 0; k < 60 && !(m.flow?.cables?.length === 3 && m.flow.cables.every(c => c.grown && c.head?.landed)); k++) await w.frame(16);
  const got = [];
  const ringOf = id => {
    const t = w.tree(), core = w.byId(`core:${id}`, t);
    assert(core, `${id}'s head drawn (${w.ids(x => x.startsWith("core:")).join(" ")})`);
    const head = w.ancestors(core, t).find(a => S.idOf(a) === id) ?? w.ancestors(core, t)[0], kids = kidsOf(head);
    const ring = kids.find(n => op(n, "border") && n !== core && opv(n, "size") > opv(core, "size"));
    assert(ring, `${id}: a ring round its head`);
    const R = opv(ring, "size") / 2, bw = opv(ring, "border"), r0 = opv(core, "size") / 2, mid = R - bw / 2 - r0;
    got.push(`${id} ${mid.toFixed(2)}/${bw}`);
    // (Its head's hue and brightness: the core's fill and opacity.)
    return { mid, bw, color: opv(ring, "border_color"), hue: opv(core, "bg"), o: opv(core, "opacity") ?? 1 };
  };
  // (The ring 0.9 as bright as its head: alpha 0.9 a, real_view.py head().)
  for (const id of ["c1", "r1"]) {
    const g = ringOf(id);
    assert(near(g.mid, 4.5, 0.05) && near(g.bw, 2.6, 0.05), `${id}: the ring's middle 4.5 px out from the core, 2.6 px wide (${g.mid.toFixed(2)}, ${g.bw})`);
    assert(g.color === LK.alpha(g.hue, 0.9 * g.o), `${id}: its ring 0.9 as bright as its head, as the videos draw it (${g.color} for ${g.hue} at ${g.o})`);
  }
  const a = ringOf("k1");
  assert(a.color === LK.RED && near(a.mid, 4.5, 0.05), `the alerted head's red ring at the same place (${a.color}, ${a.mid.toFixed(2)})`);
  { const t = w.tree(), core = w.byId("core:k1", t), head = w.ancestors(core, t).find(x => S.idOf(x) === "k1") ?? w.ancestors(core, t)[0];
    const rings = kidsOf(head).filter(n => op(n, "border") && n !== core && opv(n, "size") > opv(core, "size"));
    assert(rings.length === 1, `the alerted head's red ring alone (${rings.map(n => opv(n, "border_color"))})`); }
  // (The one under the pointer (its Inspector row's) and the picked one a third wider, at the same place; the picked one white.)
  await w.hover("insp-proc:r1"); await w.frame(40);
  const hot = ringOf("r1");
  assert(near(hot.bw, 3.4, 0.05) && near(hot.mid, 4.5, 0.05) && hot.color === LK.alpha(hot.hue, 1), `rustc's row under the pointer: its ring 3.4 px wide, at the same place, at full (${hot.bw}, ${hot.mid.toFixed(2)}, ${hot.color})`);
  await w.hover("insp-proc:r1", false);
  S.call(w.root, "event", cx => m.select("circle:c1", cx)); await w.frame(40);
  const pk = ringOf("c1");
  assert(m.sel === "circle:c1" && pk.color === LK.WHITE && near(pk.bw, 3.4, 0.05) && near(pk.mid, 4.5, 0.05), `cargo picked: its ring white, 3.4 px wide, at the same place (${m.sel}, ${pk.color}, ${pk.bw}, ${pk.mid.toFixed(2)})`);
  noErrors(w);
  pass(`(4) every head's ring 2.6 px wide, its middle 4.5 px out from the core and 0.9 as bright as its head as the videos draw it (in tree mode every head is at full: an ended one fades whole, ring and all), the alerted head's red one there too (${got.join("; ")})`);
}

// ---- 5. a busy row's hover list fades its entries over its top and bottom 10 px while entries lie past that edge (video
// 33 at 34-37 s; s33_rows.py draw_list: an entry's alpha falls over 10 px at the list's edges), as Herdr paints gradients:
// a strip in the box's colour, opaque at the edge, clear 10 px in; none at rest at the top
if (on(5)) {
  const TD = await import(modFile("treedraw")), SC = await import(modFile("screen")), at = T0, deps = [];
  for (let i = 0; i < 70; i++) deps.push([`target/debug/deps/lib${"abcdefghij"[i % 10]}${"klmnopqrst"[Math.floor(i / 10)]}.rlib`, "new", at - 3000 + i * 20]);
  const pic = picOf(at, [proc("c1", "cargo", deps, { places: true })], deps.map(([p, k, t]) => file(p, [["c1", k, 1, t]])));
  const w = await treeWorld({ pics: [pic], size: [1800, 1400] }), m = w.monitor();
  for (let k = 0; k < 200 && m.flow?.moving?.(m.flow.now); k++) await w.frame(16);
  const busy = m.L.rows.find(r => r.busy && m.rowBox(r.key));
  assert(busy, `(a busy row on screen: ${m.L.rows.filter(r => r.busy).map(r => r.key)})`);
  const b = m.rowBox(busy.key);
  await w.pointAt({ x: b.x + 30, y: b.y + b.h / 2 }); await w.frame(5);
  assert.equal(m.list.busyOpen, busy.key, "(its hover list open)");
  const G = m.geo, K = m.list.places().pocket, F = 10 * G.text, n = m.list.pocketList().length;
  const strip = (id, edge) => {
    const el = w.byId(id), P = paintOf(el);
    assert(el && P?.kind === "linear", `${id}: a gradient strip (${P?.kind})`);
    assert(near(opv(el, "h"), F, 0.01) && near(opv(el, "w"), K.w, 0.01) && near(opv(el, "top"), edge === "top" ? 0 : K.h - F, 0.01), `${id}: ${F} px tall along the list's ${edge} edge (${opv(el, "top")}, ${opv(el, "w")} x ${opv(el, "h")})`);
    assert(P.from.color === LK.alpha(LK.POPOVER, 0.97) && P.to.color === LK.alpha(LK.POPOVER, 0) && P.from.pct === 0 && P.to.pct === 100 && P.angle === (edge === "top" ? 180 : 0),
      `${id}: the box's colour at the edge, clear ${F} px in (${JSON.stringify([P.angle, P.from, P.to])})`);
    const kids = kidsOf(w.byId("list-pocket")), i = kids.indexOf(el);
    assert(i > kids.indexOf(w.byId("list-pocket-rows")) && (!w.byId("list-pocket-bar") || i < kids.indexOf(w.byId("list-pocket-bar"))), `${id}: over the entries, under the bar`);
  };
  assert(n > 12, `(more entries than the list shows: ${n})`);
  assert(!w.byId("list-pocket-fade-top"), "at rest at the top: no fade there (the newest entry crisp)");
  strip("list-pocket-fade-bottom", "bottom");
  const c = w.byId("map-scroll"), b5 = m.list.entryBox(5), pt = { x: b5.x + 50, y: b5.y + b5.h / 2 };
  const wheel = async dy => { w.fire(c, "on_scroll_wheel", { position: { x: 100 + pt.x, y: 100 + pt.y }, local_position: { ...pt }, modifiers: {}, delta: { x: 0, y: dy } }); await w.frame(); };
  await wheel(-3 * G.rowH);
  assert(m.list.pocketS > 0, `(scrolled: ${m.list.pocketS})`);
  strip("list-pocket-fade-top", "top"); strip("list-pocket-fade-bottom", "bottom");
  await wheel(-100000);
  assert(near(m.list.pocketS, SC.pocketMost(n, G)) && w.byId("list-pocket-fade-top") && !w.byId("list-pocket-fade-bottom"), `at its oldest entry: the top fade alone (${m.list.pocketS})`);
  noErrors(w);
  pass(`(5) a busy row's hover list (${n} entries) fades them over its top and bottom ${F} px while entries lie past an edge: gradient strips in the box's colour over the entries, under the bar; none at rest at the top`);
}

// ---- 6. the process Inspector's wheels (its comet list, its history half) are gestures, as the files Inspector's: a
// picture coming meanwhile waits until they settle; a folder's listing arriving and the search pass's end laid out in
// stages when the latest layout was heavy (as a timer's relayout: relaySoon), the pass's end with the set it made (no
// second pass); the clicks and keys that ask for them laid out at once
if (on(6)) {
  const ST = await import(modFile("stage"));
  const w = await treeWorld({ pics: [crowd(T0, 4, 5, 1)], history: 300 }), m = w.monitor();
  const step = async (n = 1) => { for (let i = 0; i < n; i++) { await S.advance(1); await S.settle(); } };
  const wheelOn = id => { const n = w.byId(id); assert(n?.handlers?.on_scroll_wheel, `(the ${id} part drawn, with its wheel)`); w.fire(n, "on_scroll_wheel", { delta: { x: 0, y: -3 }, modifiers: {} }); };
  // (a) Each wheel a gesture until it settles (SCROLL_SETTLE_MS after its last step): a picture meanwhile held, then taken.
  assert(m.D?.kind === "space" && m.D.list && m.D.hist?.length === 5, `(the process Inspector lists the comets and 5 ended ones: ${m.D?.kind}, ${m.D?.hist?.length})`);
  for (const [id, what] of [["insp-list", "comet list"], ["insp-hist", "history half"]]) {
    await w.frame(400);
    assert(!m.gesture(), `(no gesture going on before the wheel over ${id})`);
    wheelOn(id);
    assert(m.gesture() && m.gestureLeft() > ST.SCROLL_SETTLE_MS - 10, `a wheel over the process Inspector's ${what} is a gesture (${m.gestureLeft()} ms left)`);
    const seq = m.pic.seq;
    w.core.push(crowd(m.now() + 50, 4, 5, seq + 1, true));
    await w.frame(); await w.frame(20);
    assert(m.pic.seq === seq && m.held?.pic.seq === seq + 1, `a picture during the wheel over the ${what} waits (drawn ${m.pic.seq}, held ${m.held?.pic.seq})`);
    for (let k = 0; k < 40 && m.pic.seq === seq; k++) await w.frame(10);
    assert(m.pic.seq === seq + 1 && !m.gesture(), `the picture taken once the ${what}'s wheel settled (${m.pic.seq})`);
  }
  // (Every layout from here on counted, and heavy: the latest layout's wall time 100 ms, as a big space's in Herdr's engine.)
  const rl = m.relayout, rc = m.relayCommit, tl = m.treeLay, log = [], lays = [];
  let heavy = true;
  m.relayout = function (V) { log.push(["at once", V]); const r = rl.call(this, V); if (heavy) this.layWas = 100; return r; };
  m.relayCommit = function (St, cx) { log.push(["staged", St.vis]); const r = rc.call(this, St, cx); if (heavy) this.layWas = 100; return r; };
  m.treeLay = function (pic, now, T, vis, cx) { lays.push(vis); return tl.call(this, pic, now, T, vis, cx); };
  m.layWas = 100;
  const said = () => JSON.stringify(log.map(x => x[0]));
  // (b) A folder closed and opened by hand: each click laid out at once; its listing's arrival in stages, its entries shown.
  // (The fake engine's home the pictures' own: ~/w/sp is no other user's home to it.)
  w.core.home = HOME;
  w.core.dirs[`${SPF}/src`] = [{ name: "never.rs", dir: false }, { name: "bin", dir: true }];
  assert(m.L.row.get("src")?.kind === "dir" && m.L.row.get("src").open, "(src/ open, live)");
  S.call(w.root, "event", cx => { m.toggleRow(m.L.row.get("src"), cx); m.toggleRow(m.L.row.get("src"), cx); });
  assert(log.length === 2 && log.every(x => x[0] === "at once"), `the two clicks laid out at once (${said()})`);
  log.length = 0;
  await S.settle();
  assert(w.core.lsCalls.at(-1) === `${SPF}/src`, `(ls asked: ${w.core.lsCalls})`);
  assert(log.length === 0 && m.staging, `its listing's arrival: nothing laid out at once, a relayout in stages begun (${said()}, staging ${m.staging})`);
  for (let i = 0; i < 40 && m.staging; i++) await step();
  assert(log.length === 1 && log[0][0] === "staged" && m.L.row.get("src/never.rs")?.listed && m.L.row.get("src/bin")?.listed, `then its entries shown by the staged relayout's commit (${said()}; ${m.L.rows.map(r => r.key).join(" ")})`);
  // (c) A key in the search bar laid out at once; a pass going on (as rx.js leaves one past its budget) ending at a tick:
  // laid out in stages with the set it made, no second pass.
  const F = m.filters, fv = F.visible, passes = [];
  F.visible = function (...a) { passes.push(a[3] === true ? "tick" : "afresh"); return fv.apply(this, a); };
  log.length = 0;
  S.call(w.root, "event", cx => F.setText("run1", cx));
  assert(log.length === 1 && log[0][0] === "at once", `a key in the search bar laid out at once (${said()})`);
  const going = () => { F.going = { find: F.good, space: m.space.id, passes: 1 }; log.length = 0; passes.length = 0; lays.length = 0; };
  going();
  S.call(w.root, "event", cx => F.tick(cx));
  const V = F.last, St = m.stage;
  assert(passes.join() === "tick" && log.length === 0 && m.staging && St?.relay && V?.matches === 1 && !F.going, `the pass's end: one pass (${passes}), nothing laid out at once (${said()}), a relayout in stages begun (${m.staging}; ${V?.matches} matching)`);
  // (A timer's relayout wanted between two of its stages: begun again, with the pass's set still.)
  await step();
  S.call(w.root, "event", cx => m.relaySoon(cx));
  for (let i = 0; i < 40 && m.staging; i++) await step();
  assert(St.restarts >= 1 && passes.join() === "tick" && log.length === 1 && log[0][0] === "staged" && log[0][1] === V && lays.at(-1) === V,
    `laid out in stages with the pass's set, begun again by a timer's relayout, no second pass (${St.restarts} restarts; ${passes}; ${said()}; the tree's set the pass's: ${lays.at(-1) === V})`);
  assert(F.last === V, "(the filters' set still the pass's)");
  // (A set handed while a staged relayout goes on (relaySoon's VIS): its new beginning lays out with that set.)
  log.length = 0; passes.length = 0; lays.length = 0;
  S.call(w.root, "event", cx => m.relaySoon(cx));
  await step();
  const V2 = F.visible(m.pic, m.now(), m.T);
  passes.length = 0;
  S.call(w.root, "event", cx => m.relaySoon(cx, ST.RELAY_WHAT, V2));
  for (let i = 0; i < 40 && m.staging; i++) await step();
  assert(passes.length === 0 && log.length === 1 && log[0][1] === V2 && lays.at(-1) === V2, `a set handed during a staged relayout: laid out with it, no pass (${passes}; ${said()})`);
  // (A set handed to a relayout whose task begins later (Herdr may start a task after the turn that spawned it), a layout
  // made at once meanwhile (a click, a key): the staged one makes its own set then, not the older one.)
  log.length = 0;
  let later = null;
  const V3 = F.visible(m.pic, m.now(), m.T);
  passes.length = 0;
  S.call(w.root, "event", cx => { const c = Object.create(cx); c.spawn = fn => { later = fn; return { cancel() {} }; }; m.relaySoon(c, ST.RELAY_WHAT, V3); });
  assert(later && m.staging && m.relayWant?.vis === V3, "(a relayout with its set wanted, its task not begun)");
  S.call(w.root, "event", cx => m.relaySoon(cx));
  assert(m.relayWant?.vis === V3, "a timer's relayout wanted too before that task began: the set kept");
  S.call(w.root, "event", () => m.relayout());
  S.call(w.root, "event", cx => cx.spawn(later));
  for (let i = 0; i < 40 && m.staging; i++) await step();
  assert(log.length === 2 && log[1][0] === "staged" && log[1][1] !== V3 && passes.length === 2, `a layout made at once before the staged one's task began: that one made its own set (${said()}; ${passes})`);
  // (Light work: the pass's end laid out at once with its set; no task to run the stages in: at once with it too.)
  heavy = false; m.layWas = 0; going();
  S.call(w.root, "event", cx => F.tick(cx));
  assert(passes.join() === "tick" && log.length === 1 && log[0][0] === "at once" && log[0][1] === F.last && !m.staging, `light: the pass's end laid out at once with its set (${passes}; ${said()})`);
  heavy = true; m.layWas = 100; going();
  S.call(w.root, "event", cx => { const c = Object.create(cx); c.spawn = () => { throw new Error("no task now"); }; F.tick(c); });
  assert(passes.join() === "tick" && log.length === 1 && log[0][0] === "at once" && log[0][1] === F.last && !m.staging && !m.relayWant, `no task to run the stages in: at once with its set (${passes}; ${said()})`);
  m.relayout = rl; m.relayCommit = rc; m.treeLay = tl; F.visible = fv;
  noErrors(w);
  pass("(6) the process Inspector's comet list's and history half's wheels are gestures (a picture meanwhile waits until they settle); with the latest layout heavy a folder's listing arriving and the search pass's end are laid out in stages, the pass's end with the set it made (no second pass, kept through a timer's relayout beginning it again), light or with no task at once with it; the clicks and the key at once");
}

// ---- 7. Whole Mac's space keeps its own name in the tree's layout (a group head says "Whole Mac"): its folder is /, the
// tree's pinned root, which reads "/" by itself
if (on(7)) {
  const w = await treeWorld({ pics: [crowd(T0, 2, 0, 1)] }), m = w.monitor();
  await w.click("top-tab-name:mac");
  for (let k = 0; k < 20 && !(m.space?.id === "mac" && m.pic?.space?.id === "mac" && m.L?.mode === "tree"); k++) await w.frame(20);
  assert(m.space?.id === "mac" && m.pic?.space?.name === "Init", `(Init shown, the fake engine's picture: ${m.space?.id}, ${m.pic?.space?.name})`);
  const roots = m.L.rows.filter(r => r.depth === 0);
  assert(roots.length === 1 && roots[0].key === "/" && roots[0].pinned && roots[0].name === "/", `one root, the pinned "/" (${roots.map(r => `${r.key}:${r.name}`)})`);
  assert.deepEqual(m.L.spaces.map(s => [s.id, s.name, s.folder]), [["mac", "Init", "/"]], "the layout's space Init by its own name, its folder /");
  noErrors(w);
  pass(`(7) Init's space keeps its own name in the tree's layout ("${m.L.spaces[0].name}"), its root row the pinned "/"`);
}

// ---- 8. the checks M6b found missing on live code (each list rerun on this build on the Cloud Desktop first): the top
// bar's tabs (the shown one lit), another tab's ✕ (that space stopped, comet.open from comet-core's answer, the layout's
// own kept), Whole Mac never a lost space; a click on an engine's fold, a row's "in <folder>", the Group row; the rows
// drawn again once a pulse arrives; the row under the pointer re-pointed after a click
const SP2 = { id: "sp2", index: 2, name: "beta", named: true, folder: `${HOME}/w/beta`, machine: null, branch: null, active: false, status: null, tabs: [{ id: "tab-b", index: 1, name: "1", active: true }] };
if (on(8)) {
  mod.main.forgetHistories?.();
  const w = await world({ spaces: [SP, SP2], pics: [crowd(T0, 2, 0, 1)], history: 300, size: [1920, 1080], opened: ["sp", "sp2"], shared: { "comet.safety": false } });
  await w.frame(5); await w.frame(400);
  const m = w.monitor(), tab = id => w.byId(`top-tab:${id}`);
  // (a) The shown tab lit (raised, its frame green), another plain.
  assert(tab("sp") && tab("sp2"), `(two tabs: ${w.ids(x => x.startsWith("top-tab:"))})`);
  assert(opv(tab("sp"), "bg") === LK.RAISED && opv(tab("sp"), "border_color") === LK.alpha(LK.GREEN, 0.8), `the shown tab lit: raised, its frame green (${opv(tab("sp"), "bg")}, ${opv(tab("sp"), "border_color")})`);
  assert(opv(tab("sp2"), "bg") === LK.CLEAR && opv(tab("sp2"), "border_color") === LK.FRAME_STROKE, `another tab plain (${opv(tab("sp2"), "bg")}, ${opv(tab("sp2"), "border_color")})`);
  // (b) Another tab's ✕: that space stopped (comet.open from comet-core's answer), the layout's own still shown.
  assert(w.h.shared.get("comet.open")?.spaces?.some(s => s.id === "sp2"), "(comet.open lists beta)");
  await w.hover("top-tab:sp2");
  assert(w.byId("top-tab-x:sp2"), "(beta's ✕ under the pointer)");
  await w.click("top-tab-x:sp2");
  await w.frame(); await w.frame(20);
  const open1 = w.h.shared.get("comet.open")?.spaces?.map(s => s.id) ?? [];
  assert(!m.closed && m.space?.id === "sp" && m.pic, `another tab's ✕ leaves the layout's own space shown (${m.space?.id}, closed ${m.closed})`);
  assert(!open1.includes("sp2") && open1.includes("sp"), `beta stopped: comet.open from comet-core's answer (${open1})`);
  // (c) Whole Mac: comet-core's own space, never one Herdr lost.
  const mac = m.nav.spaceOf("mac");
  assert(mac?.id === "mac" && !mac.missing && mac.name === "Init", `Init's record its own, not a lost space (${JSON.stringify(mac)})`);
  noErrors(w);
  pass("(8a) the shown tab lit, another plain; another tab's ✕ stops that space (comet.open from comet-core's answer), the layout's own kept; Init never a lost space");
}
if (on(8)) {
  const at = T0, deps = [];
  for (let i = 0; i < 70; i++) deps.push([`target/debug/deps/lib${"abcdefghij"[i % 10]}${"klmnopqrst"[Math.floor(i / 10)]}.rlib`, "new", at - 3000 + i * 20]);
  const pic = picOf(at, [proc("c1", "cargo", [...deps, ["src/a.rs", "read", at - 200]], { places: true })], [...deps.map(([p, k, t]) => file(p, [["c1", k, 1, t]])), file("src/a.rs", [["c1", "read", 1, at - 200]])]);
  const w = await treeWorld({ pics: [pic], size: [1800, 1100] }), m = w.monitor(), opened = () => w.h.shared.get("comet.tree.open.sp") ?? {};
  for (let k = 0; k < 200 && m.flow?.moving?.(m.flow.now); k++) await w.frame(16);
  const pick = id => S.call(w.root, "event", cx => m.pick({ id }, cx, { click_count: 1 }));
  // (b) A click on a folder the engine folded (busy: it can't open) leaves it as it is; one on a live folder opens or closes it.
  const busy = m.L.rows.find(r => r.busy && r.kind === "dir");
  assert(busy && !busy.canOpen, `(a busy fold: ${m.L.rows.filter(r => r.busy).map(r => r.key)})`);
  pick(busy.id); await w.frame(20);
  assert(!(busy.key in opened()), `a click on the engine's fold opens nothing (${JSON.stringify(opened())})`);
  // (c) A file row's words: its full name (FIXF-2); (FP) the row under the pointer re-pointed after a click, so its words name the
  // next click.
  const hint = r => m.rowHint(r);
  // ((FIXF-2, item 55) re-aimed: a row's words are its full name, as its pill and the videos' hint bar (34 at 14 s) say it.)
  assert(hint(m.L.row.get("src/a.rs")).text === "~/w/sp/src/a.rs", `a row's words: its full name (${hint(m.L.row.get("src/a.rs")).text})`);
  { const b = m.rowBox("src"); assert(b, "(src/'s row on screen)"); await w.pointAt({ x: b.x + 30, y: b.y + b.h / 2 }); await w.frame(5); }
  const top = () => m.hovers.find(h => String(h.el) === "row:src")?.it;
  assert(top()?.key === "src" && hint(top()).click === "close it", `(src/ under the pointer, open: ${top()?.key} ${top() && hint(top()).click}; ${m.hovers.map(h => h.el)})`);
  // (In the click's own turn, as the hint line it draws then reads it.)
  let now = null;
  S.call(w.root, "event", cx => { m.pick({ id: "row:src" }, cx, { click_count: 1 }); const it = top(); now = [it === m.L.row.get("src"), it && hint(it).click]; });
  assert(now[0] && now[1] === "open it", `after the click the row under the pointer is the new layout's at once: its words name the next click (${now})`);
  await w.frame(20);
  // ((MOD-2C4, item 7) A close by hand is a close record ({runs, at}), no longer false.)
  assert("src" in opened() && typeof opened().src === "object" && Array.isArray(opened().src?.runs) && m.L.row.get("src").closed, `(src/ closed by the click: ${JSON.stringify(opened())})`);
  assert(top() === m.L.row.get("src") && hint(top()).click === "open it", `after the click the row under the pointer is the new layout's: its words name the next click (${top() === m.L.row.get("src")}, ${top() && hint(top()).click})`);
  // (d) The Group row in Settings › Map writes comet.try.group, the map regrouped.
  const SW = await import(modFile("settings")), g0 = SW.SettingsWindow.prototype.groupRow.call({});
  assert(g0.id === "group" && g0.on === true, `(the Group row on: ${JSON.stringify([g0.id, g0.on])})`);
  S.call(w.root, "event", cx => g0.act(cx)); await w.frame(20);
  const g1 = SW.SettingsWindow.prototype.groupRow.call({});
  assert(w.h.shared.get("comet.try")?.group === false && g1.on === false, `its click writes comet.try.group off (${JSON.stringify(w.h.shared.get("comet.try"))})`);
  S.call(w.root, "event", cx => g1.act(cx)); await w.frame(20);
  assert(w.h.shared.get("comet.try")?.group === true, "and on again");
  noErrors(w);
  pass("(8b) a click on the engine's fold opens nothing; a row's words are its full name (FIXF-2: as its pill); after a click the row under the pointer is the new layout's (\"open it\" once closed); the Group row writes comet.try.group");
}
if (on(8)) {
  // (c) A row touched again: its light waits for its pulse (the ripple to it); once that has arrived the rows are drawn
  // again (flowNext), the row lit.
  const at = T0;
  const P = (t, seq, did) => picOf(t, [proc("r1", "rg", [["src/a.rs", did, t - 5]], { places: true }), proc("c1", "cc", [["zz.txt", "read", at - 250]], { pid: 301, places: true })],
    [file("src/a.rs", [["r1", did, 1, t - 5]]), file("zz.txt", [["c1", "read", 1, at - 250]])], { seq });
  const w = await treeWorld({ pics: [P(at, 1, "read")] }), m = w.monitor();
  for (let k = 0; k < 200 && (m.flow?.moving?.(m.flow.now) || m.flow?.lightWaits?.(m.flow.now)?.size); k++) await w.frame(16);
  const shows = [], fr = m.flowRowsShow;
  m.flowRowsShow = function (...a) { shows.push(w.h.clock); return fr.apply(this, a); };
  w.core.push(P(m.now() + 10, 2, "write"));
  let waited = false, arrived = null;
  for (let k = 0; k < 150 && arrived === null; k++) {
    await w.frame(8);
    const on = m.flow.lightWaits(m.flow.now).has("src/a.rs");
    if (on) { waited = true; shows.length = 0; } else if (waited) arrived = w.h.clock;
  }
  assert(waited && arrived !== null, `(src/a.rs's light waited for its pulse, then it arrived: ${waited}, ${arrived})`);
  for (let k = 0; k < 3; k++) await w.frame(16);
  assert(shows.length > 0, `once the pulse arrived the rows were drawn again (${shows.length} redraws after it)`);
  m.flowRowsShow = fr;
  noErrors(w);
  pass(`(8c) a row's light waits for its pulse; once that has arrived the rows are drawn again (${shows.length} redraws)`);
}
