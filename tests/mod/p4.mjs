// Polish part P4 (round 2): the motion bugs part VR5 found in the real app (compare-cloud/r2b/findings.md), each checked
// on the real mod in the strict stub with Herdr's native motion modelled (a row's top on its spring, opacity transitions:
// v0.1.21 apply_motion, as screen.js Glide solves it). Each section fails on M6's checkpoint 5aedcb1 (or on a planted bug:
// tests/mod/muts-p4.json). Made-up names only; section 3 plays three of the round 2 reel's pictures (its fixture, or the
// reel folder P4_REEL names).
//   node tests/mod/p4.mjs        (P4_ONLY=N: one section; COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { world, S, op, opv, text, loadMod, modFile } from "./harness.mjs";

const ONLY = process.env.P4_ONLY ? Number(process.env.P4_ONLY) : null;
let section = 0, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const mod = await loadMod(), main = mod.main;
const TD = await import(modFile("treedraw"));

// ---- made-up places and pictures (merge-r2b's shapes): a space "sp" at ~/w/sp, its processes and files ----------------
const T0 = 1_800_000_000_000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const herdrSpace = (id, name, folder) => ({ id, index: 1, name, named: true, folder, machine: null, branch: null, active: true, status: null,
  tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF);
const proc = (id, name, files, o = {}) => ({ id, name, argv: [name, ...(o.args ?? [])], parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? T0 - 5000,
  ended: o.ended ?? null, count: 1, at: files.at(-1)?.[0] ?? null, files: files.map(f => [f[0], 1, f[2]]), terminal: o.terminal ?? "t9", pid: o.pid ?? 100 });
const file = (path, who) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who });
const picOf = (seq, at, procs, files, outside = []) => ({ comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP, always: false, open: true },
  procs, files, outside, alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
// A: cargo reads src/a..f.rs. B (1 s on): rift also makes 20 files in $TMPDIR/undo/ (rows above the space's: "$" sorts first).
// C (2 s on): rift's files gone (deleted, then their rows' life), cargo reads 8 outputs in target/debug/build/x/ (rows below).
const SRC = ["a", "b", "c", "d", "e", "f"].map(n => `src/${n}.rs`), UNDO = Array.from({ length: 20 }, (_, i) => `$TMPDIR/undo/p${String(i).padStart(2, "0")}.diff`);
const OUTS = Array.from({ length: 8 }, (_, i) => `target/debug/build/x/out${i}`);
const sceneA = (at = T0) => {
  const c = proc("c1", "cargo", SRC.map((p, i) => [p, "read", at - 400 + i]));
  return picOf(1, at, [c], SRC.map((p, i) => file(p, [["c1", "read", 1, at - 400 + i]])));
};
const sceneB = (at = T0 + 1000) => {
  const c = proc("c1", "cargo", SRC.map((p, i) => [p, "read", at - 1400 + i])), r = proc("r1", "rift", UNDO.map((p, i) => [p, "new", at - 300 + i]), { pid: 101 });
  return picOf(2, at, [c, r], SRC.map((p, i) => file(p, [["c1", "read", 1, at - 1400 + i]])), UNDO.map((p, i) => file(p, [["r1", "new", 1, at - 300 + i]])));
};
const sceneC = (at = T0 + 2000) => {
  const c = proc("c1", "cargo", [...SRC.map((p, i) => [p, "read", at - 2400 + i]), ...OUTS.map((p, i) => [p, "write", at - 200 + i])]);
  return picOf(3, at, [c, proc("r1", "rift", [], { pid: 101, running: false, ended: at - 500 })], [...SRC.map((p, i) => file(p, [["c1", "read", 1, at - 2400 + i]])),
    ...OUTS.map((p, i) => file(p, [["c1", "write", 1, at - 200 + i]]))]);
};
const treeWorld = async (o = {}) => {
  main.forgetHistories?.();
  const w = await world({ spaces: [SP], pics: o.pics ?? [sceneA()], history: o.history ?? 300, size: o.size ?? [1800, 1100],
    shared: { "comet.safety": false, ...(o.shared ?? {}) } });
  await w.frame(5);
  for (let i = 0; i < 120 && w.monitor().flow?.moving?.(w.monitor().flow.now); i++) await w.frame(16);
  await w.frame(1200);
  return w;
};

// ---- Herdr's native motion, modelled (v0.1.21 materialize.rs apply_motion; gpui-base motion::spring, damping 1): a new
// element takes its first value at once; a later target springs (top: ROW_SPRING) or transitions (opacity: its policy,
// linear) from where it is drawn then, keeping its speed. Fed each render's rows (tree-rows' children, by id).
class Motion {
  constructor() { this.el = new Map(); this.w = 2 * Math.PI * 1000 / TD.ROW_SPRING.response; }
  topAt(m, t) { const s = Math.max(0, t - m.at) / 1000; return m.to + (m.c1 + m.c2 * s) * Math.exp(-this.w * s); }
  speedAt(m, t) { const s = Math.max(0, t - m.at) / 1000; return (m.c2 - this.w * (m.c1 + m.c2 * s)) * Math.exp(-this.w * s); }
  opAt(o, t) { if (!(o.dur > 0)) return o.to; const k = Math.max(0, Math.min(1, (t - o.at - o.delay) / o.dur)); return o.from + (o.to - o.from) * k; }
  see(nodes, t) {
    const seen = new Set();
    nodes.forEach((n, z) => {
      const id = S.idOf(n), y = opv(n, "top") ?? 0, o = opv(n, "opacity") ?? 1, tr = (n.ops ?? []).find(x => x[0] === "transition" && x[1] === "opacity")?.[2];
      const spring = (n.ops ?? []).some(x => x[0] === "spring" && x[1] === "top"), m = this.el.get(id);
      seen.add(id);
      if (!m) { this.el.set(id, { id, z, h: opv(n, "h") ?? 0, top: { to: y, c1: 0, c2: 0, at: t }, op: { from: o, to: o, at: t, dur: 0, delay: 0 }, name: text(n) }); return; }
      m.z = z; m.h = opv(n, "h") ?? m.h;
      if (y !== m.top.to) { if (spring) { const x = this.topAt(m.top, t), v = this.speedAt(m.top, t), c1 = x - y; m.top = { to: y, c1, c2: v + this.w * c1, at: t }; } else m.top = { to: y, c1: 0, c2: 0, at: t }; }
      if (o !== m.op.to) { const dur = typeof tr === "number" ? tr : tr?.duration ?? 0; m.op = { from: this.opAt(m.op, t), to: o, at: t, dur, delay: tr?.delay ?? 0 }; }
    });
    for (const id of [...this.el.keys()]) if (!seen.has(id)) this.el.delete(id);
  }
  at(t) { return [...this.el.values()].map(m => ({ id: m.id, key: m.id.slice(4), z: m.z, y: this.topAt(m.top, t), h: m.h, o: this.opAt(m.op, t), to: m.op.to, name: m.name, v: this.speedAt(m.top, t) / 1000, goal: m.top.to })); }
}
// The list's rows as drawn: tree-rows' row elements.
const rowEls = w => kidsOf(w.byId("tree-rows")).filter(n => (S.idOf(n) ?? "").startsWith("row:"));
// CHANGE() (a picture handed to the monitor), then the list's rows over MS, every STEP ms: CHECK(rows as drawn then, t,
// the layouts before and after) on each. The motion is seen from the rows drawn before the change on.
const watch = async (w, change, ms, check, step = 8) => {
  const M = new Motion(), m = w.monitor(), A = m.L;
  M.see(rowEls(w), w.h.clock);
  change();
  for (let t = 0; t <= ms; t += step) {
    await w.frame(t ? step : 1);
    M.see(rowEls(w), w.h.clock);
    check(M.at(w.h.clock), t, A, m.L);
  }
};

// Rows drawn over each other at T: pairs of rows both showing (opacity over 0.1) whose boxes overlap by over 2 px, but
// for a row coming in or leaving (BACK) with another such row or with the row above it that stays (ANCHOR: it unfolds out
// from under it, or folds back under it, as the reference's rows do).
// ((M7) A row kept in both but out of order (it changed its place among the rows kept: P2's order sends a folder turning
// gray below the live rows) comes in and leaves as a new row and a gone one do, and anchors no fold: the kept rows
// outside a longest run of them in the same order in both, found here by plain dynamic programming.)
const movedOf = (A, B) => {
  const b = (B?.rows ?? []).map(r => r.key), pos = new Map(b.map((k, i) => [k, i]));
  const seq = (A?.rows ?? []).map(r => r.key).filter(k => pos.has(k)), n = seq.length, len = new Array(n).fill(1), prv = new Array(n).fill(-1);
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (pos.get(seq[j]) < pos.get(seq[i]) && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prv[i] = j; }
  let best = -1;
  for (let i = 0; i < n; i++) if (best < 0 || len[i] > len[best]) best = i;
  const keep = new Set();
  for (let i = best; i >= 0; i = prv[i]) keep.add(seq[i]);
  return new Set(seq.filter(k => !keep.has(k)));
};
const anchorsOf = (A, B) => {
  const a = (A?.rows ?? []).map(r => r.key), b = (B?.rows ?? []).map(r => r.key), inA = new Set(a), inB = new Set(b), out = new Map(), mv = movedOf(A, B);
  let up = null;
  for (const k of b) { if (inA.has(k) && !mv.has(k)) up = k; else out.set(k, up); }
  up = null;
  for (const k of a) { if (inB.has(k) && !mv.has(k)) up = k; else out.set(k, up); }
  return out;
};
// ((MOTION-b) The owner's video 35 (real_view3.py layout3) overlaps rows on their way while one of them is faint: a row
// coming in passes over its folder's rows above it out of its folder, a row going over those it crosses into its folder,
// a row out of order (MOVED: kept, it glides) across the rows between. Those overlaps are motion.mjs's to check (sections
// 1-2: no brighter than layout3's own at every 8 ms, Herdr's motion modelled strictly); here: kept rows never over each
// other (they move at once on one spring, keeping their order).)
function overlaps(rows, anchor, back, moved = new Set()) {
  const vis = rows.filter(r => r.o > 0.1).sort((a, b) => a.y - b.y), out = [];
  for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length && vis[j].y < vis[i].y + vis[i].h - 2; j++) {
    const a = vis[i], b = vis[j];
    if (moved.has(a.key) || moved.has(b.key) || back.has(a.key) || back.has(b.key)) continue;
    if ((back.has(a.key) && back.has(b.key)) || (back.has(a.key) && anchor.get(a.key) === b.key) || (back.has(b.key) && anchor.get(b.key) === a.key)) continue;
    out.push(`${a.key || "(space)"} (o ${a.o.toFixed(2)}) and ${b.key || "(space)"} (o ${b.o.toFixed(2)}) ${Math.round(a.y + a.h - b.y)} px`);
  }
  return out;
}
// The change from layout A to B: the rows coming in and leaving. ((MOTION-b) Not the rows out of order: kept rows now.)
const backOf = (A, B) => { const a = new Set((A?.rows ?? []).map(r => r.key)), b = new Set((B?.rows ?? []).map(r => r.key)), s = new Set();
  for (const k of a) if (!b.has(k)) s.add(k); for (const k of b) if (!a.has(k)) s.add(k); return s; };
// The holes in the list down to the space row at T: a gap over three rows between rows showing (opacity over 0.02) or
// given their fade in, above the space row's top as drawn (or the viewport's bottom), that nothing closes: the row under
// it still, on its place. (The fine burst's collapse was 22 rows standing open; a ripple's waves opening the list one
// after another leave up to two rows open for a frame or two while their rows start out at 0.) ((MOTION) Rows going
// fade out in place before the rows below glide up, and rows coming in fade in once the rows below have made room: a
// gap that the rows under it are closing (or opening for rows about to show) is the motion, not a hole.)
const still = r => !(Math.abs(r.v ?? 0) > 0.02) && !(Math.abs((r.goal ?? r.y) - r.y) > 0.5);
// (MOTION: "over three rows" counts rows missing: three rows' pitch plus the gap between two boxes, as motion.mjs.)
function holes(rows, spaceKey, bottom, rowH, boxH = rowH) {
  const sp = rows.find(r => r.key === spaceKey), end = Math.min(bottom, sp ? sp.y : bottom), vis = rows.filter(r => (r.o > 0.02 || r.to > 0.5) && r.y < end).sort((a, b) => a.y - b.y), out = [];
  const most = 3 * rowH + (rowH - boxH) + 1;
  let reach = vis.length ? vis[0].y : end;
  for (const r of vis) { if (r.y - reach > most && still(r)) out.push(`${Math.round(r.y - reach)} px above ${r.key || "(space)"}`); reach = Math.max(reach, r.y + r.h); }
  if (sp && sp.y < bottom && end - reach > most && still(sp)) out.push(`${Math.round(end - reach)} px above the space row`);
  return out;
}
const spaceKeyOf = L => (L?.rows ?? []).find(r => r.space != null && !r.pinned)?.key;
const hasRoots = L => (L?.rows ?? []).some(r => r.pinned) && (L?.rows ?? []).filter(r => r.space != null && !r.pinned).length === 1;

// ---- 1. (item 1, the fine burst 14.8-15.2) no row is ever drawn over another: rows coming in above the space's (a folder
// ---- of 20 new files) and leaving again while new rows come in below; every 8 ms for 0.9 s after each picture -------
if (on()) {
  const w = await treeWorld(), m = w.monitor();
  for (const [pic, what] of [[sceneB(), "20 rows come in above the space's"], [sceneC(), "they leave, 8 rows come in below"]]) {
    const bad = [];
    let came = 0;
    await watch(w, () => w.core.push(pic), 900, (rows, t, A, B) => {
      const anchor = anchorsOf(A, B), back = backOf(A, B);
      came = Math.max(came, back.size);
      // (A row coming in or leaving while it's on its way is drawn over the kept rows: after them in tree-rows.)
      // ((MOTION-b) As layout3 draws its rows (oldest first, a new one on top), the owner's video 35: P4 and MOTION drew
      // them behind.)
      const order = rows.slice().sort((a, b) => a.z - b.z), lastKept = order.map(r => !back.has(r.key) && r.o > 0.99).lastIndexOf(true);
      if (t < 200 && lastKept >= 0 && order.slice(0, lastKept).some(r => back.has(r.key) && r.o < 0.99)) bad.push(`${t} ms: a row on its way drawn under the rest`);
      // (A coming row is drawn at 0 first (it starts out a render later); a leaving one fades to 0 once the layout moves.)
      const inB = new Set((B?.rows ?? []).map(r => r.key));
      for (const r of rows) {
        if (t <= 40 && back.has(r.key) && inB.has(r.key) && r.to > 0) bad.push(`${t} ms: ${r.key} comes in drawn at ${r.to}`);
        if (t >= 90 && back.has(r.key) && !inB.has(r.key) && r.to > 0) bad.push(`${t} ms: ${r.key} leaves drawn at ${r.to}`);
      }
      if (process.env.P4_DBG && t % 80 === 0) console.log(t, rows.filter(r => r.o > 0.1).sort((a, b) => a.y - b.y).map(r => `${(r.key || "sp").slice(-12)}@${Math.round(r.y)}`).join(" "));
      for (const x of overlaps(rows, anchor, back, movedOf(A, B))) bad.push(`${t} ms: ${x}`);
    });
    assert(came >= 8, `${what}: rows came and went (${came})`);
    // (Then every row placed is drawn at its place at full strength: nothing left at 0 or away from its place.)
    const P = m.list.places(), stuck = rowEls(w).filter(n => { const k = S.idOf(n).slice(4), p = P.at.get(k); return !p || Math.abs((opv(n, "top") ?? 0) - p.y) > 0.5 || (opv(n, "opacity") ?? 1) < 1; });
    assert.equal(stuck.length, 0, `${what}: rows left on their way after 0.9 s: ${stuck.slice(0, 3).map(n => S.idOf(n)).join(", ")}`);
    assert.equal(bad.length, 0, `${what}: rows drawn over each other (${bad.length}): ${bad.slice(0, 3).join("; ")}`);
    noErrors(w);
  }
  pass("(P4, item 1; MOTION; MOTION-b) kept rows never over each other, rows coming in drawn at 0 first, rows going at 0 once the list moves, rows on their way drawn over the kept rows as layout3 draws them, all at rest after 0.9 s (Herdr's motion modelled every 8 ms; their overlaps against layout3's own: motion.mjs)");
}

// ---- 2. (item 2, the fine burst at 15.24) the tree never collapses: `/` and the space row stay in every layout, and
// ---- while rows leave above the space row and new ones come in below, no hole opens in the list above it -------------
if (on()) {
  const w = await treeWorld(), m = w.monitor();
  assert(hasRoots(m.L), "at the start: `/` and one space row");
  w.core.push(sceneB());
  await w.frame(1);
  // ((MOTION) Frames as the app draws them, so B's rows have shown before C comes.)
  for (let i = 0; i < 80; i++) await w.frame(16);
  assert(hasRoots(m.L), "with $TMPDIR's rows: `/` and one space row");
  const G = m.list.geo(), bad = [], key = spaceKeyOf(m.L);
  await watch(w, () => w.core.push(sceneC()), 900, (rows, t, A, B) => {
    assert(hasRoots(B), `${t} ms: \`/\` and one space row`);
    for (const x of holes(rows, key, G.tree.h, G.rowH, G.boxH)) bad.push(`${t} ms: ${x}`);
  });
  assert.equal(bad.length, 0, `a hole in the list above the space row (${bad.length}): ${bad.slice(0, 3).join("; ")}`);
  noErrors(w);
  pass("(P4, item 2) `/` and the space row stay in every layout, and no hole stands open above the space row while rows leave above it and come in below (the rows below close the gap the rows going leave)");
}

// ---- 1b. (items 1 and 2 on the round 2 reel: the pictures the rig's fine run took at 13.5, 14.3 and 14.7 s) $TMPDIR/
// ---- opens 36 rows above `~/` (14.3), then folds while build/ opens below the space (14.7): no row over another, no hole
// (The three pictures, as the reel has them (engine E9b's replay of tests/fixtures/mac-scene.jsonl.gz, its paths where the
// videos have them): tests/fixtures/reel-r2-134-142-146.json.gz; P4_REEL: a reel folder of NNN.json instead.)
const REEL = process.env.P4_REEL ?? null, FIXED = join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "reel-r2-134-142-146.json.gz");
const reelRaw = i => REEL ? JSON.parse(readFileSync(join(REEL, `${String(i).padStart(3, "0")}.json`), "utf8")) : JSON.parse(gunzipSync(readFileSync(FIXED)).toString("utf8"))[[134, 142, 146].indexOf(i)];
const reelPic = (i, at) => {
  const P = reelRaw(i), d = at - P.at;
  const shift = o => Array.isArray(o) ? o.map(shift) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shift(v)])) : typeof o === "number" && Math.abs(o - P.at) < 30 * 86400000 ? o + d : o;
  return { ...shift(P), seq: i + 1, at, comet: 1, kind: "picture" };
};
if (on()) {
  if (REEL ? !existsSync(join(REEL, "146.json")) : !existsSync(FIXED)) console.log(`SKIP: the round 2 reel's pictures (${REEL ?? FIXED}) aren't here`);
  else {
    main.forgetHistories?.();
    const RS = { ...herdrSpace("sp3f1c9a7e5b2d4f6081a3c5e7d9b1f2a4", "rift", "/Users/me/Repos/rift") };
    const w = await world({ spaces: [RS], pics: [], history: 300, size: [2016, 1085], shared: { "comet.safety": false } });
    w.core.e8 = true;
    const m = w.monitor();
    w.core.push(reelPic(134, w.h.clock));
    await w.frame(5); await w.frame(1500);
    const G = m.list.geo();
    for (const i of [142, 146]) {
      const bad = [];
      let key = spaceKeyOf(m.L);
      if (process.env.P4_DBG) { const mv = m.list.rowMove, t0 = mv.take.bind(mv); mv.take = (r, P, now, same, L) => { t0(r, P, now, same, L); console.log(`take @${now - w.h.clock} placed ${r.length} enter ${mv.enter.size} due ${mv.due - now}`); }; }
      await watch(w, () => w.core.push(reelPic(i, w.h.clock)), 900, (rows, t, A, B) => {
        if (process.env.P4_DBG && i === 142 && t <= 240 && t % 16 === 0) console.log(t, rows.filter(r => /^(~|\$TMPDIR|\$TMPDIR\/rift-(gone|test|real)[^/]*)$/.test(r.key)).map(r => `${r.key.slice(-14)}@${Math.round(r.y)}/o${r.o.toFixed(2)}`).join(" "));
        assert(hasRoots(B), `picture ${i}, ${t} ms: \`/\` and one space row`);
        for (const x of overlaps(rows, anchorsOf(A, B), backOf(A, B), movedOf(A, B))) bad.push(`${t} ms: ${x}`);
        for (const x of holes(rows, key, G.tree.h, G.rowH, G.boxH)) bad.push(`${t} ms: ${x}`);
      });
      assert.equal(bad.length, 0, `picture ${i}: rows over each other or a hole (${bad.length}): ${bad.slice(0, 3).join("; ")}`);
      noErrors(w);
    }
    pass("(P4, items 1 and 2) the round 2 reel's pictures 134, 142, 146 (the rig's fine run): $TMPDIR's 36 rows come in above `~/` and fold back while build/ opens below the space, no kept row drawn over another (MOTION-b: rows on their way, motion.mjs), no hole above the space row, `/` and the space row in every layout");
  }
}
// ---- 4. (item 4, the hint bar; checklist 55, 59) the idle hint opens with the videos' words at each width; resting on a
// ---- row shows its full name while the safety limit's words stay at the line's right end ------------------------------
if (on()) {
  const hintText = w => text(w.byId("comet-hint"));
  for (const [size, tier, want] of [[[1800, 1100], "wide", "scroll \u2195the listhovera row: its full name here"], [[1200, 900], "medium", "scroll \u2195the listhovera strip to slide its Inspector out"],
    [[700, 800], "narrow", "scroll \u2195the listhovera strip to slide its Inspector out"]]) {
    const w = await treeWorld({ size }), m = w.monitor();
    assert.equal(m.geo.tier, tier, `(${size[0]} px: ${tier})`);
    assert(hintText(w).startsWith(want), `${tier}: the idle hint opens with the video's words (${hintText(w).slice(0, 90)})`);
    noErrors(w);
  }
  // (The safety limit steps in while the pointer rests on a row: the row's full name on the left, the limit's words right.)
  const w = await treeWorld({ shared: { "comet.safety": true } }), m = w.monitor(), key = "src/a.rs", b = m.rowBox(key);
  await w.pointAt({ x: b.x + 40, y: b.y + b.h / 2 });
  await w.frame(50);
  const full = TD.pillName(m.L.row.get(key));
  assert(hintText(w).includes(full), `resting on ${key}: its full name in the hint bar (${hintText(w).slice(0, 80)})`);
  m.safeStep(1, null);
  m.showHint?.(true);
  await w.frame(20);
  const sw = w.byId("hint-safety");
  assert(sw && text(sw) === mod.main.SAFE_WORDS[1], `the safety limit's words at the right end (${sw && text(sw)})`);
  assert(text(w.byId("hint-text") ?? w.byId("comet-hint")).includes(full) && !text(w.byId("hint-text") ?? w.byId("comet-hint")).includes(mod.main.SAFE_WORDS[1]), `and the row's name stays on the left, not the limit's words (${hintText(w).slice(0, 90)})`);
  // ((FIXF-2) re-aimed: the pointer still over comet (it moves a little each second): with no move for 5 s any hover's
  // words go back to the idle line (the pointer may have left the window), which isn't what this checks.)
  const rootMove = () => w.fire(w.byId("comet"), "on_mouse_move", { position: { x: 5, y: 5 }, local_position: { x: 5, y: 5 }, modifiers: {} });
  for (let i = 0; i < 7; i++) { await w.frame(1000); rootMove(); }
  await w.frame(0);
  assert(text(w.byId("hint-text") ?? w.byId("comet-hint")).includes(full), "still the row's name after the note's time");
  noErrors(w);
  pass("(P4, item 4) the idle hint opens with the videos' words (wide: \"scroll \u2195 the list \u00b7 hover a row: its full name here\"; below wide: \"\u2026 hover a strip to slide its Inspector out\"); resting on a row shows its full name while the safety limit's words stay at the right end");
}
// ---- 5. (item 5, checklist 22-23) a lit row's meter runs down between pictures without steps (Herdr's motion modelled:
// ---- a width transition or spring), to its row's end; the dying bulb's loops still on its meter near the end --------
if (on()) {
  const DR = await import(modFile("draw"));
  const w = await treeWorld(), m = w.monitor(), key = "src/f.rs";
  // (cargo reads it again: its life renewed, a new meter, watched from its first render on.)
  const again = sceneA(m.now());
  again.seq = 5;
  w.core.push(again);
  for (let i = 0; i < 20 && m.pic?.seq !== 5; i++) await w.frame(5);
  const r = m.L.row.get(key);
  assert(r?.meter > 0.9 && Number.isFinite(r.ends), `(${key} lit again, its end known: ${r?.meter})`);
  const meterOf = () => w.ids(x => x.startsWith(`meter:${r.id}~list`)).map(id => w.byId(id))[0] ?? null;
  // (The modelled width: a width transition runs linearly from where it is to its target; a spring as Glide's.)
  const Wsp = 2 * Math.PI * 1000 / DR.METER_SPRING.response;
  let st = null;
  const see = (n, t) => {
    const id = S.idOf(n), to = opv(n, "w"), tr = (n.ops ?? []).find(x => x[0] === "transition" && x[1] === "width")?.[2], sp = (n.ops ?? []).some(x => x[0] === "spring" && x[1] === "width");
    const at = q => !st ? to : st.tr ? st.from + (st.to - st.from) * Math.max(0, Math.min(1, (q - st.at) / st.tr)) : st.to + (st.c1 + st.c2 * (q - st.at) / 1000) * Math.exp(-Wsp * (q - st.at) / 1000);
    if (!st || st.id !== id) { st = { id, to, from: to, at: t, tr: 0, c1: 0, c2: 0 }; return; }
    if (to === st.to) return;
    const x = at(t);
    st = tr?.duration ? { id, to, from: x, at: t, tr: tr.duration } : sp ? { id, to, at: t, tr: 0, c1: x - to, c2: Wsp * (x - to) } : { id, to, from: to, at: t, tr: 0, c1: 0, c2: 0 };
    st.val = at;
  };
  const widthAt = t => !st ? null : st.tr ? st.from + (st.to - st.from) * Math.max(0, Math.min(1, (t - st.at) / st.tr)) : st.to + (st.c1 + st.c2 * (t - st.at) / 1000) * Math.exp(-Wsp * (t - st.at) / 1000);
  const ws = [];
  for (let t = 0; t <= 2000; t += 40) { await w.frame(t ? 40 : 1); const n = meterOf(); if (n) see(n, w.h.clock); ws.push(widthAt(w.h.clock)); }
  // (From its run-down's start: a render after the meter is first drawn (life.js LATER_MS), so from the third sample on.)
  const steps = ws.slice(1).map((x, i) => ws[i] - x).slice(2), mean = steps.reduce((a, b) => a + b, 0) / steps.length;
  assert(mean > 0.3, `the meter runs down (${mean.toFixed(2)} px a 40 ms step)`);
  const off = steps.filter(d => !(d > 0.6 * mean && d < 1.6 * mean));
  assert.equal(off.length, 0, `it runs down steadily, no steps: every 40 ms ${mean.toFixed(2)} px (off: ${off.slice(0, 6).map(d => d.toFixed(2)).join(", ")})`);
  const n = meterOf(), tr = (n.ops ?? []).find(x => x[0] === "transition" && x[1] === "width")?.[2];
  assert(tr?.easing === "linear" && Math.abs(m.now() + tr.duration - (st.at + tr.duration) - (m.now() - st.at)) < 1 && Math.abs(st.at + tr.duration - (r.ends - m.now() + w.h.clock)) < 400, `to its row's end, on a linear transition (${JSON.stringify(tr)})`);
  // (Its last moments: the dying bulb's loops on the meter's life div, as on the row's.)
  const F = m.lifeU?.flicker ?? 1500;
  await w.frame(Math.max(0, Math.round(r.ends - m.now() - F / 2)));
  const walk = (x, out = []) => { if (!x || typeof x !== "object") return out; out.push(x); for (const k of kidsOf(x)) walk(k, out); return out; };
  const life = n2 => kidsOf(n2).find(k => S.idOf(k) === `life:${key}`);
  const loops = n2 => walk(n2).flatMap(x => (x.ops ?? []).filter(o => o[0] === "loop")).length;
  const ml = life(meterOf()), rl = life(w.byId(`row:${key}`));
  assert(ml && rl && loops(rl) > 0 && loops(ml) === loops(rl), `dying: the bulb's loops on its meter as on its row (${loops(ml)}, ${loops(rl)})`);
  noErrors(w);
  pass("(P4, item 5) a lit row's meter runs down to its row's end on a linear width transition, no steps between pictures (modelled every 40 ms for 2 s); a touch draws a new one; the dying bulb's loops still on it at its end");
}
// ---- 6. (item 3, guard) a picture that ends a process, taken while the safety limit's step 1 is on: the process leaves
// ---- the live list and its cable starts fading with that picture, not at the tree's next layout. (The rig's 0.6 s late
// ---- end was take()'s own ~550 ms on the Cloud Desktop: nothing of a picture draws before take() returns. This holds on
// ---- 5aedcb1 as well; p4-notes.md, item 3.) ((M7) Re-aimed to SPEED-2a's step 1: it paces the loop at 0.5 s and holds
// ---- no tree (the 0.2 s mark and safeSkip are gone), so the picture is laid out whole with its end.) ------------------
if (on()) {
  const w = await treeWorld({ shared: { "comet.safety": true } }), m = w.monitor();
  assert((m.D?.procs ?? []).some(p => p.id === "c1"), "cargo live at first");
  m.safeTook = () => {};
  m.safe = { ...m.safeOf(), step: 1, since: Date.now() };
  const at = m.now(), ended = sceneA(at);
  ended.seq = 7; ended.procs[0].running = false; ended.procs[0].ended = at - 20;
  const L0 = m.L;
  w.core.push(ended);
  for (let i = 0; i < 10 && m.pic?.seq !== 7; i++) await w.frame(2);
  assert(m.pic?.seq === 7 && m.L !== L0 && m.safe.step === 1, "(the picture taken at step 1, the tree laid out with it)");
  assert(!(m.D?.procs ?? []).some(p => p.id === "c1" && p.running !== false), `cargo out of the live list with that picture (${(m.D?.procs ?? []).map(p => p.name)})`);
  const c = (m.flow?.cables ?? []).find(x => x.id === "c1" || x.proc === "c1");
  assert(!c || Number.isFinite(c.ends), `its cable fading from that picture (${c ? c.ends : "gone"})`);
  noErrors(w);
  pass("(P4, item 3, guard) a picture that ends a process, taken while the safety limit's step 1 is on: the process leaves the live list and its cable starts fading with that picture");
}
console.log(`p4: ${passed} passed`);
