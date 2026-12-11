// The flow redesign's merge M3 (Dec 11 2026): merge-f2 joined with TP's patched tree, LF's rows' life, PT's pointing and
// FXJ's travelling comets and bursts, and the joins those parts left for this merge (m3-briefing.md item 2). Each check
// is on the merged code; tests/mod/muts-merge-f3.json plants each join's mistake back.
//   node tests/mod/merge-f3.mjs        (COMET_MOD=<a mod folder>: the planted bugs' copy; M3_ONLY=N: the Nth section alone)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { world, S, op, opv, paintOf, loadMod, MOD, HERE, builderMethods, COMMANDS, obsolete2b, obsolete, showRow } from "./harness.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
// (The scene's last picture: kiro, cargo, rustc and git touching the rift space and $TMPDIR, a sensitive file.)
const lastPic = () => ({ ...JSON.parse(JSON.stringify(scene[scene.length - 1])), comet: 1, kind: "picture" });
let passed = 0, section = 0;
const ONLY = process.env.M3_ONLY ? Number(process.env.M3_ONLY) : null;
// ((F2, round 2) Round 2 removed FXJ's trail, jump line and bursts' small comets with the travel between folders; the
// rule this section checked holds for round 2's elements in f2.mjs section 9. Its code stays for B2 to delete.)
const OBSOLETE = new Map([[1, "FXJ's trail, jump line and small comets at their process's level once (gone with the travel: f2.mjs section 9 checks round 2's)"]]);
const on = () => { ++section; const why = OBSOLETE.get(section); if (why && process.env.COMET_OBSOLETE !== "run") { console.log(`OBSOLETE in round 2 (F2): section ${section}: ${why}`); return false; } return section === ONLY || ONLY === null; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const near = (a, b, d = 1e-6) => Math.abs(a - b) <= d;
// (The mod's pure parts under the strict stub, as harness.mjs's loadMod copies them: the flow, its drawing, travel, bursts,
// the rows' life.)
const RUN = mkdtempSync(join(realpathSync(process.env.TMPDIR ?? "/tmp"), "comet-m3."));
process.on("exit", () => rmSync(RUN, { recursive: true, force: true }));
const STUB = pathToFileURL(join(HERE, "stub.mjs")).href;
for (const f of readdirSync(MOD).filter(f => f.endsWith(".js"))) {
  const src = readFileSync(join(MOD, f), "utf8").replaceAll('"gpui-kit"', JSON.stringify(STUB)).replaceAll('"gpui-base"', JSON.stringify(STUB)).replaceAll('"herdr"', JSON.stringify(STUB));
  writeFileSync(join(RUN, f.replace(/\.js$/, ".mjs")), src.replace(/from "\.\/([a-z]+)\.js"/g, 'from "./$1.mjs"'));
}
const imp = n => import(pathToFileURL(join(RUN, `${n}.mjs`)).href);
const mod = await loadMod(), LK = mod.look, LF = await imp("life"), D = await imp("flowdraw"), FL = await imp("flow"), BU = await imp("bursts"), CO = await imp("comets");
const { Flow } = FL, { Travel } = await imp("travel");
// The owner's tick settings in the reference renders: a new file lives 2.5 s, a tick each 0.25 s.
const FAST = { start: 10, feed: 5, tick_s: 0.25 };
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], map: "tree", whole: false, pin: false, ...o, shared: { "comet.ticks": FAST, ...(o.shared ?? {}) } }); await w.frame(); return w; };
const setView = async (w, v) => { S.call(w.root, "event", cx => w.monitor().canvas.set(v, cx, true)); return w.frame(); };
const kidsOf = n => n?.kidsResolved ?? n?.kids ?? [];
const walk = (n, out = []) => { n = n?.node ?? n; if (!n || typeof n !== "object") return out; out.push(n); for (const k of kidsOf(n)) walk(k, out); return out; };
const loopsIn = n => walk(n).flatMap(x => (x.ops ?? []).filter(o => o[0] === "loop").map(o => o[2]));
// (A tree row's life div: the child of its own div.)
const rowLife = (w, key) => kidsOf(w.byId(`row:${key}`)).find(x => S.idOf(x) === `life:${key}`) ?? null;
// (Where row KEY is on the canvas (Herdr's px), a little in from its left.)
// ((L2) Round 2b: a row's spot is on the file list (monitor.rowBox, the map area's px), not the free map's view.)
const spot = (m, k) => { const b = showRow(m, k); return { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 }; };
// (The rows that will die, soonest first, and a row that never ends, both drawn.)
const dyingRows = (w, m) => { const ends = m.lifeU.ends; return m.L.rows.filter(r => r.ticks > 0 && !r.sens && Number.isFinite(ends.get(r.key)) && w.byId(r.id)).sort((a, b) => ends.get(a.key) - ends.get(b.key)); };
const lastingRow = (w, m, not) => m.L.rows.find(r => r.key !== not && w.byId(r.id) && !Number.isFinite(m.lifeU.ends.get(r.key)) && r.kind === "dir");

// ---- the flow's new elements at their process's level once: FXJ's trail, jump line and small comets read
// fade("cable", id), one level with "proc" (PT), never their product ---------------------------------------------------
if (on()) {
  S.newHost({ methods: builderMethods(), commands: COMMANDS, spaces: [] });
  const TX = 300, RX = 900, H = 30, spec = [["", "dir"], ["f0", "dir", ""], ["f0/x", "file", "f0"], ["f1", "dir", ""], ["f1/x", "file", "f1"], ["f2", "dir", ""], ["f2/x", "file", "f2"], ["f2/y", "file", "f2"], ["f2/z", "file", "f2"]];
  const rows = [], row = new Map();
  spec.forEach(([key, kind, parent = null], i) => {
    const depth = parent == null ? 0 : row.get(parent).depth + 1, x = TX + depth * 25, y = 40 + i * 34;
    const r = { id: `row:${key}`, key, path: key, root: "", depth, kind, name: key || "space", open: kind === "dir", folded: 0, group: 0, members: [key], by: null, did: null, sens: false,
      ticks: 10, meter: 1, dead: false, parent, x, y, w: RX - x, h: H, inp: { x, y: y + H / 2 }, out: { x: RX, y: y + H / 2 }, guideX: parent == null ? null : TX + (depth - 1) * 25 + 8 };
    rows.push(r); row.set(key, r);
  });
  const h = 40 + spec.length * 34 + 40, NOW = 1796731741000, hue = n => LK.HUES.find(([k]) => k === n)[1];
  const L = { mode: "tree", rows, row, rowOf: new Map(rows.map(r => [r.path, r.key])), prism: { x: 40, y: 20, w: 34, h: h - 40, inp: { x: 40, y: h / 2 } },
    pillar: { x: RX + 80, y: 20, w: 34, h: h - 40, out: { x: RX + 114, y: h / 2 } }, circles: [], w: RX + 114, h, tries: CO.tries(null) };
  const proc = (id, name, color, places) => ({ id, name, running: true, hue: color, parent: null, count: 1, trail: [[places.at(-1)[0], places.at(-1)[2]]], places, skipped: 0 });
  const pk = proc("g", "git", hue("pink"), [["f0/x", "read", NOW - 60], ["f1/x", "read", NOW - 50], ["f2/x", "read", NOW - 40], ["f2/y", "read", NOW - 30], ["f2/z", "read", NOW - 20]]);
  const am = proc("a", "cargo", hue("amber"), [["f0/x", "read", NOW - 10]]), pic = { at: NOW, seq: 1, procs: [pk, am], alerts: [], files: [], outside: [] };
  const tr = new Travel(), f = new Flow();
  tr.take(pic, NOW); f.take(L, pic, NOW, { travel: tr });
  let t = NOW, P = null;
  while (!(P = f.plans[0]) && t < NOW + 3000) { t += 16; f.step(t); }
  assert(P, "(a fan burst of git's)");
  const mid = P.at + BU.FAN_MS / 2;
  for (; t < mid; t += 16) f.step(t);
  f.step(mid);
  const ha = f.heads.get("a");
  ha.trail = [{ x: ha.x - 60, y: ha.y - 40, t: mid - 200 }, { x: ha.x - 30, y: ha.y - 20, t: mid - 100 }, { x: ha.x, y: ha.y, t: mid - 10 }];
  f.jumps.push({ id: "a", color: hue("amber"), from: { x: 100, y: 100 }, to: { x: 300, y: 200 }, at: mid - 10, until: mid - 10 + FL.JUMP_MS });
  // (The pointing part's levels: "cable" and "proc" one level, 0.22 for cargo, 0.5 for git.)
  const fade = (k, r) => (k === "cable" || k === "proc") ? (r === "a" ? 0.22 : r === "g" ? 0.5 : 1) : 1;
  const draw = ui => D.flowTails(L, f, { view: { z: 1 }, now: mid, ...ui });
  const lit = draw({}), faded = draw({ fade });
  const paths = el => walk(el).filter(n => n.kind === "path");
  const dashes = el => paths(el).filter(n => op(n, "path")[1].dash).map(n => paintOf(n).o);
  const trail = el => paths(el).filter(n => paintOf(n)?.color === hue("amber") && !op(n, "path")[1].dash && (op(n, "path")[1].calls ?? []).every(c => c[0] === "move_to" || c[0] === "line_to") && (op(n, "path")[1].calls ?? []).length > 1).map(n => paintOf(n).o);
  const dots = el => walk(el).filter(n => n.kind === "div" && op(n, "rounded_full") && op(n, "bg")?.[1]?.startsWith?.(hue("pink").slice(0, 7))).map(n => parseInt(op(n, "bg")[1].slice(7, 9), 16));
  const once = (o, l, k) => Math.abs(o - l * k) <= 0.021;
  const jl = dashes(lit)[0], jf = dashes(faded)[0];
  assert(jl > 0.3 && once(jf, jl, 0.22), `the jump's line at cargo's level once: ${jl} -> ${jf} (0.22 x 0.22 would be ${(jl * 0.0484).toFixed(3)})`);
  const tl = trail(lit), tf = trail(faded);
  assert(tl.length > 0 && tl.length === tf.length && tf.every((o, i) => once(o, tl[i], 0.22)), `cargo's trail at its level once (${tl} -> ${tf})`);
  const dl = dots(lit), df = dots(faded);
  assert(dl.length > 0 && dl.length === df.length && df.every((a, i) => Math.abs(a - dl[i] * 0.5) <= 6), `git's small comets and their dots at its level once (${dl.slice(0, 4)} -> ${df.slice(0, 4)})`);
  pass("the flow's new elements at their process's level once: a jump's dashed line, a travelling comet's trail and a burst's small comets dim as their cable does (fade(\"cable\", id), one level with \"proc\"), never by the product");
}

// ---- the dying bulb as the reference's flick() ("a bulb going to die"): three loops of unrelated periods (110-330 ms)
// each deep (down to 0.4-0.47: their product near 0.1), inside the life div going down over the time left -----------------
if (on()) {
  for (const key of ["src/a.rs", "src", "$TMPDIR/x", "", "Cargo.toml", "rift-moved-1-2-3"]) {
    const ps = LF.loopsOf(key), lows = LF.lowsOf(key), prod = lows.reduce((a, b) => a * b, 1);
    assert(ps.length === LF.LOOPS && ps.every(p => Number.isInteger(p) && p >= 110 && p <= 330) && new Set(ps).size === LF.LOOPS, `${key}: ${LF.LOOPS} periods of 110-330 ms (${ps})`);
    assert(ps.every((p, i) => p >= 110 + i * 220 / LF.LOOPS && p <= 110 + (i + 1) * 220 / LF.LOOPS), `${key}: spread over the range, one in each band (${ps})`);
    for (let i = 0; i < LF.LOOPS; i++) for (let j = i + 1; j < LF.LOOPS; j++) {
      const r = Math.max(ps[i], ps[j]) / Math.min(ps[i], ps[j]);
      assert([1, 1.5, 2, 2.5, 3].every(k => Math.abs(r - k) > 0.04 * k), `${key}: periods unrelated (${ps[i]} and ${ps[j]}: ${r.toFixed(3)})`);
    }
    // ((FP2) Deeper (0.15-0.3, the first the deepest), their product near 0.05 once both run.)
    assert(lows.length === LF.LOOPS && lows.every((l, i) => l >= LF.LOOP_LOWS[i][0] && l <= LF.LOOP_LOWS[i][1]) && lows[0] <= 0.2 && lows.every(l => l >= 0.15 && l <= 0.3) && prod <= 0.06 && prod >= 0.03, `${key}: each loop deep, their product near 0.05 (${lows}: ${prod.toFixed(3)})`);
    assert.deepEqual([LF.loopsOf(key), LF.lowsOf(key)], [ps, lows], `${key}: the same every time`);
  }
  assert.notDeepEqual(LF.lowsOf("src/a.rs"), LF.lowsOf("src/b.rs"), "uneven from row to row");
  const w = await treeWorld(), m = w.monitor(), F = LF.flickerMs(FAST.tick_s), r0 = dyingRows(w, m)[0], end = m.lifeU.ends.get(r0.key);
  await w.frame(Math.round(end - F - m.now()) + 40); await w.frame(70);
  const life = rowLife(w, r0.key), loops = loopsIn(life);
  assert.equal(loops.length, 1, `${r0.key} in its window's first half: one loop`);
  assert.deepEqual(loops.map(l => [l.from, l.to, l.period, l.easing]), LF.loopsOf(r0.key).slice(0, 1).map((p, i) => [1, LF.lowsOf(r0.key)[i], p, "ease-in-out"]), "from 1 down to its own low, at its own period, eased in and out");
  const t = op(life, "transition")?.[2], low = LF.DIE_FRAC * LF.rowLevel(m.L.row.get(r0.key));
  assert(near(opv(life, "opacity"), low) && t?.duration > 0 && t.duration <= F, `inside the life div going down to ${LF.DIE_FRAC} of its level over what's left (${opv(life, "opacity")}, ${t?.duration} ms)`);
  await w.frame(Math.max(0, Math.round(end - F * LF.MID - m.now())) + 30);
  assert.deepEqual(loopsIn(rowLife(w, r0.key)).map(l => [l.to, l.period]), LF.loopsOf(r0.key).map((p, i) => [LF.lowsOf(r0.key)[i], p]), "from its middle on: both loops");
  noErrors(w);
  pass(`the dying bulb as the reference's flick(): ${LF.LOOPS} loops of unrelated periods (110-330 ms, none near a small multiple of another), each deep (${LF.LOOP_LOW}-${LF.LOOP_HIGH}) and eased in and out, the second from the window's middle, drawn inside the life div going down to ${LF.DIE_FRAC} of its level over the time left`);
}

// ---- one hold: the rows' life reads the pointing part's (holds.tree, holds.files), from the pointer on a row until it
// lets go (its grace after the pointer left), no second hold of its own --------------------------------------------------
if (on()) {
  const w = await treeWorld(), m = w.monitor(), r0 = dyingRows(w, m)[0], hold = lastingRow(w, m, r0.key);
  assert(hold, "(a folder row that never ends)");
  await w.pointAt(spot(m, hold.key));
  assert(m.holds?.tree && m.lifeHolds().tree, "on a row: the tree held, its rows' life too");
  await w.leaveCanvas();
  assert(m.holds.tree && m.lifeHolds().tree, "just off the rows: still the pointing part's hold (its grace), so the life's too");
  let k = 0;
  for (; k < 40 && m.holds.tree; k++) { assert.equal(m.lifeHolds().tree, Boolean(m.holds.tree && !m.holds.tree.leftover), "the life's hold the pointing part's at each frame"); await w.frame(16); }
  assert(!m.holds.tree && !m.lifeHolds().tree && k > 3, `let go together (${k} frames)`);
  // (The files Inspector's list: the same, the pointing part's holds.files.)
  m.holds.files = { ids: [], last: new Map() };
  assert(m.lifeHolds().files, "the files list held: its rows' life too");
  m.holds.files = null;
  assert(!m.lifeHolds().files, "let go: not held");
  noErrors(w);
  pass("one hold: the rows' life reads the pointing part's holds (the tree's from the pointer on a row until it lets go after its grace, the files list's), never a second one of its own");
}

// ---- LF's leftovers: a row that ran out while the pointer held the tree (it stayed, dimmed) flickers about 0.6 s once
// the hold lets go (the tree still held meanwhile), then goes; the rest eases to the new layout --------------------------
if (on() && obsolete("merge-f3.mjs: section 5, LF's leftovers under the ticks held by the tree (T2: the held tree with ticks and the old group keys; B2 moves what holds with row life: a row whose life ran out while the tree was held flickers once let go, checklist 23)")) {
  const w = await treeWorld(), m = w.monitor(), F = LF.flickerMs(FAST.tick_s), r0 = dyingRows(w, m)[0], end = m.lifeU.ends.get(r0.key), hold = lastingRow(w, m, r0.key);
  await w.frame(Math.max(0, Math.round(end - F - m.now()) - 60));
  await w.pointAt(spot(m, hold.key));
  assert(m.holds.tree, "held from before its window");
  // (Past its end while held: in place, dimmed, no flicker.)
  while (m.now() < end + 200) await w.frame(50);
  assert(w.byId(`row:${r0.key}`) && loopsIn(w.tree().root).length === 0, `${r0.key} ran out while held: in place, no flicker`);
  await w.leaveCanvas();
  for (let k = 0; k < 40 && m.lifeHolds().tree; k++) await w.frame(16);
  const held = m.holds.tree, life = rowLife(w, r0.key), t = op(life, "transition")?.[2];
  assert(held?.leftover?.keys?.has(r0.key) && m.L.held, "let go: its leftover bulb first, the tree still held (nothing moves meanwhile)");
  assert.equal(loopsIn(life).length, 1, `${r0.key}: its bulb (its first loop)`);
  assert(near(opv(life, "opacity"), LF.DIE_FRAC * LF.rowLevel(m.L.row.get(r0.key))) && near(t?.duration ?? 0, LF.LEFTOVER_MS, 40), `its life div going down to ${LF.DIE_FRAC} of its level over about ${LF.LEFTOVER_MS} ms (${t?.duration})`);
  const before = m.L.rows.map(r => r.key);
  // (A look at the holds meanwhile (the pointer's rest, another hover): the tree still held till the bulb's end.)
  await w.frame(Math.round(LF.LEFTOVER_MS / 2));
  S.call(w.root, "event", cx => m.holdsCheck(cx));
  assert(m.holds.tree?.leftover && m.L.row.has(r0.key) && loopsIn(rowLife(w, r0.key)).length >= 1, "half way: still held, still flickering");
  await w.frame(Math.round(LF.LEFTOVER_MS / 2) + 40); await w.frame(50);
  assert(!m.holds.tree && !m.L.held && !m.L.row.has(r0.key) && !w.byId(`row:${r0.key}`), `then it goes, the hold let go (${m.L.rows.length} rows of ${before.length})`);
  assert(m.L.rows.every(r => [0, 1, LF.LOOPS].includes(loopsIn(rowLife(w, r.key)).length)), "no loops left half");
  noErrors(w);
  pass(`LF's leftovers: a row that ran out while the pointer held the tree stays in place, dimmed, unflickering; once the hold lets go it flickers about ${LF.LEFTOVER_MS} ms (its bulb, the tree still held), then goes`);
}

// ---- E6's run id, the mod's side: each picture's run kept with its seq and sent right after --after, only when its engine
// gives one (an engine before E6 refuses --run); serve started again (a new run, its seqs counted again) answered at once,
// never taken for the same run (a new picture though its seq is the copy's), the call after it naming the new run ------
if (on()) {
  const w = await treeWorld(), m = w.monitor(), nexts = () => w.core.calls.filter(c => c[0] === "next");
  const runArg = c => (c.includes("--run") ? c[c.indexOf("--run") + 1] : null), R1 = 1796731741000123, R2 = 1796731799000456;
  assert(nexts().length > 0 && nexts().every(c => !c.includes("--run")) && m.run == null, "an engine before E6 (no run in its pictures): no --run, ever");
  const s0 = m.seq;
  w.core.run = R1;
  w.core.push({ ...lastPic(), seq: s0 + 1 });
  await w.frame(); await w.frame(10);
  const c1 = nexts().at(-1), i1 = c1.indexOf("--after");
  assert(m.seq === s0 + 1 && m.run === R1, `its run kept with its seq (${m.seq}, ${m.run})`);
  assert.equal(c1.slice(i1, i1 + 4).join(" "), `--after ${s0 + 1} --run ${R1}`, `sent right after --after: ${c1.join(" ")}`);
  // (serve started again: the waiting call ends (its socket closed), its pictures count again under a new run, the first
  // with the copy's seq.)
  w.core.restart(R2);
  w.core.push({ ...lastPic(), seq: s0 + 1 });
  await w.frame();
  const t0 = Date.now();
  for (let k = 0; k < 200 && m.run !== R2; k++) await w.frame(50);
  assert(m.run === R2 && m.seq === s0 + 1 && Date.now() - t0 < 3000, `the new run's picture, its seq the copy's, answered at once (${Date.now() - t0} ms; run ${m.run})`);
  await w.frame(10);
  const c2 = nexts().at(-1);
  assert(runArg(c2) === String(R2) && c2[c2.indexOf("--after") + 1] === String(s0 + 1), `the call after it names the new run: ${c2.join(" ")}`);
  // (An engine before E6 again (another space, a picture with no run): no --run; one that refuses it never gets one.)
  w.core.noRun = true; w.core.run = null;
  w.core.push({ ...lastPic(), seq: s0 + 2, run: null });
  await w.frame(); await w.frame(10);
  assert(m.run === null && !nexts().at(-1).includes("--run"), `a picture with no run: none sent (${nexts().at(-1).join(" ")})`);
  assert.equal(w.core.refused.length, 0, `nothing the engine would refuse (${JSON.stringify(w.core.refused[0] ?? null)})`);
  noErrors(w);
  pass("E6's run id: each picture's run kept with its seq, sent right after --after only when the engine gives one; serve started again (a new run, the copy's seq) answered at once and taken, the call after it naming the new run; none to an engine before E6");
}

// ---- UX1's zoom-out with both Inspectors on the grid: resting on a comet row glides the view out to fit its lit rows;
// the files Inspector holds where it was on screen meanwhile, as the process Inspector does (heldAt), then is on the grid
// where it was --------------------------------------------------------------------------------------------------------
if (on() && obsolete2b("merge-f3.mjs 6: UX1's zoom-out with both Inspectors on the grid (no zoom or grid Inspector in tree mode)")) {
  const w = await treeWorld(), m = w.monitor(), cv = m.canvas;
  assert(!m.pinned() && !m.filesPinned(), "(both Inspectors on the grid)");
  const ra = m.D.procs.find(p => !p.dim && w.byId(`insp-proc:${p.id}`) && m.spreadItems(String(p.id)).length >= 2);
  assert(ra, "(a comet row with two lit rows or more)");
  const items = m.spreadItems(String(ra.id)), r0 = items[0], z1 = 2.5;
  await setView(w, { x: r0.x + r0.w / 2 - cv.w / 2 / z1, y: r0.y + r0.h / 2 - cv.h / 2 / z1, z: z1 }); await w.frame(700);
  // (The files Inspector put in view on the grid, the process Inspector too.)
  const v = cv.v, F0w = m.filesAt().w, P0w = m.panelAt().w;
  // ((FW) Both kept on the grid (pin false): no choice kept would give them their first places, pinned.)
  S.setShared(`comet.files.${m.form}`, { pin: false, grid: { [m.gridKey()]: { x: v.x + (cv.w - F0w - 20) / v.z, y: v.y + 20 / v.z } } });
  S.setShared(`comet.insp.${m.form}`, { pin: false, grid: { [m.gridKey()]: { x: v.x + 20 / v.z, y: v.y + 20 / v.z } } });
  await w.frame(); await w.frame(50);
  const F0 = { ...m.filesAt() }, P0 = { ...m.panelAt() }, v0 = { ...cv.v };
  assert(near(F0.x, cv.w - F0w - 20, 1e-6) && near(P0.x, 20, 1e-6), `(both in view: files at ${F0.x}, process at ${P0.x})`);
  void P0w;
  await w.hover(`insp-proc:${ra.id}`);
  await w.frame(300);
  assert(cv.glide?.fly || cv.v.z < v0.z, "a rest on the row: the view glides out");
  let steps = 0, held = true;
  const same = (a, b) => near(a.x, b.x, 1e-6) && near(a.y, b.y, 1e-6) && near(a.w, b.w, 1e-6) && near(a.h, b.h, 1e-6);
  for (let i = 0; i < 90 && cv.glide; i++) { await w.frame(16); steps++; held = held && same(m.filesAt(), F0) && same(m.panelAt(), P0); }
  assert(held && steps >= 3 && cv.v.z < v0.z, `the glide out (${steps} steps, the zoom ${v0.z} to ${cv.v.z.toFixed(3)}): both Inspectors held where they were on screen at every step (files at ${JSON.stringify(m.filesAt())})`);
  await w.hover(`insp-proc:${ra.id}`, false);
  for (let i = 0; i < 90 && cv.glide; i++) { await w.frame(16); held = held && same(m.filesAt(), F0); }
  assert(held && near(cv.v.z, v0.z, 1e-9) && !m.filesHeldAt?.(), "held on the way back too, then on the grid where it was");
  await setView(w, { x: v0.x + 100 / v0.z, y: v0.y, z: v0.z });
  assert(near(m.filesAt().x, F0.x - 100, 1e-6), "on the grid again: a pan moves it with the map");
  noErrors(w);
  pass(`UX1's zoom-out with both Inspectors on the grid: a comet row's rest glides the view out (${steps} steps) to fit its lit rows, the files Inspector held where it was on screen as the process Inspector is, back exactly, then on the grid again`);
}

// ---- TP's patched rows under LF's life and PT's fades: a new file appearing above a row keeps that row's object, its div's
// id and its life div's (their native transitions run on across the change); the row glides down to its new place -------
if (on() && obsolete("merge-f3.mjs: section 7, TP's patched rows under LF's life and PT's fades (TP's patch replaced by T2's index: rows kept by key, t2.mjs 6)")) {
  const w = await treeWorld(), m = w.monitor();
  // (A row under $TMPDIR, below the space's own rows; a new file touched at the space's top level appears above it.)
  const R = m.L.rows.find(r => r.root === "$TMPDIR" && r.depth >= 1 && !r.sens && Number.isFinite(r.y));
  assert(R, "(a row under $TMPDIR)");
  await setView(w, { x: R.x - 40, y: R.y - 200, z: 1 }); await w.frame(50);
  assert(w.byId(R.id) && rowLife(w, R.key), "(drawn, with its life div)");
  const o0 = m.L.row.get(R.key), y0 = R.y, key = R.key;
  // ((L2) Round 2b: drawn at its place in the file list (list.js places(): the list's own px), not the free map's.)
  const y0p = m.list.places().at.get(key)?.y;
  const was0 = m.lifeWas?.rows?.get(key);
  assert(was0 && opv(w.byId(`row:${key}`), "opacity") != null, "(drawn with its life's target kept and the pointing level on its own div)");
  const pic = lastPic(), p0 = pic.files.find(f => Array.isArray(f.who) && f.who.length && !f.folder);
  pic.seq = m.seq + 1;
  // (In the engine's order of paths: a patch keeps the entries' order, a change of it lays out afresh.)
  const np = "0000-new.txt", at = pic.files.findIndex(f => f.path > np);
  pic.files.splice(at < 0 ? pic.files.length : at, 0, { ...JSON.parse(JSON.stringify(p0)), path: np, last: pic.at - 5, did: "write" });
  w.core.push(pic);
  await w.frame(); await w.frame(20);
  const r1 = m.L.row.get(key), nw = m.L.row.get(np);
  assert(nw && nw.y < r1.y, `the new file's row above it (${nw?.y} < ${r1?.y})`);
  assert(r1 === o0 && r1.y > y0, `the same row object, moved down (${y0} -> ${r1.y}): patched, not laid out afresh`);
  const el = w.byId(`row:${key}`), life = rowLife(w, key);
  assert(el && life && S.idOf(el) === `row:${key}` && S.idOf(life) === `life:${key}`, "its div and its life div drawn with the same ids");
  const top = opv(el, "top"), p1 = m.list.places().at.get(key)?.y;
  assert(near(top, p1, 1e-6) && p1 > y0p && op(el, "spring")?.[1] === "top", `at its new place in the list (${top}, was ${y0p}; its top's spring glides it there)`);
  assert(m.lifeWas.rows.has(key) && op(life, "transition")?.[2]?.duration !== undefined, "its life's target carried over: its opacity transition runs on (no first draw)");
  assert(op(el, "transition")?.[1] === "opacity", `the pointing level's native fade on its own div kept (${JSON.stringify(op(el, "transition"))})`);
  noErrors(w);
  pass(`TP's patch under LF's life and PT's fades: a new file above ${key} keeps its row object, its div's id and its life div's, so their transitions run on; it moves ${Math.round(r1.y - y0)} px down`);
}

console.log(`\n${passed} sections passed`);
