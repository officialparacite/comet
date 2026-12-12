// Part FIX (round 2's last fix pass: fix-briefing.md, after-m7-list.md): (0) the line between live and history fixed
// in the middle of each Inspector, columns and slide-outs alike, a slide landing on the history stack's top where its rows
// sit at their half's bottom; (1) the safety limit's step 2 never folds `/`, the way to the space's row (a chain's head
// too), a folder holding a sensitive or alerted file, or a row the pointer holds; (2) the 0.24 s hole: rows a ripple
// opens show as it reaches them, never a list cut short; (3) a deleted file's name drawn plain, as the videos draw it
// (its ✕ kind icon says it); (4) the comets' heads' outer ring 4.5 px outside the core; (5) the busy row's hover list
// fades its rows over its top and bottom 10 px; (6) the process Inspector's wheels are gestures, a listing's arrival and
// the search pass's end relaid in stages; (7) Whole Mac's space keeps its name (no "/" rename); (8) the checks M6b found
// missing on live code (the top bar's tabs, the … menu, Kinds, a stopped space, Whole Mac lost; ROOTS order, pick()'s
// canOpen guard, rowHint's "in <folder>", the Group row's click; flowNext's redraw; re-pointing after a click).
// Made-up pictures (names and paths made up) on the real mod in the strict stub; each section fails on the base (merge-r2c
// c62dd9b) or on a planted bug (tests/mod/muts-fix.json).
//   node tests/mod/fix.mjs          (FIX_ONLY=N: one section; COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, op, opv, text, loadMod, modFile } from "./harness.mjs";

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
  ended: o.ended ?? null, count: o.count ?? 1, at: o.at ?? files.at(-1)?.[0] ?? null, files: files.map(f => [f[0], 1, f[2]]), terminal: o.terminal ?? "t9", pid: o.pid ?? 100 });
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
