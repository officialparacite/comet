// Part FIX-2Cw3 (Dec 17 2026): INV-2D's tree-turn fixes (inv2d-report.md: the random run rnd-gp16-s17's cut tasks A and B, a
// docked pane's staged picture whose tree stage jumped from a 603-path layout to 3,902 live paths in one turn, past Herdr's
// 500 ms a task on the Cloud Desktop; 35-50 ms in node), each section failing on 368bd971:
//    1. (F1) planOf takes a folder's numbered groups out of its kids in one pass: while a tree layout is made, the filters over
//       the tree's nodes look at no more than SCAN_PER (4) kids an entry of the picture: (a) a look-alike, one folder of 3,000
//       numbered folders in 120 groups, each holding a live file; (b) his reel (COMET_REEL), INV-2D's replay of picture 2496's
//       tree stage in the pane back from comet's layout. A filter per group looked at 469,994 kids there (4,139 entries).
//    2. (F2) A staged picture with COLD_SPLIT (1,000) or more live paths beyond the drawn layout's is laid out over the cold
//       turns (main.js splitsCold), each tree turn taking at most GROW_MOST (1,500) live paths more than the layout it's made
//       from, and ends as the same picture laid out in one turn (JUMPS.on false: the rule before) draws it, the drawn layout's
//       fold-back memory kept: the layout's rows when it's first drawn, then at every frame the tree's rows, the kind chips and
//       the files Inspector's head as drawn, and ((FIX-2Cw4, item 4) the whole tree as a person sees it: the life divs' opacity
//       and the meters' width as on screen within OPACITY_TOL (0.005) and WIDTH_TOL (0.5 px), the rest exactly). (a) A
//       look-alike: a pane drawing ~1,150 live paths, a gray row of its fold-back memory and a busy fold of 45 files takes a
//       picture with 3,000 more and that fold down to 35 (folded still, as a folder that was); (b) his reel: INV-2D's replay,
//       A (2496 in the pane back, from 603 live paths) and B (the whole picture 2500 asked after a cut job's undoing, from 0),
//       each stage's turn of the jumped picture under
//       TURN_MS (15 ms) in node, node's collections taken out (the commit and the turns after it are timed and shown, not
//       judged by time: section 3 judges the commit's counts by their work); (c) a
//       picture that jumps no further makes no pass over its entries (JUMPS.passes: its change log says so), on the look-alike
//       and on his reel's pictures before the switch back; one with 1,500 new entries, 500 of them live, isn't split; (d) a
//       jump's chain cut after its first stage and undone: the next picture, the same jump, split. ((FIX-2Cw5, item 1;
//       REV-FIX-2Cw4's Low and Nit) (a) at picture 22 and at 23, and (e) a folder two processes touch: every frame's drawn
//       meters and folder frames in the colour of the toucher of their row's newest light (colourAt; a light at the take,
//       flow.js AT_ONCE, comes after the layout that coloured the rows above its file: e1ed3e1e drew the space row's meter in
//       rg's colour while kiro's read was its newest light in 44 and 34 of 89 frames at 22).
//    3. (FIX-2Cw4, item 1; REV-FIX-2Cw2's Medium) The jump's commit and the counts after it: from the jump on, each count (the
//       chips' counts as the rows show them, tabs.js LiveCounts.shown) looks up rows for files that left the picture only for
//       those it counted before they left or held already, LOOK_PER (2) lookups each at most (litMerge's and pathWaits' way to
//       a held file's row: flow.js rowFor, a walk up the tree for a file with no row); and every frame from the jump on draws
//       the same whole tree as with every file that left held (GONE_HOLDS.on false: the rule before), comet's work timed on
//       the stub's clock so both ways run alike. (a) A look-alike: 2a's jump with 1,000 dead files gone from the jumped
//       picture, and rg's read of the hold folder sent as its place (its 10 files that left held till its ripple lands);
//       (b) his reel, INV-2D's replay: A (2496) and B (2500), where the rule before looked up rows for ~3,800 files a count
//       that it counted neither before nor after (76% of the counts' work: B's commit 19-24 ms in node, 3-5 without them).
//    4. (FIX-2Cw4, item 2; REV-FIX-2Cw2's Low) A staged tree stage leaves the drawn layout's fold-back memory as it was (its
//       own copy, entries and all: stage.js keptCopy), so a stage cut or begun again draws nothing of its picture: every
//       staged tree stage of the pane is checked to leave the drawn memory's keys, order and entries as they were, and no frame
//       from the cut picture on draws a gray row of a folder only that picture had. (a) The review's look-alike: a pane
//       drawing the space's files and ~/.other takes picture J, which alone brings kiro's read of lab/a.md (a new first-level
//       folder), its write of src/m0/f0.rs and rg's reads of 30 files under ~/.cache/small, in stages; J's chain cut after its
//       tree stage (also with the pointer holding the tree, and after its visible stage) and undone. 368bd971 and f417ff3f
//       drew lab/ gray in 290 of 309 frames. (b) 2a's jump with lab/a.md read in it alone, cut after its whole tree stage.
//    5. (FIX-2Cw5, item 3; REV-FIX-2Cw4's Nit) The comparison itself (sameFrames), on frames made up for it: a width spring toward
//       one target from two widths, and the first of two meters of one row a few px apart, are told apart (e1ed3e1e's took a
//       spring as its target at once and kept one value a masked id); the same frames, and a difference under WIDTH_TOL, alike.
// The replay (his reel only): the pane docked beside a terminal (Busy folders open off, Row life 10, Dead boxes go) takes
// pictures 2467-2478 as the run's fake comet-core served them (the reel's pictures 85-96, each moved to the time it was made);
// the switch to comet's layout (1248.81 s) comes before 2478's answer, which the pane takes off screen; comet's layout copy
// takes 2485, 2489 and 2496 (reel 103, 107, 114) into the space's Feed; the switch back (1258.58 s) ends the copy, and the
// pane's loop takes the Feed's 2496 in stages, as the run's cloud took every picture (takeStaged's rule fed the cloud's slower
// work: the picture before as STAGE_WORK_MS). B: that picture's chain stopped after its first stage (Herdr's cut, here before
// its tree, so both ways start from the same drawn layout), the marks a cut leaves set at 1259.686 s, the job's undoing asking
// a whole picture: 2500 (reel 118), at 1260.093 s.
//   node tests/mod/inv2d.mjs        (COMET_REEL=<his reel's folder>, read where it is: the replay too; INV2D_ONLY=n: one section,
//   INV2D_PART=letters: those of its parts (2: a, d, e; 3 and 4: a, b); INV2D_MS=ms)
process.env.TZ = "UTC";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { performance, PerformanceObserver } from "node:perf_hooks";
import { createHash } from "node:crypto";
import { world, S, loadMod, text, herdrDrawsAll, modFile, opv } from "./harness.mjs";
// (Every world here draws only what Herdr draws: stub.mjs drawnNow.)
herdrDrawsAll();

const mod = await loadMod(), FK = await import(new URL("./fakecore.mjs", import.meta.url).href);
const MP = mod.main.Monitor.prototype, JUMPS = mod.main.JUMPS ?? null, COLD_SPLIT = 1000;
const REEL = process.env.COMET_REEL ?? null, ONLY = process.env.INV2D_ONLY ? Number(process.env.INV2D_ONLY) : null, PART = process.env.INV2D_PART ?? null;
const on = (n, p = null) => (ONLY === null || ONLY === n) && (PART === null || p === null || PART.includes(p));
const SCAN_PER = 4, GROW_MOST = 1500, TURN_MS = Number(process.env.INV2D_MS ?? 15);
let passed = 0;
const pass = what => { const r = S.refused(); if (r.length) assert.fail(`${r[0]}, before "${what.slice(0, 80)}"`); passed++; console.log(`PASS: ${what}`); };
const noErrors = w => { if (w.h.errors.length) throw w.h.errors[0]; };
const jumps = v => { if (JUMPS) JUMPS.on = v; };

// ---- What planOf's filters look at: every Array.prototype.filter over the tree's nodes (tree.js mk: a place, its kids and its
// entries) while a tree layout is made (main.js treeLay, treeHalf), counted by the nodes it went over.
const AF = Array.prototype.filter, isNode = x => x !== null && typeof x === "object" && Array.isArray(x.kids) && Array.isArray(x.items) && typeof x.a === "string";
let SCAN = null;
Array.prototype.filter = function (f, t) { if (SCAN !== null && this.length > 0 && isNode(this[0])) SCAN.n += this.length; return AF.call(this, f, t); };
const entriesOf = pic => (pic?.files?.length ?? 0) + (pic?.outside?.length ?? 0);
const pathsOf = L => L?.mode === "tree" && L.rowOf instanceof Map ? L.rowOf.size : 0;
// (Each tree layout a view makes while REC: its picture, the kids looked at, its layout before's live paths and its own.)
const LAYS = [];
let REC = false;
{
  const lay0 = MP.treeLay, half0 = MP.treeHalf;
  MP.treeLay = function (pic, now, T, vis, cx) {
    if (!REC) return lay0.call(this, pic, now, T, vis, cx);
    // (Its layout before's paths counted first: a layout made from its parts patches their rowOf in place.)
    const before = pathsOf(this.layHalf ?? (this.L?.held ? this.treeReal : this.L)), was = SCAN, s = SCAN = { n: 0 };
    try { return lay0.call(this, pic, now, T, vis, cx); } finally { SCAN = was; LAYS.push({ how: "whole", form: this.form, seq: Number(pic?.seq), entries: entriesOf(pic), before, after: pathsOf(this.treeReal), scanned: s.n }); }
  };
  MP.treeHalf = function (St, T, share) {
    if (!REC) return half0.call(this, St, T, share);
    const before = pathsOf(St.half), was = SCAN, s = SCAN = { n: 0 };
    let L1 = null;
    try { return (L1 = half0.call(this, St, T, share)); } finally { SCAN = was; LAYS.push({ how: `part ${share}`, form: this.form, seq: Number(St.pic?.seq), entries: entriesOf(St.pic), before, after: pathsOf(L1), scanned: s.n }); }
  };
}
const sayLay = x => `${x.how} of ${x.seq}: ${x.scanned} kids looked at for ${x.entries} entries, ${x.before} -> ${x.after} live paths`;
// ---- Each top-level piece of a view's work while REC (a stage, a commit, a take, a relayout, a cut job's undoing, a timer's
// counts...), timed in node with node's own collections inside it taken out: {lab, form, seq, ms}.
const TURNS = [], GCS = [];
new PerformanceObserver(l => { for (const e of l.getEntries()) GCS.push([e.startTime, e.startTime + e.duration]); }).observe({ entryTypes: ["gc"] });
const gcIn = (a, b) => { let g = 0; for (const [g0, g1] of GCS) if (g0 < b && g1 > a) g += Math.min(b, g1) - Math.max(a, g0); return g; };
{
  let depth = 0;
  const time = (name, labOf) => {
    const f = MP[name];
    if (typeof f !== "function") return;
    MP[name] = function (...a) {
      if (!REC || depth > 0) { depth++; try { return f.apply(this, a); } finally { depth--; } }
      depth++;
      const t0 = performance.now();
      try { return f.apply(this, a); } finally {
        depth--;
        const t1 = performance.now(), St = labOf ? a[0] : null;
        TURNS.push({ lab: labOf ? labOf(a) : name, form: this.form, seq: Number((St?.pic ?? this.pic)?.seq), ms: t1 - t0 - gcIn(t0, t1) });
      }
    };
  };
  time("stageRun", a => `stage:${a[1]}${a[0]?.relay ? " (a relayout's)" : ""}`);
  time("stageCommit", a => `commit${a[0]?.relay ? " (a relayout's)" : ""}`);
  for (const n of ["take", "relayout", "refresh", "counts", "alertCount", "cutOff", "loopCheck", "lifeEnds", "flowTake", "describe", "filesDescribe", "seenAgain", "drawnAgain", "warmRows"]) time(n);
}
// ---- Each of splitsCold's answers on a picture's tree stage (a staged picture's first tree turn): the view, the picture,
// whether it was a jump split (St.jump), and the passes over the entries it made (JUMPS.passes).
const COLDS = [];
{
  const f = MP.splitsCold;
  MP.splitsCold = function (St) {
    const p0 = JUMPS?.passes ?? 0, r = f.call(this, St);
    if (Array.isArray(St?.times)) COLDS.push({ form: this.form, seq: Number(St.pic?.seq), cold: r && !St.jump, jump: Boolean(r && St.jump), passes: (JUMPS?.passes ?? 0) - p0 });
    return r;
  };
}
// ---- Each count's row lookups (3): every tree layout's where() (flow.js rowFor's way to a path's row: its own row, else a walk
// up the tree), counted while a count works out its held files (tabs.js LiveCounts.shown: litMerge's and pathWaits' rows of
// them), by the file: in the counts' picture (PIC) or gone from it (GONE); what the count may look up for the gone (MAY, LOOK_PER
// each): those it counted before they left (their count then kept) or held already when the take let them go.
const TB = await import(modFile("tabs")), GONE_HOLDS = TB.GONE_HOLDS ?? null, LOOK_PER = 2;
const LOOK = { in: null, pic: 0, gone: 0 }, COUNTS = [], PICPATHS = new WeakMap();
const pathsIn = pic => { let s = PICPATHS.get(pic); if (!s) { PICPATHS.set(pic, s = new Set()); for (const l of [pic?.files, pic?.outside]) if (Array.isArray(l)) for (const e of l) if (typeof e?.path === "string") s.add(e.path); } return s; };
const looked = L => {
  if (!L || typeof L.where !== "function" || L.inv2dLook) return;
  const w0 = L.where;
  L.where = p => { const I = LOOK.in; if (I !== null) { if (I.has(p)) LOOK.pic++; else LOOK.gone++; } return w0(p); };
  L.inv2dLook = true;
};
{
  const lay1 = MP.treeLay;
  MP.treeLay = function (...a) { const r = lay1.apply(this, a); looked(this.treeReal); looked(r); return r; };
  const LC = TB.LiveCounts.prototype, take0 = LC.take, shown0 = LC.shown;
  LC.take = function (...a) { this.inv2dHeld = new Set(this.prev.keys()); return take0.apply(this, a); };
  LC.shown = function (now, waits, settled, merge) {
    if (!REC || LOOK.in !== null || !this.pic) return shown0.call(this, now, waits, settled, merge);
    const I = pathsIn(this.pic);
    let gone = 0, may = 0;
    for (const [p, w] of this.prev) if (!I.has(p)) { gone++; if (w.ends !== null || this.inv2dHeld?.has(p)) may++; }
    const held = this.prev.size, p0 = LOOK.pic, g0 = LOOK.gone;
    LOOK.in = I;
    try { return shown0.call(this, now, waits, settled, merge); } finally { LOOK.in = null; COUNTS.push({ seq: Number(this.pic?.seq), held, gone, may, pic: LOOK.pic - p0, looks: LOOK.gone - g0 }); }
  };
}
const sayCount = c => `${c.held} held at ${c.seq}, ${c.gone} of them gone from the picture (${c.may} counted before or held already): ${c.looks} row lookups for those, ${c.pic} for the rest`;
// ---- A frame's whole tree as drawn (3, 2a, 2b): its nodes' kinds and ops in order (a handler as "f"), hashed whole (H, the
// exact tree: section 3's comparison) and by the kind of node it's in (its nearest id's first word: row, life, meter, chip...),
// so a difference is said by kind, never by a row's name or path. ((FIX-2Cw4, item 4) And as a person sees it (M, VIS:
// sameFrames' comparison): the life divs' and meters' moving values taken out of the hash (their opacity and width, a meter's
// end in its id, the durations of their transitions) and kept as each is on screen at the frame, from where it was to its
// target over its transition (Herdr's native motion; ((FIX-2Cw5, item 3)) a spring's by its solved glide, springAt; an element
// new, a meter whose id carries a new end among them, takes its first value at once), each by its place in the tree, compared
// within OPACITY_TOL and WIDTH_TOL: what a person can't see. F2's jump
// drew ~60 life divs a frame 0.0004 of opacity and one still meter 0.3 px unlike one turn on the look-alike (REV-FIX-2Cw2),
// where the smallest faults found in them were 0.055 of a level and 2.18 px a meter's step.)
const OPACITY_TOL = 0.005, WIDTH_TOL = 0.5;
const jsonOf = v => JSON.stringify(v, (_k, x) => x instanceof Map ? [...x] : x instanceof Set ? [...x] : x);
const hashOf = s => createHash("sha256").update(s).digest("hex").slice(0, 16);
const wordOf = id => { const x = String(id).split(/[:~/#]/)[0]; return /^[a-z][a-z0-9-]{0,30}$/.test(x) ? x : "?"; };
const moves = id => id.startsWith("life:") || id.startsWith("meter:");
// ((FIX-2Cw5, item 3; REV-FIX-2Cw4's Nit) A spring as Herdr runs it (gpui-base motion::spring, the stiffness and damping it hands
// GPUI: omega = 2 pi / response, damping ratio 1, mass 1; a new target mid-move keeps the place and the speed), solved: from
// FROM (speed V0) at T0 toward TO, at TO once within its epsilon. A transition linear from FROM to TO over DUR. A width spring
// counted as its target at once before, so two ways that set one target from different widths passed while Herdr glides them
// apart.)
const omegaOf = sp => { const r = Number(sp?.response); return r > 0 ? 2 * Math.PI / (r / 1000) : Infinity; };
const springAt = (s, t) => {
  const w = omegaOf(s.sp), tau = Math.max(0, (t - s.t0) / 1000), a = s.from - s.to, b = (s.v0 ?? 0) + w * a;
  if (!Number.isFinite(w)) return { x: s.to, v: 0 };
  const e = Math.exp(-w * tau), x = s.to + (a + b * tau) * e, v = ((s.v0 ?? 0) - w * b * tau) * e;
  return Math.abs(x - s.to) < (Number(s.sp?.epsilon) > 0 ? Number(s.sp.epsilon) : 0.01) && Math.abs(v) < 1 ? { x: s.to, v: 0 } : { x, v };
};
const atNow = (s, t) => s.sp ? springAt(s, t).x : s.dur > 0 ? s.from + (s.to - s.from) * Math.min(1, Math.max(0, (t - s.t0) / s.dur)) : s.to;
// (MV: the run's motion so far, by each moving element's place (its ids from the root), each value's {from, to, dur, t0, sp
// (a spring's policy, or null), v0}; T: the frame's time.)
// ((FIX-2Cw5, item 3) ROOT: a tree made up for the comparison's own check (5), else the view's.)
const seenOf = (view, T, MV, root = null) => {
  const ex = [], mk = [], byX = new Map(), byM = new Map(), vis = new Map(), here = new Set();
  const add = (M, w, v) => M.set(w, (M.get(w) ?? "") + v);
  // ((FIX-2Cw5, item 3) IP: the element's place in the tree (its child indices from the root), VIS's key: two moving elements
  // of one row with one masked id (a leaving row's meter and its file's new row's, both `meter:row:K~list~E`) wrote one key,
  // so one of them wasn't compared. sameFrames compares VIS only when the masked trees are the same, so the places pair up.)
  const walk = (n, word, rp, mp, ip) => {
    if (n == null || typeof n !== "object") { const v = jsonOf(n); ex.push(v); mk.push(v); add(byX, word, v); add(byM, word, v); return; }
    const ops = (n.ops ?? []).map(o => Array.isArray(o) ? o.map(x => typeof x === "function" ? "f" : x) : o), io = ops.find(o => Array.isArray(o) && o[0] === "id"), id = io ? String(io[1]) : null;
    const w = id !== null ? wordOf(id) : word, v = jsonOf([n.kind ?? null, ops]);
    ex.push(v); add(byX, w, v);
    let r = rp, m = mp;
    if (id !== null && moves(id)) {
      const mid = id.replace(/~-?\d+(\.\d+)?$/, "~E"), to = {}, dur = { opacity: 0, w: 0 }, spr = { opacity: null, w: null };
      const ops2 = ops.map(o => {
        if (!Array.isArray(o)) return o;
        if (o[0] === "id") return ["id", mid];
        if ((o[0] === "opacity" || o[0] === "w") && typeof o[1] === "number") { to[o[0]] = o[1]; return [o[0], "V"]; }
        if (o[0] === "transition" && (o[1] === "opacity" || o[1] === "width")) { dur[o[1] === "width" ? "w" : "opacity"] = typeof o[2] === "number" ? o[2] : Number(o[2]?.duration ?? 0); return ["transition", o[1], o[2] && typeof o[2] === "object" ? { ...o[2], duration: "D" } : "D"]; }
        if (o[0] === "spring" && (o[1] === "opacity" || o[1] === "width")) { const sp = o[2] && typeof o[2] === "object" ? o[2] : {}; if (sp.damping !== undefined && Number(sp.damping) !== 1) throw new Error(`(inv2d's motion model solves springs of damping 1 only: ${JSON.stringify(sp)})`); spr[o[1] === "width" ? "w" : "opacity"] = sp; }
        return o;
      });
      const v2 = jsonOf([n.kind ?? null, ops2]);
      mk.push(v2); add(byM, w, v2);
      r = `${rp}/${id}`; m = `${mp}/${mid}`;
      here.add(r);
      const st = MV.get(r) ?? {};
      for (const k of Object.keys(to)) {
        // (A motion of another kind than the last (a spring after a transition, or none) starts at its target: Herdr keeps the
        // two as two states and starts the one a frame uses anew (treedraw.js listMeters' POLISH-2Ch note). The same kind with a
        // new target goes on from where it is, a spring with its speed.)
        const s0 = st[k], sp = spr[k], kind = sp ? "s" : "t", same = s0 && s0.kind === kind;
        if (!s0 || s0.to !== to[k] || s0.dur !== dur[k] || !same || JSON.stringify(s0.sp ?? null) !== JSON.stringify(sp)) {
          const at = same && s0.sp ? springAt(s0, T) : { x: same ? atNow(s0, T) : to[k], v: 0 };
          st[k] = { from: s0 ? at.x : to[k], to: to[k], dur: dur[k], t0: T, sp, v0: s0 ? at.v : 0, kind };
        }
        vis.set(`${ip}#${k}`, atNow(st[k], T));
      }
      MV.set(r, st);
    } else { mk.push(v); add(byM, w, v); if (id !== null) { r = `${rp}/${id}`; m = `${mp}/${id}`; } }
    let i = 0;
    for (const c of n.kidsResolved ?? n.kids ?? []) walk(c, w, r, m, `${ip}.${i++}`);
  };
  walk(root ?? S.tree(view).root, "root", "", "", "0");
  // (An element gone from the frame is new if it comes back.)
  for (const k of MV.keys()) if (!here.has(k)) MV.delete(k);
  const hashes = M => new Map([...M].map(([k, v]) => [k, hashOf(v)]));
  return { h: hashOf(ex.join("\u0001")), by: hashes(byX), m: hashOf(mk.join("\u0001")), byM: hashes(byM), vis };
};
// (Two ways' whole frames compared at the same times, exactly: null when every one is the same, else how many differ and by
// which kinds of node.)
const sameWhole = (X, Y) => {
  const by = new Map(Y.frames.map(f => [f.at, f]));
  let n = 0, bad = 0, first = null;
  const kinds = new Map();
  for (const f of X.frames) {
    const g = by.get(f.at);
    if (!g || !f.seen || !g.seen) continue;
    n++;
    if (f.seen.h === g.seen.h) continue;
    bad++; first ??= f.at - X.frames[0].at;
    for (const k of new Set([...f.seen.by.keys(), ...g.seen.by.keys()])) if (f.seen.by.get(k) !== g.seen.by.get(k)) kinds.set(k, (kinds.get(k) ?? 0) + 1);
  }
  WHOLE_SEEN = n;
  return n < 5 ? `only ${n} frames at the same time` : bad ? `${bad} of ${n} frames differ, first at +${first} ms; by kind of node, frames: ${[...kinds].map(([k, v]) => `${k} ${v}`).join(", ")}` : null;
};
let WHOLE_SEEN = 0;
// ---- What a pane draws at a frame: the jumped picture's layout's rows (once a layout), the tree's rows as drawn (id and
// words), the kind chips and the files Inspector's head (busy2c 5's readers).
const rowSig = L => (L?.rows ?? []).map(r => [r.key, r.depth, r.kind, r.name, r.gray ? 1 : 0, r.live ? 1 : 0, r.busy ? 1 : 0, r.members?.length ?? 0, r.group ? 1 : 0, r.more ?? 0, r.open ? 1 : 0].join("|"));
const numOf = n => { const t = String(text(n) ?? "").replace(/[^0-9]/g, ""); return t === "" ? null : Number(t); };
const drawnOf = view => {
  const all = S.tree(view).all, byId = id => all.find(n => S.idOf(n) === id) ?? null;
  const chip = k => { for (const id of [`top-kind:${k}`, `strip-kind:${k}`]) { const n = byId(id); if (n) return numOf(n); } return null; };
  const head = byId("files-head"), strip = byId("list-strip:files"), stripK = strip ? (strip.kidsResolved ?? strip.kids ?? []).filter(x => x && typeof x === "object")[1] : null;
  const rows = all.filter(n => String(S.idOf(n) ?? "").startsWith("row:")).map(n => `${S.idOf(n)}=${text(n)}`).sort();
  return { chips: ["read", "write", "new", "gone"].map(chip), head: head ? numOf(head) : stripK ? numOf(stripK) : null, rows };
};
// (Two ways' frames of one scene compared from the first frame each drew picture SEQ: the layout's rows then, and every frame's
// drawing from then on at the same times. Null: the same. Said by counts and a differing row's place, kind and state, never
// its name or path: his reel's are his.)
const sameFrames = (X, Y, seq) => {
  const fx = X.frames.slice(Math.max(0, X.frames.findIndex(f => f.seq === seq))).filter(f => f.seq >= seq), fy = Y.frames.slice(Math.max(0, Y.frames.findIndex(f => f.seq === seq))).filter(f => f.seq >= seq);
  if (!fx.length || !fy.length) return `one way never drew ${seq} (${fx.length} and ${fy.length} frames)`;
  const sx = fx[0].sig, sy = fy[0].sig;
  if (JSON.stringify(sx) !== JSON.stringify(sy)) {
    const a = new Set(sx), b = new Set(sy), only = (p, q) => [...p].filter(x => !q.has(x)).map(x => { const f = x.split("|"); return `depth ${f[1]} ${f[2]}${f[4] === "1" ? " gray" : ""}${f[5] === "1" ? " live" : ""}${f[6] === "1" ? " busy" : ""} of ${f[7]}`; }).slice(0, 3);
    return `its first layout drawn: ${sx.length} rows (${sx.filter(r => r.split("|")[4] === "1").length} gray) against ${sy.length} (${sy.filter(r => r.split("|")[4] === "1").length} gray); only this way: ${only(a, b).join("; ")}; only the other: ${only(b, a).join("; ")}`;
  }
  const by = new Map(fy.map(f => [f.at, f]));
  let n = 0, bad = 0, first = null;
  for (const f of fx) {
    const g = by.get(f.at);
    if (!g) continue;
    n++;
    for (const k of ["chips", "head", "rows"]) if (JSON.stringify(f.d[k]) !== JSON.stringify(g.d[k])) { bad++; first ??= `${k} at +${f.at - fx[0].at} ms: ${k === "rows" ? `${f.d.rows.length} rows drawn against ${g.d.rows.length}, ${f.d.rows.filter(x => !g.d.rows.includes(x)).length} of them not drawn the other way` : `${JSON.stringify(f.d[k])} against ${JSON.stringify(g.d[k])}`}`; break; }
  }
  FRAMES_SEEN = n;
  if (n < 5) return `only ${n} frames at the same time`;
  if (bad) return `${bad} of ${n} frames differ, first ${first}`;
  // ((FIX-2Cw4, item 4; REV-FIX-2Cw2's Nit) And the whole tree as a person sees it: the rest exactly, the life divs' and
  // meters' values as on screen within OPACITY_TOL and WIDTH_TOL.)
  const kinds = new Map(), most = { opacity: 0, w: 0 };
  let tbad = 0, tfirst = null, vbad = 0, vfirst = null;
  for (const f of fx) {
    const g = by.get(f.at);
    if (!g || !f.seen || !g.seen) continue;
    if (f.seen.m !== g.seen.m) { tbad++; tfirst ??= f.at - fx[0].at; for (const k of new Set([...f.seen.byM.keys(), ...g.seen.byM.keys()])) if (f.seen.byM.get(k) !== g.seen.byM.get(k)) kinds.set(k, (kinds.get(k) ?? 0) + 1); continue; }
    let off = false;
    for (const [k, a] of f.seen.vis) { const b = g.seen.vis.get(k), prop = k.slice(k.lastIndexOf("#") + 1), d = Math.abs(a - b); if (!(d <= most[prop])) most[prop] = d; if (!(d <= (prop === "w" ? WIDTH_TOL : OPACITY_TOL))) off = true; }
    if (off) { vbad++; vfirst ??= f.at - fx[0].at; }
  }
  SEEN_MOST = most;
  const say = x => x.toFixed(x < 0.01 ? 4 : 2);
  if (tbad) return `${tbad} of ${n} frames differ in the whole tree, first at +${tfirst} ms; by kind of node, frames: ${[...kinds].map(([k, v]) => `${k} ${v}`).join(", ")}`;
  if (vbad) return `${vbad} of ${n} frames differ in the life divs or meters as a person sees them, first at +${vfirst} ms: opacity off by up to ${say(most.opacity)} (${OPACITY_TOL} at most), width ${say(most.w)} px (${WIDTH_TOL} at most)`;
  return null;
};
let FRAMES_SEEN = 0, SEEN_MOST = { opacity: 0, w: 0 };
const sayMost = () => `the whole tree the same, its life divs within ${SEEN_MOST.opacity.toFixed(4)} of opacity and its meters within ${SEEN_MOST.w.toFixed(2)} px`;

// ---- The look-alikes' pictures.
const HOME = "/Users/owner", TMP = "/private/var/folders/00/owner/T", T0 = 1_800_000_000_000;
const al = n => { let s = ""; do { s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); } while (n > 0); return s; };
const PROC = { tab: "1", agent: "kiro", terminal: "t1", files: [], trail: [], places: [], skipped: 0, read: 0, written: 0, read_out: 0, written_out: 0, outside: false, last30: { read: new Array(30).fill(0), written: new Array(30).fill(0) } };
const SPL = { id: "sp7d1e3a5c9b2f4e6081a3c5e7d9b1f2a4", name: "lk", folder: `${HOME}/work/lk` };
// (Picture K, every 500 ms: 12 space files; O.small live reads in 20 folders under ~/.cache/small (re-read each picture);
// O.groups x O.per numbered folders under ~/.cache/many, each holding a file rg read within 5 s before O.manyAt (its time); O.keep: the space's
// docs/a.md, read before picture 0 alone (its folder a first-level row: fold back's gray once its Row life ran out); O.old: from picture 10 on, 1,500 files of ~/.cache/old, 500 of them read just
// before picture 10, the rest a minute before (O.oldGone: those 1,000 gone from picture O.oldGone on, and rg's newest read of
// the hold folder sent as its place: its ripple on its way at the take, so the counts look up their held files' rows and
// hold the hold folder's 10 files that left, counted, till it lands);
// O.hold: 45 files of the space's hold folder read at every picture (a busy fold;
// a space's folder never folds, so it never folds them back), only 35 from picture O.hold on (between BUSY_OPEN and BUSY_AT:
// folded still for a folder that was).)
const lookPic = (k, o = {}) => {
  const at = T0 + k * 500, groups = o.groups ?? 0, per = o.per ?? 25, files = [], outside = [];
  for (let i = 0; i < 12; i++) files.push({ path: `src/m${i % 3}/f${i}.rs`, did: "read", last: at - 1000 - i * 50, who: [["k-0@1", "read", 1, at - 1000 - i * 50]] });
  for (let j = 0; j < (o.small ?? 0); j++) { const t = at - 100 - (j * 7) % 400; outside.push({ path: `${HOME}/.cache/small/${al(j % 20)}/f${al(j)}.o`, did: "read", last: t, who: [["rg-1@1", "read", 1, t]] }); }
  if (o.keep) { const t = T0 - 100; files.push({ path: "docs/a.md", did: "read", last: t, who: [["k-0@1", "read", 1, t]] }); }
  if (o.hold) for (let j = 0; j < (k >= o.hold ? 35 : 45); j++) { const t = at - 150 - j * 3; files.push({ path: `hold/h${al(j)}.o`, did: "read", last: t, who: [["rg-1@1", "read", 1, t]] }); }
  if (o.old && k >= 10) for (let j = 0; j < 1500; j++) { if (j >= 500 && k >= (o.oldGone ?? Infinity)) continue; const t = j < 500 ? T0 + 10 * 500 - 300 : T0 - 60000; outside.push({ path: `${HOME}/.cache/old/${al(j % 30)}/g${al(j)}.o`, did: "read", last: t, who: [["rg-1@1", "read", 1, t]] }); }
  for (let g = 0; g < groups; g++) for (let n = 0; n < per; n++) {
    const t = (o.manyAt ?? at) - 200 - ((g * per + n) * 37) % 4800, p = `${HOME}/.cache/many/${al(g + 26)}${n}/f.o`;
    outside.push({ path: p, did: "read", last: t, who: [["rg-1@1", "read", 1, t]] });
  }
  const procs = [{ ...PROC, id: "k-0@1", pid: 100, name: "kiro", argv: ["kiro"], argc: 1, parent: null, running: true, started: T0 - 60000, ended: null, count: 1, at: files[0].path, files: [[files[0].path, 1, at - 1000]] },
    { ...PROC, id: "rg-1@1", pid: 200, name: "rg", argv: ["rg", "x"], argc: 2, parent: "k-0@1", running: true, started: T0 - 5000, ended: null, count: 1, at: null, files: outside.slice(0, 50).map(e => [e.path, 1, e.last]) }];
  if (k >= (o.oldGone ?? Infinity) && o.hold) { const e = files.find(x => x.path.startsWith("hold/")); procs[1].places = [[e.path, "read", e.last]]; procs[1].at = e.path; }
  return { comet: 1, kind: "picture", seq: 100 + k, at, run: 7, space: { ...SPL, home: HOME, tmp: TMP, always: false, open: true, agents: ["kiro"], depth: 7, depth_all: 7 }, files, outside, procs, alerts: [], unseen: 0, hidden_reads: 0, missed: 0, files_left: 0, outside_left: 0 };
};
const paneWorld = async (SP, P0, o = {}) => {
  const PANES = [{ pane: "p1", terminal: "t1", tab: "tb1", title: "zsh", name: null, focused: true, zoomed: false }, { pane: "p50", terminal: null, mod: "comet", tab: "tb1", title: "comet", name: null, focused: false, zoomed: false }];
  const w = await world({ spaces: [SP], start: false, history: 0, props: {}, panes: PANES, claim: false, opened: [SP.id], ...(o.zoom ? { zoom: o.zoom } : {}), ...(o.clock !== undefined ? { clock: o.clock } : {}),
    focused: { space: SP.id, tab: "tb1", pane: "p1", terminal: "t1", shown: null, agent: null, cwd: "/" },
    shared: { "comet.panes": { tok1: { pane: "p50", beside: "p1", point: SP.id } }, "comet.mark": { space: SP.id, at: 1 }, "comet.show.busy": false, "comet.dead": "go", ...(o.values ?? {}) } });
  const core = w.core, series = new Map();
  core.e8 = true;
  core.series = { get: k => { let X = series.get(k); if (!X) series.set(k, X = FK.changesSeries([60000, 4])); return X; }, set: (k, v) => series.set(k, v), clear: () => series.clear(), has: k => series.has(k) };
  if (o.clock === undefined) w.h.clock = P0.at;
  core.push(P0);
  return w;
};
const spaceOf = s => ({ id: s.id, index: 1, name: s.name ?? "sp", named: true, folder: s.folder, machine: null, branch: "main", active: true, status: "working", tabs: [{ id: "tb1", index: 1, name: "1", active: true }] });
// (The takes as the run's cloud made them (STAGED): every picture in stages, the picture before taken as STAGE_WORK_MS of work
// for the at-once rule alone.)
let STAGED = false;
{
  const f = MP.takeStaged;
  MP.takeStaged = function (pic, cx) { if (!STAGED) return f.call(this, pic, cx); const w0 = this.workWas; if (!(w0 >= 12)) this.workWas = 12; try { return f.call(this, pic, cx); } finally { if (this.workWas === 12) this.workWas = w0; } };
}
// (A cut job (CUTTING: {seq}): the pane's first stage of picture SEQ runs, then its chain goes on no more (its next gap never
// ends); cutMarks sets the marks Herdr's cut of a stage leaves (stage.js stageIn's swap), so a render's cutSeen and cutOff undo
// it as in the run, asking a whole picture.)
// ((4) CUTTING.after: the stage after which it's cut, its last turn (a tree stage's cold parts and a jump's run on to its whole).)
// ((4) While MEMWATCH, each staged tree stage of a pane is checked to leave the drawn layout's fold-back memory as it was (its
// keys in order and its entries' fields, by memOf): MEMLEAK, the pictures and what changed.)
let CUTTING = null, MEMWATCH = false;
const MEMLEAK = [];
const memOf = L => L?.kept instanceof Map ? JSON.stringify([...L.kept].map(([k, v]) => [k, v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([f]) => f !== "sk")) : v])) : null;
const memDiff = (a, b) => {
  const A = new Map(JSON.parse(a ?? "[]")), B = new Map(JSON.parse(b ?? "[]")), got = [...B.keys()].filter(k => !A.has(k)).length, lost = [...A.keys()].filter(k => !B.has(k)).length;
  const fields = new Set(); for (const [k, v] of A) { const u = B.get(k); if (u) for (const f of new Set([...Object.keys(v), ...Object.keys(u)])) if (JSON.stringify(v[f]) !== JSON.stringify(u[f])) fields.add(f); }
  return `${got} rows added, ${lost} let go${fields.size ? `, entries' ${[...fields].join(", ")} changed` : ""}${!got && !lost && !fields.size ? ", the order changed" : ""}`;
};
{
  const run0 = MP.stageRun, gap0 = MP.stageGap;
  MP.stageRun = function (St, name, cx) {
    const watch = MEMWATCH && this.form === "pane" && name === "tree" && St?.copy, B = watch ? (this.L?.held ? this.treeReal : this.L) : null, m0 = watch ? memOf(B) : null;
    const r = run0.call(this, St, name, cx);
    if (watch) { const m1 = memOf(B); if (m1 !== m0) MEMLEAK.push(`${St.relay ? "a relayout's" : `picture ${St.pic?.seq}'s`} tree stage${St.jump ? " (a jump's)" : ""}: ${memDiff(m0, m1)}`); }
    if (CUTTING && !CUTTING.St && this.form === "pane" && !St.relay && Number(St.pic?.seq) === CUTTING.seq && (CUTTING.after === undefined || (name === CUTTING.after && !St.repeat))) { CUTTING.St = St; CUTTING.held = Boolean(this.holds?.tree); St.inv2dCut = true; }
    return r;
  };
  MP.stageGap = function (St, cx, name) { return St?.inv2dCut ? new Promise(() => {}) : gap0.call(this, St, cx, name); };
}
const cutMarks = m => {
  const ST = ["pic", "L", "hues", "T", "base", "got", "treeReal", "countsFor", "filesCache", "filesKept"], LOC = ["filesScroll", "filesGlide"], FKS = ["last", "lastPic", "drawn", "going", "good"];
  const keep = {}, local = {}, fkeep = {};
  for (const k of ST) keep[k] = m[k];
  for (const k of LOC) local[k] = m[k];
  if (m.filters) for (const k of FKS) fkeep[k] = m.filters[k];
  m.swap = { St: CUTTING.St, keep, local, fkeep, hs: null };
};
// (A pane's frames while REC: its clock, the picture drawn, the layout's rows when the layout is new, what's drawn.)
const framer = (w, view, frames) => { let L = null, sig = null; const MV = new Map(); return () => { const m = view.monitor; if (!REC || w.h.dead.has(view)) return; if (m.L !== L) { L = m.L; sig = rowSig(L); } frames.push({ at: w.h.clock, seq: Number(m.pic?.seq), sig, d: drawnOf(view), seen: seenOf(view, w.h.clock, MV) }); if (COLOUR.way !== null) { colourAt(view, w.h.clock); if (COLOUR.level) levelAt(view, w.h.clock); } }; };
// ---- ((FIX-2Cw5, item 1; REV-FIX-2Cw4's Low) The colours as drawn (2a): at every frame the flow has taken the drawn layout, each
// drawn meter of a row lit by a process (not red, not a library row's, not gray, not `/`, not held as last drawn while its light
// waits) in the colour of the toucher of that
// row's newest light: each entry's newest touch (not a deletion: lens.js kindsDone) by its light (flow.js litOf), come by the
// frame, the latest among the entries the row holds (its own row and its folders', up to its tree's root; between two lit at
// once, the first path by name, as tree.js beats has it: a take lights rg's reads of ~/.cache and kiro's read in the space at
// the same moment, and `~` takes rg's); its toucher's colour, hues.js procColor. A light at the take (flow.js AT_ONCE) comes after the layout that coloured the rows above it: the space
// row's meter stayed in rg's colour while kiro's read was its newest light, 34-44 of 2a's 89 frames on e1ed3e1e (the review's
// look-alike). And each drawn folder row's own frame (its life div's border, treedraw.js listColors), not plain, not dying,
// not picked, and the hover pill of a folder row the list holds as hot: its toucher's colour by the same rule (2e). COLOUR.by: each way's meter-frames and folder-frames, those in
// another colour by the kind of row (the space's, a folder's, a file's; a folder's frame), and the frames they're in (ms from
// that way's first frame).
const HUm = await import(modFile("hues")), LNm = await import(modFile("lens")), LIm = await import(modFile("list")), TDm = await import(modFile("treedraw"));
const COLOUR = { way: null, by: new Map(), level: false };
// ((FIX-2Cw7, item 3; REV-FIX-2Cw6's Nit 4) A scene colourAt judges drawn every FRAME_MS (Herdr's frame) between the frames it
// records (fineTo: the rest of MS to advance then), so the flow steps with each frame drawn and the waits colourAt reads at a
// frame (main.js rowsWait, as the last render read them) are the flow's of that frame: at the stub's 50 ms draws alone its
// flow ran up to 323 ms behind the render's clock (REV-FIX-2Cw6's probe).)
const FRAME_MS = (await import(modFile("canvas"))).FRAME_MS;
const fineTo = async (view, ms) => { let left = ms ?? 0; while (left > FRAME_MS) { await S.settle(); await S.advance(FRAME_MS); left -= FRAME_MS; await S.settle(); S.draw(view); } return left; };
const bgIn = n => { if (!n || typeof n !== "object") return undefined; const o = (n.ops ?? []).find(x => Array.isArray(x) && x[0] === "bg"); if (o) return o[1]; for (const k of n.kidsResolved ?? n.kids ?? []) { const b = bgIn(k); if (b !== undefined) return b; } return undefined; };
// ((FIX-2Cw7, item 4; REV-FIX-2Cw6's Nit 7) A waiting folder's level (COLOUR.level: 2g, 2h): a folder row whose colour's own light
// is still to come (main.js litTints's DUE), not held as last drawn, and that draws an older light meanwhile (life.js overOf: one no
// later than its bt) keeps its layout's level ("one still to come as before", life.js lifeOf): the level its life div took at the
// rows' last render (main.js lifeU: its record there) the one lifeOf gives it with no tints. No check judged that level before;
// FXW6-8 and FXW5-10 survive it too (named: they change only rows with no time end, drawn plain or held as last drawn).)
const LFm = await import(modFile("life"));
function levelAt(view, clock) {
  const m = view.monitor, F = m.flow, L = m.L, u = m.lifeU, W = COLOUR.by.get(COLOUR.way);
  if (!W || !F || L?.mode !== "tree" || F.took !== L || !u || !(L.row instanceof Map) || !u.tints?.size) return;
  for (const n0 of S.tree(view).all) {
    // (The row's own life div, in its row (row:<key>): the meter holds one of the same id, drawn by the meters' layer.)
    const id0 = S.idOf(n0), key = typeof id0 === "string" && id0.startsWith("row:") ? id0.slice(4) : null;
    if (key === null) continue;
    const n = (n0.kidsResolved ?? n0.kids ?? []).find(x => x && typeof x === "object" && S.idOf(x) === `life:${key}`), r = L.row.get(key), l = u.tints.get(key);
    if (!n || !r || r.kind !== "dir" || r.sens || r.sensIn || r.gray || r.lib || r.pinned || r.self || TDm.plainRow(r) || !l || !Number.isFinite(l.due) || !(l.due > u.now)) continue;
    // (Not one the render held as last drawn (its light's wait, its look's, a red parent's): drawn as before by the drawing order.)
    if (m.rowsWait?.has?.(key) || m.lookWait?.has?.(key) || m.redWait?.has?.(key)) continue;
    // (Its level as that render's lifeOf gave it (U.put: what its life div took then; a row the render left as drawn keeps its own).)
    const x = LFm.overOf(u, r), got = u.put?.get?.(key)?.target;
    if (!x || !(x.at <= r.bt) || typeof got !== "number") continue;
    const want = Math.min(1, Math.max(0, LFm.lifeOf(r, { ...u, tints: null, put: new Map(), soon() {}, later() {} }).level));
    W.levels = (W.levels ?? 0) + 1;
    if (Math.abs(got - want) <= 1e-9) continue;
    W.lwrong = (W.lwrong ?? 0) + 1;
    if (!(W.lfirst !== undefined)) W.lfirst = `+${Math.round(clock - W.t0)} ms, ${got.toFixed(3)} for ${want.toFixed(3)}`;
  }
}
function colourAt(view, clock) {
  const m = view.monitor, F = m.flow, L = m.L;
  if (!F || L?.mode !== "tree" || F.took !== L || !(L.row instanceof Map) || !(L.rowOf instanceof Map)) return;
  let W = COLOUR.by.get(COLOUR.way);
  if (!W) COLOUR.by.set(COLOUR.way, W = { meters: 0, folders: 0, wrong: 0, frames: [], rows: {}, t0: clock });
  // (Each row's newest light at or below it, come by now, and its toucher.)
  const best = new Map();
  for (const l of [m.pic?.files, m.pic?.outside]) for (const e of Array.isArray(l) ? l : []) {
    if (typeof e?.path !== "string" || !Array.isArray(e.who)) continue;
    let t = -Infinity, id = null;
    for (const w of e.who) if (Array.isArray(w)) LNm.kindsDone(w, (k, tk) => { if (k !== "gone" && tk > t) { t = tk; id = String(w[0]); } });
    if (id === null) continue;
    const lt = F.litOf(e.path, t);
    if (!(lt <= clock)) continue;
    // ((FIX-2Cw6, item 1) A light of a row the flow still holds as waiting (main.js rowsWait, as the last render read it) isn't
    // drawn yet: the frame its row lights draws it first, then the folders above it take its colour (2g: gen/f0.c's ripple
    // arriving at a frame's own moment, its row still held at that frame's render). The rule names the newest drawn light.)
    if (m.rowsWait?.has?.(L.rowOf.get(e.path))) continue;
    for (let q = L.rowOf.get(e.path); q != null; q = L.row.get(q)?.parent ?? null) { const b = best.get(q); if (!b || lt > b.lt || (lt === b.lt && e.path < b.p)) best.set(q, { lt, id, p: e.path }); }
  }
  let bad = false;
  // (A row the flow holds as last drawn while its light waits (main.js rowWaits, as the last render read it: the waits, the
  // folders held for their looks and red parents) is drawn as before by the drawing order's own rule, whatever came below it.)
  const held = k => Boolean(m.rowsWait?.has?.(k) || m.lookWait?.has?.(k) || m.redWait?.has?.(k));
  for (const n of S.tree(view).all) {
    const id = S.idOf(n), mm = typeof id === "string" ? /^meter:row:(.*)~list(~-?\d+)?$/.exec(id) : null;
    if (!mm) continue;
    const r = L.row.get(mm[1]);
    if (!r || r.sens || r.sensIn || r.lib || r.gray || r.pinned || held(r.key)) continue;
    const b = best.get(r.key), pr = b ? LIm.picProc(m.pic, b.id) : null;
    if (!pr) continue;
    W.meters++;
    if (JSON.stringify(HUm.procColor(pr)) === JSON.stringify(bgIn(n))) continue;
    W.wrong++; bad = true;
    const k = r.space != null ? "the space's" : r.kind === "file" ? "a file's" : "a folder's";
    W.rows[k] = (W.rows[k] ?? 0) + 1;
  }
  for (const n of S.tree(view).all) {
    const id = S.idOf(n), key = typeof id === "string" && id.startsWith("row:") ? id.slice(4) : null, r = key === null ? null : L.row.get(key);
    if (!r || r.kind !== "dir" || r.sens || r.sensIn || r.gray || r.lib || r.pinned || r.self || TDm.plainRow(r) || r.id === m.sel || !r.color || held(key)) continue;
    const ld = (n.kidsResolved ?? n.kids ?? []).find(x => x && typeof x === "object" && S.idOf(x) === `life:${key}`), fr = ld ? (ld.ops ?? []).find(o => Array.isArray(o) && o[0] === "border_color") : null;
    const b = best.get(key), pr = b ? LIm.picProc(m.pic, b.id) : null;
    if (!fr || !pr) continue;
    W.folders++;
    if (JSON.stringify(TDm.listColors({ ...r, color: HUm.procColor(pr), lib: false }).frame) === JSON.stringify(fr[1])) continue;
    W.wrong++; bad = true;
    W.rows["a folder's frame"] = (W.rows["a folder's frame"] ?? 0) + 1;
  }
  // (And the hover pill of a folder row the list holds as hot (2e): its frame in its toucher's colour, as its row's.)
  const hot = m.list?.hot, pill = hot && hot.slot == null && hot.kind === "dir" ? S.tree(view).all.find(n => S.idOf(n) === "map-name") : null;
  if (pill) {
    const r = L.row.get(hot.key), b = best.get(hot.key), pr = b ? LIm.picProc(m.pic, b.id) : null, fo = (pill.ops ?? []).find(o => Array.isArray(o) && o[0] === "border_color");
    if (r && pr && fo && !r.sens && !r.sensIn && !r.gray && !r.pinned && !r.self && r.color && !held(r.key)) {
      W.pills = (W.pills ?? 0) + 1;
      if (JSON.stringify(HUm.procColor(pr)) !== JSON.stringify(fo[1])) { W.wrong++; bad = true; W.rows["a folder's pill"] = (W.rows["a folder's pill"] ?? 0) + 1; }
    }
  }
  if (bad) W.frames.push(Math.round(clock - W.t0));
}
// (The colour check's answer for way X (null: every meter in its row's newest light's toucher's colour), the record let go.)
const colourSaid = x => { const W = COLOUR.by.get(x); COLOUR.by.delete(x); if (!W) return `${x}: no frame looked at`; return W.wrong ? `${x}: ${W.wrong} of ${W.meters} meter-frames, ${W.folders} folder-frames and ${W.pills ?? 0} pill-frames in another colour than the toucher of their row's newest light (${Object.entries(W.rows).map(([k, v]) => `${k} ${v}`).join(", ")}), in ${W.frames.length} frames from +${W.frames[0]} ms` : null; };
const colourSeen = (x, what = "meters") => COLOUR.by.get(x)?.[what] ?? 0;

// ---- 1a. The look-alike: one folder of 3,000 numbered folders in 120 groups (`ab-…` style names: letters, then the number),
// each holding a file rg read within the last 5 s; a docked pane, Busy folders open off (the folder folds busy; its plan is
// still made for its live rows).
if (on(1, "a")) {
  const P0 = lookPic(0, { groups: 120 }), w = await paneWorld(spaceOf(SPL), P0);
  LAYS.length = 0; REC = true;
  const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
  const fr = async ms => { await S.settle(); await S.advance(ms ?? 0); await S.settle(); S.draw(pane); await S.settle(); };
  await fr(); await w.resize(700, 800); await fr(200);
  for (let k = 1; k <= 2; k++) { w.core.push(lookPic(k, { groups: 120 })); w.core.pictures.splice(0, w.core.pictures.length - 1); for (let i = 0; i < 12; i++) await fr(50); }
  REC = false;
  noErrors(w);
  const m = pane.monitor, L = m.L, busy = (L?.rows ?? []).filter(r => r?.busy);
  const mine = LAYS.filter(x => x.form === "pane" && x.entries >= 3000);
  assert(L?.mode === "tree" && busy.some(r => (r.members?.length ?? 0) >= 3000) && mine.length >= 2, `(1a: the look-alike laid out: ${L?.mode} ${L?.rows?.length} rows, busy ${busy.map(r => r.members?.length).join("/")}, ${mine.length} layouts)`);
  const over = mine.filter(x => x.scanned > SCAN_PER * x.entries);
  assert(!over.length, `(1a: planOf's filters went over more than ${SCAN_PER} kids an entry: ${over.map(sayLay).join("; ")})`);
  pass(`1a. a folder of 3,000 numbered folders in 120 groups: each of ${mine.length} tree layouts looked at ${Math.min(...mine.map(x => x.scanned))}-${Math.max(...mine.map(x => x.scanned))} kids over ${mine[0].entries} entries (at most ${SCAN_PER} an entry)`);
}

// ---- 2a. The look-alike's jump: a pane drawing ~600 live paths (and the space's docs folder, read before the first picture
// alone: gray in its fold-back memory once its Row life ran out) takes, 11 s on (picture O.J, 22; 2a's 22 and 23), a picture with 3,000 more
// (rg's reads of 120 groups of numbered folders) and 10 files fewer in the space's hold folder (busy: 45 live files, 35 then); every
// picture in stages. Before it, picture 10 brought 1,500 new entries, only 500 of them live (one pass over the entries, no
// split). Each way once: the jump split (JUMPS.on) and the rule before (in one turn).
async function lookJump(split, o = {}) {
  jumps(split);
  const J = o.J ?? 22, P0 = lookPic(0, { small: 600, keep: true, old: true, hold: J }), w = await paneWorld(spaceOf(SPL), P0), frames = [], split0 = JUMPS?.split ?? 0;
  const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
  const look = framer(w, pane, frames);
  let marked = false;
  const fr = async ms => { await S.settle(); await S.advance(await fineTo(pane, ms)); await S.settle(); S.draw(pane); await S.settle(); look(); if (CUTTING?.St && !marked) { cutMarks(pane.monitor); marked = true; } };
  STAGED = true;
  await fr(); await w.resize(700, 800); await fr(200);
  const passes = [];
  for (let k = 1; k <= J + 8; k++) {
    const p = lookPic(k, { small: 600, keep: true, old: true, hold: J, groups: k >= J ? 120 : 0, manyAt: T0 + J * 500, oldGone: o.oldGone ? J : undefined });
    await fr(Math.max(0, p.at - w.h.clock));
    const p0 = JUMPS?.passes ?? 0;
    if (k === J && o.lab) { const t = p.at - 120; p.files.push({ path: "lab/a.md", did: "read", last: t, who: [["k-0@1", "read", 1, t]] }); }
    if (k === J) { LAYS.length = 0; TURNS.length = 0; REC = true; if (o.cut) CUTTING = { seq: 100 + J, St: null, after: o.after }; }
    w.core.push(p); w.core.pictures.splice(0, w.core.pictures.length - 1);
    for (let i = 0; i < 9; i++) await fr(50);
    if (k < J) passes.push((JUMPS?.passes ?? 0) - p0);
  }
  REC = false; STAGED = false; CUTTING = null;
  noErrors(w);
  jumps(true);
  return { w, m: pane.monitor, cuts: pane.monitor.cuts ?? 0, frames, all: LAYS.filter(x => x.form === "pane"), lays: LAYS.filter(x => x.form === "pane" && x.seq === 100 + J), turns: TURNS.filter(x => x.form === "pane").slice(), passes, splits: (JUMPS?.split ?? 0) - split0, seq: 100 + J };
}
// ((FIX-2Cw4, item 4) At picture 23 then, not 22: the pane's 1-s refresh (main.js keepFading's relayout) fell 7 ms after one
// turn's commit of 22 and inside the split's stages, which put it off a second (stagingNow), so one way took the take's lights
// in a picture sooner: REV-FIX-2Cw2's 10 of 89 frames (60 life divs 0.0004 of opacity apart, a meter 0.32 px: invisible) were
// that, and with item 3's lights at the take the space row's meter in another process's colour for 500 ms. At 23 the refresh
// falls 507 ms after the take.) ((FIX-2Cw5, item 1; REV-FIX-2Cw4's Nit) At 22 again, and at 23 beside it, each way's frames
// under the colour check (colourAt): the lights at the take drew the space row's meter in rg's colour while kiro's read was its
// newest light in both ways (at 22 in 44 and 34 of 89 frames, the split's refresh put off; at 23 in the same 43), so moving to
// 23 made the two ways agree while both drew it wrong. A row's colour now follows its newest light (main.js litTints).)
if (on(2, "a")) {
  const seen = [];
  for (const J of [22, 23]) {
    COLOUR.way = `the split at ${J}`; const X = await lookJump(true, { J });
    COLOUR.way = `one turn at ${J}`; const Y = await lookJump(false, { J });
    COLOUR.way = null;
    const gray = s => s.filter(r => r.split("|")[4] === "1").length, sig = Y.frames.find(f => f.seq === Y.seq)?.sig ?? [], one = Y.lays[0], parts = X.lays.slice(0, 4);
    const hold = sig.find(r => r.split("|")[0] === "hold")?.split("|") ?? null;
    assert(gray(sig) >= 1 && hold?.[6] === "1" && hold?.[7] === "35" && one && one.after - one.before >= 2500, `(2a at ${J}: the scene: in one turn the jump is laid out ${one ? sayLay(one) : "-"}, ${gray(sig)} gray rows of its fold-back memory, the hold folder ${hold ? `busy ${hold[6]} of ${hold[7]}` : "not a row"})`);
    const over = parts.filter(x => x.after - x.before > GROW_MOST || x.scanned > SCAN_PER * x.entries);
    assert(parts.length === 4 && parts.slice(0, 3).every(x => x.how.startsWith("part")) && parts[3].how === "whole" && !over.length, `(2a at ${J}: the jump's tree turns: ${parts.map(sayLay).join("; ")}${over.length ? `; over: ${over.map(sayLay).join("; ")}` : ""})`);
    const cx = colourSeen(`the split at ${J}`), cy = colourSeen(`one turn at ${J}`), wrong = [colourSaid(`the split at ${J}`), colourSaid(`one turn at ${J}`)].filter(x => x !== null);
    assert(!wrong.length && cx >= 89 && cy >= 89, `(2a at ${J}: the meters' colours: ${wrong.length ? wrong.join("; ") : `only ${cx} and ${cy} meter-frames looked at`})`);
    const d = sameFrames(X, Y, X.seq);
    assert(d === null, `(2a at ${J}: the jump split against it laid out in one turn: ${d})`);
    // (2c's look-alike: the one pass at the picture of 1,500 new entries (10), none at the others, the jump alone split.)
    assert(X.splits === 1 && X.passes.every((n, i) => n === (i + 1 === 10 ? 1 : 0)), `(2c: passes over a picture's entries before the jump, by picture: ${X.passes.join(",")}; jumps split ${X.splits})`);
    seen.push({ J, one, parts, gray: gray(sig), frames: FRAMES_SEEN, most: sayMost(), meters: cx + cy, passes: X.passes.length });
  }
  const s = seen[0];
  pass(`2a. a pane drawing ${s.one.before} live paths, ${s.gray} gray row and a busy fold of 45 takes ${s.one.after} (that fold 35, folded still) at picture ${seen.map(x => x.J).join(" and at ")}: 4 tree turns (${s.parts.map(x => `+${x.after - x.before}`).join(", ")}), drawn as in one turn from its first frame (${seen.map(x => `${x.frames} frames at ${x.J}`).join(", ")}: its layout's rows, then the tree's rows, the chips and the files head; ${seen.map(x => `at ${x.J} ${x.most}`).join("; ")}), every drawn meter in the colour of the toucher of its row's newest light (${seen.map(x => `${x.meters} meter-frames at ${x.J}`).join(", ")})`);
  pass(`2c. the look-alike: one pass over the entries, at the picture of 1,500 new entries (500 live: not split), none at the ${s.passes - 1} others before the jump; the jump alone split`);
}
// ---- 2e. ((FIX-2Cw5, item 1; REV-FIX-2Cw4's Low) The colours of a folder two processes touch: mix/ holds kiro's read (in its
// files with no place: lit at each take, flow.js AT_ONCE) and rg's read 850 ms newer by touch (no place), at every picture; from
// picture 8 on kiro reads it no more (its touch the same), so rg's read is its newest light again, kiro's light at picture 7's
// take an older one. (o) rg's read not in its files (lit by its touch): laid out before the take, mix/'s best is rg's read, and
// kiro's read lit at the take its newest light until the next layout. (t) rg's read in its files too: both lit at each take, at
// the same moment, kiro's mix/k.rs the first path by name (tree.js beats), set first: mix/ is kiro's till picture 8. Every frame
// from picture 3 on, one turn, the list holding mix/'s row as hot (its hover pill drawn, the tree not held): mix/'s meter, its
// own frame and its pill in the colour of the toucher of its newest light (colourAt), as every other row's.)
if (on(2, "e")) {
  const said = [];
  for (const v of ["o", "t"]) {
    const mixPic = k => { const p = lookPic(k), at = p.at, kt = Math.min(k, 7) * 500 + T0 - 1000; p.files.push({ path: "mix/k.rs", did: "read", last: kt, who: [["k-0@1", "read", 1, kt]] }, { path: "mix/r.o", did: "read", last: at - 150, who: [["rg-1@1", "read", 1, at - 150]] }); p.procs[0].files.push(["mix/k.rs", 1, kt]); if (v === "t") p.procs[1].files.push(["mix/r.o", 1, at - 150]); return p; };
    const P0 = mixPic(0), w = await paneWorld(spaceOf(SPL), P0), frames = [];
    const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
    const look = framer(w, pane, frames);
    const hot = () => { const m = pane.monitor, r = REC ? m.L?.rows?.find(x => x.kind === "dir" && x.name === "mix") : null; if (r && m.list) { m.list.hot = r; m.mapPart?.light?.set_props?.({ key: m.pk }); } };
    const fr = async ms => { await S.settle(); await S.advance(await fineTo(pane, ms)); await S.settle(); hot(); S.draw(pane); await S.settle(); look(); };
    await fr(); await w.resize(700, 800); await fr(200);
    for (let k = 1; k <= 12; k++) {
      const p = mixPic(k);
      await fr(Math.max(0, p.at - w.h.clock));
      if (k === 3) { REC = true; COLOUR.way = `2e${v}`; }
      w.core.push(p); w.core.pictures.splice(0, w.core.pictures.length - 1);
      for (let i = 0; i < 9; i++) await fr(50);
    }
    REC = false; COLOUR.way = null;
    noErrors(w);
    const L = pane.monitor.L, mx = (L?.rows ?? []).find(r => r.kind === "dir" && r.name === "mix") ?? null;
    const nm = colourSeen(`2e${v}`), nf = colourSeen(`2e${v}`, "folders"), np = colourSeen(`2e${v}`, "pills"), bad = colourSaid(`2e${v}`);
    assert(bad === null && mx && nm >= 80 && nf >= 80 && np >= 80, `(2e${v}: ${bad ?? `only ${nm} meter-frames, ${nf} folder-frames and ${np} pill-frames looked at, mix/ ${mx ? "a row" : "no row"}`})`);
    said.push(`(${v}) ${nm} meter-frames, ${nf} folder-frames and ${np} of its hover pill over ${frames.length} frames`);
  }
  pass(`2e. a folder whose newest light is a read lit at the take: rg's read 850 ms newer by its touch, (o) lit by its touch, (t) lit at the same take, kiro's the first path by name (then, kiro's read no longer new, rg's): ${said.join("; ")}, every one in the colour of the toucher of its row's newest light`);
}
// ---- 2f. ((FIX-2Cw5, item 1) The work of the folders' lights (main.js litTints): a process born at picture 3 with 300 reads
// under gen/ in its files, one of them its place, the rest lit as its growing cable lands (flow.js AHEAD: 299 lights still to
// come at one moment). A row's list holds one light a time: never two at the same moment (the one that beats the other by path is the
// row's), so it doesn't grow with the paths; its time in node said. Every frame's colours as 2e's.)
if (on(2, "f")) {
  const CC = "cc-2@1", gen = k => { const p = lookPic(k), at = p.at; if (k >= 3) { const born = T0 + 3 * 500 - 50; p.procs.push({ ...PROC, id: CC, pid: 300, name: "cc", argv: ["cc"], argc: 1, parent: "k-0@1", running: true, started: born, ended: null, count: 1, at: "gen/f0.c", places: k === 3 ? [["gen/f0.c", "read", born + 10]] : [], files: Array.from({ length: 300 }, (_, i) => [`gen/f${i}.c`, 1, born + 10 + (i % 30)]) }); for (let i = 0; i < 300; i++) p.files.push({ path: `gen/f${i}.c`, did: "read", last: born + 10 + (i % 30), who: [[CC, "read", 1, born + 10 + (i % 30)]] }); } return p; };
  const P0 = gen(0), w = await paneWorld(spaceOf(SPL), P0), frames = [], LT = [];
  let inRender = 0;
  const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
  const look = framer(w, pane, frames), lt0 = MP.litTints;
  // (A mod before FIX-2Cw5 has none: the colours alone are judged, then its lights' work is said missing.)
  if (typeof lt0 === "function") MP.litTints = function (L) { const k0 = this.litTintsFor?.get?.(L), t0 = performance.now(), r = lt0.call(this, L); if (REC && this === pane.monitor && this.litTintsFor?.get?.(L) !== k0 && r) { if (globalThis.__cometHost?.phase === "render") inRender++; const t1 = performance.now(); let most = 0, dup = 0, ahead = 0; for (const l of r.values()) { if (l.length > most) most = l.length; for (let i = 1; i < l.length; i++) if (l[i].at === l[i - 1].at) dup++; } for (const x of this.flow?.lit?.values() ?? []) if (x.at > this.now()) ahead++; LT.push({ ms: t1 - t0, lit: this.flow?.lit?.size ?? 0, ahead, rows: r.size, most, dup }); } return r; };
  const fr = async ms => { await S.settle(); await S.advance(await fineTo(pane, ms)); await S.settle(); S.draw(pane); await S.settle(); look(); };
  try {
    await fr(); await w.resize(700, 800); await fr(200);
    for (let k = 1; k <= 8; k++) {
      const p = gen(k);
      await fr(Math.max(0, p.at - w.h.clock));
      if (k === 3) { REC = true; COLOUR.way = "2f"; }
      w.core.push(p); w.core.pictures.splice(0, w.core.pictures.length - 1);
      for (let i = 0; i < 9; i++) await fr(50);
    }
  } finally { REC = false; COLOUR.way = null; if (typeof lt0 === "function") MP.litTints = lt0; }
  noErrors(w);
  const bad = colourSaid("2f"), big = LT.reduce((a, x) => x.ahead > a.ahead ? x : a, { lit: 0, ahead: 0, ms: 0, rows: 0, most: 0, dup: 0 }), dup = LT.reduce((a, x) => a + x.dup, 0), most = Math.max(0, ...LT.map(x => x.most));
  assert(bad === null, `(2f: ${bad})`);
  assert(big.lit >= 300 && LT.length >= 2 && big.ahead >= 299, `(2f: the scene: ${LT.length} lists worked out, at most ${big.lit} lights, ${big.ahead} of them still to come)`);
  assert(dup === 0 && most <= 4, `2f: a row's lights after its layout one a moment: ${dup} at a moment held twice, a list of ${most} at most (${LT.length} worked out, the most lights ${big.lit})`);
  // ((FIX-2Cw6, item 4; REV-FIX-2Cw5's Nit) Worked out in the turn that made the layout (main.js warmRows), never in a render:
  // moved into the renders it costs them its whole work (at the engine's cap 2.6 ms in node, 26-64 ms on the cloud's Herdr).)
  assert(inRender === 0, `2f: the folders' lights worked out in a render ${inRender} of ${LT.length} times (main.js warmRows works them out in the layout's own turn)`);
  pass(`2f. a process born with 300 reads lit as its cable lands: ${LT.length} times the folders' lights worked out over up to ${big.lit} lights (${big.ahead} still to come), every row's list ${most} long at most (one a moment), ${Math.max(...LT.map(x => x.ms)).toFixed(2)} ms at most in node, none in a render; every frame's colours as its rows' newest lights'`);
}
// ---- 2g. ((FIX-2Cw6, item 1; REV-FIX-2Cw5's Low) A folder whose colour's light is still on its way: 2f's scene, cc's first place
// cc/early.c (outside gen/) at its first touch and its second, gen/f0.c, 900 ms later (the review's built case): cc's cable
// lands at +600 from its birth, early.c lights 400 ms on, gen/f0.c's ripple starts 900 ms after the landing. From then on the
// space row's colour comes from gen/f0.c's light, still to come, while kiro's read lit at each take (flow.js AT_ONCE) comes
// first: every frame's colours as 2e's (colourAt). 66c621c0 drew the space row's meter in cc's colour for 350 ms while kiro's
// read was its newest light (litTints took only lights later than the row's bt, the one still to come).
if (on(2, "g")) {
  const CC = "cc-2@1", born = T0 + 3 * 500 - 50 - 900, tc = i => born + 10 + (i === 0 ? 900 : i % 30);
  const gen = k => { const p = lookPic(k); if (k >= 3) { p.procs.push({ ...PROC, id: CC, pid: 300, name: "cc", argv: ["cc"], argc: 1, parent: "k-0@1", running: true, started: born, ended: null, count: 1, at: "gen/f0.c", places: k === 3 ? [["cc/early.c", "read", born + 10], ["gen/f0.c", "read", tc(0)]] : [], files: [["cc/early.c", 1, born + 10], ...Array.from({ length: 300 }, (_, i) => [`gen/f${i}.c`, 1, tc(i)])] }); p.files.push({ path: "cc/early.c", did: "read", last: born + 10, who: [[CC, "read", 1, born + 10]] }); for (let i = 0; i < 300; i++) p.files.push({ path: `gen/f${i}.c`, did: "read", last: tc(i), who: [[CC, "read", 1, tc(i)]] }); } return p; };
  const P0 = gen(0), w = await paneWorld(spaceOf(SPL), P0, { values: { "comet.rowlife": 10 } }), frames = [];
  const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
  const look = framer(w, pane, frames);
  const fr = async ms => { await S.settle(); await S.advance(await fineTo(pane, ms)); await S.settle(); S.draw(pane); await S.settle(); look(); };
  try {
    await fr(); await w.resize(700, 800); await fr(200);
    for (let k = 1; k <= 10; k++) {
      const p = gen(k);
      await fr(Math.max(0, p.at - w.h.clock));
      if (k === 3) { REC = true; COLOUR.way = "2g"; COLOUR.level = true; }
      w.core.push(p); w.core.pictures.splice(0, w.core.pictures.length - 1);
      for (let i = 0; i < 9; i++) await fr(50);
    }
  } finally { REC = false; COLOUR.way = null; COLOUR.level = false; }
  noErrors(w);
  const LV = COLOUR.by.get("2g"), lv = { n: LV?.levels ?? 0, bad: LV?.lwrong ?? 0, first: LV?.lfirst };
  const nm = colourSeen("2g"), bad = colourSaid("2g"), sp = (pane.monitor.L?.rows ?? []).find(r => r.space != null);
  assert(nm >= 100 && sp, `(2g: the scene: ${nm} meter-frames looked at, the space row ${sp ? "a row" : "none"})`);
  assert(bad === null, `2g: a folder whose colour's light is on its way, another process's light come first: ${bad}`);
  assert(lv.bad === 0, `2g: a folder waiting for its colour's light at its layout's level while it draws an older light: ${lv.bad} of ${lv.n} life-div frames at another${lv.first ? `, first ${lv.first}` : ""}`);
  pass(`2g. cc's second place 900 ms after its first (the space row's colour from a light still on its way, kiro's read lit at each take before it): ${nm} meter-frames over ${frames.length} frames, every one in the colour of the toucher of its row's newest light, and ${lv.n} life-div frames of a folder waiting for its colour's light at its layout's level`);
}
// ---- 2h. ((FIX-2Cw6, item 1; the review's 78 untraced stale colours on his reel, traced) A folder whose colour's light the take
// re-lit after its layout read it at its touch: dd (born at picture 3) reads mix/a.rs (its place: lit as its ripple arrives),
// rg reads mix/b.o at picture 6 (in its files with no place: lit at that take, flow.js AT_ONCE), and dd's new place mix/c.rs
// at picture 8, 100 ms before that picture: its layout reads c.rs at its touch, the newest light under mix/, and the take lights
// it as its ripple arrives. Meanwhile rg's read is mix/'s newest light that has come, and dd's earlier row keeps mix/ from being
// held as last drawn (main.js lookWaits: a row lit by dd under it). Every frame's colours as 2e's (colourAt). 66c621c0 drew
// mix/ in dd's colour while rg's read was its newest light.
if (on(2, "h")) {
  const said = [];
  // ((FIX-2Cw6, item 4; REV-FIX-2Cw5's Nit) "again": c.rs touched by dd at picture 4 too (its place then), so at picture 8 its row
  // is drawn already, held as before while the new ripple travels, not hidden: the list's places stay, mix/'s rows' memo with
  // them (treedraw.js listRows, keyed by the tint), and mix/'s tint changes inside one layout as the ripple arrives: its frame
  // must follow.)
  for (const v of ["new", "again"]) {
    const DD = "dd-3@1", born = T0 + 3 * 500 - 120, ta = born + 20, tb = T0 + 6 * 500 - 150, tcc = T0 + 8 * 500 - 100, t4 = T0 + 4 * 500 - 100;
    const mixPic = k => {
      const p = lookPic(k);
      if (k < 3) return p;
      const tc = k >= 8 ? tcc : v === "again" && k >= 4 ? t4 : null;
      const places = k === 3 ? [["mix/a.rs", "read", ta]] : k === 8 ? [["mix/c.rs", "read", tcc]] : v === "again" && k === 4 ? [["mix/c.rs", "read", t4]] : [], files = [["mix/a.rs", 1, ta], ...(tc !== null ? [["mix/c.rs", 1, tc]] : [])];
      p.procs.push({ ...PROC, id: DD, pid: 400, name: "dd", argv: ["dd"], argc: 1, parent: "k-0@1", running: true, started: born, ended: null, count: 1, at: tc !== null ? "mix/c.rs" : "mix/a.rs", places, files });
      p.files.push({ path: "mix/a.rs", did: "read", last: ta, who: [[DD, "read", 1, ta]] });
      if (tc !== null) p.files.push({ path: "mix/c.rs", did: "read", last: tc, who: [[DD, "read", 1, tc]] });
      if (k >= 6) { p.files.push({ path: "mix/b.o", did: "read", last: tb, who: [["rg-1@1", "read", 1, tb]] }); p.procs[1].files.push(["mix/b.o", 1, tb]); }
      return p;
    };
    const P0 = mixPic(0), w = await paneWorld(spaceOf(SPL), P0, { values: { "comet.rowlife": 10 } }), frames = [];
    const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
    const look = framer(w, pane, frames);
    const fr = async ms => { await S.settle(); await S.advance(await fineTo(pane, ms)); await S.settle(); S.draw(pane); await S.settle(); look(); };
    try {
      await fr(); await w.resize(700, 800); await fr(200);
      for (let k = 1; k <= 11; k++) {
        const p = mixPic(k);
        await fr(Math.max(0, p.at - w.h.clock));
        if (k === 5) { REC = true; COLOUR.way = `2h ${v}`; COLOUR.level = true; }
        w.core.push(p); w.core.pictures.splice(0, w.core.pictures.length - 1);
        for (let i = 0; i < 9; i++) await fr(50);
      }
    } finally { REC = false; COLOUR.way = null; COLOUR.level = false; }
    noErrors(w);
    const LV = COLOUR.by.get(`2h ${v}`), lv = { n: LV?.levels ?? 0, bad: LV?.lwrong ?? 0, first: LV?.lfirst };
    const L = pane.monitor.L, mx = (L?.rows ?? []).find(r => r.kind === "dir" && r.name === "mix") ?? null, nf = colourSeen(`2h ${v}`, "folders"), nm = colourSeen(`2h ${v}`), bad = colourSaid(`2h ${v}`);
    assert(mx && mx.by === DD && nm >= 100 && nf >= 50, `(2h ${v}: the scene: mix/ ${mx ? `a row by ${mx.by}` : "no row"}, ${nm} meter-frames and ${nf} folder-frames looked at)`);
    assert(bad === null, `2h ${v}: a folder whose colour's light the take re-lit, another process's light its newest come: ${bad}`);
    assert(lv.bad === 0, `2h ${v}: a folder waiting for its colour's light at its layout's level while it draws an older light: ${lv.bad} of ${lv.n} life-div frames at another${lv.first ? `, first ${lv.first}` : ""}`);
    said.push(`(${v}) ${nm} meter-frames and ${nf} folder-frames over ${frames.length} frames, ${lv.n} life-div frames of a waiting folder`);
  }
  pass(`2h. a folder whose newest touch the take lit at its ripple's arrival after its layout read it at its touch, another process's light its newest come meanwhile, its row new or drawn already: ${said.join("; ")}, every one in the colour of the toucher of its row's newest light, a waiting folder at its layout's level`);
}
// ---- 2i. ((FIX-2Cw6, item 2; REV-FIX-2Cw5's Low) Rows shown with their parent: 2g's scene with Settings › Show › Busy folders
// open on (gen/'s 300 files rows of their own), Row life 10 s. cc's 299 reads with no place light as its cable lands (flow.js
// AHEAD), and their rows, new, show with gen/ (a new row with no ripple of its own shows with its parent), which shows when
// cc's late ripple passes it, 900 ms on. Each gen/ file row the pane draws: from its first frame its meter full (its id's end
// Row life on, within two frames: a row lights as its parent shows, and the next frame draws it) and its level a fresh light's, and drawn till Row life from that frame (Dead boxes go: it goes at
// its end). 66c621c0 lit them at the landing: shown 1.1 s later, meters 89% full, 8.9 s of a 10 s Row life.
if (on(2, "i")) {
  const CC = "cc-2@1", born = T0 + 3 * 500 - 50 - 900, tc = i => born + 10 + (i === 0 ? 900 : i % 30), LIFE = 10000;
  const gen = k => { const p = lookPic(k); if (k >= 3) { p.procs.push({ ...PROC, id: CC, pid: 300, name: "cc", argv: ["cc"], argc: 1, parent: "k-0@1", running: true, started: born, ended: null, count: 1, at: "gen/f0.c", places: k === 3 ? [["cc/early.c", "read", born + 10], ["gen/f0.c", "read", tc(0)]] : [], files: [["cc/early.c", 1, born + 10], ...Array.from({ length: 300 }, (_, i) => [`gen/f${i}.c`, 1, tc(i)])] }); p.files.push({ path: "cc/early.c", did: "read", last: born + 10, who: [[CC, "read", 1, born + 10]] }); for (let i = 0; i < 300; i++) p.files.push({ path: `gen/f${i}.c`, did: "read", last: tc(i), who: [[CC, "read", 1, tc(i)]] }); } return p; };
  const P0 = gen(0), w = await paneWorld(spaceOf(SPL), P0, { values: { "comet.rowlife": LIFE / 1000, "comet.show.busy": true } });
  const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
  // (Each gen/ file row's frames: drawn, its meter's end (its id's), its life div's level, the frame's time.)
  const rows = new Map();
  const look = () => {
    const all = S.tree(pane).all, L = pane.monitor.L;
    if (L?.mode !== "tree") return;
    const byId = new Map();
    for (const n of all) { const id = S.idOf(n); if (typeof id === "string") byId.set(id, n); }
    for (let i = 1; i < 300; i++) {
      const key = L.rowOf?.get?.(`gen/f${i}.c`), r = key != null ? L.row.get(key) : null;
      if (!r || r.kind !== "file") continue;
      const n = byId.get(`row:${key}`);
      if (!n) continue;
      let end = null;
      for (const [id] of byId) { const mm = id.startsWith(`meter:row:${key}~list~`) ? /~list~(-?\d+)$/.exec(id) : null; if (mm) { end = Number(mm[1]); break; } }
      const ld = byId.get(`life:${key}`), lv = ld ? (ld.ops ?? []).find(o => Array.isArray(o) && o[0] === "opacity")?.[1] : undefined;
      let x = rows.get(key);
      if (!x) rows.set(key, x = { first: w.h.clock, end, level: lv, last: null });
      x.last = w.h.clock;
      // (A row on its way into its place draws its meter once it rests (treedraw.js: rowmove.js holdMeter): its first meter's end.)
      if (x.end === null && end !== null) x.end = end;
    }
  };
  const fr = async ms => { await S.settle(); await S.advance(ms ?? 0); await S.settle(); S.draw(pane); await S.settle(); look(); };
  await fr(); await w.resize(700, 800); await fr(200);
  for (let k = 1; k <= 30; k++) {
    const p = gen(k);
    await fr(Math.max(0, p.at - w.h.clock));
    w.core.push(p); w.core.pictures.splice(0, w.core.pictures.length - 1);
    for (let i = 0; i < 9; i++) await fr(50);
  }
  noErrors(w);
  // (Rows drawn past what the meters' render builds (below the pane's edge) have no meter: judged are those with one.)
  const xs = [...rows.values()].filter(x => x.end !== null), short = xs.filter(x => !(x.end - x.first >= LIFE - 100) || !(x.level >= 0.94) || !(x.last - x.first >= LIFE - 110));
  const say = x => `first drawn +${Math.round(x.first - born)} ms from cc's birth, its meter ${x.end === null ? "none" : `${((x.end - x.first) / LIFE * 100).toFixed(1)}% full`}, level ${Number(x.level).toFixed(3)}, drawn ${((x.last - x.first + 50) / 1000).toFixed(2)} s`;
  assert(xs.length >= 10, `(2i: the scene: ${xs.length} gen/ file rows drawn)`);
  assert(!short.length, `2i: rows shown with their parent: ${short.length} of ${xs.length} gen/ file rows not shown with a full meter, a fresh light's level and their whole Row life from their first frame (first: ${say(short[0] ?? xs[0])})`);
  pass(`2i. a busy folder's ${xs.length} drawn file rows, new, shown with it 900 ms after the cable's landing (Busy folders open): each from its first frame with a full meter (${Math.min(...xs.map(x => (x.end - x.first) / LIFE * 100)).toFixed(1)}% at least), a fresh light's level (${Math.min(...xs.map(x => x.level)).toFixed(3)} at least) and drawn ${(Math.min(...xs.map(x => x.last - x.first + 50)) / 1000).toFixed(2)} s at least of a ${LIFE / 1000} s Row life`);
}
// ---- 2j. ((FIX-2Cw6, item 4; REV-FIX-2Cw5's Nits) A busy row whose tint changes inside one layout: the space's hold folder,
// 45 files rg reads (a busy fold, lit by their touches) and kiro's hold/k.rs, its touch 850 ms older than rg's newest, so each
// layout colours the fold rg's: at every third picture kiro's place (its ripple, arriving after the take, makes kiro's read
// the fold's newest light: its colour changes inside the layout the take came with, the fold held as last drawn till then),
// at the others kiro's read in its files with no place (lit at the take: flow.js AT_ONCE). The fold's hover list open (list.js busyClick): every
// frame from picture 3 on, the fold's meter, its own frame (its row's memo keyed by its tint, treedraw.js listRows) and its
// hover list's frame (list-pocket's border, list.js tintedRow) in the colour of the toucher of its newest light (colourAt).
if (on(2, "j")) {
  const LKm = await import(modFile("look"));
  const busyPic = k => { const p = lookPic(k, { hold: 99 }), at = p.at, kt = at - 1000; p.files.push({ path: "hold/k.rs", did: "read", last: kt, who: [["k-0@1", "read", 1, kt]] }); p.procs[0].files.push(["hold/k.rs", 1, kt]); if (k % 3 === 0) p.procs[0].places = [["hold/k.rs", "read", kt]]; return p; };
  const P0 = busyPic(0), w = await paneWorld(spaceOf(SPL), P0), frames = [];
  const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
  const look = framer(w, pane, frames);
  const pocket = { n: 0, wrong: 0 };
  const lookPocket = () => {
    const m = pane.monitor, L = m.L, F = m.flow, key = m.list?.busyOpen;
    if (!REC || !F || L?.mode !== "tree" || F.took !== L || key == null || m.rowsWait?.has?.(key) || m.lookWait?.has?.(key)) return;
    const n = S.tree(pane).all.find(x => S.idOf(x) === "list-pocket"), bc = n ? (n.ops ?? []).find(o => Array.isArray(o) && o[0] === "border_color")?.[1] : undefined;
    if (bc === undefined) return;
    // (The fold's newest light come by now, as colourAt reads it.)
    let best = null;
    for (const e of m.pic?.files ?? []) {
      if (typeof e?.path !== "string" || !Array.isArray(e.who) || L.rowOf.get(e.path) !== key) continue;
      let t = -Infinity, id = null;
      for (const v of e.who) if (Array.isArray(v)) LNm.kindsDone(v, (kk, tk) => { if (kk !== "gone" && tk > t) { t = tk; id = String(v[0]); } });
      const lt = id === null ? Infinity : F.litOf(e.path, t);
      if (lt <= w.h.clock && (!best || lt > best.lt || (lt === best.lt && e.path < best.p))) best = { lt, id, p: e.path };
    }
    const pr = best ? LIm.picProc(m.pic, best.id) : null;
    if (!pr) return;
    pocket.n++;
    if (JSON.stringify(LKm.alpha(HUm.procColor(pr), 0.5)) !== JSON.stringify(bc)) pocket.wrong++;
  };
  const open = () => { const m = pane.monitor, r = m.L?.rows?.find(x => x.busy && x.name === "hold"); if (r && m.list && m.list.busyOpen !== r.key) S.call(pane, "event", cx => m.list.busyClick(r, cx)); };
  const fr = async ms => { await S.settle(); await S.advance(await fineTo(pane, ms)); await S.settle(); open(); S.draw(pane); await S.settle(); look(); lookPocket(); };
  try {
    await fr(); await w.resize(700, 800); await fr(200);
    for (let k = 1; k <= 12; k++) {
      const p = busyPic(k);
      await fr(Math.max(0, p.at - w.h.clock));
      if (k === 3) { REC = true; COLOUR.way = "2j"; }
      w.core.push(p); w.core.pictures.splice(0, w.core.pictures.length - 1);
      for (let i = 0; i < 9; i++) await fr(50);
    }
  } finally { REC = false; COLOUR.way = null; }
  noErrors(w);
  const L = pane.monitor.L, hold = (L?.rows ?? []).find(r => r.busy && r.name === "hold") ?? null, nm = colourSeen("2j"), nf = colourSeen("2j", "folders"), bad = colourSaid("2j");
  assert(hold && nm >= 100 && nf >= 100 && pocket.n >= 20, `(2j: the scene: the hold fold ${hold ? "a busy row" : "none"}, ${nm} meter-frames, ${nf} folder-frames and ${pocket.n} hover-list frames looked at)`);
  assert(bad === null && pocket.wrong === 0, `2j: a busy row whose tint changes inside its layout: ${bad ?? "its meters and frames as their newest lights"}; its hover list's frame in another colour than its newest light's toucher in ${pocket.wrong} of ${pocket.n} frames`);
  pass(`2j. a busy row whose newest light changes at the take, inside its layout, its hover list open: ${nm} meter-frames, ${nf} folder-frames and ${pocket.n} frames of its hover list's frame, every one in the colour of the toucher of its row's newest light`);
}
// ---- 2k. ((FIX-2Cw7, item 1; REV-FIX-2Cw6's Low; the lead's reading: a folder may take a light's colour once that light's drawn
// ripple has reached it, never before; a touch that no ripple carried and whose row still waits in the flow has no light yet)
// A folder above a busy fold held for one process's ripple: w/ holds w/hold/ (45 files rg read before the view's first picture:
// a busy fold, drawn in rg's look) and cc's w/cc/a.c (placed at picture 1, lit as its ripple arrived). At picture 4 kiro reads
// w/hold/k1.rs with its place (its ripple on its way to the fold, which is held as last drawn till it arrives), then
// w/hold/k2.rs with none (flow.js AT_ONCE skips it, its row waiting), and cc reads w/cc/b.c with its place (w/'s own colour's
// light on its way: main.js litTints's DUE). Every frame from picture 3 to 8, each meter and folder frame in the colour of the
// toucher of its row's newest light come by then (colourAt), drawn every FRAME_MS. bee776f0 drew w/ in kiro's colour (litTints's
// base: tree.js comeUnder took k2.rs's touch as come) while the fold under it was drawn in rg's look and no ripple had carried
// k2.rs: 52 of 1,120 meter-frames (w/'s meter 26, its frame 26) in 26 frames from +1,096 ms.
// ((FIX-2Cw7, item 4; REV-FIX-2Cw6's Nit 7) "again": cc reads w/cc/a.c again at picture 4 instead (its place 250 ms after
// kiro's), its row there already, so no row shows or goes as the ripples arrive, and w/'s colour follows kiro's light, then cc's.
// Meant for FXW6-15 (treedraw.js listRows's memo blind to the tint), which survives it all the same: w/ is held for its look while
// cc's light waits (it shares cc's `by`), and the end of that wait draws it again; busy2c 5 on his reel kills FXW6-15.)
if (on(2, "k")) {
  const said = [];
  for (const v of ["new", "again"]) {
    const A4 = T0 + 4 * 500, TA = T0 + 500 - 300, CCP = { ...PROC, id: "cc-2@1", pid: 300, name: "cc", argv: ["cc", "-c"], argc: 2, parent: "k-0@1", running: true, started: T0 - 4000, ended: null, count: 1 };
    const kPic = k => {
      const p = lookPic(k);
      for (let j = 0; j < 45; j++) { const t = T0 - 2000 - j * 3; p.files.push({ path: `w/hold/h${al(j)}.o`, did: "read", last: t, who: [["rg-1@1", "read", 1, t]] }); }
      const cc = { ...CCP, at: null, files: [], places: [] }, ta = v === "again" && k >= 4 ? A4 - 50 : TA;
      if (k >= 1) { p.files.push({ path: "w/cc/a.c", did: "read", last: ta, who: [["cc-2@1", "read", 1, ta]] }); cc.files.push(["w/cc/a.c", 1, ta]); cc.at = "w/cc/a.c"; if (k === 1 || (v === "again" && k === 4)) cc.places = [["w/cc/a.c", "read", ta]]; }
      if (k >= 4) {
        const t1 = A4 - 300, t2 = A4 - 200, tb = A4 - 100;
        p.files.push({ path: "w/hold/k1.rs", did: "read", last: t1, who: [["k-0@1", "read", 1, t1]] }, { path: "w/hold/k2.rs", did: "read", last: t2, who: [["k-0@1", "read", 1, t2]] });
        p.procs[0].files.push(["w/hold/k1.rs", 1, t1], ["w/hold/k2.rs", 1, t2]);
        if (k === 4) p.procs[0].places = [["w/hold/k1.rs", "read", t1]];
        if (v === "new") {
          p.files.push({ path: "w/cc/b.c", did: "read", last: tb, who: [["cc-2@1", "read", 1, tb]] });
          cc.files.push(["w/cc/b.c", 1, tb]); cc.at = "w/cc/b.c";
          if (k === 4) cc.places = [["w/cc/b.c", "read", tb]];
        }
      }
      if (k >= 1) p.procs.push(cc);
      return p;
    };
    const P0 = kPic(0), w = await paneWorld(spaceOf(SPL), P0), frames = [];
    const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
    const look = framer(w, pane, frames);
    // (Every frame drawn and judged, Herdr's FRAME_MS apart.)
    const fr = async ms => { await S.settle(); await S.advance(ms ?? 0); await S.settle(); S.draw(pane); await S.settle(); look(); };
    const run = async ms => { let left = ms; while (left > FRAME_MS) { await fr(FRAME_MS); left -= FRAME_MS; } await fr(Math.max(0, left)); };
    try {
      await fr(); await w.resize(700, 800); await fr(200);
      for (let k = 1; k <= 8; k++) {
        const p = kPic(k);
        await run(Math.max(0, p.at - w.h.clock));
        if (k === 3) { REC = true; COLOUR.way = `2k ${v}`; }
        w.core.push(p); w.core.pictures.splice(0, w.core.pictures.length - 1);
        await run(450);
      }
    } finally { REC = false; COLOUR.way = null; }
    noErrors(w);
    const L = pane.monitor.L, hold = (L?.rows ?? []).find(r => r.busy && r.name === "hold") ?? null, wr = (L?.rows ?? []).find(r => r.kind === "dir" && r.name === "w") ?? null, nm = colourSeen(`2k ${v}`), nf = colourSeen(`2k ${v}`, "folders"), bad = colourSaid(`2k ${v}`);
    assert(hold && wr && nm >= 100 && nf >= 50, `(2k ${v}: the scene: the hold fold ${hold ? "a busy row" : "none"}, w/ ${wr ? "a row" : "none"}, ${nm} meter-frames and ${nf} folder-frames looked at)`);
    assert(bad === null, `2k ${v}: a folder above a busy fold held for one process's ripple, that process's read in it with no place: ${bad}`);
    said.push(`(${v}) ${nm} meter-frames and ${nf} folder-frames`);
  }
  pass(`2k. a folder above a busy fold held for kiro's ripple, kiro's read in it with no place, cc's light on its way to the folder (new: its row new; again: its row there, the list's places as they were): ${said.join("; ")}, every one in the colour of the toucher of its row's newest light`);
}
// ---- 2d. A jump's chain cut after its first stage (its visible set made: its change log against the picture before) and
// undone (cutOff: the drawn picture laid out again, its visible pass feeding it again; a whole picture asked): the next picture
// the pane takes brings the same jump with a few changes, and is split (its log follows the drawn layout's, laid out again,
// and names the jump's entries).
if (on(2, "d")) {
  const X = await lookJump(true, { cut: true }), S = X.all.find(x => x.seq > X.seq)?.seq ?? null, parts = X.all.filter(x => x.seq === S).slice(0, 4), over = parts.filter(x => x.after - x.before > GROW_MOST);
  assert(X.cuts === 1 && S !== null && !X.all.some(x => x.seq === X.seq), `(2d: the cut undone ${X.cuts}, the next picture laid out ${S}, the one cut laid out ${X.all.filter(x => x.seq === X.seq).length} times)`);
  assert(parts.length === 4 && parts.slice(0, 3).every(x => x.how.startsWith("part")) && !over.length, `(2d: picture ${S}'s tree turns after the cut: ${parts.map(sayLay).join("; ")})`);
  pass(`2d. a jump's chain cut after its first stage: the next picture (${S - X.seq} on) split, 4 tree turns (${parts.map(x => `+${x.after - x.before}`).join(", ")})`);
}

// ---- The replay (his reel): the run's served pictures (seq: the reel's picture, when it was made, its clock, when its answer
// came; seconds from the run's start).
const BASE = 1_797_517_705_087, RUNID = 1797517694944000;
const SERVED = new Map([[2467, [85, 1243.120, 1243.443, 1243.535]], [2471, [89, 1245.126, 1245.402, 1245.530]], [2474, [92, 1246.632, 1246.887, 1247.014]],
  [2475, [93, 1247.154, 1247.641, 1247.770]], [2478, [96, 1248.654, 1248.848, 1248.998]], [2485, [103, 1252.171, 1252.738, 1252.845]],
  [2489, [107, 1254.183, 1254.470, 1254.556]], [2496, [114, 1257.711, 1258.148, 1258.252]], [2500, [118, 1259.743, 1260.032, 1260.093]]]);
const wall = s => Math.round(BASE + s * 1000);
const PANE_SEQS = [2467, 2471, 2474, 2475, 2478], LAY_SEQS = [2485, 2489, 2496], SW1 = 1248.808, SW2 = 1258.579, CUT_AT = 1259.686, WHOLE = 2500;
const shift = (o, at, d) => Array.isArray(o) ? o.map(v => shift(v, at, d)) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shift(v, at, d)]))
  : typeof o === "number" && Math.abs(o - at) < 30 * 86400000 ? o + d : o;
const reelPic = seq => {
  const [i, made, at] = SERVED.get(seq), nm = String(i).padStart(4, "0"), gz = join(REEL, `${nm}.json.gz`), f = existsSync(gz) ? gz : join(REEL, `${nm}.json`);
  const raw = JSON.parse((f.endsWith(".gz") ? gunzipSync(readFileSync(f)) : readFileSync(f)).toString("utf8"));
  const a0 = raw.at ?? wall(made), p = shift(raw, a0, wall(made) - a0);
  p.at = wall(at); p.seq = seq; p.run = RUNID; p.space = { ...(p.space ?? {}), always: false };
  return { comet: 1, kind: "picture", ...p };
};
// (One replay, the jump split (SPLIT) or as before: the pane's layouts, turns and frames from the switch back on.)
async function replay({ split = true, cut = false, end = cut ? 1263.0 : 1260.5 } = {}) {
  jumps(split);
  const P0 = reelPic(PANE_SEQS[0]), frames = [], passes0 = JUMPS?.passes ?? 0;
  COLDS.length = 0;
  const w = await paneWorld(spaceOf(P0.space), P0, { zoom: 0.75, clock: wall(SERVED.get(PANE_SEQS[0])[3]) - 50,
    values: { "comet.show.wrappers": true, "comet.rowlife": 10, "comet.try": { family: false, wrappers: true }, "comet.ticks": { tick_s: 0.25, start: 10, feed: 5 }, layout: "ram" } });
  const core = w.core;
  const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
  const m = pane.monitor, look = framer(w, pane, frames);
  let paneShown = true, lay = null, layShown = false, switched = false, marked = false, pushed = false;
  const push = seq => { core.push(reelPic(seq)); core.pictures.splice(0, core.pictures.length - 1); for (const a of [core.calls, core.unfolds, core.changesGiven, w.h.events, w.h.execs, w.h.setProps, w.h.reads]) if (Array.isArray(a) && a.length > 60) a.splice(0, a.length - 30); };
  const tick = () => {
    if (!cut || CUTTING === null) return;
    // (B: the marks at CUT_AT; comet-core's answer to the whole picture asked then waits for 2500's time.)
    if (CUTTING.St && !marked && w.h.clock >= wall(CUT_AT)) { cutMarks(m); marked = true; core.sleep.next = Math.max(0, wall(SERVED.get(WHOLE)[3]) - w.h.clock); }
    if (marked && !pushed && w.h.clock >= wall(SERVED.get(WHOLE)[3]) - 15) { push(WHOLE); pushed = true; }
    if (pushed && core.sleep.next && w.h.clock > wall(SERVED.get(WHOLE)[3]) + 5) core.sleep.next = 0;
  };
  const drawAll = async () => { await S.settle(); if (paneShown && !w.h.dead.has(pane)) { S.draw(pane); look(); } if (lay && layShown && !w.h.dead.has(lay)) S.draw(lay); await S.settle(); };
  const frame = async ms => { await S.settle(); if (ms) await S.advance(ms); tick(); await drawAll(); };
  const until = async at => { while (w.h.clock + 100 < at) await frame(100); if (at > w.h.clock) await frame(at - w.h.clock); };
  const toComet = async () => {
    switched = true;
    S.setShared("layout", "comet"); paneShown = false;
    lay = S.open(mod.main.default, {}); layShown = true;
    const was = w.root; w.root = lay; await w.frame(); await w.resize(1512 * 0.75, 814 * 0.75); w.root = was;
  };
  STAGED = true;
  await frame(); await w.resize(605 * 0.75, 775 * 0.75); await frame(100);
  for (const seq of PANE_SEQS.slice(1)) { const t = wall(SERVED.get(seq)[3]); if (!switched && t > wall(SW1)) { await until(wall(SW1)); await toComet(); } await until(t); push(seq); await frame(0); await frame(16); }
  if (!switched) { await until(wall(SW1)); await toComet(); }
  for (const seq of LAY_SEQS) { await until(wall(SERVED.get(seq)[3])); push(seq); await frame(0); await frame(16); }
  await until(wall(SW2));
  const feed = lay?.monitor?.pic?.seq ?? null, held = m.pic?.seq ?? null, heldPaths = pathsOf(m.L), passes = (JUMPS?.passes ?? 0) - passes0, split0 = JUMPS?.split ?? 0, colds = COLDS.slice();
  // (The switch back: the layout copy ends, the pane drawn again; what it lays out, its turns and its frames from here on.)
  LAYS.length = 0; TURNS.length = 0; REC = true;
  if (cut) CUTTING = { seq: 2496, St: null };
  layShown = false; S.setShared("layout", "ram"); await S.closeCopy(lay);
  paneShown = true; S.call(pane, "event", cx => cx.notify());
  while (w.h.clock < wall(end)) await frame(16);
  REC = false; STAGED = false; CUTTING = null;
  noErrors(w);
  jumps(true);
  return { w, m, feed, held, heldPaths, passes, colds, splits: (JUMPS?.split ?? 0) - split0, cuts: m.cuts ?? 0, frames, lays: LAYS.filter(x => x.form === "pane").slice(), turns: TURNS.filter(x => x.form === "pane").slice() };
}

if (REEL && on(1, "b")) {
  const R = await replay();
  const A = R.lays.filter(x => x.seq === 2496);
  assert(R.feed === 2496 && R.held === 2478 && R.heldPaths >= 500 && R.m.pic?.seq === 2496 && A.length >= 1, `(1b: the replay as the run: the Feed's ${R.feed}, the pane back on ${R.held} (${R.heldPaths} live paths), ending on ${R.m.pic?.seq}, ${A.length} layouts of 2496)`);
  const over = A.filter(x => x.scanned > SCAN_PER * x.entries);
  assert(!over.length, `(1b: planOf's filters went over more than ${SCAN_PER} kids an entry: ${over.map(sayLay).join("; ")})`);
  pass(`1b. his reel, picture 2496 in the pane back from comet's layout (${R.heldPaths} live paths drawn): ${A.map(x => `${x.how} ${x.scanned} kids for ${x.entries} entries`).join(", ")}`);
}

// ---- 2b, 2c. His reel: A and B, each way.
const STAGE_LABS = new Set(["stage:visible", "stage:tree", "stage:history", "stage:files", "stage:counts"]);
const f1 = x => x.toFixed(1);
function judgeJump(X, Y, seq, what) {
  const parts = X.lays.filter(x => x.seq === seq).slice(0, 4), one = Y.lays.filter(x => x.seq === seq)[0];
  assert(one && one.after - one.before >= 2500, `(${what}: the scene: in one turn ${one ? sayLay(one) : "no layout"})`);
  const over = parts.filter(x => x.after - x.before > GROW_MOST || x.scanned > SCAN_PER * x.entries);
  assert(parts.length === 4 && parts.slice(0, 3).every(x => x.how.startsWith("part")) && !over.length, `(${what}: the jump's tree turns: ${parts.map(sayLay).join("; ")}${over.length ? `; over: ${over.map(sayLay).join("; ")}` : ""})`);
  // (Its stages' turns, up to its commit.)
  const ci = X.turns.findIndex(t => t.seq === seq && t.lab === "commit"), stages = X.turns.slice(0, ci < 0 ? X.turns.length : ci).filter(t => t.seq === seq && STAGE_LABS.has(t.lab));
  const slow = stages.filter(t => t.ms > TURN_MS);
  assert(ci >= 0 && stages.filter(t => t.lab === "stage:tree").length === 4 && !slow.length, `(${what}: the jumped picture's stages, each under ${TURN_MS} ms: ${stages.map(t => `${t.lab} ${f1(t.ms)}`).join(", ")}${ci < 0 ? "; no commit" : ""})`);
  const d = sameFrames(X, Y, seq);
  assert(d === null, `(${what}: the jump split against it laid out in one turn: ${d})`);
  const after = X.turns.slice(ci), most = after.reduce((a, t) => t.ms > a.ms ? t : a, { ms: 0, lab: "-" }), most0 = Y.turns.reduce((a, t) => t.seq === seq && t.lab === "stage:tree" && t.ms > a.ms ? t : a, { ms: 0 });
  return `${parts.map(x => `+${x.after - x.before}`).join(", ")} live paths, ${parts.map(x => x.scanned).join("/")} kids; its stages ${f1(Math.max(...stages.map(t => t.ms)))} ms at most (${stages.map(t => f1(t.ms)).join(", ")}; in one turn its tree ${f1(most0.ms)}); drawn as in one turn from its first frame (${FRAMES_SEEN} frames; ${sayMost()}); the commit and after it, timed (section 3 judges their counts by work): ${f1(X.turns[ci].ms)} ms, then ${most.lab} ${f1(most.ms)} at most`;
}
if (REEL && on(2, "b")) {
  const X = await replay({ split: true }), Y = await replay({ split: false });
  assert(X.held === 2478 && X.heldPaths >= 500 && X.splits === 1, `(2b A: the pane back on ${X.held} (${X.heldPaths} live paths), ${X.splits} jumps split)`);
  pass(`2b. A, 2496 in the pane back from ${X.heldPaths} live paths: ${judgeJump(X, Y, 2496, "2b A")}`);
  const XB = await replay({ split: true, cut: true }), YB = await replay({ split: false, cut: true });
  assert(XB.cuts === 1 && YB.cuts === 1 && XB.m.pic?.seq === WHOLE && YB.m.pic?.seq === WHOLE, `(2b B: the cut undone ${XB.cuts}/${YB.cuts}, ending on ${XB.m.pic?.seq}/${YB.m.pic?.seq})`);
  pass(`2b. B, the whole picture 2500 after the cut job's undoing: ${judgeJump(XB, YB, WHOLE, "2b B")}`);
  // (2c: before the switch back, a pass over a picture's entries only where it was a jump: comet's layout's 2485, the read
  // sweep (584 -> 3,900 live paths); none at the pane's 2471-2478 nor the layout's 2489 and 2496, whose change logs say so.)
  const C = X.colds, bad = C.filter(c => c.passes > 0 && !c.jump), steady = C.filter(c => !c.jump && !c.cold);
  assert(!bad.length && steady.length >= 4 && steady.every(c => c.passes === 0) && C.some(c => c.jump && c.form === "layout" && c.seq === 2485), `(2c: before the switch back ${C.map(c => `${c.form} ${c.seq}${c.cold ? " cold" : c.jump ? " jump" : ""}${c.passes ? ` ${c.passes} pass` : ""}`).join(", ")})`);
  pass(`2c. his reel before the switch back: ${steady.length} pictures that jump no further made no pass over their entries (${steady.map(c => `${c.form} ${c.seq}`).join(", ")}); ${C.filter(c => c.jump).map(c => `${c.form} ${c.seq}`).join(", ")} jumped and split`);
}

// ---- 3. The counts after a jump's commit, each way: with every file that left the picture held (the rule before) and as now;
// comet's work timed on the stub's clock (performance.now: the harness's Date.now) both ways, as same2cd draws, so their frames
// come at the same times from the same work (changes.js cuts an answer's apply into slices by performance.now).
const holdAll = v => { if (GONE_HOLDS) GONE_HOLDS.on = !v; };
async function countsOf(run, all) {
  const pn = performance.now;
  holdAll(all); COUNTS.length = 0;
  performance.now = () => Date.now();
  try { const R = await run(); return { ...R, counts: COUNTS.slice() }; } finally { performance.now = pn; holdAll(false); }
}
function judgeCounts(X, Y, seq, what) {
  const over = cs => cs.filter(c => c.looks > LOOK_PER * c.may), firstOf = cs => cs.find(c => c.seq === seq) ?? null, y0 = firstOf(Y.counts), x0 = firstOf(X.counts);
  const x = over(X.counts);
  assert(x0 && !x.length, `(${what}: ${x0 ? `${x.length} of ${X.counts.length} counts looked up rows for files that left the picture beyond ${LOOK_PER} each counted before or held already: ${x.slice(0, 3).map(sayCount).join("; ")}` : `no count of ${seq}`})`);
  // (The scene: the rule before looks up rows at the jumped picture for files it counted neither before nor after.)
  assert(GONE_HOLDS && y0 && over(Y.counts).length && y0.gone - y0.may >= 1000, `(${what}: the scene: with every file that left held, ${y0 ? sayCount(y0) : `no count of ${seq}`})`);
  const d = sameWhole(X, Y);
  assert(d === null, `(${what}: the frames from the jump on against every file that left held: ${d})`);
  const most = cs => cs.reduce((a, c) => Math.max(a, c.looks), 0);
  return `${X.counts.length} counts; at ${seq}'s first, ${sayCount(x0)} (every one held: ${y0.looks} lookups, ${y0.gone - y0.may} of the files counted neither before nor after); at most ${most(X.counts)} lookups a count for gone files (${most(Y.counts)} every one held); the same whole tree at all ${WHOLE_SEEN} frames`;
}
// (3a. The look-alike: 2a's jump with the 1,000 dead files of ~/.cache/old gone from the jumped picture, counted neither before
// nor after, and a ripple of rg's on its way to the hold folder, whose 10 files that left are held, counted as they were, till
// it lands.)
if (on(3, "a")) {
  const run = () => lookJump(true, { oldGone: true }), X = await countsOf(run, false), Y = await countsOf(run, true);
  pass(`3a. the look-alike's jump, 1,000 dead files gone from it: ${judgeCounts(X, Y, X.seq, "3a")}`);
}
// (3b. His reel: A and B.)
if (REEL && on(3, "b")) {
  const A = () => replay({ split: true }), B = () => replay({ split: true, cut: true });
  const X = await countsOf(A, false), Y = await countsOf(A, true);
  pass(`3b. A, 2496 in the pane back: ${judgeCounts(X, Y, 2496, "3b A")}`);
  const XB = await countsOf(B, false), YB = await countsOf(B, true);
  assert(XB.cuts === 1 && YB.cuts === 1 && XB.m.pic?.seq === WHOLE && YB.m.pic?.seq === WHOLE, `(3b B: the cut undone ${XB.cuts}/${YB.cuts}, ending on ${XB.m.pic?.seq}/${YB.m.pic?.seq})`);
  pass(`3b. B, the whole picture 2500 after the cut job's undoing: ${judgeCounts(XB, YB, WHOLE, "3b B")}`);
}
// (3c. ((FIX-2Cw5, item 3; REV-FIX-2Cw4's Nit) A throw in the commit's flow take, after its work (as a review's own wrapper of
// flow.js take threw on his reel): the rest of the commit runs (main.js stageCommit), so every frame from that picture on draws
// what the same scene with no throw draws (its layout's rows, then the tree's rows, the chips, the files Inspector's head and the
// whole tree as a person sees it: the hint line among it), and the throw reaches the log once. The look-alike's pane, rg
// reading 10 more files a picture; the throw at picture 6's commit, every picture staged, comet's work on the stub's clock as
// 3a's. e1ed3e1e left the commit there: the chips stayed as counted for the picture before till the next relayout, and the
// loop, the throw reaching it, said comet couldn't draw the picture it had drawn.)
if (on(3, "c")) {
  const FLm = await import(modFile("flow")), take0 = FLm.Flow.prototype.take, BOOM = "inv2d 3c: the flow's take threw";
  const throwAt = async boom => {
    const P0 = lookPic(0, { small: 60 }), w = await paneWorld(spaceOf(SPL), P0), frames = [];
    const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
    const look = framer(w, pane, frames);
    let armed = false, thrown = 0;
    FLm.Flow.prototype.take = function (L, pic, ...a) { const r = take0.call(this, L, pic, ...a); if (armed && Number(pic?.seq) === 106) { armed = false; thrown++; throw new Error(BOOM); } return r; };
    const fr = async ms => { await S.settle(); await S.advance(ms ?? 0); await S.settle(); S.draw(pane); await S.settle(); look(); };
    const pn = performance.now;
    performance.now = () => Date.now();
    try {
      STAGED = true;
      await fr(); await w.resize(700, 800); await fr(200);
      for (let k = 1; k <= 10; k++) {
        const p = lookPic(k, { small: 60 + 10 * k });
        await fr(Math.max(0, p.at - w.h.clock));
        if (k === 6) { REC = true; armed = boom; }
        w.core.push(p); w.core.pictures.splice(0, w.core.pictures.length - 1);
        for (let i = 0; i < 9; i++) await fr(50);
      }
    } finally { REC = false; STAGED = false; FLm.Flow.prototype.take = take0; performance.now = pn; }
    const ours = e => String(e?.message ?? e).includes(BOOM), logged = w.h.errors.filter(ours).length;
    w.h.errors = w.h.errors.filter(e => !ours(e));
    noErrors(w);
    return { frames, thrown, logged };
  };
  const X = await throwAt(true), Y = await throwAt(false);
  assert(X.thrown === 1, `(3c: the planted throw: thrown ${X.thrown})`);
  const d = sameFrames(X, Y, 106);
  assert(d === null, `3c: a throw in the commit's flow take: every frame from that picture on as drawn with none: ${d}`);
  assert(X.logged === 1, `3c: the flow's throw in Herdr's log once: ${X.logged} (thrown to the loop, it said comet couldn't draw the picture it drew)`);
  pass(`3c. a throw in the commit's flow take: the rest of the commit runs, every one of ${FRAMES_SEEN} frames from that picture on drawn as with none (${sayMost()}), the throw in the log once`);
}

// (3d. ((FIX-2Cw6, item 3; REV-FIX-2Cw5's Low) A throw at each step of the commit (main.js stageCommit, after stageSet: every
// method it calls), after that step's work, at picture 106's commit (3c's scene): the rest of the commit runs, so every frame from
// that picture on draws what the same scene with no throw draws (its layout's rows, the tree's rows, the chips, the files
// Inspector's head and the whole tree as a person sees it), no frame's hint line says comet couldn't draw the picture it drew
// ("comet couldn't draw comet-core's newest picture (…): this is the one before it", cut short to the line's width), and the
// throw reaches the log once. 66c621c0 guarded the flow's take alone: a throw anywhere
// else reached the loop, which said so for 6 s over the newest picture and took none for 3 s, the chips as last shown.
// ((FIX-2Cw7, item 4; REV-FIX-2Cw6's Nit 7) And at each step of a staged relayout's commit (main.js relayCommit: a Row life change
// at picture 8, the layout before heavy), as with no throw from that relayout on: FXW6-13 (relayCommit unguarded) survived every
// check, none planting a throw there.)
if (on(3, "d")) {
  const BOOM = "inv2d 3d: a step of the commit threw", NAV = ["checkOpen", "took"];
  const STEPS = ["alertsMoved", "histTickSoon", "drawWanted", "macRunOf", ...NAV.map(n => `nav.${n}`), "refresh", "safeTurn", "countsReady", "warmRows", "tookStages"];
  const hintOf = view => { const n = S.tree(view).all.find(x => S.idOf(x) === "comet-hint") ?? null; return n ? String(text(n) ?? "") : ""; };
  const sc0 = MP.stageCommit, rc0 = MP.relayCommit, RSTEPS = ["alertsMoved", "flowTake", "refresh", "safeTurn", "countsReady", "warmRows"];
  const throwAt = async (step, relay = false) => {
    const P0 = lookPic(0, { small: 60 }), w = await paneWorld(spaceOf(SPL), P0), frames = [], hints = [];
    const pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
    const look = framer(w, pane, frames);
    let armed = false, inCommit = false, thrown = 0;
    // (Only inside picture 106's commit (RELAY: the relayout's at picture 8): refresh, countsReady and warmRows run elsewhere too.)
    MP.stageCommit = function (St, cx) { const was = inCommit; inCommit = !relay && Number(St?.pic?.seq) === 106; try { return sc0.call(this, St, cx); } finally { inCommit = was; } };
    MP.relayCommit = function (St, cx) { const was = inCommit; inCommit = relay; try { return rc0.call(this, St, cx); } finally { inCommit = was; } };
    const plant = (o, name) => { const f = o[name]; o[name] = function (...a) { const r = f.apply(this, a); if (armed && inCommit) { armed = false; thrown++; throw new Error(BOOM); } return r; }; return () => { o[name] = f; }; };
    let undo = null;
    const fr = async ms => { await S.settle(); await S.advance(ms ?? 0); await S.settle(); S.draw(pane); await S.settle(); look(); if (REC) hints.push(hintOf(pane)); };
    const pn = performance.now;
    performance.now = () => Date.now();
    try {
      STAGED = true;
      await fr(); await w.resize(700, 800); await fr(200);
      if (step !== null) undo = step.startsWith("nav.") ? plant(pane.monitor.nav, step.slice(4)) : plant(MP, step);
      for (let k = 1; k <= 10; k++) {
        const p = lookPic(k, { small: 60 + 10 * k });
        await fr(Math.max(0, p.at - w.h.clock));
        if (k === 6) { REC = true; armed = step !== null && !relay; }
        w.core.push(p); w.core.pictures.splice(0, w.core.pictures.length - 1);
        for (let i = 0; i < 9; i++) await fr(50);
        // ((FIX-2Cw7, item 4) A relayout of the drawn picture in stages (a setting changed, the layout before heavy), both ways.)
        if (k === 8 && relay) { armed = step !== null && relay; S.call(pane, "event", cx => { pane.monitor.layWas = 100; pane.monitor.relaySoon(cx); }); for (let i = 0; i < 6; i++) await fr(50); }
      }
    } finally { REC = false; STAGED = false; MP.stageCommit = sc0; MP.relayCommit = rc0; undo?.(); performance.now = pn; }
    const ours = e => String(e?.message ?? e).includes(BOOM), logged = w.h.errors.filter(ours).length;
    w.h.errors = w.h.errors.filter(e => !ours(e));
    noErrors(w);
    return { frames, thrown, logged, hints };
  };
  const Y = await throwAt(null), bad = [];
  for (const step of STEPS) {
    const X = await throwAt(step), d = X.thrown === 1 ? sameFrames(X, Y, 106) : `never thrown (${X.thrown})`, lie = X.hints.filter(h => h.includes("couldn't draw comet-core's newest picture")).length;
    if (d !== null || lie || X.logged !== 1) bad.push(`${step}: ${d ?? "frames as with none"}; ${lie} frames saying comet couldn't draw the picture; in the log ${X.logged}`);
  }
  // ((FIX-2Cw7, item 4) The relayout's commit: from picture 108 on (the relayout comes after it) as the same scene's with none.)
  const YR = await throwAt(null, true);
  for (const step of RSTEPS) {
    const X = await throwAt(step, true), d = X.thrown === 1 ? sameFrames(X, YR, 108) : `never thrown (${X.thrown})`, lie = X.hints.filter(h => h.includes("couldn't draw comet-core's newest picture")).length;
    if (d !== null || lie || X.logged !== 1) bad.push(`the relayout's ${step}: ${d ?? "frames as with none"}; ${lie} frames saying comet couldn't draw the picture; in the log ${X.logged}`);
  }
  assert(!bad.length, `3d: a throw at a step of the commit, after its work: ${bad.join(" | ")}`);
  pass(`3d. a throw after the work of each of the commit's ${STEPS.length} steps (${STEPS.join(", ")}) and of a staged relayout's ${RSTEPS.length} (${RSTEPS.join(", ")}): the rest of the commit runs, every frame from that picture on drawn as with none, no frame's hint line saying comet couldn't draw it, the throw in the log once`);
}

// ---- 4. A staged tree stage and the drawn layout's fold-back memory: the frames from the cut picture on, gray rows of a folder
// only that picture had (lab/, ~/.cache) by the layout drawn then (its rows) and as drawn (a row: id).
const onlyJ = k => k === "lab" || /(^|\/)lab$/.test(k) || k.includes(".cache");
const grayJ = frames => frames.filter(f => f.sig?.some(x => { const q = x.split("|"); return q[4] === "1" && onlyJ(q[0]); }) && f.d.rows.some(r => onlyJ(r.slice(4, r.indexOf("=")))));
// (4a. The review's look-alike, cut after AFTER: picture J alone brings kiro's read of lab/a.md (a new first-level folder of the
// space) and its write of src/m0/f0.rs (a remembered folder shown again with a write), and rg's reads of 30 files under
// ~/.cache/small; ~/.other/f.o read at every picture.)
async function memScene(after, hold = false) {
  const J = 12, P0 = lookPic(0), frames = [], other = p => { const t = p.at - 100; p.outside.push({ path: `${HOME}/.other/f.o`, did: "read", last: t, who: [["rg-1@1", "read", 1, t]] }); };
  other(P0);
  const w = await paneWorld(spaceOf(SPL), P0), pane = S.open(mod.main.default, { dock: "tok1" }); w.root = pane;
  const look = framer(w, pane, frames);
  let marked = false;
  const fr = async ms => { await S.settle(); await S.advance(ms ?? 0); await S.settle(); S.draw(pane); await S.settle(); look(); if (CUTTING?.St && !marked) { cutMarks(pane.monitor); marked = true; } };
  STAGED = true; MEMLEAK.length = 0; MEMWATCH = true;
  try {
    await fr(); await w.resize(700, 800); await fr(200);
    for (let k = 1; k <= J + 30; k++) {
      const p = lookPic(k, { small: k === J ? 30 : 0 });
      if (k === J) { const t = p.at - 120; p.files.push({ path: "lab/a.md", did: "read", last: t, who: [["k-0@1", "read", 1, t]] }); const f = p.files.find(x => x.path === "src/m0/f0.rs"); Object.assign(f, { did: "write", last: t, who: [["k-0@1", "write", 1, t]] }); }
      other(p);
      await fr(Math.max(0, p.at - w.h.clock));
      if (k === J) { REC = true; CUTTING = { seq: 100 + J, St: null, after }; }
      // (HOLD: the pointer on a folder row from the picture before J on, so the tree is held (point.js) and J's stages are laid
      // out from a whole copy of the drawn rows: stage.js beforeOf's other form.)
      if (hold && k === J - 1) { const m = pane.monitor, r = m.L?.rows?.find(x => x.kind === "dir" && x.parent !== null); S.call(pane, "event", cx => m.hover({ id: `row:${r.key}` }, 6, true, cx)); }
      w.core.push(p); w.core.pictures.splice(0, w.core.pictures.length - 1);
      for (let i = 0; i < 9; i++) await fr(50);
    }
  } finally { REC = false; STAGED = false; MEMWATCH = false; }
  const cut = CUTTING; CUTTING = null;
  noErrors(w);
  return { m: pane.monitor, frames, cut, leaks: MEMLEAK.slice(), gray: grayJ(frames), held: Boolean(cut?.held) };
}
if (on(4, "a")) {
  const V = await memScene("visible"), X = await memScene("tree"), XH = await memScene("tree", true);
  assert(V.cut?.St && X.cut?.St && XH.cut?.St && V.m.cuts === 1 && X.m.cuts === 1 && XH.m.cuts === 1 && XH.held, `(4a: the cuts: after its visible stage ${V.m.cuts}, after its tree stage ${X.m.cuts}, the same with the tree held ${XH.m.cuts} (held ${XH.held}))`);
  const leaks = [...V.leaks, ...X.leaks, ...XH.leaks];
  assert(!X.gray.length && !XH.gray.length && !V.gray.length && !leaks.length, `(4a: frames drawing a gray row of a folder only the cut picture had: cut after its tree stage ${X.gray.length} of ${X.frames.length}, the tree held ${XH.gray.length}, after its visible stage ${V.gray.length} of ${V.frames.length}; staged tree stages that changed the drawn layout's fold-back memory: ${leaks.length ? leaks.slice(0, 3).join("; ") : "none"})`);
  pass(`4a. a picture cut after its tree stage (and with the pointer holding the tree; and after its visible stage) and undone: every staged tree stage left the drawn layout's fold-back memory as it was, and none of ${X.frames.length} frames drew a gray row of a folder only that picture had`);
}
// (4b. A jump's whole (F2): 2a's jump with lab/a.md read in it alone, cut after its whole tree stage and undone.)
if (on(4, "b")) {
  MEMLEAK.length = 0; MEMWATCH = true;
  let X;
  try { X = await lookJump(true, { cut: true, after: "tree", lab: true }); } finally { MEMWATCH = false; }
  const leaks = MEMLEAK.slice(), gray = grayJ(X.frames);
  assert(X.cuts === 1 && X.lays.length >= 4, `(4b: the cut undone ${X.cuts}, the jump laid out ${X.lays.length} times before)`);
  assert(!gray.length && !leaks.length, `(4b: frames drawing a gray row of a folder only the cut jump had: ${gray.length} of ${X.frames.length}; staged tree stages that changed the drawn layout's fold-back memory: ${leaks.length ? leaks.slice(0, 3).join("; ") : "none"})`);
  pass(`4b. a jump cut after its whole tree stage and undone: its ${X.lays.length} tree turns left the drawn layout's fold-back memory as it was, and none of ${X.frames.length} frames drew a gray row of a folder only it had`);
}

// ---- 5. ((FIX-2Cw5, item 3; REV-FIX-2Cw4's Nit) The comparison itself (sameFrames' whole tree as a person sees it), on frames
// made up for it, each pair the same at every frame but where named: (a) a meter's width spring toward one target, from 300 px
// in one way and 200 px in the other (picture 1's frame; picture 2's frames compared): Herdr glides them apart for seconds;
// (b) two meters of one row in a frame (one masked id: a leaving row's and its file's new row's), the first 6 px apart; (c)
// the same made-up frames, and the first meter 0.3 px apart (under WIDTH_TOL): the same. e1ed3e1e's comparison took a spring
// as its target at once, and kept one value a masked id, so it passed (a) and (b).
if (on(5)) {
  const node = (id, ops = [], kids = []) => ({ kind: "div", ops: [["id", id], ...ops], kids });
  const SPR = { response: 2000, damping: 1, epsilon: 0.01 }, TS = [0, 50, 100, 150, 200, 250, 300, 350];
  const way = list => { const MV = new Map(), frames = []; for (const [at, seq, kids] of list) frames.push({ at, seq, sig: [], d: { chips: [], head: null, rows: [] }, seen: seenOf(null, at, MV, node("root", [], kids)) }); return { frames }; };
  const bar = (end, w, spring = true) => node(`meter:row:a~list~${end}`, [["w", w], ...(spring ? [["spring", "width", SPR]] : [])]);
  const glide = from => way(TS.map((t, i) => [t, i === 0 ? 1 : 2, [bar(1000, i === 0 ? from : 100)]]));
  const two = (a, b) => way(TS.map(t => [t, 2, [bar(1000, a, false), bar(2000, b, false)]]));
  const da = sameFrames(glide(300), glide(200), 2), db = sameFrames(two(100, 50), two(106, 50), 2), dc = [sameFrames(glide(300), glide(300), 2), sameFrames(two(100, 50), two(100, 50), 2), sameFrames(two(100, 50), two(100.3, 50), 2)];
  assert(da !== null && /width/.test(da), `5a: a width spring toward one target from 300 px and from 200 px glides apart: ${da}`);
  assert(db !== null && /width/.test(db), `5b: two meters of one row, the first 6 px apart: ${db}`);
  assert(dc.every(x => x === null), `(5c: the same frames, or 0.3 px apart: ${dc.join("; ")})`);
  pass(`5. the comparison: a width spring toward one target from two widths (${da}), and the first of two meters of one row 6 px apart (${db}), told apart; the same frames, and 0.3 px apart, alike`);
}

console.log(`inv2d: ${passed} passed`);
process.exit(0);
