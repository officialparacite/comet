// Part LIFE-2C (Dec 16 2026): the owner's hand test of ad6286a1, "as I change row life on the bottom it only updates on
// the hint bar and not there on the widget". The bottom controls (NestPart: the Row life stepper, the 🧹, the text size)
// drawn again the moment what they show changes, whichever way it changed, under Herdr's own rule for a shared change
// (world({ herdrShared: true }): each copy's root drawn again, never a nested part, v0.1.21 watch.rs refresh):
//    1. a click on ‹ or › with no picture after it: the label and the hint line's words change in the click's own frame,
//       in the layout and a docked pane showing a space (the latest layout light, and heavy: the relayout staged), a
//       docked pane showing no space (DOCK-2C's empty pane) and the layout with no space marked (no layout: SHOW-M2's
//       key was "" before and after);
//    2. steps while pictures come (heavy, a busy space): every frame the label, the hint and Row life agree;
//    3. the settings window's own Row life control: the stepper a turn after the root's redraw (heavy; no space shown);
//    4. another view's step (two views of one space, heavy): the other's stepper a turn after its root's redraw;
//    5. the settings window's text size: the tree and the control at the new size a turn after the root's redraw;
//       History off there: the 🧹 dim;
//    6. fixedParts tells the part again after Herdr refused a set_props (the key kept as drawn);
//    7. the words: Row life counts from a row's light (MOD-2C6), so the hint, the settings window and the whole-space
//       button's words say "after it lights", none "after its last touch".
// Sections 1-5 fail on ad6286a1 (COMET_MOD=<its mod/mods/comet>; the light layout's step only on its words), 6 and 7 too.
//   node tests/mod/life2c.mjs        (LIFE2C_ONLY=n: one section)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, text, loadMod, riftSpace, RIFT } from "./harness.mjs";

let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const mod = await loadMod(), main = mod.main;
const ONLY = process.env.LIFE2C_ONLY ? Number(process.env.LIFE2C_ONLY) : null;
const on = n => ONLY === null || ONLY === n;
// (LIFE2C_KINDS=a,b: only those views in sections 1 and 3, to show each one's own failure on an older mod.)
const KINDS = process.env.LIFE2C_KINDS ? process.env.LIFE2C_KINDS.split(",") : null;
const kinds = list => list.filter(([k, mode]) => !KINDS || KINDS.includes(k) || KINDS.includes(mode));
const H = () => globalThis.__cometHost;
const FOLDER = riftSpace().folder;
const Z30 = () => ({ read: new Array(30).fill(0), written: new Array(30).fill(0) });
function proc(id, name, o = {}) {
  return { id, pid: o.pid ?? 100 + (proc.n = (proc.n ?? 0) + 1), name, argv: [name], argc: 1, terminal: "w1:p1", tab: 1, agent: o.agent ?? null, parent: null, running: true,
    started: o.started, ended: null, count: 1, at: o.at ?? null, trail: o.trail ?? [], files: o.files ?? [], places: [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, last30: Z30(), outside: false };
}
const entry = (path, by, did, t) => ({ path, did, last: t, score: 1, who: [[by, did, 1, t]] });
const picture = (seq, at, procs, files) => ({ comet: 1, kind: "picture", seq, at, space: { id: RIFT, name: "rift", folder: FOLDER }, procs, files, outside: [], alerts: [], unseen: 0, hidden_reads: 0, missed: 0 });
// (A busy build's picture SEQ at AT: 40 files over 5 folders, read and written by kiro.)
function busy(seq, at) {
  const files = [];
  for (let i = 0; i < 40; i++) files.push(entry(`src/d${i % 5}/e${i % 3}/f${(seq + i) % 37}.rs`, "1@1/kiro", i % 2 ? "write" : "read", at - 100 + i));
  return picture(seq, at, [proc("1@1/kiro", "kiro", { agent: "kiro", started: at - 60_000, at: files[0].path, trail: files.map(f => [f.path, f.last]), files: files.map(f => [f.path, 1, f.last]) })], files);
}
const TERM = { pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false };
const PANES = [TERM, { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
const FOCUS = { space: RIFT, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" };
// (The views: the layout or a docked pane, showing rift or nothing.)
const VIEWS = {
  layout: {},
  pane: { props: { dock: "tok1" }, panes: PANES, focused: FOCUS, shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: RIFT } } } },
  "pane showing no space": { props: { dock: "tok1" }, panes: PANES, focused: FOCUS, shared: { "comet.mark": null, "comet.panes": { tok1: { pane: "p50", beside: "p1" } } } },
  "layout with no space marked": { shared: { "comet.mark": null } },
};
async function view(kind, o = {}) {
  const V = VIEWS[kind], w = await world({ ...V, shared: { ...(V.shared ?? {}), ...(o.shared ?? {}) }, pics: [], history: 300, herdrShared: true });
  if (o.pics !== false && !kind.includes("no space")) { for (let i = 1; i <= 4; i++) { w.core.push(busy(i, H().clock)); await w.frame(250); } }
  await w.frame(); await w.frame(100);
  return w;
}
// (The latest layout heavy (STAGE_WORK_MS of wall time or more): a relayout from a setting staged, as on his real spaces;
// every layout made keeps it so.)
function heavy(m) {
  for (const k of ["relayout", "relayCommit", "stageCommit"]) { const f = m[k]; m[k] = function (...a) { const r = f.apply(this, a); this.layWas = 100; return r; }; }
  m.layWas = 100;
}
const label = (w, root = w.root) => text(S.tree(root).all.find(n => S.idOf(n) === "rowlife-value"));
// (The hint line's Row life, as its words say it: "a row stays N s after it lights".)
const hintLife = (w, root = w.root) => { const t = text(S.tree(root).all.find(n => S.idOf(n) === "comet-hint")); return (/stays ([\d.]+ s) after/.exec(t) ?? [])[1] ?? null; };
const want = w => { const v = w.h.shared.get("comet.rowlife"); return v === undefined || v === null ? "10 s" : `${v} s`; };

// ---- 1. a click on ‹ or ›, no picture after it ------------------------------------------------------------------------
if (on(1)) {
  for (const [kind, mode] of kinds([["layout", "light"], ["layout", "heavy"], ["pane", "heavy"], ["pane showing no space", "no layout"], ["layout with no space marked", "no layout"]])) {
    const w = await view(kind), m = w.monitor();
    assert.equal(Boolean(m.L), mode !== "no layout", `(${kind}: ${mode === "no layout" ? "no layout" : "laid out"})`);
    if (mode === "heavy") heavy(m);
    // (The pointer on ‹, as the owner's: the hint line says the stepper's words.)
    await w.moveTo(["rowlife-less", "rowlife"]);
    for (const id of ["rowlife-less", "rowlife-less", "rowlife-more"]) {
      const was = label(w);
      await w.click(id);
      // (The click's own frame: nothing later ran, no picture came.)
      assert.equal(label(w), want(w), `${kind} (${mode}), after ${id}: the stepper says the new value in the click's frame (ad6286a1: ${was} kept${mode === "heavy" ? " until the staged relayout's commit" : mode === "no layout" ? " for good" : ""})`);
      assert.equal(hintLife(w), want(w), `${kind} (${mode}), after ${id}: the hint line's words in the same frame (${hintLife(w)})`);
      for (let f = 0; f < 6; f++) { await w.frame(40); assert(label(w) === want(w) && hintLife(w) === want(w), `${kind} (${mode}): ${(f + 1) * 40} ms on, the label ${label(w)} and the hint ${hintLife(w)} still ${want(w)}`); }
    }
    noErrors(w);
  }
  pass("1: a click on the Row life stepper's ‹ or ›, no picture after it: the label and the hint line say the new value in the click's own frame and after, in the layout (light, heavy) and a docked pane (heavy) showing a space, a docked pane showing no space and the layout with none marked");
}

// ---- 2. steps while pictures come ---------------------------------------------------------------------------------
if (on(2)) {
  for (const kind of ["layout", "pane"]) {
    const w = await view(kind), m = w.monitor();
    heavy(m);
    await w.moveTo(["rowlife-less", "rowlife"]);
    let seq = 4, frames = 0;
    for (let i = 0; i < 6; i++) {
      await w.click(i % 3 === 2 ? "rowlife-more" : "rowlife-less");
      for (let f = 0; f < 10; f++) {
        assert(label(w) === want(w) && hintLife(w) === want(w), `${kind}, step ${i + 1}, frame ${f}: the label ${label(w)}, the hint ${hintLife(w)}, Row life ${want(w)} (ad6286a1: the label and the hint a staged relayout behind)`);
        if (f % 4 === 1) w.core.push(busy(++seq, H().clock));
        await w.frame(30); frames++;
      }
    }
    assert(m.pic?.seq > 4, `(pictures came meanwhile: seq ${m.pic?.seq})`);
    noErrors(w);
  }
  pass("2: steps while pictures come (the layouts heavy, a busy space, the layout and a pane): every frame the stepper, the hint line and Row life agree");
}

// The settings window (the gear in the "…" menu): a copy of comet's own; CLICK(id) as Herdr clicks it, then its frame.
async function settings(w) {
  await w.click(await w.viaMore("top-gear"));
  const spec = w.h.overlays.at(-1), win = S.open(main.default, spec.props);
  w.h.copies.get([...w.h.copies.keys()].at(-1)).copy.props = { ...spec.props, overlay: `ov-life${w.h.overlays.length}` };
  const W = { t: null };
  W.draw = async () => { await S.settle(); S.draw(win); W.t = S.tree(win); return W.t; };
  W.id = id => W.t.all.find(n => S.idOf(n) === id) ?? null;
  W.click = async id => { const n = W.id(id); assert(n, `${id} drawn in the settings window`); w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, W.t); await W.draw(); };
  W.close = () => S.closeCopy(win);
  await W.draw(); await W.draw();
  if (W.id("settings-section-map")) await W.click("settings-section-map");
  return W;
}
// (A write made elsewhere: Herdr draws the monitor's root in the next frame (the stub's frame draws it: herdrShared), its
// render sees the change; a turn on, a 0 ms timer of that render's, and the frame after.)
const turnOn = async w => { await w.frame(); await S.advance(0); return w.frame(); };

// ---- 3. the settings window's own Row life control ---------------------------------------------------------------
if (on(3)) {
  for (const [kind, mode] of kinds([["layout", "heavy"], ["pane showing no space", "no layout"]])) {
    const w = await view(kind), m = w.monitor();
    if (mode === "heavy") heavy(m);
    const W = await settings(w);
    for (const id of ["settings-rowlife-less", "settings-rowlife-less", "settings-rowlife-more"]) {
      const was = label(w);
      await W.click(id);
      assert.notEqual(want(w), was, `(${id}: Row life ${want(w)})`);
      await turnOn(w);
      assert.equal(label(w), want(w), `${kind} (${mode}), the settings window's ${id}: the stepper says ${want(w)} a turn after the monitor's root saw it (ad6286a1: ${label(w)}${mode === "heavy" ? ", until the staged relayout's commit" : ", for good"})`);
    }
    await W.close();
    noErrors(w);
  }
  pass("3: the settings window's own Row life control: the stepper says the new value a turn after the monitor's root saw the write (Herdr draws no nested part for it), the layout heavy and a docked pane showing no space");
}

// ---- 4. another view's step --------------------------------------------------------------------------------------
if (on(4)) {
  const w = await view("layout"), m = w.monitor();
  const pane = S.open(main.default, { dock: "tok1" }, "p50");
  w.h.panes = JSON.parse(JSON.stringify(PANES)); w.h.shared.set("comet.panes", { tok1: { pane: "p50", beside: "p1", point: RIFT } });
  const all = async (ms = 0) => { await S.settle(); if (ms) await S.advance(ms); await S.settle(); for (const r of [w.root, pane]) if (!w.h.dead.has(r)) S.draw(r); await S.settle(); };
  { const was = w.root; w.root = pane; await w.frame(); await w.resize(1800, 1100); w.root = was; }
  for (let i = 0; i < 10; i++) await all(100);
  const mp = pane.monitor;
  assert(mp?.form === "pane" && mp.pic && m.pic, `(two views of rift: ${m.form} ${m.pic?.seq}, ${mp?.form} ${mp?.pic?.seq})`);
  heavy(m); heavy(mp);
  for (const [by, other, id] of [[w.root, pane, "rowlife-less"], [pane, w.root, "rowlife-less"], [w.root, pane, "rowlife-more"]]) {
    const t = S.tree(by), n = t.all.find(x => S.idOf(x) === id), was = label(w, other);
    w.bubble(n, "on_mouse_down:left", { button: "left", click_count: 1, position: { x: 0, y: 0 }, modifiers: {} }, t);
    w.bubble(n, "on_click", { click_count: 1, modifiers: {} }, t);
    await all();
    assert.equal(label(w, by), want(w), `the clicked view's stepper at once (${label(w, by)})`);
    await all(); await S.advance(0); await all();
    assert.equal(label(w, other), want(w), `the other view's stepper a turn after its root saw it (${label(w, other)}; ad6286a1: ${was}, until its staged relayout's commit)`);
  }
  await S.closeCopy(pane);
  noErrors(w);
  pass("4: another view's step (the layout and a docked pane of one space, both heavy): the clicked view's stepper at once, the other's a turn after its root saw the write");
}

// ---- 5. the settings window's text size and History --------------------------------------------------------------
if (on(5)) {
  for (const kind of ["layout", "pane showing no space"]) {
    const w = await view(kind), m = w.monitor(), form = m.form === "pane" ? "pane" : "layout";
    heavy(m);
    const W = await settings(w);
    const size = () => text(w.byId("list-text-value")), drawnText = () => Number(String(m.list.gkDrawn ?? "").split("|")[1]);
    const t0 = m.list.text(), s0 = size();
    await W.click(`settings-text-${form}-more`);
    const t1 = m.list.text();
    assert(t1 > t0, `(the settings window's text size ${t0} -> ${t1})`);
    await turnOn(w);
    const redrawn = (w.rendered ?? []).map(v => v.constructor.name);
    assert.notEqual(size(), s0, `${kind}: the text size control says the new size a turn after the root saw it (${s0} -> ${size()}; ad6286a1: ${s0} kept)`);
    assert.equal(drawnText(), t1, `${kind}: the tree drawn at the new size then (list.js changed: ${m.list.gkDrawn}; ad6286a1: ${t0})`);
    if (m.L) assert(redrawn.includes("WorldPart") && redrawn.includes("NestPart"), `${kind}: its rows and the controls drawn again in that frame (${redrawn})`);
    // (History off in the settings window: the 🧹 dim, nothing to clear. A layout's first rows ran out of their life by then,
    // below the line.)
    if (m.L) {
      for (let i = 0; i < 12 && !m.histAny(); i++) await w.frame(1000);
      assert(m.histAny(), "(History holds the rows that ran out)");
      const tint = () => w.byId("tree-clear").kidsResolved.find(k => typeof k !== "string")?.ops.find(o => o[0] === "text_color")?.[1];
      const lit = tint();
      while (W.id("settings-history-less") && m.histOn()) await W.click("settings-history-less");
      assert(!m.histOn(), "(History off)");
      await turnOn(w);
      assert(!m.histAny() && tint() !== lit, `${kind}: History off in the settings window: the 🧹 dim a turn after (${lit} -> ${tint()})`);
    }
    await W.close();
    noErrors(w);
  }
  pass("5: the settings window's text size: the tree and the Aa control at the new size a turn after the monitor's root saw it (the layout, a pane showing no space); History off there: the 🧹 dim");
}

// ---- 6. a refused set_props is told again ------------------------------------------------------------------------
if (on(6)) {
  const w = await view("layout"), m = w.monitor();
  const ent = m.nest, real = ent.set_props;
  let tries = 0;
  ent.set_props = function (p) { tries++; if (tries === 1) throw new TypeError("this Entity has been released and can no longer be updated"); return real.call(this, p); };
  S.setShared("comet.rowlife", 4);
  assert.throws(() => S.call(w.root, "event", () => m.fixedParts()), /released/, "(Herdr refuses the first set_props)");
  S.call(w.root, "event", () => m.fixedParts());
  ent.set_props = real;
  assert.equal(tries, 2, `the next fixedParts tells the part again (${tries} tries; ad6286a1 kept the key it never drew)`);
  await w.frame();
  assert.equal(label(w), "4 s", `and it draws 4 s (${label(w)})`);
  noErrors(w);
  pass("6: fixedParts keeps the key only once the part was told: a set_props Herdr refused is made again by the next call");
}

// ---- 7. the words ----------------------------------------------------------------------------------------------------
if (on(7)) {
  const w = await view("layout"), m = w.monitor();
  await w.moveTo(["rowlife-less", "rowlife"]);
  const hint = text(w.byId("comet-hint"));
  assert(hint.includes(`a row stays ${want(w)} after it lights`) && !hint.includes("last touch"), `the stepper's hint: "${hint}"`);
  for (const part of ["less", "more", "value"]) { const h = m.rowLifeHint(part).text; assert(h.startsWith(`Row life: a row stays ${want(w)} after it lights, its meter the life left`), `${part}: ${h}`); }
  const W = await settings(w), all = text(W.t.root);
  assert(all.includes("How long a row stays after it lights") && !/after its last touch/.test(all), `the settings window's Row life row: ${(/How long a row stays[^.]*\./.exec(all) ?? [all.slice(0, 120)])[0]}`);
  await W.close();
  const F = mod.filter;
  for (const whole of [true, false]) { const x = F.wholeTreeWords(whole, "rift", 10).text; assert(x.includes("(Row life) after it lights") && !x.includes("last touch"), x); }
  assert(F.WHOLE_TREE_SAID.go(10).includes("after it lights"), F.WHOLE_TREE_SAID.go(10));
  noErrors(w);
  pass("7: Row life's words say a row stays N after it lights (its life counts from its light since MOD-2C6): the stepper's hint, the settings window's row, the whole-space button's words; none says \"after its last touch\"");
}

console.log(`\nlife2c.mjs: ${passed} passed`);
