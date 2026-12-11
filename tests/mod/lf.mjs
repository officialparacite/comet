// Part LF (the flow redesign's phase 2, Dec 11 2026): the rows' life in tree mode. Smooth dimming (a row's brightness
// follows its ticks against the most a box holds, gliding on a native opacity transition of its life div, a touch's rise
// at once), the dying bulb (the last min(1.5 s, 3 ticks): nested loops inside a life div going down, then the row goes
// or turns gray; none while held, none on a sensitive row, never left in the tree), the files Inspector following
// go/gray, one timer at most. Each check fails on merge-f1 (03824ff), which has none of it; tests/mod/muts-lf.json plants
// the mistakes back.
//   node tests/mod/lf.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { world, S, op, opv, text, loadMod, MOD, HERE, RIFT, showRow, obsolete } from "./harness.mjs";

const scene = JSON.parse(readFileSync(join(HERE, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const near = (a, b, d = 1e-6) => Math.abs(a - b) <= d;
const mod = await loadMod(), LK = mod.look;
// (life.js with the stub for gpui-kit, as the harness loads the mod's files.)
assert(existsSync(join(MOD, "life.js")), "the rows' life: life.js");
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-lf."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
writeFileSync(join(RUN, "life.mjs"), readFileSync(join(MOD, "life.js"), "utf8").replaceAll('"gpui-kit"', JSON.stringify(pathToFileURL(join(HERE, "stub.mjs")).href)));
const LF = await import(pathToFileURL(join(RUN, "life.mjs")).href);
// The owner's tick settings in the reference renders: a new file lives 2.5 s, a tick each 0.25 s.
const FAST = { start: 10, feed: 5, tick_s: 0.25 };
const treeWorld = async (o = {}) => {
  const w = await world({ pics: [lastPic()], map: "tree", whole: false, pin: false, ...o, shared: { "comet.ticks": FAST, ...(o.shared ?? {}) } });
  await w.frame();
  return w;
};
const kidsOf = n => n?.kidsResolved ?? n?.kids ?? [];
const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
const loopsIn = n => walk(n).flatMap(x => (x.ops ?? []).filter(o => o[0] === "loop").map(o => o[2]));
const lifeOfEl = el => ({ o: opv(el, "opacity"), t: op(el, "transition") });
// (A tree row's life div: the child of its own div. The meters' and the files Inspector's carry life:<key> ids too.)
const rowLife = (w, key) => kidsOf(w.byId(`row:${key}`)).find(x => S.idOf(x) === `life:${key}`) ?? null;
const relay = async w => { const m = w.monitor(); S.call(w.root, "event", cx => { m.relayout(); m.refresh({ map: true, insp: true }, cx); }); return w.frame(); };

// ---- life.js: the brightness by the meter, the dying window, each row's loops and end ------------------------------
{
  assert(LF.LIFE_LOW > 0.3 && LF.LIFE_LOW < 0.6, "a lit row's least brightness: dim, still readable");
  assert(near(LF.levelOf(0), LF.LIFE_LOW) && near(LF.levelOf(1), 1) && near(LF.levelOf(0.5), LF.LIFE_LOW + (1 - LF.LIFE_LOW) / 2) && near(LF.levelOf(2), 1), "brightness follows the meter, LIFE_LOW to full");
  assert.equal(LF.flickerMs(1), 1500, "a tick a second: the last 1.5 s");
  assert.equal(LF.flickerMs(0.25), 750, "a tick each 0.25 s: the last 3 ticks");
  assert.equal(LF.flickerMs(0.5), 1500, "3 ticks of 0.5 s: 1.5 s");
  assert.equal(LF.flickerMs(null), 0, "ticks stopped: nothing dies");
  const a = LF.loopsOf("src/a.rs"), b = LF.loopsOf("src/b.rs");
  assert(a.length === LF.LOOPS && a.every(p => Number.isInteger(p) && p >= 100) && new Set(a).size === LF.LOOPS, `${LF.LOOPS} uneven periods of 100 ms or more: ${a}`);
  // ((M3) The reference's flick(), "a bulb going to die": each loop deep (its own low, LOOP_LOW to LOOP_HIGH), not narrow.)
  const lows = LF.lowsOf("src/a.rs");
  assert.deepEqual(LF.loopsOf("src/a.rs"), a, "the same for one key every time (its row, its meter, its files rows in step)");
  assert.notDeepEqual(a, b, "another row's its own");
  // ((FP2) Deeper, eased in and out: the i-th within LOOP_LOWS[i], 0.15-0.3.)
  assert(lows.length === LF.LOOPS && lows.every((l, i) => l >= LF.LOOP_LOWS[i][0] && l <= LF.LOOP_LOWS[i][1]) && LF.LOOP_LOW >= 0.1 && LF.LOOP_HIGH <= 0.35, `each loop deep: ${lows}`);
  const rows = [{ key: "", parent: null, members: [] }, { key: "src", parent: "", members: ["src/x"] }, { key: "src/a.rs", parent: "src", members: ["src/a.rs"] },
    { key: "src/b.rs", parent: "src", members: ["src/b.rs"] }, { key: "doc", parent: "", members: ["doc/z"] }];
  const ends = { "src/x": 100, "src/a.rs": 250, "src/b.rs": 400, "doc/z": Infinity };
  const E = LF.endsOf({ rows }, p => ends[p] ?? Infinity);
  assert(E.get("src/a.rs") === 250 && E.get("src/b.rs") === 400 && E.get("src") === 400 && E.get("") === Infinity && E.get("doc") === Infinity, `a folder ends with the last of what's under it: ${[...E]}`);
  const L = { rows: rows.map(r => ({ ...r, ticks: 5, sens: false, gray: false })) }, u = { now: 0, ends: E, flicker: 150 };
  assert.deepEqual(LF.nextLife(L, u), { at: 100, death: false }, "the next moment: a.rs's window (250 - 150)");
  assert.deepEqual(LF.nextLife(L, { ...u, now: 120 }), { at: 250, death: true }, "in its window: its end");
  assert.equal(LF.nextLife(L, { ...u, flicker: 0 }), null, "ticks stopped: no next moment");
  assert.deepEqual(LF.nextLife(L, { ...u, now: 120, holds: true }), null, "the tree held: nothing dies meanwhile");
  const kept = { key: "src/a.rs", ticks: 0, goal: 0, meter: 0, sens: false, gray: false };
  assert(LF.lifeOf(kept, { ...u, now: 240 }).dying === null && near(LF.lifeOf(kept, { ...u, now: 240 }).level, LF.LIFE_LOW), "a row at 0 ticks kept by another rule (a comet's own box) stays dim, no flicker");
  assert.equal(LF.nextLife({ rows: [{ ...kept, parent: null, members: [] }] }, { ...u, now: 240 }), null, "nor a moment to wake for");
  pass("life.js: brightness by the meter (LIFE_LOW to full), the dying window min(1.5 s, 3 ticks), three uneven loops per row kept by its key, a folder's end the last of what's under it, the next moment to wake for");
}

// ---- smooth dimming: each row's life div holds its frame, fill and parts; its brightness glides down, a touch's rise
// is at once; the meters dim with their rows ---------------------------------------------------------------------------
{
  const w = await treeWorld(), m = w.monitor();
  // ((M5) F2's follow kept out: the rows checked stay where the list draws them (E8's scene is taller than its view).)
  m.flowFollow = () => {};
  // ((P2, item 2) `/` and a space's row are plain rows, never dimmed by their life (p2.mjs 2, l2.mjs): every other lit row is.)
  assert(m.L.root && opv(rowLife(w, m.L.root.key) ?? w.byId(`life:${m.L.root.key}`), "opacity") === 1, "/: its life div at full, a plain row");
  const lit = m.L.rows.filter(r => r.color && !r.sens && r.ticks > 0 && !r.pinned && r.space == null && w.byId(r.id));
  assert(lit.length >= 5, `lit rows drawn: ${lit.length}`);
  for (const r of lit) {
    const row = w.byId(r.id), life = rowLife(w, r.key);
    assert(life && kidsOf(row).includes(life.node ?? life) || kidsOf(row).some(k => S.idOf(k) === `life:${r.key}`), `${r.key}: its life div inside its row's own div`);
    // ((M3) The row's own div carries the pointing part's level (PT: always drawn with it, 1 while nothing's pointed at).)
    assert(opv(row, "opacity") === 1 && op(row, "transition")?.[2]?.duration !== LF.LIFE_MS, `${r.key}: the row's own div keeps no life level of its own (the pointing part's: 1 while nothing's pointed)`);
    assert(opv(life, "bg") && opv(life, "border_color") && !opv(row, "bg") && !opv(row, "border_color"), `${r.key}: its fill and frame in the life div, not on the row's own`);
    // ((P2, item 1; the 2b videos' draw_row) The name stays light whatever the row's life: on the row's own div after its
    // life div (which dims and flickers the frame, fill, icons), not inside it.)
    const after = kidsOf(row).slice(kidsOf(row).findIndex(k => S.idOf(k) === `life:${r.key}`) + 1).map(k => text(k)).join("");
    assert(after.length > 0 && !text(life).includes(after), `${r.key}: its name outside its life div, after it on the row's own div (${after} | ${text(life)})`);
    if (r.parent != null) assert(kidsOf(row).length >= 3 && kidsOf(row).findIndex(k => S.idOf(k) === `life:${r.key}`) >= 2 /* (M5) after its two guides; a busy row's count after it */, `${r.key}: its guides hang from its own div, outside its life div`);
    const { o, t } = lifeOfEl(life);
    assert(near(o, LF.levelOf(r.goal)), `${r.key}: its brightness by its meter's goal (${o} vs ${LF.levelOf(r.goal)})`);
    assert(t && t[1] === "opacity" && t[2].easing === "linear", `${r.key}: a native opacity transition`);
  }
  const sens = m.L.rows.find(r => r.sens);
  assert(sens && opv(rowLife(w, sens.key), "opacity") === 1, "a sensitive row keeps its red at full");
  const bright = [...lit].sort((a, b) => b.goal - a.goal);
  assert(opv(rowLife(w, bright[0].key), "opacity") > opv(rowLife(w, bright[bright.length - 1].key), "opacity"), "a row with more ticks left is brighter");
  // A moment on: lower, gliding (a fall over LIFE_MS), never a jump. (A file row whose file has touches, to touch later.)
  const p0 = lastPic(), touched = p => [...p0.files, ...p0.outside].some(e => e.path === p && Array.isArray(e.who) && e.who.length);
  const E0 = m.lifeU.ends, k = [...lit].filter(r => r.members.some(touched) && Number.isFinite(E0.get(r.key))).sort((a, b) => E0.get(b.key) - E0.get(a.key))[0].key;
  // (Its pulse arrived first: a row whose light waits for it is drawn as before, its brightness too.)
  for (let i = 0; i < 100 && m.rowWaits()?.(k); i++) await w.frame(16);
  // ((R2F-c) Round 2's list draws the rows near its view, and rows that waited for their ripples show above this one a
  // moment on, moving it below the view (follow kept out above): those shown and it brought into view first (harness
  // showRow), so it's drawn both times (a fall glides from the level drawn before).)
  showRow(m, k);
  await relay(w);
  const o0 = opv(rowLife(w, k), "opacity");
  await w.frame(250);
  await relay(w);
  const r1 = m.L.row.get(k), e1 = rowLife(w, k), o1 = opv(e1, "opacity");
  assert(o1 < o0 && near(o1, LF.levelOf(r1.goal)), `${k}: lower a moment on (${o0} -> ${o1})`);
  assert.equal(op(e1, "transition")[2].duration, LF.LIFE_MS, "a fall glides over LIFE_MS");
  // Its meter: its colour in a life div with the same brightness and transition.
  const meter = w.ids(x => x.startsWith(`meter:${r1.id}~`))[0], ml = kidsOf(w.byId(meter)).find(x => S.idOf(x) === `life:${k}`);
  assert(ml && near(opv(ml, "opacity"), o1) && op(ml, "transition")[2].duration === LF.LIFE_MS && opv(ml, "bg") === r1.color, `its meter dims with it (${meter})`);
  // A touch: its brightness up at once (the flash), then down again from there.
  const pic = lastPic(), path = r1.members.find(p => [...pic.files, ...pic.outside].some(e => e.path === p && Array.isArray(e.who) && e.who.length));
  assert(path, `a path of ${k} with touches`);
  const e = [...pic.files, ...pic.outside].find(x => x.path === path), t = m.now() + 10;
  e.who = e.who.map((x, i) => i === 0 ? [x[0], x[1], (Number(x[2]) || 1) + 6, t] : x);
  e.last = t;
  pic.seq += 1; pic.at = t;
  w.core.push(pic);
  for (let i = 0; i < 6 && m.pic?.seq !== pic.seq; i++) await w.frame(100);
  assert.equal(m.pic.seq, pic.seq, "the touch's picture taken");
  for (let i = 0; i < 30 && m.rowWaits?.()?.(k); i++) await w.frame(16);
  await w.frame();
  // ((R2F-c) In view again after the new picture's rows.)
  if (!rowLife(w, k)) { showRow(m, k); await w.frame(); }
  const e2 = rowLife(w, k), o2 = opv(e2, "opacity");
  assert(o2 > o1 && op(e2, "transition")[2].duration === LF.RISE_MS, `a touch: brighter at once (${o1} -> ${o2}, ${op(e2, "transition")[2].duration} ms)`);
  noErrors(w);
  pass(`smooth dimming: ${lit.length} lit rows each with a life div (life:<key>) holding its frame, fill and name, brightness by its meter's goal on a native linear opacity transition; a fall glides over ${LF.LIFE_MS} ms, a touch's rise at once; its meter dims with it; a sensitive row stays full`);
}

// ---- the dying bulb, Dead boxes go: the last F flickers (three loops inside the life div going to 0), then the row
// goes and the rows below close up on their springs; no loops before or after; one timer -------------------------------
{
  const w = await treeWorld(), m = w.monitor(), F = LF.flickerMs(FAST.tick_s);
  assert.equal(loopsIn(w.tree().root).length, 0, "no loops while nothing dies");
  const u0 = m.lifeU, ends = u0.ends;
  const dying = m.L.rows.filter(r => r.ticks > 0 && !r.sens && Number.isFinite(ends.get(r.key)) && w.byId(r.id)).sort((a, b) => ends.get(a.key) - ends.get(b.key))[0];
  assert(dying, "a row that will die");
  // ((R2F-c) The rows below it on round 2b's file list (L2's places: T2's own y isn't where a row is drawn).)
  const yAt = k => m.list?.places?.().at.get(k)?.y, key = dying.key, end = ends.get(key), y0 = yAt(key);
  const below = m.L.rows.map(r => ({ key: r.key, y: yAt(r.key) })).filter(b => Number.isFinite(b.y) && b.y > y0);
  // ((R2F-c) A row's end: its row life's (T2's `ends`: its newest live touch + Row life, its meter's ticks the seconds
  // left), no longer the moment Health's count of its box's ticks reaches 0 (boxes mode's rule).)
  const left = end - m.now();
  assert(end === m.L.row.get(key).ends && left > 0 && dying.ticks === Math.ceil((dying.ends - m.L.now) / 1000), `its end: its row life's (${Math.round(left)} ms left, ${dying.ticks} ticks)`);
  // (A drawn comet keeps the box it's on whatever its ticks: its row never ends, so it never flickers.)
  const onRows = m.pic.procs.filter(pr => m.filters.last.procs.has(pr.id) && typeof pr.at === "string" && m.L.rowOf.has(pr.at)).map(pr => m.L.rowOf.get(pr.at));
  // ((R2F-c) Round 2: a comet's head stays at the root (F2), no row is a comet's own box: the rows its process touched last
  // end by their row life too.)
  assert(onRows.length > 0 && onRows.every(k => m.L.row.get(k)?.kind !== "file" || ends.get(k) === m.L.row.get(k).ends), `rows a comet was last on end by their row life (${onRows.length})`);
  assert(m.lifeDue != null && near(m.lifeDue - Date.now(), Math.round(end - F - m.now()), 20), `one timer, due at its window's start (${m.lifeDue - Date.now()} ms)`);
  // Just before its window: no loops.
  await w.frame(Math.max(0, Math.round(end - F - m.now()) - 30));
  assert.equal(loopsIn(rowLife(w, key)).length, 0, "before its window: no flicker");
  await w.frame(40); await w.frame(70);
  const life = rowLife(w, key), loops = loopsIn(life), t = op(life, "transition")[2], low = LF.DIE_FRAC * LF.rowLevel(m.L.row.get(key));
  // ((FP2) Its first half: the first loop; the next joins from the middle (below).)
  assert.equal(loops.length, 1, `in its window's first half: one loop (${loops.length})`);
  assert(loops.every(l => l.from === 1 && l.period >= 100 && l.easing === LF.LOOP_EASE), `on and off: ${JSON.stringify(loops)}`);
  assert.deepEqual(loops.map(l => l.to), LF.lowsOf(key).slice(0, 1), "each loop down to its own low (deep: the reference's flick())");
  assert.deepEqual(loops.map(l => l.period), LF.loopsOf(key).slice(0, 1), "its own periods");
  // ((R2F-c) Round 2 draws the row at its window's start (the life timer) and not again while its loops run natively (no
  // travel redrawing the map): what was left then, landing at its end, between what's left now and the window.)
  assert(near(opv(life, "opacity"), low) && low > 0 && t.duration <= F && t.duration > 0 && t.duration >= end - m.now() - 1, `its life div going down to ${LF.DIE_FRAC} of its level over what's left (${opv(life, "opacity")}, ${t.duration} ms, ${Math.round(end - m.now())} left now)`);
  assert(!(op(life, "bg")) && walk(life).some(x => opv(x, "bg") && opv(x, "border_color")), "its frame and fill inside the loops");
  const meter = w.ids(x => x.startsWith(`meter:${dying.id}~`))[0];
  if (meter) assert.deepEqual(loopsIn(w.byId(meter)).map(l => l.period), LF.loopsOf(key).slice(0, 1), "its meter flickers in step");
  // Its life div drawn anew mid-way (scrolled back into view, say): at the brightness it has now in its window (Herdr takes
  // a new element's first value at once), the rest of the way a render LATER_MS on.
  m.lifeWas.rows = new Map();
  S.call(w.root, "event", cx => m.canvas.redraw({ world: true }, cx));
  await w.frame();
  const fresh = opv(rowLife(w, key), "opacity");
  assert(fresh > low && fresh < LF.levelOf(m.L.row.get(key).goal) && m.lifeDue != null && m.lifeDue - Date.now() <= LF.LATER_MS, `drawn anew: part way down (${fresh}), its target a render later (${m.lifeDue - Date.now()} ms)`);
  await w.frame(LF.LATER_MS + 5);
  assert(near(opv(rowLife(w, key), "opacity"), low), "then on its way down");
  // ((FP2) From its window's middle on: both loops (a timer redrew it then), their periods its own, in step with its meter.)
  await w.frame(Math.max(0, Math.round(end - F * LF.MID - m.now())) + 30);
  assert.deepEqual(loopsIn(rowLife(w, key)).map(l => [l.to, l.period]), LF.loopsOf(key).map((p, i) => [LF.lowsOf(key)[i], p]), `past its middle: ${LF.LOOPS} loops`);
  if (meter && w.byId(meter)) assert.equal(loopsIn(w.byId(meter)).length, LF.LOOPS, "its meter's too");
  // Its end: gone, the rows below closer up (gliding on their top springs), its loops gone with it.
  await w.frame(Math.round(end - m.now()) + 30); await w.frame(30);
  assert(!m.L.row.has(key) && !w.byId(dying.id) && !rowLife(w, key), `${key} gone at its end`);
  const moved = below.filter(b => m.L.row.get(b.key) && yAt(b.key) < b.y - 1);
  assert(moved.length > 0 && moved.every(b => op(w.byId(`row:${b.key}`), "spring")?.[1] === "top"), `the rows below closed up on their springs (${moved.length})`);
  for (const r of m.L.rows) if (!(Number.isFinite(m.lifeU.ends.get(r.key)) && m.lifeU.ends.get(r.key) - m.now() <= F)) assert.equal(loopsIn(rowLife(w, r.key)).length, 0, `${r.key}: no loops left outside its window`);
  noErrors(w);
  pass(`the dying bulb (go): ${key} flickers over its last ${F} ms (one deep loop eased in and out, a second from the middle, in step with its meter, its life div down to ${LF.DIE_FRAC} of its level over what's left), then goes at its end and the rows below close up on their springs; no loops outside a window; its timer due at the window's start`);
}

// ---- Dead boxes gray: the bulb, then the row turns gray (full, the gray look), its loops gone -------------------------
// ((R2F-c) Obsolete in round 2: fold back ("Old rows fold to", contract.md) replaces Dead boxes go/gray; a dead row goes
// unless fold back keeps its level gray (t2.mjs section 4).)
if (obsolete("lf.mjs: Dead boxes gray, a dead row turning gray in its place (round 2's fold back replaces Dead boxes go/gray: t2.mjs's fold back)")) {
  const w = await treeWorld({ shared: { "comet.ticks": FAST, "comet.dead": "gray" } }), m = w.monitor(), F = LF.flickerMs(FAST.tick_s);
  const ends = m.lifeU.ends, r0 = m.L.rows.filter(r => r.ticks > 0 && !r.sens && !r.gray && !r.group && Number.isFinite(ends.get(r.key)) && w.byId(r.id)).sort((a, b) => ends.get(a.key) - ends.get(b.key))[0];
  assert(r0, "a lit row that will die");
  const key = r0.key, end = ends.get(key);
  await w.frame(Math.round(end - F - m.now()) + 40); await w.frame(70);
  assert.equal(loopsIn(rowLife(w, key)).length, 1, "flickering in its window");
  assert(near(opv(rowLife(w, key), "opacity"), LF.DIE_FRAC * LF.rowLevel(m.L.row.get(key))), "down to a third of its level, still lit");
  await w.frame(Math.round(end - m.now()) + 30); await w.frame(30);
  // (The whole space laid out: rows above it that came apart may have moved it out of the view; the view brought to it.)
  const r1 = m.L.row.get(key);
  const kept = Boolean(w.byId(`row:${key}`));
  if (!kept) { S.call(w.root, "event", cx => m.canvas.set({ x: 0, y: Math.max(0, r1.y - 200), z: 1 }, cx, true)); await w.frame(); }
  const life = rowLife(w, key);
  assert(r1?.gray && life, `${key} gray, in its place`);
  assert(opv(life, "opacity") === 1 && loopsIn(life).length === 0, "full in its gray look, no loops");
  // (Drawn on from its flicker: up over GRAY_MS; drawn anew, its first value at once.)
  assert.equal(op(life, "transition")[2].duration, kept ? LF.GRAY_MS : LF.RISE_MS, "coming up gray");
  assert.equal(opv(life, "bg"), LK.DEAD_CARD, "the gray fill");
  // (The files Inspector follows: its file there, gray.)
  const f = m.F.rows.find(x => x.key === key);
  if (f) assert.equal(opv(w.byId(`files-name:${f.path}`), "text_color"), LK.DEAD_NAME, "its files Inspector row gray too");
  noErrors(w);
  pass(`the dying bulb (gray): ${key} flickers down to ${LF.DIE_FRAC} of its level, then turns gray in its place at full (${kept ? `over ${LF.GRAY_MS} ms` : "drawn anew"}), no loops left`);
}

// ---- (R2F-c) round 2's gray rows (fold back keeps a tree's first levels): full in their gray look, no loops ------------
{
  const w = await treeWorld(), m = w.monitor();
  m.flowFollow = () => {};
  const last = Math.max(...[...m.lifeU.ends.values()].filter(Number.isFinite));
  await w.frame(Math.round(last - m.now()) + 1200); await w.frame(1100);
  const gray = m.L.rows.filter(r => r.gray && w.byId(r.id));
  assert(gray.length > 0, `(fold back's gray rows drawn: ${gray.length})`);
  for (const r of gray) { const life = rowLife(w, r.key); assert(life && opv(life, "opacity") === 1 && loopsIn(life).length === 0, `${r.key}: gray at full, no loops (${life && opv(life, "opacity")})`); }
  noErrors(w);
  pass(`round 2's gray rows (fold back): ${gray.length} drawn at full in their gray look, no loops`);
}

// ---- none while held: the pointer on the tree's rows, no flicker (the rows stay, dimmed), at once; off again, it
// flickers again at once ---------------------------------------------------------------------------------------------
{
  const w = await treeWorld(), m = w.monitor(), F = LF.flickerMs(FAST.tick_s);
  const ends = m.lifeU.ends, rows = m.L.rows.filter(r => r.ticks > 0 && !r.sens && Number.isFinite(ends.get(r.key)) && w.byId(r.id)).sort((a, b) => ends.get(a.key) - ends.get(b.key));
  const r0 = rows[0], hold = m.L.rows.find(r => r.key !== r0.key && w.byId(r.id) && !Number.isFinite(ends.get(r.key))) ?? rows[rows.length - 1];
  // ((L2) Round 2b: a row's spot is on the file list (monitor.rowBox, the map area's px), not the free map's view.)
  const spot = k => { const b = showRow(m, k); return { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }; };
  await w.frame(Math.round(ends.get(r0.key) - F - m.now()) + 40); await w.frame(70);
  assert.equal(loopsIn(rowLife(w, r0.key)).length, 1, `${r0.key} flickering`);
  await w.pointAt(spot(hold.key));
  assert(m.lifeHolds().tree, "the pointer on a tree row holds the tree");
  assert.equal(loopsIn(w.tree().root).length, 0, "held: no flicker anywhere in the tree, at once");
  assert(m.L.row.has(r0.key) && opv(rowLife(w, r0.key), "opacity") > 0, `${r0.key} stays, dimmed`);
  await w.leaveCanvas();
  // ((M3) One hold, the pointing part's (PT's holds.tree): it lets go a grace after the pointer left the rows.)
  assert(m.lifeHolds().tree && m.holds.tree, "just off the rows: still held (the pointing part's grace)");
  for (let k = 0; k < 40 && m.lifeHolds().tree; k++) await w.frame(16);
  assert(loopsIn(rowLife(w, r0.key)).length >= 1, "let go: it flickers again at once");
  noErrors(w);
  pass("none while held: the pointer on a tree row stops every row's flicker at once (the rows stay, dimmed); let go (the pointing part's hold), a row still in its window flickers again at once");
}
// ((R2F-c) The files Inspector follows the tree's hold (muts-lf LF37): a files row in its window flickers; the pointer on a
// tree row stops it there too.)
{
  const w = await treeWorld(), m = w.monitor(), F = LF.flickerMs(FAST.tick_s), ends = m.lifeU.ends;
  m.flowFollow = () => {};
  const fr = m.F.rows.filter(f => !f.sens && w.byId(`files-row:${f.path}`) && Number.isFinite(ends.get(f.key))).sort((a, b) => ends.get(a.key) - ends.get(b.key))[0];
  assert(fr, "(a drawn files row that will die)");
  const flo = () => loopsIn(kidsOf(w.byId(`files-row:${fr.path}`)).find(x => S.idOf(x) === `life:${fr.path}`)).length;
  await w.frame(Math.round(ends.get(fr.key) - F - m.now()) + 40); await w.frame(70);
  assert.equal(flo(), 1, `its files row flickering in its window (${fr.path})`);
  const hk = m.L.rows.find(r => r.key !== fr.key && r.depth >= 1 && w.byId(r.id) && m.rowBox(r.key)), b = m.rowBox(hk.key);
  await w.pointAt({ x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 });
  assert(m.lifeHolds().tree && flo() === 0, `the pointer on a tree row (${hk.key}): the files row's flicker stops too`);
  noErrors(w);
  pass("the files Inspector follows the tree's hold: a files row flickering in its window stops while the pointer holds the tree");
}

// ---- the files Inspector follows: its rows dim with their tree rows (life:<path>), flicker in step, leave with go (the
// rows below gliding up), turn gray with gray; a file never touched isn't listed in gray -------------------------------
{
  // (Numbered folders each their own row: a file's tree row stays the same row while others die.)
  const w = await treeWorld({ shared: { "comet.ticks": FAST, "comet.try": { group: false } } }), m = w.monitor(), F = LF.flickerMs(FAST.tick_s);
  const rows = m.F.rows.filter(f => !f.sens && w.byId(`files-row:${f.path}`));
  assert(rows.length >= 5, `files rows drawn: ${rows.length}`);
  for (const f of rows) {
    const r = m.L.row.get(f.key), el = w.byId(`files-row:${f.path}`), life = kidsOf(el).find(x => S.idOf(x) === `life:${f.path}`);
    assert(life && near(opv(life, "opacity"), LF.rowLevel(r)), `${f.path}: a life div with its tree row's brightness (${life && opv(life, "opacity")} vs ${LF.rowLevel(r)})`);
    assert(op(el, "spring")?.[1] === "top", `${f.path}: its place on a top spring`);
  }
  assert(w.byId("files-items"), "the rows in the list's items (the scroll moves them at once)");
  noErrors(w);
  // ((R2F-c) Leaving with go, round 2's rows: every row lives its row life from its last touch and the list is alerts
  // first, then newest first, so the row that goes is the oldest, at the bottom, and the rows that glide up are those
  // below an alert that goes (no undying rows: its row life too). So: rg read a sensitive key 3 s ago (an alert, first in
  // the list), cargo wrote eight files after it; the oldest of them flickers in step with its tree row and goes; the
  // alert's row goes, and the rows below it glide up on their springs.)
  {
    const p0 = lastPic(), cargo = { ...p0.procs.find(pr => pr.id.endsWith("/cargo")), running: true, ended: null }, at = p0.at;
    const rg = { ...cargo, id: `${cargo.id}/rg`, pid: 4242, name: "rg", parent: cargo.id, argv: ["rg", "key"] };
    const made = Array.from({ length: 8 }, (_, i) => ({ path: `src/m${i}.rs`, did: "write", last: at - 2500 + i * 300, score: 1, who: [[cargo.id, "write", 1, at - 2500 + i * 300]] }));
    const key = { path: "~/.ssh/id_test", did: "read", last: at - 3000, score: 1, sensitive: true, who: [[rg.id, "read", 1, at - 3000]] };
    const pb = { ...p0, files: made, outside: [key], alerts: [{ path: key.path, proc: rg.id, at: at - 3000 }], unseen: 1,
      procs: [{ ...cargo, trail: [["src/m7.rs", at - 400]], places: [] }, { ...rg, trail: [[key.path, at - 3000]], places: [] }] };
    const w2 = await world({ pics: [pb], map: "tree", whole: false, pin: false, shared: { "comet.ticks": FAST } });
    await w2.frame();
    const m2 = w2.monitor(), ends = m2.lifeU.ends, F2 = m2.F.rows;
    assert(F2[0]?.path === key.path && F2.length === 9 && F2.every(x => w2.byId(`files-row:${x.path}`)), `the alert first, then the eight newest first (${F2.map(x => x.path)})`);
    const f0 = F2[F2.length - 1], end = ends.get(f0.key);
    assert(f0.path === "src/m0.rs" && Number.isFinite(end), "the oldest at the bottom, its end its row life's");
    await w2.frame(Math.round(end - F - m2.now()) + 40); await w2.frame(70);
    const fl = kidsOf(w2.byId(`files-row:${f0.path}`)).find(x => S.idOf(x) === `life:${f0.path}`);
    assert.deepEqual(loopsIn(fl).map(l => l.period), LF.loopsOf(f0.key).slice(0, 1), "its files row flickers in step with its tree row");
    const after = ["src/m7.rs", "src/m6.rs", "src/m5.rs", "src/m4.rs", "src/m3.rs"], tops = new Map(after.map(q => [q, opv(w2.byId(`files-row:${q}`), "top")]));
    assert(m2.F.rows[0]?.path === key.path && after.every(q => Number.isFinite(tops.get(q))), "(the alert still first)");
    await w2.frame(Math.round(end - m2.now()) + 30); await w2.frame(30);
    assert(!m2.F.rows.some(x => x.path === f0.path), `${f0.path} left the list with its tree row (go)`);
    assert(!m2.F.rows.some(x => x.path === key.path), "the alert's row went too (its row life: no undying rows)");
    const up = after.filter(q => w2.byId(`files-row:${q}`) && opv(w2.byId(`files-row:${q}`), "top") < tops.get(q));
    assert(up.length === after.length && up.every(q => op(w2.byId(`files-row:${q}`), "spring")?.[1] === "top"), `the rows below it moved up on their springs, no jump (${up.length})`);
    noErrors(w2);
  }
  // ((R2F-c) Round 2's untouched files: a folder opened by hand lists its entries from comet-core's ls (T2's listed rows,
  // replacing Dead boxes gray's whole space): an untouched file there is a row in the tree, none in the files Inspector.)
  const gp = lastPic();
  gp.files.push({ path: "src/never-touched.rs", folder: false });
  const g = await world({ pics: [gp], map: "tree", whole: false, pin: false, shared: { "comet.ticks": FAST } });
  g.core.dirs[`${gp.space.folder}/src`] = [{ name: "never-touched.rs", dir: false }, { name: "main.rs", dir: false }];
  await g.frame();
  const gm = g.monitor(), pic = gm.pic;
  // (src/ closed, then opened by hand (t2.mjs's toggleRow): its ls asked, listed.)
  S.call(g.root, "event", cx => { gm.toggleRow(gm.L.row.get("src"), cx); gm.toggleRow(gm.L.row.get("src"), cx); });
  await g.frame(); await g.frame(20); await g.frame(20);
  const byPath = new Map([...pic.files, ...pic.outside].map(e => [e.path, e]));
  assert(gm.L.row.get("src/never-touched.rs")?.listed, "the untouched file listed in the tree (src opened by hand: its ls)");
  assert(gm.F.rows.length > 0 && !gm.F.rows.some(f => f.path === "src/never-touched.rs") && gm.F.rows.every(f => { const e = byPath.get(f.path); return e && (e.did || e.gone || e.sensitive || (Array.isArray(e.who) && e.who.length)); }), "gray: only touched files listed");
  noErrors(g);
  pass(`the files Inspector follows: ${rows.length} rows with life divs at their tree rows' brightness, on top springs; a file whose tree row went leaving, flickering in step first; an alert's row going, the rows below it gliding up on their springs; an untouched file listed in the tree is no files row, only touched files are`);
}

// ---- the warm loop in tree mode (the lead's 10-minute CPU run on the PC): laid out again each second only while a row can
// still change; once every timed row has gone, no more layouts though the last touch is well within the boxes' 30 s fade
{
  const w = await treeWorld(), m = w.monitor();
  assert(m.warm(), "warm while rows live on their ticks");
  // (Every path's ticks run out, a comet's own box's too: it stays, at 0 ticks, dim and still.)
  // ((R2F-c) Round 2: a row ends with its row life (T2's ends, LF's lifeU.ends), not when its box's ticks run out.)
  const last = Math.max(...[...m.lifeU.ends.values()].filter(Number.isFinite));
  await w.frame(Math.round(last - m.now()) + 1200); await w.frame(1100);
  const pic = m.pic, now = m.now(), recent = [...pic.files, ...pic.outside].some(f => f.last && now - f.last < LK.FADE_MS);
  assert(recent, "a touch still within the boxes' 30 s fade");
  assert(!m.filters.last.decaying, "no box losing ticks any more");
  // ((R2F-c) Round 2, "no undying rows" (contract.md round 2): nothing is exempt from row life, an alert's rows neither (the
  // alert stays counted in the chip and listed in history until seen); only / and the space's row always stay.)
  const still = m.L.rows.filter(r => LF.lives(r) && r.ticks > 0);
  assert(still.every(r => (r.pinned || r.space != null) && m.lifeU.ends.get(r.key) === Infinity) && loopsIn(w.tree().root).length === 0, `only / and the space's row live on, never ending, no flicker (${still.map(r => r.key)})`);
  // (Its own rule, not a comet's place: with no comet on it, the alert's box and its folders still never end.)
  const alertPath = m.pic.alerts.find(a => a?.path)?.path, gone = { ...JSON.parse(JSON.stringify(m.pic)), seq: m.pic.seq + 1 };
  for (const pr of gone.procs) pr.at = null;
  w.core.push(gone);
  for (let i = 0; i < 6 && m.pic?.seq !== gone.seq; i++) await w.frame(100);
  await w.frame();
  assert(m.pic.seq === gone.seq && !m.pic.procs.some(pr => pr.at === alertPath), "no comet on the alert's box");
  const overAlert = m.L.rows.filter(r => LF.lives(r) && r.ticks > 0 && alertPath.startsWith(r.key) && !r.pinned && r.space == null);
  assert(overAlert.length === 0, `no undying rows: the folders over the alert ended with their row life (${overAlert.map(r => r.key)})`);
  assert.equal(m.warm(), false, "tree mode: not warm (nothing on the map can change)");
  // Each rule alone keeps it warm: a box losing ticks on a drawn row; none of them, not warm. ((R2F-c) Not an ended
  // process within its KEEP nor a touch within its cable's rest any more: a cable that ends or rests fades out by the
  // flow's own frames, so neither costs a layout.)
  const old = { procs: [], files: [{ path: "x", last: now - 60000 }], outside: [], alerts: [] };
  assert.equal(m.lifeWarm(now, old), false, "nothing new: not warm");
  assert.equal(m.lifeWarm(now, { ...old, procs: [{ id: "p", ended: now - 1000, running: false }] }), false, "an ended process within its KEEP: not warm (R2F-c)");
  assert.equal(m.lifeWarm(now, { ...old, files: [{ path: "x", last: now - 1000 }] }), false, "a touch within its cable's rest: not warm (R2F-c)");
  const V0 = m.filters.last, row0 = m.L.rows.find(r => LF.lives(r));
  m.filters.last = { ...V0, decaying: true };
  const t0 = row0.ticks;
  row0.ticks = 3;
  assert.equal(m.lifeWarm(now, old), true, "a drawn row losing ticks: warm");
  row0.ticks = t0; m.filters.last = V0;
  let lays = 0;
  const rl = m.relayout.bind(m);
  m.relayout = V => { lays++; return rl(V); };
  await w.frame(1100); await w.frame(1100);
  assert.equal(lays, 0, "no layout a second for the 30 s fade");
  noErrors(w);
  pass("the warm loop in tree mode: once every timed row has gone, no layout a second though the last touch is within the boxes' 30 s fade (laid out only while a row or a held box can change; (R2F-c) not for an ended process or a cable's rest)");
}

// ---- one timer at most, none when nothing dies: ticks stopped (no loops, no timer); boxes mode has none ---------------
{
  const w = await treeWorld({ shared: { "comet.ticks": { ...FAST, tick_s: null } } }), m = w.monitor();
  await w.frame(500);
  assert(m.lifeDue == null && loopsIn(w.tree().root).length === 0, "ticks stopped: no life timer, no loops");
  noErrors(w);
  const b = await world({ pics: [lastPic()], map: "boxes", whole: false, pin: false, shared: { "comet.ticks": FAST } });
  await b.frame(); await b.frame(1200);
  assert(b.monitor().lifeDue == null && b.ids(x => x.startsWith("life:")).length === 0, "boxes mode: no life divs, no life timer");
  noErrors(b);
  pass("one timer at most, none when nothing dies: ticks stopped, no life timer or loops; boxes mode untouched");
}

console.log(`\n${passed} sections passed`);
