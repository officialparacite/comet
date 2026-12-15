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
import { world, S, text, opv, loadMod, riftSpace, modFile } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
await loadMod();
const RIFT = riftSpace().id, FOLDER = riftSpace().folder;
const LK = await import(modFile("look")), TV = await import(modFile("treevis")), V = await import(modFile("view"));
const ONLY = process.env.ALERT2C_ONLY ?? null;
const on = n => ONLY === null || ONLY === String(n) || ONLY.startsWith(String(n)) && /^[abc]$/.test(ONLY.slice(String(n).length));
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

console.log(`alert2c: ${passed} passed`);
