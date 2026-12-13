// Part FIXF-1 (round 2's last fixes): the tree's rows and follow as the approved videos draw them (VR6's findings). Each
// section fails on 601fdef (merge-r2d after M8c). Made-up names only.
//   1. (item 1, VR6 N1) a row in its dying window is boxed: its frame and icons never under the videos' least
//      (real_view3 draw_row under flick(): the frame 0.25 + 0.65 lit, the icons 0.4 + 0.6 lit), whatever its life div's
//      bulb does, while its name is light: build/'s rows opening in their last second were drawn as names alone; no row
//      drawn bare (FRAMES-B2) in the view;
//   2. (item 2) follow as layout3: a row's top kept 2 pitches inside the scroll's top and the view's bottom, a held follow
//      dropped once over a second old, a row not placed yet followed by its nearest placed folder (never the root), the
//      scroll's spring layout3's ease (tau 0.16 s) within 10%;
//   3. (item 4) `/`'s box 66 px from the top of comet's own layout (52 in a pane) as the videos', no darker edges.
//   node tests/mod/fixf1.mjs        (FIXF1_ONLY=N: one section; COMET_MOD=<a mod folder>)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { world, S, opv, text, loadMod, modFile } from "./harness.mjs";

const ONLY = process.env.FIXF1_ONLY ? Number(process.env.FIXF1_ONLY) : null;
let section = 0, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const walk = (x, out = []) => { if (!x || typeof x !== "object") return out; out.push(x); for (const k of kidsOf(x)) walk(k, out); return out; };
const hasOp = (n, name) => (n?.ops ?? []).some(o => o[0] === name);
const opOf = (n, name) => (n?.ops ?? []).find(o => o[0] === name) ?? null;
const mod = await loadMod(), main = mod.main;
const SC = await import(modFile("screen")), LI = await import(modFile("list")), TB = await import(modFile("topbar"));

// ---- made-up places and pictures (motion.mjs's): a space "sp" at ~/w/sp
const T0 = 1_800_000_000_000, HOME = "/Users/o", TMP = "/private/var/folders/xy/T", SPF = `${HOME}/w/sp`;
const herdrSpace = (id, name, folder) => ({ id, index: 1, name, named: true, folder, machine: null, branch: null, active: true, status: null,
  tabs: [{ id: `tab-${id}`, index: 1, name: "1", active: true }] });
const SP = herdrSpace("sp", "sp", SPF);
const proc = (id, name, files, o = {}) => ({ id, name, argv: [name], parent: null, running: o.running ?? true, started: T0 - 20000, ended: null, count: 1,
  at: files.at(-1)?.[0] ?? null, files: files.map(f => [f[0], 1, f[2]]), terminal: "t9", pid: o.pid ?? 100 });
const file = (path, who) => ({ path, did: who.at(-1)[1], last: Math.max(...who.map(w => w[3])), score: 1, who });
const picOf = (seq, at, procs, files) => ({ comet: 1, kind: "picture", seq, at, space: { id: "sp", name: "sp", folder: SPF, home: HOME, tmp: TMP, always: false, open: true },
  procs, files, outside: [], alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
const steps = async (w, ms, step = 16) => { for (let t = 0; t < ms; t += step) await w.frame(step); };
const rowEls = w => kidsOf(w.byId("tree-rows")).filter(n => (S.idOf(n) ?? "").startsWith("row:"));
// (A colour's alpha: #rrggbbaa's last byte, 1 without one.)
// (The videos' least for a dying row's frame and icons: real_view3 draw_row's (0.25 + 0.65 lit) and (0.4 + 0.6 lit).)
const LEAST_FRAME = 0.25, LEAST_ICON = 0.4;
const alphaOf = c => typeof c === "string" && c.length >= 9 ? parseInt(c.slice(7, 9), 16) / 255 : 1;

// ---- 1. (item 1, VR6 N1) a row in its dying window boxed as the videos draw it ---------------------------------------------
// The scene: cargo wrote 12 files in target/debug/build/x/ 8.8 s ago (row life 10 s): their rows come in with 1.2 s left,
// inside the dying window (1.5 s), as build/'s did at the reel's end; src/ lives on. Every 16 ms until they go: each row
// drawn with its name (its own div at over half strength) has its frame and its icons, at their darkest (its life div's
// level times its loops' lows), at the videos' least or more; none bare (its parts left out) in the view.
if (on()) {
  for (const size of [[1800, 1100], [700, 800]]) {
    main.forgetHistories?.();
    const OUTS = Array.from({ length: 12 }, (_, i) => `target/debug/build/x/o${String(i).padStart(2, "0")}`), SRC = ["src/a.rs", "src/b.rs"];
    const picAt = (seq, at, outsAt) => picOf(seq, at, [proc("c1", "cargo", [...SRC.map((p, i) => [p, "read", at - 100 + i]), ...(outsAt ? OUTS.map((p, i) => [p, "write", outsAt + i]) : [])])],
      [...SRC.map((p, i) => file(p, [["c1", "read", 1, at - 100 + i]])), ...(outsAt ? OUTS.map((p, i) => file(p, [["c1", "write", 1, outsAt + i]])) : [])]);
    const w = await world({ spaces: [SP], pics: [picAt(1, T0, null)], history: 300, size, shared: { "comet.safety": false, "comet.rowlife": 10 } });
    await w.frame(5); await steps(w, 1200);
    const m = w.monitor();
    w.core.push(picAt(2, m.now(), m.now() - 8800));
    let dying = 0, checked = 0, bareSeen = 0;
    const bad = [];
    for (let t = 0; t < 1700; t += 16) {
      await w.frame(16);
      const G = m.list.geo(), s = m.list.scroll.s;
      for (const n of rowEls(w)) {
        const id = S.idOf(n), kids = kidsOf(n), life = kids.find(k => (S.idOf(k) ?? "").startsWith("life:"));
        const name = kids.find(k => hasOp(k, "line_height") && text(k));
        const y = opv(n, "top") ?? 0, h = opv(n, "h") ?? 0;
        if (!name) { if (y + h >= s && y <= s + G.tree.h && !(opv(n, "opacity") < 0.01)) bareSeen++; continue; }
        if (!life || !((opv(n, "opacity") ?? 1) > 0.5)) continue;
        const loops = walk(life).filter(x => hasOp(x, "loop"));
        if (!loops.length) continue;
        dying++;
        // (Its life div's darkest: its level (the transition's target) times each loop's low.)
        const least = (opv(life, "opacity") ?? 1) * loops.reduce((a, x) => a * (opOf(x, "loop")?.[2]?.to ?? 1), 1);
        const outside = kids.filter(k => k !== life && k !== name).flatMap(k => walk(k));
        const frameIn = Math.max(0, ...walk(life).filter(x => hasOp(x, "border_color")).map(x => alphaOf(opOf(x, "border_color")[1])));
        const frameOut = Math.max(0, ...outside.filter(x => hasOp(x, "border_color") && hasOp(x, "border")).map(x => alphaOf(opOf(x, "border_color")[1])));
        // (Each icon in the life div (chevron, folder or file, kind icons) with one under it outside, else its own at the darkest.)
        const svgsIn = walk(life).filter(x => x.kind === "svg"), iconsOut = outside.filter(x => x.kind === "svg");
        const iconIn = Math.min(1, ...svgsIn.map(x => alphaOf(opOf(x, "text_color")?.[1])));
        const iconOut = iconsOut.length >= svgsIn.length && iconsOut.length ? Math.min(...iconsOut.map(x => alphaOf(opOf(x, "text_color")?.[1]))) : 0;
        const frame = Math.max(frameOut, frameIn * least), icon = Math.max(iconOut, iconIn * least);
        checked++;
        if (frame < LEAST_FRAME - 0.01 || icon < LEAST_ICON - 0.01) bad.push(`${t} ms: ${id} frame ${frame.toFixed(3)}, icons ${icon.toFixed(3)} (life at its darkest ${least.toFixed(3)})`);
        // (And the bulb still blinks down to the videos' least: its dark moments no brighter than that (checklist 23).)
        else if (frame > LEAST_FRAME + 0.05 || icon > LEAST_ICON + 0.05) bad.push(`${t} ms: ${id} at the bulb's darkest still frame ${frame.toFixed(3)}, icons ${icon.toFixed(3)}: no dark blink`);
      }
    }
    assert(dying > 20, `${size[0]} px: rows drawn in their dying window (${dying})`);
    assert.equal(bad.length, 0, `${size[0]} px: a dying row with its name drawn and its box or icons under the videos' least (${bad.length} of ${checked}): ${bad.slice(0, 3).join("; ")}`);
    assert.equal(bareSeen, 0, `${size[0]} px: rows drawn bare in the view (${bareSeen})`);
    noErrors(w);
  }
  pass("(FIXF-1, item 1) rows coming in inside their dying window (build/'s at the reel's end) boxed as the videos draw a dying row: at the bulb's darkest their frame at 0.25 of its colour and their icons at 0.4 or more, their names light; no row drawn bare in the view (1800 and 700 px)");
}

// ---- 2. (item 2) follow as layout3 (real_view3.py :310-321) -------------------------------------------------------------
if (on()) {
  const S0 = new SC.Scroll(), viewH = 600, rh = 26;
  S0.fit(3000, viewH);
  // (In the band: layout3's lo = scroll + 2 pitches, hi = scroll + view - 2 pitches, on the row's top.)
  assert.equal(S0.follow({ top: 52 }, viewH, rh, 0, "a"), false, "a row's top 2 pitches under the scroll's top: in view, no scroll");
  assert.equal(S0.follow({ top: 600 - 52 }, viewH, rh, 900, "b"), false, "a row's top 2 pitches above the view's bottom: in view, no scroll");
  assert.equal(S0.follow({ top: 600 - 51 }, viewH, rh, 1800, "c"), true, "a pixel lower: scrolled");
  assert.equal(S0.s, 1, "the least scroll: layout3's ty - view_h + 2 pitches");
  assert.equal(S0.follow({ top: 1000 }, viewH, rh, 2700, "d"), true);
  assert.equal(S0.s, 1000 - 600 + 52, "below: its top 2 pitches above the view's bottom");
  assert.equal(S0.follow({ top: 500 }, viewH, rh, 3600, "e"), true);
  assert.equal(S0.s, 500 - 52, "above: its top 2 pitches under the scroll's top (a row under the pinned root)");
  // (A follow held by the 0.8 s: due once the hold has passed while it's a second old or less, dropped after.)
  assert.equal(S0.follow({ top: 2000 }, viewH, rh, 3700, "f"), false, "within 0.8 s: held");
  assert.equal(S0.due(4400), "f", "held 0.7 s: due");
  assert.equal(S0.due(4701), null, "held over a second: dropped (layout3 follows only the newest touch of the last second)");
  // (A row's top between 2 and 3 pitches under the scroll's top (one row clear of the pinned root): in view, as layout3's.)
  const s1 = S0.s;
  assert.equal(S0.follow({ top: s1 + 60 }, viewH, rh, 5000, "g"), false, "a row's top 60 px under the scroll's top: in view, no scroll");
  assert.equal(S0.s, s1);
  // (The scroll's spring against layout3's ease, tau 0.16 s: a critically damped spring of SCROLL_SPRING's response.)
  const R = LI.SCROLL_SPRING.response, W = 2 * Math.PI * 1000 / R;
  let most = 0;
  for (let t = 0; t <= 3000; t += 2) most = Math.max(most, Math.abs((1 - (1 + W * t / 1000) * Math.exp(-W * t / 1000)) - (1 - Math.exp(-t / 160))));
  assert(most <= 0.1 && LI.SCROLL_SPRING.damping === 1 && LI.SCROLL_SPRING.epsilon === 0.5, `the scroll's spring within 10% of layout3's ease at every moment (${(100 * most).toFixed(1)}%, response ${R})`);
  // (A ripple whose row isn't placed yet: its nearest placed folder, never the pinned root.)
  main.forgetHistories?.();
  const many = Array.from({ length: 40 }, (_, i) => `src/m${String(i).padStart(2, "0")}.rs`);
  const pic = picOf(1, T0, [proc("c1", "cargo", many.map((p, i) => [p, "read", T0 - 4000 + i]))], many.map((p, i) => file(p, [["c1", "read", 1, T0 - 4000 + i]])));
  const w = await world({ spaces: [SP], pics: [pic], history: 300, size: [1800, 620], shared: { "comet.safety": false } });
  await w.frame(5); await steps(w, 1600);
  const m = w.monitor(), P = m.list.places(), src = [...P.at.keys()].find(k => /(^|\/)src\/?$/.test(k));
  assert(src, `(src/ placed: ${[...P.at.keys()].slice(0, 6).join(", ")})`);
  assert.equal(m.list.placedAbove(`${src.replace(/\/$/, "")}/zz-not-yet.rs`, P), P.at.get(src), "a row not placed yet: its nearest placed folder");
  assert.equal(m.list.placedAbove("/zz/not-yet", P), null, "nothing placed above it but the root: none");
  // (followTo with it, the list scrolled to its end and follow free: the list scrolls to show src/ instead.)
  m.list.scroll.s = m.list.scroll.max; m.list.scroll.resume();
  const before = m.list.scroll.s, sp = P.at.get(src);
  assert(sp.top < before, `(src/ above the view: ${Math.round(sp.top)} < ${Math.round(before)})`);
  m.list.followTo(`${src.replace(/\/$/, "")}/zz-not-yet.rs`, null);
  assert.equal(m.list.scroll.s, Math.max(0, sp.top - 2 * m.list.geo().rowH), "followed to its folder's row, 2 pitches under the scroll's top");
  noErrors(w);
  pass("(FIXF-1, item 2) follow as layout3: a row's top kept within 2 pitches of the scroll's top and of the view's bottom (the least scroll that brings it there), a follow held by the 0.8 s dropped once over a second old, a row not placed yet followed by its nearest placed folder (never the pinned root), the scroll's spring within 10% of layout3's ease (tau 0.16 s)");
}

// ---- 3. (item 4) the rows where the videos draw them; the background even ------------------------------------------------
if (on()) {
  for (const [props, form, top] of [[{}, "comet's own layout", 66], [{ dock: "tokS" }, "a pane", 52]]) {
    main.forgetHistories?.();
    const pic = picOf(1, T0, [proc("c1", "cargo", [["src/a.rs", "read", T0 - 50]])], [file("src/a.rs", [["c1", "read", 1, T0 - 50]])]);
    const w = await world({ spaces: [SP], pics: [pic], history: 300, size: [1800, 1000], shared: { "comet.safety": false, ...(props.dock ? { "comet.panes": { tokS: { pane: "pS", beside: null, point: SP.id } } } : {}) }, props });
    await w.frame(5); await steps(w, 1200);
    const m = w.monitor(), b = m.rowBox(m.list.pinned()), G = m.list.geo(), C = TB.chromeOf(form === "a pane", true, null);
    assert(b, `(${form}: / placed)`);
    assert.equal(G.tree.y, 0, `${form}: the list's first slot at the map area's top`);
    // (The map area under the top bar and the body's margin (topbar.js chromeOf), the box 2 px into its slot.)
    assert.equal(C.top + C.y + b.y, top, `${form}: / 's box ${C.top + C.y + b.y} px from the window's top, the videos' ${top} (real_view3 Geo: tree_top = top_h + 14)`);
    const scroll = w.byId("map-scroll");
    const strips = kidsOf(scroll).filter(n => n.kind === "path" && opv(n, "path")?.kind === "fill");
    assert.equal(strips.length, 0, `${form}: no darker edges over the tree's background (the videos' even background)`);
    noErrors(w);
  }
  pass("(FIXF-1, item 4) the list's first slot at the map area's top, so `/`'s box sits 66 px from the window's top in comet's own layout (52 in a pane) as the videos', not 13 px lower; no darker edges drawing a band across the tree's background");
}
console.log(`fixf1.mjs: ${passed} sections passed`);
