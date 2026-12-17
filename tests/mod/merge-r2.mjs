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
import { world, S, op, opv, text, loadMod, modFile, RIFT, riftSpace, herdrDrawsAll } from "./harness.mjs";
// ((POLISH-2Cg, REV-POLISH-2Ce's issue 2) Its checks put a copy off screen: every world here draws only what Herdr draws
// (stub.mjs drawnNow), so none renders a copy Herdr isn't drawing.)
herdrDrawsAll();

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
const treeWorld = async (o = {}) => { const w = await world({ pics: [lastPic()], ...o }); await w.frame(5); return w; };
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
  assert(counts && Object.keys(counts).length === 5 && text(chip("write")).includes(mod.chips.stripNum(counts.write)), `the write chip with C2's count (${JSON.stringify(counts)}: ${text(chip("write"))})`);
  // A count that rises: the strip drawn again with it (chipsDrawn), the bar's flash there too.
  const was = counts.read, next = lastPic();
  next.seq = (next.seq ?? 1) + 1; next.at = m.now();
  const extra = Array.from({ length: 3 }, (_, i) => ({ path: `src/m5-${i}.rs`, did: "read", last: next.at - 5, score: 1, who: [[next.procs[0].id, "read", 1, next.at - 5]] }));
  next.files.push(...extra);
  for (const e of extra) next.procs[0].files = [...(next.procs[0].files ?? []), [e.path, 1, e.last]];
  let drawn = 0; const cd = m.chipsDrawn.bind(m); m.chipsDrawn = () => { drawn++; cd(); };
  w.core.push(next);
  await w.frame(); await w.frame(); await w.frame(20);
  // ((MOD-2C4e) The chips count the new reads as their rows light (the review of MOD-2C4d's issue 4).)
  await w.lights();
  assert(drawn >= 1, `the strip asked to be drawn again with the bar (chipsDrawn: ${drawn})`);
  // ((SPEED-2b) The chips count live files now (checklist 108): what ran out of its row life meanwhile leaves them, so the
  // rise is the new reads' against the same picture at the same moment without them.)
  const { liveKindCounts: live } = await import(modFile("tabs")), life = m.L.rowlife * 1000, paths = new Set(extra.map(x => x.path));
  const withThem = live(m.pic, m.L.now, life).read, without = live({ ...m.pic, files: m.pic.files.filter(e => !paths.has(e.path)) }, m.L.now, life).read;
  assert(m.chipsWas.read === withThem && withThem === without + 3, `the read count rose with the three new reads (${was} -> ${m.chipsWas.read}; ${without} without them)`);
  const inStrip = text(w.byId("strip-kind:read"));
  // ((M7) P1's chips write a count as the videos do (chips.js stripNum: whole with its separators under 10,000).)
  assert(inStrip.includes(mod.chips.stripNum(m.chipsWas.read)), `the strip drawn again with the new count (${inStrip} for ${m.chipsWas.read})`);
  // The bottom-left group: the hourglass stepper, then the 🧹, in L2's place for it.
  const group = w.byId("list-ctl-left"), ids = kidsOf(group).map(k => S.idOf(k));
  assert.deepEqual(ids, ["rowlife", "tree-clear"], `C2's stepper then H2's 🧹 in L2's bottom-left group (${ids})`);
  assert(!w.byId("comet-nest-none") || !w.ancestors(w.byId("tree-clear")).includes(w.byId("comet-nest-none")), "(not on the free map's control)");
  noErrors(w);
  pass("one name per hook: C2's chips in L2's files strip (stripChips), drawn again when a count rises; C2's Row life stepper and H2's 🧹 in L2's bottom-left group (rowLifeEl, clearEl)");
}

// ---- 2. the 🧹 forgets T2's gray rows (monitor.clearGray: the fold-back memory); `/`, the space and live rows stay ------
if (on()) {
  // (A file at the space's first level touched just now: fold back keeps it gray once its life ran out.)
  const p0 = lastPic(), by = p0.procs.find(p => p.running) ?? p0.procs[0];
  p0.files.push({ path: "M5.md", did: "write", last: p0.at - 5, score: 1, who: [[by.id, "write", 1, p0.at - 5]] });
  by.files = [...(by.files ?? []), ["M5.md", 1, p0.at - 5]];
  const w = await treeWorld({ history: 300, pics: [p0] }), m = w.monitor();
  // Every row's life run out: fold back keeps the first levels gray (T2's memory).
  const later = JSON.parse(JSON.stringify(p0)); later.seq = (later.seq ?? 1) + 1; later.at = m.pic.at + 60_000;
  for (const pr of later.procs) Object.assign(pr, { running: false, ended: pr.ended ?? later.at - 50_000 });
  w.core.push(later);
  await w.frame(100); await w.frame(); await settle(w);
  const gray0 = m.L.rows.filter(r => r.gray);
  assert(gray0.length > 0, `(gray rows kept by fold back: ${gray0.length})`);
  // (H2's files Inspector with T2's fold back: a gray file row's file (M5.md, kept gray at the space's first level) is
  // history, below the line, never above it.)
  const grayFiles = new Set(gray0.filter(r => r.kind === "file").map(r => r.key));
  assert(grayFiles.has("M5.md") && !m.F.rows.some(f => grayFiles.has(f.path)) && (m.F.hist ?? []).some(h => h.path === "M5.md"), `a gray file row's file below the files Inspector's line, never above it (${[...grayFiles]})`);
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
  assert(m.L.rows.every(r => !P0.at.has(r.key) || r.parent == null || P0.at.has(r.parent)), "a row is never placed without its folder (a shown row's folders shown)");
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
    const w = await world({ pics: [picAt(1)], history: 300, size: [W, 1100] });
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
    // ((R2F-a) The lead's 220 px in L2's own px (halves.js MOMENT_LEAST_PX; MOMENT_LEAST is 220 U, 275 of them).)
    const least = mod.halves.MOMENT_LEAST_PX;
    // ((R2F-a) From a strip its gap is MOMENT_GAP_STRIP, over the second pillar's line.)
    const gap = S2.column || S2.open ? mod.halves.MOMENT_GAP : mod.halves.MOMENT_GAP_STRIP;
    assert(cw >= least - 0.5 && cw <= Math.max(least, m.geo.tree.w / 2) + 0.5 && Math.abs(opv(col, "left") + cw + gap) < 0.5,
      `${tier}: slid out toward the tree, ${Math.round(cw)} px wide (at least ${least}, at most half the tree's ${Math.round(m.geo.tree.w)})`);
    noErrors(w);
  }
  pass("H2's moment column on L2's screen: held at the files Inspector's left edge under it (its column when wide, its strip below), sliding out toward the tree, its width within the lead's bounds");
}

// ---- 5. H2's history with C2's several spaces: the background tabs polled for it only while History is on; the shown
// ---- space's history from its own picture (never an added space's processes); the spaces shown (spacesShown) are the
// ---- 🧹's; the shown picture given to onPicture once (C2's joinPic) ------------------------------------------------
const BETA = { id: "sp2", index: 2, name: "beta", named: true, folder: "/Users/owner/work/beta", machine: null, branch: null, active: false, status: null, tabs: [{ id: "tc1", index: 1, name: "1", active: true }] };
const picB = (seq, at, running = false) => ({ comet: 1, kind: "picture", seq, at, space: { id: "sp2", name: "beta", folder: BETA.folder, home: "/Users/owner", tmp: "/private/var/folders/00/owner/T", always: false, open: true },
  files: [{ path: "src/err.rs", did: "write", last: at - 20, score: 1, who: [["9101@77", "write", 1, at - 20]] }], outside: [],
  procs: [{ id: "9101@77", pid: 9101, name: "make", argv: ["make"], running, started: at - 900, ended: running ? null : at - 10, terminal: "t9", parent: null, files: [["src/err.rs", 1, at - 20]], places: [["src/err.rs", "write", at - 20]], trail: [] }],
  alerts: [], unseen: 0, missed: 0, hidden_reads: 0 });
if (on()) {
  // ((SPEED-2b) 2,100 px: the chips count live files (four digits since checklist 108), and at 1,800 px the top bar's
  // room (vr5 item 5: crowded) then puts the second space's tab into the tabs' "+N more"; the checks are the tab's own.)
  const mk = async history => { mod.main.forgetHistories(); const w = await world({ spaces: [riftSpace(), BETA], pics: [lastPic()], claim: true, size: [2100, 1100], opened: [RIFT, "sp2"], history }); await w.frame(5); return w; };
  // History off: nothing takes the background tabs' pictures, so beta isn't asked for until it's added.
  const off = await mk("off");
  off.core.bySpace = { sp2: [picB(1, off.monitor().now())] };
  await off.frame(60); await off.frame(60);
  assert(!off.core.calls.some(c => c[0] === "next" && c.includes("sp2")) && !off.monitor().bg?.has("sp2"), "History off: beta's tab not polled (nothing takes its pictures)");
  noErrors(off);
  // History on: every tab polled for its history, beta's pictures in beta's own history only. (The fake engine answers
  // beta's own pictures once they're given: History turned on after.)
  const w = await mk("off"), m = w.monitor();
  w.core.bySpace = { sp2: [picB(1, m.now())] };
  w.h.shared.set("comet.history", 300);
  await call(w, cx => m.refresh({ top: true }, cx));
  for (let i = 0; i < 6 && !m.histView().procs(["sp2"]).length; i++) await w.frame(60);
  assert(m.bg?.has("sp2") && m.histView().procs(["sp2"]).some(h => h.id === "9101@77"), "History on: beta polled, its ended make in beta's history");
  // Beta added: the view's picture merged, the shown space's history from its own picture alone.
  await w.click("top-tab-join:sp2");
  w.core.pushTo("sp2", picB(2, m.now()));
  for (let i = 0; i < 8 && m.pic?.space?.joined?.[0]?.seq !== 2; i++) await w.frame(60);
  assert(m.pic.spaces?.length === 2 && m.pic.procs.some(p => p.id === "9101@77"), "(beta's processes in the view)");
  const next = lastPic(); next.seq = m.pic.seq + 1; next.at = m.now() + 1000;
  w.core.push(next);
  for (let i = 0; i < 8 && m.rawPic?.seq !== next.seq; i++) await w.frame(60);
  assert(!m.histView().procs([RIFT]).some(h => h.id === "9101@77"), "the shown space's history never holds an added space's process (it takes its own picture)");
  assert.deepEqual(m.spacesShown, [RIFT, "sp2"], "the spaces this view shows (C2's joinPic sets spacesShown for H2)");
  // (The lead's ruling for an added space's own paths, its history's: from its own folder, as the tree places it.)
  const bv = m.pathView("src/err.rs", "sp2"), PLb = m.L.places;
  assert.equal(bv, PLb.show(`${BETA.folder}/src/err.rs`), `beta's src/err.rs placed from beta's folder (${bv})`);
  await call(w, cx => m.refresh({ insp: true }, cx));
  const listed = new Set(m.D.hist?.map(h => h.id) ?? []);
  assert(listed.has("9101@77") && (m.D.hist ?? []).filter(h => h.id === "9101@77").length === 1, "beta's make listed once in the view's history");
  await w.click("tree-clear");
  await w.frame();
  assert(!m.histView().procs([RIFT, "sp2"]).length, "the 🧹 clears both spaces the view shows");
  noErrors(w);
  pass("H2's history with C2's several spaces: background tabs polled only while History is on; the shown space's history from its own picture, an added space's processes in its own once; spacesShown set for H2; the 🧹 clears both spaces shown");
}

// ---- 6. every comet-core ls (a folder opened by hand) carries --space with the row's own space: the shown one's for its
// ---- rows and the rows outside every space, an added space's for its rows (E8 lists a folder in a protected one only
// ---- for a space whose folder is inside it) ---------------------------------------------------------------------------
if (on()) {
  // ((SPEED-2b) 2,100 px: the chips count live files (four digits since checklist 108), and at 1,800 px the top bar's
  // room (vr5 item 5: crowded) then puts the second space's tab into the tabs' "+N more"; the checks are the tab's own.)
  const w = await world({ spaces: [riftSpace(), BETA], pics: [lastPic()], claim: true, size: [2100, 1100], opened: [RIFT, "sp2"] });
  await w.frame(5);
  const m = w.monitor();
  await settle(w);
  const dirs = m.L.rows.filter(r => r.kind === "dir" && typeof r.real === "string" && !r.pinned && !r.busy).slice(0, 6);
  assert(dirs.length >= 2, `(folder rows to open: ${dirs.length})`);
  // (A live folder is open: its first click shuts it, the second opens it by hand, which lists it.)
  for (const r of dirs) {
    if (m.L.row.get(r.key)?.open) await call(w, cx => m.toggleRow(m.L.row.get(r.key), cx));
    const now = m.L.row.get(r.key);
    if (now && !now.open) await call(w, cx => m.toggleRow(now, cx));
  }
  await w.frame(20);
  const ls = w.core.calls.filter(c => c[0] === "ls");
  assert(ls.length >= dirs.length && ls.every(c => c[2] === "--space" && typeof c[3] === "string"), `every ls with --space (${JSON.stringify(ls.slice(0, 3))})`);
  const rift = riftSpace().folder;
  for (const c of ls) {
    const inRift = c[1] === rift || c[1].startsWith(`${rift}/`), inBeta = c[1] === BETA.folder || c[1].startsWith(`${BETA.folder}/`);
    assert.equal(c[3], inBeta ? "sp2" : RIFT, `${c[1]}: with ${inBeta ? "beta's" : inRift ? "rift's own" : "the shown space's"} id`);
  }
  noErrors(w);
  pass("every comet-core ls of a folder opened by hand carries --space with the row's own space (the shown one's, or an added space's for its rows)");
}

// ---- 7. a picked comet's files in the process Inspector coloured by its rows' colours (T2's rows carry the process id
// ---- as `by` and the colour as `color`; words.js inspectProc takes the colour: FXJ44, a process id never a colour) ------
if (on()) {
  const w = await treeWorld({ pics: [livePic()] }), m = w.monitor();
  await settle(w);
  const pr = m.pic.procs.find(p => p.running && (p.files?.length ?? 0) > 2 && m.L.circles.some(c => c.id === p.id)) ?? m.pic.procs.find(p => (p.files?.length ?? 0) > 2);
  assert(pr, "(a comet with files)");
  await w.click(`insp-proc:${pr.id}`);
  await w.frame(5);
  const D = m.D;
  assert(D?.kind === "proc" && D.id === pr.id && D.files.length > 0, `(its Inspector: ${D?.kind})`);
  const hex = c => typeof c === "string" && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c);
  assert(D.files.every(f => hex(f.color)), `every file's colour a colour, never a process id (${D.files.slice(0, 3).map(f => f.color)})`);
  const lit = D.files.filter(f => { const r = m.L.where?.(f.path); return r && String(r.id).startsWith("row:") && r.color && !r.sens; });
  assert(lit.length > 0 && lit.every(f => f.color === m.L.where(f.path).color), "each file in its tree row's colour (the process that touched it last)");
  noErrors(w);
  pass("a picked comet's files coloured by their tree rows' colours (T2's rows: by is the process id, color its hue): never a process id as a colour (FXJ44)");
}

// ---- 8. T2's model drawn by L2's list: a row element by key for each placed row, `/` pinned (L.root), folder names with
// ---- their "/", a gray folder's +N; a busy row's hover list (its newest rows in a pocket) and its click (M6: T2's
// ---- in-place opening, openBusy / closeBusy, is gone) ---------------------------------------------------------------------
const clickAt = async (w, p) => {
  const c = w.byId("map-scroll"), ev = { button: "left", click_count: 1, modifiers: {}, local_position: { ...p }, position: { x: 100 + p.x, y: 100 + p.y } };
  w.fire(c, "on_mouse_down:left", ev); w.fire(c, "on_click", { click_count: 1, modifiers: {} });
  return w.frame();
};
if (on()) {
  const w = await treeWorld({ pics: [livePic()], size: [1800, 1400] }), m = w.monitor();
  await settle(w);
  const L = m.L, P = m.list.places(), root = L.root;
  assert(root?.pinned && m.list.pinned() === root.key && w.ancestors(w.byId(`row:${root.key}`)).includes(w.byId("list-root")), "T2's root (L.root) is L2's pinned `/`");
  const placed = L.rows.filter(r => P.at.has(r.key) && m.rowBox(r.key) && r.key !== root.key);
  assert(placed.length > 10 && placed.every(r => w.byId(`row:${r.key}`)), `each placed row drawn by its key (${placed.length})`);
  const dir = placed.find(r => r.kind === "dir" && !r.busy && !r.chain && r.depth > 0 && w.byId(`row:${r.key}`));
  assert(dir && text(w.byId(`row:${dir.key}`)).includes("/"), `a folder's name with its "/" (${dir && text(w.byId(`row:${dir.key}`))})`);
  // A busy folder (more than 40 live rows inside): one row with its count; the pointer on it opens its newest rows in a
  // pocket, off it they close; a click keeps it open until a second click.
  const busy = placed.find(r => r.busy && m.rowBox(r.key));
  assert(busy && busy.busy.count > 40, `(a busy row: ${busy?.key} ${busy?.busy?.count})`);
  const b = m.rowBox(busy.key);
  await w.pointAt({ x: b.x + 30, y: b.y + b.h / 2 });
  await w.frame(5);
  // ((R2F-b) re-aimed to the lead's answer (m5-report.md question 2): the list opens in L2's pocket with the busy row
  // still folded, its count kept; r2fb.mjs 0 checks the entries themselves. (M6) T2's in-place opening is gone.)
  const open = () => m.list.busyOpen === busy.key && m.L.row.get(busy.key)?.busy?.count === busy.busy.count;
  assert(open(), "the pointer on it: its list open, the row still folded with its count (T2 not asked to open it)");
  await w.pointAt({ x: b.x + 44, y: b.y + b.h / 2 });
  assert(open(), "the pointer moving on its row: still open, no flicker");
  { const ib = m.list.entryBox(2), hb = m.rowBox(busy.key);
    assert(ib, "(an entry in its pocket)");
    await w.pointAt({ x: ib.x + 30, y: ib.y + ib.h / 2 });
    assert(open(), "into its list: still open");
    await w.pointAt({ x: hb.x + 30, y: hb.y + hb.h / 2 });
    assert(open(), "into its list and back onto its row: still open"); }
  const P2 = m.list.places(), n = m.list.pocketList().length, shownN = Array.from({ length: n }, (_, i) => m.list.entryBox(i)).filter(Boolean).length;
  assert(P2.pocket?.key === busy.key && n > 12 && shownN > 0 && shownN <= 12, `its entries in L2's pocket, at most 12 shown (${n}, ${shownN} shown)`);
  await w.leaveCanvas();
  await w.pointAt({ x: m.geo.tree.x + 5, y: m.geo.tree.y + m.geo.tree.h - 5 });
  await w.frame(5);
  assert(m.list.busyOpen !== busy.key && !m.list.places().pocket, "off it: its list closed");
  const b2 = m.rowBox(busy.key);
  await clickAt(w, { x: b2.x + 30, y: b2.y + b2.h / 2 });
  await w.pointAt({ x: m.geo.tree.x + 5, y: m.geo.tree.y + m.geo.tree.h - 5 });
  await w.frame(5);
  assert(open() && m.list.busyKept, "a click keeps it open, the pointer gone");
  const b3 = m.rowBox(busy.key);
  await clickAt(w, { x: b3.x + 30, y: b3.y + b3.h / 2 });
  assert(m.list.busyOpen !== busy.key, "a second click closes it");
  noErrors(w);
  pass("T2's model drawn by L2's list: L.root pinned, a row element by key, folders with their \"/\"; a busy row's newest files in a pocket on hover (the row still folded with its count), a click keeps it until a second");
}

// ---- 9. a gray folder's +N (T2's r.folded: the touched files it folds) drawn by L2's list; H2's hover unfolds through
// ---- T2's tree (the history process's files named in the visible set's held rows, laid out on the whole path) -----------
if (on()) {
  mod.main.forgetHistories();
  const w = await world({ pics: [picAt(1)], history: 300, size: [2200, 1200] });
  await w.frame(5);
  const m = w.monitor();
  // ((FINAL, FIXF-2's item 18) The +N pill stays for a live folder closed by hand (T2: closed, its count r.folded).)
  const plusOf = r => text(w.byId(`row:${r.key}`)).replace(/,/g, "").includes(`+${r.folded}`);
  const live = m.L.rows.find(r => r.kind === "dir" && !r.gray && !r.busy && !r.pinned && !r.space && r.depth > 0 && m.rowBox(r.key) && w.byId(`row:${r.key}`));
  assert(live, "(a live folder on screen)");
  await call(w, cx => m.toggleRow(m.L.row.get(live.key), cx)); await w.frame(20);
  const shut = m.L.row.get(live.key);
  assert(shut?.closed && !shut.gray && shut.folded > 0 && plusOf(shut), `a live folder closed by hand: its +N drawn (${live.key}: ${shut?.closed} +${shut?.folded})`);
  await call(w, cx => m.toggleRow(m.L.row.get(live.key), cx)); await w.frame(20);
  const later = { ...picAt(1), seq: 70, at: m.pic.at + 60_000 };
  w.core.push(later);
  await w.frame(100); await w.frame(); await settle(w);
  const gray = m.L.rows.filter(r => r.gray && r.folded > 0 && m.rowBox(r.key) && w.byId(`row:${r.key}`));
  // ((MD, round 2: own files are tree rows) ~'s +N counts its own files too now (1,231): written as num() writes it.)
  // ((FINAL, FIXF-2's item 18) re-aimed: a gray row in the list draws its name alone, as the videos do then (video 35 at
  // 25 s; real_view3.py draws no +N); its count stays in T2's model (r.folded, counted by r2fc, merge-r2b and p2).)
  assert(gray.length > 0 && gray.every(r => !plusOf(r) && text(w.byId(`row:${r.key}`)).trim().length > 0), `a gray folder: its name, no +N (${gray.filter(plusOf).map(r => `${r.key} +${r.folded}`).slice(0, 3)} of ${gray.length})`);
  // H2: a history process under the pointer: its files' rows on T2's tree while it's there, folded back as it leaves.
  // (git: its files are the space's own .git files, never a program's own files, which are no rows.)
  const h = m.D.hist?.find(x => x.id === GIT);
  assert(h && (m.histView().proc(h.id, [m.space.id])?.files?.length ?? 0) > 0, "(git's history row, with files)");
  const files = m.histView().proc(h.id, [m.space.id]).files.map(f => f.path ?? f[0]).filter(p => typeof p === "string");
  const rowsFor = () => files.filter(p => m.L.rowOf.has(p) && m.L.row.get(m.L.rowOf.get(p))?.kind === "file").length;
  const n0 = rowsFor();
  await w.hover(`insp-hist:${h.id}`);
  await w.frame(mod.point.POINT_DWELL_MS + 20); await w.frame(20);
  const n1 = rowsFor();
  assert(n1 > n0, `hovered: its files unfold on T2's tree (${n0} -> ${n1} of ${files.length} file rows)`);
  await w.hover(`insp-hist:${h.id}`, false);
  await w.frame(mod.point.POINT_DWELL_MS + 400); await w.frame(20);
  assert(rowsFor() <= n0, `left: folded back (${rowsFor()})`);
  noErrors(w);
  pass("a live folder closed by hand with its +N, a gray folder's name alone (no +N) in L2's list; H2's hover unfolds a history process's files on T2's tree (the held set laid out) and folds them back as it leaves");
}

// ---- 10. the lead's answer to C2's question across copies: a space added to another copy's view (shared comet.joined)
// ---- stays recorded when the layout's mark moves off it --------------------------------------------------------------
if (on()) {
  // ((SPEED-2b) 2,100 px: the chips count live files (four digits since checklist 108), and at 1,800 px the top bar's
  // room (vr5 item 5: crowded) then puts the second space's tab into the tabs' "+N more"; the checks are the tab's own.)
  const w = await world({ spaces: [riftSpace(), BETA], pics: [lastPic()], claim: true, size: [2100, 1100], opened: [RIFT, "sp2"], shared: { "comet.mark": { space: "sp2", at: 1 } } });
  await w.frame(5);
  const m = w.monitor();
  w.h.shared.set("comet.joined", { "pane:tok9": ["sp2"] });
  assert(m.addedAnywhere("sp2") && !m.addedAnywhere(RIFT), "a space another copy added counts (comet.joined)");
  const closes0 = w.core.calls.filter(c => c[0] === "close" && c.includes("sp2")).length;
  await call(w, cx => m.nav.markSpace(RIFT, "rift", cx));
  for (let i = 0; i < 6 && w.h.shared.get("comet.mark")?.space !== RIFT; i++) await w.frame(60);
  assert.equal(w.h.shared.get("comet.mark")?.space, RIFT, "(the mark moved to rift)");
  assert.equal(w.core.calls.filter(c => c[0] === "close" && c.includes("sp2")).length, closes0, "beta not closed: it's added to a view");
  // Nobody's: the mark moving off it closes it, as before.
  w.h.shared.set("comet.joined", {});
  await call(w, cx => m.nav.markSpace("sp2", "beta", cx));
  for (let i = 0; i < 6 && w.h.shared.get("comet.mark")?.space !== "sp2"; i++) await w.frame(60);
  await call(w, cx => m.nav.markSpace(RIFT, "rift", cx));
  for (let i = 0; i < 6 && w.h.shared.get("comet.mark")?.space !== RIFT; i++) await w.frame(60);
  assert(w.core.calls.filter(c => c[0] === "close" && c.includes("sp2")).length > closes0, "added nowhere: closed as the mark leaves it (FTop's rule)");
  noErrors(w);
  pass("the lead's answer to C2: a space added to any copy's view (shared comet.joined) stays recorded when the layout's mark moves off it; added nowhere, it's closed as before");
}

// ---- 11. E8's real pictures through the merged mod, in order (take(): the tree, the flow, both Inspectors, the strips):
// ---- nothing throws; every live touched file has its own row or sits in a busy fold counting it; ~/… and $TMPDIR/…
// ---- entries at their real places under / (space.home, space.tmp); the space's row joins while a live path reaches it --
if (on()) {
  const w = await world({ pics: [picAt(0)], size: [1800, 1100], history: 300 });
  await w.frame(5);
  const m = w.monitor(), life = (m.L?.rowlife ?? 10) * 1000;
  const lastOf = e => { let t = Number.isFinite(e.last) ? e.last : null; for (const x of e.who ?? []) if (Number.isFinite(x?.[3]) && !(t >= x[3])) t = x[3]; return t; };
  const ancestors = r => { const out = []; for (let p = r?.parent; p != null; p = m.L.row.get(p)?.parent) out.push(p); return out; };
  const seen = [];
  for (let i = 0; i < scene.length; i++) {
    if (i > 0) { const p = picAt(i); w.core.push(p); for (let k = 0; k < 8 && m.pic?.seq !== p.seq; k++) await w.frame(60); }
    await w.frame(5);
    noErrors(w);
    const pic = m.pic, L = m.L, now = m.now(), sp = pic.space;
    assert.equal(pic.seq, scene[i].seq, `(picture ${i + 1} taken)`);
    assert(typeof sp.home === "string" && typeof sp.tmp === "string", "(E8's space.home and space.tmp)");
    const vis = m.filters.visible(pic, now, L.tries), own = vis?.folded instanceof Set ? vis.folded : new Set();
    let rows = 0, folded = 0, outsideOk = 0;
    const perBusy = new Map();
    for (const [list, out] of [[pic.files, false], [pic.outside, true]]) for (const e of list ?? []) {
      if (!e || typeof e.path !== "string" || e.folder || !(e.did || e.who?.length)) continue;
      const t = lastOf(e);
      if (t === null || now - t >= life || (own.has(e.path) && !e.sensitive)) continue;
      const k = L.rowOf.get(e.path), r = k === undefined ? null : L.row.get(k);
      assert(r, `picture ${i + 1}: live ${e.path} has its row or a busy fold (rowOf)`);
      if (r.busy) { folded++; perBusy.set(r.key, (perBusy.get(r.key) ?? 0) + 1); continue; }
      rows++;
      if (out && /^(~|\$TMPDIR)\//.test(e.path) && r.kind === "file") {
        const real = e.path.startsWith("~/") ? `${sp.home}/${e.path.slice(2)}` : `${sp.tmp}/${e.path.slice(8)}`;
        assert(r.real === real && ancestors(r).includes(L.root.key), `picture ${i + 1}: ${e.path} at its real place under / (${r.real})`);
        outsideOk++;
      }
    }
    for (const [k, n] of perBusy) assert(L.row.get(k).busy.count >= n, `picture ${i + 1}: the busy fold ${k} counts its ${n} live files (${L.row.get(k).busy.count})`);
    // The space's row: joined (under /) while a live path is inside its folder, else standing alone.
    const S0 = L.spaces.find(s => s.id === sp.id), srow = S0?.row, inside = [...(pic.files ?? [])].some(e => !e.folder && (e.did || e.who?.length) && lastOf(e) !== null && now - lastOf(e) < life);
    assert(srow && Boolean(S0.joined) === inside && (inside ? ancestors(srow).includes(L.root.key) : srow.parent == null), `picture ${i + 1}: the space's row ${inside ? "joined under /" : "standing alone"}`);
    assert.equal(L.rows.filter(r => r.space).length, L.spaces.length, `picture ${i + 1}: each space's row once`);
    seen.push(`${i + 1}: ${rows} file rows, ${folded} in ${perBusy.size} busy folds, ${outsideOk} outside at their places, the space ${inside ? "joined" : "alone"}`);
  }
  noErrors(w);
  pass(`E8's 4 real pictures through the merged mod in order: nothing throws; every live touched file has its row or sits in a busy fold counting it; ~/… and $TMPDIR/… at their real places under /; the space's row joins while a live path reaches it (${seen.join("; ")})`);
}

// ---- 12. the lead's ruling (checklist 58): the Inspectors, the moment column and the hint bar write every path from
// ---- where the tree places it (~/…, $TMPDIR/… or /…), the shown space's own files too, cut in the middle only when it
// ---- doesn't fit -----------------------------------------------------------------------------------------------------
if (on()) {
  mod.main.forgetHistories();
  // ((R2F-c) A short file of the space's own touched last, so one fits: E9's fold has no touch of its own, so `target`,
  // the one short own row before, is no files Inspector row any more.)
  const p1 = picAt(1), by1 = p1.procs.find(p => p.running) ?? p1.procs[0];
  p1.files.push({ path: "M5.md", did: "write", last: p1.at - 5, score: 1, who: [[by1.id, "write", 1, p1.at - 5]] });
  by1.files = [...(by1.files ?? []), ["M5.md", 1, p1.at - 5]];
  const w = await world({ pics: [p1], history: 300, size: [2200, 1200] });
  await w.frame(5);
  const m = w.monitor(), PL = m.L.places, view = p => PL.show(PL.abs(p)), placed = v => /^(~\/|\$TMPDIR\/|\/)/.test(v) || v === "~" || v === "$TMPDIR";
  const own = m.F.rows.filter(r => !/^(~|\$TMPDIR|\/)/.test(r.path));
  assert(own.length > 0, "(the shown space's own files in the files Inspector)");
  assert(m.F.rows.every(r => placed(r.view) && r.view === view(r.path)), `files Inspector: every path as the tree places it (${own.slice(0, 2).map(r => `${r.path} -> ${r.view}`)})`);
  const fits = own.find(r => w.byId(`files-row:${r.path}`) && !String(r.view).includes("\u2026") && r.view.length < 40);
  assert(fits && text(w.byId(`files-row:${fits.path}`)).includes(fits.view), `drawn whole when it fits (${fits?.view}: ${fits && text(w.byId(`files-row:${fits.path}`))})`);
  await w.hover(`files-row:${fits.path}`);
  assert(text(w.byId("hint-text")).startsWith(fits.view), `the hint bar too (${text(w.byId("hint-text"))})`);
  await w.hover(`files-row:${fits.path}`, false);
  // A live comet's moment column too.
  { const live = m.pic.procs.find(p => p.running && (p.files ?? []).some(f => !/^(~|\$TMPDIR|\/)/.test(f[0])) && w.byId(`insp-proc:${p.id}`));
    assert(live, "(a live comet with the space's own files)");
    {
      await w.hover(`insp-proc:${live.id}`);
      await w.frame(mod.point.POINT_DWELL_MS + 20); await w.frame(20);
      const lf = m.moment?.M?.files ?? [];
      assert(m.moment?.M?.live && lf.length && lf.every(f => placed(f.view ?? "") && f.view === view(f.path)), `a live comet's moment rows as the tree places them (${lf.slice(0, 2).map(f => f.view)})`);
      await w.hover(`insp-proc:${live.id}`, false);
    } }
  // History rows and the moment column: from where the tree places them.
  const later = { ...picAt(1), seq: 70, at: m.pic.at + 250_000 };
  w.core.push(later);
  await w.frame(100); await w.frame();
  const shortView = v => mod.tree.shortDigits(v);
  const hf = (m.F.hist ?? []).find(h => !/^(~|\$TMPDIR|\/)/.test(h.path) && w.byId(`files-hist:${h.path}`));
  const ht = hf ? text(w.byId(`files-hist:${hf.path}`)) : "", hv = hf ? shortView(hf.view) : "";
  // (Its start and its end kept: whole when it fits, cut in the middle when it doesn't.)
  assert(hf && placed(hf.view) && hf.view === view(hf.path) && ht.startsWith(hv.slice(0, 9)) && ht.includes(hv.slice(-5)), `a history file row: ${hf?.path} -> ${hf?.view} (${ht})`);
  await w.hover(`insp-hist:${GIT}`);
  await w.frame(mod.point.POINT_DWELL_MS + 20);
  const mf = m.moment?.M?.files?.find(f => !/^(~|\$TMPDIR|\/)/.test(f.path) && w.byId(`moment-row:${f.path}`));
  assert(mf && placed(mf.view) && mf.view === view(mf.path), `the moment column's rows (${mf?.path} -> ${mf?.view})`);
  await w.hover(`moment-row:${mf.path}`);
  assert(text(w.byId("hint-text")).startsWith(mf.view), `the moment row's hint (${text(w.byId("hint-text"))})`);
  await w.hover(`moment-row:${mf.path}`, false);
  await w.hover(`insp-hist:${GIT}`, false);
  // A picked comet's files in its Inspector.
  const w2 = await treeWorld({ pics: [livePic()] }), m2 = w2.monitor();
  await settle(w2);
  const pr = m2.pic.procs.find(p => (p.files ?? []).some(f => !/^(~|\$TMPDIR|\/)/.test(f[0])) && w2.byId(`insp-proc:${p.id}`));
  await w2.click(`insp-proc:${pr.id}`);
  await w2.frame(5);
  const PL2 = m2.L.places, f2 = m2.D.files.find(f => !/^(~|\$TMPDIR|\/)/.test(f.path));
  assert(f2 && f2.name.replace(/\/$/, "") === PL2.show(PL2.abs(f2.path)), `a picked comet's files too (${f2?.path} -> ${f2?.name})`);
  noErrors(w); noErrors(w2);
  pass("the lead's ruling (checklist 58): the files Inspector, its history rows, the moment column, a picked comet's files and the hint bar write each path as the tree places it (~/…, $TMPDIR/…, /…), the shown space's own files too, whole when it fits");
}

console.log(`merge-r2.mjs: ${passed} sections passed`);
