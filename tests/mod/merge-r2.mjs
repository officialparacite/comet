// Round 2's merge (part M5): the joins between the parts T2 (the tree from /, tree.js), L2 (the screen, list.js and
// screen.js), F2 (the flow, flow.js), H2 (history, halves.js), C2 (chips, several spaces, chips.js and join.js) and E8
// (the engine's pictures), each checked where the parts meet, on the real merged mod in the strict stub. Each section
// says which join; each fails on the merge before its join (where behaviour changed) or on a planted bug
// (tests/mod/muts-merge-r2.json). On comet's fixture scene, E8's real pictures of a cargo build
// (tests/fixtures/answers/mac-scene.json: 4 pictures, the last with 1,711 files and 1,788 outside, every touched file exact).
//   node tests/mod/merge-r2.mjs          (MERGE_R2_ONLY=N: one section)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { world, S, op, opv, text, loadMod, modFile, RIFT, riftSpace } from "./harness.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const scene = JSON.parse(readFileSync(join(here, "..", "fixtures", "answers", "mac-scene.json"), "utf8"));
const picAt = i => ({ ...JSON.parse(JSON.stringify(scene[i])), comet: 1, kind: "picture" });
const lastPic = () => picAt(scene.length - 1);
// (F2's pt.mjs livePic: the last picture with its processes running and their last 3 s ten times nearer its moment.)
const livePic = () => {
  const p = lastPic(), near10 = t => t >= p.at - 3000 ? p.at - (p.at - t) / 10 : t;
  for (const pr of p.procs) {
    Object.assign(pr, { running: true, ended: null });
    pr.places = (pr.places ?? []).map(q => [q[0], q[1], near10(q[2])]);
    pr.trail = (pr.trail ?? []).map(q => [q[0], near10(q[1]), ...q.slice(2)]);
  }
  return p;
};
const ONLY = process.env.MERGE_R2_ONLY ? Number(process.env.MERGE_R2_ONLY) : null;
let section = 0, passed = 0;
const on = () => { ++section; return ONLY === null || ONLY === section; };
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}${r.length > 1 ? ` (and ${r.length - 1} more)` : ""}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const call = (w, fn) => { S.call(w.root, "event", fn); return w.frame(); };
const kidsOf = n => (n?.kidsResolved ?? n?.kids ?? []).filter(k => k && typeof k === "object");
const mod = await loadMod();
mod.chips = await import(modFile("chips")); mod.screen = await import(modFile("screen")); mod.list = await import(modFile("list"));
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], map: "tree", whole: false, pin: false, first: true, ...o }); await w.frame(5); return w; };
// (The flow run out: its ripples and the rows they keep back done, frame by frame.)
const settle = async (w, most = 400) => { const m = w.monitor(); for (let k = 0; k < most && m.flow?.moving?.(m.flow.now); k++) await w.frame(16); };

// ---- 1. one name per hook: C2's chips in L2's files strip (stripChips), drawn again with the bar's counts; C2's Row life
// ---- stepper and H2's 🧹 in L2's bottom-left group (rowLifeEl, clearEl); the 🧹 forgets T2's gray rows (clearGray) ----
if (on()) {
  const w = await treeWorld({ size: [1440, 900], history: 300 }), m = w.monitor();
  assert.equal(m.geo.tier, "medium", "(1440 px: medium)");
  const strip = w.byId("list-strip:files"), sk = w.byId("strip-kinds");
  assert(strip && sk && w.ancestors(sk).includes(strip), "C2's chips (stripChips: strip-kinds) in L2's files strip, not L2's stand-in");
  const chip = k => w.byId(`strip-kind:${k}`), counts = m.chipsWas;
  assert(counts && Object.keys(counts).length === 5 && text(chip("write")).includes(mod.chips.compactNum(counts.write)), `the write chip with C2's count (${JSON.stringify(counts)}: ${text(chip("write"))})`);
  // A count that rises: the strip drawn again with it (chipsDrawn), the bar's flash there too.
  const was = counts.read, next = lastPic();
  next.seq = (next.seq ?? 1) + 1; next.at = m.now();
  const extra = Array.from({ length: 3 }, (_, i) => ({ path: `src/m5-${i}.rs`, did: "read", last: next.at - 5, score: 1, who: [[next.procs[0].id, "read", 1, next.at - 5]] }));
  next.files.push(...extra);
  for (const e of extra) next.procs[0].files = [...(next.procs[0].files ?? []), [e.path, 1, e.last]];
  let drawn = 0; const cd = m.chipsDrawn.bind(m); m.chipsDrawn = () => { drawn++; cd(); };
  w.core.push(next);
  await w.frame(); await w.frame(); await w.frame(20);
  assert(drawn >= 1, `the strip asked to be drawn again with the bar (chipsDrawn: ${drawn})`);
  assert(m.chipsWas.read > was, `the read count rose (${was} -> ${m.chipsWas.read})`);
  const inStrip = text(w.byId("strip-kind:read"));
  assert(inStrip.includes(mod.chips.compactNum(m.chipsWas.read)), `the strip drawn again with the new count (${inStrip} for ${m.chipsWas.read})`);
  // The bottom-left group: the hourglass stepper, then the 🧹, in L2's place for it.
  const group = w.byId("list-ctl-left"), ids = kidsOf(group).map(k => S.idOf(k));
  assert.deepEqual(ids, ["rowlife", "tree-clear"], `C2's stepper then H2's 🧹 in L2's bottom-left group (${ids})`);
  assert(!w.byId("comet-nest-none") || !w.ancestors(w.byId("tree-clear")).includes(w.byId("comet-nest-none")), "(not on the free map's control)");
  noErrors(w);
  pass("one name per hook: C2's chips in L2's files strip (stripChips), drawn again when a count rises; C2's Row life stepper and H2's 🧹 in L2's bottom-left group (rowLifeEl, clearEl)");
}

// ---- 2. the 🧹 forgets T2's gray rows (monitor.clearGray: the fold-back memory); `/`, the space and live rows stay ------
if (on()) {
  const w = await treeWorld({ history: 300 }), m = w.monitor();
  // Every row's life run out: fold back keeps the first levels gray (T2's memory).
  const later = lastPic(); later.seq = (later.seq ?? 1) + 1; later.at = m.pic.at + 60_000;
  for (const pr of later.procs) Object.assign(pr, { running: false, ended: pr.ended ?? later.at - 50_000 });
  w.core.push(later);
  await w.frame(100); await w.frame(); await settle(w);
  const gray0 = m.L.rows.filter(r => r.gray);
  assert(gray0.length > 0, `(gray rows kept by fold back: ${gray0.length})`);
  assert.equal(typeof m.clearGray, "function", "the monitor has T2's clearGray for H2's 🧹");
  await w.click("tree-clear");
  await w.frame(); await settle(w);
  const gray1 = m.L.rows.filter(r => r.gray), root = m.L.root, spaceRows = m.L.spaces.map(s => s.row).filter(Boolean);
  assert.equal(gray1.length, 0, `no gray rows after the 🧹 (${gray1.map(r => r.key).slice(0, 4)})`);
  assert(root && m.L.row.get(root.key) && spaceRows.length && spaceRows.every(r => m.L.row.get(r.key)), "`/` and the space's row stay");
  noErrors(w);
  pass("the 🧹 clears T2's gray rows (monitor.clearGray: the fold-back memory forgotten, the next layout shows none); `/` and the space's row stay");
}

// ---- 3. F2's flow on L2's screen: every cable into the input of `/` (monitor.rowBox(L.root.key)), the flow placed by
// ---- L2's geometry; rows not shown yet (flow.waits) left out of the list and placed as they show; ripples on the drawn
// ---- guides (rowBox's guide); follow handing the newest ripple's row to L2's followTo -------------------------------
if (on()) {
  const w = await treeWorld({ pics: [livePic()] }), m = w.monitor();
  const follows = [], f0 = m.list.followTo.bind(m.list);
  m.list.followTo = (k, cx) => { follows.push([k, Boolean(cx?.timer)]); return f0(k, cx); };
  await w.frame();
  const F = m.flow, G = m.flowG(), root = m.L.root, rb = m.rowBox(root.key);
  assert(G && !G.stand && G.geo === m.geo && rb, "the flow placed by L2's geometry (monitor.geo, monitor.rowBox), not the stand-in");
  assert(F.cables.length > 0 && F.cables.every(c => Math.abs(c.J.x - (rb.x - mod.flow.JOIN_IN)) < 0.5 && Math.abs(c.J.y - (rb.y + rb.h / 2)) < 0.5),
    `every cable joins just before the input of / (L.root's rowBox): ${F.cables.length}`);
  // Rows on a ripple's way, new in this layout: left out of L2's list until the ripple reaches their parents.
  const hid = [...m.list.hidden().set];
  assert(hid.length > 0, `(rows waiting for their ripples: ${hid.length})`);
  const P0 = m.list.places();
  assert(hid.every(k => !P0.at.has(k) && m.rowBox(k) === null && !w.byId(`row:${k}`) && F.waits(k)), "a row not shown yet (flow.waits) isn't placed, boxed or drawn");
  const before = new Map([...P0.at].map(([k, p]) => [k, p.top]));
  await settle(w);
  const P1 = m.list.places();
  const still = hid.filter(k => m.L.row.has(k));
  assert(!m.list.hidden().set.size && still.length > 0 && still.every(k => P1.at.has(k)), `once their ripples passed, every row placed (${still.length} of ${hid.length} still rows)`);
  const moved = [...before].filter(([k, t]) => P1.at.has(k) && Math.abs(P1.at.get(k).top - t) > 0.5).map(([k]) => k), drawnMoved = moved.filter(k => w.byId(`row:${k}`));
  assert(moved.length > 0 && drawnMoved.length > 0 && drawnMoved.every(k => w.byId(`row:${k}`).ops.some(o => o[0] === "spring" && o[1] === "top")),
    `the rows below made room on their top springs (${moved.length} moved, ${drawnMoved.length} drawn)`);
  // The guides: a ripple's dot runs down the x its folder's children's guide line is drawn at.
  const kid = m.L.rows.find(r => r.parent != null && r.parent !== root.key && m.rowBox(r.key) && m.rowBox(r.parent) && w.byId(`row:${r.key}`) && kidsOf(w.byId(`row:${r.key}`)).length > 2);
  assert(kid, "(a drawn row with its guide, under a drawn folder)");
  const el = w.byId(`row:${kid.key}`), g = kidsOf(el)[0], drawnX = m.rowBox(kid.key).x + opv(g, "left") + opv(g, "w") / 2;
  assert(Math.abs(mod.flow.guideOf(m.rowBox(kid.parent), m.geo) - drawnX) < 0.6, `the ripple's way on the drawn guide (${mod.flow.guideOf(m.rowBox(kid.parent), m.geo)} vs ${drawnX})`);
  // Follow: F2's newest ripple's row to L2's own followTo, with the frame's cx.
  assert(follows.length > 0 && follows.every(([k, t]) => t && m.L.row.has(k)), `follow: the newest ripple's rows to L2's followTo (${follows.length})`);
  // The beams from L2's slots, in the lines layer over the map area (its origin the map's).
  assert(w.byId("flow-beam-in") && w.byId("flow-beam-out") && m.linesAt().ox === 0 && m.linesAt().oy === 0, "both beams, from L2's slots, in the lines layer at the map area's origin");
  noErrors(w);
  pass("F2's flow on L2's screen: every cable into / (L.root's rowBox), placed by L2's geometry; rows not shown yet left out of the list and placed as their ripples pass (the rows below on their springs); ripples on the drawn guides; follow to L2's followTo; the beams from L2's slots");
}

// ---- 4. H2's moment column on L2's screen: out from the files Inspector's left edge (its column, or its strip below
// ---- wide), under it, as wide as its rows need within at least 220 and at most half the tree's width (the lead's rule) --
const GIT = "37301@1796731734002/kiro/bash/git";
if (on()) {
  for (const [W, tier] of [[2200, "wide"], [1440, "medium"]]) {
    mod.main.forgetHistories();
    const w = await world({ pics: [picAt(1)], map: "tree", whole: false, pin: false, history: 300, size: [W, 1100], first: true });
    await w.frame(5);
    const m = w.monitor();
    assert.equal(m.geo.tier, tier, `(${W} px: ${tier})`);
    if (tier !== "wide") { await w.hover("list-strip:procs", true).catch(() => {}); }
    const hist = w.ids(x => x.startsWith("insp-hist:"));
    if (tier !== "wide" && !hist.length) { await w.click("list-strip:procs"); await w.frame(5); }
    assert(w.byId(`insp-hist:${GIT}`), `(git's history row drawn, ${tier})`);
    await w.hover(`insp-hist:${GIT}`);
    await w.frame(mod.point.POINT_DWELL_MS + 20);
    assert(m.moment?.open, `(${tier}: git's moment out)`);
    const at = w.byId("comet-moment-at"), col = w.byId("comet-moment"), S2 = m.geo.files, edge = S2.column ? S2.box : S2.open ? S2.overlay : S2.strip;
    assert(at && col && w.ancestors(col).includes(at), `${tier}: the moment column held at the files Inspector's edge`);
    assert(Math.abs(opv(at, "left") - edge.x) < 0.5, `${tier}: at its left edge (${opv(at, "left")} vs ${edge.x})`);
    const kids = kidsOf(w.byId("comet-over")).map(k => S.idOf(k));
    assert(kids.indexOf("comet-moment-at") >= 0 && kids.indexOf("comet-moment-at") < kids.indexOf("comet-files"), `${tier}: under the files Inspector (drawn before it: ${kids})`);
    const cw = opv(col, "w");
    assert(cw >= mod.halves.MOMENT_LEAST - 0.5 && cw <= Math.max(mod.halves.MOMENT_LEAST, m.geo.tree.w / 2) + 0.5 && Math.abs(opv(col, "left") + cw + 8 * mod.look.U) < 0.5,
      `${tier}: slid out toward the tree, ${Math.round(cw)} px wide (at least ${mod.halves.MOMENT_LEAST}, at most half the tree's ${Math.round(m.geo.tree.w)})`);
    noErrors(w);
  }
  pass("H2's moment column on L2's screen: held at the files Inspector's left edge under it (its column when wide, its strip below), sliding out toward the tree, its width within the lead's bounds");
}

console.log(`merge-r2.mjs: ${passed} sections passed`);
