// Part ALERT-2C (Dec 15 2026): ⚠ is a kind like the others, and there is no sign for an alert he didn't see (the owner,
// Dec 14 ~23:00: "their life runs out like others. It does not have to wait for me to view"; "It behaves like any other.
// It's just that particular one is where I can add my own list"; "it's ok if there is no sign"). Each section fails on
// 031f6248 (the base: COMET_MOD=<its mod/mods/comet>) at the check its line names:
//    1. an alert's red row lives its Row life and goes, seen or not, ⚠ lit alone, with 👁, or none lit: red while it
//       lives (the folders above it red, first in the files Inspector, its words on the hover), gone from the tree and
//       the files Inspector at its end (031f6248: SHOW-M6's hold kept it while ⚠ was on and it was unseen);
//    2. the whole-space view's sensitive row ends at its life as the tree's: gray past it, no red, no ⚠ icon (031f6248:
//       red past its life, C39);
//    3. ⚠'s count is the files with an alert whose rows live, as the other chips': it drops with the row, seen or not
//       (031f6248: an unseen alert's file counted till seen); a new alert's file counts the frame its row lights, seen or
//       not, with nothing else to draw the chips then (031f6248: a seen one's waited for the next layout);
//    4. the ⚠ chip's hint is the other chips' sentence: no "alerts since you last looked", no "files with an alert";
//    5. the tabs: no red dot and no words for a space's alerts not seen yet; comet.open carries no unseen count;
//    6. an alert alone: its box loses ticks like any other (the visible set's decaying; its Health's clock not held; the
//       drawn set lets it go when they run out), so the per-second layout comes and the project row's meter runs down
//       as with a plain row alone (031f6248: a still bar at 642 of 700 px until the alert's flicker, MOD-2C6d's note);
//    7. (ALERT-2Cb, REV-ALERT-COUNTS issue 1; fails on f47ed1ed) History doesn't wait for "seen": with History on, an
//       unseen alert's file below the line goes at the History setting and with the 🧹 as a plain one does, and History
//       given the alerts as f47ed1ed's monitor gave them keeps none of them past its setting or through a clear, and
//       lets them go by their age under the files cap and the 6,000-path cut (f47ed1ed: main.js histOpts handed it the
//       unseen alerts; it kept them past its setting and through the 🧹 and let them go last under both caps, until the
//       copy closed and sent "seen");
//   node tests/mod/alert2c.mjs        (ALERT2C_ONLY=n: one section; 3a, 3b, 3c, 5a, 5b, 6a, 6b, 7a, 7b: one part)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, opv, loadMod, riftSpace, modFile, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
await loadMod();
const RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const LK = await import(modFile("look")), TV = await import(modFile("treevis")), V = await import(modFile("view"));
const ONLY = process.env.ALERT2C_ONLY ?? null;
const on = n => ONLY === null || ONLY === String(n) || ONLY.startsWith(String(n)) && /^[a-g]$/.test(ONLY.slice(String(n).length));
const part = (n, x) => ONLY === null || ONLY === String(n) || ONLY === `${n}${x}`;
const H = () => globalThis.__cometHost;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: o.argv ?? [name], argc: (o.argv ?? [name]).length, terminal: o.terminal ?? "w1:p1", tab: 1, agent: o.agent ?? null,
    parent: o.parent ?? null, running: o.running ?? true, started: o.started ?? 0, ended: o.ended ?? null, count: 1, at: o.at ?? null, trail: o.trail ?? [],
    files: o.files ?? [], places: o.places ?? [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false };
}
// An entry touched by WHO: [[id, kind, count, t], ...] (its own kind and time its newest's), O on top.
const entry = (path, who, o = {}) => { const top = who.reduce((a, w) => w[3] >= a[3] ? w : a); return { path, did: top[1], last: top[3], score: 1, who, ...o }; };
function picture(seq, at, procs, files, o = {}) {
  return { comet: 1, kind: "picture", seq, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: o.outside ?? [], alerts: o.alerts ?? [],
    unseen: o.unseen ?? (o.alerts ?? []).length, hidden_reads: 0, missed: 0 };
}
const K = "1@1/kiro", CT = "1@1/cat", NV = "2@1/nvim";
const ENV = "cfg/.env";
// The scene at T: kiro (an agent) ran cat, which read cfg/.env (sensitive, an alert) AGO ms before T; with PLAIN, nvim
// wrote src/c.rs then too. UNSEEN: the alerts not seen yet (the engine's count).
function scene(T, seq, o = {}) {
  const ago = o.ago ?? 300, procs = [proc(K, "kiro", { agent: "kiro", started: T - 900_000 })], files = [];
  if (o.alert !== false) {
    procs.push(proc(CT, "cat", { parent: K, started: T - ago - 50, at: ENV, places: [[ENV, "read", T - ago]], argv: ["cat", ENV] }));
    files.push(entry(ENV, [[CT, "read", 1, T - ago]], { sensitive: true }));
  }
  if (o.plain) { procs.push(proc(NV, "nvim", { terminal: "w1:p2", started: T - 300_000, at: "src/c.rs", places: [["src/c.rs", "write", T - ago]] })); files.push(entry("src/c.rs", [[NV, "write", 1, T - ago]])); }
  return picture(seq, T, procs, files, o.alert === false ? {} : { alerts: [{ path: ENV, proc: CT, at: T - ago }], unseen: o.unseen ?? 1 });
}
const walk = (n, out = []) => { if (!n || typeof n !== "object") return out; out.push(n); for (const k of n.kids ?? []) walk(k, out); return out; };
// (Drawn red: RED's frame, icon or meter, or the sensitive card's fill, anywhere in element EL.)
const RED = LK.RED.toLowerCase(), SBG = LK.SENS_BG.toLowerCase();
const anyRed = el => Boolean(el) && walk(el).some(x => (x.ops ?? []).some(o => o.slice(1).some(v => typeof v === "string" && (v.toLowerCase().startsWith(RED) || v.toLowerCase() === SBG))));
const rowOf = (m, p) => { const k = m.L?.rowOf?.get(p); return k === undefined ? null : m.L.row?.get(k) ?? null; };
const chip = (w, k) => text(w.byId(`top-kind:${k}`)).trim();
const hintNow = w => text(w.byId("comet-hint"));
// (The frames until COND holds, STEP ms each, at most N.)
const until = async (w, cond, step = 50, n = 80) => { for (let i = 0; i < n && !cond(); i++) await w.frame(step); return cond(); };
// (The tree's list as GPUI sends its pointer, as r2fe.mjs drives it: one element, the row under the pointer its own hit test.)
const listEl = w => w.byId("map-scroll");
const evAt = (w, p) => { const z = w.h.zoom ?? 1; return { position: { x: 100 + p.x * z, y: 100 + p.y * z }, local_position: { x: p.x * z, y: p.y * z }, modifiers: {} }; };
const rowHover = async (w, k) => { const m = w.monitor(), b = m.rowBox(k); assert(b, `row ${k} on the list`); const p = { x: b.x + Math.min(b.w / 2, 80), y: b.y + b.h / 2 };
  assert.equal(m.list.hit(p)?.el, `row:${k}`, `${k} under the pointer`); const c = listEl(w); if (!w.pointer.has("map-scroll")) { w.pointer.add("map-scroll"); w.fire(c, "on_hover", true); }
  w.fire(c, "on_mouse_move", evAt(w, p)); return w.frame(); };
const open = async (o = {}) => {
  const w = await world({ pics: [], history: "off", ...(o.world ?? {}) }), m = w.monitor();
  await w.frame(100);
  return { w, m };
};

// ---- 1. An alert's red row lives its Row life and goes, seen or not, whatever chips are lit ----------------------------
if (on(1)) {
  for (const [lit, unseen] of [[["alert"], 1], [["alert", "read"], 1], [[], 1], [["alert"], 0], [[], 0]]) {
    const what = `${lit.length ? lit.map(k => k === "alert" ? "⚠" : "👁").join(" + ") : "none"} lit, ${unseen ? "unseen" : "seen"}`;
    const { w, m } = await open();
    for (const k of lit) await w.click(`top-kind:${k}`);
    const T = H().clock + 50;
    w.core.push(scene(T, 1, { unseen, plain: true }));
    // (Cable first: the row lights when its ripple arrives, about a second after the take.)
    assert(await until(w, () => rowOf(m, ENV)?.live === true && rowOf(m, ENV)?.sens === true), `${what}: .env's row lights (${JSON.stringify(rowOf(m, ENV))})`);
    await w.lights(); await w.frame(); await w.frame();
    // (How an alert looks while it lives, kept: red, the folders above red, first in the files Inspector, its words.)
    const r = rowOf(m, ENV), cfg = rowOf(m, "cfg");
    assert(r.color === LK.RED && anyRed(w.byId(`row:${r.key}`)), `${what}: drawn red while it lives`);
    assert(!cfg || cfg.sensIn === true, `${what}: the folder above it red while it lives`);
    assert.equal(m.F?.rows?.[0]?.path, ENV, `${what}: first in the files Inspector`);
    assert.equal(chip(w, "alert"), "1", `${what}: ⚠ counts it`);
    if (!lit.length) {
      await rowHover(w, r.key);
      assert(/\.env/.test(hintNow(w)) && /\u26a0 a sensitive file/.test(hintNow(w)), `${what}: its words on the hover say what it is (${hintNow(w)})`);
      w.fire(listEl(w), "on_hover", false); w.pointer.delete("map-scroll"); await w.frame(700);
    }
    // (Its Row life (10 s from its light) and its bulb over: gone, seen or not, whatever is lit.)
    const gone = await until(w, () => !m.L.rowOf.has(ENV), 500, 30);
    assert(gone, `${what}: .env's row goes at its Row life (031f6248 with ⚠ lit and the alert unseen: held past it) (${JSON.stringify(rowOf(m, ENV))})`);
    await w.frame(); await w.frame();
    assert(!(m.F?.rows ?? []).some(x => x.path === ENV), `${what}: and leaves the files Inspector`);
    assert.equal(chip(w, "alert"), "0", `${what}: ⚠ 0 once its row has gone`);
    assert.equal(m.pic?.unseen, unseen, `${what}: (the engine's count as it was: nothing seen meanwhile)`);
    assert.deepEqual([...(m.filters.kinds ?? [])].sort(), [...lit].sort(), `${what}: (the chips as lit)`);
    noErrors(w);
  }
  pass("1: an alert's red row lives its Row life and goes, unseen or seen, ⚠ lit alone, ⚠ with 👁, or none lit; red while it lives (the folder above red, first in the files Inspector, its words on the hover)");
}

// ---- 2. The whole-space view's sensitive row ends at its life as the tree's -----------------------------------------------
if (on(2)) {
  const { w, m } = await open({ world: { shared: { "comet.dead": "gray" } } });
  const T = H().clock + 50;
  w.core.push(scene(T, 1, { plain: true }));
  assert(await until(w, () => rowOf(m, ENV)?.live === true && rowOf(m, ENV)?.sens === true), `(the whole space shown, .env's row lit) (${JSON.stringify(rowOf(m, ENV))})`);
  await w.lights(); await w.frame(); await w.frame();
  assert(m.L.gray === true || m.filters.last?.gray === true, "(the whole-space view)");
  assert(anyRed(w.byId(`row:${rowOf(m, ENV).key}`)), "red while it lives");
  // (Past its life: the row stays (the whole space's rows all do), gray as any other touched row past its life.)
  assert(await until(w, () => rowOf(m, ENV)?.live === false && rowOf(m, "src/c.rs")?.live === false, 500, 30), "(both rows past their life)");
  await w.frame(); await w.frame();
  const r = rowOf(m, ENV), c = rowOf(m, "src/c.rs");
  assert(c && c.gray === true && c.color === null, `(nvim's row past its life: gray) (${JSON.stringify(c && { gray: c.gray, color: c.color })})`);
  assert(r && r.gray === true && r.sens === false && r.color === null && !anyRed(w.byId(`row:${r.key}`)), `.env's row past its life: gray as nvim's, not red (031f6248: red past its life) (${JSON.stringify(r && { gray: r.gray, sens: r.sens, color: r.color })})`);
  assert(!w.ids(x => x.startsWith("row:")).some(id => anyRed(w.byId(id))), "no row drawn red past its life");
  assert.equal(chip(w, "alert"), "0", "⚠ 0 with it");
  noErrors(w);
  pass("2: the whole-space view's sensitive row is red while it lives and gray past its life, as every touched row there (no red, no ⚠ icon)");
}

// ---- 3. ⚠'s count follows its rows -----------------------------------------------------------------------------------------
if (on(3)) {
  // (a) An unseen alert's file counts while its row lives, then 0: no unseen part (no layout's counts: entryLives too).
  if (part(3, "a")) {
    const { w, m } = await open();
    const T = H().clock + 50;
    w.core.push(scene(T, 1));
    assert(await until(w, () => rowOf(m, ENV)?.live === true), "(.env lit)");
    await w.lights(); await w.frame(); await w.frame();
    assert.equal(chip(w, "alert"), "1", "(a) ⚠ 1 while its row lives");
    assert(await until(w, () => !m.L.rowOf.has(ENV), 500, 30), "(its row gone)");
    await w.frame(); await w.frame();
    assert(m.pic.unseen === 1 && m.pic.seq === 1, "(the alert unseen, no new picture)");
    assert.equal(chip(w, "alert"), "0", `(a) ⚠ 0 once its row has gone, the alert unseen (031f6248: 1 until seen) (${chip(w, "alert")})`);
    assert.equal(m.alertCount(), 0, "(a) its count 0");
    const TB = await import(modFile("tabs")), p = m.pic;
    assert.equal(TB.alertFiles(p, TB.entryLives(p, p.at, 10_000)), 1, "(a) without a layout: 1 while its entry's row lives");
    assert.equal(TB.alertFiles(p, TB.entryLives(p, p.at + 10_000, 10_000)), 0, "(a) and 0 past it, unseen (031f6248: 1)");
    noErrors(w);
  }
  // (b) A new alert's file counts in the frame its row lights, seen or not: with the kinds' counts the same then (no other
  // change moves the chips), only ⚠'s own next can draw it.
  if (part(3, "b")) for (const unseen of [1, 0]) {
    const { w, m } = await open();
    const T = H().clock + 50;
    // (A quiet picture first: cat's read of src/x.rs already lit, so 👁 stays 1 when .env's read lights later.)
    const q = scene(T, 1, { alert: false });
    q.procs.push(proc(CT, "cat", { parent: K, started: T - 2000, at: "src/x.rs", places: [["src/x.rs", "read", T - 1500]] }));
    q.files.push(entry("src/x.rs", [[CT, "read", 1, T - 1500]]));
    w.core.push(q);
    assert(await until(w, () => rowOf(m, "src/x.rs")?.live === true), "(src/x.rs lit)");
    await w.lights();
    await w.frame(500); await w.frame();
    // (Then cat reads .env: a new row, its light after its ripple; ⚠ is checked frame by frame against the row drawn.)
    const T2 = H().clock + 50, p = JSON.parse(JSON.stringify(q));
    Object.assign(p, { seq: 2, at: T2, alerts: [{ path: ENV, proc: CT, at: T2 - 30 }], unseen });
    Object.assign(p.procs.find(x => x.id === CT), { at: ENV, places: [["src/x.rs", "read", T - 1500], [ENV, "read", T2 - 30]] });
    p.files.push(entry(ENV, [[CT, "read", 1, T2 - 30]], { sensitive: true }));
    w.core.push(p);
    const bad = [];
    let litAt = null;
    for (let i = 0; i < 200; i++) {
      await w.frame(16);
      const r = rowOf(m, ENV), el = r ? w.byId(`row:${r.key}`) : null, drawnLit = Boolean(r?.live && r.sens && el && anyRed(el));
      const a = chip(w, "alert");
      if (drawnLit && litAt === null) litAt = i;
      if (litAt !== null && a !== "1") bad.push(`frame ${i}: ⚠ ${a} with .env drawn lit`);
      if (litAt !== null && i > litAt + 5) break;
    }
    assert(litAt !== null, `(${unseen ? "unseen" : "seen"}: .env's row lit)`);
    assert(!bad.length, `(b, ${unseen ? "unseen" : "seen"}) ⚠ counts .env from the frame its row is drawn lit (031f6248, a seen alert: ⚠ 0 until a layout) (${bad.slice(0, 3)})`);
    noErrors(w);
  }
  // (c) Touched again before its first light: ⚠ counts it at the moment 👁 does (the counts' rule, LiveCounts.livesShown: no
  // later than its light as first seen), frame by frame; and ⚠'s next (LiveCounts.heldTo) is where livesShown flips, pure:
  // a light a newer touch put off (flow.js lightWaits takes a row's latest) still counts at its first.
  if (part(3, "c")) {
    const TB = await import(modFile("tabs")), C = new TB.LiveCounts(), W = p => p === ENV ? 200 : null;
    C.set(ENV, [1e12, -Infinity, -Infinity, -Infinity, -Infinity], 0);
    C.prev.set(ENV, { at: 0, ends: null, due: 100 });
    assert.equal(C.heldTo(ENV, W), 100, "(c) held to its light as first seen (100), not the later one (200)");
    assert(C.livesShown(ENV, 99, W) === false && C.livesShown(ENV, 101, W) === true, "(c) livesShown flips there");
    assert.equal(C.heldTo("x", W), null, "(c) a path not held: null");
    C.prev.set(ENV, { at: 0, ends: null });
    assert.equal(C.heldTo(ENV, W), 200, "(c) no light first seen yet: its light now");
    assert.equal(C.heldTo(ENV, p => null), null, "(c) no light waiting: null");
  }
  if (part(3, "c")) for (const gap of [150, 400]) {
    const { w, m } = await open();
    const T = H().clock + 50;
    const q = scene(T, 1, { alert: false });
    q.procs.push(proc(CT, "cat", { parent: K, started: T - 2000, at: "src/x.rs", places: [["src/x.rs", "read", T - 1500]] }));
    q.files.push(entry("src/x.rs", [[CT, "read", 1, T - 1500]]));
    w.core.push(q);
    assert(await until(w, () => rowOf(m, "src/x.rs")?.live === true), "(src/x.rs lit)");
    await w.lights(); await w.frame(500); await w.frame();
    // (cat reads .env, then LESS, a program new then (its cable grows first), reads it again GAP ms on.)
    const LS = "1@1/less", T2 = H().clock + 50;
    const next = (seq, at, again) => { const p = JSON.parse(JSON.stringify(q)); Object.assign(p, { seq, at, alerts: [{ path: ENV, proc: CT, at: T2 - 30 }, ...(again ? [{ path: ENV, proc: LS, at: at - 30 }] : [])], unseen: again ? 2 : 1 });
      Object.assign(p.procs.find(x => x.id === CT), { at: ENV, places: [["src/x.rs", "read", T - 1500], [ENV, "read", T2 - 30]] });
      if (again) p.procs.push(proc(LS, "less", { parent: K, started: at - 60, at: ENV, places: [[ENV, "read", at - 30]], argv: ["less", ENV] }));
      p.files.push(entry(ENV, [[CT, "read", 1, T2 - 30], ...(again ? [[LS, "read", 1, at - 30]] : [])], { sensitive: true })); return p; };
    w.core.push(next(2, T2, false));
    const bad = [];
    let both = 0, pushed = false;
    for (let i = 0; i < 200; i++) {
      await w.frame(16);
      if (!pushed && H().clock >= T2 + gap) { w.core.push(next(3, H().clock + 10, true)); pushed = true; }
      const eye = chip(w, "read"), a = chip(w, "alert");
      if ((eye === "2") !== (a === "1")) bad.push(`frame ${i}: 👁 ${eye}, ⚠ ${a}`);
      if (eye === "2" && a === "1") both++;
      if (both > 5) break;
    }
    assert(both > 0, `(c, ${gap} ms) (.env counted by both)`);
    assert(!bad.length, `(c, ${gap} ms) ⚠ counts .env exactly when 👁 does, touched again before its light (${bad.slice(0, 3)})`);
    noErrors(w);
  }
  pass("3: ⚠ counts the files with an alert whose rows live, as the other chips: it drops with the row, unseen or not, and a new alert's file counts from the frame its row lights, seen or not, as 👁 counts it when touched again before its light");
}

// ---- 4. The ⚠ chip's hint is the other chips' sentence ---------------------------------------------------------------------
if (on(4)) {
  const { w, m } = await open();
  const T = H().clock + 50;
  w.core.push(scene(T, 1, { unseen: 3 }));
  assert(await until(w, () => rowOf(m, ENV)?.live === true), "(.env lit)");
  await w.lights(); await w.frame(); await w.frame();
  const words = async k => { await w.hover(`top-kind:${k}`); const s = hintNow(w); await w.hover(`top-kind:${k}`, false); return s; };
  const a = await words("alert"), r = await words("read");
  assert(!/since you last looked|with an alert|alerts? you haven't seen/.test(a), `⚠'s words say nothing of alerts not seen, nor its files (031f6248: "· 1 file with an alert · 3 alerts since you last looked: …") (${a})`);
  assert.equal(a.replace("turn alerts on", "turn read on"), r, `⚠'s sentence is 👁's but for the click's kind (${a} | ${r})`);
  await w.click("top-kind:alert");
  const a2 = await words("alert"), r2 = await words("read");
  assert(a2.startsWith("Only alerts · click a lit chip to turn it off") && a2.endsWith("turn alerts off") && r2.startsWith("Only alerts ·") && r2.endsWith("turn read on"), `lit: the chips' words, each chip's click (${a2} | ${r2})`);
  noErrors(w);
  pass("4: the ⚠ chip's hint is the other chips' sentence (what the chips on show, its click): no alerts since you last looked, no files with an alert");
}

// ---- 5. The tabs: no sign for a space's alerts not seen ---------------------------------------------------------------------
if (on(5)) {
  const API = riftSpace({ id: "sp2", name: "api", index: 2, active: false, folder: "/Users/owner/api" });
  const w = await world({ spaces: [riftSpace(), API], pics: [], size: [1920, 1080], history: "off" }), m = w.monitor();
  await w.frame(100);
  // (Both recorded, api with 2 alerts not seen as comet-core's open answer says; rift's picture with 3.)
  w.core.names.sp2 = "api"; w.core.open.set("sp2", 1); w.core.unseen.sp2 = 2; w.core.unseen[RIFT] = 3;
  const T = H().clock + 50;
  w.core.push(scene(T, 1, { unseen: 3 }));
  assert(await until(w, () => m.pic?.seq === 1), "(the picture)");
  // (comet's own copy shares comet-core's open answer: nav.js share.)
  if (part(5, "b")) {
    S.call(w.root, "event", () => m.nav.share({ spaces: [{ id: RIFT, name: "rift", since: 1, unseen: 3 }, { id: "sp2", name: "api", since: 1, unseen: 2 }] }));
    await w.frame(); await w.frame();
    const open = w.h.shared.get("comet.open");
    assert.deepEqual(open?.spaces, [{ id: RIFT, name: "rift" }, { id: "sp2", name: "api" }], `(b) comet.open carries no unseen count (031f6248: unseen 3 and 2) (${JSON.stringify(open?.spaces)})`);
  }
  // (Even a comet.open another copy wrote with unseen counts in it draws no dot.)
  S.setShared("comet.open", { at: Date.now(), spaces: [{ id: RIFT, name: "rift", unseen: 3 }, { id: "sp2", name: "api", unseen: 2 }] });
  await w.frame(5); await w.frame();
  assert(w.byId("top-tab:sp2"), "(api's tab)");
  if (part(5, "a")) {
  assert(!w.ids(x => x.startsWith("top-tab-dot:")).length, `no tab's red dot, api's 2 alerts not seen (031f6248: top-tab-dot:sp2) (${w.ids(x => x.startsWith("top-tab-dot:"))})`);
  assert(!w.ids(x => x.startsWith("top-tab")).some(id => anyRed(w.byId(id)) && !/-x:|-join:/.test(id)), "nothing red in the tabs");
  await w.hover("top-tab:sp2");
  assert(!/alert/.test(hintNow(w)), `api's tab says nothing of its alerts (031f6248: "· 2 alerts you haven't seen") (${hintNow(w)})`);
  await w.hover("top-tab:sp2", false);
  await w.hover(`top-tab:${RIFT}`);
  assert(!/alert/.test(hintNow(w)), `nor the shown tab of its 3 (${hintNow(w)})`);
  await w.hover(`top-tab:${RIFT}`, false);
  // (A tab's room doesn't change with alerts not seen: as wide as with none.)
  const TB = await import(modFile("tabs")), TP = await import(modFile("topbar"));
  const tabs = TB.tabsOf({ open: { spaces: [{ id: "sp2", name: "api", unseen: 2 }] }, spaces: [riftSpace(), API], here: RIFT });
  const api = tabs.find(t => t.id === "sp2"), still = { ...api, close: false };
  assert(!("unseen" in api) && TP.treeTabW(still, 160, false) === TP.treeTabW({ ...still, unseen: 0 }, 160, false), "a tab not closable: as wide with alerts not seen as with none (031f6248: a dot's slot more)");
  assert.equal(TP.treeTabW({ ...still, unseen: 2 }, 160, false), TP.treeTabW(still, 160, false), "(a tab handed an unseen count draws the same)");
  }
  noErrors(w);
  pass("5: the tabs: no red dot and no words for a space's alerts not seen yet, a tab's room the same; comet.open carries no unseen count");
}

// ---- 6. An alert alone: its box loses ticks like any other, so the project row's meter runs down --------------------------
if (on(6)) {
  // (a) The visible set, pure: an unseen alert's box keeps no ticks of its own.
  if (part(6, "a")) {
    // (cat on no file now: a drawn comet's own box stays whatever its ticks, view.js visibleSet's ON.)
    const T = 1_900_000_000_000, p = scene(T, 1, { ago: 100 }), Hh = new V.Health(), T0 = { start: 10, feed: 5, tick_s: 1 };
    for (const pr of p.procs) pr.at = null;
    const v1 = TV.treeVisible(p, { now: T, ticks: T0, health: Hh });
    assert(v1.decaying === true, `(a) an alert's box alone loses ticks: decaying (031f6248: false, its clock held while unseen) (${v1.decaying})`);
    assert(v1.boxes.has(ENV), "(a) drawn while its ticks last");
    const at0 = Hh.boxes.get(ENV)?.at;
    const p2 = { ...p, at: T + 20_000 }, v2 = TV.treeVisible(p2, { now: T + 20_000, ticks: T0, health: Hh });
    assert.equal(Hh.boxes.get(ENV)?.at, at0, `(a) its Health's clock not held at the next picture (031f6248: moved to its now) (${Hh.boxes.get(ENV)?.at - at0})`);
    assert(!v2.boxes.has(ENV) && v2.decaying === false, `(a) its ticks run out: out of the drawn set, nothing left losing ticks (031f6248: drawn, held) (${v2.boxes.has(ENV)}, ${v2.decaying})`);
    // (The box with the latest end gone from the picture while the alert's still loses ticks: decaying looked for again.)
    const H2 = new V.Health(), a1 = scene(T, 1, { ago: 100 });
    for (const pr of a1.procs) pr.at = null;
    a1.files.push(entry("src/c.rs", [[K, "write", 1, T + 4000]]));
    TV.treeVisible({ ...a1, at: T + 4000 }, { now: T + 4000, ticks: T0, health: H2 });
    const a2 = { ...a1, seq: 2, at: T + 6000, files: a1.files.filter(e => e.path !== "src/c.rs") }, v3 = TV.treeVisible(a2, { now: T + 6000, ticks: T0, health: H2 });
    assert(v3.decaying === true && v3.boxes.has(ENV), `(a) the latest end's box gone: the alert's box still losing ticks counts (decaying) (${v3.decaying})`);
  }
  // (b) The tree: the project row's meter steps down each second with only an alert lit, as with only a plain row lit.
  const stepsOf = async (o, what) => {
    const { w, m } = await open();
    const T = H().clock + 50;
    w.core.push(scene(T, 1, o));
    const lit = o.alert === false ? "src/c.rs" : ENV;
    assert(await until(w, () => rowOf(m, lit)?.live === true), `${what}: (its row lit)`);
    await w.lights(); await w.frame(200); await w.frame();
    const proj = () => (m.L?.rows ?? []).find(r => r.space != null && r.depth === 0) ?? (m.L?.rows ?? []).find(r => r.space != null);
    assert(proj(), `${what}: (the project row)`);
    const width = () => { const r = proj(), el = r ? w.byId(`meter:${r.id}~list`) : null; return el ? Math.round(opv(el, "w") * 10) / 10 : null; };
    const seen = [width()];
    for (let i = 0; i < 8; i++) { await w.frame(500); const x = width(); if (x !== seen[seen.length - 1]) seen.push(x); }
    const decaying = m.filters.last?.decaying === true;
    noErrors(w);
    return { seen, decaying };
  };
  if (part(6, "b")) {
    const { seen: plain, decaying: pd } = await stepsOf({ alert: false, plain: true }, "a plain row alone"), { seen: alone, decaying: ad } = await stepsOf({}, "an alert alone");
    assert(pd && plain.length >= 3 && plain[0] > plain[plain.length - 1], `(a plain row alone: the project row's meter steps down a layout a second) (${plain})`);
    assert(alone.length >= 3 && alone[0] > alone[alone.length - 1], `(b) an alert alone: the project row's meter steps down as with a plain row alone (031f6248: one still width until its flicker, MOD-2C6d) (${alone} | plain ${plain})`);
    assert(ad, "(b) something still loses ticks with an alert alone (decaying)");
  }
  pass("6: an alert's box loses ticks like any other, seen or not (decaying, its clock not held, out of the drawn set when they run out), so with an alert alone the per-second layout comes and the project row's meter runs down as with a plain row alone");
}

// ---- 7. History doesn't wait for "seen" (ALERT-2Cb) --------------------------------------------------------------------
if (on(7)) {
  const HM = await import(modFile("history")), MAIN = await import(modFile("main"));
  if (part(7, "a")) {
    // (The monitor, History 30 s: cat's read of .env (an alert, not seen) and nvim's write of src/c.rs below the line once
    // their rows' lives are over; then 45 s after the touches (a picture then: History looks at a take), or the 🧹 first.)
    for (const way of ["time", "clear"]) {
      MAIN.forgetHistories();
      const { w, m } = await open({ world: { history: 30 } });
      const T = H().clock + 50;
      w.core.push(scene(T, 1, { plain: true, unseen: 1 }));
      const hist = () => (m.F?.hist ?? []).map(h => h.path).sort();
      assert(await until(w, () => hist().length === 2, 250, 120), `${way}: (.env and src/c.rs below the line once their rows' lives are over) (${hist()})`);
      if (way === "clear") {
        await w.click("tree-clear"); await w.frame();
        assert.deepEqual(hist(), [], "the 🧹 clears the alert's file with the plain one, not seen (f47ed1ed: kept until seen)");
        w.core.push(scene(T, 2, { plain: true, unseen: 1 }));
        await w.frame(100); await w.frame();
        assert.deepEqual(hist(), [], "and the same picture again brings neither back");
      } else {
        await w.frame(Math.max(0, T + 45_000 - H().clock));
        w.core.push(scene(T, 2, { plain: true, unseen: 1 }));
        await w.frame(100); await w.frame();
        assert.deepEqual(hist(), [], `at History's 30 s the alert's file goes as the plain one does, not seen (f47ed1ed: kept until seen) (${hist()})`);
      }
      assert.equal(m.pic?.unseen, 1, `${way}: (the engine's count as it was: nothing seen meanwhile)`);
      noErrors(w);
      await S.closeCopy(w.root);
    }
  }
  if (part(7, "b")) {
    // (History alone, given the alerts as f47ed1ed's monitor gave them (histOpts' alerts): .env, an alert, and a plain
    // file, cat's reads at T0, their rows' lives over at T0 + 10 s.)
    const T0 = 10_000_000, alerts = new Set([ENV]), cat = proc(CT, "cat", { running: false, started: T0 - 100, ended: T0 + 5, at: ENV });
    const sens = (p, t) => entry(p, [[CT, "read", 1, t]], { sensitive: true }), plain = (p, t) => entry(p, [[CT, "read", 1, t]]);
    const pic = (at, files, al = [{ path: ENV, proc: CT, at: T0 }]) => picture(1, at, [cat], files, { alerts: al, unseen: al.length });
    const paths = (h, sid = RIFT) => h.files([sid]).map(x => x.path).sort();
    const H1 = new HM.History(), two = [sens(ENV, T0), plain("src/a.rs", T0)];
    H1.take(RIFT, pic(T0 + 20_000, two), T0 + 20_000, { keep: 30, life: 10, alerts });
    assert.deepEqual(paths(H1), [ENV, "src/a.rs"].sort(), "(both below the line at 20 s)");
    H1.take(RIFT, pic(T0 + 45_000, two), T0 + 45_000, { keep: 30, life: 10, alerts });
    assert.deepEqual(paths(H1), [], `the alert's file goes at History's 30 s as the plain one does (f47ed1ed: kept until seen) (${paths(H1)})`);
    const H2 = new HM.History();
    H2.take(RIFT, pic(T0 + 20_000, two), T0 + 20_000, { keep: 300, life: 10, alerts });
    H2.clear([RIFT], T0 + 20_000);
    assert.deepEqual(paths(H2), [], `the 🧹 clears the alert's file with the rest (f47ed1ed: kept until seen) (${paths(H2)})`);
    H2.take(RIFT, pic(T0 + 21_000, two), T0 + 21_000, { keep: 300, life: 10, alerts });
    assert.deepEqual(paths(H2), [], "and the next picture brings it back no more than the plain one");
    // (The files cap: HIST_FILES plain files and the alert's file, the oldest of them: it goes first, as the oldest.)
    const H3 = new HM.History(), many = [sens(ENV, T0)];
    for (let i = 0; i < HM.HIST_FILES; i++) many.push(plain(`src/g${i}.rs`, T0 + 1000 + i));
    H3.take(RIFT, pic(T0 + 30_000, many), T0 + 30_000, { keep: 300, life: 10, alerts });
    assert(!H3.file(ENV, [RIFT]) && H3.file("src/g0.rs", [RIFT]) && H3.droppedOf(RIFT, "files") === 1,
      `a full History lets its oldest file go first, the alert's as any other (f47ed1ed: the unseen alerts last, src/g0.rs let go in its place) (alert kept: ${Boolean(H3.file(ENV, [RIFT]))})`);
    // (The view's 6,000-path cut: four spaces of 1,600 plain files and an alert's file each, the oldest in its space: each
    // alert's file goes first in its space's share.)
    const H4 = new HM.History(), ids = ["s1", "s2", "s3", "s4"];
    for (const [q, sid] of ids.entries()) {
      const key = `/Users/x/.ssh/key${q}`, fl = [sens(key, T0)];
      for (let i = 0; i < 1600; i++) fl.push(plain(`${sid}/src/g${i}.rs`, T0 + 1000 + i));
      H4.take(sid, pic(T0 + 30_000, fl, [{ path: key, proc: CT, at: T0 }]), T0 + 30_000, { keep: 300, life: 10, alerts: new Set([key]) });
    }
    const kept = ids.filter((sid, q) => H4.file(`/Users/x/.ssh/key${q}`, [sid]));
    assert.deepEqual(kept, [], `the 6,000-path cut lets each space's alert's file go first, the oldest there (f47ed1ed: kept, the unseen alerts last) (kept in ${kept})`);
  }
  pass("7: (ALERT-2Cb) History doesn't wait for \"seen\": an unseen alert's file goes at the History setting and with the 🧹 as a plain one, in the monitor and in History given the alerts, and by its age under the files cap and the 6,000-path cut (f47ed1ed kept them until seen)");
}

// ---- 8. (ALERT-2Cc) A details read of a file that alerted earlier is drawn as the details read it is ---------------------
// (HANDTEST-2C's finding; the lead's rule, Dec 15: a file is drawn as an alert (red row, red folders above, red ripple and
// ring, the files list's red, ⚠'s count) only while one of its touches that is more than a details read lives its Row life
// from its light; comet-core keeps the alert in the picture's `alerts` and the entry keeps cat's `who` row, so on d96e90fe a
// later ls -la or prompt stat of .env lit it red again and ⚠ counted it.) Row life 2 s. (a) cat, its life over, then ls
// -la or the prompt's stat: a plain details read's row in its toucher's colour, ⚠ 0, nothing red, its ripple and no red
// ring, in the tree, the whole-space view and a docked pane; (b) cat, then ls -la within its life: red (cfg/ red above it)
// until cat's read's light plus Row life, then plain (cfg/ plain) at that frame while ls's row lives, ⚠ 1 then 0 and the
// files Inspector's alert row with it frame by frame, then a second cat: red and ⚠ 1 again from the frame it's drawn red
// (its alert not sent again: comet-core keeps one per file and comet while unseen); (c) ⚠ alone: the file shown only while
// cat's read lives, none for the details reads; (d) the rule itself (lens.js alarmAt, alarmEnd, alertTimes, lensEntry under
// ⚠, tabs.js entryLives without a layout) and the life timer's layout at the alert's end (life.js nextLife).
if (on(8)) {
  const LS = "1@1/ls", ST = "1@1/starship", CT2 = "1@1/cat2", HU = await import(modFile("hues")), LN = await import(modFile("lens")), LF = await import(modFile("life")), TB = await import(modFile("tabs"));
  // (ALERT2C_VIEWS: the views 8a and 8b run in, "tree,whole,pane" unless said (a fails-before run of one view).)
  const LIFE = 2000, VIEWS = (process.env.ALERT2C_VIEWS ?? "tree,whole,pane").split(",");
  // (Picture SEQ at T: cat's read of .env at TC (its alert kept in the picture's alerts, as comet-core keeps it), then each
  // of MORE: [id, name, t, kind ("details" | "read")]; BUSY: a time cat (a long-running program) reads src/x.rs again,
  // so its cable and head stay.)
  // ((ALERT-2Cd) SINCE: the picture before's time; a touch older is no place (comet-core sends places since --after): a
  // repeated place is a new touch to flow.js, and once ⚠ alone no longer ripples ls's details read, cat's repeated read
  // rippled and lit .env's row again.)
  const envPic = (seq, T, TC, more = [], busy = null, since = -Infinity) => {
    const pl = list => list.filter(x => !(x[2] < since));
    const procs = [proc(K, "kiro", { agent: "kiro", started: T - 900_000 }), proc(CT, "cat", { parent: K, started: TC - 50, at: busy !== null ? "src/x.rs" : ENV, places: pl([[ENV, "read", TC], ...(busy !== null ? [["src/x.rs", "read", busy]] : [])]), argv: ["cat", ENV] })];
    const who = [[CT, "read", 1, TC, { read: TC }]];
    for (const [id, name, t, kind] of more) {
      procs.push(proc(id, name, { parent: K, started: t - 50, at: ENV, places: pl([[ENV, kind, t]]), argv: name === "ls" ? ["ls", "-la", ENV] : [name] }));
      who.push([id, "read", 1, t, kind === "details" ? { details: t } : { read: t }]);
    }
    const files = [entry(ENV, who, { sensitive: true }), ...(busy !== null ? [entry("src/x.rs", [[CT, "read", 1, busy, { read: busy }]])] : [])];
    return picture(seq, T, procs, files, { alerts: [{ path: ENV, proc: CT, at: TC }], unseen: 1 });
  };
  const open8 = async (view, life = LIFE) => open({ world: { shared: { "comet.rowlife": life / 1000, ...(view === "whole" ? { "comet.dead": "gray" } : {}), ...(view === "pane" ? { "comet.panes": { tokS: { pane: "pS", beside: null, point: RIFT } } } : {}) }, ...(view === "pane" ? { props: { dock: "tokS" } } : {}) } });
  const hueOf = (m, id) => HU.procColor(m.pic.procs.find(p => p.id === id));
  const take = async (w, m, seq) => { for (let i = 0; i < 100 && m.pic?.seq !== seq; i++) await w.frame(16); assert.equal(m.pic?.seq, seq, `(picture ${seq} taken)`); };
  // (What's drawn of .env and the folder row above it now: its row, red or not, ⚠, the files Inspector's row, cat's ring.)
  const look = (w, m) => {
    const r = rowOf(m, ENV), c = r ? m.L.row.get(r.parent) ?? null : null, el = r ? w.byId(`row:${r.key}`) : null, F = (m.F?.rows ?? []).find(x => x.path === ENV);
    return { live: Boolean(r?.live), sens: Boolean(r?.sens), red: Boolean(el && anyRed(el)), color: r?.color ?? null, up: c?.key ?? null, cfg: Boolean(c?.sensIn), cfgRed: Boolean(c && anyRed(w.byId(`row:${c.key}`))), alert: chip(w, "alert"),
      F: F ? { alert: Boolean(F.alert), sens: Boolean(F.sens), color: F.color } : null, fa: Boolean(w.byId(`files-alert:${ENV}`)), anyRed: w.ids(x => x.startsWith("row:")).some(id => anyRed(w.byId(id))),
      ring: (m.L?.circles ?? []).some(x => x.alert) };
  };
  // (a) cat, its life over, then a details read.
  if (part(8, "a")) for (const view of VIEWS) for (const how of ["ls -la", "the prompt's stat"]) {
    const what = `8a ${view}, ${how}`, { w, m } = await open8(view);
    if (view === "pane") assert.equal(m.form, "pane", `(${what}: a docked pane)`);
    const TC = H().clock + 50;
    w.core.push(envPic(1, TC + 30, TC));
    assert(await until(w, () => rowOf(m, ENV)?.live === true && rowOf(m, ENV)?.sens === true), `(${what}: cat .env lights red)`);
    await w.lights(); await w.frame(); await w.frame();
    assert.equal(chip(w, "alert"), "1", `(${what}: ⚠ 1 while cat's read lives)`);
    assert(look(w, m).ring, `(${what}: cat's head with its red ring while it lives)`);
    assert(await until(w, () => !rowOf(m, ENV)?.live, 100, 60), `(${what}: cat's read's life over)`);
    await w.frame(100); await w.frame();
    assert.equal(chip(w, "alert"), "0", `(${what}: ⚠ 0 past it)`);
    const TL = H().clock + 50, [id, name] = how === "ls -la" ? [LS, "ls"] : [ST, "starship"];
    let rip = null;
    // (cat still running, reading src/x.rs now: its cable and head stay.)
    w.core.push(envPic(2, TL + 30, TC, [[id, name, TL, "details"]], TL));
    await take(w, m, 2);
    assert(await until(w, () => { rip ??= (m.flow?.ripples ?? []).find(x => x.path === ENV && x.by === id) ?? null; return rowOf(m, ENV)?.live === true; }), `(${what}: .env's row lit by the details read)`);
    await w.lights(); await w.frame(); await w.frame();
    const L1 = look(w, m), hue = hueOf(m, id);
    assert(L1.live && !L1.sens && !L1.red && L1.color === hue, `${what}: .env's row a details read's, in ${name}'s colour, not red (d96e90fe: red, an alert's again) (${JSON.stringify(L1)})`);
    assert(!L1.cfg && !L1.cfgRed && !L1.anyRed, `${what}: nothing red, the folder above it plain (${JSON.stringify(L1)})`);
    assert.equal(L1.alert, "0", `${what}: ⚠ 0 (d96e90fe: 1)`);
    assert(L1.F && !L1.F.alert && !L1.F.sens && L1.F.color === hue && !L1.fa, `${what}: the files Inspector's row a details read's, no ⚠ (${JSON.stringify(L1.F)})`);
    assert(rip && rip.color === hue, `${what}: its ripple in ${name}'s colour (d96e90fe: red) (${rip?.color})`);
    assert((m.L?.circles ?? []).some(c => c.id === CT), `(${what}: cat's head drawn)`);
    assert(!m.L.alarms.has(ENV) && !L1.ring, `${what}: no alert in the layout, no red ring on cat's head (d96e90fe: red while its alert stays in the list)`);
    noErrors(w);
  }
  // (b) cat, then ls -la within its life; then a second cat.
  if (part(8, "b")) for (const view of VIEWS) {
    const what = `8b ${view}`, { w, m } = await open8(view);
    const TC = H().clock + 50;
    w.core.push(envPic(1, TC + 30, TC));
    let lightC = null;
    const seeLight = () => { const r = m.flow?.lit?.get(ENV); if (r && r.t === TC && lightC === null) lightC = r.at; };
    assert(await until(w, () => { seeLight(); return rowOf(m, ENV)?.live === true && rowOf(m, ENV)?.sens === true; }), `(${what}: cat .env lights red)`);
    await w.lights(); seeLight();
    const TL = H().clock + 300;
    await w.frame(300);
    w.core.push(envPic(2, TL + 30, TC, [[LS, "ls", TL, "details"]]));
    await take(w, m, 2);
    // (Frame by frame until .env has been plain a moment past its red (ls's row still living), then the second cat.)
    const fr = [];
    for (let i = 0; i < Math.ceil((LIFE + 2500) / 16); i++) { await w.frame(16); seeLight(); fr.push({ t: m.now(), ...look(w, m) }); const k = fr.findLastIndex(f => f.red); if (k >= 0 && fr.length - 1 - k >= 8 && fr.at(-1).live) break; }
    assert(Number.isFinite(lightC), `(${what}: cat's read's light known)`);
    assert(fr.every(f => !f.live || f.up === "cfg"), `(${what}: cfg/ the folder row above .env: ${[...new Set(fr.map(f => f.up))]})`);
    const redF = fr.filter(f => f.red), plainF = fr.filter(f => f.live && !f.red), lastRed = redF.at(-1), firstPlain = lastRed ? fr.find(f => f.live && !f.red && fr.indexOf(f) > fr.indexOf(lastRed)) : null;
    assert(redF.length && lastRed && firstPlain, `${what}: red, then plain while ls's details read lives (d96e90fe: red to ls's end) (${JSON.stringify({ red: redF.length, plain: plainF.length })})`);
    assert(Math.abs(firstPlain.t - (lightC + LIFE)) <= 40, `${what}: plain at cat's read's light plus Row life (${Math.round(firstPlain.t - lightC)} ms after its light)`);
    const byFrame = fr.filter(f => f.live).map(f => [f.red, f.sens, f.cfg, f.alert === "1", Boolean(f.F?.alert)]);
    assert(byFrame.every(([red, sens, cfg, al, fa]) => red === sens && sens === cfg && cfg === al && al === fa), `${what}: the row's red, cfg/'s red, ⚠'s 1 and the files Inspector's alert row change in the same frame (${JSON.stringify(fr.filter(f => f.live).map(f => [Math.round(f.t - lightC), f.red, f.cfg, f.alert, f.F?.alert]).filter((x, i, a) => i === 0 || JSON.stringify(x.slice(1)) !== JSON.stringify(a[i - 1].slice(1))))})`);
    assert(plainF.length && plainF.every(f => f.color === hueOf(m, LS) && f.alert === "0" && !f.anyRed), `${what}: plain in ls's colour, ⚠ 0, nothing red (${JSON.stringify(plainF[0])})`);
    // (A second cat while ls's plain row still lives (comet-core's alert not sent again): ⚠ 1 from the frame it's red.)
    assert(rowOf(m, ENV)?.live && !rowOf(m, ENV)?.sens, `(${what}: ls's plain row living when the second cat comes)`);
    const T3 = H().clock + 50;
    w.core.push(envPic(3, T3 + 30, TC, [[LS, "ls", TL, "details"], [CT2, "cat", T3, "read"]]));
    await take(w, m, 3);
    const f3 = [];
    for (let i = 0; i < 160; i++) { await w.frame(16); const L = look(w, m); f3.push(L); if (L.red && f3.filter(x => x.red).length > 5) break; }
    const L3 = f3.at(-1), off3 = f3.filter(f => f.live && (f.red !== (f.alert === "1") || f.red !== Boolean(f.F?.alert)));
    assert(L3.red && L3.cfg && L3.alert === "1" && L3.F?.alert, `${what}: the second cat: red, cfg/ red, ⚠ 1, the files Inspector's alert row (${JSON.stringify(L3)})`);
    assert(!off3.length, `${what}: the second cat: ⚠ and the files Inspector's alert row from the frame the row is drawn red, not before (${JSON.stringify(off3.slice(0, 2))})`);
    noErrors(w);
  }
  // (c) ⚠ alone: .env shown while cat's read lives (red), none for ls's details read after it.
  if (part(8, "c")) {
    const { w, m } = await open8("tree");
    await w.click("top-kind:alert");
    const TC = H().clock + 50;
    w.core.push(envPic(1, TC + 30, TC));
    let lightC = null, wentAt = null, zeroAt = null;
    const seeLight = () => { const r = m.flow?.lit?.get(ENV); if (r && r.t === TC && lightC === null) lightC = r.at; };
    assert(await until(w, () => { seeLight(); return rowOf(m, ENV)?.live === true && rowOf(m, ENV)?.sens === true; }), "(8c: cat .env red under ⚠ alone)");
    await w.lights(); seeLight();
    await w.frame(300);
    const TL = H().clock + 50;
    w.core.push(envPic(2, TL + 30, TC, [[LS, "ls", TL, "details"]], null, TC + 30));
    await take(w, m, 2);
    for (let i = 0; i < Math.ceil((LIFE + 2500) / 16); i++) {
      await w.frame(16);
      seeLight();
      if (wentAt === null && !rowOf(m, ENV)?.live) wentAt = m.now();
      if (zeroAt === null && chip(w, "alert") === "0") zeroAt = m.now();
    }
    assert(Number.isFinite(lightC), "(8c: cat's read's light known)");
    assert(wentAt !== null && zeroAt !== null && Math.abs(wentAt - zeroAt) <= 20 && Math.abs(wentAt - (lightC + LIFE)) <= 40, `8c ⚠ alone: .env's row goes with ⚠'s count at cat's read's light plus Row life (row ${wentAt && Math.round(wentAt - lightC)}, ⚠ ${zeroAt && Math.round(zeroAt - lightC)} ms after its light) (d96e90fe: shown to ls's end)`);
    assert(!rowOf(m, ENV)?.live && chip(w, "alert") === "0", `8c ⚠ alone: no row for ls's details read of it, ⚠ 0 (${JSON.stringify(look(w, m))})`);
    // (Then the prompt's stat alone: still nothing under ⚠.)
    const TS = H().clock + 50;
    w.core.push(envPic(3, TS + 30, TC, [[LS, "ls", TL, "details"], [ST, "starship", TS, "details"]], null, TL + 30));
    await take(w, m, 3);
    for (let i = 0; i < 80; i++) await w.frame(16);
    assert(!rowOf(m, ENV)?.live && chip(w, "alert") === "0", `8c ⚠ alone: the prompt's stat shows nothing either (${JSON.stringify(look(w, m))})`);
    noErrors(w);
  }
  // (e) cat and the prompt's stat in one picture (his terminal: starship stats .env as cat ends): one ripple, one light for
  // the row, so the red lives the row's whole life from it, never a plain tail (flow.js keeps the newest touch's light, the
  // stat's: cat's read lit with it, tree.js alarmLit). (d96e90fe drew it red to the end too: this guards the new rule.)
  if (part(8, "e")) for (const view of VIEWS) {
    const what = `8e ${view}`, { w, m } = await open8(view);
    const TC = H().clock + 50;
    w.core.push(envPic(1, TC + 60, TC, [[ST, "starship", TC + 20, "details"]]));
    const fr = [];
    for (let i = 0; i < Math.ceil((LIFE + 2500) / 16); i++) { await w.frame(16); fr.push({ t: m.now(), ...look(w, m) }); }
    // (From the frame it's first drawn (red: its light, after its cable and ripple) to its end.)
    const k = fr.findIndex(f => f.red), lit = k < 0 ? [] : fr.slice(k).filter(f => f.live), tail = lit.filter(f => !f.red), span = lit.length ? lit.at(-1).t - lit[0].t : 0;
    assert(lit.length && !tail.length && Math.abs(span - LIFE) <= 40 && fr.at(-1).live === false, `${what}: red from its light for the row's whole life, no plain tail (${lit.length} frames lit over ${Math.round(span)} ms, ${tail.length} plain)`);
    noErrors(w);
  }
  // (f) A view opened on it later: cat read .env 30 s ago (its alert still in the list), the prompt stats it now: a plain
  // details read's row from the first picture on, through the stat's light and to its end (no light seen for cat's read
  // here, and the stat's light 30 s after it is no light of it: tree.js SAME_TAKE_MS).
  if (part(8, "f")) for (const view of VIEWS) {
    const what = `8f ${view}`, { w, m } = await open8(view), T = H().clock + 50, TC = T - 30_000;
    w.core.push(envPic(1, T + 30, TC, [[ST, "starship", T, "details"]]));
    const fr = [];
    for (let i = 0; i < Math.ceil((LIFE + 2500) / 16); i++) { await w.frame(16); fr.push(look(w, m)); }
    const lit = fr.filter(f => f.live), red = fr.filter(f => f.red || f.sens || f.alert !== "0" || f.F?.alert);
    assert(lit.length > 50 && !red.length && lit.every(f => f.color === hueOf(m, ST)), `${what}: a plain details read's row in starship's colour all its life, ⚠ 0 (d96e90fe: red, ⚠ 1) (${lit.length} frames lit, ${red.length} red: ${JSON.stringify(red[0] ?? null)})`);
    noErrors(w);
  }
  // (g) The whole-space view at Row life 0.5 s: cat's read's light kept past its life (tree.js L.alarmK, every sensitive
  // entry's), so ls -la right after it, its light within SAME_TAKE_MS of cat's touch, is still no light of cat's read.
  if (part(8, "g")) {
    const what = "8g whole, Row life 0.5 s", { w, m } = await open8("whole", 500), TC = H().clock + 50;
    w.core.push(envPic(1, TC + 30, TC));
    assert(await until(w, () => rowOf(m, ENV)?.live === true && rowOf(m, ENV)?.sens === true, 16, 200), `(${what}: cat .env lights red)`);
    assert(await until(w, () => !rowOf(m, ENV)?.live, 16, 200), `(${what}: cat's read's life over)`);
    const TL = H().clock + 20;
    w.core.push(envPic(2, TL + 30, TC, [[LS, "ls", TL, "details"]]));
    await take(w, m, 2);
    const fr = [];
    for (let i = 0; i < 160; i++) { await w.frame(16); fr.push({ t: H().clock, ...look(w, m) }); }
    const lit = fr.filter(f => f.live), red = lit.filter(f => f.red || f.sens || f.alert !== "0");
    assert(lit.length && !red.length, `${what}: ls's details read a plain row, ⚠ 0 (${lit.length} frames lit, ${red.length} red${red.length ? ` from ${Math.round(red[0].t - TC)} ms after cat` : ""})`);
    noErrors(w);
  }
  // (d) The rule itself and the life timer.
  if (part(8, "d")) {
    const s = (who, o = {}) => ({ path: ENV, sensitive: true, did: "read", last: 5, who, ...o });
    const cases = [
      ["cat then ls -la", s([[CT, "read", 1, 1, { read: 1 }], [LS, "read", 1, 5, { details: 5 }]]), undefined, 1],
      ["one program's read then its stat", s([[CT, "read", 2, 5, { read: 1, details: 5 }]]), undefined, 1],
      ["a read with no kinds", s([[CT, "read", 1, 5]]), undefined, 5],
      ["the prompt's stat alone", s([[ST, "read", 1, 5, { details: 5 }]]), undefined, -Infinity],
      ["the prompt's stat, an alert naming a touch at 3", s([[ST, "read", 1, 5, { details: 5 }]]), 3, 3],
      ["an alert newer than every touch the entry shows: from its last", s([[ST, "read", 1, 5, { details: 5 }]]), 9, 5],
      ["deleted after a stat", s([[ST, "read", 1, 1, { details: 1 }]], { gone: 5 }), undefined, 5],
      ["a write then a stat", s([[CT, "write", 1, 2, { write: 2 }], [ST, "read", 1, 5, { details: 5 }]]), undefined, 2],
      ["no who rows (its own did)", s(undefined), undefined, 5],
      ["not sensitive, nothing names it", { path: "a.rs", did: "read", last: 5, who: [[CT, "read", 1, 5]] }, undefined, -Infinity],
    ];
    for (const [what, e, at, want] of cases) assert.equal(LN.alarmAt(e, at), want, `8d alarmAt: ${what}`);
    assert.equal(LN.alarmEnd(cases[0][1], undefined, 2000, -Infinity, (p, t) => t === 1 ? 900 : t), 2900, "8d alarmEnd: from the read's light");
    assert.equal(LN.alarmEnd(cases[0][1], undefined, 2000, 1), -Infinity, "8d alarmEnd: none past Row life's floor");
    assert.deepEqual([...LN.alertTimes({ alerts: [{ path: ENV, proc: CT, at: 3 }, { path: ENV, proc: CT2, at: 5 }, { path: ENV, proc: CT, at: 4 }, { path: "b" }] })], [[ENV, 5], ["b", NaN]], "8d alertTimes: each path's newest alert's touch");
    // (Under ⚠: its touches that are more than a details read (a row with both keeps its read, its run with it), whole with 👁 on too.)
    const both = s([[CT, "read", 2, 5, { read: 1, details: 5 }, "run-cat", { details: "run-x" }], [LS, "read", 1, 4, { details: 4 }]]);
    assert.deepEqual(LN.lensEntry(both, LN.lensOf(["alert"], [ENV])), { ...both, last: 1, did: "read", who: [[CT, "read", 2, 1, { read: 1 }, "run-cat"]] }, "8d lensEntry under ⚠ alone: the read kept, the details reads gone");
    assert.equal(LN.lensEntry(both, LN.lensOf(["alert", "read"], [ENV])), both, "8d lensEntry under ⚠ and 👁: whole");
    assert.equal(LN.lensEntry(s([[ST, "read", 1, 5, { details: 5 }]]), LN.lensOf(["alert", "write"], [ENV])), null, "8d lensEntry under ⚠ and ✏: a stat alone, none");
    // (Without a tree layout's counts: tabs.js entryLives counts it while cat's read lives, not ls's after it.)
    const P = { alerts: [{ path: ENV, proc: CT, at: 1000 }], files: [{ ...s([[CT, "read", 1, 1000, { read: 1000 }], [LS, "read", 1, 2500, { details: 2500 }]]), last: 2500 }], outside: [] };
    assert.deepEqual([2900, 3100].map(t => TB.alertFiles(P, TB.entryLives(P, t, 2000))), [1, 0], "8d entryLives: ⚠ 1 while cat's read lives, 0 past it (ls's row still living)");
    // (The files Inspector's warm (files.js filesWarm: a space's first rows over several turns) and the rows filesRows keeps
    // from it, for a .env cat'ed 30 s ago and stat'ed now: no alert row, as the tree's L.alarms says.)
    {
      const TRm = await import(modFile("tree")), FRm = await import(modFile("files")), T = 1_796_731_700_000;
      const pw = envPic(5, T + 30, T - 30_000, [[ST, "starship", T, "details"]]);
      const Vw = TV.treeVisible(pw, { now: T + 30, lens: null, count: null, whole: false, health: new V.Health(), point: null }), log = TV.logOf(pw);
      const Lw = TRm.treeLayout(pw, { before: null, now: T + 30, visible: Vw, log, rowlife: LIFE / 1000, foldto: 1 });
      const C = new FRm.FilesCache();
      let warmed = false;
      for (let i = 0; i < 10 && !(warmed = FRm.filesWarm(Lw, pw, C, { log, max: 1 })); i++);
      const w0 = C.rows?.get(ENV)?.row, fe = FRm.filesRows(Lw, pw, { cache: C, log }).find(r => r.path === ENV);
      assert(log && Lw.ix && warmed && w0 && fe === w0, "(8d: the warm made .env's row and filesRows kept it)");
      assert(!Lw.alarms.has(ENV) && !fe.alert && !fe.sens, `8d the files Inspector's warmed rows: the stat'ed .env no alert row (${JSON.stringify({ alert: fe.alert, sens: fe.sens })})`);
    }
    // (The life timer: a layout at the first alert's end by the lights known then, a death's; none past the last death's layout.)
    const L = { rows: [], rowlife: 2, alarmL: new Map([[ENV, [1000, 1800]], ["x/.env", [1500, 1500]]]) }, u = { now: 2000, ends: new Map(), flicker: 1500, after: -Infinity };
    assert.deepEqual(LF.nextLife(L, u), { at: 3500, death: true }, "8d nextLife: a layout at the first alert's end (x/.env's at 1,500 + 2 s), its light the later known");
    assert.deepEqual(LF.nextLife(L, { ...u, lit: (p, t) => p === "x/.env" && t === 1500 ? 2400 : t }), { at: 3800, death: true }, "8d nextLife: a light known since puts it later (cfg/.env's at 1,800 + 2 s)");
    assert.equal(LF.nextLife(L, { ...u, after: 4000 }), null, "8d nextLife: none once the last death's layout came after it");
    // (A take that brought cat and the prompt's stat together: one light for the row, the alert's by it.)
    assert.deepEqual(LF.nextLife({ rows: [], rowlife: 2, alarmL: new Map([[ENV, [1000, 1000, 1200]]]) }, { ...u, lit: (p, t) => t === 1200 ? 2100 : t }), { at: 4100, death: true }, "8d nextLife: an alert's touch never lit alone ends with its row's newest light (2,100 + 2 s)");
  }
  pass("8 (ALERT-2Cc): a file is drawn as an alert only while a touch of it that's more than a details read lives: cat .env, its life over, then ls -la or the prompt's stat: a plain details read's row in its toucher's colour, ⚠ 0, nothing red, its ripple in its colour, no red ring (tree, whole space, docked pane); cat then ls -la within its life: red with cfg/ red, ⚠ 1 and the files Inspector's alert row until cat's read's light plus Row life, then all plain in one frame while ls's row lives; a second cat: red and ⚠ 1 again from the frame it's red; ⚠ alone shows it only while cat's read lives; the rule, the ⚠ lens, entryLives and the life timer pure");
}

// ---- 9. (ALERT-2Cc) The words name what marks a space in tree mode's bar (HANDTEST-2C's finding) ------------------------
// (d96e90fe: "click the chip at the top left" where tree mode's bar has none; what marks a space there is "…" › Marked space.)
if (on(9)) {
  const EN = await import(modFile("engine"));
  {
    const w = await world({ pics: [], shared: { "comet.mark": null } }), m = w.monitor();
    await w.frame(200);
    assert(m.treeOn() && m.state === "none", `(9: the layout, tree mode, nothing marked: ${m.state})`);
    const t = hintNow(w);
    assert(!/chip at the top left/.test(t) && /\u2026 \u203a Marked space/.test(t), `9: nothing marked: the hint names "… › Marked space" (d96e90fe: "click the chip at the top left") (${t})`);
    assert(m.moreItems().some(x => x.id === "spaces" && x.label === "Marked space"), "9: (\"…\" holds Marked space)");
    S.call(w.root, "event", cx => m.nav.close(cx));
    await w.frame();
    const said = hintNow(w);
    assert(!/chip at the top left/.test(said) && /\u2026 \u203a Marked space lists the spaces/.test(said), `9: the ✕ with nothing marked says "… › Marked space" lists the spaces (d96e90fe: the chip) (${said})`);
    noErrors(w);
  }
  {
    // (The layout's marked space gone from Herdr: its notice and its hint, as dock2c2.mjs sees them.)
    const w = await world({ pics: [], shared: { "comet.mark": { space: "sp-gone", at: 1 } } }), m = w.monitor();
    await w.frame(600);
    assert.equal(m.state, "gone", "(9: the marked space gone)");
    const nt = text(w.byId("map-notice")), ht = hintNow(w);
    assert(!/chip at the top left/.test(nt + ht) && /\u2026 \u203a Marked space marks another/.test(nt) && /\u2026 \u203a Marked space marks another/.test(ht), `9: the marked space gone: its notice and hint name "… › Marked space" (d96e90fe: the chip) (${nt} | ${ht})`);
    noErrors(w);
  }
  const g = EN.trouble("gone", {}, "macos", true), g0 = EN.trouble("gone", {}, "macos");
  assert(!/chip at the top left/.test(g.hint + g.sub) && /\u2026 \u203a Marked space marks another/.test(g.hint) && /\u2026 \u203a Marked space marks another/.test(g.sub), `9: the marked space gone, tree mode: "… › Marked space marks another" (d96e90fe: the chip) (${g.sub} | ${g.hint})`);
  assert(/chip at the top left/.test(g0.hint), "9: (boxes mode's words kept for its bar)");
  pass("9 (ALERT-2Cc): in tree mode the words name \"… › Marked space\", never \"the chip at the top left\": the layout with nothing marked, its ✕ then, the marked space gone (hint and notice)");
}

// ---- 10. (ALERT-2Cd) A details read of a file that alerted earlier never looks like an alert --------------------------------
// (ALERT-2Cc's report, "Not built", and the lead's call on History's triangle, Dec 15: ⚠ is a kind like the others, an
// alert's look lives as long as the touch that alerted.) Row life 2 s. Each fails on dcbf2d85 at the check its line names.
// (a) ⚠ alone: ls -la's and the prompt's details reads of .env start no ripple, while cat's read lives and after it, in the
//     tree, the whole-space view and a docked pane; a second cat's read ripples; with 👁 too ls's ripple runs; flow.js pure
//     (dcbf2d85: a ripple, red while cat's read lived, to the row on its way after);
// (b) a search for nvim: .env lit for its alert while cat's read lives, not once that has ended: the prompt's stat (cat
//     gone) or ls's (cat running, shown for its alert) is no row in the tree and a pane, an unlit one in the whole space
//     (dcbf2d85: a plain row the search doesn't match);
// (c) ⚠ alone: cat's row in the process Inspector dims in the frame its red row goes, in the three views (dcbf2d85: up to
//     its cable's wait before); ⚠ clicked in that gap: cat bright in the click's own frame (tabs.js brightUnder) and after;
// (d) History's triangle belongs to the alert touch: a moment column (history.js filesAt) shows it only on the moment of
//     the touch that alerted (cat's, rm's), never on a details read's, nor for a read before the moment's window, alerts
//     first by it (dcbf2d85: by the entry's cat row); (e) the files history only while that touch is inside History's
//     window: its setting, the 🧹, the files cap (dcbf2d85: while the entry carries cat's read); (f) the same in the
//     monitor (History 30 s): the files Inspector's history row and History's process rows, in the three views.
if (on(10)) {
  const LS = "1@1/ls", ST = "1@1/starship", CT2 = "1@1/cat2", NVM = "2@1/nvim", RM = "1@1/rm";
  const FL = await import(modFile("flow")), LN = await import(modFile("lens")), HM = await import(modFile("history")), MAIN = await import(modFile("main"));
  // (ALERT2C_VIEWS: the views, "tree,whole,pane" unless said; "none": only the parts that run in one view.)
  const LIFE = 2000, VIEWS = (process.env.ALERT2C_VIEWS ?? "tree,whole,pane").split(",").filter(v => ["tree", "whole", "pane"].includes(v));
  // (Picture SEQ at T: cat's read of .env at TC (its alert kept in the list), then each of MORE: [id, name, t, kind
  // ("details" | "read")]. O.since: the picture before's time (an older touch is no place: comet-core sends places since
  // --after); O.cat false: cat gone from the picture; O.busy: cat running, reading src/x.rs then; O.nvim: nvim writing
  // src/c.rs then (the search's match); O.ended: cat and MORE's programs ended 5 ms after their touch.)
  const pic10 = (seq, T, TC, more = [], o = {}) => {
    const since = o.since ?? -Infinity, pl = list => list.filter(x => !(x[2] < since)), end = t => o.ended ? { running: false, ended: t + 5 } : {};
    const procs = [proc(K, "kiro", { agent: "kiro", started: T - 900_000 })];
    if (o.cat !== false) procs.push(proc(CT, "cat", { parent: K, started: TC - 50, at: o.busy != null ? "src/x.rs" : ENV, places: pl([[ENV, "read", TC], ...(o.busy != null ? [["src/x.rs", "read", o.busy]] : [])]), files: [[ENV, 1, TC], ...(o.busy != null ? [["src/x.rs", 1, o.busy]] : [])], argv: ["cat", ENV], ...end(TC) }));
    const who = [[CT, "read", 1, TC, { read: TC }]];
    for (const [id, name, t, kind] of more) {
      procs.push(proc(id, name, { parent: K, started: t - 50, at: ENV, places: pl([[ENV, kind, t]]), files: [[ENV, 1, t]], argv: name === "ls" ? ["ls", "-la", ENV] : [name], ...end(t) }));
      who.push([id, "read", 1, t, kind === "details" ? { details: t } : { read: t }]);
    }
    const files = [entry(ENV, who, { sensitive: true })];
    if (o.busy != null) files.push(entry("src/x.rs", [[CT, "read", 1, o.busy, { read: o.busy }]]));
    if (o.nvim != null) { procs.push(proc(NVM, "nvim", { terminal: "w1:p2", started: T - 300_000, at: "src/c.rs", places: pl([["src/c.rs", "write", o.nvim]]) })); files.push(entry("src/c.rs", [[NVM, "write", 1, o.nvim, { write: o.nvim }]])); }
    return picture(seq, T, procs, files, { alerts: [{ path: ENV, proc: CT, at: TC }], unseen: 1 });
  };
  const open10 = (view, o = {}) => open({ world: { shared: { "comet.rowlife": LIFE / 1000, ...(view === "whole" ? { "comet.dead": "gray" } : {}), ...(view === "pane" ? { "comet.panes": { tokS: { pane: "pS", beside: null, point: RIFT } } } : {}), ...(o.find ? { [`comet.place.${RIFT}`]: { find: o.find } } : {}) },
    ...(view === "pane" ? { props: { dock: "tokS" } } : {}), ...(o.history ? { history: o.history } : {}) } });
  const take = async (w, m, seq) => { for (let i = 0; i < 100 && m.pic?.seq !== seq; i++) await w.frame(16); assert.equal(m.pic?.seq, seq, `(picture ${seq} taken)`); };
  const litC = (m, TC) => { const r = m.flow?.lit?.get(ENV); return r && r.t === TC ? r.at : null; };
  // (a) ⚠ alone: no ripple for a details read.
  if (part(10, "a")) {
    for (const view of VIEWS) {
      const what = `10a ${view}`, { w, m } = await open10(view);
      if (view === "pane") assert.equal(m.form, "pane", `(${what}: a docked pane)`);
      await w.click("top-kind:alert");
      const TC = H().clock + 50;
      w.core.push(pic10(1, TC + 30, TC));
      let catRip = null;
      assert(await until(w, () => { catRip ??= (m.flow?.ripples ?? []).find(x => x.path === ENV && x.by === CT) ?? null; return rowOf(m, ENV)?.live === true && rowOf(m, ENV)?.sens === true; }), `(${what}: cat .env red under ⚠ alone)`);
      assert(catRip, `(${what}: cat's read rippled)`);
      await w.frame(300);
      const rips = [], seen = () => { for (const x of [...(m.flow?.ripples ?? []), ...(m.flow?.sparks ?? [])]) if ((x.by === LS || x.by === ST) && !rips.includes(x)) rips.push(x); };
      const TL = H().clock + 50;
      w.core.push(pic10(2, TL + 30, TC, [[LS, "ls", TL, "details"]], { since: TC + 30 }));
      await take(w, m, 2);
      for (let i = 0; i < 100; i++) { await w.frame(16); seen(); }
      assert(rowOf(m, ENV)?.sens || !rowOf(m, ENV)?.live, `(${what}: ls's read came while cat's read lived)`);
      assert(!rips.length, `${what}: ls -la's details read while cat's read lives starts no ripple under ⚠ alone (dcbf2d85: ${rips.length}: ${JSON.stringify(rips[0] && { by: rips[0].by, key: rips[0].key, red: rips[0].color === LK.RED })})`);
      assert(await until(w, () => !rowOf(m, ENV)?.live, 100, 60), `(${what}: cat's read's life over)`);
      const TS = H().clock + 50;
      w.core.push(pic10(3, TS + 30, TC, [[LS, "ls", TL, "details"], [ST, "starship", TS, "details"]], { since: TL + 30 }));
      await take(w, m, 3);
      for (let i = 0; i < 100; i++) { await w.frame(16); seen(); }
      assert(!rips.length && !rowOf(m, ENV)?.live, `${what}: the prompt's stat after it starts none either, not even to the row on its way (dcbf2d85: ${rips.length}: ${JSON.stringify(rips[0] && { by: rips[0].by, key: rips[0].key })})`);
      const T2 = H().clock + 50;
      let rip2 = null;
      w.core.push(pic10(4, T2 + 30, TC, [[LS, "ls", TL, "details"], [ST, "starship", TS, "details"], [CT2, "cat", T2, "read"]], { since: TS + 30 }));
      await take(w, m, 4);
      assert(await until(w, () => (rip2 ??= (m.flow?.ripples ?? []).find(x => x.path === ENV && x.by === CT2) ?? null) !== null && rowOf(m, ENV)?.sens === true, 16, 160), `${what}: a second cat's content read ripples and is red again under ⚠ alone`);
      noErrors(w);
    }
    {
      const { w, m } = await open10("tree");
      await w.click("top-kind:alert"); await w.click("top-kind:read");
      const TC = H().clock + 50;
      w.core.push(pic10(1, TC + 30, TC));
      assert(await until(w, () => rowOf(m, ENV)?.live === true), "(10a ⚠ and 👁: cat .env lit)");
      await w.frame(300);
      const TL = H().clock + 50;
      let rip = null;
      w.core.push(pic10(2, TL + 30, TC, [[LS, "ls", TL, "details"]], { since: TC + 30 }));
      await take(w, m, 2);
      assert(await until(w, () => (rip ??= (m.flow?.ripples ?? []).find(x => x.path === ENV && x.by === LS) ?? null) !== null, 16, 160), "10a ⚠ and 👁: ls's details read ripples (a read under 👁)");
      noErrors(w);
    }
    // (No chip lit: ls's details read rippling when ⚠ is clicked: its ripple and spark fade (⚠ doesn't show it), in the
    // click's own turn (Flow.lensTargets) and the layout's (take); a details read held under ⚠ alone stays held when ✏ is
    // clicked too, and ripples mid-flight when 👁 is.)
    {
      const { w, m } = await open10("tree");
      const TC = H().clock + 50;
      w.core.push(pic10(1, TC + 30, TC));
      assert(await until(w, () => rowOf(m, ENV)?.live === true), "(10a: cat .env lit)");
      await w.lights(); await w.frame(300);
      const TL = H().clock + 50;
      w.core.push(pic10(2, TL + 30, TC, [[LS, "ls", TL, "details"]], { since: TC + 30 }));
      await take(w, m, 2);
      const lsR = () => [...(m.flow?.ripples ?? []), ...(m.flow?.sparks ?? [])].filter(x => x.by === LS && x.path === ENV);
      assert(await until(w, () => lsR().length >= 2, 16, 160), `(10a: ls's ripple and spark running) (${lsR().length})`);
      const F0 = m.flow, was = F0.lensTargets;
      let own = null;
      F0.lensTargets = function (lens, bright, now) { const r = was.call(this, lens, bright, now); own ??= lsR().map(x => x.kTo ?? 1); return r; };
      await w.click("top-kind:alert");
      F0.lensTargets = was;
      assert(own && own.length >= 2 && own.every(k => k === 0), `10a: ⚠ clicked while ls's details read ripples: its ripple and spark fade in the click's own turn (dcbf2d85: kept, an alert's file) (${JSON.stringify(own)})`);
      await w.frame(16); await w.frame(16);
      assert(lsR().every(x => (x.kTo ?? 1) === 0), `10a: and after the layout (${JSON.stringify(lsR().map(x => x.kTo))})`);
      // (A details read's ripple made while 👁's level still fades from the click (Flow.ripple, as the take makes one then):
      // at that level, fading, never whole as an alert's file's; a content read's whole.)
      {
        const F = m.flow, row = m.L.row.get(m.L.rowOf.get(ENV)), lsP = m.pic.procs.find(x => x.id === LS);
        assert(row && lsP && F.lensAt(F.kl.read, m.now()) > 0 && F.kl.read.kTo === 0, "(10a: .env's row, 👁's level fading out)");
        F.ripple(row, lsP, "read", m.now(), null, false, ENV, null, true);
        const rd = F.ripples.at(-1);
        F.ripple(row, lsP, "read", m.now(), null, false, ENV, null, false);
        const rc = F.ripples.at(-1);
        assert(rd !== rc && rd.det === true && rd.kTo === 0 && rc.kTo === 1, `10a: a details read's ripple made during 👁's fade fades with it, a content read's runs whole (${JSON.stringify([rd.kTo, rc.kTo])})`);
      }
      // (ls's next stat under ⚠ alone, its first ripple over: held; ✏ clicked: still held; 👁 clicked: it ripples mid-flight.)
      assert(await until(w, () => !lsR().length, 50, 60), "(10a: ls's first ripple over)");
      const TL2 = H().clock + 50, old = new Set(m.flow?.ripples ?? []), rips = () => (m.flow?.ripples ?? []).filter(x => x.by === LS && x.path === ENV && !old.has(x));
      w.core.push(pic10(4, TL2 + 30, TC, [[LS, "ls", TL2, "details"]], { since: TL + 30 }));
      await take(w, m, 4);
      for (let i = 0; i < 10; i++) await w.frame(16);
      assert(!rips().length && m.flow.held.some(b => b.list.some(t => t.pr?.id === LS)), `(10a: ls's stat held under ⚠ alone) (${rips().length})`);
      await w.click("top-kind:write");
      for (let i = 0; i < 10; i++) await w.frame(16);
      assert(!rips().length, `10a: ✏ clicked too: ls's held details read stays held (dcbf2d85: rippled, an alert's file) (${rips().length})`);
      await w.click("top-kind:read");
      assert(await until(w, () => rips().length > 0, 16, 30), "10a: 👁 clicked: ls's held details read ripples mid-flight (a read under 👁)");
      // (👁 off again while it runs: it fades, ⚠ doesn't show it.)
      const un = rips()[0];
      await w.click("top-kind:read"); await w.frame(16);
      assert(un.det === true && (un.kTo ?? 1) === 0, `10a: 👁 off again while that ripple runs: it fades (${JSON.stringify({ det: un.det, kTo: un.kTo })})`);
      noErrors(w);
    }
    // (flow.js pure.)
    const lA = LN.lensOf(["alert"], [ENV]), lAR = LN.lensOf(["alert", "read"], [ENV]), lAW = LN.lensOf(["alert", "write"], [ENV]);
    assert(!FL.lensShows(lA, "read", ENV, true) && FL.lensShows(lA, "read", ENV, false) && FL.lensShows(lAR, "read", ENV, true) && !FL.lensShows(lAW, "read", ENV, true) && FL.lensShows(null, "read", ENV, true),
      "10a lensShows: ⚠ alone (or with ✏) shows an alert's file's content read, never its details read; with 👁 both; no lens everything");
    assert.deepEqual(FL.newTouches({ places: [[ENV, "details", 5], [ENV, "read", 6], [ENV, "write", 7]] }, null).map(t => [t.did, t.det]), [["read", true], ["read", false], ["write", false]], "10a newTouches: a place's details read carries det");
    const ft = FL.folderTouches({ files: [{ path: "~/.ssh", folder: true, last: 9, who: [[LS, "read", 1, 9, { details: 9 }], [CT, "read", 1, 8, { read: 8 }], [ST, "read", 1, 7, { read: 7, details: 3 }], [CT2, "read", 1, 6, { read: 6, details: 6 }]] }], outside: [] });
    assert.deepEqual([LS, CT, ST, CT2].map(id => ft.get(id)?.map(t => t.det)), [[true], [false], [false], [false]], "10a folderTouches: a folder's details read carries det, its listing (a read newer than its details, or with it) not");
  }
  // (b) A search keeps a file lit for its alert only while its alarm lives.
  // (ALERT2C_HOW: only the ways whose words hold it.)
  if (part(10, "b")) for (const view of VIEWS) for (const how of ["the prompt's stat, cat gone", "ls -la, cat running", "👁 lit, ls -la, cat running"].filter(h => !process.env.ALERT2C_HOW || h.includes(process.env.ALERT2C_HOW))) {
    const what = `10b ${view}, ${how}`, busy = how.includes("running"), { w, m } = await open10(view, { find: "nvim" });
    if (how.startsWith("👁")) await w.click("top-kind:read");
    const TC = H().clock + 50;
    w.core.push(pic10(1, TC + 30, TC, [], { nvim: TC, busy: busy ? TC + 10 : null }));
    assert(await until(w, () => rowOf(m, ENV)?.live === true && rowOf(m, ENV)?.sens === true && !rowOf(m, ENV)?.unlit), `(${what}: cat .env red, lit for its alert under the search) (${JSON.stringify(rowOf(m, ENV))})`);
    // (nvim's write shows unless 👁 alone narrows the chips.)
    const nv = !how.startsWith("👁");
    assert(m.filters.good === "nvim" && (!nv || (rowOf(m, "src/c.rs")?.live && !rowOf(m, "src/c.rs")?.unlit)), `(${what}: the search for nvim on, nvim's row lit)`);
    if (busy) assert(m.L.circles?.some(c => c.id === CT) && rowOf(m, "src/x.rs")?.live && !rowOf(m, "src/x.rs")?.unlit, `${what}: cat shown for its alert while it lives, its src/x.rs lit`);
    assert(await until(w, () => !rowOf(m, ENV)?.live, 100, 60), `(${what}: cat's read's life over)`);
    const TL = H().clock + 50, [id, name] = busy ? [LS, "ls"] : [ST, "starship"];
    w.core.push(pic10(2, TL + 30, TC, [[id, name, TL, "details"]], { since: TC + 30, nvim: TL, busy: busy ? TL : null, cat: busy ? undefined : false }));
    await take(w, m, 2);
    const fr = [];
    for (let i = 0; i < 60; i++) { await w.frame(16); const r = rowOf(m, ENV); fr.push(r ? { live: Boolean(r.live), unlit: Boolean(r.unlit), sens: Boolean(r.sens) } : null); }
    const shown = fr.filter(f => f && !f.unlit), red = fr.filter(f => f?.sens);
    assert(!red.length && !m.L.alarms.has(ENV), `(${what}: no alert drawn)`);
    assert(!shown.length, `${what}: .env not lit for the search once its alert's look has ended (dcbf2d85: ${shown.length} frames a plain row the search doesn't match)`);
    if (view === "whole") assert(fr.at(-1)?.unlit === true, `${what}: the whole space keeps its row, unlit (${JSON.stringify(fr.at(-1))})`);
    else assert(fr.every(f => f === null), `${what}: no row (${JSON.stringify(fr.find(f => f))})`);
    assert(!nv || (rowOf(m, "src/c.rs")?.live && !rowOf(m, "src/c.rs")?.unlit), `(${what}: nvim's row still lit)`);
    // ((ALERT-2Ce, REV-ALERT-2Cc's finding 1) A process shown only for its alert goes with the alert's look: its comet, its
    // cable and its other files (88df44a4 kept cat and its src/x.rs lit for as long as comet-core listed the alert).)
    if (busy) {
      const x = rowOf(m, "src/x.rs");
      assert(!m.L.circles?.some(c => c.id === CT), `${what}: cat, shown for its alert alone, gone with its alert's look (88df44a4: still on the map)`);
      assert(view === "whole" ? x?.unlit === true : !x || x.unlit === true, `${what}: cat's src/x.rs no longer lit for its alert (${JSON.stringify(x)})`);
    }
    noErrors(w);
  }
  if (part(10, "b")) {
    // (treevis.js pure: which paths a search lights only for an alert (alertLit).)
    const T = 1_796_731_700_000, TC = T - 30_000, vis = (p, o = {}) => TV.treeVisible(p, { now: T + 30, find: "nvim", lens: null, count: null, whole: false, health: new V.Health(), point: null, delta: false, ...o });
    const has = V0 => Boolean(V0.alertLit?.has(ENV)) && V0.lit.has(ENV);
    const p0 = pic10(1, T + 30, TC, [[ST, "starship", T, "details"]], { cat: false, nvim: T });
    assert(has(vis(p0)), "10b treeVisible: cat gone, the prompt's stat: lit only for its alert");
    const p1 = pic10(1, T + 30, TC, [[LS, "ls", T, "details"]], { busy: T, nvim: T });
    assert(has(vis(p1)), "10b treeVisible: cat running, shown for its alert alone: lit only for it");
    // ((ALERT-2Ce) O.alarm (main.js alarmRule): cat, shown for its alert alone, stays while .env's alarm lives, by the light
    // the drawn layout kept for its read (L.alarmK) once a later stat has taken the flow's, and goes at its end.)
    const AR = (now, kept) => vis(p1, { now, alarm: { life: 2000, floor: -Infinity, lit: (q, t) => t, kept } }).procs.has(CT);
    assert(AR(TC + 1990, null) && !AR(TC + 2010, null), "10b treeVisible: cat shown for its alert while .env's alarm lives, not after");
    const KL = new Map([[ENV, [TC, TC + 400]]]);
    assert(AR(TC + 2200, KL) && !AR(TC + 2410, KL), "10b treeVisible: the alarm's end by the light the drawn layout kept for cat's read (lens.js keptLit)");
    const p2 = pic10(1, T + 30, TC, [[NVM, "nvim", T, "details"]], { busy: T, nvim: T });
    p2.procs = p2.procs.filter((x, i, a) => a.findIndex(y => y.id === x.id) === i);
    const v2 = vis(p2);
    assert(v2.lit.has(ENV) && !v2.alertLit?.has(ENV), "10b treeVisible: nvim (the search's) stat'ed it too: lit for the search");
    const l1 = vis(p1, { lens: LN.lensOf(["read"], [ENV]) });
    assert(has(l1), "10b treeVisible: 👁 lit, cat running: lit only for its alert");
    const pg = pic10(1, T + 30, TC, [], { busy: T, nvim: T });
    pg.files[0] = { ...pg.files[0], gone: T, last: T, who: [[CT, "read", 1, TC, { read: TC }], [CT, "write", 1, T, { gone: T }]] };
    assert(has(vis(pg, { lens: LN.lensOf(["gone"], [ENV]) })), "10b treeVisible: ✕ lit, deleted by cat (shown for its alert alone): lit only for its alert");
    const pn = { ...pg, files: [{ ...pg.files[0], who: [[CT, "read", 1, TC, { read: TC }], [NVM, "write", 1, T, { gone: T }]] }, ...pg.files.slice(1)] };
    const vn = vis(pn, { lens: LN.lensOf(["gone"], [ENV]) });
    assert(vn.lit.has(ENV) && !vn.alertLit?.has(ENV), "10b treeVisible: ✕ lit, deleted by nvim: lit for the search");
    assert(!vis(p0, { find: "" }).alertLit?.size, "10b treeVisible: no search, none");
    const pz = { ...p0, procs: p0.procs.filter(x => x.id !== ST) };
    assert(!vis(pz, { find: "", lens: LN.lensOf(["read"], [ENV]) }).alertLit?.has(ENV), "10b treeVisible: 👁 alone, no search, every toucher gone: none (the chips don't narrow by program)");
  }
  // ((CHECKS-2Cg, REV-MERGE-2M2g's issue 2) The search's rule (treevis.js O.alarm) against the tree's red in three more
  // shapes, at one NOW (a search for nvim, Row life 2 s, cat's read 500 ms before NOW): the search keeps cat for its alert
  // (treeVisible's procs) exactly while the tree draws the alert's file red (treeLayout's L.alarms). (1) An alert on a file
  // outside the project, ~/.aws/credentials (an agent reading ~/.aws or ~/.ssh), its alarm alive: kept and red. (2) cfg/.env
  // read below Row life's floor (Row life changed since: the read is dead), with the monitor's own rule (main.js alarmRule)
  // and the floor as treeOpts hands it to the tree: neither (with no floor: both). (3) cat's who row pushed out by five stats
  // within its Row life (comet-core keeps an entry's newest 5 who rows: the prompt's stat, ls -la, git status): the alert's
  // own time keeps it, kept and red.)
  if (part(10, "b")) {
    const TR = await import(modFile("tree")), FLOOR = "comet.rowlife.floor", T = 1_796_731_700_000, TC = T - 500;
    const aePic = (path, who, outside, more = []) => {
      const procs = [proc(K, "kiro", { agent: "kiro", started: T - 900_000 }), proc(CT, "cat", { parent: K, started: TC - 50, at: "src/x.rs", places: [[path, "read", TC], ["src/x.rs", "read", T - 10]], argv: ["cat", path] }),
        proc(NVM, "nvim", { terminal: "w1:p2", started: T - 300_000, at: "src/c.rs", places: [["src/c.rs", "write", T]] }), ...more];
      const e = entry(path, who, { sensitive: true }), files = [entry("src/x.rs", [[CT, "read", 1, T - 10, { read: T - 10 }]]), entry("src/c.rs", [[NVM, "write", 1, T, { write: T }]])];
      return picture(1, T, procs, outside ? files : [...files, e], { outside: outside ? [e] : [], alerts: [{ path, proc: CT, at: TC }], unseen: 1 });
    };
    const both = (p, alarm, floor) => {
      const V0 = TV.treeVisible(p, { now: T, find: "nvim", lens: null, count: null, whole: false, health: new V.Health(), point: null, delta: false, alarm });
      const L = TR.treeLayout(p, { now: T, rowlife: LIFE / 1000, floor, visible: V0, width: 900, open: {} });
      return { kept: V0.procs.has(CT), red: Boolean(L.alarms?.has(p.alerts[0].path)) };
    };
    const own = { life: LIFE, floor: -Infinity, lit: (q, t) => t, kept: null }, say = x => JSON.stringify(x);
    const s1 = both(aePic("~/.aws/credentials", [[CT, "read", 1, TC, { read: TC }]], true), own);
    assert(s1.kept && s1.red, `10b the search's rule: an alert on a file outside the project (~/.aws/credentials), its alarm alive: cat kept while the tree draws it red (${say(s1)})`);
    const p2 = aePic(ENV, [[CT, "read", 1, TC, { read: TC }]], false), { w, m } = await open10("tree", { find: "nvim" });
    w.h.shared.set(FLOOR, TC + 1);
    const R = m.alarmRule(T), s2 = both(p2, R, w.h.shared.get(FLOOR)), s2n = both(p2, own);
    assert(s2n.kept && s2n.red, `(10b the floor's shape with no floor: kept and red ${say(s2n)})`);
    assert(!s2.kept && !s2.red, `10b the search's rule: cat's read below Row life's floor, by the monitor's alarm rule (main.js alarmRule): no red and cat not kept (${say(s2)}; the rule's floor ${R.floor === -Infinity ? "none" : R.floor - TC} ms after the read)`);
    noErrors(w);
    const st = [1, 2, 3, 4, 5].map(i => [`9@${i}/stat${i}`, "read", 1, TC + 50 * i, { details: TC + 50 * i }]);
    const s3 = both(aePic(ENV, st, false, st.map(([id], i) => proc(id, `stat${i + 1}`, { parent: K, started: TC, at: ENV }))), own);
    assert(s3.kept && s3.red, `10b the search's rule: cat's who row pushed out by five stats within its Row life: cat kept by the alert's own time while the tree draws .env red (${say(s3)})`);
  }
  // (c) Under ⚠ alone cat's row in the process Inspector dims with its red row.
  if (part(10, "c")) {
    for (const view of VIEWS) {
      const what = `10c ${view}`, { w, m } = await open10(view);
      await w.click("top-kind:alert");
      const TC = H().clock + 50;
      w.core.push(pic10(1, TC + 30, TC));
      let lightC = null;
      assert(await until(w, () => { lightC ??= litC(m, TC); return rowOf(m, ENV)?.live === true && rowOf(m, ENV)?.sens === true; }), `(${what}: cat .env red)`);
      await w.lights(); lightC ??= litC(m, TC);
      await w.frame(300);
      const TL = H().clock + 50;
      w.core.push(pic10(2, TL + 30, TC, [[LS, "ls", TL, "details"]], { since: TC + 30, busy: TL }));
      await take(w, m, 2);
      let wentAt = null, dimAt = null;
      for (let i = 0; i < Math.ceil((LIFE + 2500) / 16); i++) {
        await w.frame(16);
        const t = m.now();
        if (wentAt === null && !rowOf(m, ENV)?.live) wentAt = t;
        if (dimAt === null && m.L?.lens && m.L.bright instanceof Set && !m.L.bright.has(CT)) dimAt = t;
      }
      assert(Number.isFinite(lightC) && lightC - TC >= 100, `(${what}: cat's light ${lightC - TC} ms after its read)`);
      assert(wentAt !== null && dimAt !== null && Math.abs(dimAt - wentAt) <= 20, `${what}: cat's row in the process Inspector dims in the frame .env's red row goes (row ${wentAt && Math.round(wentAt - lightC)}, dim ${dimAt && Math.round(dimAt - lightC)} ms after its light; dcbf2d85: dimmed ${dimAt && wentAt && Math.round(wentAt - dimAt)} ms before)`);
      noErrors(w);
    }
    {
      const what = "10c ⚠ clicked in the gap", { w, m } = await open10("tree");
      const TC = H().clock + 50;
      w.core.push(pic10(1, TC + 30, TC));
      let lightC = null;
      assert(await until(w, () => { lightC ??= litC(m, TC); return rowOf(m, ENV)?.live === true && rowOf(m, ENV)?.sens === true; }), `(${what}: cat .env red)`);
      await w.lights(); lightC ??= litC(m, TC);
      await w.frame(300);
      const TL = H().clock + 50;
      w.core.push(pic10(2, TL + 30, TC, [[LS, "ls", TL, "details"]], { since: TC + 30, busy: TL }));
      await take(w, m, 2);
      await until(w, () => m.now() > TC + LIFE + 30, 16, 400);
      assert(Number.isFinite(lightC) && m.now() < lightC + LIFE - 50 && rowOf(m, ENV)?.sens, `(${what}: past cat's read plus Row life, before its light plus Row life: the red row living) (${Math.round(m.now() - TC)} ms after the read, light ${lightC - TC})`);
      // (The click's own turn hands the flow the bright set it made (main.js chipClick: LiveCounts.brightUnder).)
      const F0 = m.flow, was = F0.lensTargets;
      let own = null;
      F0.lensTargets = function (lens, bright, now) { own ??= bright instanceof Set ? new Set(bright) : null; return was.call(this, lens, bright, now); };
      await w.click("top-kind:alert");
      F0.lensTargets = was;
      assert(own instanceof Set && own.has(CT), `${what}: cat bright in the click's own frame (tabs.js brightUnder; dcbf2d85: dimmed) (${own && [...own]})`);
      await w.frame(16); await w.frame(16);
      assert(m.L?.lens && rowOf(m, ENV)?.live && m.L.bright?.has(CT), `${what}: and in the layouts after while its red row lives (dcbf2d85: dimmed)`);
      noErrors(w);
    }
  }
  // ((ALERT-2Ce, REV-ALERT-2Cc's finding 3) The held ⚠ count's end of an alert as it was (main.js heldAlarmEnd, alertCount's
  // OLD): from the light the layout kept for cat's read (L.alarmK), once a stat lit since has left the flow's light for it
  // cat's own time (88df44a4 took the flow's alone: ⚠ 0 up to a cable's wait before the red row).)
  if (part(10, "c")) {
    const { w, m } = await open10("tree"), TC = 5_000_000, own = (q, t) => t;
    const e = entry(ENV, [[CT, "read", 1, TC, { read: TC }], [ST, "read", 1, TC + 300, { details: TC + 300 }]], { sensitive: true });
    const L = { rowlife: 2, floor: -Infinity, alarmK: new Map([[ENV, [TC, TC + 400]]]) };
    assert.equal(typeof m.heldAlarmEnd, "function", "10c main.js heldAlarmEnd: alertCount's end of a held alert (88df44a4: none, the flow's light alone)");
    assert.equal(m.heldAlarmEnd(L, own)(e), TC + 2400, "10c the held ⚠ count ends cat's alert by the light the layout kept for its read (as its red row)");
    assert.equal(m.heldAlarmEnd({ ...L, alarmK: new Map() }, own)(e), TC + 2000, "10c with none kept: by the flow's light");
    assert.equal(m.heldAlarmEnd(L, (q, t) => t + 600)(e), TC + 2600, "10c a later flow light wins over the kept one");
    // (The wiring: with .env's alert drawn, the search's alarm rule hands the drawn layout's kept lights (main.js alarmRule)
    // and alertCount asks heldAlarmEnd for its OLD.)
    const T1 = H().clock + 50;
    w.core.push(pic10(1, T1 + 30, T1, [], { nvim: T1 }));
    assert(await until(w, () => rowOf(m, ENV)?.sens === true), "(10c .env's alert drawn)");
    const R = m.alarmRule(m.now());
    assert(R.life === LIFE && m.L.alarmK instanceof Map && m.L.alarmK.has(ENV) && R.kept === m.L.alarmK, `10c alarmRule: Row life and the drawn layout's kept lights (${JSON.stringify({ life: R.life, kept: R.kept instanceof Map })})`);
    const hae = m.heldAlarmEnd;
    let asked = 0;
    m.heldAlarmEnd = (...a) => { asked++; return hae.apply(m, a); };
    m.alertsFor = undefined; m.alertsShown = undefined;
    m.alertCount();
    m.heldAlarmEnd = hae;
    assert(asked > 0, "10c alertCount takes its OLD from heldAlarmEnd (88df44a4: the flow's light alone)");
    noErrors(w);
  }
  if (part(10, "c")) {
    const kl = LN.keptLit((p, t) => t === 7 ? 12 : t, 5, 9);
    assert.deepEqual([kl("x", 5), kl("x", 4), kl("x", 7), LN.keptLit(null, 5, 9)("x", 5), LN.keptLit((p, t) => 11, 5, 9)("x", 5)], [9, 4, 12, 9, 11], "10c keptLit: the alert's touch lit at its kept light, a later light known kept, others by the rule");
  }
  // (d) History's triangle belongs to the alert touch itself: the moment column.
  const T0 = 10_000_000, s = (who, o = {}) => ({ path: ENV, sensitive: true, did: "read", last: Math.max(...who.map(w => w[3])), who, ...o });
  if (part(10, "d")) {
    const mom = (e, id, f, when, life = 10_000, more = []) => HM.filesAt({ id, files: [[ENV, 1, f], ...more.map(([p, t]) => [p, 1, t])] }, new Map([[ENV, e], ...more.map(([p, t]) => [p, { path: p, did: "read", last: t, who: [[id, "read", 1, t]] }])]), when, life);
    const sensOf = r => r.files.find(f => f.path === ENV)?.sens;
    const e1 = s([[CT, "read", 1, T0, { read: T0 }], [LS, "read", 1, T0 + 2000, { details: T0 + 2000 }]]);
    assert.equal(sensOf(mom(e1, CT, T0, T0 + 100)), true, "10d filesAt: cat's moment shows .env's triangle, its read the touch that alerted");
    assert.equal(sensOf(mom(e1, LS, T0 + 2000, T0 + 2100)), false, "10d filesAt: ls's moment shows none, a details read (dcbf2d85: the triangle, by cat's row)");
    const e2 = s([[CT, "read", 2, T0 + 20_000, { read: T0, details: T0 + 20_000 }]]);
    assert.equal(sensOf(mom(e2, CT, T0 + 20_000, T0 + 20_100)), false, "10d filesAt: cat's later moment, its read before the window and a stat in it: none (dcbf2d85: the triangle)");
    assert.equal(sensOf(mom(e2, CT, T0 + 20_000, T0 + 20_100, 30_000)), true, "10d filesAt: (the same, its read inside a 30 s window: the triangle)");
    assert.deepEqual(mom(e1, LS, T0 + 2000, T0 + 2100, 10_000, [["src/a.rs", T0 + 2050]]).files.map(f => f.path), ["src/a.rs", ENV], "10d filesAt: ls's moment orders .env by its time, not first (dcbf2d85: first, an alert)");
    assert.deepEqual(mom(e1, CT, T0, T0 + 100, 10_000, [["src/a.rs", T0 + 50]]).files.map(f => f.path), [ENV, "src/a.rs"], "10d filesAt: cat's moment .env first, its alert");
    const e3 = s([[ST, "read", 1, T0, { details: T0 }], [RM, "write", 1, T0 + 500, { gone: T0 + 500 }]], { gone: T0 + 500 });
    assert.deepEqual([sensOf(mom(e3, RM, T0 + 500, T0 + 600)), sensOf(mom(e3, ST, T0, T0 + 600))], [true, false], "10d filesAt: rm's moment the triangle (a deletion alerts), the prompt's none, its window holding the deletion");
    assert.equal(sensOf(mom(s([[CT, "read", 1, T0]]), CT, T0, T0 + 100)), true, "10d filesAt: a read row with no kinds alerts");
    assert.equal(sensOf(mom(s([[ST, "read", 1, T0, { details: T0 }]], { gone: T0 + 500, last: T0 + 500 }), RM, T0 + 500, T0 + 600)), true, "10d filesAt: a deletion by a program with no row of its own (its list's time the entry's last): the triangle");
    // (rm stat'ed it, then deleted it: its row a details read's, the deletion the entry's, its own time for it the last.)
    const e4 = s([[ST, "read", 1, T0, { details: T0 }], [RM, "read", 1, T0 + 400, { details: T0 + 400 }]], { gone: T0 + 500, last: T0 + 500 });
    assert.deepEqual([LN.alarmBy(e4, RM, T0, T0 + 500), LN.alarmBy(e4, RM, T0, T0 + 400), LN.alarmBy(e4, ST, T0 - 100, T0)], [true, false, false], "10d alarmBy: a deletion by its newest toucher (by its own time for the file) alerts its moment, not an older toucher's");
    const bare = { path: ENV, sensitive: true, did: "read", last: T0 };
    assert.deepEqual([sensOf(mom(bare, CT, T0, T0 + 100)), sensOf(mom({ ...bare, last: T0 - 20_000 }, CT, T0, T0 + 100, 10_000))], [true, true], "10d filesAt: an entry with no who rows: its own kind at its program's time for it, in the window");
    assert.equal(LN.alarmBy({ ...bare, last: T0 - 20_000 }, CT, T0 - 10_000), false, "10d alarmBy: an entry with no who rows, its touch before the window: none");
    assert.equal(LN.alarmBy({ ...bare, did: "read", who: [[ST, "read", 1, T0, { details: T0 }]] }, ST, T0 - 10_000), false, "10d alarmBy: a details read alone: none");
    assert.deepEqual([LN.alarmBy(e1, LS, T0 - 10_000, T0 + 2000), LN.alarmBy(e1, CT2, T0 - 10_000, T0 + 2000), LN.alarmBy(e1, CT2, T0 + 5000, T0 + 2000)], [false, false, false], "10d alarmBy: a program with no row of its own in the entry (comet-core's cap pushed it out), not its deletion: no triangle (88df44a4: alarmOf's whole-entry rule, a triangle inside the window)");
    // (A moment past 16,384 files sorts by its own comparer: .env, the oldest, a details read there, last; cat's own read first.)
    const N = 16_400, big = [], bp = new Map([[ENV, e1]]);
    for (let i = 0; i < N; i++) { const p = `src/b${i}.rs`; big.push([p, 1, T0 + 2000 + i]); bp.set(p, { path: p, did: "read", last: T0 + 2000 + i, who: [[LS, "read", 1, T0 + 2000 + i]] }); }
    const bl = HM.filesAt({ id: LS, files: [[ENV, 1, T0 + 2000], ...big] }, bp, T0 + 2000 + N, 60_000);
    assert(bl.files[0].path !== ENV && !bl.files.slice(0, 50).some(f => f.path === ENV), `10d filesAt: a moment of ${N + 1} files: ls's stat of .env not first (dcbf2d85: first, an alert)`);
    const bc = HM.filesAt({ id: CT, files: [[ENV, 1, T0], ...big] }, new Map([...bp, ...big.map(([p, , t]) => [p, { path: p, did: "read", last: t, who: [[CT, "read", 1, t]] }])]), T0 + 2000 + N, 60_000);
    assert(bc.files[0].path === ENV && bc.files[0].sens === true, "10d filesAt: the same moment for cat: .env first, its triangle");
  }
  // (e) History alone, Row life 10 s: cat's read at T0 below the line at T0 + 10 s, ls -la at T0 + 20 s below it at T0 + 30 s.
  if (part(10, "e")) {
    const cat0 = proc(CT, "cat", { running: false, started: T0 - 100, ended: T0 + 5, at: ENV });
    const pH = (at, files) => picture(1, at, [cat0], files, { alerts: [{ path: ENV, proc: CT, at: T0 }], unseen: 1 });
    const W1 = [[CT, "read", 1, T0, { read: T0 }]], W2 = [...W1, [LS, "read", 1, T0 + 20_000, { details: T0 + 20_000 }]];
    const H1 = new HM.History();
    H1.take(RIFT, pH(T0 + 15_000, [s(W1)]), T0 + 15_000, { keep: 30, life: 10 });
    assert.equal(H1.file(ENV, [RIFT])?.sens, true, "(10e History: cat's read below the line with its triangle)");
    H1.take(RIFT, pH(T0 + 25_000, [s(W2)]), T0 + 25_000, { keep: 30, life: 10 });
    H1.take(RIFT, pH(T0 + 32_000, [s(W2)]), T0 + 32_000, { keep: 30, life: 10 });
    assert.equal(H1.file(ENV, [RIFT])?.sens, true, "10e History: ls's row below the line keeps the triangle while cat's read is inside History's 30 s");
    H1.take(RIFT, pH(T0 + 41_000, [s(W2)]), T0 + 41_000, { keep: 30, life: 10 });
    const f1 = H1.file(ENV, [RIFT]);
    assert(f1 && f1.sens === false, `10e History: past cat's read's 30 s the triangle goes while ls's row stays (dcbf2d85: kept while the entry carries cat's read) (${JSON.stringify(f1 && { sens: f1.sens })})`);
    H1.take(RIFT, pH(T0 + 61_000, [s(W2)]), T0 + 61_000, { keep: 30, life: 10 });
    assert(!H1.file(ENV, [RIFT]), "(10e History: ls's row goes at its own 30 s)");
    // (Two: .env's and ~/.ssh/id's cat reads at T0 and T0 + 5 s, each stat'ed later: each triangle goes at its own 30 s.)
    const ID = "~/.ssh/id", sid = (who, o = {}) => ({ ...s(who, o), path: ID }), Wb = [[CT, "read", 1, T0 + 5000, { read: T0 + 5000 }], [ST, "read", 1, T0 + 21_000, { details: T0 + 21_000 }]];
    const H5 = new HM.History(), two = at => H5.take(RIFT, pH(at, [s(W2), sid(Wb)]), at, { keep: 30, life: 10 });
    for (const at of [T0 + 15_000, T0 + 32_000, T0 + 41_000]) two(at);
    assert.deepEqual([H5.file(ENV, [RIFT])?.sens, H5.file(ID, [RIFT])?.sens], [false, true], "10e History, two files: .env's triangle gone at cat's read's 30 s, ~/.ssh/id's kept");
    two(T0 + 46_000);
    assert.deepEqual([H5.file(ENV, [RIFT])?.sens, H5.file(ID, [RIFT])?.sens], [false, false], "10e History, two files: ~/.ssh/id's gone at its own 30 s");
    const H2 = new HM.History();
    H2.take(RIFT, pH(T0 + 15_000, [s(W1)]), T0 + 15_000, { keep: 300, life: 10 });
    H2.clear([RIFT], T0 + 16_000);
    H2.take(RIFT, pH(T0 + 32_000, [s(W2)]), T0 + 32_000, { keep: 300, life: 10 });
    const f2 = H2.file(ENV, [RIFT]);
    assert(f2 && f2.sens === false, `10e History: after the 🧹 a later stat's row has no triangle, cat's read cleared (dcbf2d85: the triangle) (${JSON.stringify(f2 && { sens: f2.sens })})`);
    H2.take(RIFT, pH(T0 + 52_000, [s([...W2, [CT2, "read", 1, T0 + 40_000, { read: T0 + 40_000 }]])]), T0 + 52_000, { keep: 300, life: 10 });
    assert.equal(H2.file(ENV, [RIFT])?.sens, true, "10e History: a content read after the 🧹: the triangle again");
    const H3 = new HM.History(), g = [];
    for (let i = 0; i < HM.HIST_FILES; i++) g.push(entry(`src/g${i}.rs`, [[CT, "read", 1, T0 + 1000 + i]]));
    H3.take(RIFT, pH(T0 + 30_000, [s(W1), ...g]), T0 + 30_000, { keep: 300, life: 10 });
    assert(!H3.file(ENV, [RIFT]) && H3.droppedOf(RIFT, "files") === 1, "(10e History: the files cap let .env go first, the oldest)");
    const W4 = [...W1, [LS, "read", 1, T0 + 35_000, { details: T0 + 35_000 }]];
    H3.take(RIFT, pH(T0 + 50_000, [s(W4), ...g]), T0 + 50_000, { keep: 300, life: 10 });
    const f3 = H3.file(ENV, [RIFT]);
    assert(f3 && f3.sens === false, `10e History: a later stat's row once the cap let cat's read go: no triangle (dcbf2d85: the triangle) (${JSON.stringify(f3 && { sens: f3.sens })})`);
    // ((ALERT-2Ce, REV-ALERT-2Cc's finding 4: AD-53 isn't equivalent) A triangle's age (S.tri) goes with its row: let go by the
    // History setting, or by a cap and its age past the setting since, it's no longer kept (AD-53's `if (!h) continue;`
    // kept it for good, left out of S.tmLo).)
    const triOf = (H, p) => H.by?.get(RIFT)?.tri?.has(p) ?? null;
    const H6 = new HM.History();
    H6.take(RIFT, pH(T0 + 15_000, [s(W1)]), T0 + 15_000, { keep: 30, life: 10 });
    assert.equal(triOf(H6, ENV), true, "(10e History: cat's read's triangle age kept, S.tri)");
    H6.take(RIFT, pH(T0 + 41_000, []), T0 + 41_000, { keep: 30, life: 10 });
    assert(!H6.file(ENV, [RIFT]) && triOf(H6, ENV) === false, `10e History: cat's read's row let go by the setting takes its triangle's age with it (AD-53: kept for good) (${triOf(H6, ENV)})`);
    const H7 = new HM.History();
    H7.take(RIFT, pH(T0 + 30_000, [s(W1), ...g]), T0 + 30_000, { keep: 300, life: 10 });
    assert(!H7.file(ENV, [RIFT]) && triOf(H7, ENV) === true, "(10e History: the files cap let .env go, its triangle's age kept meanwhile)");
    H7.take(RIFT, pH(T0 + 311_000, g), T0 + 311_000, { keep: 300, life: 10 });
    assert.equal(triOf(H7, ENV), false, "10e History: .env's row let go by the cap, its triangle's age goes once past the setting (AD-53: kept for good)");
  }
  // (f) In the monitor, History 30 s: the files Inspector's history row and History's process rows' moment columns.
  if (part(10, "f")) {
    for (const view of VIEWS) {
      MAIN.forgetHistories();
      const what = `10f ${view}`, { w, m } = await open10(view, { history: 30 });
      const TC = H().clock + 50, hist = () => (m.F?.hist ?? []).find(h => h.path === ENV) ?? null;
      w.core.push(pic10(1, TC + 30, TC, [], { ended: true }));
      assert(await until(w, () => hist()?.sens === true, 100, 80), `(${what}: cat's read below the line with its triangle) (${JSON.stringify(hist())})`);
      const TL = TC + 5000;
      await w.frame(Math.max(0, TL - 50 - H().clock));
      w.core.push(pic10(2, TL + 30, TC, [[LS, "ls", TL, "details"]], { since: TC + 30, ended: true }));
      await take(w, m, 2);
      assert(await until(w, () => hist() !== null && hist().last >= TL, 100, 80), `(${what}: ls's row below the line) (${JSON.stringify(hist() && { last: hist().last - TC })})`);
      assert.equal(hist().sens, true, `${what}: its triangle while cat's read is inside History's 30 s`);
      const hp = id => m.histProcs().find(h => h.id === id)?.files.find(f => f.path === ENV) ?? null;
      assert(hp(CT)?.sens === true, `${what}: History's cat row: .env's triangle in its moment column (${JSON.stringify(hp(CT))})`);
      await w.frame(Math.max(0, TC + LIFE + 30_500 - H().clock));
      w.core.push(pic10(3, H().clock + 30, TC, [[LS, "ls", TL, "details"]], { since: TL + 30, ended: true }));
      await take(w, m, 3);
      await w.frame(100); await w.frame();
      const h3 = hist();
      assert(h3 && h3.sens === false, `${what}: past cat's read's 30 s its triangle goes, ls's row staying (dcbf2d85: kept) (${JSON.stringify(h3 && { sens: h3.sens, last: h3.last - TC })})`);
      assert(hp(LS) && hp(LS).sens === false, `${what}: History's ls row: no triangle in its moment column (dcbf2d85: the triangle) (${JSON.stringify(hp(LS) && { sens: hp(LS).sens })})`);
      noErrors(w);
      await S.closeCopy(w.root);
    }
  }
  pass("10 (ALERT-2Cd): a details read of a file that alerted earlier never looks like an alert: under ⚠ alone it starts no ripple (tree, whole space, pane), a search lights the file for its alert only while its alarm lives (the prompt's stat with cat gone, ls's with cat running), cat's row in the process Inspector dims with its red row (and is bright in a ⚠ click's own frame), and History's triangle belongs to the alert touch: the moment column on cat's moment only, the files history while cat's read is inside History's window (its setting, the 🧹, the files cap)");
}

console.log(`alert2c: ${passed} passed`);
